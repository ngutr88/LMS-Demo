/**
 * 5 Vai trò nghiệp vụ trong hệ thống E-Learning VBS (TKV)
 * Tham chiếu: AGENT.md §4.1 & docs/PRD.md §3.1
 */
export const ROLES = ['HV', 'GV', 'CBQL', 'AD', 'LD'] as const;
export type RoleCode = (typeof ROLES)[number];

export const ROLE_LABELS_VN: Record<RoleCode, string> = {
  HV: 'Học viên',
  GV: 'Giảng viên',
  CBQL: 'CBQL Đào tạo',
  AD: 'Quản trị Hệ thống',
  LD: 'Lãnh đạo',
};

export const ROLE_DESCRIPTIONS_VN: Record<RoleCode, string> = {
  HV: 'Cán bộ, kỹ sư, công nhân viên thuộc các đơn vị TKV và học viên đối tác ngoài tập đoàn.',
  GV: 'Giảng viên cơ hữu và thỉnh giảng phụ trách học liệu, giảng dạy, ra đề, coi thi, chấm bài.',
  CBQL: 'Chuyên viên Phòng Đào tạo VBS và cán bộ phụ trách đào tạo tại 42+ đơn vị thành viên TKV.',
  AD: 'Chuyên viên CNTT vận hành hệ thống, quản lý tài khoản, đồng bộ tổ chức, RBAC và Audit Log.',
  LD: 'Ban Giám hiệu VBS, Lãnh đạo Tập đoàn TKV và Lãnh đạo đơn vị thành viên theo dõi KPI/ROI.',
};

/**
 * 4 Không gian giao diện điều hướng trên Web (data-role)
 */
export const WORKSPACES = ['hv', 'gv', 'ad', 'ld'] as const;
export type WorkspaceCode = (typeof WORKSPACES)[number];

export const WORKSPACE_LABELS_VN: Record<WorkspaceCode, string> = {
  hv: 'Không gian Học viên',
  gv: 'Nghiệp vụ Đào tạo',
  ad: 'Quản trị Hệ thống',
  ld: 'Không gian Lãnh đạo',
};

export const ROLE_TO_WORKSPACE: Record<RoleCode, WorkspaceCode> = {
  HV: 'hv',
  GV: 'gv',
  CBQL: 'gv',
  AD: 'ad',
  LD: 'ld',
};

export const ROLE_DEFAULT_ROUTE: Record<RoleCode, string> = {
  HV: '/learner/dashboard',
  GV: '/ops/dashboard',
  CBQL: '/ops/dashboard',
  AD: '/admin/users',
  LD: '/executive/dashboard',
};

/**
 * Phạm vi dữ liệu đa cấp (Data Scope) chống lộ dữ liệu chéo giữa 42+ đơn vị thành viên TKV
 * Tham chiếu: AGENT.md §4.2 & docs/PRD.md §3.2
 */
export const DATA_SCOPES = ['A', 'T', 'O', 'S', 'NONE'] as const;
export type DataScope = (typeof DATA_SCOPES)[number];

export const DATA_SCOPE_SYMBOLS: Record<DataScope, 'A' | 'T' | 'O' | 'S' | '—'> = {
  A: 'A',
  T: 'T',
  O: 'O',
  S: 'S',
  NONE: '—',
};

export const DATA_SCOPE_SHORT_LABELS_VN: Record<DataScope, string> = {
  A: 'Toàn hệ thống',
  T: 'Cây đơn vị',
  O: 'Đơn vị / Lớp phụ trách',
  S: 'Cá nhân',
  NONE: 'Không cấp quyền',
};

export const DATA_SCOPE_LABELS_VN: Record<DataScope, string> = {
  A: 'A — Toàn hệ thống (Tất cả 42+ đơn vị)',
  T: 'T — Cây đơn vị (Đơn vị chủ quản & cấp dưới)',
  O: 'O — Đơn vị mình / Lớp được phân công',
  S: 'S — Dữ liệu cá nhân đăng nhập',
  NONE: '— — Không có quyền truy cập',
};

export const DATA_SCOPE_RANK: Record<DataScope, number> = {
  NONE: 0,
  S: 1,
  O: 2,
  T: 3,
  A: 4,
};

export function formatDataScopeSymbol(scope: DataScope): 'A' | 'T' | 'O' | 'S' | '—' {
  return DATA_SCOPE_SYMBOLS[scope] ?? '—';
}

