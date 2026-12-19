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
 * Phân loại Nhật ký Hệ thống Bất biến (FR-ADM-06 & infra/postgres/01-extensions-and-schema.sql)
 */
export const AUDIT_CATEGORIES = [
  'AUTH',
  'USER',
  'RBAC',
  'ORG',
  'CATALOG',
  'CLASS',
  'CONTENT',
  'EXAM',
  'GRADING',
  'CERTIFICATE',
  'SYSTEM',
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABELS_VN: Record<AuditCategory, string> = {
  AUTH: 'Xác thực & Phiên',
  USER: 'Người dùng & Tài khoản',
  RBAC: 'Phân quyền RBAC',
  ORG: 'Đơn vị & Tổ chức',
  CATALOG: 'Danh mục dùng chung',
  CLASS: 'Lớp học & Ghi danh',
  CONTENT: 'Học liệu & Khóa học',
  EXAM: 'Ngân hàng đề & Ca thi',
  GRADING: 'Khảo thí & Chấm điểm',
  CERTIFICATE: 'Xét HT & Chứng chỉ',
  SYSTEM: 'Cấu hình & Hệ thống',
};

/**
 * 8 mã hành động cốt lõi trong DATABASE.md §2.6 + đầy đủ CHECK constraint SQL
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
  'IMPORT',
  'SYNC',
  'ACCESS_DENIED',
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
  IMPORT: 'Nhập dữ liệu',
  SYNC: 'Đồng bộ dữ liệu',
  ACCESS_DENIED: 'Từ chối truy cập',
};

export const AUDIT_OUTCOMES = ['SUCCESS', 'FAILURE'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const AUDIT_OUTCOME_LABELS_VN: Record<AuditOutcome, string> = {
  SUCCESS: 'Thành công',
  FAILURE: 'Thất bại',
};

// ============================================================================
// Phase 1 — Sprint 2: Học liệu, Khóa học & Lớp học (FR-PLN-01, FR-CLS)
// ============================================================================

/**
 * Trạng thái Chương trình đào tạo (programs)
 */
export const PROGRAM_STATUSES = ['ACTIVE', 'DRAFT', 'ARCHIVED'] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const PROGRAM_STATUS_LABELS_VN: Record<ProgramStatus, string> = {
  ACTIVE: 'Đang áp dụng',
  DRAFT: 'Bản nháp',
  ARCHIVED: 'Đã lưu trữ',
};

/**
 * Phân loại học liệu số trong Thư viện học liệu (materials — docs/DATABASE.md §2.3)
 */
export const MATERIAL_TYPES = [
  'VIDEO_HLS',
  'SCORM_12',
  'SCORM_2004',
  'PDF',
  'SLIDE',
  'ARCHIVE',
] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const MATERIAL_TYPE_LABELS_VN: Record<MaterialType, string> = {
  VIDEO_HLS: 'Video bài giảng (HLS)',
  SCORM_12: 'Gói SCORM 1.2',
  SCORM_2004: 'Gói SCORM 2004',
  PDF: 'Tài liệu PDF',
  SLIDE: 'Bài trình chiếu (Slide)',
  ARCHIVE: 'Tệp nén tham khảo',
};

/**
 * Trạng thái chuyển mã / giải nén học liệu nền (FFmpeg HLS & SCORM Worker)
 */
export const TRANSCODE_STATUSES = ['PENDING', 'PROCESSING', 'READY', 'FAILED'] as const;
export type TranscodeStatus = (typeof TRANSCODE_STATUSES)[number];

export const TRANSCODE_STATUS_LABELS_VN: Record<TranscodeStatus, string> = {
  PENDING: 'Chờ xử lý',
  PROCESSING: 'Đang chuyển mã',
  READY: 'Sẵn sàng',
  FAILED: 'Xử lý thất bại',
};

/**
 * Hình thức tổ chức đào tạo (courses & classes)
 */
export const DELIVERY_MODES = ['ONLINE', 'OFFLINE', 'BLENDED'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const DELIVERY_MODE_LABELS_VN: Record<DeliveryMode, string> = {
  ONLINE: 'Trực tuyến (Online)',
  OFFLINE: 'Tập trung (Offline)',
  BLENDED: 'Kết hợp (Blended)',
};

/**
 * Trạng thái Khóa học gốc (courses)
 */
export const COURSE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const COURSE_STATUS_LABELS_VN: Record<CourseStatus, string> = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã phát hành',
  ARCHIVED: 'Đã lưu trữ',
};

/**
 * Trạng thái Lớp học mở theo đợt (classes)
 */
export const CLASS_STATUSES = [
  'DRAFT',
  'OPEN_ENROLLMENT',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export type ClassStatus = (typeof CLASS_STATUSES)[number];

export const CLASS_STATUS_LABELS_VN: Record<ClassStatus, string> = {
  DRAFT: 'Bản nháp',
  OPEN_ENROLLMENT: 'Đang mở đăng ký',
  IN_PROGRESS: 'Đang diễn ra',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};

/**
 * Trạng thái Ghi danh học viên trong lớp (class_enrollments)
 */
export const ENROLLMENT_STATUSES = [
  'PENDING_APPROVAL',
  'ACTIVE',
  'WAITLISTED',
  'REJECTED',
  'DROPPED',
  'COMPLETED',
] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const ENROLLMENT_STATUS_LABELS_VN: Record<EnrollmentStatus, string> = {
  PENDING_APPROVAL: 'Chờ phê duyệt',
  ACTIVE: 'Đang học',
  WAITLISTED: 'Danh sách chờ',
  REJECTED: 'Từ chối',
  DROPPED: 'Đã hủy / Rút lớp',
  COMPLETED: 'Đã hoàn thành',
};

/**
 * Nguồn ghi danh học viên vào lớp (class_enrollments)
 */
export const ENROLLMENT_SOURCES = ['SELF_REGISTERED', 'ASSIGNED', 'IMPORTED'] as const;
export type EnrollmentSource = (typeof ENROLLMENT_SOURCES)[number];

export const ENROLLMENT_SOURCE_LABELS_VN: Record<EnrollmentSource, string> = {
  SELF_REGISTERED: 'Học viên tự đăng ký',
  ASSIGNED: 'Phân công bắt buộc',
  IMPORTED: 'Nhập danh sách Excel/CSV',
};

/**
 * Bộ lọc trạng thái khóa học phía Học viên (/learner/courses)
 */
export const LEARNER_COURSE_FILTER_STATUSES = [
  'IN_PROGRESS',
  'COMPLETED',
  'OPEN_ENROLLMENT',
  'NOT_ENROLLED',
  'MANDATORY',
  'OVERDUE',
] as const;
export type LearnerCourseFilterStatus = (typeof LEARNER_COURSE_FILTER_STATUSES)[number];

export const LEARNER_COURSE_FILTER_STATUS_LABELS_VN: Record<LearnerCourseFilterStatus, string> = {
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  OPEN_ENROLLMENT: 'Đang mở đăng ký',
  NOT_ENROLLED: 'Chưa đăng ký',
  MANDATORY: 'Bắt buộc',
  OVERDUE: 'Quá hạn',
};

// ============================================================================
// Phase 1 — Sprint 3: Học tập, Course Player HLS/SCORM, Bài tự luận & Lịch học
// ============================================================================

/**
 * Trạng thái tiến độ từng bài học của học viên (lesson_progress)
 */
export const LESSON_PROGRESS_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type LessonProgressStatus = (typeof LESSON_PROGRESS_STATUSES)[number];

export const LESSON_PROGRESS_STATUS_LABELS_VN: Record<LessonProgressStatus, string> = {
  NOT_STARTED: 'Chưa học',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
};

/**
 * Trạng thái bài nộp tự luận (assignment_submissions)
 */
export const ASSIGNMENT_SUBMISSION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'GRADED',
  'RETURNED',
] as const;
export type AssignmentSubmissionStatus = (typeof ASSIGNMENT_SUBMISSION_STATUSES)[number];

export const ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN: Record<AssignmentSubmissionStatus, string> = {
  DRAFT: 'Đang lưu nháp',
  SUBMITTED: 'Đã nộp bài',
  GRADED: 'Đã chấm điểm',
  RETURNED: 'Trả lại làm lại',
};

/**
 * Phân loại sự kiện trên Lịch học & Thi (/learner/schedule)
 */
export const SCHEDULE_EVENT_TYPES = [
  'ONLINE_LIVE',
  'OFFLINE_CLASS',
  'EXAM_REMINDER',
  'ASSIGNMENT_DEADLINE',
] as const;
export type ScheduleEventType = (typeof SCHEDULE_EVENT_TYPES)[number];

export const SCHEDULE_EVENT_TYPE_LABELS_VN: Record<ScheduleEventType, string> = {
  ONLINE_LIVE: 'Học trực tuyến (Live)',
  OFFLINE_CLASS: 'Học tập trung (Offline)',
  EXAM_REMINDER: 'Lịch ca thi',
  ASSIGNMENT_DEADLINE: 'Hạn nộp bài tự luận',
};

/**
 * Phiên bản chuẩn SCORM hỗ trợ trong Course Player Runtime Engine
 */
export const SCORM_VERSIONS = ['SCORM_12', 'SCORM_2004'] as const;
export type ScormVersion = (typeof SCORM_VERSIONS)[number];

export const SCORM_VERSION_LABELS_VN: Record<ScormVersion, string> = {
  SCORM_12: 'SCORM 1.2',
  SCORM_2004: 'SCORM 2004',
};

// ============================================================================
// Phase 1 — Sprint 4: Ngân hàng đề, Tổ chức Ca thi, Phòng thi & Giám sát (FR-EXM)
// ============================================================================

/**
 * 5 Định dạng câu hỏi trong Ngân hàng câu hỏi (FR-EXM-01)
 */
export const EXAM_QUESTION_TYPES = [
  'SINGLE',
  'MULTIPLE',
  'TRUE_FALSE',
  'MATCHING',
  'ESSAY',
] as const;
export type ExamQuestionType = (typeof EXAM_QUESTION_TYPES)[number];

export const EXAM_QUESTION_TYPE_LABELS_VN: Record<ExamQuestionType, string> = {
  SINGLE: 'Một lựa chọn',
  MULTIPLE: 'Nhiều lựa chọn',
  TRUE_FALSE: 'Đúng / Sai',
  MATCHING: 'Ghép đôi',
  ESSAY: 'Tự luận',
};

/**
 * Mức độ khó câu hỏi khảo thí (FR-EXM-01)
 */
export const EXAM_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type ExamDifficulty = (typeof EXAM_DIFFICULTIES)[number];

export const EXAM_DIFFICULTY_LABELS_VN: Record<ExamDifficulty, string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

/**
 * Trạng thái Ca thi (FR-EXM-02)
 */
export const EXAM_SESSION_STATUSES = ['SCHEDULED', 'OPEN', 'CLOSED'] as const;
export type ExamSessionStatus = (typeof EXAM_SESSION_STATUSES)[number];

export const EXAM_SESSION_STATUS_LABELS_VN: Record<ExamSessionStatus, string> = {
  SCHEDULED: 'Đã lập lịch',
  OPEN: 'Đang mở',
  CLOSED: 'Đã đóng',
};

/**
 * Trạng thái Lượt làm bài thi của thí sinh (FR-EXM-03..05)
 */
export const EXAM_ATTEMPT_STATUSES = [
  'IN_PROGRESS',
  'SUBMITTED',
  'SUSPENDED',
  'AUTO_SUBMITTED',
] as const;
export type ExamAttemptStatus = (typeof EXAM_ATTEMPT_STATUSES)[number];

export const EXAM_ATTEMPT_STATUS_LABELS_VN: Record<ExamAttemptStatus, string> = {
  IN_PROGRESS: 'Đang làm bài',
  SUBMITTED: 'Đã nộp bài',
  SUSPENDED: 'Bị đình chỉ',
  AUTO_SUBMITTED: 'Thu bài tự động',
};

/**
 * Phân loại hành vi vi phạm quy chế phòng thi trên trình duyệt (FR-EXM-04 & P0.4 §2.5)
 */
export const EXAM_VIOLATION_TYPES = [
  'TAB_SWITCH',
  'WINDOW_BLUR',
  'FULLSCREEN_EXIT',
  'COPY_PASTE',
] as const;
export type ExamViolationType = (typeof EXAM_VIOLATION_TYPES)[number];

export const EXAM_VIOLATION_TYPE_LABELS_VN: Record<ExamViolationType, string> = {
  TAB_SWITCH: 'Chuyển tab trình duyệt',
  WINDOW_BLUR: 'Rời cửa sổ phòng thi',
  FULLSCREEN_EXIT: 'Thoát chế độ toàn màn hình',
  COPY_PASTE: 'Sao chép / Dán nội dung',
};

/**
 * Chế độ giám sát thi trực tuyến trên từng Ca thi (P0.4 §2.5)
 */
export const EXAM_PROCTORING_MODES = ['NONE', 'BROWSER_GUARD'] as const;
export type ExamProctoringMode = (typeof EXAM_PROCTORING_MODES)[number];

export const EXAM_PROCTORING_MODE_LABELS_VN: Record<ExamProctoringMode, string> = {
  NONE: 'Không giám sát',
  BROWSER_GUARD: 'Giám sát trình duyệt (Browser Guard)',
};

/**
 * Trạng thái báo lỗi nội dung câu hỏi từ phòng thi (FR-EXM-03)
 */
export const QUESTION_REPORT_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type QuestionReportStatus = (typeof QUESTION_REPORT_STATUSES)[number];

export const QUESTION_REPORT_STATUS_LABELS_VN: Record<QuestionReportStatus, string> = {
  OPEN: 'Chờ xử lý',
  RESOLVED: 'Đã xử lý',
};

/**
 * Nguồn đồng bộ đáp án phòng thi (lưu tức thời vs đồng bộ bù IndexedDB khi có mạng lại)
 */
export const EXAM_ANSWER_SYNC_SOURCES = ['REALTIME', 'INDEXEDDB_RESYNC'] as const;
export type ExamAnswerSyncSource = (typeof EXAM_ANSWER_SYNC_SOURCES)[number];

export const EXAM_ANSWER_SYNC_SOURCE_LABELS_VN: Record<ExamAnswerSyncSource, string> = {
  REALTIME: 'Lưu trực tiếp thời gian thực',
  INDEXEDDB_RESYNC: 'Đồng bộ bù từ bộ đệm ngoại tuyến',
};

/**
 * Xếp loại kết quả bài thi (FR-EXM-05)
 */
export const EXAM_GRADE_RANKS = [
  'XUAT_SAC',
  'GIOI',
  'KHA',
  'DAT',
  'CHUA_DAT',
  'CHO_CHAM',
] as const;
export type ExamGradeRank = (typeof EXAM_GRADE_RANKS)[number];

export const EXAM_GRADE_RANK_LABELS_VN: Record<ExamGradeRank, string> = {
  XUAT_SAC: 'Xuất sắc',
  GIOI: 'Giỏi',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
  CHO_CHAM: 'Chờ chấm tự luận',
};

// ============================================================================
// Phase 1 — Sprint 5: Xét hoàn thành, Chứng chỉ VBS-YYYY-XXXX, Báo cáo & Thông báo
// ============================================================================

/**
 * Đề xuất xét hoàn thành tự động của hệ thống (FR-EXM-06)
 */
export const COMPLETION_PROPOSALS = ['PASS', 'FAIL', 'REVIEW'] as const;
export type CompletionProposal = (typeof COMPLETION_PROPOSALS)[number];

export const COMPLETION_PROPOSAL_LABELS_VN: Record<CompletionProposal, string> = {
  PASS: 'Đề xuất Đạt',
  FAIL: 'Chưa đạt',
  REVIEW: 'Cần xem xét',
};

/**
 * Quyết định phê duyệt xét hoàn thành khóa học của CBQL / AD (FR-EXM-06)
 */
export const COMPLETION_DECISIONS = ['PENDING', 'APPROVED_PASS', 'APPROVED_FAIL'] as const;
export type CompletionDecision = (typeof COMPLETION_DECISIONS)[number];

export const COMPLETION_DECISION_LABELS_VN: Record<CompletionDecision, string> = {
  PENDING: 'Chờ phê duyệt',
  APPROVED_PASS: 'Đã duyệt Đạt',
  APPROVED_FAIL: 'Không đạt',
};

/**
 * Trạng thái hiệu lực chứng chỉ đào tạo điện tử VBS-YYYY-XXXX (P0.4 §2.3)
 */
export const CERTIFICATE_STATUSES = ['VALID', 'EXPIRED', 'REVOKED'] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

export const CERTIFICATE_STATUS_LABELS_VN: Record<CertificateStatus, string> = {
  VALID: 'Còn hiệu lực',
  EXPIRED: 'Hết hiệu lực',
  REVOKED: 'Đã thu hồi',
};

/**
 * Chế độ xác thực & ký số chứng chỉ điện tử (CertificateSignatureAdapter — P0.4 §2.3)
 */
export const CERTIFICATE_SIGNATURE_MODES = ['QR_SEAL', 'PKCS11_HSM'] as const;
export type CertificateSignatureMode = (typeof CERTIFICATE_SIGNATURE_MODES)[number];

export const CERTIFICATE_SIGNATURE_MODE_LABELS_VN: Record<CertificateSignatureMode, string> = {
  QR_SEAL: 'Con dấu điện tử VBS + Mã QR & SHA-256',
  PKCS11_HSM: 'Chữ ký số tổ chức PAdES (PKCS#11 HSM)',
};

/**
 * Nhóm danh mục thông báo tại Trung tâm Thông báo (/notifications)
 */
export const NOTIFICATION_CATEGORIES = [
  'TRAINING',
  'EXAM',
  'CERTIFICATE',
  'SECURITY',
  'SYSTEM',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_CATEGORY_LABELS_VN: Record<NotificationCategory, string> = {
  TRAINING: 'Đào tạo & Lớp học',
  EXAM: 'Khảo thí & Bài tập',
  CERTIFICATE: 'Xét HT & Chứng chỉ',
  SECURITY: 'Bảo mật & Tài khoản',
  SYSTEM: 'Hệ thống',
};

/**
 * Phân loại sự kiện thông báo chi tiết (/notifications)
 */
export const NOTIFICATION_TYPES = [
  'EXAM_REMINDER',
  'ENROLLMENT_APPROVED',
  'CERT_ISSUED',
  'CERT_REVOKED',
  'COMPLETION_APPROVED',
  'ASSIGNMENT_GRADED',
  'SECURITY_ALERT',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TYPE_LABELS_VN: Record<NotificationType, string> = {
  EXAM_REMINDER: 'Nhắc lịch ca thi',
  ENROLLMENT_APPROVED: 'Phê duyệt ghi danh lớp học',
  CERT_ISSUED: 'Cấp chứng chỉ điện tử',
  CERT_REVOKED: 'Thu hồi chứng chỉ',
  COMPLETION_APPROVED: 'Kết quả xét hoàn thành khóa học',
  ASSIGNMENT_GRADED: 'Kết quả chấm bài tự luận',
  SECURITY_ALERT: 'Cảnh báo bảo mật tài khoản',
};

export const NOTIFICATION_TYPE_CATEGORY_MAP: Record<NotificationType, NotificationCategory> = {
  EXAM_REMINDER: 'EXAM',
  ENROLLMENT_APPROVED: 'TRAINING',
  CERT_ISSUED: 'CERTIFICATE',
  CERT_REVOKED: 'CERTIFICATE',
  COMPLETION_APPROVED: 'CERTIFICATE',
  ASSIGNMENT_GRADED: 'EXAM',
  SECURITY_ALERT: 'SECURITY',
};

/**
 * 3 Góc nhìn phân tích tại Báo cáo Quản trị (FR-RPT-03 — /admin/reports & /reports/analytics)
 */
export const REPORT_ANALYTICS_VIEWS = ['OVERVIEW', 'UNIT', 'LEARNER'] as const;
export type ReportAnalyticsView = (typeof REPORT_ANALYTICS_VIEWS)[number];

export const REPORT_ANALYTICS_VIEW_LABELS_VN: Record<ReportAnalyticsView, string> = {
  OVERVIEW: 'Báo cáo tổng quan',
  UNIT: 'Báo cáo của đơn vị',
  LEARNER: 'Báo cáo của học viên',
};

/**
 * Định dạng xuất tệp báo cáo quản trị (/reports/export)
 */
export const REPORT_EXPORT_FORMATS = ['CSV', 'XLSX', 'PDF'] as const;
export type ReportExportFormat = (typeof REPORT_EXPORT_FORMATS)[number];

export const REPORT_EXPORT_FORMAT_LABELS_VN: Record<ReportExportFormat, string> = {
  CSV: 'Tệp CSV (.csv)',
  XLSX: 'Bảng tính Excel (.xlsx)',
  PDF: 'Tài liệu PDF (.pdf)',
};

/**
 * Loại báo cáo hỗ trợ xuất tệp (/reports/export)
 */
export const REPORT_EXPORT_TYPES = ['OVERVIEW', 'UNITS', 'LEARNERS', 'CERTIFICATES'] as const;
export type ReportExportType = (typeof REPORT_EXPORT_TYPES)[number];

export const REPORT_EXPORT_TYPE_LABELS_VN: Record<ReportExportType, string> = {
  OVERVIEW: 'Tổng quan đào tạo',
  UNITS: 'So sánh kết quả theo đơn vị',
  LEARNERS: 'Tiến độ & kết quả học viên',
  CERTIFICATES: 'Danh sách chứng chỉ đã cấp',
};

// ============================================================================
// Phase 2: Khung năng lực, Kế hoạch & Chi phí năm, Điểm danh QR, Thảo luận & Khảo sát
// ============================================================================

/**
 * Nhóm năng lực cốt lõi trong Từ điển năng lực VBS–TKV (FR-PLN-02)
 */
export const COMPETENCY_GROUPS = ['CHUYEN_MON', 'KY_NANG_MEM', 'BAT_BUOC'] as const;
export type CompetencyGroup = (typeof COMPETENCY_GROUPS)[number];

export const COMPETENCY_GROUP_LABELS_VN: Record<CompetencyGroup, string> = {
  CHUYEN_MON: 'Chuyên môn nghiệp vụ',
  KY_NANG_MEM: 'Kỹ năng mềm & Quản trị',
  BAT_BUOC: 'Bắt buộc (ATLĐ / Quy chuẩn)',
};

/**
 * Trạng thái Kế hoạch đào tạo năm (FR-PLN-04)
 */
export const ANNUAL_PLAN_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
] as const;
export type AnnualPlanStatus = (typeof ANNUAL_PLAN_STATUSES)[number];

export const ANNUAL_PLAN_STATUS_LABELS_VN: Record<AnnualPlanStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ phê duyệt',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Từ chối / Yêu cầu chỉnh sửa',
};

/**
 * Quý triển khai trong Kế hoạch đào tạo năm (FR-PLN-04)
 */
export const PLAN_QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
export type PlanQuarter = (typeof PLAN_QUARTERS)[number];

export const PLAN_QUARTER_LABELS_VN: Record<PlanQuarter, string> = {
  Q1: 'Quý I',
  Q2: 'Quý II',
  Q3: 'Quý III',
  Q4: 'Quý IV',
};

/**
 * Trạng thái tiến độ dòng kế hoạch năm (FR-PLN-04)
 */
export const ANNUAL_PLAN_ITEM_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'ON_TRACK',
  'DELAYED',
  'COMPLETED',
] as const;
export type AnnualPlanItemStatus = (typeof ANNUAL_PLAN_ITEM_STATUSES)[number];

