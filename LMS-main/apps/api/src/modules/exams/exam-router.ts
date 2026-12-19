import type { INestApplication } from '@nestjs/common';
import { Agent, request, type OutgoingHttpHeaders, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import { ExamStoreService } from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import { snapshot } from '../../common/guards/exam-access';
import { ProctoringEventBus } from '../proctoring-ws/proctoring-event-bus.service';
import type { ExamTransport } from './exam-transport';
import { examShard } from './exam-shard';
import { startExamTiming } from './exam-timing';

const methods: Record<string, string> = {
  sessions: 'GET', start: 'POST', resume: 'GET', answers: 'PUT', submit: 'POST',
  violations: 'POST', result: 'GET', suspend: 'POST', 'report-issue': 'POST',
};
const examRoute = /^(?:learner\/(sessions)|sessions\/[^/?]+\/(start)|attempts\/([^/?]+)(?:\/(answers|submit|violations|result|suspend|report-issue))?)\/?(?:\?|$)/i;
const ipcSteps = new Set(['sessions', 'start', 'answers', 'submit', 'result']);
const forwarded = ['authorization', 'content-type', 'content-length', 'content-encoding',
  'x-active-role', 'x-client-platform', 'x-trace-id', 'user-agent', 'origin', 'accept'];

// Chỉ lấy gợi ý định tuyến. Worker phải xác thực lại JWT và kiểm tra toàn bộ quyền.
function subject(header: string | undefined): string | undefined {
  if (!header?.startsWith('Bearer ')) return;
  try {
    const first = header.indexOf('.', 7);
    if (first < 0) return;
    const last = header.indexOf('.', first + 1);
    if (last <= first + 1) return;
    const segment = header.slice(first + 1, last);
    const sub: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')).sub;
    if (typeof sub === 'string' && /[0-9a-f]{8}$/i.test(sub)) return sub;
  } catch { /* JWT không hợp lệ được chuyển đến worker để trả lỗi xác thực chuẩn. */ }
}

function workerPort(url: string | undefined): number | undefined {
  const match = url?.match(/^http:\/\/127\.0\.0\.1:(\d{1,5})\/?$/);
  const port = Number(match?.[1]);
  return port > 0 && port <= 65535 ? port : undefined;
}

function createRouter(urls: string[], coordinator?: {
  owner: (attemptId: string) => string | undefined;
  transports?: ExamTransport[];
  accessStore?: LmsStoreService;
}, maxSockets = 48) {
  const prefix = '/' + (process.env.API_PREFIX || '/api/v1').replace(/^\/+|\/+$/g, '').toLowerCase() + '/exams/';
  const agent = new Agent({ keepAlive: true, maxSockets, maxFreeSockets: maxSockets, timeout: 65_000 });
  // ExamPool xóa URL khi worker dừng và có thể thay cổng khi khởi động lại.
  const endpoints: Array<{ url: string; port: number } | undefined> = [];

  function routeExam(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const endRoute = startExamTiming('gateway.route');
    const url = req.url || '';
    if (!url.startsWith(prefix) && url.slice(0, prefix.length).toLowerCase() !== prefix) return next();
    const route = examRoute.exec(url.slice(prefix.length));
    if (!route) return next();
    const step = (route[1] || route[2] || route[4] || 'resume').toLowerCase();
    const incoming = req.headers;
    if (!coordinator && (step === 'suspend' || incoming['x-active-role'] !== 'HV')) return next();
    if (methods[step] !== req.method && !(req.method === 'HEAD' && methods[step] === 'GET')) return next();

    const fail = () => {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) return res.destroy();
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: false, error: { code: 'EXAM_WORKER_UNAVAILABLE', message: 'Máy chủ thi tạm thời không sẵn sàng.' } }));
    };
    if (!urls.length || urls.length > 8) return fail();
    let owner: string | undefined;
    if (urls.length > 1 && (step === 'result' || step === 'suspend')) {
      // Giám thị không nhất thiết thuộc cùng phân vùng với thí sinh. Khi khởi động
      // lại, lấy lượt thi đã nạp từ PostgreSQL nếu chưa có sự kiện tương ứng.
      owner = coordinator?.owner(route[3]);
    }
    const id = owner ?? (urls.length > 1 || coordinator?.accessStore ? subject(incoming.authorization) : undefined);
    const slot = id ? examShard(id, urls.length) : 0;
    const target = urls[slot];
    let endpoint = endpoints[slot];
    if (!endpoint || endpoint.url !== target) {
      const port = workerPort(target);
      if (!port) return fail();
      endpoint = endpoints[slot] = { url: target, port };
    }
    const { port } = endpoint;

    const headers: OutgoingHttpHeaders = { 'x-forwarded-for': req.socket.remoteAddress };
    for (const key of forwarded) {
      const value = incoming[key];
      if (value !== undefined) headers[key] = value;
    }
    const transport = coordinator?.transports?.[slot];
    const length = Number(incoming['content-length'] || 0);
    if (transport && ipcSteps.has(step)
        && req.method !== 'HEAD' && !incoming['transfer-encoding'] && !headers['content-encoding']
        && length <= 8192 && (!length || /^application\/json(?:;|$)/i.test(incoming['content-type'] || ''))) {
      endRoute?.();
      const dispatch = (body: Buffer | null) => {
        const store = coordinator?.accessStore;
        // Giám thị có thể xem kết quả của người khác. Chỉ dùng gợi ý của
        // chính người gọi, worker vẫn xác minh JWT và đối chiếu lại mã.
        const caller = store && (owner ? subject(incoming.authorization) : id);
        transport.dispatch({
          method: methods[step], url, headers: headers as IncomingMessage['headers'], body,
        }, reply => {
          if (!reply) return fail();
          if (res.destroyed || res.writableEnded) return;
          const endWrite = startExamTiming(step + '.write');
          if ((reply.status === 200 || reply.status === 201) &&
              reply.headers['content-length'] === undefined && reply.headers['transfer-encoding'] === undefined) {
            reply.headers['content-length'] = reply.body.length;
          }
          res.writeHead(reply.status, reply.headers);
          res.end(reply.body);
          endWrite?.();
        }, step, store && caller ? batch => snapshot(store, caller, batch) : undefined);
      };
      if (!length) return dispatch(null);
      // Chỉ gom mảng khi JSON thực sự được giao thành nhiều khối.
      let first: Buffer | undefined;
      let chunks: Buffer[] | undefined;
      req.on('data', (chunk: Buffer) => {
        if (!first) first = chunk;
        else (chunks ??= [first]).push(chunk);
      });
      req.on('error', fail);
      req.on('end', () => {
        const body = chunks ? Buffer.concat(chunks) : first;
        if (!body || body.length !== length) return fail();
        dispatch(body);
      });
      return;
    }
    endRoute?.();
    const assigned = startExamTiming(step + '.socket');
    const upstream = request({
      host: '127.0.0.1', port, agent, method: req.method, path: req.url, headers,
    }, (response) => {
      if (res.destroyed) return response.destroy();
      res.statusCode = response.statusCode ?? 502;
      for (const [key, value] of Object.entries(response.headers)) {
        if (value !== undefined && !['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'trailer'].includes(key)) {
          res.setHeader(key, value);
        }
      }
      response.on('error', fail);
      response.pipe(res);
    });
    // Thời gian chờ Node cấp socket, bao gồm cả hàng đợi của Agent.
    // Socket mới có thể chưa hoàn thành bắt tay TCP ở thời điểm này.
    if (assigned) upstream.once('socket', assigned);
    upstream.on('error', fail);
    upstream.setTimeout(60_000, () => upstream.destroy(new Error('Exam worker timeout')));
    res.once('close', () => { if (!res.writableFinished) upstream.destroy(); });
    // Không tự gửi lại lệnh nộp khi mất kết nối và không ghi vào bộ điều phối.
    req.pipe(upstream);
  }

  return { routeExam, close: () => agent.destroy() };
}

