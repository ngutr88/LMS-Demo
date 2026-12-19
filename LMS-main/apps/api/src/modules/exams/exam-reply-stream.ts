import type { Readable, Writable } from 'node:stream';
import { deserialize, serialize } from 'node:v8';
import type { OutgoingHttpHeaders } from 'node:http';

export type ExamReply = {
  id: number;
  status: number;
  headers: OutgoingHttpHeaders;
  body: Buffer;
  workerNs?: number;
};

// Luồng riêng từ worker tới cổng, không nhận kết nối TCP. Mỗi khung
// gồm độ dài 4 byte và một lô V8. Lô quá lớn vẫn đi qua process.send.
const maxFrame = 16 * 1024 * 1024;

export function writeReplies(stream: Writable, replies: ExamReply[]): boolean {
  const data = serialize(replies);
  if (data.length > maxFrame) return false;
  const size = Buffer.allocUnsafe(4);
  size.writeUInt32BE(data.length);
  stream.cork();
  stream.write(size);
  stream.write(data);
  stream.uncork();
  return true;
}

// Có thể nhận nhiều khung trong một lần đọc hoặc một khung bị cắt giữa
// hai byte bất kỳ. Chỉ sao chép nếu khung không nằm gọn trong một khối.
export function readReplies(stream: Readable, receive: (batch: ExamReply[]) => void, fail: () => void) {
  const prefix = Buffer.allocUnsafe(4);
  let prefixBytes = 0;
  let remaining = 0;
  let parts: Buffer[] = [];
  function abort() {
    stream.destroy();
    fail();
  }
  stream.once('error', abort);
  stream.once('end', () => { if (prefixBytes || remaining) abort(); });
  stream.on('data', (chunk: Buffer) => {
    let offset = 0;
    while (offset < chunk.length) {
      if (!remaining) {
        const n = chunk.copy(prefix, prefixBytes, offset, offset + 4 - prefixBytes);
        offset += n;
        prefixBytes += n;
        if (prefixBytes < 4) return;
        prefixBytes = 0;
        remaining = prefix.readUInt32BE();
        if (!remaining || remaining > maxFrame) return abort();
      }
      const length = Math.min(remaining, chunk.length - offset);
      const piece = chunk.subarray(offset, offset + length);
      offset += length;
      remaining -= length;
      if (remaining) {
        parts.push(piece);
        return;
      }
      const frame = parts.length ? Buffer.concat([...parts, piece]) : piece;
      parts = [];
      let batch: ExamReply[];
      try { batch = deserialize(frame); } catch { return abort(); }
      if (!Array.isArray(batch) || batch.length > 32 || !batch.every(item =>
        Number.isSafeInteger(item?.id) && Buffer.isBuffer(item.body))) return abort();
      receive(batch);
    }
  });
}