export const ANNUAL_PLAN_ITEM_STATUS_LABELS_VN: Record<AnnualPlanItemStatus, string> = {
  NOT_STARTED: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang triển khai',
  ON_TRACK: 'Đúng tiến độ',
  DELAYED: 'Chậm tiến độ',
  COMPLETED: 'Đã hoàn thành',
};

/**
 * Trạng thái đợt khảo sát nhu cầu đào tạo 42+ đơn vị (FR-PLN-03)
 */
export const NEED_SURVEY_STATUSES = ['DRAFT', 'OPEN', 'CLOSED'] as const;
export type NeedSurveyStatus = (typeof NEED_SURVEY_STATUSES)[number];

export const NEED_SURVEY_STATUS_LABELS_VN: Record<NeedSurveyStatus, string> = {
  DRAFT: 'Bản nháp',
  OPEN: 'Đang mở khảo sát',
  CLOSED: 'Đã đóng khảo sát',
};

/**
 * Định dạng câu hỏi khảo sát nhu cầu đào tạo (FR-PLN-03)
 */
export const NEED_SURVEY_QUESTION_TYPES = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'NUMBER',
  'TEXT',
] as const;
export type NeedSurveyQuestionType = (typeof NEED_SURVEY_QUESTION_TYPES)[number];

