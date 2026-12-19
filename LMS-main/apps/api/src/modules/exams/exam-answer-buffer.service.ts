import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createClient } from 'redis';
import * as net from 'net';
import * as tls from 'tls';
import type { ExamAnswerSyncSource } from '@lms/shared-types';
import {
  ExamStoreService,
  type BatchUpsertExamAnswerItem,
} from '../../storage/exam-store.service';

type BufferedAnswer = { value: unknown; savedAt: string; dirty: boolean };

export interface BufferedAttemptState {
  attemptId: string;
  answers: Map<string, BufferedAnswer>;
  revision: number;
  flaggedQuestionIds: string[] | undefined;
  flaggedDirty: boolean;
  lastSyncedAt: string;
  lastSyncSource: ExamAnswerSyncSource;
}

/**
 * Lightweight RESP2 client không cần cài đặt package ngoài (`ioredis`/`redis`),
 * kết nối trực tiếp tới `REDIS_URL` khi triển khai Production/Docker để đồng bộ
 * Redis Hash `exam:attempt:{attemptId}:answers` (`O(1)`, `< 5ms` — docs/BE.md §4.3).
 * Nếu không cấu hình `REDIS_URL` hoặc kết nối không sẵn sàng, tự động vận hành trên
 * In-Memory O(1) Hash Map chuẩn + Write-Behind Batch Flush xuống `ExamStoreService`.
 */
class LightweightRespRedisMirror {
  private socket: net.Socket | tls.TLSSocket | null = null;
  private connected = false;

  async connect(redisUrl: string, timeoutMs = 800): Promise<boolean> {
    let parsed: URL;
    try {
      parsed = new URL(redisUrl);
    } catch {
      return false;
    }

    const isTls = parsed.protocol === 'rediss:';
    const host = parsed.hostname || '127.0.0.1';
    const port = Number(parsed.port || 6379);
    const password = parsed.password ? decodeURIComponent(parsed.password) : '';
    const username = parsed.username ? decodeURIComponent(parsed.username) : '';

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const sock = isTls
        ? tls.connect({ host, port, servername: host, rejectUnauthorized: false })
        : net.createConnection({ host, port });

      const timer = setTimeout(() => {
        sock.destroy();
        finish(false);
      }, timeoutMs);

      sock.on('error', () => {
        clearTimeout(timer);
        this.connected = false;
        finish(false);
      });

      sock.on('close', () => {
        this.connected = false;
      });

      sock.once('connect', () => {
        clearTimeout(timer);
        this.socket = sock;
        this.connected = true;
        if (password) {
          const authArgs = username ? ['AUTH', username, password] : ['AUTH', password];
          this.fireAndForget(authArgs);
        }
        const dbIndex = parsed.pathname?.replace(/^\//, '');
        if (dbIndex && /^\d+$/.test(dbIndex) && dbIndex !== '0') {
          this.fireAndForget(['SELECT', dbIndex]);
        }
        // Drain responses so socket buffer never fills up
        sock.on('data', () => undefined);
        finish(true);
      });
    });
  }

  public isReady(): boolean {
    return Boolean(this.connected && this.socket && !this.socket.destroyed);
  }

  public fireAndForget(args: string[]): void {
    if (!this.isReady() || !this.socket) return;
    let payload = `*${args.length}\r\n`;
    for (const arg of args) {
      const byteLen = Buffer.byteLength(arg, 'utf8');
      payload += `$${byteLen}\r\n${arg}\r\n`;
    }
    try {
      this.socket.write(payload);
    } catch {
      this.connected = false;
    }
  }

  public close(): void {
    this.connected = false;
    if (this.socket && !this.socket.destroyed) {
      this.socket.end();
      this.socket.destroy();
    }
    this.socket = null;
  }
}

