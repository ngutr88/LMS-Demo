'use client';

/**
 * Client WebSocket Giám sát thi thời gian thực `/ws/proctoring` (FR-EXM-04 — docs/API.md §3.2).
 *
 * - Dùng `WebSocket` native của trình duyệt (0 thư viện ngoài, 0 CDN).
 * - Xác thực bằng access token hiện hành của `apiClient` qua query `?token=` (trình duyệt không cho
 *   đặt header khi nâng cấp WebSocket) + `?role=` theo vai trò đang hoạt động.
 * - Tự kết nối lại với backoff lũy thừa có jitter (1s → 2s → 4s … tối đa 30s); tự join lại các phòng.
 * - Mã đóng 4401 (token hết hạn/không hợp lệ) → thử lại có backoff, mỗi lần đọc access token MỚI NHẤT
 *   từ `apiClient` (được làm mới tự động bởi các lời gọi REST/polling); quá `maxAuthRetries` thì dừng.
 *   4403 (sai vai trò) → dừng hẳn, để polling dự phòng tiếp quản.
 */

import { apiClient } from '@lms/api-client';
import type {
  ExamAttemptStatus,
  ExamSessionMonitorDto,
  ExamSessionProctoringItemDto,
  ExamViolationType,
  RecordExamViolationResponseDto,
} from '@lms/shared-types';

export type ProctoringSocketStatus =
  | 'idle'
  | 'connecting'
  | 'open'
  | 'reconnecting'
  | 'closed'
  | 'unauthorized';

export const PROCTORING_SOCKET_STATUS_LABELS_VN: Record<ProctoringSocketStatus, string> = {
  idle: 'Chưa kết nối thời gian thực',
  connecting: 'Đang kết nối thời gian thực…',
  open: 'Trực tiếp qua WebSocket',
  reconnecting: 'Mất kết nối — đang thử lại',
  closed: 'Đã ngắt kết nối thời gian thực',
  unauthorized: 'Không xác thực được kênh thời gian thực',
};

export interface ProctorSessionCounters {
  totalAttempts: number;
  inProgress: number;
  submitted: number;
  warned: number;
  suspended: number;
  pendingEssayGrading: number;
}

export interface ProctorCandidateEvent {
  kind: 'STARTED' | 'VIOLATION' | 'SUSPENDED' | 'SUBMITTED' | 'AUTO_SUBMITTED';
  attemptId: string;
  learnerId: string;
  learnerName: string;
  unitName: string | null;
  employeeCode: string | null;
  answeredCount: number;
  totalQuestions: number;
  violationCount: number;
  maxViolations: number;
  lastViolationType: ExamViolationType | null;
  status: ExamAttemptStatus;
  occurredAt: string;
}

export interface ProctorSessionUpdatePayload {
  sessionId: string;
  serverNow: string;
  counters: ProctorSessionCounters;
  candidateEvent: ProctorCandidateEvent;
  attempt: ExamSessionProctoringItemDto;
}

export interface AttemptSuspendedPayload {
  attemptId: string;
  sessionId: string;
  reason: string;
  suspendedBy: 'SYSTEM_AUTO' | 'PROCTOR';
  violationCount: number;
  maxViolations: number;
  lastViolationType: ExamViolationType | null;
  suspendedAt: string;
}

export interface ProctoringSocketErrorPayload {
  event: string;
  code: string;
  message: string;
}

export interface ProctoringServerEvents {
  'ws:ready': { userId: string; activeRole: string; serverNow: string };
  'ws:error': ProctoringSocketErrorPayload;
  'proctor:joined': { sessionId: string; snapshot: ExamSessionMonitorDto };
  'proctor:session-update': ProctorSessionUpdatePayload;
  'attempt:joined': {
    attemptId: string;
    sessionId: string;
    status: ExamAttemptStatus;
    violationCount: number;
    maxViolations: number;
  };
  'attempt:suspended': AttemptSuspendedPayload;
  'exam:violation-ack': RecordExamViolationResponseDto;
  pong: { serverNow: string };
}

type ServerEventName = keyof ProctoringServerEvents;
type Listener<E extends ServerEventName> = (data: ProctoringServerEvents[E]) => void;

const WS_PATH = '/ws/proctoring';
const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;
const CLIENT_PING_MS = 25_000;

/**
 * Xác định URL WebSocket:
 * 1. `NEXT_PUBLIC_WS_URL` (ví dụ `wss://lms.vbs.edu.vn/ws/proctoring`) nếu được cấu hình.
 * 2. Gốc của `NEXT_PUBLIC_API_URL` khi là URL tuyệt đối (dev: API chạy cổng 4000 riêng).
 * 3. Cùng origin với trang (Nginx proxy `/ws/` → API).
 */
export function resolveProctoringSocketUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL;
  if (explicit && /^wss?:\/\//i.test(explicit)) {
    return explicit.replace(/\/+$/, '');
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      const parsed = new URL(apiUrl);
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${parsed.host}${WS_PATH}`;
    } catch {
      // rơi xuống cùng origin
    }
  }

  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${WS_PATH}`;
  }
  return `ws://127.0.0.1:4000${WS_PATH}`;
}

