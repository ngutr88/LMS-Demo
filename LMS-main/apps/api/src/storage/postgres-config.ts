import type { Pool } from 'pg';

/** Thời gian chờ lấy kết nối của mỗi pool, kể cả khi nạp dữ liệu đồng thời lúc khởi động. */
export function postgresConnectionTimeout(): number {
  const raw = process.env.LMS_PG_CONNECT_TIMEOUT_MS?.trim();
  if (!raw) return 1500;
  const timeout = Number(raw);
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 120_000) {
    throw new Error('LMS_PG_CONNECT_TIMEOUT_MS phải là số nguyên từ 1 đến 120000.');
  }
  return timeout;
}

/** Tùy chọn mở sẵn số kết nối cố định trước khi nhận tải đồng thời. */
export function examPoolLimits(max: number) {
  const raw = process.env.LMS_PG_EXAM_POOL_SIZE?.trim();
  if (!raw) return { min: 0, max };
  const size = Number(raw);
  if (!Number.isInteger(size) || size < 1 || size > 10) {
    throw new Error('LMS_PG_EXAM_POOL_SIZE phải là số nguyên từ 1 đến 10.');
  }
  return { min: size, max: size };
}

export async function warmExamPool(pool: Pool, size: number) {
  if (size) await Promise.all(Array.from({ length: size }, () => pool.query('SELECT 1')));
}
