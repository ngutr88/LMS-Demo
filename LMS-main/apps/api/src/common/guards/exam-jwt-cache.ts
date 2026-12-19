import { hash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { JwtService } from '@nestjs/jwt';
import { buildJwtVerifyOptions } from '../crypto.util';
import type { JwtAccessPayload } from './jwt-auth.guard';

type Claims = Pick<JwtAccessPayload, 'sub' | 'purpose' | 'activeRole'>;
type Entry = {
  claims: Readonly<Claims>;
  verifiedAt: number;
  deadline: number;
  exp: number;
  nbf?: number;
};

// Only the signature result is reused. Never cache the account, lock or RBAC decision.
export class ExamJwtCache {
  private readonly entries = new Map<string, Entry>();
  private config?: ReturnType<typeof buildJwtVerifyOptions>;

  verify(jwt: JwtService, token: string, env: NodeJS.ProcessEnv = process.env): Claims {
    const options = buildJwtVerifyOptions(env);
    if (this.config?.secret !== options.secret || this.config?.publicKey !== options.publicKey ||
        this.config?.algorithms[0] !== options.algorithms[0]) {
      this.entries.clear();
      this.config = options;
    }
    // Hash exact JS code units. Do not keep bearer tokens in the map.
    const key = hash('sha256', Buffer.from(token, 'utf16le'), 'base64');
    const hit = this.entries.get(key);
    const now = Date.now();
    const seconds = Math.floor(now / 1000);
    const tick = performance.now();
    if (hit && now >= hit.verifiedAt && now - hit.verifiedAt < 60_000 &&
        tick < hit.deadline && seconds < hit.exp && (hit.nbf === undefined || seconds >= hit.nbf)) {
      return hit.claims;
    }
    // Let jsonwebtoken handle all misses, including expiry and clock rollback,
    // so the guard preserves TokenExpiredError and NotBeforeError semantics.
    if (hit) this.entries.delete(key);
    const payload = jwt.verify<Claims & { exp?: number; nbf?: number }>(token, options);
    const { sub, purpose, activeRole, exp, nbf } = payload;
    if (typeof exp !== 'number' || !Number.isFinite(exp) || seconds >= exp ||
        (nbf !== undefined && (!Number.isFinite(nbf) || seconds < nbf)) ||
        typeof sub !== 'string' || (purpose !== undefined && purpose !== 'ACCESS') ||
        (activeRole !== undefined && typeof activeRole !== 'string')) return payload;
    if (this.entries.size >= 1024) this.entries.delete(this.entries.keys().next().value!);
    const claims = Object.freeze({ sub, purpose, activeRole });
    this.entries.set(key, { claims, verifiedAt: now, deadline: tick + 60_000, exp, nbf });
    return claims;
  }
}
