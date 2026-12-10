/**
 * Bảng Mã Lỗi Nghiệp vụ & Bảo mật Tiêu chuẩn khớp Mục 1.3 docs/API.md
 */
export const API_ERROR_CODES = [
  'AUTH_TOKEN_EXPIRED',
  'AUTH_MFA_REQUIRED',
  'AUTH_MFA_INVALID',
  'AUTH_INVALID_CREDENTIALS',
  'AUTH_UNAUTHORIZED',
  'AUTH_ACCOUNT_LOCKED',
  'AUTH_ACCOUNT_INACTIVE',
  'AUTH_LOCAL_ONLY',
  'RBAC_PERMISSION_DENIED',
  'DATA_SCOPE_FORBIDDEN',
  'HR_SYNCED_FIELD_READONLY',
  'AUDIT_LOG_IMMUTABLE',
  'CLASS_CAPACITY_WAITLIST',
  'CLASS_PREREQ_NOT_MET',
  'EXAM_TIME_EXPIRED',
  'EXAM_ATTEMPT_SUSPENDED',
  'VALIDATION_ERROR',
  'RESOURCE_NOT_FOUND',
  'RESOURCE_CONFLICT',
  'INTERNAL_SERVER_ERROR',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const API_ERROR_HTTP_STATUS: Record<ApiErrorCode, number> = {
  AUTH_TOKEN_EXPIRED: 401,
  AUTH_MFA_REQUIRED: 401,
  AUTH_MFA_INVALID: 401,
  AUTH_INVALID_CREDENTIALS: 401,
  AUTH_UNAUTHORIZED: 401,
  AUTH_ACCOUNT_LOCKED: 423,
  AUTH_ACCOUNT_INACTIVE: 403,
  AUTH_LOCAL_ONLY: 400,
  RBAC_PERMISSION_DENIED: 403,
  DATA_SCOPE_FORBIDDEN: 403,
  HR_SYNCED_FIELD_READONLY: 403,
  AUDIT_LOG_IMMUTABLE: 403,
  CLASS_CAPACITY_WAITLIST: 409,
  CLASS_PREREQ_NOT_MET: 409,
  EXAM_TIME_EXPIRED: 410,
  EXAM_ATTEMPT_SUSPENDED: 423,
  VALIDATION_ERROR: 400,
  RESOURCE_NOT_FOUND: 404,
  RESOURCE_CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
};

export const API_ERROR_DEFAULT_MESSAGES_VN: Record<ApiErrorCode, string> = {
  AUTH_TOKEN_EXPIRED: 'Phiên đăng nhập đã hết hạn. Đang làm mới phiên làm việc.',
  AUTH_MFA_REQUIRED: 'Tài khoản yêu cầu xác thực bảo mật 2 lớp (MFA/OTP 6 chữ số).',
  AUTH_MFA_INVALID: 'Mã xác thực OTP không chính xác hoặc đã hết hạn.',
  AUTH_INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
  AUTH_UNAUTHORIZED: 'Bạn cần đăng nhập để truy cập chức năng này.',
  AUTH_ACCOUNT_LOCKED:
    'Tài khoản đã bị tạm khóa 15 phút do đăng nhập sai liên tiếp 5 lần theo quy định ATTT Cấp độ 2.',
  AUTH_ACCOUNT_INACTIVE: 'Tài khoản hiện đang ngừng kích hoạt. Vui lòng liên hệ Quản trị hệ thống.',
  AUTH_LOCAL_ONLY: 'Thao tác đổi mật khẩu chỉ áp dụng cho tài khoản cục bộ (ngoài miền AD-Domain).',
  RBAC_PERMISSION_DENIED: 'Vai trò hiện tại không được cấp quyền thực hiện thao tác này.',
  DATA_SCOPE_FORBIDDEN: 'Đối tượng truy cập nằm ngoài phạm vi đơn vị được phân quyền.',
  HR_SYNCED_FIELD_READONLY:
    'Không được phép chỉnh sửa thông tin gốc đồng bộ từ hệ thống nhân sự HR-TKV.',
  AUDIT_LOG_IMMUTABLE:
    'Nhật ký kiểm toán hệ thống là bất biến theo chuẩn ATTT Cấp độ 2, cấm chỉnh sửa hoặc xóa.',
  CLASS_CAPACITY_WAITLIST:
    'Lớp học đã đạt sĩ số tối đa. Bạn có thể đăng ký vào Danh sách chờ (Waitlist).',
  CLASS_PREREQ_NOT_MET: 'Bạn chưa hoàn thành khóa học hoặc cấp độ năng lực tiên quyết của lớp này.',
  EXAM_TIME_EXPIRED: 'Đã hết thời gian làm bài. Hệ thống đã tự động thu bài thi.',
  EXAM_ATTEMPT_SUSPENDED: 'Bài thi đã bị đình chỉ do vượt quá ngưỡng vi phạm quy chế phòng thi.',
  VALIDATION_ERROR: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.',
  RESOURCE_NOT_FOUND: 'Không tìm thấy dữ liệu hoặc tài nguyên yêu cầu.',
  RESOURCE_CONFLICT: 'Dữ liệu bị trùng lặp hoặc xung đột trạng thái.',
  INTERNAL_SERVER_ERROR: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau hoặc liên hệ bộ phận CNTT VBS.',
};
