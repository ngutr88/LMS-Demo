import * as crypto from 'node:crypto';

export const QR_TOKEN_PREFIX = 'vbsqr';

const DEFAULT_FEEDBACK_ANON_SECRET =
  'vbs_tkv_phase2_anonymous_feedback_hmac_secret_attt_level2';

export interface QrTokenPayload {
  sessionId: string;
  classId: string;
  /** Thời điểm hết hạn (epoch milliseconds) */
  exp: number;
}

export interface ParsedQrToken {
  base64Payload: string;
  hmacHex: string;
  payload: QrTokenPayload;
}

export type QrTokenVerifyResult =
  | {
      valid: true;
      payload: QrTokenPayload;
    }
  | {
      valid: false;
      reason: 'MALFORMED' | 'SIGNATURE_MISMATCH' | 'EXPIRED';
      payload?: QrTokenPayload;
    };

/**
 * Sinh khóa bí mật ngẫu nhiên độ entropy cao (256-bit) cho từng phiên QR điểm danh.
 * Khi Giảng viên bấm "Làm mới mã QR", khóa này được xoay mới khiến ảnh chụp mã QR cũ vô hiệu tức thì.
 */
export function generateQrTokenSecret(): string {
  return `vbs_qr_sec_${crypto.randomBytes(24).toString('hex')}`;
}

