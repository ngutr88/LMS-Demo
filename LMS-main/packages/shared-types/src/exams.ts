import { z } from 'zod';
import {
  EXAM_ANSWER_SYNC_SOURCE_LABELS_VN,
  EXAM_ANSWER_SYNC_SOURCES,
  type ExamAnswerSyncSource,
  EXAM_ATTEMPT_STATUS_LABELS_VN,
  EXAM_ATTEMPT_STATUSES,
  type ExamAttemptStatus,
  EXAM_DIFFICULTIES,
  EXAM_DIFFICULTY_LABELS_VN,
  type ExamDifficulty,
  EXAM_GRADE_RANK_LABELS_VN,
  EXAM_GRADE_RANKS,
  type ExamGradeRank,
  EXAM_PROCTORING_MODE_LABELS_VN,
  EXAM_PROCTORING_MODES,
  type ExamProctoringMode,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_QUESTION_TYPES,
  type ExamQuestionType,
  EXAM_SESSION_STATUS_LABELS_VN,
  EXAM_SESSION_STATUSES,
  type ExamSessionStatus,
  EXAM_VIOLATION_TYPE_LABELS_VN,
  EXAM_VIOLATION_TYPES,
  type ExamViolationType,
  QUESTION_REPORT_STATUS_LABELS_VN,
  QUESTION_REPORT_STATUSES,
  type QuestionReportStatus,
} from './enums';

export {
  EXAM_QUESTION_TYPES,
  type ExamQuestionType,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_DIFFICULTIES,
  type ExamDifficulty,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_SESSION_STATUSES,
  type ExamSessionStatus,
  EXAM_SESSION_STATUS_LABELS_VN,
  EXAM_ATTEMPT_STATUSES,
  type ExamAttemptStatus,
  EXAM_ATTEMPT_STATUS_LABELS_VN,
  EXAM_VIOLATION_TYPES,
  type ExamViolationType,
  EXAM_VIOLATION_TYPE_LABELS_VN,
  EXAM_PROCTORING_MODES,
  type ExamProctoringMode,
  EXAM_PROCTORING_MODE_LABELS_VN,
  QUESTION_REPORT_STATUSES,
  type QuestionReportStatus,
  QUESTION_REPORT_STATUS_LABELS_VN,
  EXAM_ANSWER_SYNC_SOURCES,
  type ExamAnswerSyncSource,
  EXAM_ANSWER_SYNC_SOURCE_LABELS_VN,
  EXAM_GRADE_RANKS,
  type ExamGradeRank,
  EXAM_GRADE_RANK_LABELS_VN,
};

// ============================================================================
// Hằng số nghiệp vụ Khảo thí & Giám sát Phòng thi (P0.4 §2.5 & §3)
// ============================================================================

export const DEFAULT_EXAM_DURATION_MINUTES = 45;
export const DEFAULT_EXAM_PASSING_SCORE_PCT = 70;
export const DEFAULT_EXAM_MAX_VIOLATIONS = 3;
export const DEFAULT_EXAM_PROCTORING_MODE: ExamProctoringMode = 'BROWSER_GUARD';
export const DEFAULT_EXAM_MAX_ATTEMPTS = 1;

// ============================================================================
// Enum Zod Schemas — Sprint 4
// ============================================================================

export const ExamQuestionTypeSchema = z.enum(EXAM_QUESTION_TYPES, {
  errorMap: () => ({
    message:
      'Định dạng câu hỏi không hợp lệ (chỉ chấp nhận SINGLE, MULTIPLE, TRUE_FALSE, MATCHING, ESSAY).',
  }),
});

export const ExamDifficultySchema = z.enum(EXAM_DIFFICULTIES, {
  errorMap: () => ({
    message: 'Độ khó câu hỏi không hợp lệ (chỉ chấp nhận EASY, MEDIUM, HARD).',
  }),
});

export const ExamSessionStatusSchema = z.enum(EXAM_SESSION_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái ca thi không hợp lệ (chỉ chấp nhận SCHEDULED, OPEN, CLOSED).',
  }),
});

