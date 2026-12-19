import {
  ENROLLMENT_STATUS_LABELS_VN,
  FEEDBACK_RELEVANCE_LEVEL_LABELS_VN,
  ROLE_LABELS_VN,
  type ClassDto,
  type DiscussionThreadDto,
  type EnrollmentStatus,
  type FeedbackRelevanceLevel,
  type RoleCode,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN, normalizeSearchVN } from '@lms/design-tokens';

const UUID_LIKE_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENROLLMENT_PRIORITY: Record<EnrollmentStatus, number> = {
  ACTIVE: 1,
  COMPLETED: 2,
  PENDING_APPROVAL: 3,
  WAITLISTED: 4,
  DROPPED: 5,
  REJECTED: 6,
};

/**
 * Các thẻ chủ đề gợi ý sát thực tiễn đào tạo VBS – TKV
 */
export const SUGGESTED_DISCUSSION_TAGS_VN = [
  'Quy chuẩn ATLĐ hầm lò',
  'Thông gió & Kiểm soát khí mỏ',
  'Quản lý 5S & Phân xưởng',
  'Định mức chi phí & Sản xuất',
  'Chuyển đổi số TKV',
  'Hỏi đáp bài giảng',
  'Tình huống thực tế tại mỏ',
] as const;

export const COURSE_STAR_LABELS_VN: Record<number, string> = {
  0: 'Chưa chọn mức đánh giá tổng thể',
  1: '1/5 sao — Rất không hài lòng, cần cải thiện nhiều',
  2: '2/5 sao — Chưa đáp ứng kỳ vọng học tập',
  3: '3/5 sao — Bình thường, đạt mức cơ bản',
  4: '4/5 sao — Hài lòng, nội dung thiết thực',
  5: '5/5 sao — Rất hài lòng, xuất sắc & sát thực tế',
};

export const INSTRUCTOR_STAR_LABELS_VN: Record<number, string> = {
  0: 'Chưa chọn mức sao đánh giá giảng viên',
  1: '1/5 sao — Cần cải thiện phương pháp truyền đạt',
  2: '2/5 sao — Nội dung trình bày chưa thật sự rõ ràng',
  3: '3/5 sao — Đạt yêu cầu giảng dạy cơ bản',
  4: '4/5 sao — Truyền đạt tốt, dễ hiểu, nhiệt tình',
  5: '5/5 sao — Xuất sắc, giàu kinh nghiệm thực tiễn TKV',
};

export const RELEVANCE_LEVEL_OPTIONS_VN: ReadonlyArray<{
  value: FeedbackRelevanceLevel;
  label: string;
  description: string;
}> = [
  {
    value: 'HIGH',
    label: FEEDBACK_RELEVANCE_LEVEL_LABELS_VN.HIGH,
    description:
      'Áp dụng trực tiếp vào quy trình an toàn, vận hành kỹ thuật hoặc quản trị sản xuất tại mỏ / đơn vị.',
  },
  {
    value: 'MEDIUM',
    label: FEEDBACK_RELEVANCE_LEVEL_LABELS_VN.MEDIUM,
    description:
      'Cung cấp kiến thức nền tảng hữu ích, cần điều chỉnh thêm theo đặc thù thực tế của phân xưởng.',
  },
  {
    value: 'LOW',
    label: FEEDBACK_RELEVANCE_LEVEL_LABELS_VN.LOW,
    description:
      'Nội dung còn thiên về lý thuyết chung, ít gắn với công việc của vị trí chức danh hiện tại.',
  },
];

export function isUuidLike(value: string | null | undefined): boolean {
  if (!value) return false;
  return UUID_LIKE_REGEX.test(value.trim());
}

/**
 * Lọc và sắp xếp danh sách lớp học Học viên đang tham gia (ACTIVE / COMPLETED ưu tiên đầu).
 * Nếu tài khoản ở vai trò GV/CBQL/AD hoặc dữ liệu lớp chưa đính kèm myEnrollmentStatus,
 * tự động fallback sang danh sách lớp đang mở / đang diễn ra / đã hoàn thành để không bị rỗng.
 */
