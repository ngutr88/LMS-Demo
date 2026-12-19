import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ExamSessionProctoringItemDto } from '@lms/shared-types';
import { createClient } from 'redis';
import { Observable, Subject } from 'rxjs';
import { startExamTiming } from '../exams/exam-timing';
import type { ProctoringBusEvent, ProctorSessionCounters } from './proctoring-ws.types';

type Room = { attempts: ExamSessionProctoringItemDto[]; counters: ProctorSessionCounters };

// Một hash cho ca thi, HGETALL đọc đồng thời bộ đếm và các lượt. Không quét
// toàn phòng khi ghi. Mỗi lượt cũ được trừ đúng một lần trước khi cộng bản mới.
const UPDATE_ROOM = `
local key, id = KEYS[1], ARGV[1]
local old = redis.call('HGET', key, id)
local next = cjson.decode(ARGV[2])
local raw = redis.call('HGET', key, '_counts')
local c = raw and cjson.decode(raw) or {
  totalAttempts=0, inProgress=0, submitted=0, suspended=0, warned=0, pendingEssayGrading=0
}
local function add(a, delta)
  c.totalAttempts = c.totalAttempts + delta
  if a.status == 'IN_PROGRESS' then c.inProgress = c.inProgress + delta end
  if a.status == 'SUSPENDED' then c.suspended = c.suspended + delta
  elseif a.violationCount > 0 then c.warned = c.warned + delta end
  if a.status == 'SUBMITTED' or a.status == 'AUTO_SUBMITTED' then
    c.submitted = c.submitted + delta
    if a.requiresManualGrading == true then c.pendingEssayGrading = c.pendingEssayGrading + delta end
  end
end
if old then
  local prev = cjson.decode(old)
  if prev.status ~= 'IN_PROGRESS' or
     (next.status == 'IN_PROGRESS' and prev.violationCount > next.violationCount) then return 0 end
  add(prev, -1)
end
add(next, 1)
local counts = cjson.encode(c)
redis.call('HMSET', key, id, ARGV[2], '_counts', counts)
redis.call('EXPIRE', key, 86400)
if ARGV[4] ~= '' then
  redis.call('PUBLISH', ARGV[3], '[' .. counts .. ',' .. ARGV[2] .. ',' .. ARGV[4] .. ']')
end
return 1
`;

@Injectable()
export class ProctoringEventBus implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProctoringEventBus.name);
  private readonly subject = new Subject<ProctoringBusEvent>();
  public readonly events$: Observable<ProctoringBusEvent> = this.subject.asObservable();
  private publisher?: ReturnType<typeof createClient>;
  private subscriber?: ReturnType<typeof createClient>;
  private channel = '';
  private script = '';
  private readonly writes = new Set<Promise<void>>();
  private writeError?: Error;

  async onModuleInit(): Promise<void> {
    const cluster = process.env.EXAM_CLUSTER_ID;
    if (!cluster) return;
    const url = process.env.REDIS_URL;
    if (!url || !/^[A-Za-z0-9_-]{1,64}$/.test(cluster)) {
      throw new Error('Cần REDIS_URL và EXAM_CLUSTER_ID hợp lệ để giám sát nhiều tiến trình');
    }
    this.channel = 'exam:proctor:' + cluster;
    const writer = createClient({ url, disableOfflineQueue: true });
    const reader = process.env.EXAM_WORKER_INDEX === undefined ? writer.duplicate() : undefined;
    this.publisher = writer;
    this.subscriber = reader;
    for (const client of [reader, writer]) {
      client?.on('error', () => this.logger.error('Mất kết nối Redis giám sát thi'));
    }
    try {
      await Promise.all([writer.connect(), reader?.connect()]);
      this.script = await writer.scriptLoad(UPDATE_ROOM);
      await reader?.subscribe(this.channel, (message) => {
        const end = startExamTiming('events.receive');
        try {
          const [counters, attempt, event]: [ProctorSessionCounters, ExamSessionProctoringItemDto, ProctoringBusEvent] = JSON.parse(message);
          event.sessionUpdate.counters = counters;
          event.sessionUpdate.attempt = attempt;
          // Chỉ tiến trình điều phối phục vụ WebSocket. Không phát lại lên Redis.
          this.subject.next(event);
        } catch {
          this.logger.warn('Bỏ qua sự kiện giám sát thi không hợp lệ');
        } finally {
          end?.();
        }
      });
    } catch (error) {
      await this.closeClients();
      throw error;
    }
  }

  public publish(event: ProctoringBusEvent): void {
    const writer = this.publisher;
    if (!writer) return this.subject.next(event);
    const { attempt, counters: _local, ...rest } = event.sessionUpdate;
    this.write(attempt, JSON.stringify({ ...event, sessionUpdate: rest }));
  }

  seed(attempt: ExamSessionProctoringItemDto): void {
    this.write(attempt, '');
  }

  private write(attempt: ExamSessionProctoringItemDto, payload: string) {
    const writer = this.publisher;
    if (!writer) return;
    const options = {
      keys: [this.channel + ':' + attempt.sessionId],
      arguments: [attempt.attemptId, JSON.stringify(attempt), this.channel, payload],
    };
    // node-redis gom các lệnh cùng vòng I/O. Không chặn luồng REST khi gửi WebSocket.
    const write = writer.evalSha(this.script, options)
      .catch((error: Error) => {
        if (error.message.startsWith('NOSCRIPT')) return writer.eval(UPDATE_ROOM, options);
        throw error;
      })
      .then(() => undefined)
      .catch((error: Error) => {
        this.writeError = error;
        this.logger.error('Không thể ghi sự kiện giám sát thi lên Redis');
      })
      .finally(() => this.writes.delete(write));
    this.writes.add(write);
  }

  async drain(): Promise<void> {
    while (this.writes.size) await Promise.all(this.writes);
    if (this.writeError) {
      const error = this.writeError;
      this.writeError = undefined;
      throw error;
    }
  }

  /** Chỉ gọi sau khi đã kiểm tra quyền và phạm vi dữ liệu của giám thị. */
  async readRoom(sessionId: string): Promise<Room | null> {
    if (!this.publisher) return null;
    const room = await this.publisher.hGetAll(this.channel + ':' + sessionId);
    if (!room._counts) return null;
    const counters = JSON.parse(room._counts);
    delete room._counts;
    const attempts: ExamSessionProctoringItemDto[] = Object.values(room).map((raw) => JSON.parse(raw));
    // Read counts only, never send learners' answers through proctoring.
    const client = this.publisher;
    await Promise.all(attempts.filter(a => a.status === 'IN_PROGRESS').map(async a => {
      const key = 'exam:' + process.env.EXAM_CLUSTER_ID + ':attempt:' + a.attemptId + ':answers';
      const count = await client.hGet(key, '_count');
      if (count != null) a.answeredCount = Number(count);
    }));
    return { counters, attempts };
  }

  private async closeClients(): Promise<void> {
    await Promise.allSettled([this.publisher, this.subscriber].map((c) => c?.isOpen && c.disconnect()));
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.drain();
    } finally {
      await this.closeClients();
      this.subject.complete();
    }
  }
}
