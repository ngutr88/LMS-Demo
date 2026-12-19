import * as crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

const ARGON2_MEMORY_KIB = 32768; // 32 MiB (vượt ngưỡng khuyến nghị OWASP cho Argon2id)
const ARGON2_PASSES = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LENGTH = 32;

type Argon2Algorithm = 'argon2d' | 'argon2i' | 'argon2id';

interface Argon2Parameters {
  message: string | Buffer | NodeJS.ArrayBufferView;
  nonce: string | Buffer | NodeJS.ArrayBufferView;
  parallelism: number;
  tagLength: number;
  memory: number;
  passes: number;
  version?: number;
}

type Argon2AsyncFn = (
  algorithm: Argon2Algorithm,
  parameters: Argon2Parameters,
  callback: (err: Error | null, derivedKey: Buffer) => void,
) => void;

type Argon2SyncFn = (algorithm: Argon2Algorithm, parameters: Argon2Parameters) => Buffer;

const nativeCrypto = crypto as unknown as {
  argon2?: Argon2AsyncFn;
  argon2Sync?: Argon2SyncFn;
};

export function isNativeArgon2Supported(): boolean {
  return (
    typeof nativeCrypto.argon2 === 'function' && typeof nativeCrypto.argon2Sync === 'function'
  );
}

export function hashPasswordScryptSync(plainPassword: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(plainPassword, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/**
 * Băm mật khẩu chuẩn ATTT Cấp độ 2:
 * - Ưu tiên Argon2id native trên Node.js v24+ (định dạng `argon2id$<memory>$<passes>$<parallelism>$<saltHex>$<derivedHex>`)
 * - Tự động fallback về `scrypt$` nếu runtime không hỗ trợ `crypto.argon2`
 */
export function hashPasswordSync(plainPassword: string): string {
  if (isNativeArgon2Supported()) {
    const salt = crypto.randomBytes(16);
    const derived = nativeCrypto.argon2Sync!('argon2id', {
      message: plainPassword,
      nonce: salt,
      memory: ARGON2_MEMORY_KIB,
      passes: ARGON2_PASSES,
      parallelism: ARGON2_PARALLELISM,
      tagLength: ARGON2_TAG_LENGTH,
    });
    return `argon2id$${ARGON2_MEMORY_KIB}$${ARGON2_PASSES}$${ARGON2_PARALLELISM}$${salt.toString('hex')}$${derived.toString('hex')}`;
  }
  return hashPasswordScryptSync(plainPassword);
}

export async function hashPassword(plainPassword: string): Promise<string> {
  if (isNativeArgon2Supported()) {
    const salt = crypto.randomBytes(16);
    const derived = await new Promise<Buffer>((resolve, reject) => {
      nativeCrypto.argon2!(
        'argon2id',
        {
          message: plainPassword,
          nonce: salt,
          memory: ARGON2_MEMORY_KIB,
          passes: ARGON2_PASSES,
          parallelism: ARGON2_PARALLELISM,
          tagLength: ARGON2_TAG_LENGTH,
        },
        (err, key) => {
          if (err) reject(err);
          else resolve(key);
        },
      );
    });
    return `argon2id$${ARGON2_MEMORY_KIB}$${ARGON2_PASSES}$${ARGON2_PARALLELISM}$${salt.toString('hex')}$${derived.toString('hex')}`;
  }

  const salt = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(
      plainPassword,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      },
    );
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

async function verifyArgon2Derived(
  plainPassword: string,
  salt: Buffer,
  expected: Buffer,
  params: { memory: number; passes: number; parallelism: number; version?: number },
): Promise<boolean> {
  if (
    !isNativeArgon2Supported() ||
    !params.memory ||
    !params.passes ||
    !params.parallelism ||
    salt.length === 0 ||
    expected.length === 0
  ) {
    return false;
  }

  const derived = await new Promise<Buffer>((resolve, reject) => {
    nativeCrypto.argon2!(
      'argon2id',
      {
        message: plainPassword,
        nonce: salt,
        memory: params.memory,
        passes: params.passes,
        parallelism: params.parallelism,
        tagLength: expected.length,
        ...(params.version ? { version: params.version } : {}),
      },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      },
    );
  });

  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

function decodeBase64NoPad(value: string): Buffer {
  const padded = value.padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

export async function verifyPassword(
  plainPassword: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!storedHash) {
    return false;
  }

  // 1. Định dạng nội bộ: argon2id$<memory>$<passes>$<parallelism>$<saltHex>$<derivedHex>
  if (storedHash.startsWith('argon2id$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) {
      return false;
    }
    const memory = Number(parts[1]);
    const passes = Number(parts[2]);
    const parallelism = Number(parts[3]);
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    return verifyArgon2Derived(plainPassword, salt, expected, {
      memory,
      passes,
      parallelism,
    });
  }

  // 2. Định dạng PHC chuẩn: $argon2id$v=19$m=65536,t=3,p=4$<saltB64>$<hashB64>
  if (storedHash.startsWith('$argon2id$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) {
      return false;
    }
    const versionMatch = parts[2].match(/^v=(\d+)$/);
    const version = versionMatch ? Number(versionMatch[1]) : undefined;
    const paramPairs = new Map<string, number>();
    for (const kv of parts[3].split(',')) {
      const [k, v] = kv.split('=');
      if (k && v) {
        paramPairs.set(k.trim(), Number(v.trim()));
      }
    }
    const memory = paramPairs.get('m') ?? 0;
    const passes = paramPairs.get('t') ?? 0;
    const parallelism = paramPairs.get('p') ?? 0;
    const salt = decodeBase64NoPad(parts[4]);
    const expected = decodeBase64NoPad(parts[5]);
    return verifyArgon2Derived(plainPassword, salt, expected, {
      memory,
      passes,
      parallelism,
      version,
    });
  }

  // 3. Tương thích ngược scrypt$<N>$<r>$<p>$<saltHex>$<derivedHex>
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) {
      return false;
    }
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    if (!n || !r || !p || salt.length === 0 || expected.length === 0) {
      return false;
    }

    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(plainPassword, salt, expected.length, { N: n, r, p }, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });

    if (derived.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expected);
  }

  return false;
}