export const NEED_SURVEY_QUESTION_TYPE_LABELS_VN: Record<NeedSurveyQuestionType, string> = {
  SINGLE_CHOICE: 'Một lựa chọn',
  MULTIPLE_CHOICE: 'Nhiều lựa chọn',
  NUMBER: 'Nhập số liệu',
  TEXT: 'Tự luận / Đề xuất',
};

/**
 * Trạng thái đề xuất mở lớp phát sinh từ đơn vị thành viên (FR-PLN-04)
 */
export const NEED_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type NeedRequestStatus = (typeof NEED_REQUEST_STATUSES)[number];

export const NEED_REQUEST_STATUS_LABELS_VN: Record<NeedRequestStatus, string> = {
  PENDING: 'Chờ xét duyệt',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Từ chối',
};

/**
 * Phân loại đội ngũ giảng viên (FR-PLN-06)
 */
export const INSTRUCTOR_TYPES = ['INTERNAL', 'VISITING'] as const;
export type InstructorType = (typeof INSTRUCTOR_TYPES)[number];

export const INSTRUCTOR_TYPE_LABELS_VN: Record<InstructorType, string> = {
  INTERNAL: 'Giảng viên nội bộ (VBS/TKV)',
  VISITING: 'Giảng viên thỉnh giảng',
};