/**
 * Nguồn xác thực tài khoản (FR-ADM-01)
 */
export const AUTH_SOURCES = ['AD_DOMAIN', 'LOCAL'] as const;
export type AuthSource = (typeof AUTH_SOURCES)[number];

export const AUTH_SOURCE_LABELS_VN: Record<AuthSource, string> = {
  AD_DOMAIN: 'AD-Domain (SSO)',
  LOCAL: 'Cục bộ + MFA',
};

/**
 * Trạng thái tài khoản người dùng
 */
export const ACCOUNT_STATUSES = ['ACTIVE', 'LOCKED', 'INACTIVE'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type UserStatus = AccountStatus;

export const ACCOUNT_STATUS_LABELS_VN: Record<AccountStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  LOCKED: 'Tạm khóa',
  INACTIVE: 'Ngừng hoạt động',
};

/**
 * Nguồn đồng bộ danh mục & nhân sự
 */
export const SYNC_SOURCES = ['HR_TKV', 'IMPORT', 'MANUAL'] as const;
export type SyncSource = (typeof SYNC_SOURCES)[number];

export const SYNC_SOURCE_LABELS_VN: Record<SyncSource, string> = {
  HR_TKV: 'Đồng bộ HR-TKV',
  IMPORT: 'Nhập Excel/CSV',
  MANUAL: 'Nhập thủ công',
};

/**
 * Các nhóm danh mục dùng chung (FR-ADM-03)
 */
export const CATALOG_TYPES = ['organizations', 'positions', 'topics', 'cost-types'] as const;
export type CatalogType = (typeof CATALOG_TYPES)[number];

export const CATALOG_TYPE_LABELS_VN: Record<CatalogType, string> = {
  organizations: 'Cây đơn vị tổ chức',
  positions: 'Danh mục Chức danh',
  topics: 'Chủ đề & Phân nhóm đào tạo',
  'cost-types': 'Khoản mục chi phí đào tạo',
};

/**
 * Các trường dữ liệu gốc khóa chỉ xem khi hrSynced = true (FR-ADM-02)
 */
export const HR_SYNCED_READONLY_FIELDS = [
  'employeeCode',
  'fullName',
  'orgId',
  'positionId',
] as const;
export type HrSyncedReadonlyField = (typeof HR_SYNCED_READONLY_FIELDS)[number];

/**
 * Phân loại Nhật ký Hệ thống Bất biến (FR-ADM-06 & docs/DATABASE.md §2.6)
 */
export const AUDIT_CATEGORIES = [
  'AUTH',
  'USER',
  'RBAC',
  'CLASS',
  'CONTENT',
  'GRADING',
  'CERTIFICATE',
  'SYSTEM',
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABELS_VN: Record<AuditCategory, string> = {
  AUTH: 'Xác thực & Phiên',
  USER: 'Người dùng & Tổ chức',
  RBAC: 'Phân quyền RBAC',
  CLASS: 'Lớp học & Ghi danh',
  CONTENT: 'Học liệu & Khóa học',
  GRADING: 'Khảo thí & Chấm điểm',
  CERTIFICATE: 'Xét HT & Chứng chỉ',
  SYSTEM: 'Cấu hình & Hệ thống',
};

/**
 * 8 mã hành động cốt lõi trong DATABASE.md §2.6 + LOGOUT cho phiên đăng xuất
 */
export const CORE_AUDIT_ACTIONS = [
  'LOGIN',
  'LOGIN_FAILED',
  'CREATE',
  'UPDATE',
  'DELETE',
  'APPROVE',
  'REVOKE',
  'EXPORT',
] as const;

export const AUDIT_ACTIONS = [
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'CREATE',
  'UPDATE',
  'DELETE',
  'APPROVE',
  'REVOKE',
  'EXPORT',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ACTION_LABELS_VN: Record<AuditAction, string> = {
  LOGIN: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  CREATE: 'Tạo mới',
  UPDATE: 'Cập nhật',
  DELETE: 'Xóa / Khóa',
  APPROVE: 'Phê duyệt',
  REVOKE: 'Thu hồi',
  EXPORT: 'Xuất dữ liệu',
};

export const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const AUDIT_OUTCOME_LABELS_VN: Record<AuditOutcome, string> = {
  SUCCESS: 'Thành công',
  FAILURE: 'Thất bại',
};
