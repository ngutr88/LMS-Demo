import {
  EXAM_GRADE_RANK_LABELS_VN,
  type ExamAttemptResultDetailDto,
  type ExamAttemptResultDto,
  type ExamChoiceDto,
  type ExamGradeRank,
  type ExamRoomQuestionDto,
} from '@lms/shared-types';

/**
 * Tính độ lệch đồng hồ giữa Máy chủ và Thiết bị thí sinh:
 * `clockOffsetMs = Date.parse(serverNow) - Date.now()`
 * Giúp đồng hồ đếm ngược hoàn toàn độc lập với việc chỉnh sai giờ trên máy thí sinh.
 */
export function computeServerClockOffsetMs(serverNowIso?: string | null): number {
  if (!serverNowIso) return 0;
  const serverTs = Date.parse(serverNowIso);
  if (!Number.isFinite(serverTs)) return 0;
  return serverTs - Date.now();
}

/**
 * Tính số giây còn lại dựa trên `expiresAt` và `clockOffsetMs` của máy chủ.
 */
export function computeRemainingSeconds(expiresAtIso: string, clockOffsetMs = 0): number {
  const expiresTs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresTs)) return 0;
  const calibratedNow = Date.now() + clockOffsetMs;
  return Math.max(0, Math.ceil((expiresTs - calibratedNow) / 1000));
}

/**
 * Định dạng đồng hồ đếm ngược chuẩn phòng thi: HH:mm:ss (ví dụ 00:44:59).
 */
export function formatCountdownHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

/**
 * Định dạng mốc giờ đồng bộ ngắn gọn HH:mm:ss theo múi giờ Việt Nam (Asia/Ho_Chi_Minh).
 */
export function formatSyncClockVN(input?: string | Date | null): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Đếm số từ tiếng Việt trong câu trả lời tự luận.
 */
export function countWordsVN(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Chuẩn hóa danh sách lựa chọn cho câu Đúng / Sai ngay cả khi `choices` trống.
 */
export function resolveTrueFalseChoices(choices?: ExamChoiceDto[]): ExamChoiceDto[] {
  if (Array.isArray(choices) && choices.length >= 2) {
    return choices;
  }
  return [
    { id: 'true', text: 'Đúng' },
    { id: 'false', text: 'Sai' },
  ];
}

/**
 * Kiểm tra thí sinh đã trả lời câu hỏi hay chưa theo từng loại trong 5 định dạng.
 */
export function isExamQuestionAnswered(
  question: Pick<ExamRoomQuestionDto, 'type' | 'matchingLeftItems'>,
  value: unknown
): boolean {
  if (value === null || value === undefined) return false;

  switch (question.type) {
    case 'SINGLE':
      return typeof value === 'string' && value.trim().length > 0;

    case 'TRUE_FALSE':
      if (typeof value === 'boolean') return true;
      return typeof value === 'string' && value.trim().length > 0;

    case 'MULTIPLE':
      return Array.isArray(value) && value.some((item) => typeof item === 'string' && item.trim().length > 0);

    case 'MATCHING': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const map = value as Record<string, unknown>;
      const leftItems = question.matchingLeftItems ?? [];
      if (leftItems.length > 0) {
        return leftItems.every((left) => {
          const v = map[left.id];
          return typeof v === 'string' && v.trim().length > 0;
        });
      }
      const entries = Object.values(map);
      return entries.length > 0 && entries.some((v) => typeof v === 'string' && v.trim().length > 0);
    }

    case 'ESSAY':
      return typeof value === 'string' && value.trim().length > 0;

    default:
      return Boolean(value);
  }
}

/**
 * Kiểm tra câu ghép đôi đã làm dở dang (mới chọn một số cặp nhưng chưa đủ tất cả các vế trái).
 */
