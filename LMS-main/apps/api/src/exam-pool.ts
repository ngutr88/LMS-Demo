import { ExamTransport } from './modules/exams/exam-transport';
import { fork, ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { once } from 'node:events';
import { INestApplication } from '@nestjs/common';
import { AuditLogService } from './modules/audit/audit-log.service';
import { attachWorkerAudit } from './modules/audit/exam-audit-ipc';
import { attachExamAccess } from './common/guards/exam-access';
import { LmsStoreService } from './storage/lms-store.service';
import { examShard } from './modules/exams/exam-shard';

function message(child: ChildProcess, type: string) {
  return new Promise<any>((resolve, reject) => {
    const timer = setTimeout(failed, 120000);
    function cleanup() {
      clearTimeout(timer);
      child.off('exit', failed);
      child.off('error', failed);
      child.off('message', received);
    }
    function failed() {
      cleanup();
      reject(new Error('Exam worker unavailable: ' + type));
    }
    function received(msg: any) {
      if (msg?.type === 'failed') return failed();
      if (msg?.type !== type) return;
      cleanup();
      resolve(msg);
    }
    child.on('message', received);
    child.once('exit', failed);
    child.once('error', failed);
  });
}

// One writer per learner. Never rebalance a running exam after a worker exits.
export class ExamPool {
  readonly transports: ExamTransport[] = [];
  readonly urls: string[] = [];
  private children: ChildProcess[] = [];
  private audits: Array<() => Promise<void>> = [];
  private closing = false;
  private ready = false;
  private readonly basePort: number;
  private readonly apiPort: number;

  constructor(private readonly app: INestApplication, readonly count: number) {
    examShard('00000000', count);
    if (!process.env.EXAM_CLUSTER_ID || !process.env.DATABASE_URL || !process.env.REDIS_URL) {
      throw new Error('Missing exam cluster configuration');
    }
    const raw = process.env.EXAM_WORKER_BASE_PORT;
    this.basePort = raw === undefined ? 0 : Number(raw);
    this.apiPort = Number(process.env.API_PORT || process.env.PORT || 4000);
    if (raw !== undefined) {
      if (!/^\d+$/.test(raw) || this.basePort < 1024 || this.basePort + count - 1 > 65535) {
        throw new Error(`EXAM_WORKER_BASE_PORT phải là số nguyên từ 1024 đến ${65536 - count}.`);
      }
      if (!Number.isInteger(this.apiPort) || this.apiPort < 0 || this.apiPort > 65535) {
        throw new Error('API_PORT hoặc PORT không hợp lệ.');
      }
      if (this.apiPort >= this.basePort && this.apiPort < this.basePort + count) {
        throw new Error('Dải EXAM_WORKER_BASE_PORT trùng cổng API.');
      }
    }
  }

  private async spawnWorker(index: number, port = 0) {
    const separateReplies = process.env.EXAM_IPC_REPLY_PIPE === '1';
    const child = fork(join(__dirname, 'exam-worker.js'), [], {
      // Chuyển Buffer qua V8, giữ nguyên byte của JSON ở cả hai chiều.
      serialization: 'advanced',
      stdio: separateReplies ? ['inherit', 'inherit', 'inherit', 'ipc', 'pipe'] : undefined,
      execArgv: [], env: {
        ...process.env, EXAM_WORKER_INDEX: String(index), EXAM_WORKER_COUNT: String(this.count),
        EXAM_WORKER_PORT: String(port), RECERTIFICATION_SCHEDULER_ENABLED: 'false',
        LMS_PG_EXAM_POOL_SIZE: process.env.EXAM_CHILD_PG_POOL_SIZE || '1',
        SWAGGER_ENABLED: 'false', STORAGE_MODE: 'postgres',
      },
    });
    this.children[index] = child;
    this.transports[index] = new ExamTransport(child);
    attachExamAccess(child, this.app.get(LmsStoreService));
    const audit = attachWorkerAudit(child, this.app.get(AuditLogService));
    this.audits[index] = audit;
    let url: string;
    let boundPort: number;
    try {
      url = (await message(child, 'ready')).url;
      const match = typeof url === 'string' && /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(url);
      boundPort = match ? Number(match[1]) : 0;
      if (!boundPort || boundPort > 65535 || boundPort === this.apiPort ||
          (port !== 0 && boundPort !== port) || this.urls.includes(url) ||
          this.closing || !child.connected) {
        throw new Error(`Địa chỉ worker phòng thi không hợp lệ tại phân vùng ${index}.`);
      }
    } catch (error) {
      if (child.connected) child.kill();
      throw error;
    }
    this.urls[index] = url;
    child.once('exit', () => {
      this.urls[index] = '';
      if (this.closing || !this.ready) return;
      void audit().catch(console.error);
      void this.spawnWorker(index, boundPort).catch(console.error);
    });
  }

  async start() {
    if (this.children.length) throw new Error('Exam workers already started');
    // Giữ nguyên số phân vùng kể cả khi một worker chưa sẵn sàng hoặc đã dừng.
    this.urls.push(...Array<string>(this.count).fill(''));
    await Promise.all(Array.from({ length: this.count }, (_, i) =>
      this.spawnWorker(i, this.basePort ? this.basePort + i : 0)));
    if (this.urls.includes('')) throw new Error('Worker phòng thi đã dừng trong lúc khởi động.');
    this.ready = true;
    return this.urls;
  }

  async inspect(sessionId: string) {
    return Promise.all(this.children.map(child => {
      const status = message(child, 'room');
      child.send({type: 'inspect-room', sessionId});
      return status;
    }));
  }

  async close() {
    this.closing = true;
    await Promise.all(this.children.map(async (child, i) => {
      if (!child.connected) return;
      if (!this.urls[i]) { child.kill(); return; }
      this.urls[i] = '';
      const closed = once(child, 'exit');
      const timer = setTimeout(() => child.kill(), 15000);
      try {
        await this.transports[i].drain();
        if (child.connected) child.send({type: 'stop'});
        await closed;
      } finally {
        clearTimeout(timer);
        // Giữ kênh xác nhận tới khi worker không thể gửi thêm nhật ký.
        try { await this.audits[i](); } catch (error) { console.error(error); }
      }
    }));
  }
}