/**
 * Khoản mục chi phí đào tạo theo lớp (FR-PLN-05)
 */
export const COST_CATEGORIES = ['INSTRUCTOR', 'MATERIAL_EQUIP', 'VENUE_OTHER'] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

export const COST_CATEGORY_LABELS_VN: Record<CostCategory, string> = {
  INSTRUCTOR: 'Chi phí giảng viên',
  MATERIAL_EQUIP: 'Học liệu & thiết bị',
  VENUE_OTHER: 'Địa điểm & chi phí khác',
};

/**
 * Trạng thái điểm danh buổi học Offline / Blended (FR-CLS-04)
 */
export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_LABELS_VN: Record<AttendanceStatus, string> = {
  PRESENT: 'Có mặt',
  LATE: 'Đi muộn',
  ABSENT: 'Vắng không phép',
  EXCUSED: 'Vắng có phép',
};

/**
 * Phương thức ghi nhận điểm danh (FR-CLS-04)
 */
export const ATTENDANCE_METHODS = ['QR', 'MANUAL'] as const;
export type AttendanceMethod = (typeof ATTENDANCE_METHODS)[number];

export const ATTENDANCE_METHOD_LABELS_VN: Record<AttendanceMethod, string> = {
  QR: 'Quét mã QR',
  MANUAL: 'Điểm danh thủ công',
};

