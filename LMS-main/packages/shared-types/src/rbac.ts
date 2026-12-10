import { DataScope, DATA_SCOPE_RANK, RoleCode, ROLES } from './enums';

/**
 * 12 Mã nhóm quyền chức năng RBAC cốt lõi khớp Mục 3.2 docs/PRD.md
 */
export const PERMISSION_CODES = [
  'COURSE_LEARN',
  'CLASS_ENROLL',
  'CLASS_MANAGE',
  'MATERIAL_MANAGE',
  'EXAM_MANAGE',
  'EXAM_PROCTOR',
  'ATTENDANCE_GRADE',
  'CERT_COMPLETION',
  'PLAN_BUDGET',
  'USER_ORG_MANAGE',
  'RBAC_AUDIT_SYSTEM',
  'REPORT_VIEW',
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export interface PermissionDefinition {
  code: PermissionCode;
  name: string;
  group: string;
  description: string;
  /** Đánh dấu nhóm chức năng chỉ dành cho CBQL trong không gian Nghiệp vụ Đào tạo (ẩn với GV thuần túy) */
  cbqlOnlyInOps?: boolean;
  /** Quyền hệ thống trọng yếu của Quản trị viên (không bao giờ cấp quyền xóa/sửa Audit Log) */
  immutableAdminOnly?: boolean;
}

export const PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  {
    code: 'COURSE_LEARN',
    name: 'Xem & học khóa học',
    group: 'Học tập & Ghi danh',
    description: 'Truy cập danh mục khóa học, xem bài giảng Video HLS / SCORM / PDF và nộp bài tập.',
  },
  {
    code: 'CLASS_ENROLL',
    name: 'Đăng ký / hủy đăng ký lớp học',
    group: 'Học tập & Ghi danh',
    description: 'Tự đăng ký lớp học hoặc phê duyệt / ghi danh học viên vào các lớp đào tạo.',
  },
  {
    code: 'CLASS_MANAGE',
    name: 'Quản lý lớp học',
    group: 'Tổ chức Đào tạo',
    description: 'Khởi tạo lớp học Online/Offline/Blended, cấu hình điều kiện tiên quyết, sĩ số và trọng số.',
  },
  {
    code: 'MATERIAL_MANAGE',
    name: 'Quản lý nội dung & thư viện học liệu',
    group: 'Tổ chức Đào tạo',
    description: 'Tải lên, biên tập khóa học, đề cương chương/bài và chia sẻ học liệu số.',
  },
  {
    code: 'EXAM_MANAGE',
    name: 'Ngân hàng câu hỏi, tạo đề & tổ chức ca thi',
    group: 'Khảo thí & Chứng chỉ',
    description: 'Quản lý 5 loại câu hỏi, sinh mã đề tự động theo ma trận và lập lịch ca thi.',
  },
  {
    code: 'EXAM_PROCTOR',
    name: 'Giám sát thi trực tuyến & chấm điểm',
    group: 'Khảo thí & Chứng chỉ',
    description: 'Theo dõi phòng thi thời gian thực, xử lý vi phạm quy chế và chấm bài tự luận.',
  },
  {
    code: 'ATTENDANCE_GRADE',
    name: 'Điểm danh & nhập điểm quá trình',
    group: 'Tổ chức Đào tạo',
    description: 'Tạo mã QR điểm danh buổi học trực tiếp/kết hợp và cập nhật điểm quá trình.',
  },
  {
    code: 'CERT_COMPLETION',
    name: 'Xét hoàn thành & cấp / thu hồi chứng chỉ',
    group: 'Khảo thí & Chứng chỉ',
    description: 'Đối chiếu tiêu chí hoàn thành khóa học, phê duyệt cấp mã chứng chỉ VBS-YYYY-XXXX và thu hồi.',
    cbqlOnlyInOps: true,
  },
  {
    code: 'PLAN_BUDGET',
    name: 'Kế hoạch năm, chi phí & duyệt nhu cầu',
    group: 'Chiến lược & Kế hoạch',
    description: 'Quản lý khung năng lực chức danh, khảo sát nhu cầu 42+ đơn vị, kế hoạch năm và chi phí.',
    cbqlOnlyInOps: true,
  },
  {
    code: 'USER_ORG_MANAGE',
    name: 'Quản lý người dùng & danh mục tổ chức',
    group: 'Quản trị Hệ thống',
    description: 'Quản lý tài khoản, đồng bộ HR-TKV, nhập Excel/CSV và quản trị cây tổ chức 42+ đơn vị.',
  },
  {
    code: 'RBAC_AUDIT_SYSTEM',
    name: 'Phân quyền (RBAC), cấu hình & Audit Log',
    group: 'Quản trị Hệ thống',
    description: 'Cấu hình ma trận RBAC, thiết lập hệ thống và tra cứu/xuất Nhật ký kiểm toán bất biến (chỉ đọc/xuất).',
    immutableAdminOnly: true,
  },
  {
    code: 'REPORT_VIEW',
    name: 'Báo cáo thống kê & Dashboard KPI',
    group: 'Báo cáo & Điều hành',
    description: 'Xem thống kê kết quả học tập, so sánh đơn vị thành viên và Dashboard KPI/ROI Lãnh đạo.',
  },
] as const;

