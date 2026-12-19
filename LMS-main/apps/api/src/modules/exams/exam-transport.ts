import type { ChildProcess } from 'node:child_process';
import { IncomingMessage, ServerResponse, type Server, type IncomingHttpHeaders } from 'node:http';
import { Socket } from 'node:net';
import { Readable } from 'node:stream';
import { readReplies, writeReplies, type ExamReply as Reply } from './exam-reply-stream';
import { startExamTiming, startIpcTiming } from './exam-timing';
import { ExamAccessBatch, examAccessSnapshot, type ExamAccessSnapshot } from '../../common/guards/exam-access';

type Call = { id: number; url: string; method: string; headers: IncomingHttpHeaders; body: Buffer | null; access?: ExamAccessSnapshot };
type ReadAccess = (batch?: ExamAccessBatch) => ExamAccessSnapshot;
type Finish = (reply?: Reply) => void;

// One bounded queue per child. Never retry an ambiguous submit.
export class ExamTransport {
  private sequence = 0;
  private closing = false;
  private readonly drained = new Set<() => void>();
  private readonly pending = new Map<number, { finish: Finish; deadline: number; timing: ReturnType<typeof startIpcTiming>; readAccess?: ReadAccess }>();
  private readonly queue: Call[] = [];
  private expiry?: NodeJS.Timeout;
  private scheduled = false;
  constructor(private readonly child: ChildProcess) {
    const receive = (items: Reply[]) => {
      for (const item of items) this.pending.get(item.id)?.finish(item);
    };
    const pipe = child.stdio?.[4];
    if (pipe instanceof Readable) {
      readReplies(pipe, receive, () => {
        // Mất ranh giới khung, đóng phân vùng để ExamPool thay worker.
        // Không gửi lại yêu cầu vì bài có thể đã được chốt.
        this.closing = true;
        child.kill();
      });
    }
    child.on('message', (msg: {type: string; items: Reply[]}) => {
      if (msg?.type !== 'exam-replies') return;
      receive(msg.items);
    });
    child.once('exit', () => {
      this.closing = true;
      for (const task of this.pending.values()) task.finish();
      this.queue.length = 0;
    });
  }

  // Các yêu cầu cùng thời hạn 60 giây, Map giữ thứ tự tiếp nhận.
  // Chỉ cần một bộ hẹn giờ cho mỗi worker, kể cả khi cả phòng cùng vào.
  private readonly expire = () => {
    this.expiry = undefined;
    const now = performance.now();
    for (const task of this.pending.values()) {
      if (task.deadline > now) {
        this.expiry = setTimeout(this.expire, Math.ceil(task.deadline - now));
        break;
      }
      task.finish();
    }
  };

  dispatch(data: Omit<Call, 'id' | 'access'>, done: Finish, step?: string, readAccess?: ReadAccess) {
    if (this.closing || !this.child.connected || this.pending.size >= 1024) return done();
    const id = ++this.sequence;
    const timing = step ? startIpcTiming(step) : undefined;
    const finish: Finish = reply => {
      if (!this.pending.delete(id)) return;
      if (!this.pending.size && this.expiry) {
        clearTimeout(this.expiry);
        this.expiry = undefined;
      }
      if (reply?.workerNs !== undefined) timing?.received(reply.workerNs);
      if (this.closing && !this.pending.size) {
        for (const resolve of this.drained) resolve();
        this.drained.clear();
      }
      done(reply);
    };
    this.pending.set(id, { finish, deadline: performance.now() + 60_000, timing, readAccess });
    this.expiry ??= setTimeout(this.expire, 60_000);
    this.queue.push({ id, ...data });
    if (this.queue.length === 16) this.flush();
    else if (!this.scheduled) {
      this.scheduled = true;
      setImmediate(() => {
        this.scheduled = false;
        this.flush();
      });
    }
  }

  async drain() {
    this.closing = true;
    if (this.pending.size) await new Promise<void>(resolve => this.drained.add(resolve));
  }