/**
 * Mức độ phù hợp thực tế công việc trong khảo sát ẩn danh sau đào tạo (FR-LRN-06)
 */
export const FEEDBACK_RELEVANCE_LEVELS = ['HIGH', 'MEDIUM', 'LOW'] as const;
export type FeedbackRelevanceLevel = (typeof FEEDBACK_RELEVANCE_LEVELS)[number];

export const FEEDBACK_RELEVANCE_LEVEL_LABELS_VN: Record<FeedbackRelevanceLevel, string> = {
  HIGH: 'Rất sát thực tế công việc',
  MEDIUM: 'Phù hợp mức trung bình',
  LOW: 'Ít liên quan công việc',
};

// ============================================================================
// Phase 3: Gamification (FR-LRN-07), Học Ngoại tuyến Vùng Mỏ (FR-MOB),
//          Nhắc hạn Tái sát hạch ATLĐ (30/60 ngày) & AI Trợ giảng Nội bộ
// ============================================================================

/**
 * Chu kỳ bảng xếp hạng thi đua học tập (FR-LRN-07)
 */
export const LEADERBOARD_PERIODS = ['MONTH', 'QUARTER', 'YEAR', 'ALL_TIME'] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export const LEADERBOARD_PERIOD_LABELS_VN: Record<LeaderboardPeriod, string> = {
  MONTH: 'Tháng này',
  QUARTER: 'Quý này',
  YEAR: 'Năm nay',
  ALL_TIME: 'Toàn thời gian',
};

