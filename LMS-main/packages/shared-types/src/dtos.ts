import {
  AccountStatus,
  AuditAction,
  AuditCategory,
  AuditOutcome,
  AuthSource,
  CatalogType,
  DataScope,
  RoleCode,
  SyncSource,
} from './enums';
import { ApiErrorCode } from './errors';
import { PermissionCode, RbacRoleMatrixMap } from './rbac';

/**
 * Chuẩn Response Envelope khớp Mục 1.2 docs/API.md
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorDetail {
  code: ApiErrorCode | string;
  message: string;
  details?: Record<string, unknown>;
  traceId?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

/**
 * Cây Tổ chức Tập đoàn TKV & 42+ Đơn vị thành viên (docs/DATABASE.md §2.1)
 */
export interface OrganizationDto {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  materializedPath: string;
  level: number;
  syncSource: SyncSource;
  memberCount?: number;
  children?: OrganizationTreeNodeDto[];
}

export interface OrganizationTreeNodeDto extends OrganizationDto {
  children: OrganizationTreeNodeDto[];
}

/**
 * Danh mục Chức danh (positions)
 */
export interface PositionDto {
  id: string;
  code: string;
  name: string;
  groupName: string | null;
  syncSource: SyncSource;
  status?: 'ACTIVE' | 'INACTIVE';
}

/**
 * Danh mục Dùng chung (organizations, positions, topics, cost-types) — FR-ADM-03
 */
export interface CatalogItemDto {
  id: string;
  type?: CatalogType;
  code: string;
  name: string;
  category?: string | null;
  groupName?: string | null;
  description?: string | null;
  parentId?: string | null;
  materializedPath?: string;
  level?: number;
  syncSource: SyncSource;
  status: 'ACTIVE' | 'DRAFT' | 'INACTIVE';
  updatedAt?: string;
}

/**
 * Phân công Vai trò & Phạm vi đơn vị riêng cho người dùng (user_roles)
 */
export interface UserRoleAssignmentDto {
  role: RoleCode;
  scopedOrgId: string | null;
  scopedOrgCode?: string | null;
  scopedOrgName?: string | null;
  scopedOrgPath?: string | null;
}

/**
 * Hồ sơ Người dùng (users — FR-ADM-02)
 */
