import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { IncomingMessage } from 'http';
import {
  DATA_SCOPE_RANK,
  isOrgPathInTree,
  normalizeMaterializedPath,
  ROLES,
  type DataScope,
  type PermissionCode,
  type RoleCode,
} from '@lms/shared-types';
import type { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { buildJwtVerifyOptions } from '../../common/crypto.util';
import type { JwtAccessPayload } from '../../common/guards/jwt-auth.guard';
import { httpMethodToAuditAction } from '../../common/request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import { AuditLogService, type AuditActorContext } from '../audit/audit-log.service';

export interface WsHandshakeCredentials {
  token: string | null;
  requestedRole: string | null;
  ipAddress: string;
  userAgent: string | null;
}

/**
 * Trích token \& vai trò từ yêu cầu nâng cấp WebSocket.
 * Thứ tự ưu tiên: header `Authorization: Bearer` (client server-side / test) → query `?token=`
 * (trình duyệt — WebSocket native không cho đặt header). Vai trò: header `X-Active-Role` → query `?role=`.
 */
export function extractWsHandshakeCredentials(req: IncomingMessage): WsHandshakeCredentials {
  let url: URL | null = null;
  try {
    url = new URL(req.url ?? '/', 'http://localhost');
  } catch {
    url = null;
  }

  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim() || null;
  }
  if (!token) {
    token = url?.searchParams.get('token')?.trim() || null;
  }

  const roleHeader = req.headers['x-active-role'];
  const requestedRole =
    (typeof roleHeader === 'string' && roleHeader.trim()) ||
    url?.searchParams.get('role')?.trim() ||
    null;

  const forwarded = req.headers['x-forwarded-for'];
  const forwardedIp =
    typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined;
  const realIp = req.headers['x-real-ip'];
  const ipAddress =
    forwardedIp ||
    (typeof realIp === 'string' ? realIp.trim() : '') ||
    req.socket?.remoteAddress ||
    '0.0.0.0';

  const ua = req.headers['user-agent'];
  return {
    token,
    requestedRole,
    ipAddress,
    userAgent: typeof ua === 'string' ? ua.slice(0, 512) : null,
  };
}

/**
 * Xác thực JWT khi bắt tay WebSocket và dựng ScopeContext DataScope (chống IDOR) cho từng
 * thao tác join phòng — tái hiện đúng logic `JwtAuthGuard` + `DataScopeGuard` của REST vì
 * guard HTTP không chạy trên kênh WS.
 */