export interface ProctoringSocketOptions {
  /** Ghi đè URL (kiểm thử) */
  url?: string;
  /** Lấy access token mới nhất mỗi lần (kết nối lại sau khi token được làm mới) */
  getToken?: () => string | null;
  getRole?: () => string | null;
  onStatusChange?: (status: ProctoringSocketStatus) => void;
  /** Tối đa số lần thử liên tiếp khi nhận 4401 trước khi dừng hẳn */
  maxAuthRetries?: number;
}

export class ProctoringSocket {
  private ws: WebSocket | null = null;
  private status: ProctoringSocketStatus = 'idle';
  private attempt = 0;
  private authFailures = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private manuallyClosed = false;
  private readonly sessionRooms = new Set<string>();
  private readonly attemptRooms = new Set<string>();
  private readonly listeners = new Map<ServerEventName, Set<(data: unknown) => void>>();
  private readonly statusListeners = new Set<(s: ProctoringSocketStatus) => void>();

  constructor(private readonly options: ProctoringSocketOptions = {}) {
    if (options.onStatusChange) {
      this.statusListeners.add(options.onStatusChange);
    }
  }

  public getStatus(): ProctoringSocketStatus {
    return this.status;
  }

  public connect(): void {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    this.manuallyClosed = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.openSocket();
  }

  public disconnect(): void {
    this.manuallyClosed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'client-close');
      } catch {
        // bỏ qua
      }
      this.ws = null;
    }
    this.setStatus('closed');
  }

  public joinSession(sessionId: string): void {
    this.sessionRooms.add(sessionId);
    this.sendFrame('proctor:join', { sessionId });
  }

  public leaveSession(sessionId: string): void {
    this.sessionRooms.delete(sessionId);
    this.sendFrame('proctor:leave', { sessionId });
  }

  public joinAttempt(attemptId: string): void {
    this.attemptRooms.add(attemptId);
    this.sendFrame('attempt:join', { attemptId });
  }

  public leaveAttempt(attemptId: string): void {
    this.attemptRooms.delete(attemptId);
    this.sendFrame('attempt:leave', { attemptId });
  }

  public on<E extends ServerEventName>(event: E, listener: Listener<E>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = listener as (data: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  public onStatus(listener: (s: ProctoringSocketStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  // ---------------------------------------------------------------------------

  private openSocket(): void {
    const token = (this.options.getToken ?? (() => apiClient.getAccessToken()))();
    if (!token) {
      this.setStatus('unauthorized');
      this.scheduleReconnect();
      return;
    }
    const role = (this.options.getRole ?? (() => apiClient.getActiveRole()))();
    const base = this.options.url ?? resolveProctoringSocketUrl();
    const params = new URLSearchParams({ token });
    if (role) params.set('role', role);

    this.setStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(`${base}?${params.toString()}`);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onmessage = (ev: MessageEvent) => {
      let frame: { event?: string; data?: unknown };
      try {
        frame = JSON.parse(typeof ev.data === 'string' ? ev.data : '') as typeof frame;
      } catch {
        return;
      }
      if (!frame || typeof frame.event !== 'string') return;

      if (frame.event === 'ws:ready') {
        this.attempt = 0;
        this.authFailures = 0;
        this.setStatus('open');
        this.rejoinRooms();
        this.startPing();
      }
      this.emit(frame.event as ServerEventName, frame.data);
    };

    ws.onclose = (ev: CloseEvent) => {
      if (this.ws === ws) this.ws = null;
      this.stopPing();
      if (this.manuallyClosed) {
        this.setStatus('closed');
        return;
      }
      if (ev.code === 4403) {
        // Vai trò không hợp lệ: không thử lại vô hạn — polling dự phòng tiếp quản
        this.setStatus('unauthorized');
        return;
      }
      if (ev.code === 4401) {
        this.authFailures += 1;
        const maxAuth = this.options.maxAuthRetries ?? 5;
        if (this.authFailures > maxAuth) {
          this.setStatus('unauthorized');
          return;
        }
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose sẽ được gọi ngay sau đó và xử lý kết nối lại
    };
  }

  private scheduleReconnect(): void {
    if (this.manuallyClosed) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.min(this.attempt, 6));
    const delay = Math.round(exp / 2 + Math.random() * (exp / 2));
    this.attempt += 1;
    if (this.status !== 'unauthorized') this.setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private rejoinRooms(): void {
    for (const sessionId of this.sessionRooms) {
      this.sendFrame('proctor:join', { sessionId });
    }
    for (const attemptId of this.attemptRooms) {
      this.sendFrame('attempt:join', { attemptId });
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => this.sendFrame('ping', {}), CLIENT_PING_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendFrame(event: string, data: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.status === 'open') {
      this.ws.send(JSON.stringify({ event, data }));
    }
    // Chưa mở: phòng đã được ghi nhớ và sẽ join lại khi nhận ws:ready
  }

  private emit(event: ServerEventName, data: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(data);
      } catch {
        // listener lỗi không làm sập kênh realtime
      }
    }
  }

  private setStatus(next: ProctoringSocketStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const fn of this.statusListeners) {
      try {
        fn(next);
      } catch {
        // bỏ qua
      }
    }
  }
}

export function createProctoringSocket(options?: ProctoringSocketOptions): ProctoringSocket {
  return new ProctoringSocket(options);
}
