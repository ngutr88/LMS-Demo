import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { normalizeMaterializedPath, RoleCode, ROLES } from '@lms/shared-types';
import { IS_PUBLIC_KEY } from '../constants';
import { AuthenticatedUserContext } from '../decorators';
import { AppException } from '../exceptions/app.exception';
import { buildJwtVerifyOptions, generateTraceId } from '../crypto.util';
import { extractClientIp, extractUserAgent, httpMethodToAuditAction } from '../request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import { AuditLogService } from '../../modules/audit/audit-log.service';
import { ExamJwtCache } from './exam-jwt-cache';
import {
  ExamAccessLookup, examAccessSnapshot, examScopes, type ExamAccessSnapshot, type ExamScopes,
} from './exam-access';
import { startExamTiming } from '../../modules/exams/exam-timing';
import { ownsExam } from '../../modules/exams/exam-shard';

export interface JwtAccessPayload {
  sub: string;
  username: string;
  orgId: string;
  orgPath: string;
  roles: RoleCode[];
  activeRole?: RoleCode;
  purpose?: 'ACCESS' | 'MFA_CHALLENGE';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly examJwt = new ExamJwtCache();
  private readonly examAccess = process.env.EXAM_CLUSTER_ID && process.env.EXAM_WORKER_INDEX !== undefined
    ? new ExamAccessLookup() : undefined;

  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly store: LmsStoreService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<Request & {
        traceId?: string;
        auth?: AuthenticatedUserContext;
        [examAccessSnapshot]?: ExamAccessSnapshot;
        [examScopes]?: ExamScopes;
      }>();