export const ExamAttemptStatusSchema = z.enum(EXAM_ATTEMPT_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái lượt thi không hợp lệ (chỉ chấp nhận IN_PROGRESS, SUBMITTED, SUSPENDED, AUTO_SUBMITTED).',
  }),
});

export const ExamViolationTypeSchema = z.enum(EXAM_VIOLATION_TYPES, {
  errorMap: () => ({
    message:
      'Loại vi phạm quy chế không hợp lệ (chỉ chấp nhận TAB_SWITCH, WINDOW_BLUR, FULLSCREEN_EXIT, COPY_PASTE).',
  }),
});

export const ExamProctoringModeSchema = z.enum(EXAM_PROCTORING_MODES, {
  errorMap: () => ({
    message: 'Chế độ giám sát thi không hợp lệ (chỉ chấp nhận NONE, BROWSER_GUARD).',
  }),
});

export const QuestionReportStatusSchema = z.enum(QUESTION_REPORT_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái báo lỗi câu hỏi không hợp lệ (chỉ chấp nhận OPEN, RESOLVED).',
  }),
});

export const ExamAnswerSyncSourceSchema = z.enum(EXAM_ANSWER_SYNC_SOURCES, {
  errorMap: () => ({
    message: 'Nguồn đồng bộ đáp án không hợp lệ (chỉ chấp nhận REALTIME, INDEXEDDB_RESYNC).',
  }),
});

// ============================================================================
// 1. Ngân hàng Câu hỏi & Phân tách Bảo mật DTO (FR-EXM-01)
// ============================================================================

export const ExamChoiceSchema = z.object({
  id: z
    .string({ required_error: 'Thiếu mã định danh phương án (id).' })
    .trim()
    .min(1, 'Mã phương án không được để trống.')
    .max(40, 'Mã phương án không quá 40 ký tự.'),
  text: z
    .string({ required_error: 'Thiếu nội dung phương án (text).' })
    .trim()
    .min(1, 'Nội dung phương án không được để trống.')
    .max(2000, 'Nội dung phương án không quá 2000 ký tự.'),
});
export type ExamChoiceInputDto = z.input<typeof ExamChoiceSchema>;

export interface ExamChoiceDto {
  id: string;
  text: string;
}

export const MatchingPairSchema = z.object({
  id: z
    .string({ required_error: 'Thiếu mã cặp ghép (id).' })
    .trim()
    .min(1, 'Mã cặp ghép không được để trống.')
    .max(40, 'Mã cặp ghép không quá 40 ký tự.'),
  left: z
    .string({ required_error: 'Thiếu nội dung vế trái cặp ghép (left).' })
    .trim()
    .min(1, 'Vế trái cặp ghép không được để trống.')
    .max(2000, 'Vế trái cặp ghép không quá 2000 ký tự.'),
  right: z
    .string({ required_error: 'Thiếu nội dung vế phải cặp ghép (right).' })
    .trim()
    .min(1, 'Vế phải cặp ghép không được để trống.')
    .max(2000, 'Vế phải cặp ghép không quá 2000 ký tự.'),
});
export type MatchingPairInputDto = z.input<typeof MatchingPairSchema>;

export interface MatchingPairDto {
  id: string;
  left: string;
  right: string;
}
export type ExamMatchingPairDto = MatchingPairDto;

