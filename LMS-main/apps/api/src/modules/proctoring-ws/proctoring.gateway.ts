import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { IncomingMessage } from 'http';
import type { Subscription } from 'rxjs';
import { WebSocket } from 'ws';
import type { PermissionCode } from '@lms/shared-types';
import type { AuthenticatedUserContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { ExamStoreService } from '../../storage/exam-store.service';
import type { AuditActorContext } from '../audit/audit-log.service';
import { ExamsService } from '../exams/exams.service';
import { ProctoringEventBus } from './proctoring-event-bus.service';
import {
  extractWsHandshakeCredentials,
  ProctoringWsAuthService,
  type WsHandshakeCredentials,
} from './proctoring-ws-auth.service';
import {
  PROCTORING_WS_PATH,
  WS_CLOSE_CODES,
  type AttemptSuspendedPayload,
  type ProctoringBusEvent,
} from './proctoring-ws.types';

const PROCTOR_PERMISSIONS: PermissionCode[] = ['EXAM_PROCTOR', 'EXAM_MANAGE'];
const LEARNER_PERMISSIONS: PermissionCode[] = ['COURSE_LEARN'];
const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_ROOMS_PER_CLIENT = 20;

interface ClientState {
  auth: AuthenticatedUserContext;
  creds: WsHandshakeCredentials;
  actor: AuditActorContext;
  rooms: Set<string>;
  alive: boolean;
}

function sessionRoom(sessionId: string): string {
  return `session:${sessionId}`;
}

function attemptRoom(attemptId: string): string {
  return `attempt:${attemptId}`;
}

function readStringField(data: unknown, key: string): string | null {
  if (!data || typeof data !== 'object') return null;
  const raw = (data as Record<string, unknown>)[key];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 128 ? trimmed : null;
}

/**
 * Gateway WebSocket Giám sát thi thời gian thực `/ws/proctoring` (FR-EXM-04, docs/API.md §3.2).
 *
 * Bảo mật ATTT cấp độ 2:
 * - Bắt buộc JWT hợp lệ ngay khi bắt tay (header Bearer hoặc `?token=`); sai/thiếu/hết hạn → đóng 4401.
 * - Giám thị chỉ join được phòng ca thi khi có EXAM_PROCTOR/EXAM_MANAGE VÀ DataScope bao trùm đơn vị
 *   tổ chức lớp của ca thi (tái sử dụng `ExamsService.getSessionMonitor` — cùng kiểm tra với REST).
 * - Thí sinh chỉ join được phòng lượt thi của chính mình (`attempt.learnerId === userId`).
 */
@WebSocketGateway({ path: PROCTORING_WS_PATH })
export class ProctoringGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ProctoringGateway.name);
  private readonly clientStates = new Map<WebSocket, Promise<ClientState | null>>();
  private readonly resolvedStates = new Map<WebSocket, ClientState>();
  private readonly rooms = new Map<string, Set<WebSocket>>();
  private busSubscription: Subscription | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly bus: ProctoringEventBus,
    private readonly wsAuth: ProctoringWsAuthService,
    private readonly examsService: ExamsService,
    private readonly examStore: ExamStoreService,
  ) {}

  onModuleInit(): void {
    this.busSubscription = this.bus.events$.subscribe((event) => this.dispatchBusEvent(event));

    this.heartbeatTimer = setInterval(() => {
      for (const [client, state] of this.resolvedStates) {
        if (!state.alive) {
          client.terminate();
          continue;
        }
        state.alive = false;
        try {
          client.ping();
        } catch {
          client.terminate();
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref();
    }
  }

  onModuleDestroy(): void {
    this.busSubscription?.unsubscribe();
    this.busSubscription = null;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.resolvedStates.keys()) {
      try {
        client.close(1001, 'Máy chủ đang dừng');
      } catch {
        // bỏ qua
      }
    }
  }

  // ===========================================================================
  // VÒNG ĐỜI KẾT NỐI: XÁC THỰC JWT NGAY KHI BẮT TAY
  // ===========================================================================

  handleConnection(client: WebSocket, request: IncomingMessage): void {
    const creds = extractWsHandshakeCredentials(request);
    const statePromise = this.wsAuth
      .authenticate(creds)
      .then((auth): ClientState => {
        const state: ClientState = {
          auth,
          creds,
          actor: this.wsAuth.buildActor(auth, creds),
          rooms: new Set<string>(),
          alive: true,
        };
        this.resolvedStates.set(client, state);
        client.on('pong', () => {
          state.alive = true;
        });
        this.send(client, 'ws:ready', {
          userId: auth.userId,
          activeRole: auth.activeRole,
          serverNow: new Date().toISOString(),
        });
        return state;
      })
      .catch((err: unknown) => {
        const code = err instanceof AppException ? err.errorCode : 'AUTH_UNAUTHORIZED';
        const message =
          err instanceof AppException ? err.message : 'Phiên đăng nhập không hợp lệ.';
        this.send(client, 'ws:error', { event: 'handshake', code, message });
        const closeCode =
          code === 'RBAC_PERMISSION_DENIED' ? WS_CLOSE_CODES.FORBIDDEN : WS_CLOSE_CODES.UNAUTHORIZED;
        try {
          client.close(closeCode, code);
        } catch {
          client.terminate();
        }
        this.clientStates.delete(client);
        return null;
      });

    this.clientStates.set(client, statePromise);
  }

  handleDisconnect(client: WebSocket): void {
    const state = this.resolvedStates.get(client);
    if (state) {
      for (const room of state.rooms) {
        this.leaveRoom(client, room);
      }
    }
    this.resolvedStates.delete(client);
    this.clientStates.delete(client);
  }

  // ===========================================================================
  // CLIENT -> SERVER
  // ===========================================================================

  @SubscribeMessage('proctor:join')
  async onProctorJoin(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;

    const sessionId = readStringField(data, 'sessionId');
    if (!sessionId) {
      this.sendError(client, 'proctor:join', 'VALIDATION_ERROR', 'Thiếu mã ca thi (sessionId).');
      return;
    }

    try {
      const scope = this.wsAuth.buildScope(state.auth, PROCTOR_PERMISSIONS, state.actor);
      if (!scope) {
        throw new AppException(
          'RBAC_PERMISSION_DENIED',
          `Vai trò '${state.auth.activeRole}' không có quyền Giám sát thi (EXAM_PROCTOR).`,
        );
      }
      // Cùng kiểm tra DataScope lớp tổ chức ca thi như REST GET /exams/sessions/:id/monitor
      const snapshot = await this.examsService.getSessionMonitor(sessionId, state.auth, scope);
      this.joinRoom(client, state, sessionRoom(sessionId));
      this.send(client, 'proctor:joined', { sessionId, snapshot });
    } catch (err) {
      this.sendAppError(client, 'proctor:join', err);
    }
  }

  @SubscribeMessage('proctor:leave')
  async onProctorLeave(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;
    const sessionId = readStringField(data, 'sessionId');
    if (!sessionId) return;
    this.leaveRoom(client, sessionRoom(sessionId));
    state.rooms.delete(sessionRoom(sessionId));
  }

  @SubscribeMessage('attempt:join')
  async onAttemptJoin(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;

    const attemptId = readStringField(data, 'attemptId');
    if (!attemptId) {
      this.sendError(client, 'attempt:join', 'VALIDATION_ERROR', 'Thiếu mã lượt thi (attemptId).');
      return;
    }

    try {
      const scope = this.wsAuth.buildScope(state.auth, LEARNER_PERMISSIONS, state.actor);
      if (!scope) {
        throw new AppException('RBAC_PERMISSION_DENIED');
      }
      const attempt = this.examStore.getAttempt(attemptId);
      if (!attempt) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
      }
      if (attempt.learnerId !== state.auth.userId) {
        throw new AppException(
          'DATA_SCOPE_FORBIDDEN',
          'Bạn không được phép theo dõi lượt làm bài thi của thí sinh khác.',
        );
      }
      const session = this.examStore.getSession(attempt.sessionId);
      const maxViolations = Math.max(1, session?.maxViolations ?? 3);

      this.joinRoom(client, state, attemptRoom(attemptId));
      this.send(client, 'attempt:joined', {
        attemptId,
        sessionId: attempt.sessionId,
        status: attempt.status,
        violationCount: attempt.violationCount,
        maxViolations,
      });

      // Thí sinh kết nối lại sau khi đã bị đình chỉ → khóa màn hình ngay
      if (attempt.status === 'SUSPENDED') {
        const lastVio = this.examStore.getLastViolationByAttempt(attempt.id);
        const payload: AttemptSuspendedPayload = {
          attemptId,
          sessionId: attempt.sessionId,
          reason: 'Lượt thi đã bị đình chỉ theo quy chế phòng thi.',
          suspendedBy:
            attempt.violationCount >= maxViolations ? 'SYSTEM_AUTO' : 'PROCTOR',
          violationCount: attempt.violationCount,
          maxViolations,
          lastViolationType: lastVio?.violationType ?? null,
          suspendedAt: attempt.submittedAt ?? new Date().toISOString(),
        };
        this.send(client, 'attempt:suspended', payload);
      }
    } catch (err) {
      this.sendAppError(client, 'attempt:join', err);
    }
  }

  @SubscribeMessage('attempt:leave')
  async onAttemptLeave(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;
    const attemptId = readStringField(data, 'attemptId');
    if (!attemptId) return;
    this.leaveRoom(client, attemptRoom(attemptId));
    state.rooms.delete(attemptRoom(attemptId));
  }

  /** Kênh ghi vi phạm qua WS (docs/API.md §3.2 `exam:violation`) — dùng chung nghiệp vụ với REST */
  @SubscribeMessage('exam:violation')
  async onExamViolation(
    @ConnectedSocket() client: WebSocket,
    @MessageBody() data: unknown,
  ): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;

    const attemptId = readStringField(data, 'attemptId');
    const type = readStringField(data, 'type') ?? readStringField(data, 'violationType');
    if (!attemptId || !type) {
      this.sendError(
        client,
        'exam:violation',
        'VALIDATION_ERROR',
        'Thiếu attemptId hoặc loại vi phạm (type).',
      );
      return;
    }

    try {
      const scope = this.wsAuth.buildScope(state.auth, LEARNER_PERMISSIONS, state.actor);
      if (!scope) {
        throw new AppException('RBAC_PERMISSION_DENIED');
      }
      const rawDetails =
        data && typeof data === 'object' ? (data as Record<string, unknown>).details : undefined;
      const result = await this.examsService.recordViolation(
        attemptId,
        {
          violationType: type,
          details: typeof rawDetails === 'string' ? rawDetails.slice(0, 1000) : undefined,
        },
        state.auth,
        state.actor,
      );
      this.send(client, 'exam:violation-ack', result);
    } catch (err) {
      this.sendAppError(client, 'exam:violation', err);
    }
  }

  @SubscribeMessage('ping')
  async onPing(@ConnectedSocket() client: WebSocket): Promise<void> {
    const state = await this.requireState(client);
    if (!state) return;
    state.alive = true;
    this.send(client, 'pong', { serverNow: new Date().toISOString() });
  }

  // ===========================================================================
  // SERVER -> CLIENT (TỪ BUS SỰ KIỆN NGHIỆP VỤ THI)
  // ===========================================================================

  private dispatchBusEvent(event: ProctoringBusEvent): void {
    this.broadcast(sessionRoom(event.sessionId), 'proctor:session-update', event.sessionUpdate);
    if (event.suspended) {
      this.broadcast(attemptRoom(event.attemptId), 'attempt:suspended', event.suspended);
    }
  }

  /** Số client đang ở trong phòng (phục vụ kiểm thử / giám sát vận hành) */
  public getRoomSize(room: string): number {
    return this.rooms.get(room)?.size ?? 0;
  }

  // ===========================================================================
  // HELPERS
  // ===========================================================================

  private async requireState(client: WebSocket): Promise<ClientState | null> {
    const pending = this.clientStates.get(client);
    if (!pending) return null;
    const state = await pending;
    return state && client.readyState === WebSocket.OPEN ? state : null;
  }

  private joinRoom(client: WebSocket, state: ClientState, room: string): void {
    if (!state.rooms.has(room) && state.rooms.size >= MAX_ROOMS_PER_CLIENT) {
      throw new AppException(
        'VALIDATION_ERROR',
        `Mỗi kết nối chỉ được theo dõi tối đa ${MAX_ROOMS_PER_CLIENT} phòng.`,
      );
    }
    let members = this.rooms.get(room);
    if (!members) {
      members = new Set<WebSocket>();
      this.rooms.set(room, members);
    }
    members.add(client);
    state.rooms.add(room);
  }

  private leaveRoom(client: WebSocket, room: string): void {
    const members = this.rooms.get(room);
    if (!members) return;
    members.delete(client);
    if (members.size === 0) {
      this.rooms.delete(room);
    }
  }

  private broadcast(room: string, event: string, data: unknown): void {
    const members = this.rooms.get(room);
    if (!members || members.size === 0) return;
    const frame = JSON.stringify({ event, data });
    for (const client of members) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(frame);
      }
    }
  }

  private send(client: WebSocket, event: string, data: unknown): void {
    if (client.readyState !== WebSocket.OPEN) return;
    try {
      client.send(JSON.stringify({ event, data }));
    } catch (err) {
      this.logger.warn(
        `Không gửi được sự kiện ${event}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private sendError(client: WebSocket, event: string, code: string, message: string): void {
    this.send(client, 'ws:error', { event, code, message });
  }

  private sendAppError(client: WebSocket, event: string, err: unknown): void {
    if (err instanceof AppException) {
      this.sendError(client, event, err.errorCode, err.message);
      return;
    }
    this.logger.error(
      `Lỗi xử lý sự kiện ${event}: ${err instanceof Error ? err.message : String(err)}`,
    );
    this.sendError(client, event, 'INTERNAL_ERROR', 'Lỗi hệ thống khi xử lý yêu cầu giám sát.');
  }
}