/**
 * Chuẩn hóa cặp khóa JWT RS256 (ưu tiên chuẩn docs/API.md §1.1) hoặc fallback HS256 cho local/test
 */
export const DEFAULT_JWT_FALLBACK_SECRET =
  'vbs_tkv_attt_level2_jwt_access_secret_change_in_prod';

function normalizePemEnv(raw: string | undefined): string | null {
  if (!raw || !raw.trim()) {
    return null;
  }
  return raw.trim().replace(/\\n/g, '\n');
}

export type JwtSigningConfig =
  | {
      algorithm: 'RS256';
      privateKey: string;
      publicKey: string;
    }
  | {
      algorithm: 'HS256';
      secret: string;
    };

export function resolveJwtSigningConfig(env: NodeJS.ProcessEnv = process.env): JwtSigningConfig {
  const privateKey = normalizePemEnv(env.JWT_PRIVATE_KEY);
  const publicKey = normalizePemEnv(env.JWT_PUBLIC_KEY);
  if (privateKey && publicKey) {
    return {
      algorithm: 'RS256',
      privateKey,
      publicKey,
    };
  }
  return {
    algorithm: 'HS256',
    secret: env.JWT_ACCESS_SECRET || DEFAULT_JWT_FALLBACK_SECRET,
  };
}

export function buildJwtSignOptions(
  expiresIn: string | number,
  env: NodeJS.ProcessEnv = process.env,
): { privateKey?: string; secret?: string; algorithm: 'RS256' | 'HS256'; expiresIn: string | number } {
  const cfg = resolveJwtSigningConfig(env);
  if (cfg.algorithm === 'RS256') {
    return {
      privateKey: cfg.privateKey,
      algorithm: 'RS256',
      expiresIn,
    };
  }
  return {
    secret: cfg.secret,
    algorithm: 'HS256',
    expiresIn,
  };
}

export function buildJwtVerifyOptions(
  env: NodeJS.ProcessEnv = process.env,
): { publicKey?: string; secret?: string; algorithms: Array<'RS256' | 'HS256'> } {
  const cfg = resolveJwtSigningConfig(env);
  if (cfg.algorithm === 'RS256') {
    return {
      publicKey: cfg.publicKey,
      algorithms: ['RS256'],
    };
  }
  return {
    secret: cfg.secret,
    algorithms: ['HS256'],
  };
}

/**
 * Mã hóa / Giải mã khóa bí mật MFA TOTP bằng AES-256-GCM (docs/DATABASE.md §2.1)
 */
function resolveAesKey(): Buffer {
  const raw =
    process.env.MFA_ENCRYPTION_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function encryptMfaSecret(plainSecret: string): string {
  const key = resolveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `aes256gcm:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptMfaSecret(cipherText: string): string {
  if (!cipherText.startsWith('aes256gcm:')) {
    return cipherText;
  }
  const [, ivHex, tagHex, encHex] = cipherText.split(':');
  const key = resolveAesKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Base32 & TOTP RFC 6238 (6 chữ số, chu kỳ 30 giây)
 */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(
  base32Secret: string,
  timestampMs: number = Date.now(),
  stepSeconds = 30,
  digits = 6,
): string {
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const key = decodeBase32(base32Secret);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % Math.pow(10, digits);
  return String(otp).padStart(digits, '0');
}

export function verifyTotpCode(
  base32Secret: string,
  otpCode: string,
  timestampMs: number = Date.now(),
  windowSteps = 1,
): boolean {
  if (!/^\d{6}$/.test(otpCode)) {
    return false;
  }
  for (let w = -windowSteps; w <= windowSteps; w++) {
    const candidate = generateTotpCode(base32Secret, timestampMs + w * 30_000);
    if (
      candidate.length === otpCode.length &&
      crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(otpCode))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Băm chuỗi toàn vẹn SHA-256 cho Nhật ký Kiểm toán Bất biến (Audit Log Hash Chain)
 */
export function computeAuditIntegrityHash(payload: {
  previousHash: string;
  id: string;
  createdAt: string;
  actorId: string | null;
  actorUsername: string;
  category: string;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  changesDiff: unknown;
}): string {
  const canonical = [
    payload.previousHash,
    payload.id,
    payload.createdAt,
    payload.actorId ?? '',
    payload.actorUsername,
    payload.category,
    payload.action,
    payload.targetType,
    payload.targetId,
    payload.outcome,
    JSON.stringify(payload.changesDiff ?? null),
  ].join('|');
  // Chuỗi đã đầy đủ, băm một lần mà không tạo luồng Hash cho mỗi nhật ký.
  return crypto.hash('sha256', canonical, 'hex');
}

export function generateTraceId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomUUID().slice(0, 8).toUpperCase();
  return `req_${ts}_${rand}`;
}