export const CreateExamQuestionSchema = z.object({
  topic: z
    .string({ required_error: 'Vui lòng nhập chuyên đề câu hỏi.' })
    .trim()
    .min(1, 'Chuyên đề câu hỏi không được để trống.')
    .max(120, 'Chuyên đề không quá 120 ký tự.'),
  type: ExamQuestionTypeSchema,
  difficulty: ExamDifficultySchema,
  stem: z
    .string({ required_error: 'Vui lòng nhập nội dung câu dẫn (stem).' })
    .trim()
    .min(1, 'Nội dung câu hỏi không được để trống.')
    .max(10000, 'Nội dung câu hỏi không quá 10000 ký tự.'),
  choices: z.array(ExamChoiceSchema).max(20, 'Tối đa 20 phương án lựa chọn.').default([]),
  matchingPairs: z.array(MatchingPairSchema).max(20, 'Tối đa 20 cặp ghép đôi.').default([]),
  correctAnswer: z.unknown().optional(),
  explanation: z.string().trim().max(5000, 'Lời giải thích không quá 5000 ký tự.').nullable().optional(),
  points: z
    .number()
    .positive('Điểm câu hỏi phải lớn hơn 0.')
    .max(100, 'Điểm câu hỏi không vượt quá 100.')
    .default(1),
  courseId: z.string().trim().min(1).nullable().optional(),
  orgId: z.string().trim().min(1).nullable().optional(),
  isShared: z.boolean().default(false),
  partialCredit: z.boolean().default(true),
});
export type CreateExamQuestionDto = z.input<typeof CreateExamQuestionSchema>;

export const UpdateExamQuestionSchema = z
  .object({
    topic: z.string().trim().min(1).max(120).optional(),
    type: ExamQuestionTypeSchema.optional(),
    difficulty: ExamDifficultySchema.optional(),
    stem: z.string().trim().min(1).max(10000).optional(),
    choices: z.array(ExamChoiceSchema).max(20).optional(),
    matchingPairs: z.array(MatchingPairSchema).max(20).optional(),
    correctAnswer: z.unknown().optional(),
    explanation: z.string().trim().max(5000).nullable().optional(),
    points: z.number().positive().max(100).optional(),
    courseId: z.string().trim().min(1).nullable().optional(),
    isShared: z.boolean().optional(),
    partialCredit: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Phải cung cấp ít nhất một trường thông tin câu hỏi cần cập nhật.',
  });
export type UpdateExamQuestionDto = z.input<typeof UpdateExamQuestionSchema>;

