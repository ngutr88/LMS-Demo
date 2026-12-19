import { parsedExamBody, serveExamCalls } from './modules/exams/exam-transport';
import { drainWorkerAudit } from './modules/audit/exam-audit-ipc';
import { enableExamTiming, timeWorkerHttp } from './modules/exams/exam-timing';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureNestApp } from './main';
import { ExamStoreService } from './storage/exam-store.service';
import { LmsStoreService } from './storage/lms-store.service';
import { Sprint2StoreService } from './storage/sprint2-store.service';
import { Phase3StoreService } from './storage/phase3-store.service';
import { ProctoringEventBus } from './modules/proctoring-ws/proctoring-event-bus.service';
import { ExamsService } from './modules/exams/exams.service';
import { ownsExam } from './modules/exams/exam-shard';
import { json, urlencoded, type Request, type Response, type NextFunction } from 'express';

// Các tuyến trên worker chỉ trả JSON riêng tư. Giữ nguyên chuỗi Nest
// (guard, controller, interceptor) và chỉ rút gọn bước gửi phản hồi.
class ExamWorkerAdapter extends ExpressAdapter {
  override reply(response: Response, body: unknown, statusCode?: number) {
    if (response.req.method === 'HEAD' || !body || typeof body !== 'object' ||
        !('success' in body) || body.success !== true) {
      return super.reply(response, body, statusCode);
    }
    const json = JSON.stringify(body);
    if (statusCode) response.statusCode = statusCode;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    return response.end(json);
  }
}

async function boot() {
  if (!process.send || !process.env.EXAM_CLUSTER_ID || !process.env.DATABASE_URL ||
      !process.env.REDIS_URL || process.env.EXAM_WORKER_INDEX === undefined) {
    throw new Error('Exam worker requires a coordinator, PostgreSQL and Redis');
  }
  const app = await NestFactory.create(AppModule, new ExamWorkerAdapter(), { logger: ['error'], bodyParser: false });
  app.getHttpAdapter().getInstance().disable('etag');
  const prefix = '/' + (process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '') + '/exams/';
  const counts: Record<string, number> = {};
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    // Chỉ trên loopback, ngoài các tuyến công khai của API và cổng thi.
    if (req.method === 'HEAD' && req.url === '/_exam/ready') {
      res.setHeader('X-Exam-Shard', process.env.EXAM_WORKER_INDEX + '/' + process.env.EXAM_WORKER_COUNT);
      return res.status(204).end();
    }
    const route = req.path.startsWith(prefix) ? req.path.slice(prefix.length) : '';
    if (route === 'learner/sessions' && req.method === 'GET') {
      counts.lobby = (counts.lobby || 0) + 1;
      timeWorkerHttp('sessions', req, res);
      return next();
    }
    const match = /^(?:sessions\/[a-f0-9-]+\/(start)|attempts\/[a-f0-9-]+(?:\/(answers|result|submit|violations|suspend|report-issue))?)\/?$/i.exec(route);
    if (!match) return res.sendStatus(404);
    const step = (match[1] || match[2] || 'resume').toLowerCase();
    counts[step] = (counts[step] || 0) + 1;
    timeWorkerHttp(step, req, res);
    next();
  });
  configureNestApp(app);
  // IPC đã nhận đủ JSON nhỏ, không cần phát lại từng sự kiện đọc stream.
  // Các yêu cầu khác dùng cùng hai bộ phân tích mặc định của Nest/Express.
  const readJson = json();
  const readForm = urlencoded({ extended: true });
  app.use((req: Request & { [parsedExamBody]?: object }, res: Response, next: NextFunction) => {
    if (req[parsedExamBody] !== undefined) {
      req.body = req[parsedExamBody];
      return next();
    }
    readJson(req, res, err => err ? next(err) : readForm(req, res, next));
  });
  await app.init();
  for (const type of [ExamStoreService, LmsStoreService, Sprint2StoreService, Phase3StoreService]) {
    if (app.get(type).getStorageMode() !== 'postgres') throw new Error(type.name + ' missing PostgreSQL');
  }
  const store = app.get(ExamStoreService);
  const bus = app.get(ProctoringEventBus);
  await app.get(ExamsService).restoreRoomSnapshots();
  const readTiming = process.env.EXAM_QA_TIMING === '1' ? enableExamTiming() : undefined;
  const server = app.getHttpServer();
  serveExamCalls(server);
  server.keepAliveTimeout = 65000;
  // External WebSocket clients connect only to the coordinator.
  server.removeAllListeners('upgrade');
  const port = Number(process.env.EXAM_WORKER_PORT || 0);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host: '127.0.0.1', backlog: 2048 }, resolve);
  });
  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    // Dừng nhận HTTP nội bộ, đợi các yêu cầu đang chạy trước khi đóng kho.
    await new Promise<void>(resolve => server.close(() => resolve()));
    await app.close();
    await drainWorkerAudit();
    process.exit(0);
  }
  process.once('disconnect', () => void close());
  process.on('message', async (msg: {type: string; sessionId: string}) => {
    if (msg.type === 'stop') return close();
    if (msg.type !== 'inspect-room') return;
    try {
      await bus.drain();
      const attempts = store.listAttemptsBySession(msg.sessionId).filter(a => ownsExam(a.learnerId));
      const shared = await bus.readRoom(msg.sessionId);
      process.send?.({ type: 'room', counts, pid: process.pid, shared: shared?.counters, timing: readTiming?.(),
        attempts: attempts.map(a => ({ id: a.id, learnerId: a.learnerId, status: a.status,
          answers: Object.keys(a.answers).length })) });
    } catch { process.send?.({type: 'failed'}); }
  });
  process.send({ type: 'ready', url: 'http://127.0.0.1:' + server.address().port });
}

void boot().catch((err) => { console.error(err.message); process.exit(1); });