  private flush() {
    while (this.queue.length) {
      let measure = false;
      let batch: ExamAccessBatch | undefined;
      const multiple = this.queue.length > 1;
      const items = this.queue.splice(0, 16).filter(item => {
        const task = this.pending.get(item.id);
        if (task?.readAccess) {
          // Đọc quyền sau khi gom lô. Không lưu lại cho yêu cầu tiếp theo.
          const end = startExamTiming('access.prepare');
          try {
            if (multiple) batch ??= new ExamAccessBatch();
            item.access = task.readAccess(batch);
          }
          catch { task.finish(); return false; }
          finally { end?.(); }
        }
        if (task?.timing) measure = true;
        return !!task;
      });
      if (!items.length) continue;
      if (measure) for (const item of items) this.pending.get(item.id)?.timing?.sent();
      const fail = () => { for (const item of items) this.pending.get(item.id)?.finish(); };
      try { this.child.send({ type: 'exam-calls', items, measure }, err => { if (err) fail(); }); }
      catch { fail(); }
    }
  }
}

// Chỉ worker mới có thể gắn nội dung đã đọc đủ từ IPC. JSON không chuẩn
// hoặc dùng bảng mã khác vẫn qua bộ phân tích và bộ lọc lỗi của Express.
export const parsedExamBody = Symbol('parsedExamBody');
export function parseExamBody(headers: IncomingHttpHeaders, body: Buffer): object | undefined {
  if (body.length > 8192 || headers['content-length'] !== String(body.length) ||
      headers['content-encoding'] || headers['transfer-encoding'] ||
      !/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers['content-type'] ?? '')) return;
  const text = body.toString('utf8');
  if (text[0] !== '{' && text[0] !== '[') return;
  try { return JSON.parse(text); }
  catch { return; }
}

// Giữ nguyên listener, guard, controller, interceptor và bộ lọc lỗi của Nest.
export function serveExamCalls(server: Server) {
  const pipe = process.env.EXAM_IPC_REPLY_PIPE === '1'
    ? new Socket({ fd: 4, readable: false, writable: true }) : undefined;
  pipe?.on('error', () => process.disconnect?.());
  const replies: Reply[] = [];
  function flush() {
    while (replies.length && process.connected) {
      const items = replies.splice(0, 32);
      if (!pipe || !writeReplies(pipe, items)) process.send?.({ type: 'exam-replies', items });
    }
  }
  process.on('message', (msg: {type: string; items: Call[]; measure?: boolean}) => {
    if (msg?.type !== 'exam-calls') return;
    for (const call of msg.items) {
      const begin = msg.measure ? process.hrtime.bigint() : undefined;
      const req: IncomingMessage & { [examAccessSnapshot]?: ExamAccessSnapshot; [parsedExamBody]?: object } =
        new IncomingMessage(new Socket());
      if (call.access !== undefined) req[examAccessSnapshot] = call.access;
      req.method = call.method;
      req.url = call.url;
      req.headers = call.headers;
      req.httpVersion = '1.1';
      req.httpVersionMajor = req.httpVersionMinor = 1;
      if (call.body) {
        const parsed = parseExamBody(call.headers, call.body);
        if (parsed === undefined) req.push(call.body);
        else req[parsedExamBody] = parsed;
      }
      req.push(null);
      req.complete = true;
      const res = new ServerResponse(req);
      res.end = function (chunk?: string | Buffer) {
        if (res.finished) return res;
        res.finished = true;
        // Mã hóa UTF-8 tại worker. Cổng ghi thẳng Buffer lên socket.
        const body = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk ?? '', 'utf8');
        replies.push({ id: call.id, status: res.statusCode, headers: res.getHeaders(),
          body, workerNs: begin === undefined ? undefined : Number(process.hrtime.bigint() - begin) });
        if (replies.length === 32) flush();
        else if (replies.length === 1) setImmediate(flush);
        res.emit('finish');
        return res;
      } as ServerResponse['end'];
      server.emit('request', req, res);
    }
  });
}