export const ListExamQuestionsQuerySchema = z.object({
  topic: z.string().trim().optional(),
  difficulty: ExamDifficultySchema.optional(),
  type: ExamQuestionTypeSchema.optional(),
  courseId: z.string().trim().optional(),
  isShared: z.coerce.boolean().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListExamQuestionsQueryDto = {
  topic?: string;
  difficulty?: ExamDifficulty | string;
  type?: ExamQuestionType | string;
  courseId?: string;
  isShared?: boolean;
  search?: string;
  page?: number;
  limit?: number;
};

/**
 * DTO câu hỏi trả về cho thí sinh trong phòng thi (`ExamStartDto.questions`).
 * BẢO MẬT ATTT CẤP ĐỘ 2: TUYỆT ĐỐI KHÔNG chứa `correctAnswer` và KHÔNG chứa `explanation`.
 */
export interface ExamRoomQuestionDto {
  id: string;
  topic: string;
  type: ExamQuestionType;
  difficulty: ExamDifficulty;
  stem: string;
  choices: ExamChoiceDto[];
  matchingLeftItems?: ExamChoiceDto[];
  matchingRightOptions?: ExamChoiceDto[];
  points: number;
}

/**
 * DTO câu hỏi ngân hàng đề dành cho GV / CBQL / AD quản trị (`EXAM_MANAGE`).
 * Giữ tương thích ngược với các tên trường đã dùng trong Sprint 4 vertical slice.
 */
export interface ExamQuestionDto {
  id: string;
  orgId?: string | null;
  courseId?: string | null;
  isShared?: boolean;
  topic: string;
  type: ExamQuestionType;
  difficulty: ExamDifficulty;
  stem: string;
  choices: ExamChoiceDto[];
  matchingPairs?: MatchingPairDto[];
  correctAnswer?: unknown;
  explanation?: string | null;
  points: number;
  partialCredit?: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Bản đầy đủ tường minh của câu hỏi trong Ngân hàng đề cho GV / CBQL / AD.
 */
export interface ExamBankQuestionDto extends ExamQuestionDto {
  orgId: string | null;
  courseId: string | null;
  isShared: boolean;
  matchingPairs: MatchingPairDto[];
  correctAnswer: unknown;
  explanation: string | null;
  createdBy: string;
  createdAt: string;
}

// ============================================================================
// 2. Ma trận Đề thi & Sinh Mã đề Tự động (FR-EXM-01)
// ============================================================================

export const ExamMatrixRuleSchema = z.object({
  topic: z.string().trim().min(1).max(120).optional(),
  difficulty: ExamDifficultySchema.optional(),
  type: ExamQuestionTypeSchema.optional(),
  count: z
    .number({ required_error: 'Vui lòng nhập số lượng câu hỏi cho quy tắc ma trận.' })
    .int('Số lượng câu hỏi phải là số nguyên.')
    .positive('Số lượng câu hỏi trong mỗi quy tắc phải lớn hơn 0.')
    .max(100, 'Số lượng câu hỏi mỗi quy tắc không vượt quá 100.'),
});
export type ExamMatrixRuleInputDto = z.input<typeof ExamMatrixRuleSchema>;

export interface ExamMatrixRuleDto {
  topic?: string;
  difficulty?: ExamDifficulty;
  type?: ExamQuestionType;
  count: number;
}

export const GenerateExamPaperSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    courseId: z.string().trim().min(1).nullable().optional(),
    topic: z.string().trim().optional(),
    difficulty: ExamDifficultySchema.optional(),
    type: ExamQuestionTypeSchema.optional(),
    questionCount: z.number().int().positive().max(100).optional(),
    rules: z.array(ExamMatrixRuleSchema).min(1).max(50).optional(),
    paperCount: z.number().int().min(1).max(10).default(1),
    shuffleQuestions: z.boolean().default(true),
    shuffleChoices: z.boolean().default(true),
  })
  .refine(
    (val) =>
      (typeof val.questionCount === 'number' && val.questionCount > 0) ||
      (Array.isArray(val.rules) && val.rules.length > 0),
    {
      message: 'Phải cung cấp số lượng câu hỏi (questionCount) hoặc ít nhất một quy tắc ma trận (rules).',
    }
  )
  .transform((val) => ({
    ...val,
    questionCount:
      val.questionCount ??
      (val.rules ? val.rules.reduce((sum, rule) => sum + rule.count, 0) : 0),
  }));
export type GenerateExamPaperDto = z.input<typeof GenerateExamPaperSchema>;
export type ParsedGenerateExamPaperDto = z.output<typeof GenerateExamPaperSchema>;

export interface ExamPaperDto {
  id: string;
  code: string;
  title?: string | null;
  courseId?: string | null;
  orgId?: string | null;
  questionIds: string[];
  questions: ExamQuestionDto[];
  totalPoints: number;
  rules?: ExamMatrixRuleDto[];
  shuffleQuestions?: boolean;
  shuffleChoices?: boolean;
  createdBy?: string;
  createdAt: string;
}

/**
 * Phản hồi khi sinh 1 hoặc nhiều mã đề theo ma trận (`paperCount = 1..10`).
 * Kế thừa `ExamPaperDto` (mã đề đầu tiên) để giữ tương thích ngược với `res.data.code` / `res.data.id`,
 * đồng thời trả về danh sách đầy đủ `papers`.
 */
export interface GenerateExamPapersResponseDto extends ExamPaperDto {
  papers?: ExamPaperDto[];
  paperCount?: number;
}

export const ListExamPapersQuerySchema = z.object({
  courseId: z.string().trim().optional(),
  search: z.string().trim().optional(),
});
export type ListExamPapersQueryDto = z.input<typeof ListExamPapersQuerySchema>;

// ============================================================================
// 3. Tổ chức Ca thi & Danh sách Ca thi Học viên (FR-EXM-02)
// ============================================================================

export const CreateExamSessionSchema = z
  .object({
    title: z.string().trim().min(1, 'Tên ca thi không được để trống.').max(255).optional(),
    classId: z
      .string({ required_error: 'Vui lòng chọn lớp học tổ chức ca thi.' })
      .trim()
      .min(1, 'Mã lớp học không được để trống.'),
    paperId: z
      .string({ required_error: 'Vui lòng chọn mã đề thi.' })
      .trim()
      .min(1, 'Mã đề thi không được để trống.'),
    startsAt: z.string().datetime({ offset: true, message: 'Thời điểm bắt đầu không đúng chuẩn ISO.' }),
    endsAt: z.string().datetime({ offset: true, message: 'Thời điểm kết thúc không đúng chuẩn ISO.' }),
    durationMinutes: z
      .number()
      .int('Thời lượng làm bài phải là số phút nguyên.')
      .min(1, 'Thời lượng làm bài tối thiểu 1 phút.')
      .max(480, 'Thời lượng làm bài tối đa 480 phút.')
      .default(DEFAULT_EXAM_DURATION_MINUTES),
    passingScorePct: z
      .number()
      .min(0, 'Ngưỡng điểm đạt không được âm.')
      .max(100, 'Ngưỡng điểm đạt tối đa 100%.')
      .default(DEFAULT_EXAM_PASSING_SCORE_PCT),
    allowReviewAnswers: z.boolean().default(false),
    maxAttempts: z
      .number()
      .int()
      .positive('Số lượt thi tối đa phải lớn hơn 0.')
      .max(10, 'Số lượt thi tối đa không quá 10.')
      .default(DEFAULT_EXAM_MAX_ATTEMPTS),
    maxViolations: z
      .number()
      .int()
      .min(1, 'Ngưỡng vi phạm tối thiểu là 1 lần.')
      .max(20, 'Ngưỡng vi phạm tối đa là 20 lần.')
      .default(DEFAULT_EXAM_MAX_VIOLATIONS),
    proctoringMode: ExamProctoringModeSchema.default(DEFAULT_EXAM_PROCTORING_MODE),
  })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
    message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu.',
    path: ['endsAt'],
  });
