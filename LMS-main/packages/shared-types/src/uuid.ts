/**
 * Sinh UUIDv7 chuẩn RFC 9562 (48-bit Unix epoch milliseconds + random + version 7 + variant 10xx).
 * Tương thích cả Node.js lẫn trình duyệt (không phụ thuộc node:crypto) để dùng thống nhất toàn Monorepo.
 */
export function generateUuidV7(timestampMs: number = Date.now()): string {
  const ts = Math.max(0, Math.floor(timestampMs));
  const webCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  // randomUUID dùng nguồn ngẫu nhiên của hệ thống và định dạng sẵn chuỗi.
  // v4 và v7 có cùng vị trí variant và 74 bit ngẫu nhiên sau khi thay
  // 48 bit thời gian và 4 bit phiên bản.
  if (typeof webCrypto?.randomUUID === 'function' && Number.isSafeInteger(ts)) {
    const time = ts.toString(16).padStart(12, '0').slice(-12);
    return time.slice(0, 8) + '-' + time.slice(8) + '-7' + webCrypto.randomUUID().slice(15);
  }

  const bytes = new Uint8Array(16);
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // 48-bit Unix Epoch milliseconds (Big-Endian) vào 6 byte đầu tiên
  bytes[0] = Math.floor(ts / 0x10000000000) & 0xff;
  bytes[1] = Math.floor(ts / 0x100000000) & 0xff;
  bytes[2] = (ts >>> 24) & 0xff;
  bytes[3] = (ts >>> 16) & 0xff;
  bytes[4] = (ts >>> 8) & 0xff;
  bytes[5] = ts & 0xff;

  // Version 7 (0111xxxx -> 0x70) tại byte thứ 7
  bytes[6] = (bytes[6] & 0x0f) | 0x70;

  // Variant RFC 9562 (10xxxxxx -> 0x80) tại byte thứ 9
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

const UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidV7(value: string): boolean {
  return UUID_V7_REGEX.test(value);
}