// Chỉ dùng cho các cổng loopback trong kịch bản tải học viên. Các cổng
// dùng chung một danh sách worker và không tự quản lý quyền hay ghi bài.
export function createLearnerGateway(urls: string[], maxSockets = 48) {
  if (!Number.isInteger(maxSockets) || maxSockets < 1 || maxSockets > 1024) {
    throw new RangeError('Giới hạn socket phải là số nguyên từ 1 đến 1.024.');
  }
  if (!urls.length || urls.length > 8 || urls.some(url => !workerPort(url))) {
    throw new Error('Invalid exam worker endpoints');
  }
  const { routeExam, close } = createRouter(urls.slice(), undefined, maxSockets);
  const handler = (req: IncomingMessage, res: ServerResponse) =>
    routeExam(req, res, () => { res.writeHead(404).end(); });
  return { handler, close, maxSockets };
}

/** Đăng ký trên bộ điều phối trước app.init(), trước khi Express đọc body. */
export function installExamRouter(app: INestApplication, urls: string[], transports?: ExamTransport[], attachAccess = false): void {
  const attempts = new Map<string, string>();
  const store = app.get(ExamStoreService);
  const { routeExam, close } = createRouter(urls, {
    owner: id => {
      const known = attempts.get(id);
      if (known) return known;
      const loaded = store.getAnswerSyncContext(id)?.learnerId;
      if (loaded) attempts.set(id, loaded);
      return loaded;
    },
    transports, accessStore: attachAccess ? app.get(LmsStoreService) : undefined,
  });
  app.get(ProctoringEventBus).events$.subscribe({
    next: ({ attemptId, learnerId }) => attempts.set(attemptId, learnerId),
    complete: () => { attempts.clear(); close(); },
  });
  // Skip the second Express pass at the gateway. The worker still applies
  // the full Nest pipeline. Leave other listeners (e.g. metrics) untouched.
  const server: Server | undefined = app.getHttpServer?.();
  const express = app.getHttpAdapter?.().getInstance();
  if (server && express && server.listeners('request').includes(express)) {
    server.off('request', express);
    server.on('request', (req, res) => routeExam(req, res, () => express(req, res)));
  } else {
    app.use(routeExam);
  }
}