/**
 * Phạm vi bảng xếp hạng học tập (Đơn vị mình vs Toàn Tập đoàn TKV)
 */
export const LEADERBOARD_SCOPES = ['UNIT', 'TKV'] as const;
export type LeaderboardScope = (typeof LEADERBOARD_SCOPES)[number];

export const LEADERBOARD_SCOPE_LABELS_VN: Record<LeaderboardScope, string> = {
  UNIT: 'Trong đơn vị',
  TKV: 'Toàn Tập đoàn TKV',
};

/**
 * Mã nghiệp vụ phát sinh / khấu trừ điểm kinh nghiệm XP trong sổ cái (FR-LRN-07)
 */
export const XP_REASON_CODES = [
  'LESSON_COMPLETED',
  'EXAM_PASSED',
  'ATTENDANCE_PRESENT',
  'CERT_ISSUED',
  'DISCUSSION_HELPFUL',
  'BADGE_BONUS',
  'REWARD_REDEEM',
] as const;
export type XpReasonCode = (typeof XP_REASON_CODES)[number];

export const XP_REASON_CODE_LABELS_VN: Record<XpReasonCode, string> = {
  LESSON_COMPLETED: 'Hoàn thành bài giảng',
  EXAM_PASSED: 'Đạt bài thi sát hạch',
  ATTENDANCE_PRESENT: 'Điểm danh đúng giờ',
  CERT_ISSUED: 'Được cấp chứng chỉ đào tạo',
  DISCUSSION_HELPFUL: 'Đóng góp thảo luận hữu ích',
  BADGE_BONUS: 'Thưởng đạt huy hiệu thành tích',
  REWARD_REDEEM: 'Đổi điểm nhận phần thưởng',
};