function toEpochMs(value: string | number | Date): number {
  if (typeof value === 'number') {
    return value < 100_000_000_000 ? Math.floor(value * 1000) : Math.floor(value);
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid qrExpiresAt timestamp: ${value}`);
  }
  return parsed;
}

function computeQrHmacHex(base64Payload: string, qrTokenSecret: string): string {
  return crypto
    .createHmac('sha256', qrTokenSecret)
    .update(`${QR_TOKEN_PREFIX}.${base64Payload}`, 'utf8')
    .digest('hex');
}

/**
 * Ký mã QR điểm danh động theo định dạng chuẩn:
 *   `vbsqr.<base64urlPayload>.<hmacHex>`
 * Nhúng `{ sessionId, classId, exp }` ký bằng `HMAC-SHA256` trên `qrTokenSecret` riêng của buổi học.
 */
export function signAttendanceQrToken(input: {
  sessionId: string;
  classId: string;
  qrTokenSecret: string;
  qrExpiresAt: string | number | Date;
}): string {
  const exp = toEpochMs(input.qrExpiresAt);
  const payload: QrTokenPayload = {
    sessionId: input.sessionId,
    classId: input.classId,
    exp,
  };
  const base64Payload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const hmacHex = computeQrHmacHex(base64Payload, input.qrTokenSecret);
  return `${QR_TOKEN_PREFIX}.${base64Payload}.${hmacHex}`;
}

/**
 * Giải mã phần payload chưa xác thực chữ ký để tra cứu `sessionId` trước khi đối chiếu `qrTokenSecret`.
 * Trả về `null` nếu cấu trúc token không đúng chuẩn `vbsqr.<base64urlPayload>.<hmacHex>`.
 */
export function parseQrTokenUnverified(qrToken: string): ParsedQrToken | null {
  if (typeof qrToken !== 'string') {
    return null;
  }
  const trimmed = qrToken.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [prefix, base64Payload, hmacHex] = parts;
  if (prefix !== QR_TOKEN_PREFIX || !base64Payload || !/^[0-9a-f]{64}$/i.test(hmacHex)) {
    return null;
  }

  // Từ chối base64url chứa ký tự ngoài bảng chữ cái chuẩn
  if (!/^[A-Za-z0-9_-]+$/.test(base64Payload)) {
    return null;
  }

  try {
    const jsonStr = Buffer.from(base64Payload, 'base64url').toString('utf8');
    const decoded = JSON.parse(jsonStr) as Record<string, unknown>;
    if (!decoded || typeof decoded !== 'object') {
      return null;
    }

    const sessionId = typeof decoded.sessionId === 'string' ? decoded.sessionId.trim() : '';
    const classId = typeof decoded.classId === 'string' ? decoded.classId.trim() : '';
    const rawExp = typeof decoded.exp === 'number' ? decoded.exp : Number.NaN;

    if (!sessionId || !classId || !Number.isFinite(rawExp) || rawExp <= 0) {
      return null;
    }

    const exp = toEpochMs(rawExp);
    return {
      base64Payload,
      hmacHex: hmacHex.toLowerCase(),
      payload: {
        sessionId,
        classId,
        exp,
      },
    };
  } catch {
    return null;
  }
}

/**
 * Xác thực chữ ký HMAC-SHA256 thời gian hằng (`timingSafeEqual`) và kiểm tra hạn sử dụng `qrExpiresAt`.
 * - Chữ ký không khớp (giả mạo hoặc mã cũ sau khi xoay `refresh-qr`) -> `SIGNATURE_MISMATCH` (`400 ATTENDANCE_QR_INVALID`)
 * - Chữ ký hợp lệ nhưng đã quá thời hạn `exp` / `sessionExpiresAt` -> `EXPIRED` (`410 ATTENDANCE_QR_EXPIRED`)
 */
export function verifyAttendanceQrToken(input: {
  qrToken: string;
  qrTokenSecret: string;
  sessionExpiresAt?: string | number | Date | null;
  nowMs?: number;
}): QrTokenVerifyResult {
  const parsed = parseQrTokenUnverified(input.qrToken);
  if (!parsed) {
    return { valid: false, reason: 'MALFORMED' };
  }

  if (!input.qrTokenSecret) {
    return { valid: false, reason: 'SIGNATURE_MISMATCH', payload: parsed.payload };
  }

  const expectedHex = computeQrHmacHex(parsed.base64Payload, input.qrTokenSecret);
  const actualBuf = Buffer.from(parsed.hmacHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return {
      valid: false,
      reason: 'SIGNATURE_MISMATCH',
      payload: parsed.payload,
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  let effectiveExpMs = parsed.payload.exp;

  if (input.sessionExpiresAt !== undefined && input.sessionExpiresAt !== null) {
    try {
      const sessionExpMs = toEpochMs(input.sessionExpiresAt);
      effectiveExpMs = Math.min(effectiveExpMs, sessionExpMs);
    } catch {
      return {
        valid: false,
        reason: 'EXPIRED',
        payload: parsed.payload,
      };
    }
  }

  if (nowMs > effectiveExpMs) {
    return {
      valid: false,
      reason: 'EXPIRED',
      payload: parsed.payload,
    };
  }

  return {
    valid: true,
    payload: parsed.payload,
  };
}

/**
 * Băm một chiều `HMAC-SHA256(enrollmentId + ':' + classId, secret)` cho khảo sát ẩn danh sau đào tạo.
 * Đảm bảo Zero-Identity-Leak: cơ sở dữ liệu không lưu `learnerId` hay `enrollmentId` mà vẫn chặn gửi trùng 2 lần.
 */
export function computeAnonymousEnrollmentHash(
  enrollmentId: string,
  classId: string,
  secret?: string,
): string {
  const key =
    secret || process.env.FEEDBACK_SURVEY_ANON_SECRET || DEFAULT_FEEDBACK_ANON_SECRET;
  return crypto
    .createHmac('sha256', key)
    .update(`${enrollmentId}:${classId}`, 'utf8')
    .digest('hex');
}

/**
 * Tập hợp các mã băm một chiều ứng viên của một `enrollmentId` trên `classId`
 * (bao gồm cả công thức `HMAC-SHA256` chuẩn và công thức `SHA-256('vbs-feedback-anon-v1|<enrollmentId>')` từ SQL seed `14-seed-phase2-vbs-tkv.sql`).
 */
export function computeCandidateEnrollmentHashes(
  enrollmentId: string,
  classId: string,
  secret?: string,
): string[] {
  const hmacPrimary = computeAnonymousEnrollmentHash(enrollmentId, classId, secret);
  const hmacConcat = crypto
    .createHmac(
      'sha256',
      secret || process.env.FEEDBACK_SURVEY_ANON_SECRET || DEFAULT_FEEDBACK_ANON_SECRET,
    )
    .update(`${enrollmentId}${classId}`, 'utf8')
    .digest('hex');
  const seedSalt = process.env.FEEDBACK_ANON_HASH_SALT || 'vbs-feedback-anon-v1';
  const sqlSeedSha256 = crypto
    .createHash('sha256')
    .update(`${seedSalt}|${enrollmentId}`, 'utf8')
    .digest('hex');
  const defaultSeedSha256 = crypto
    .createHash('sha256')
    .update(`vbs-feedback-anon-v1|${enrollmentId}`, 'utf8')
    .digest('hex');
  const pairSha256 = crypto
    .createHash('sha256')
    .update(`${seedSalt}|${enrollmentId}|${classId}`, 'utf8')
    .digest('hex');

  return Array.from(
    new Set([hmacPrimary, hmacConcat, sqlSeedSha256, defaultSeedSha256, pairSha256]),
  );
}