@Injectable()
export class ExamAnswerBufferService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExamAnswerBufferService.name);
  private readonly attemptBuffers = new Map<string, BufferedAttemptState>();
  private readonly dirtyAttemptIds = new Set<string>();
  private readonly forced = new Map<string, Promise<number>>();
  private readonly queue = new Map<string, {
    resolve: (count: number) => void;
    reject: (error: unknown) => void;
  }>();
  private readonly pendingWrites = new Map<string, Promise<void>>();
  private clusterRedis?: ReturnType<typeof createClient>;
  private readonly mirrors = new Map<string, Promise<unknown>>();
  private readonly redisMirror = new LightweightRespRedisMirror();

  private flushIntervalTimer: NodeJS.Timeout | null = null;
  private flushInFlight: Promise<number> | null = null;
  private flushIntervalMs = 3000;
  private bufferBackend: 'redis+memory' | 'in-memory' = 'in-memory';

  constructor(private readonly examStore: ExamStoreService) {}

  async onModuleInit(): Promise<void> {
    const rawFlushMs = Number(process.env.EXAM_ANSWER_FLUSH_MS || 3000);
    this.flushIntervalMs = Number.isFinite(rawFlushMs)
      ? Math.min(15000, Math.max(250, rawFlushMs))
      : 3000;

    const redisUrl = process.env.REDIS_URL?.trim();
    const isTestEnv = process.env.NODE_ENV === 'test' && process.env.STORAGE_MODE !== 'postgres';
    if (process.env.EXAM_CLUSTER_ID && !isTestEnv) {
      if (!redisUrl) throw new Error('Cụm thi cần REDIS_URL để khôi phục bài thi');
      const client = createClient({ url: redisUrl, disableOfflineQueue: true });
      client.on('error', () => this.logger.error('Mất kết nối Redis của cụm thi'));
      await client.connect();
      this.clusterRedis = client;
      this.bufferBackend = 'redis+memory';
    } else if (redisUrl && !isTestEnv) {
      const ok = await this.redisMirror.connect(redisUrl);
      if (ok) {
        this.bufferBackend = 'redis+memory';
        this.logger.log(
          `Đã kết nối Redis Answer Buffer kèm Write-Behind Batch mỗi ${this.flushIntervalMs}ms.`,
        );
      } else {
        this.bufferBackend = 'in-memory';
        this.logger.warn(
          `Không kết nối được REDIS_URL — dùng In-Memory O(1) Answer Buffer kèm Write-Behind Batch mỗi ${this.flushIntervalMs}ms.`,
        );
      }
    }

    this.flushIntervalTimer = setInterval(() => {
      void this.flushAllDirty().catch((err: unknown) => {
        this.logger.error(
          `Lỗi Write-Behind flush đáp án phòng thi: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }, this.flushIntervalMs);

    // Không giữ event loop của Jest mở chỉ vì background timer
    if (typeof this.flushIntervalTimer.unref === 'function') {
      this.flushIntervalTimer.unref();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.flushIntervalTimer) {
      clearInterval(this.flushIntervalTimer);
      this.flushIntervalTimer = null;
    }
    await Promise.allSettled(this.forced.values());
    await Promise.allSettled(new Set(this.pendingWrites.values()));
    if (this.flushInFlight) await this.flushInFlight.catch(() => undefined);
    await this.flushAllDirty().catch(() => undefined);
    this.redisMirror.close();
    if (this.clusterRedis?.isOpen) await this.clusterRedis.quit();
  }

  public getBackendMode(): 'redis+memory' | 'in-memory' {
    return this.bufferBackend;
  }

  // Các worker cùng cụm dùng chung khóa. Chỉ worker sở hữu lượt thi được ghi.
  private clusterKey(attemptId: string) {
    return 'exam:' + process.env.EXAM_CLUSTER_ID + ':attempt:' + attemptId + ':answers';
  }

  /** Đợi lệnh ghi của lượt lưu hiện tại, không đọc Redis trên đường lưu. */
  public async confirmMirror(attemptId: string): Promise<void> {
    const pending = this.mirrors.get(attemptId);
    if (pending) await pending;
  }

  /** Gọi một lần sau khi nạp PostgreSQL, trước khi tiếp nhận lưu hoặc thu bài. */
  public async recoverAttempt(attemptId: string): Promise<void> {
    if (!this.clusterRedis || this.attemptBuffers.has(attemptId)) return;
    const attempt = this.examStore.getAttempt(attemptId);
    if (!attempt || attempt.status !== 'IN_PROGRESS') return;
    const row = await this.clusterRedis.hGetAll(this.clusterKey(attemptId));
    if (this.attemptBuffers.has(attemptId) || !row._savedAt) return;
    const cutoff = attempt.lastSyncedAt ? Date.parse(attempt.lastSyncedAt) : -Infinity;
    if (Date.parse(row._savedAt) < cutoff) return;
    const allowed = new Set(attempt.paperQuestionOrder.length
      ? attempt.paperQuestionOrder
      : this.examStore.getPaper(this.examStore.getSession(attempt.sessionId)?.paperId)?.questionIds ?? []);
    const answers: Record<string, unknown> = {};
    for (const id of allowed) {
      // Một câu cũ không được ghi đè PostgreSQL chỉ vì câu khác vừa được sửa.
      if (row[id] !== undefined && Date.parse(row['_at:' + id]) >= cutoff) {
        answers[id] = JSON.parse(row[id]);
      }
    }
    const flags: unknown = row._flags ? JSON.parse(row._flags) : undefined;
    const flaggedQuestionIds = Array.isArray(flags) && Date.parse(row._flagsAt) >= cutoff
      ? flags.filter((id): id is string => typeof id === 'string' && allowed.has(id))
      : undefined;
    if (Object.keys(answers).length || flaggedQuestionIds !== undefined) {
      this.bufferAnswers({
        attemptId, answers, flaggedQuestionIds, existingAnswers: attempt.answers,
        existingFlaggedQuestionIds: attempt.flaggedQuestionIds, savedAt: row._savedAt,
      }, true);
    }
  }

  private cloneVal<T>(val: T): T {
    if (val === null || val === undefined || typeof val !== 'object') return val;
    return JSON.parse(JSON.stringify(val)) as T;
  }

  private ensureState(
    attemptId: string,
    seedAnswers?: Record<string, unknown>,
    seedFlagged?: string[],
  ): BufferedAttemptState {
    let state = this.attemptBuffers.get(attemptId);
    if (!state) {
      state = {
        attemptId,
        answers: new Map(),
        revision: 0,
        flaggedQuestionIds: seedFlagged ? [...seedFlagged] : undefined,
        flaggedDirty: false,
        lastSyncedAt: new Date().toISOString(),
        lastSyncSource: 'REALTIME',
      };
      const initialAnswers = seedAnswers ?? this.examStore.getAttempt(attemptId)?.answers;
      if (initialAnswers) {
        const ts = state.lastSyncedAt;
        for (const [qid, val] of Object.entries(initialAnswers)) {
          state.answers.set(qid, {
            value: this.cloneVal(val),
            savedAt: ts,
            dirty: false,
          });
        }
      }
      this.attemptBuffers.set(attemptId, state);
    }
    return state;
  }

  /**
   * Ghi tức thì O(1) đáp án & danh sách đánh dấu câu hỏi vào bộ đệm tốc độ cao
   * (hỗ trợ cả `REALTIME` từng câu lẫn đồng bộ bù hàng loạt `INDEXEDDB_RESYNC` khi có sóng 4G lại).
   */
  public bufferAnswers(input: {
    attemptId: string;
    existingAnswers?: Record<string, unknown>;
    existingFlaggedQuestionIds?: string[];
    answers: Record<string, unknown>;
    flaggedQuestionIds?: string[];
    syncSource?: ExamAnswerSyncSource;
    savedAt?: string;
  }, recovering = false): {
    savedAt: string;
    answerCount: number;
    flaggedQuestionIds: string[];
  } {
    const savedAt = input.savedAt ?? new Date().toISOString();
    const state = this.ensureState(
      input.attemptId,
      input.existingAnswers,
      input.existingFlaggedQuestionIds,
    );

    state.revision++;
    const redisHsetArgs: string[] = [`HSET`, `exam:attempt:${input.attemptId}:answers`];
    let hasAnswerWrites = false;
    const fields: Record<string, string> | undefined =
      this.clusterRedis && !recovering ? { _savedAt: savedAt } : undefined;

    for (const [questionId, answerVal] of Object.entries(input.answers)) {
      if (!questionId.trim()) continue;
      state.answers.set(questionId, {
        value: this.cloneVal(answerVal),
        savedAt,
        dirty: true,
      });
      if (this.redisMirror.isReady()) redisHsetArgs.push(questionId, JSON.stringify(answerVal ?? null));
      if (fields) {
        fields[questionId] = JSON.stringify(answerVal ?? null);
        fields['_at:' + questionId] = savedAt;
      }
      hasAnswerWrites = true;
    }

    if (input.flaggedQuestionIds !== undefined) {
      const uniqueFlags = Array.from(
        new Set(input.flaggedQuestionIds.map((id) => id.trim()).filter(Boolean)),
      );
      if (fields) {
        fields._flags = JSON.stringify(uniqueFlags);
        fields._flagsAt = savedAt;
      }
      const previous = state.flaggedQuestionIds ?? [];
      if (previous.length !== uniqueFlags.length || uniqueFlags.some((id, i) => previous[i] !== id)) {
        const changed = new Set(previous);
        for (const id of uniqueFlags) {
          if (!changed.delete(id)) changed.add(id);
        }
        for (const id of changed) {
          const entry = state.answers.get(id);
          if (entry) state.answers.set(id, { ...entry, dirty: true });
        }
        state.flaggedQuestionIds = uniqueFlags;
        state.flaggedDirty = true;
      }

      if (this.redisMirror.isReady()) {
        this.redisMirror.fireAndForget([
          'SET',
          `exam:attempt:${input.attemptId}:flags`,
          JSON.stringify(uniqueFlags),
          'EX',
          '21600',
        ]);
      }
    }

    state.lastSyncedAt = savedAt;
    state.lastSyncSource = input.syncSource ?? 'REALTIME';
    this.dirtyAttemptIds.add(input.attemptId);

    if (fields && this.clusterRedis) {
      fields._count = String(state.answers.size);
      const key = this.clusterKey(input.attemptId);
      const pending = this.clusterRedis.multi().hSet(key, fields).expire(key, 21600).exec();
      this.mirrors.set(input.attemptId, pending);
      // Một số luồng nộp ghi PostgreSQL ngay và không cần chờ Redis.
      void pending.catch(() => this.logger.error('Không ghi được bộ đệm Redis của cụm thi'));
    }
    if (hasAnswerWrites && this.redisMirror.isReady()) {
      this.redisMirror.fireAndForget(redisHsetArgs);
      this.redisMirror.fireAndForget([
        'EXPIRE',
        `exam:attempt:${input.attemptId}:answers`,
        '21600',
      ]);
    }

    const flaggedQuestionIds = state.flaggedQuestionIds
      ? [...state.flaggedQuestionIds]
      : input.existingFlaggedQuestionIds
        ? [...input.existingFlaggedQuestionIds]
        : [];

    return {
      savedAt,
      answerCount: state.answers.size,
      flaggedQuestionIds,
    };
  }

  /**
   * Đọc tức thì tập đáp án hợp nhất (Store + Buffer chưa kịp flush) cho 1 lượt thi.
   */
  public getMergedSnapshot(
    attemptId: string,
    storeAnswers: Record<string, unknown>,
    storeFlaggedIds: string[],
  ): {
    answers: Record<string, unknown>;
    flaggedQuestionIds: string[];
    answerCount: number;
  } {
    const merged: Record<string, unknown> = {};
    for (const [qid, val] of Object.entries(storeAnswers)) {
      merged[qid] = this.cloneVal(val);
    }

    const state = this.attemptBuffers.get(attemptId);
    if (state) {
      for (const [qid, entry] of state.answers.entries()) {
        merged[qid] = this.cloneVal(entry.value);
      }
    }

    const flaggedQuestionIds =
      state?.flaggedQuestionIds !== undefined
        ? [...state.flaggedQuestionIds]
        : [...storeFlaggedIds];

    return {
      answers: merged,
      flaggedQuestionIds,
      answerCount: Object.keys(merged).length,
    };
  }

  /**
   * Flush cưỡng bức toàn bộ đáp án đang chờ của 1 lượt thi xuống `ExamStoreService`
   * trước khi chấm điểm nộp bài hoặc thu bài tự động (`0%` thất thoát đáp án!).
   */
  public async flushAttempt(attemptId: string, clearAfterFlush = false): Promise<number> {
    let count = 0;
    // Nộp bài phải chờ đúng lô đang ghi lượt này và ghi nốt mọi thay đổi đến trong lúc chờ.
    while (this.dirtyAttemptIds.has(attemptId)) {
      const pending = this.pendingWrites.get(attemptId);
      if (pending) await pending;
      else count += await this.flushTogether(attemptId);
    }
    if (clearAfterFlush) this.clearAttemptBuffer(attemptId);
    return count;
  }

  // Các bài nộp trong cùng vòng I/O dùng chung giao dịch ghi phần còn bẩn.
  // Sau khi chờ, flushAttempt vẫn kiểm tra lại revision trước khi cho chấm.
  private flushTogether(id: string): Promise<number> {
    const existing = this.forced.get(id);
    if (existing) return existing;
    const result = new Promise<number>((resolve, reject) => {
      this.queue.set(id, { resolve, reject });
      if (this.queue.size === 1) setImmediate(() => this.drainForced());
    }).finally(() => this.forced.delete(id));
    this.forced.set(id, result);
    return result;
  }

  private drainForced(): void {
    const queued = Array.from(this.queue.entries());
    this.queue.clear();
    for (let offset = 0; offset < queued.length; offset += 64) {
      const group = queued.slice(offset, offset + 64);
      const targets: string[] = [];
      const counts = new Map<string, number>();
      for (const [id, waiter] of group) {
        const pending = this.pendingWrites.get(id);
        if (pending) {
          pending.then(() => waiter.resolve(0), waiter.reject);
          continue;
        }
        if (!this.dirtyAttemptIds.has(id)) {
          waiter.resolve(0);
          continue;
        }
        targets.push(id);
        let count = 0;
        for (const entry of this.attemptBuffers.get(id)?.answers.values() ?? []) {
          if (entry.dirty) count++;
        }
        counts.set(id, count);
      }
      if (targets.length) {
        this.writeBatch(targets).then(
          () => { for (const [id, waiter] of group) if (counts.has(id)) waiter.resolve(counts.get(id)!); },
          (error) => { for (const [id, waiter] of group) if (counts.has(id)) waiter.reject(error); },
        );
      }
    }
  }

  public async flushAllDirty(): Promise<number> {
    if (this.flushInFlight) return this.flushInFlight;
    const targets = [...this.dirtyAttemptIds].filter((id) => !this.pendingWrites.has(id));
    if (!targets.length) return 0;
    this.flushInFlight = this.writeBatch(targets).finally(() => {
      this.flushInFlight = null;
    });
    return this.flushInFlight;
  }

  private async writeBatch(targets: string[]): Promise<number> {
    const items: BatchUpsertExamAnswerItem[] = [];
    const updates: Array<{
      attemptId: string;
      lastSyncedAt: string;
      flaggedQuestionIds?: string[];
    }> = [];
    const snapshots: Array<{
      state: BufferedAttemptState;
      revision: number;
      entries: BufferedAnswer[];
      flags?: string[];
    }> = [];

    for (const attemptId of targets) {
      const state = this.attemptBuffers.get(attemptId);
      if (!state) {
        this.dirtyAttemptIds.delete(attemptId);
        continue;
      }
      const flags = state.flaggedDirty ? state.flaggedQuestionIds : undefined;
      const flaggedSet = new Set(state.flaggedQuestionIds);
      const entries: BufferedAnswer[] = [];
      for (const [questionId, entry] of state.answers) {
        if (!entry.dirty) continue;
        items.push({
          attemptId, questionId, answer: entry.value, savedAt: entry.savedAt,
          isFlagged: flaggedSet.has(questionId),
        });
        entries.push(entry);
      }
      updates.push({ attemptId, lastSyncedAt: state.lastSyncedAt, flaggedQuestionIds: flags });
      snapshots.push({ state, revision: state.revision, entries, flags });
    }

    if (!updates.length) return 0;
    const pending = this.examStore.batchUpsertAttemptAnswers(items, updates);
    for (const { attemptId } of updates) this.pendingWrites.set(attemptId, pending);
    try {
      await pending;
      for (const { state, revision, entries, flags } of snapshots) {
        // bufferAnswers thay cả đối tượng khi sửa. Không đánh dấu sạch phiên bản mới hơn.
        for (const entry of entries) entry.dirty = false;
        if (flags && flags === state.flaggedQuestionIds) state.flaggedDirty = false;
        if (state.revision === revision && this.attemptBuffers.get(state.attemptId) === state) {
          this.dirtyAttemptIds.delete(state.attemptId);
        }
      }
      return items.length;
    } finally {
      for (const { attemptId } of updates) this.pendingWrites.delete(attemptId);
    }
  }

  public clearAttemptBuffer(attemptId: string): void {
    this.attemptBuffers.delete(attemptId);
    this.mirrors.delete(attemptId);
    if (this.clusterRedis) {
      void this.clusterRedis.del(this.clusterKey(attemptId))
        .catch(() => this.logger.warn('Chưa xóa được bộ đệm Redis của lượt thi'));
    }
    this.dirtyAttemptIds.delete(attemptId);
    if (this.redisMirror.isReady()) {
      this.redisMirror.fireAndForget([
        'DEL',
        `exam:attempt:${attemptId}:answers`,
        `exam:attempt:${attemptId}:flags`,
      ]);
    }
  }
}