export type CreateExamSessionDto = z.input<typeof CreateExamSessionSchema>;

export const UpdateExamSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    paperId: z.string().trim().min(1).optional(),
    startsAt: z.string().datetime({ offset: true }).optional(),
    endsAt: z.string().datetime({ offset: true }).optional(),
    durationMinutes: z.number().int().min(1).max(480).optional(),
    passingScorePct: z.number().min(0).max(100).optional(),
    allowReviewAnswers: z.boolean().optional(),
    maxAttempts: z.number().int().positive().max(10).optional(),
    maxViolations: z.number().int().min(1).max(20).optional(),
    proctoringMode: ExamProctoringModeSchema.optional(),
    status: ExamSessionStatusSchema.optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Phải cung cấp ít nhất một trường cập nhật cho ca thi.',
  })
  .refine(
    (val) =>
      !val.startsAt || !val.endsAt || Date.parse(val.endsAt) > Date.parse(val.startsAt),
    {
      message: 'Thời điểm kết thúc phải sau thời điểm bắt đầu.',
      path: ['endsAt'],
    }
  );
export type UpdateExamSessionDto = z.input<typeof UpdateExamSessionSchema>;

export const ListExamSessionsQuerySchema = z.object({
  classId: z.string().trim().optional(),
  status: ExamSessionStatusSchema.optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListExamSessionsQueryDto = z.input<typeof ListExamSessionsQuerySchema>;

export interface ExamSessionDto {
  id: string;
  title?: string;
  classId: string;
  classCode?: string;
  className?: string;
  courseId?: string;
  courseTitle?: string;
  paperId: string;
  paperCode?: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  passingScorePct: number;
  allowReviewAnswers: boolean;
  maxAttempts: number;
  maxViolations: number;
  proctoringMode: ExamProctoringMode;
  status: ExamSessionStatus;
  stats?: {
    totalCandidates?: number;
    inProgressCount: number;
    submittedCount: number;
    suspendedCount: number;
    pendingGradingCount?: number;
    passedCount?: number;
  };
  createdBy?: string;
  createdAt?: string;
}

export interface LearnerExamResultSummaryDto {
  attemptId: string;
  attemptNo?: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  status: ExamAttemptStatus;
  requiresManualGrading?: boolean;
  submittedAt: string | null;
}

/**
 * DTO danh sách ca thi dành cho trang `/learner/exams` của Học viên (`HV`).
 */
export interface LearnerExamSessionItemDto {
  sessionId: string;
  id?: string;
  title: string;
  classId: string;
  classCode: string;
  className: string;
  courseId?: string;
  courseCode?: string;
  courseTitle: string;
  enrollmentId: string;
  paperId: string;
  paperCode?: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  passingScorePct: number;
  maxAttempts: number;
  attemptsUsed: number;
  remainingAttempts: number;
  maxViolations: number;
  proctoringMode: ExamProctoringMode;
  allowReviewAnswers: boolean;
  status: ExamSessionStatus;
  canStart: boolean;
  lockedReason?: string | null;
  activeAttemptId: string | null;
  activeAttemptExpiresAt?: string | null;
  latestAttemptId?: string | null;
  latestResultSummary: LearnerExamResultSummaryDto | null;
}

export const ListLearnerExamSessionsQuerySchema = z.object({
  classId: z.string().trim().optional(),
  status: ExamSessionStatusSchema.optional(),
});
export type ListLearnerExamSessionsQueryDto = z.input<typeof ListLearnerExamSessionsQuerySchema>;

// ============================================================================
// 4. Phòng thi Trực tuyến, Lưu Đáp án Chống Rớt mạng & Giám sát (FR-EXM-03..04)
// ============================================================================

export const StartExamSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh lớp học (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh không được để trống.'),
});
export type StartExamDto = z.input<typeof StartExamSchema>;

export const SaveExamAnswersSchema = z
  .object({
    answers: z.record(z.string(), z.unknown()).default({}),
    flaggedQuestionIds: z.array(z.string().trim().min(1)).max(500).optional(),
    clientTimestamp: z.string().datetime({ offset: true }).optional(),
    syncSource: ExamAnswerSyncSourceSchema.default('REALTIME'),
  })
  .refine(
    (val) =>
      Object.keys(val.answers).length > 0 || val.flaggedQuestionIds !== undefined,
    {
      message: 'Phải có ít nhất một đáp án hoặc danh sách câu đánh dấu xem lại.',
    }
  );
export type SaveExamAnswersDto = z.input<typeof SaveExamAnswersSchema>;

export interface SaveExamAnswersResponseDto {
  attemptId: string;
  savedAt: string;
  serverNow: string;
  expiresAt: string;
  remainingSeconds: number;
  answerCount: number;
  flaggedQuestionIds: string[];
  autoSubmitted?: boolean;
}

export const SubmitExamSchema = z.object({
  answers: z.record(z.string(), z.unknown()).optional(),
  flaggedQuestionIds: z.array(z.string().trim().min(1)).max(500).optional(),
  clientTimestamp: z.string().datetime({ offset: true }).optional(),
});
export type SubmitExamDto = z.input<typeof SubmitExamSchema>;

export interface ExamAttemptDto {
  id: string;
  sessionId: string;
  enrollmentId?: string;
  learnerId: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  learnerOrgName?: string | null;
  attemptNo: number;
  startedAt: string;
  expiresAt: string;
  submittedAt?: string | null;
  status: ExamAttemptStatus;
  violationCount?: number;
  maxViolations?: number;
  flaggedQuestionIds?: string[];
  answers: Record<string, unknown>;
}

export interface ExamStartDto {
  attempt: ExamAttemptDto;
  session?: Pick<
    ExamSessionDto,
    | 'id'
    | 'title'
    | 'classId'
    | 'classCode'
    | 'className'
    | 'courseTitle'
    | 'durationMinutes'
    | 'passingScorePct'
    | 'allowReviewAnswers'
    | 'maxAttempts'
    | 'maxViolations'
    | 'proctoringMode'
  >;
  serverNow: string;
  remainingSeconds?: number;
  resumed?: boolean;
  questions: ExamRoomQuestionDto[];
}

export const RecordExamViolationSchema = z.object({
  violationType: ExamViolationTypeSchema,
  details: z.string().trim().max(1000, 'Chi tiết vi phạm không quá 1000 ký tự.').nullable().optional(),
  clientTimestamp: z.string().datetime({ offset: true }).optional(),
});
export type RecordExamViolationDto = z.input<typeof RecordExamViolationSchema>;

export interface ExamViolationEventDto {
  id: string;
  attemptId: string;
  sessionId?: string;
  learnerId?: string;
  violationType: ExamViolationType;
  details?: string | null;
  createdAt: string;
}

export interface RecordExamViolationResponseDto {
  attemptId?: string;
  violationCount: number;
  maxViolations: number;
  remainingBeforeSuspend: number;
  status: ExamAttemptStatus;
  suspended: boolean;
  lastViolationType?: ExamViolationType;
  recordedAt?: string;
}

export const SuspendExamAttemptSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Lý do đình chỉ không được để trống.')
    .max(1000, 'Lý do đình chỉ không vượt quá 1000 ký tự.')
    .optional(),
});
export type SuspendExamAttemptDto = z.input<typeof SuspendExamAttemptSchema>;

