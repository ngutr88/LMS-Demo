import { Request } from 'express';
import { AuditAction, PaginationMeta } from '@lms/shared-types';
import { AuthenticatedUserContext } from './decorators';
import { AuditActorContext } from '../modules/audit/audit-log.service';

export function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0) {
    return xff[0].trim();
  }
  const ip = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip === '::1' ? '127.0.0.1' : ip;
}

export function extractUserAgent(req: Request): string | null {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua : null;
}

export function buildAuditActorFromRequest(
  req: Request & { auth?: AuthenticatedUserContext },
): AuditActorContext {
  const auth = req.auth;
  return {
    actorId: auth?.userId ?? null,
    actorUsername: auth?.username ?? 'anonymous',
    actorFullName: auth?.fullName ?? null,
    actorOrgId: auth?.orgId ?? null,
    actorOrgName: auth?.orgName ?? null,
    ipAddress: extractClientIp(req),
    userAgent: extractUserAgent(req),
  };
}

export function httpMethodToAuditAction(method: string): AuditAction {
  switch (method.toUpperCase()) {
    case 'POST':
      return 'CREATE';
    case 'DELETE':
      return 'DELETE';
    case 'GET':
    case 'PUT':
    case 'PATCH':
    default:
      return 'UPDATE';
  }
}

export interface PaginatedResult<T> {
  __paginated: true;
  data: T[];
  meta: PaginationMeta;
}

export function paginated<T>(data: T[], meta: PaginationMeta): PaginatedResult<T> {
  return {
    __paginated: true,
    data,
    meta,
  };
}