/**
 * Nhóm tiêu chí xét cấp Huy hiệu thành tích tự động (FR-LRN-07)
 */
export const BADGE_CRITERIA_TYPES = [
  'XP_MILESTONE',
  'COURSES_COMPLETED',
  'EXAM_EXCELLENCE',
  'ATTENDANCE_COUNT',
  'UNIT_TOP_FIVE',
  'SAFETY_CHAMPION',
  'FORUM_CONTRIBUTOR',
] as const;
export type BadgeCriteriaType = (typeof BADGE_CRITERIA_TYPES)[number];

export const BADGE_CRITERIA_TYPE_LABELS_VN: Record<BadgeCriteriaType, string> = {
  XP_MILESTONE: 'Cột mốc điểm kinh nghiệm (XP)',
  COURSES_COMPLETED: 'Hoàn thành khóa học',
  EXAM_EXCELLENCE: 'Thành tích thi xuất sắc',
  ATTENDANCE_COUNT: 'Chuyên cần',
  UNIT_TOP_FIVE: 'Top 5 đơn vị',
  SAFETY_CHAMPION: 'Chiến sĩ An toàn lao động',
  FORUM_CONTRIBUTOR: 'Đóng góp diễn đàn sôi nổi',
};

/**
 * Danh mục quà đổi thưởng bằng điểm XP (FR-LRN-07)
 */