export interface ExamSessionProctoringItemDto {
  attemptId: string;
  sessionId: string;
  enrollmentId: string;
  learnerId: string;
  learnerFullName: string;
  learnerEmployeeCode?: string | null;
  learnerOrgName?: string | null;
  attemptNo: number;
  status: ExamAttemptStatus;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  answeredCount: number;
  totalQuestions: number;
  violationCount: number;
  maxViolations: number;
  lastViolationType?: ExamViolationType | null;
  requiresManualGrading?: boolean;
  score?: number | null;
  maxScore?: number | null;
  percentage?: number | null;
  passed?: boolean | null;
}

export interface ExamSessionMonitorDto {
  session: ExamSessionDto;
  serverNow: string;
  counters: {
    totalAttempts: number;
    inProgress: number;
    submitted: number;
    warned: number;
    suspended: number;
    pendingEssayGrading?: number;
  };
  attempts: ExamSessionProctoringItemDto[];
}

// ============================================================================
// 5. Báo lỗi Câu hỏi trong Phòng thi & Xử lý ở Ngân hàng đề (FR-EXM-03)
// ============================================================================

export const ReportExamQuestionSchema = z.object({
  questionId: z
    .string({ required_error: 'Thiếu mã câu hỏi cần báo lỗi (questionId).' })
    .trim()
    .min(1, 'Mã câu hỏi không được để trống.'),
  reason: z
    .string({ required_error: 'Vui lòng nhập nội dung báo lỗi câu hỏi.' })
    .trim()
    .min(3, 'Nội dung báo lỗi phải có ít nhất 3 ký tự.')
    .max(2000, 'Nội dung báo lỗi không vượt quá 2000 ký tự.'),
  details: z.string().trim().max(2000).nullable().optional(),
});
export type ReportExamQuestionDto = z.input<typeof ReportExamQuestionSchema>;