@Injectable()
export class ProctoringWsAuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly store: LmsStoreService,
    private readonly auditLogService: AuditLogService,
  ) {}

  public async authenticate(creds: WsHandshakeCredentials): Promise<AuthenticatedUserContext> {
    if (!creds.token) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(
        creds.token,
        buildJwtVerifyOptions(),
      );
    } catch (err: unknown) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: unknown }).name)
          : '';
      if (errName === 'TokenExpiredError') {
        throw new AppException('AUTH_TOKEN_EXPIRED');
      }
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    if (payload.purpose === 'MFA_CHALLENGE') {
      throw new AppException('AUTH_MFA_REQUIRED');
    }

    const user = this.store.findUserRecordById(payload.sub);
    if (!user) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }
    if (user.status === 'INACTIVE') {
      throw new AppException('AUTH_ACCOUNT_INACTIVE');
    }
    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new AppException('AUTH_ACCOUNT_LOCKED');
    }
    if (!user.lockedUntil && user.status === 'LOCKED') {
      throw new AppException('AUTH_ACCOUNT_LOCKED');
    }

    const assignedRoles = user.roleAssignments.map((ra) => ra.role);
    if (assignedRoles.length === 0) {
      throw new AppException('RBAC_PERMISSION_DENIED', 'Tài khoản chưa được gán vai trò nào.');
    }

    const requestedRole = creds.requestedRole
      ? (creds.requestedRole.toUpperCase() as RoleCode)
      : undefined;
    if (requestedRole && (!ROLES.includes(requestedRole) || !assignedRoles.includes(requestedRole))) {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Tài khoản không được gán vai trò '${requestedRole}'.`,
      );
    }

    const activeRole: RoleCode =
      requestedRole ??
      (payload.activeRole && assignedRoles.includes(payload.activeRole)
        ? payload.activeRole
        : assignedRoles[0]);

    const userOrg = this.store.getOrganizationById(user.orgId);
    const userOrgName = userOrg?.name ?? 'Đơn vị không xác định';
    const userOrgPath = normalizeMaterializedPath(userOrg?.materializedPath ?? '/TKV/');
    const activeAssignment = user.roleAssignments.find((ra) => ra.role === activeRole);
    const scopedOrgId = activeAssignment?.scopedOrgId || user.orgId;
    const scopedOrg = this.store.getOrganizationById(scopedOrgId) ?? userOrg;

    return {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      orgId: user.orgId,
      orgName: userOrgName,
      orgPath: userOrgPath,
      roles: assignedRoles,
      activeRole,
      scopedOrgId,
      scopedOrgName: scopedOrg?.name ?? userOrgName,
      scopedOrgPath: normalizeMaterializedPath(scopedOrg?.materializedPath ?? userOrgPath),
      hrSynced: user.hrSynced,
      authSource: user.authSource,
    };
  }

  public buildActor(auth: AuthenticatedUserContext, creds: WsHandshakeCredentials): AuditActorContext {
    return {
      actorId: auth.userId,
      actorUsername: auth.username,
      actorFullName: auth.fullName,
      actorOrgId: auth.orgId,
      actorOrgName: auth.orgName,
      ipAddress: creds.ipAddress,
      userAgent: creds.userAgent,
    };
  }

  /**
   * Dựng ScopeContext theo ma trận RBAC đang hiệu lực (giống DataScopeGuard).
   * Trả `null` khi vai trò hiện tại có phạm vi NONE với mọi mã quyền yêu cầu.
   */
  public buildScope(
    auth: AuthenticatedUserContext,
    candidateCodes: PermissionCode[],
    actor: AuditActorContext,
  ): ScopeContext | null {
    let bestCode: PermissionCode = candidateCodes[0];
    let bestScope: DataScope = 'NONE';
    for (const code of candidateCodes) {
      const scope = this.store.getLivePermissionScope(auth.activeRole, code);
      if (DATA_SCOPE_RANK[scope] > DATA_SCOPE_RANK[bestScope]) {
        bestScope = scope;
        bestCode = code;
      }
    }
    if (bestScope === 'NONE') return null;

    const grantedScope = bestScope as Exclude<DataScope, 'NONE'>;
    const actorScopeOrgPath = normalizeMaterializedPath(auth.scopedOrgPath);

    const canAccessOrg = (targetOrgId: string, targetOrgPath: string): boolean => {
      if (grantedScope === 'A') return true;
      if (grantedScope === 'T') return isOrgPathInTree(actorScopeOrgPath, targetOrgPath);
      if (grantedScope === 'O') return targetOrgId === auth.scopedOrgId;
      return false;
    };
    const canAccessUser = (
      targetUserId: string,
      targetOrgId: string,
      targetOrgPath: string,
    ): boolean => {
      if (grantedScope === 'A') return true;
      if (grantedScope === 'T') return isOrgPathInTree(actorScopeOrgPath, targetOrgPath);
      if (grantedScope === 'O') return targetOrgId === auth.scopedOrgId;
      return targetUserId === auth.userId;
    };

    const denyWithAudit = async (
      targetType: string,
      targetId: string,
      targetPath: string,
      label: string | undefined,
    ): Promise<never> => {
      await this.auditLogService
        .append({
          ...actor,
          category: 'RBAC',
          action: httpMethodToAuditAction('GET'),
          targetType,
          targetId,
          targetLabel:
            label ??
            `Chặn join phòng WebSocket giám sát ngoài phạm vi DataScope '${grantedScope}' (${actorScopeOrgPath} -> ${targetPath})`,
          changesDiff: {
            summary: 'Chặn IDOR chéo đơn vị trên kênh WebSocket /ws/proctoring.',
            after: {
              activeRole: auth.activeRole,
              dataScope: grantedScope,
              actorScopeOrgId: auth.scopedOrgId,
              actorScopeOrgPath,
              targetPath,
            },
          },
          outcome: 'FAILURE',
        })
        .catch(() => undefined);
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Đơn vị đích (${targetPath}) nằm ngoài phạm vi đơn vị được phân quyền (${actorScopeOrgPath}, phạm vi ${grantedScope}).`,
      );
    };

    return {
      activeRole: auth.activeRole,
      permissionCode: bestCode,
      dataScope: grantedScope,
      actorId: auth.userId,
      actorOrgId: auth.orgId,
      actorScopeOrgId: auth.scopedOrgId,
      actorScopeOrgPath,
      canAccessOrg,
      canAccessUser,
      assertCanAccessOrg: async (targetOrgId, targetOrgPath, targetLabel) => {
        if (canAccessOrg(targetOrgId, targetOrgPath)) return;
        await denyWithAudit('DATA_SCOPE_ORG', targetOrgId, targetOrgPath, targetLabel);
      },
      assertCanAccessUser: async (targetUserId, targetOrgId, targetOrgPath, targetLabel) => {
        if (canAccessUser(targetUserId, targetOrgId, targetOrgPath)) return;
        await denyWithAudit('DATA_SCOPE_USER', targetUserId, targetOrgPath, targetLabel);
      },
    };
  }
}
