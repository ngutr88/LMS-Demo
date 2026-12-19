import {
  JwtModuleOptions, JwtSecretRequestType, JwtSignOptions, JwtVerifyOptions,
} from '@nestjs/jwt';
import { createPrivateKey, createPublicKey, createSecretKey, KeyObject } from 'node:crypto';
import { resolveJwtSigningConfig } from '../../common/crypto.util';

// Giữ tối đa một khóa đã phân tích cho mỗi thao tác. Worker thi có bộ nhớ
// đệm riêng cho kết quả xác minh chữ ký, luôn kiểm tra thời hạn từng lần.
export function createJwtKeyProvider(): NonNullable<JwtModuleOptions['secretOrKeyProvider']> {
  const cache = new Map<JwtSecretRequestType, { source: string; key: KeyObject }>();
  return (operation, _tokenOrPayload, options) => {
    const signing = operation === JwtSecretRequestType.SIGN;
    const opt = options as (JwtSignOptions & JwtVerifyOptions) | undefined;
    let source = opt?.secret || (signing ? opt?.privateKey : opt?.publicKey);
    if (!source) {
      const config = resolveJwtSigningConfig();
      source = config.algorithm === 'HS256' ? config.secret
        : signing ? config.privateKey : config.publicKey;
    }
    // Buffer có thể bị thay đổi tại chỗ. Chỉ dùng lại khóa cấu hình dạng chuỗi.
    if (typeof source !== 'string') return source;
    const cached = cache.get(operation);
    if (cached?.source === source) return cached.key;

    // Giữ thứ tự nhận diện khóa của jsonwebtoken, kể cả khi truyền PEM qua secret.
    let key: KeyObject;
    try {
      key = signing ? createPrivateKey(source) : createPublicKey(source);
    } catch {
      key = createSecretKey(Buffer.from(source));
    }
    cache.set(operation, { source, key });
    return key;
  };
}
