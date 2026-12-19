import type { ChildProcess } from 'node:child_process';
import type { AuditLogDto } from '@lms/shared-types';
import { startExamTiming } from '../exams/exam-timing';
import type { AppendAuditLogInput, AuditLogService } from './audit-log.service';

interface AuditRequest {
  id: number;
  input: AppendAuditLogInput;
  ackOnly?: boolean;
}

interface AuditReply {
  id: number;
  entry?: AuditLogDto;
  ok?: true;
}

type Sent = (error?: Error | null) => void;

// Lệnh send trả false vẫn có thể đã xếp dữ liệu vào hàng đợi IPC. Chỉ gửi
// lô tiếp theo khi callback của lô trước hoàn tất, không gửi lại lô cũ.
// Mỗi bản ghi đã có vòng đời riêng tới khi nhận ACK. Dùng trực tiếp
// callback của IPC, không tạo thêm Promise cho từng phần tử của lô.
function batchSender<T>(send: (items: T[], done: Sent) => void) {
  const queue: Array<{ item: T; sent: Sent }> = [];
  let busy = false;
  function schedule() {
    if (busy || !queue.length) return;
    busy = true;
    setImmediate(() => {
      const batch = queue.splice(0, 128);
      function done(error?: Error | null) {
        for (const task of batch) task.sent(error);
        busy = false;
        schedule();
      }
      try {
        send(batch.map((task) => task.item), done);
      } catch {
        done(new Error('Không gửi được lô nhật ký qua IPC.'));
      }
    });
  }
  return (item: T, sent: Sent) => {
    queue.push({ item, sent });
    schedule();
  };
}

// Chỉ tiến trình cha nối chuỗi băm. Không gửi lại khi mất xác nhận vì có
// thể bản ghi đã được ghi thành công.
export function attachWorkerAudit(child: ChildProcess, service: AuditLogService): () => Promise<void> {
  let pending = 0;
  let draining: Promise<void> | undefined;
  let resolveDrain: (() => void) | undefined;
  const sendReply = batchSender<AuditReply>((items, done) => {
    child.send({ type: 'audit-result', items }, done);
  });
  let failure: Error | undefined;
  // Phần đồng bộ (băm, xếp lô) nằm trong thời gian ghi, không cộng hai chỉ số.
  function prepare(input: AppendAuditLogInput) {
    const end = startExamTiming('audit.prepare');
    try {
      return service.append(input);
    } finally {
      end?.();
    }
  }
  async function append(request: AuditRequest) {
    const reply: AuditReply = { id: request.id };
    const endAppend = startExamTiming('audit.append');
    try {
      const entry = await prepare(request.input);
      if (request.ackOnly) reply.ok = true;
      else reply.entry = entry;
    } catch {
      failure ??= new Error('Không thể ghi nhật ký từ tiến trình thi.');
    } finally {
      endAppend?.();
    }
    const endReply = startExamTiming('audit.reply');
    sendReply(reply, (error) => {
      endReply?.();
      if (error) failure ??= new Error('Không thể gửi xác nhận nhật ký tới tiến trình thi.');
      if (--pending === 0) resolveDrain?.();
    });
  }
  function receive(message: { type: string; items: AuditRequest[] }) {
    if (message?.type !== 'audit' || !Array.isArray(message.items)) return;
    for (const request of message.items) {
      if (!Number.isSafeInteger(request?.id)) continue;
      pending++;
      void append(request);
    }
  }
  child.on('message', receive);
  return async () => {
    child.off('message', receive);
    if (pending) {
      draining ??= new Promise<void>(resolve => { resolveDrain = resolve; });
      await draining;
    }
    if (failure) throw failure;
  };
}

let sequence = 0;
const waiting = new Map<number, (reply?: AuditReply) => void>();
const drained = new Set<() => void>();

// Các bản ghi tự động có thể vẫn đang chờ xác nhận sau phản hồi HTTP.
export async function drainWorkerAudit(): Promise<void> {
  if (waiting.size) await new Promise<void>(resolve => drained.add(resolve));
}

const sendRequest = batchSender<AuditRequest>((items, done) => {
  if (!process.connected || !process.send) return done(new Error('Mất kết nối IPC.'));
  process.send({ type: 'audit', items }, done);
});

function receiveReply(message: { type: string; items: AuditReply[] }) {
  if (message?.type !== 'audit-result' || !Array.isArray(message.items)) return;
  for (const reply of message.items) waiting.get(reply.id)?.(reply);
}

function disconnected() {
  for (const finish of waiting.values()) finish();
}

export function forwardWorkerAudit(input: AppendAuditLogInput): Promise<AuditLogDto>;
export function forwardWorkerAudit(input: AppendAuditLogInput, ackOnly: true): Promise<void>;
export function forwardWorkerAudit(input: AppendAuditLogInput, ackOnly = false): Promise<AuditLogDto | void> {
  return new Promise((resolve, reject) => {
    if (!process.connected || !process.send) {
      reject(new Error('Mất kết nối tới tiến trình ghi nhật ký.'));
      return;
    }
    if (!waiting.size) {
      process.on('message', receiveReply);
      process.once('disconnect', disconnected);
    }
    const request: AuditRequest = { id: ++sequence, input, ackOnly };
    const timer = setTimeout(() => finish(), 60_000);
    function finish(reply?: AuditReply) {
      if (!waiting.delete(request.id)) return;
      clearTimeout(timer);
      if (!waiting.size) {
        process.off('message', receiveReply);
        process.off('disconnect', disconnected);
        for (const resolve of drained) resolve();
        drained.clear();
      }
      if (ackOnly && reply?.ok === true) resolve();
      else if (reply?.entry) resolve(reply.entry);
      else reject(new Error('Không nhận được xác nhận ghi nhật ký.'));
    }
    waiting.set(request.id, finish);
    sendRequest(request, error => { if (error) finish(); });
  });
}