export type RbacRoleMatrixMap = Record<RoleCode, Record<PermissionCode, DataScope>>;

/**
 * Ma trận phân quyền mặc định 5 Vai trò × 12 Nhóm quyền khớp chính xác 100% Mục 3.2 docs/PRD.md
 */
export const DEFAULT_RBAC_MATRIX: RbacRoleMatrixMap = {
  HV: {
    COURSE_LEARN: 'S',
    CLASS_ENROLL: 'S',
    CLASS_MANAGE: 'NONE',
    MATERIAL_MANAGE: 'NONE',
    EXAM_MANAGE: 'NONE',
    EXAM_PROCTOR: 'NONE',
    ATTENDANCE_GRADE: 'NONE',
    CERT_COMPLETION: 'NONE',
    PLAN_BUDGET: 'NONE',
    USER_ORG_MANAGE: 'NONE',
    RBAC_AUDIT_SYSTEM: 'NONE',
    REPORT_VIEW: 'S',
  },
  GV: {
    COURSE_LEARN: 'O',
    CLASS_ENROLL: 'NONE',
    CLASS_MANAGE: 'O',
    MATERIAL_MANAGE: 'O',
    EXAM_MANAGE: 'O',
    EXAM_PROCTOR: 'O',
    ATTENDANCE_GRADE: 'O',
    CERT_COMPLETION: 'NONE',
    PLAN_BUDGET: 'NONE',
    USER_ORG_MANAGE: 'NONE',
    RBAC_AUDIT_SYSTEM: 'NONE',
    REPORT_VIEW: 'O',
  },
  CBQL: {
    COURSE_LEARN: 'T',
    CLASS_ENROLL: 'T',
    CLASS_MANAGE: 'T',
    MATERIAL_MANAGE: 'T',
    EXAM_MANAGE: 'T',
    EXAM_PROCTOR: 'T',
    ATTENDANCE_GRADE: 'T',
    CERT_COMPLETION: 'T',
    PLAN_BUDGET: 'T',
    USER_ORG_MANAGE: 'NONE',
    RBAC_AUDIT_SYSTEM: 'NONE',
    REPORT_VIEW: 'T',
  },
  AD: {
    COURSE_LEARN: 'A',
    CLASS_ENROLL: 'A',
    CLASS_MANAGE: 'A',
    MATERIAL_MANAGE: 'A',
    EXAM_MANAGE: 'A',
    EXAM_PROCTOR: 'A',
    ATTENDANCE_GRADE: 'A',
    CERT_COMPLETION: 'A',
    PLAN_BUDGET: 'A',
    USER_ORG_MANAGE: 'A',
    RBAC_AUDIT_SYSTEM: 'A',
    REPORT_VIEW: 'A',
  },
  LD: {
    COURSE_LEARN: 'T',
    CLASS_ENROLL: 'NONE',
    CLASS_MANAGE: 'NONE',
    MATERIAL_MANAGE: 'NONE',
    EXAM_MANAGE: 'NONE',
    EXAM_PROCTOR: 'NONE',
    ATTENDANCE_GRADE: 'NONE',
    CERT_COMPLETION: 'NONE',
    PLAN_BUDGET: 'T',
    USER_ORG_MANAGE: 'NONE',
    RBAC_AUDIT_SYSTEM: 'NONE',
    REPORT_VIEW: 'T',
  },
};

export function cloneDefaultRbacMatrix(): RbacRoleMatrixMap {
  const clone = {} as RbacRoleMatrixMap;
  for (const role of ROLES) {
    clone[role] = { ...DEFAULT_RBAC_MATRIX[role] };
  }
  return clone;
}

export function getRolePermissionScope(
  matrix: RbacRoleMatrixMap,
  role: RoleCode,
  permission: PermissionCode
): DataScope {
  return matrix[role]?.[permission] ?? 'NONE';
}

export function hasRolePermission(
  matrix: RbacRoleMatrixMap,
  role: RoleCode,
  permission: PermissionCode
): boolean {
  return DATA_SCOPE_RANK[getRolePermissionScope(matrix, role, permission)] > 0;
}

/**
 * Chuẩn hóa materialized_path luôn có dấu '/' ở đầu và cuối (ví dụ '/TKV/HL/')
 */
export function normalizeMaterializedPath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * Kiểm tra targetOrgPath có nằm trong cây đơn vị actorScopePath (Data Scope 'T') hay không.
 * Đảm bảo '/TKV/HL/' khớp '/TKV/HL/' và '/TKV/HL/KT1/' nhưng KHÔNG khớp nhầm '/TKV/HL2/'.
 */
export function isOrgPathInTree(actorScopePath: string, targetOrgPath: string): boolean {
  const normalizedActor = normalizeMaterializedPath(actorScopePath);
  const normalizedTarget = normalizeMaterializedPath(targetOrgPath);
  return normalizedTarget.startsWith(normalizedActor);
}