export const REWARD_CATEGORIES = [
  'LEARNING_MATERIAL',
  'CANTEEN_VOUCHER',
  'SAFETY_GEAR_GIFT',
  'HONOR_TITLE',
] as const;
export type RewardCategory = (typeof REWARD_CATEGORIES)[number];

export const REWARD_CATEGORY_LABELS_VN: Record<RewardCategory, string> = {
  LEARNING_MATERIAL: 'Học liệu & Sổ tay chuyên môn',
  CANTEEN_VOUCHER: 'Phiếu ăn ca / Căng-tin mỏ',
  SAFETY_GEAR_GIFT: 'Quà tặng trang bị ATLĐ',
  HONOR_TITLE: 'Danh hiệu tuyên dương thi đua',
};

/**
 * Trạng thái giấy phép tải học liệu mã hóa học ngoại tuyến vùng mỏ (FR-MOB)
 */
export const OFFLINE_LEASE_STATUSES = ['ACTIVE', 'EXPIRED', 'REVOKED'] as const;
export type OfflineLeaseStatus = (typeof OFFLINE_LEASE_STATUSES)[number];

export const OFFLINE_LEASE_STATUS_LABELS_VN: Record<OfflineLeaseStatus, string> = {
  ACTIVE: 'Đang hiệu lực',
  EXPIRED: 'Đã hết hạn',
  REVOKED: 'Đã thu hồi từ xa',
};

/**
 * Ngưỡng ngày cảnh báo sớm chứng chỉ ATLĐ sắp hết hiệu lực (30 / 60 ngày)
 */
export const RECERT_ALERT_WINDOWS = [30, 60] as const;
export type RecertAlertWindow = (typeof RECERT_ALERT_WINDOWS)[number];

export const RECERT_ALERT_WINDOW_LABELS_VN: Record<RecertAlertWindow, string> = {
  30: 'Khẩn cấp — Còn dưới 30 ngày',
  60: 'Cảnh báo sớm — Còn dưới 60 ngày',
};

/**
 * Trạng thái xử lý cảnh báo tái sát hạch chứng chỉ ATLĐ
 */
export const RECERT_ALERT_STATUSES = ['PENDING', 'NOTIFIED', 'ENROLLED_RENEWAL'] as const;
export type RecertAlertStatus = (typeof RECERT_ALERT_STATUSES)[number];

export const RECERT_ALERT_STATUS_LABELS_VN: Record<RecertAlertStatus, string> = {
  PENDING: 'Chờ gửi nhắc hạn',
  NOTIFIED: 'Đã gửi thông báo nhắc hạn',
  ENROLLED_RENEWAL: 'Đã ghi danh lớp tái sát hạch',
};

/**
 * Chế độ tương tác AI nội bộ (Trợ giảng hỏi đáp RAG vs Sinh câu hỏi trắc nghiệm)
 */
export const AI_INTERACTION_MODES = ['TUTOR_QA', 'QUIZ_GEN'] as const;
export type AiInteractionMode = (typeof AI_INTERACTION_MODES)[number];

export const AI_INTERACTION_MODE_LABELS_VN: Record<AiInteractionMode, string> = {
  TUTOR_QA: 'Hỏi đáp Trợ giảng AI (RAG quy chuẩn ATLĐ)',
  QUIZ_GEN: 'Sinh câu hỏi trắc nghiệm từ giáo trình',
};

/**
 * Nguồn động cơ xử lý AI trong mạng nội bộ TKV (100% Intranet Offline Ready)
 */
export const AI_PROVIDER_MODES = ['LOCAL_RAG', 'INTRANET_LLM'] as const;
export type AiProviderMode = (typeof AI_PROVIDER_MODES)[number];

export const AI_PROVIDER_MODE_LABELS_VN: Record<AiProviderMode, string> = {
  LOCAL_RAG: 'Kho tri thức RAG cục bộ (Intranet Offline)',
  INTRANET_LLM: 'Mô hình ngôn ngữ máy chủ nội bộ VBS/TKV',
};
