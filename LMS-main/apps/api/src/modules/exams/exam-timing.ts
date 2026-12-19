import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHistogram, type RecordableHistogram } from 'node:perf_hooks';

// Chỉ trình chạy QA bật phép đo. Dùng tên bước cố định, không giữ URL,
// mã người dùng, nội dung bài thi hay từng mẫu riêng lẻ.
let buckets: Map<string, RecordableHistogram> | undefined;

export function enableExamTiming() {
  const run = new Map<string, RecordableHistogram>();
  buckets = run;
  return () => {
    if (buckets === run) buckets = undefined;
    return Object.fromEntries(Array.from(run, ([name, h]) => [name, {
      count: h.count, meanMs: h.mean / 1e6, p50Ms: h.percentile(50) / 1e6,
      p95Ms: h.percentile(95) / 1e6, maxMs: h.max / 1e6,
    }]));
  };
}

function record(run: Map<string, RecordableHistogram>, name: string, ns: number) {
  let h = run.get(name);
  if (!h) {
    h = createHistogram();
    run.set(name, h);
  }
  h.record(Math.max(1, ns));
}

export function startExamTiming(name: string): (() => void) | undefined {
  const run = buckets;
  if (!run) return;
  const start = process.hrtime.bigint();
  return () => record(run, name, Number(process.hrtime.bigint() - start));
}

// Middleware đầu của worker, trước bộ đọc JSON. Socket giả của IPC không
// kết nối TCP. Không dùng header do máy khách gửi để xác định mốc đo.
export function timeWorkerHttp(step: string, req: IncomingMessage, res: ServerResponse) {
  const run = buckets;
  if (!run || !req.socket.remoteAddress) return;
  const start = process.hrtime.bigint();
  let bodyEnd: bigint | undefined;
  if (req.method === 'POST' || req.method === 'PUT') {
    req.once('end', () => { bodyEnd = process.hrtime.bigint(); });
  }
  res.once('finish', () => {
    record(run, step + '.http', Number(process.hrtime.bigint() - start));
    if (bodyEnd !== undefined) record(run, step + '.httpBody', Number(bodyEnd - start));
  });
}

export function startIpcTiming(step: string) {
  const run = buckets;
  if (!run) return;
  const queued = process.hrtime.bigint();
  let sent: bigint;
  return {
    sent() {
      sent = process.hrtime.bigint();
      record(run, step + '.queue', Number(sent - queued));
    },
    received(workerNs: number) {
      // Đo khoảng thời gian ở mỗi tiến trình, không so đồng hồ hai máy.
      const roundTripNs = Number(process.hrtime.bigint() - sent);
      record(run, step + '.worker', workerNs);
      record(run, step + '.ipc', roundTripNs - workerNs);
    },
  };
}