export interface UserDto {
  id: string;
  employeeCode: string | null;
  username: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  orgId: string;
  orgCode?: string;
  orgName?: string;
  orgPath?: string;
  positionId: string | null;
  positionCode?: string | null;
  positionName?: string | null;
  authSource: AuthSource;
  mfaEnabled: boolean;
  hrSynced: boolean;
  status: AccountStatus;
  roles: RoleCode[];
  roleAssignments?: UserRoleAssignmentDto[];
  failedLoginCount?: number;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Hồ sơ Phiên Đăng nhập Hiện tại (/api/v1/me)
 */
export interface MeProfileDto extends UserDto {
  organization: OrganizationDto;
  position?: PositionDto | null;
  activeRole: RoleCode;
  effectivePermissions: Record<PermissionCode, DataScope>;
}

/**
 * Xác thực SSO AD-Domain & Local MFA (/api/v1/auth/*)
 */
export interface SsoAccountOptionDto {
  username: string;
  fullName: string;
  employeeCode: string | null;
  orgId?: string;
  orgName: string;
  orgPath?: string;
  roles: RoleCode[];
}

export interface SsoInitiateResponseDto {
  driver: string;
  authorizeUrl: string;
  state: string;
  mockAccounts?: SsoAccountOptionDto[];
}

export interface LoginResponseDto {
  mfaRequired: boolean;
  mfaChallengeToken?: string;
  mfaMethod?: 'TOTP' | 'EMAIL_OTP';
  maskedDestination?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  user?: MeProfileDto;
}

/**
 * Bộ lọc & Nhập hàng loạt Người dùng + Đồng bộ HR-TKV
 */
export interface UserListQueryParams {
  page?: number;
  limit?: number;
  orgId?: string;
  role?: RoleCode;
  authSource?: AuthSource;
  status?: AccountStatus;
  search?: string;
}

export interface ImportUserRowDto {
  employeeCode?: string | null;
  username: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  orgCode?: string;
  orgId?: string;
  positionCode?: string | null;
  positionId?: string | null;
  roles?: RoleCode[] | string;
  authSource?: AuthSource;
  password?: string;
}

export interface ImportUsersErrorItemDto {
  row: number;
  username?: string;
  message: string;
}

export interface ImportUsersResultDto {
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  failedCount: number;
  errors: ImportUsersErrorItemDto[];
}

export interface HrSyncResultDto {
  syncedAt: string;
  driver: string;
  organizationsSynced: number;
  positionsSynced?: number;
  usersCreated: number;
  usersUpdated: number;
  message: string;
}

/**
 * Ma trận Phân quyền RBAC (/api/v1/admin/rbac/matrix — FR-ADM-04)
 */
export interface RbacRoleInfoDto {
  code: RoleCode;
  name: string;
  description: string;
  isSystem: boolean;
  userCount?: number;
}

export interface RbacPermissionInfoDto {
  code: PermissionCode;
  name: string;
  group: string;
  description: string;
  cbqlOnlyInOps?: boolean;
  immutableAdminOnly?: boolean;
}

export interface RbacMatrixDto {
  roles: RbacRoleInfoDto[];
  permissions: RbacPermissionInfoDto[];
  matrix: RbacRoleMatrixMap;
  auditLogImmutable: boolean;
  updatedAt?: string;
  updatedBy?: string | null;
}

/**
 * Thiết lập Cấu hình Hệ thống (/api/v1/admin/settings — FR-ADM-05)
 */
export interface BrandingSettingsDto {
  systemName: string;
  organizationName: string;
  parentGroupName: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string;
  supportHotline: string;
  footerText: string;
}

export interface GradingScaleSettingsDto {
  scaleType: 'SCALE_10' | 'SCALE_100';
  defaultPassScore: number;
  roundingMode: 'HALF_UP' | 'ONE_DECIMAL' | 'TWO_DECIMALS';
  mandatoryVideoMinPct: number;
  maxExamViolations: number;
}

export type NotificationEventKey =
  | 'ENROLLMENT_APPROVED'
  | 'EXAM_REMINDER'
  | 'CERT_ISSUED'
  | 'POST_COURSE_SURVEY'
  | 'ACCOUNT_SECURITY';

export interface NotificationTemplateToggleDto {
  eventKey: NotificationEventKey;
  label: string;
  description?: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  subjectTemplate: string;
}

export interface AuthPolicySettingsDto {
  adSsoEnabled: boolean;
  localMfaRequired: boolean;
  lockoutThreshold: number;
  lockoutDurationMinutes: number;
  accessTokenTtlMinutes: number;
  auditRetentionMonths: number;
}

export interface SystemSettingsDto {
  branding: BrandingSettingsDto;
  grading: GradingScaleSettingsDto;
  notifications: NotificationTemplateToggleDto[];
  authPolicy?: AuthPolicySettingsDto;
  updatedAt?: string;
  updatedBy?: string | null;
}

/**
 * Nhật ký Hệ thống Bất biến (/api/v1/admin/audit-logs — FR-ADM-06)
 */
export interface AuditChangesDiffDto {
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  summary?: string;
}

export interface AuditLogDto {
  id: string;
  createdAt: string;
  actorId: string | null;
  actorUsername: string;
  actorFullName?: string | null;
  actorOrgId: string | null;
  actorOrgName?: string | null;
  category: AuditCategory;
  action: AuditAction;
  targetType: string;
  targetId: string;
  targetLabel: string;
  ipAddress: string;
  userAgent: string | null;
  changesDiff: AuditChangesDiffDto | Record<string, unknown> | null;
  outcome: AuditOutcome;
  integrityHash?: string;
}

export interface AuditLogQueryParams {
  page?: number;
  limit?: number;
  category?: AuditCategory;
  action?: AuditAction;
  outcome?: AuditOutcome;
  actor?: string;
  from?: string;
  to?: string;
  search?: string;
}

/**
 * Trạng thái sức khỏe API (/api/v1/health)
 */
export interface HealthStatusDto {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  storageMode: 'postgres' | 'in-memory';
  organizationCount: number;
  userCount?: number;
}
