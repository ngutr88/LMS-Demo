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
  'CLASS_ENROLLMENT_ALREADY_EXISTS',
  'CLASS_ENROLLMENT_CLOSED',
  'MATERIAL_INVALID_MAGIC_BYTES',
  'MATERIAL_FILE_TOO_LARGE',
  'MATERIAL_UNSAFE_EXTENSION',
  'SCORM_ZIP_SLIP_DETECTED',
  'SCORM_INVALID_MANIFEST',
  'COMPLETION_WEIGHTS_INVALID',
  'LESSON_LOCKED_SEQUENTIAL',
  'VIDEO_FAST_FORWARD_BLOCKED',
  'VIDEO_PLAYBACK_RATE_EXCEEDED',
  'ASSIGNMENT_FILE_TOO_LARGE',
  'ASSIGNMENT_ALREADY_GRADED',
  'ASSIGNMENT_DEADLINE_PASSED',
  'ENROLLMENT_NOT_ACTIVE',
  'EXAM_TIME_EXPIRED',
  'EXAM_ATTEMPT_SUSPENDED',
  'EXAM_MAX_ATTEMPTS_REACHED',
  'EXAM_SESSION_NOT_OPEN',
  'EXAM_REVIEW_NOT_ALLOWED',
  'EXAM_INSUFFICIENT_QUESTIONS',
  'EXAM_ATTEMPT_ALREADY_SUBMITTED',
  'COMPLETION_REVIEW_NOT_FOUND',
  'CERTIFICATE_NOT_FOUND',
  'CERTIFICATE_ALREADY_REVOKED',
  'CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED',
  'CERTIFICATE_TEMPLATE_NOT_FOUND',
  'CERTIFICATE_TEMPLATE_IN_USE',
  'NOTIFICATION_NOT_FOUND',
  'ATTENDANCE_QR_EXPIRED',
  'ATTENDANCE_QR_INVALID',
  'SURVEY_ALREADY_SUBMITTED',
  'ANNUAL_PLAN_ALREADY_APPROVED',
  'NEED_SURVEY_CLOSED',
  'REWARD_INSUFFICIENT_XP',
  'REWARD_OUT_OF_STOCK',
  'OFFLINE_LEASE_EXPIRED',
  'OFFLINE_LEASE_REVOKED',
  'OFFLINE_PACKAGE_NOT_FOUND',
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
  CLASS_ENROLLMENT_ALREADY_EXISTS: 409,
  CLASS_ENROLLMENT_CLOSED: 409,
  MATERIAL_INVALID_MAGIC_BYTES: 400,
  MATERIAL_FILE_TOO_LARGE: 413,
  MATERIAL_UNSAFE_EXTENSION: 400,
  SCORM_ZIP_SLIP_DETECTED: 400,
  SCORM_INVALID_MANIFEST: 400,
  COMPLETION_WEIGHTS_INVALID: 400,
  LESSON_LOCKED_SEQUENTIAL: 403,
  VIDEO_FAST_FORWARD_BLOCKED: 400,
  VIDEO_PLAYBACK_RATE_EXCEEDED: 400,
  ASSIGNMENT_FILE_TOO_LARGE: 413,
  ASSIGNMENT_ALREADY_GRADED: 409,
  ASSIGNMENT_DEADLINE_PASSED: 409,
  ENROLLMENT_NOT_ACTIVE: 403,
  EXAM_TIME_EXPIRED: 410,
  EXAM_ATTEMPT_SUSPENDED: 423,
  EXAM_MAX_ATTEMPTS_REACHED: 409,
  EXAM_SESSION_NOT_OPEN: 409,
  EXAM_REVIEW_NOT_ALLOWED: 403,
  EXAM_INSUFFICIENT_QUESTIONS: 400,
  EXAM_ATTEMPT_ALREADY_SUBMITTED: 409,
  COMPLETION_REVIEW_NOT_FOUND: 404,
  CERTIFICATE_NOT_FOUND: 404,
  CERTIFICATE_ALREADY_REVOKED: 409,
  CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED: 403,
  CERTIFICATE_TEMPLATE_NOT_FOUND: 404,
  CERTIFICATE_TEMPLATE_IN_USE: 409,
  NOTIFICATION_NOT_FOUND: 404,
  ATTENDANCE_QR_EXPIRED: 410,
  ATTENDANCE_QR_INVALID: 400,
  SURVEY_ALREADY_SUBMITTED: 409,
  ANNUAL_PLAN_ALREADY_APPROVED: 409,
  NEED_SURVEY_CLOSED: 409,
  REWARD_INSUFFICIENT_XP: 409,
  REWARD_OUT_OF_STOCK: 409,
  OFFLINE_LEASE_EXPIRED: 410,
  OFFLINE_LEASE_REVOKED: 403,
  OFFLINE_PACKAGE_NOT_FOUND: 404,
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
  CLASS_ENROLLMENT_ALREADY_EXISTS:
    'Học viên đã đăng ký hoặc đã có tên trong danh sách của lớp học này.',
  CLASS_ENROLLMENT_CLOSED:
    'Lớp học đã đóng cổng đăng ký hoặc đã quá thời hạn đăng ký quy định.',
  MATERIAL_INVALID_MAGIC_BYTES:
    'Nội dung thực tế của tệp tải lên (magic bytes) không khớp với định dạng học liệu khai báo.',
  MATERIAL_FILE_TOO_LARGE:
    'Dung lượng tệp học liệu vượt quá giới hạn cho phép của hệ thống.',
  MATERIAL_UNSAFE_EXTENSION:
    'Định dạng hoặc phần mở rộng tệp không được phép tải lên theo quy chuẩn ATTT Cấp độ 2.',
  SCORM_ZIP_SLIP_DETECTED:
    'Phát hiện đường dẫn tệp không hợp lệ (Zip Slip / Path Traversal) trong gói nén SCORM.',
  SCORM_INVALID_MANIFEST:
    'Gói SCORM không hợp lệ: thiếu tệp imsmanifest.xml hoặc cấu trúc manifest sai chuẩn.',
  COMPLETION_WEIGHTS_INVALID:
    'Tổng trọng số tiêu chí hoàn thành (Nội dung + Chuyên cần + Kiểm tra + Thi cuối khóa) phải bằng đúng 100%.',
  LESSON_LOCKED_SEQUENTIAL:
    'Bài học này đang bị khóa. Vui lòng hoàn thành bài học trước đó theo đúng lộ trình tuần tự.',
  VIDEO_FAST_FORWARD_BLOCKED:
    'Khóa học bật chế độ chống tua nhanh. Bạn chỉ có thể xem tiếp từ mốc đã học hoặc tua lùi để ôn lại.',
  VIDEO_PLAYBACK_RATE_EXCEEDED:
    'Khóa học bắt buộc giới hạn tốc độ phát tối đa 1.0x. Không được phép tăng tốc độ phát video.',
  ASSIGNMENT_FILE_TOO_LARGE:
    'Dung lượng tệp đính kèm bài tự luận vượt quá giới hạn cho phép (tối đa 20MB).',
  ASSIGNMENT_ALREADY_GRADED:
    'Bài tự luận này đã được giảng viên chấm điểm và khóa chỉnh sửa.',
  ASSIGNMENT_DEADLINE_PASSED: 'Đã quá thời hạn nộp bài tự luận quy định.',
  ENROLLMENT_NOT_ACTIVE:
    'Trạng thái ghi danh của bạn chưa được kích hoạt (ACTIVE) nên chưa thể truy cập bài học này.',
  EXAM_TIME_EXPIRED: 'Đã hết thời gian làm bài. Hệ thống đã tự động thu bài thi.',
  EXAM_ATTEMPT_SUSPENDED: 'Bài thi đã bị đình chỉ do vượt quá ngưỡng vi phạm quy chế phòng thi.',
  EXAM_MAX_ATTEMPTS_REACHED: 'Bạn đã sử dụng hết số lượt dự thi tối đa cho phép của ca thi này.',
  EXAM_SESSION_NOT_OPEN: 'Ca thi hiện chưa mở hoặc đã kết thúc thời gian dự thi.',
  EXAM_REVIEW_NOT_ALLOWED: 'Ca thi này không cho phép xem lại chi tiết đáp án và lời giải thích.',
  EXAM_INSUFFICIENT_QUESTIONS:
    'Ngân hàng câu hỏi không đủ số lượng câu phù hợp với điều kiện hoặc ma trận đề thi.',
  EXAM_ATTEMPT_ALREADY_SUBMITTED: 'Bài thi này đã được nộp và không thể chỉnh sửa hoặc nộp lại.',
  COMPLETION_REVIEW_NOT_FOUND:
    'Không tìm thấy bản ghi xét hoàn thành khóa học tương ứng.',
  CERTIFICATE_NOT_FOUND:
    'Không tìm thấy chứng chỉ điện tử theo mã hoặc định danh yêu cầu.',
  CERTIFICATE_ALREADY_REVOKED:
    'Chứng chỉ điện tử này đã bị thu hồi trước đó.',
  CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED:
    'Chứng chỉ đã bị thu hồi nên không được phép tải xuống bản PDF chính thức.',
  CERTIFICATE_TEMPLATE_NOT_FOUND:
    'Không tìm thấy mẫu chứng chỉ theo định danh yêu cầu.',
  CERTIFICATE_TEMPLATE_IN_USE:
    'Mẫu chứng chỉ đang được gắn với chứng chỉ đã cấp, không thể xóa hoặc ngừng sử dụng.',
  NOTIFICATION_NOT_FOUND:
    'Không tìm thấy thông báo theo định danh yêu cầu.',
  ATTENDANCE_QR_EXPIRED:
    'Mã QR điểm danh đã hết hiệu lực. Vui lòng quét mã QR mới nhất từ màn hình giảng viên.',
  ATTENDANCE_QR_INVALID:
    'Mã QR điểm danh không hợp lệ hoặc không thuộc buổi học của lớp bạn đăng ký.',
  SURVEY_ALREADY_SUBMITTED:
    'Bạn đã gửi phiếu khảo sát đánh giá ẩn danh cho lớp học này trước đó.',
  ANNUAL_PLAN_ALREADY_APPROVED:
    'Kế hoạch đào tạo năm này đã được phê duyệt chính thức nên không thể chỉnh sửa hoặc duyệt lại.',
  NEED_SURVEY_CLOSED:
    'Đợt khảo sát nhu cầu đào tạo đã đóng hoặc đã quá thời hạn tiếp nhận phản hồi.',
  REWARD_INSUFFICIENT_XP:
    'Số điểm kinh nghiệm (XP) khả dụng của bạn chưa đủ để đổi phần thưởng này.',
  REWARD_OUT_OF_STOCK:
    'Phần thưởng này hiện đã hết số lượng tồn kho hoặc tạm ngừng phát hành.',
  OFFLINE_LEASE_EXPIRED:
    'Giấy phép học liệu ngoại tuyến trên thiết bị đã hết hạn. Vui lòng kết nối mạng nội bộ để gia hạn.',
  OFFLINE_LEASE_REVOKED:
    'Giấy phép học liệu ngoại tuyến trên thiết bị này đã bị thu hồi theo chính sách bảo mật ATTT.',
  OFFLINE_PACKAGE_NOT_FOUND:
    'Không tìm thấy gói học liệu ngoại tuyến hoặc bạn chưa được ghi danh vào lớp học tương ứng.',
  VALIDATION_ERROR: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.',
  RESOURCE_NOT_FOUND: 'Không tìm thấy dữ liệu hoặc tài nguyên yêu cầu.',
  RESOURCE_CONFLICT: 'Dữ liệu bị trùng lặp hoặc xung đột trạng thái.',
  INTERNAL_SERVER_ERROR: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau hoặc liên hệ bộ phận CNTT VBS.',
};