    if (!req.traceId) {
      req.traceId = generateTraceId();
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    let payload: Pick<JwtAccessPayload, 'sub' | 'purpose' | 'activeRole'>;
    try {
      // Cả API đơn tiến trình và worker đều kiểm tra lại tài khoản và RBAC
      // ở mỗi yêu cầu. Chỉ dùng lại chữ ký JWT trên các tuyến phòng thi.
      payload = this.examAccess || /\/exams\/(?:learner\/sessions|sessions\/[^/]+\/start|attempts\/[^/]+\/(?:submit|answers|result))\/?$/i.test(req.path)
        ? this.examJwt.verify(this.jwtService, token)
        : this.jwtService.verify<JwtAccessPayload>(token, buildJwtVerifyOptions());
    } catch (err: unknown) {
      const errName = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
      if (errName === 'TokenExpiredError') {
        throw new AppException('AUTH_TOKEN_EXPIRED');
      }
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    if (payload.purpose === 'MFA_CHALLENGE') {
      throw new AppException('AUTH_MFA_REQUIRED');
    }

    let access: ExamAccessSnapshot | undefined;
    if (this.examAccess) {
      // Only record a fixed route suffix, never the learner, attempt or URL.
      const step = /\/(sessions|start|answers|submit|result)\/?$/i.exec(req.path)?.[1].toLowerCase();
      const attached = req[examAccessSnapshot];
      const end = step ? startExamTiming(step + (attached === undefined ? '.access' : '.attached')) : undefined;
      try {
        // HTTP requests have no attachment. An explicit null means the
        // coordinator found no account and must never trigger another lookup.
        access = attached === undefined ? await this.examAccess.lookup(payload.sub) : attached;
        if (!access?.user?.id || access.user.id !== payload.sub) {
          throw new AppException('AUTH_UNAUTHORIZED');
        }
      } finally {
        end?.();
      }
    }
    const user = this.examAccess ? access?.user : this.store.findUserRecordById(payload.sub);
    if (!user) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    if (user.status === 'INACTIVE') {
      throw new AppException('AUTH_ACCOUNT_INACTIVE');
    }

    const nowMs = Date.now();
    if (user.lockedUntil) {
      const lockExpiresMs = new Date(user.lockedUntil).getTime();
      if (lockExpiresMs > nowMs) {
        throw new AppException('AUTH_ACCOUNT_LOCKED', undefined, {
          lockedUntil: user.lockedUntil,
        });
      }
      // Tự động mở khóa khi hết hạn khóa tạm thời 15 phút
      user.lockedUntil = null;
      if ('failedLoginCount' in user) user.failedLoginCount = 0;
      if (user.status === 'LOCKED') {
        user.status = 'ACTIVE';
      }
    } else if (user.status === 'LOCKED') {
      throw new AppException('AUTH_ACCOUNT_LOCKED', 'Tài khoản đã bị Quản trị viên tạm khóa.');
    }

    const assignedRoles = user.roleAssignments.map((ra) => ra.role);
    if (assignedRoles.length === 0) {
      throw new AppException('RBAC_PERMISSION_DENIED', 'Tài khoản chưa được gán vai trò nào.');
    }

    const headerRoleRaw = req.headers['x-active-role'];
    const requestedRole =
      typeof headerRoleRaw === 'string' && headerRoleRaw.trim().length > 0
        ? (headerRoleRaw.trim().toUpperCase() as RoleCode)
        : undefined;

    const getOrg = (id: string) => access
      ? access.organizations.find(org => org?.id === id)
      : this.store.getOrganizationById(id);
    const userOrg = getOrg(user.orgId);
    const userOrgName = userOrg?.name ?? 'Đơn vị không xác định';
    const userOrgPath = normalizeMaterializedPath(userOrg?.materializedPath ?? '/TKV/');

    if (requestedRole) {
      if (!ROLES.includes(requestedRole) || !assignedRoles.includes(requestedRole)) {
        await this.auditLogService.append({
          actorId: user.id,
          actorUsername: user.username,
          actorFullName: user.fullName,
          actorOrgId: user.orgId,
          actorOrgName: userOrgName,
          ipAddress: extractClientIp(req),
          userAgent: extractUserAgent(req),
          category: 'RBAC',
          action: httpMethodToAuditAction(req.method),
          targetType: 'ACTIVE_ROLE_HEADER',
          targetId: requestedRole,
          targetLabel: `Từ chối vai trò X-Active-Role '${requestedRole}' không thuộc tài khoản '${user.username}'`,
          changesDiff: {
            summary: 'Phát hiện yêu cầu sử dụng vai trò không được cấp cho tài khoản.',
            after: { requestedRole, assignedRoles },
          },
          outcome: 'FAILURE',
        });
        throw new AppException(
          'RBAC_PERMISSION_DENIED',
          `Tài khoản không được gán vai trò '${requestedRole}' trên header X-Active-Role.`,
          { requestedRole, assignedRoles },
        );
      }
    }

    const activeRole: RoleCode =
      requestedRole ??
      (payload.activeRole && assignedRoles.includes(payload.activeRole)
        ? payload.activeRole
        : assignedRoles[0]);

    // Cổng chỉ định tuyến theo gợi ý. Worker đối chiếu danh tính đã xác minh
    // trước khi đọc lượt thi. Giám thị được định tuyến theo chủ bài, không theo người gọi.
    if (this.examAccess && activeRole === 'HV' && !ownsExam(payload.sub)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }

    const activeAssignment = user.roleAssignments.find((ra) => ra.role === activeRole);
    const scopedOrgId = activeAssignment?.scopedOrgId || user.orgId;
    const scopedOrg = scopedOrgId === user.orgId ? userOrg : getOrg(scopedOrgId);
    if (access) {
      if (!userOrg?.materializedPath || !scopedOrg?.materializedPath) {
        throw new AppException('DATA_SCOPE_FORBIDDEN');
      }
      req[examScopes] = access.permissions[activeRole] ?? {};
    }
    const scopedOrgName = scopedOrg?.name ?? userOrgName;
    const scopedOrgPath = scopedOrg && scopedOrg !== userOrg
      ? normalizeMaterializedPath(scopedOrg.materializedPath ?? userOrgPath)
      : userOrgPath;

    req.auth = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      orgId: user.orgId,
      orgName: userOrgName,
      orgPath: userOrgPath,
      roles: assignedRoles,
      activeRole,
      scopedOrgId,
      scopedOrgName,
      scopedOrgPath,
      hrSynced: user.hrSynced,
      authSource: user.authSource,
    };

    return true;
  }
}