export function selectLearnerParticipatingClasses(
  classes: readonly ClassDto[],
  activeRole?: RoleCode | null
): ClassDto[] {
  if (!classes || classes.length === 0) return [];

  const participating = classes.filter(
    (cls) =>
      cls.myEnrollmentStatus === 'ACTIVE' || cls.myEnrollmentStatus === 'COMPLETED'
  );

  const enrolledAny = classes.filter(
    (cls) =>
      cls.myEnrollmentStatus === 'ACTIVE' ||
      cls.myEnrollmentStatus === 'COMPLETED' ||
      cls.myEnrollmentStatus === 'PENDING_APPROVAL' ||
      cls.myEnrollmentStatus === 'WAITLISTED'
  );

  let pool: ClassDto[];
  if (activeRole === 'HV' && participating.length > 0) {
    pool = [...participating];
  } else if (activeRole === 'HV' && enrolledAny.length > 0) {
    pool = [...enrolledAny];
  } else {
    const nonDraft = classes.filter(
      (cls) => cls.status !== 'DRAFT' && cls.status !== 'CANCELLED'
    );
    pool = nonDraft.length > 0 ? [...nonDraft] : [...classes];
  }

  return pool.sort((a, b) => {
    const prioA = a.myEnrollmentStatus ? ENROLLMENT_PRIORITY[a.myEnrollmentStatus] ?? 9 : 8;
    const prioB = b.myEnrollmentStatus ? ENROLLMENT_PRIORITY[b.myEnrollmentStatus] ?? 9 : 8;
    if (prioA !== prioB) return prioA - prioB;

    const statusOrder = (st: ClassDto['status']): number => {
      if (st === 'IN_PROGRESS') return 1;
      if (st === 'COMPLETED') return 2;
      if (st === 'OPEN_ENROLLMENT') return 3;
      return 4;
    };
    const stDiff = statusOrder(a.status) - statusOrder(b.status);
    if (stDiff !== 0) return stDiff;

    const dateA = Date.parse(a.startDate) || 0;
    const dateB = Date.parse(b.startDate) || 0;
    return dateB - dateA;
  });
}

/**
 * Giải quyết lớp học mục tiêu từ tham số URL (ví dụ `/learner/surveys/ks-2026` hoặc UUID / mã lớp).
 * Nếu `param` là `'ks-2026'`, rỗng hoặc không khớp lớp nào, tự động chọn lớp đầu tiên trong danh sách.
 */
export function resolveTargetClassFromParam(
  classes: readonly ClassDto[],
  param?: string | null
): ClassDto | null {
  if (!classes || classes.length === 0) return null;
  const cleaned = param?.trim();
  if (!cleaned || cleaned.toLowerCase() === 'ks-2026') {
    return classes[0] ?? null;
  }

  const byId = classes.find((c) => c.id === cleaned);
  if (byId) return byId;

  const normParam = normalizeSearchVN(cleaned);
  const byCode = classes.find((c) => normalizeSearchVN(c.code) === normParam);
  if (byCode) return byCode;

  return classes[0] ?? null;
}

/**
 * Kiểm tra một chủ đề thảo luận đã có câu trả lời chính thức từ Giảng viên hay chưa
 */
export function threadHasInstructorAnswer(thread: DiscussionThreadDto): boolean {
  if (thread.hasInstructorAnswer) return true;
  if (Array.isArray(thread.replies)) {
    return thread.replies.some((reply) => Boolean(reply.isInstructorAnswer));
  }
  return false;
}

/**
 * Kiểm tra người dùng hiện tại có quyền Ghim / Bỏ ghim chủ đề thảo luận lớp học (GV / CBQL / AD)
 */
export function canUserPinDiscussion(
  activeRole: RoleCode | null | undefined,
  hasClassManagePermission: boolean
): boolean {
  if (hasClassManagePermission) return true;
  return activeRole === 'GV' || activeRole === 'CBQL' || activeRole === 'AD';
}

export function getRoleDisplayLabelVN(role?: RoleCode | null): string {
  if (!role) return 'Học viên';
  return ROLE_LABELS_VN[role] ?? 'Học viên';
}

export function getEnrollmentBadgeLabelVN(status?: EnrollmentStatus | null): string | null {
  if (!status) return null;
  return ENROLLMENT_STATUS_LABELS_VN[status] ?? null;
}

/**
 * Trích xuất mã `qrToken` sạch khi học viên dán chuỗi thô, chuỗi JSON hoặc URL có query `?qrToken=...`
 */
export function extractQrTokenInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof parsed.qrToken === 'string' && parsed.qrToken.trim()) {
        return parsed.qrToken.trim();
      }
      if (typeof parsed.token === 'string' && parsed.token.trim()) {
        return parsed.token.trim();
      }
    } catch {
      // Giữ nguyên chuỗi gốc nếu không phải JSON hợp lệ
    }
  }

  if (trimmed.includes('qrToken=') || trimmed.includes('token=')) {
    try {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed, 'https://lms.vbs.edu.vn');
      const tokenParam = url.searchParams.get('qrToken') ?? url.searchParams.get('token');
      if (tokenParam && tokenParam.trim()) {
        return tokenParam.trim();
      }
    } catch {
      // Giữ nguyên chuỗi gốc
    }
  }

  return trimmed;
}

/**
 * Định dạng thời gian tương đối tiếng Việt kết hợp mốc ngày chuẩn DD/MM/YYYY
 */
export function formatRelativeTimeVN(isoInput: string | null | undefined): string {
  if (!isoInput) return '—';
  const ts = Date.parse(isoInput);
  if (Number.isNaN(ts)) return formatDateVN(isoInput);

  const diffSeconds = Math.floor((Date.now() - ts) / 1000);
  if (diffSeconds < 60) return 'Vừa xong';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return `${diffDays} ngày trước · ${formatDateVN(isoInput)}`;

  return formatDateTimeVN(isoInput);
}
