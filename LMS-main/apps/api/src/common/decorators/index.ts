import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import {
  AuditAction,
  AuditCategory,
  DataScope,
  PermissionCode,
  RoleCode,
} from '@lms/shared-types';
import {
  AUDITABLE_METADATA_KEY,
  IS_PUBLIC_KEY,
  RAW_RESPONSE_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../constants';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RawResponse = () => SetMetadata(RAW_RESPONSE_KEY, true);

export interface RequiredPermissionMetadata {
  codes: PermissionCode[];
  dynamicParamName?: string;
}

export const RequirePermission = (...codes: PermissionCode[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, { codes } satisfies RequiredPermissionMetadata);

export const RequireDynamicPermissionParam = (paramName: string) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, {
    codes: [],
    dynamicParamName: paramName,
  } satisfies RequiredPermissionMetadata);

export interface AuditableMetadata {
  category: AuditCategory;
  action: AuditAction;
  targetType: string;
  label?: string;
  targetIdParam?: string;
  targetIdFromResultKey?: string;
  automaticOnly?: boolean;
  logOnError?: boolean;
}

export const Auditable = (metadata: AuditableMetadata) =>
  SetMetadata(AUDITABLE_METADATA_KEY, metadata);

export interface AuthenticatedUserContext {
  userId: string;
  username: string;
  fullName: string;
  orgId: string;
  orgName: string;
  orgPath: string;
  roles: RoleCode[];
  activeRole: RoleCode;
  scopedOrgId: string;
  scopedOrgName: string;
  scopedOrgPath: string;
  hrSynced: boolean;
  authSource: 'AD_DOMAIN' | 'LOCAL';
}

export interface ScopeContext {
  activeRole: RoleCode;
  permissionCode: PermissionCode;
  dataScope: Exclude<DataScope, 'NONE'>;
  actorId: string;
  actorOrgId: string;
  actorScopeOrgId: string;
  actorScopeOrgPath: string;
  canAccessOrg: (targetOrgId: string, targetOrgPath: string) => boolean;
  canAccessUser: (targetUserId: string, targetOrgId: string, targetOrgPath: string) => boolean;
  assertCanAccessOrg: (targetOrgId: string, targetOrgPath: string, targetLabel?: string) => Promise<void>;
  assertCanAccessUser: (
    targetUserId: string,
    targetOrgId: string,
    targetOrgPath: string,
    targetLabel?: string,
  ) => Promise<void>;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUserContext => {
    const req = ctx.switchToHttp().getRequest<{ auth: AuthenticatedUserContext }>();
    return req.auth;
  },
);

export const CurrentScope = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ScopeContext => {
    const req = ctx.switchToHttp().getRequest<{ scope: ScopeContext }>();
    return req.scope;
  },
);