export const ResolveExamQuestionReportSchema = z.object({
  status: QuestionReportStatusSchema.default('RESOLVED'),
  resolutionNote: z
    .string()
    .trim()
    .max(2000, 'Ghi chú xử lý báo lỗi không vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
});
export type ResolveExamQuestionReportDto = z.input<typeof ResolveExamQuestionReportSchema>;

export const ListExamQuestionReportsQuerySchema = z.object({
  status: QuestionReportStatusSchema.optional(),
  questionId: z.string().trim().optional(),
  sessionId: z.string().trim().optional(),
});
export type ListExamQuestionReportsQueryDto = z.input<typeof ListExamQuestionReportsQuerySchema>;

export interface ExamQuestionReportDto {
  id: string;
  questionId: string;
  questionStem?: string;
  questionTopic?: string;
  attemptId: string | null;
  sessionId: string | null;
  reportedBy: string;
  reportedByName?: string;
  reason: string;
  details?: string | null;
  status: QuestionReportStatus;
  resolutionNote?: string | null;
  resolvedBy?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

// ============================================================================
// 6. Chấm điểm Câu hỏi Tự luận & Xem Kết quả Bài thi (FR-EXM-05)
// ============================================================================

export const EssayQuestionGradeItemSchema = z.object({
  questionId: z
    .string({ required_error: 'Thiếu mã câu hỏi tự luận (questionId).' })
    .trim()
    .min(1, 'Mã câu hỏi tự luận không được để trống.'),
  earnedPoints: z
    .number({ required_error: 'Vui lòng nhập điểm chấm cho câu hỏi tự luận.' })
    .min(0, 'Điểm chấm không được âm.')
    .max(100, 'Điểm chấm không vượt quá 100.'),
  feedback: z
    .string()
    .trim()
    .max(2000, 'Nhận xét của giảng viên không vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
});
export type EssayQuestionGradeItemDto = z.input<typeof EssayQuestionGradeItemSchema>;

export const GradeExamEssaySchema = z.object({
  grades: z
    .array(EssayQuestionGradeItemSchema)
    .min(1, 'Phải cung cấp điểm chấm cho ít nhất một câu hỏi tự luận.'),
});
export type GradeExamEssayDto = z.input<typeof GradeExamEssaySchema>;

export interface ExamEssayGradingQuestionItemDto {
  questionId: string;
  topic: string;
  type: ExamQuestionType;
  stem: string;
  points: number;
  learnerAnswer: unknown;
  earnedPoints: number | null;
  feedback?: string | null;
  explanation?: string | null;
}

export interface ExamEssayGradingDetailDto {
  attemptId: string;
  sessionId: string;
  sessionTitle?: string;
  classId: string;
  classCode?: string;
  className?: string;
  learnerId: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  status: ExamAttemptStatus;
  requiresManualGrading: boolean;
  objectiveScore: number;
  essayScore: number;
  score: number;
  maxScore: number;
  submittedAt: string | null;
  essayQuestions: ExamEssayGradingQuestionItemDto[];
}

export interface ExamAttemptResultDetailDto {
  questionId: string;
  type?: ExamQuestionType;
  topic?: string;
  stem?: string;
  choices?: ExamChoiceDto[];
  matchingLeftItems?: ExamChoiceDto[];
  matchingRightOptions?: ExamChoiceDto[];
  learnerAnswer?: unknown;
  /** Chỉ trả về khi `allowReviewAnswers = true` */
  correctAnswer?: unknown;
  points: number;
  earnedPoints: number;
  /** `null` khi câu ESSAY đang chờ chấm thủ công hoặc khi `allowReviewAnswers = false` */
  correct: boolean | null;
  /** Chỉ trả về khi `allowReviewAnswers = true` */
  explanation?: string | null;
  /** Nhận xét của giảng viên đối với câu tự luận */
  feedback?: string | null;
}

export interface ExamAttemptResultDto {
  attemptId: string;
  sessionId?: string;
  sessionTitle?: string;
  classId?: string;
  classCode?: string;
  className?: string;
  courseTitle?: string;
  learnerId?: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  attemptNo?: number;
  score: number;
  objectiveScore?: number;
  essayScore?: number | null;
  maxScore: number;
  percentage: number;
  passingScorePct?: number;
  passed: boolean;
  gradeRank?: ExamGradeRank;
  status: ExamAttemptStatus | string;
  requiresManualGrading: boolean;
  allowReviewAnswers: boolean;
  violationCount: number;
  maxViolations?: number;
  startedAt?: string;
  submittedAt: string | null;
  durationSeconds?: number;
  gradedBy?: string | null;
  gradedAt?: string | null;
  /** Khi `allowReviewAnswers = false`, backend ẩn `correctAnswer` và `explanation` trong từng phần tử */
  details: ExamAttemptResultDetailDto[];
}
