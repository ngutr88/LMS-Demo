import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import {
  DATA_SCOPE_RANK,
  DataScope,
  isOrgPathInTree,
  normalizeMaterializedPath,
  PERMISSION_CODES,
  PermissionCode,
} from '@lms/shared-types';
import { IS_PUBLIC_KEY, REQUIRED_PERMISSIONS_KEY } from '../constants';
import {
  AuthenticatedUserContext,
  RequiredPermissionMetadata,
  ScopeContext,
} from '../decorators';
import { AppException } from '../exceptions/app.exception';
import {
  buildAuditActorFromRequest,
  httpMethodToAuditAction,
} from '../request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import { AuditLogService } from '../../modules/audit/audit-log.service';
import { examScopes, type ExamScopes } from './exam-access';

@Injectable()
export class DataScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: LmsStoreService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const permMeta = this.reflector.getAllAndOverride<RequiredPermissionMetadata | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!permMeta) {
      return true;
    }

    const req = context.switchToHttp().getRequest<
      Request & {
        auth?: AuthenticatedUserContext;
        [examScopes]?: ExamScopes;
        scope?: ScopeContext;
      }
    >();

    const auth = req.auth;
    if (!auth) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    let candidateCodes: PermissionCode[] = [...permMeta.codes];
    if (permMeta.dynamicParamName) {
      const rawCode = String(req.params?.[permMeta.dynamicParamName] ?? '')
        .trim()
        .toUpperCase() as PermissionCode;
      if (!PERMISSION_CODES.includes(rawCode)) {
        throw new AppException(
          'VALIDATION_ERROR',
          `Mã nhóm quyền '${rawCode}' không nằm trong 12 nhóm quyền chuẩn của hệ thống.`,
        );
      }
      candidateCodes = [rawCode];
    }

    if (candidateCodes.length === 0) {
      return true;
    }

    // Nạp data_scope trực tiếp từ ma trận RBAC đang hiệu lực (thay đổi qua /admin/rbac/matrix có hiệu lực tức thời!)
    let bestCode: PermissionCode = candidateCodes[0];
    let bestScope: DataScope = 'NONE';
    for (const code of candidateCodes) {
      const scope = req[examScopes]
        ? req[examScopes][code] ?? 'NONE'
        : this.store.getLivePermissionScope(auth.activeRole, code);
      if (DATA_SCOPE_RANK[scope] > DATA_SCOPE_RANK[bestScope]) {
        bestScope = scope;
        bestCode = code;
      }
    }

    if (bestScope === 'NONE') {
      await this.auditLogService.append({
        ...buildAuditActorFromRequest(req),
        category: 'RBAC',
        action: httpMethodToAuditAction(req.method),
        targetType: 'PERMISSION_DENIED',
        targetId: candidateCodes.join(','),
        targetLabel: `Từ chối quyền [${candidateCodes.join(' / ')}] cho vai trò '${auth.activeRole}' tại ${req.method} ${req.path}`,
        changesDiff: {
          summary: 'Chặn truy cập do vai trò hiện tại có phạm vi NONE trên ma trận RBAC.',
          after: {
            activeRole: auth.activeRole,
            requiredPermissions: candidateCodes,
            path: req.originalUrl || req.url,
          },
        },
        outcome: 'FAILURE',
      });

      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Vai trò '${auth.activeRole}' không được cấp quyền thực hiện chức năng này (${candidateCodes.join(' / ')}).`,
        {
          activeRole: auth.activeRole,
          requiredPermissions: candidateCodes,
        },
      );
    }

    const grantedScope = bestScope as Exclude<DataScope, 'NONE'>;
    const actorScopeOrgPath = normalizeMaterializedPath(auth.scopedOrgPath);

    const canAccessOrg = (targetOrgId: string, targetOrgPath: string): boolean => {
      if (grantedScope === 'A') return true;
      if (grantedScope === 'T') {
        return isOrgPathInTree(actorScopeOrgPath, targetOrgPath);
      }
      if (grantedScope === 'O') {
        return targetOrgId === auth.scopedOrgId;
      }
      // Scope 'S' (Self) không cho phép duyệt dữ liệu cấp đơn vị
      return false;
    };

    const canAccessUser = (
      targetUserId: string,
      targetOrgId: string,
      targetOrgPath: string,
    ): boolean => {
      if (grantedScope === 'A') return true;
      if (grantedScope === 'T') {
        return isOrgPathInTree(actorScopeOrgPath, targetOrgPath);
      }
      if (grantedScope === 'O') {
        return targetOrgId === auth.scopedOrgId;
      }
      return targetUserId === auth.userId;
    };

    const assertCanAccessOrg = async (
      targetOrgId: string,
      targetOrgPath: string,
      targetLabel?: string,
    ): Promise<void> => {
      if (canAccessOrg(targetOrgId, targetOrgPath)) {
        return;
      }
      await this.auditLogService.append({
        ...buildAuditActorFromRequest(req),
        category: 'RBAC',
        action: httpMethodToAuditAction(req.method),
        targetType: 'DATA_SCOPE_ORG',
        targetId: targetOrgId,
        targetLabel:
          targetLabel ??
          `Chặn truy cập chéo đơn vị ngoài phạm vi DataScope '${grantedScope}' (${actorScopeOrgPath} -> ${targetOrgPath})`,
        changesDiff: {
          summary: 'Chặn lỗ hổng IDOR chéo đơn vị thành viên TKV.',
          after: {
            activeRole: auth.activeRole,
            dataScope: grantedScope,
            actorScopeOrgId: auth.scopedOrgId,
            actorScopeOrgPath,
            targetOrgId,
            targetOrgPath,
          },
        },
        outcome: 'FAILURE',
      });
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Đơn vị đích (${targetOrgPath}) nằm ngoài phạm vi đơn vị được phân quyền (${actorScopeOrgPath}, phạm vi ${grantedScope}).`,
        {
          dataScope: grantedScope,
          actorScopeOrgPath,
          targetOrgId,
          targetOrgPath,
        },
      );
    };

    const assertCanAccessUser = async (
      targetUserId: string,
      targetOrgId: string,
      targetOrgPath: string,
      targetLabel?: string,
    ): Promise<void> => {
      if (canAccessUser(targetUserId, targetOrgId, targetOrgPath)) {
        return;
      }
      await this.auditLogService.append({
        ...buildAuditActorFromRequest(req),
        category: 'RBAC',
        action: httpMethodToAuditAction(req.method),
        targetType: 'DATA_SCOPE_USER',
        targetId: targetUserId,
        targetLabel:
          targetLabel ??
          `Chặn truy cập nhân sự ngoài phạm vi DataScope '${grantedScope}' (${actorScopeOrgPath} -> ${targetOrgPath})`,
        changesDiff: {
          summary: 'Chặn lỗ hổng IDOR truy xuất/sửa đổi nhân sự đơn vị khác.',
          after: {
            activeRole: auth.activeRole,
            dataScope: grantedScope,
            actorScopeOrgId: auth.scopedOrgId,
            actorScopeOrgPath,
            targetUserId,
            targetOrgId,
            targetOrgPath,
          },
        },
        outcome: 'FAILURE',
      });
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Nhân sự thuộc đơn vị (${targetOrgPath}) nằm ngoài phạm vi quản lý (${actorScopeOrgPath}, phạm vi ${grantedScope}).`,
        {
          dataScope: grantedScope,
          actorScopeOrgPath,
          targetUserId,
          targetOrgId,
          targetOrgPath,
        },
      );
    };

    req.scope = {
      activeRole: auth.activeRole,
      permissionCode: bestCode,
      dataScope: grantedScope,
      actorId: auth.userId,
      actorOrgId: auth.orgId,
      actorScopeOrgId: auth.scopedOrgId,
      actorScopeOrgPath,
      canAccessOrg,
      canAccessUser,
      assertCanAccessOrg,
      assertCanAccessUser,
    };

    return true;
  }
}