export function isMatchingPartiallyAnswered(
  question: Pick<ExamRoomQuestionDto, 'type' | 'matchingLeftItems'>,
  value: unknown
): boolean {
  if (question.type !== 'MATCHING' || !value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const map = value as Record<string, unknown>;
  const leftItems = question.matchingLeftItems ?? [];
  if (leftItems.length === 0) return false;
  const filledCount = leftItems.filter((left) => {
    const v = map[left.id];
    return typeof v === 'string' && v.trim().length > 0;
  }).length;
  return filledCount > 0 && filledCount < leftItems.length;
}

/**
 * Suy diễn xếp loại kết quả thi chuẩn VBS–TKV khi backend chưa gắn sẵn `gradeRank`.
 */
export function resolveExamGradeRank(result: ExamAttemptResultDto): {
  code: ExamGradeRank;
  label: string;
} {
  if (result.gradeRank && EXAM_GRADE_RANK_LABELS_VN[result.gradeRank]) {
    return {
      code: result.gradeRank,
      label: EXAM_GRADE_RANK_LABELS_VN[result.gradeRank],
    };
  }
  if (result.requiresManualGrading) {
    return { code: 'CHO_CHAM', label: EXAM_GRADE_RANK_LABELS_VN.CHO_CHAM };
  }
  if (!result.passed) {
    return { code: 'CHUA_DAT', label: EXAM_GRADE_RANK_LABELS_VN.CHUA_DAT };
  }
  if (result.percentage >= 90) {
    return { code: 'XUAT_SAC', label: EXAM_GRADE_RANK_LABELS_VN.XUAT_SAC };
  }
  if (result.percentage >= 80) {
    return { code: 'GIOI', label: EXAM_GRADE_RANK_LABELS_VN.GIOI };
  }
  if (result.percentage >= 70) {
    return { code: 'KHA', label: EXAM_GRADE_RANK_LABELS_VN.KHA };
  }
  return { code: 'DAT', label: EXAM_GRADE_RANK_LABELS_VN.DAT };
}

/**
 * Định dạng giá trị đáp án (của học viên hoặc đáp án đúng) thành chuỗi tiếng Việt dễ đọc ở trang Kết quả.
 */
export function formatExamAnswerForReview(
  detail: ExamAttemptResultDetailDto,
  rawAnswer: unknown
): string {
  if (rawAnswer === null || rawAnswer === undefined || rawAnswer === '') {
    return 'Chưa trả lời';
  }

  const choicesMap = new Map<string, string>();
  for (const ch of detail.choices ?? []) {
    choicesMap.set(ch.id, ch.text);
    choicesMap.set(ch.id.toLowerCase(), ch.text);
  }

  if (detail.type === 'TRUE_FALSE' || typeof rawAnswer === 'boolean') {
    const str = String(rawAnswer).toLowerCase();
    const mapped = choicesMap.get(str);
    if (mapped) return mapped;
    if (str === 'true') return 'Đúng';
    if (str === 'false') return 'Sai';
  }

  if (typeof rawAnswer === 'string') {
    if (detail.type === 'ESSAY') {
      return rawAnswer;
    }
    const text = choicesMap.get(rawAnswer) ?? choicesMap.get(rawAnswer.toLowerCase());
    if (text) {
      return `${rawAnswer.toUpperCase()}. ${text}`;
    }
    return rawAnswer;
  }

  if (Array.isArray(rawAnswer)) {
    if (rawAnswer.length === 0) return 'Chưa trả lời';
    return rawAnswer
      .map((item) => {
        const key = String(item);
        const text = choicesMap.get(key) ?? choicesMap.get(key.toLowerCase());
        return text ? `${key.toUpperCase()}. ${text}` : key;
      })
      .join(' · ');
  }

  if (typeof rawAnswer === 'object') {
    const record = rawAnswer as Record<string, unknown>;
    const entries = Object.entries(record).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ''
    );
    if (entries.length === 0) return 'Chưa trả lời';

    const leftMap = new Map<string, string>();
    for (const left of detail.matchingLeftItems ?? []) {
      leftMap.set(left.id, left.text);
    }
    const rightMap = new Map<string, string>();
    for (const right of detail.matchingRightOptions ?? []) {
      rightMap.set(right.id, right.text);
    }

    return entries
      .map(([leftKey, rightVal]) => {
        const leftLabel = leftMap.get(leftKey) ?? leftKey;
        const rightStr = String(rightVal);
        const rightLabel = rightMap.get(rightStr) ?? rightStr;
        return `${leftLabel} → ${rightLabel}`;
      })
      .join(' | ');
  }

  return String(rawAnswer);
}
