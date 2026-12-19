import { z } from 'zod';
import {
  ASSIGNMENT_SUBMISSION_STATUSES,
  AssignmentSubmissionStatus,
  ClassStatus,
  DeliveryMode,
  EnrollmentSource,
  EnrollmentStatus,
  LESSON_PROGRESS_STATUSES,
  LessonProgressStatus,
  MaterialType,
  SCHEDULE_EVENT_TYPES,
  ScheduleEventType,
  SCORM_VERSIONS,
  ScormVersion,
  TranscodeStatus,
} from './enums';

// ============================================================================
// Hằng số nghiệp vụ Sprint 3 (khớp docs/INTEGRATION_SIGNOFF_P0_4.md §2.4 & §3)
// ============================================================================

export const MANDATORY_VIDEO_COMPLETION_MIN_PCT = 95;
export const MANDATORY_VIDEO_MAX_PLAYBACK_RATE = 1.0;
export const ASSIGNMENT_MAX_FILE_SIZE_MB = 20;
export const ASSIGNMENT_MAX_FILE_SIZE_BYTES = ASSIGNMENT_MAX_FILE_SIZE_MB * 1024 * 1024;
export const ASSIGNMENT_DEFAULT_ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'] as const;

// ============================================================================
// Enum Zod Schemas — Sprint 3
// ============================================================================

export const LessonProgressStatusSchema = z.enum(LESSON_PROGRESS_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái tiến độ bài học không hợp lệ (chỉ chấp nhận NOT_STARTED, IN_PROGRESS, COMPLETED).',
  }),
});

export const AssignmentSubmissionStatusSchema = z.enum(ASSIGNMENT_SUBMISSION_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái bài nộp tự luận không hợp lệ (chỉ chấp nhận DRAFT, SUBMITTED, GRADED, RETURNED).',
  }),
});

export const ScheduleEventTypeSchema = z.enum(SCHEDULE_EVENT_TYPES, {
  errorMap: () => ({
    message:
      'Loại sự kiện lịch học không hợp lệ (chỉ chấp nhận ONLINE_LIVE, OFFLINE_CLASS, EXAM_REMINDER, ASSIGNMENT_DEADLINE).',
  }),
});

export const ScormVersionSchema = z.enum(SCORM_VERSIONS, {
  errorMap: () => ({
    message: 'Phiên bản SCORM không hợp lệ (chỉ chấp nhận SCORM_12 hoặc SCORM_2004).',
  }),
});

// ============================================================================
// 1. Lịch học & Thi (/api/v1/learning/schedule) — FR-LRN
// ============================================================================

export interface ScheduleEventDto {
  id: string;
  eventType: ScheduleEventType;
  title: string;
  description?: string | null;
  startAt: string;
  endAt: string | null;
  allDay?: boolean;
  classId?: string | null;
  classCode?: string | null;
  className?: string | null;
  courseId?: string | null;
  courseTitle?: string | null;
  assignmentId?: string | null;
  examSessionId?: string | null;
  roomLocation?: string | null;
  meetingUrl?: string | null;
  instructorName?: string | null;
  actionUrl?: string | null;
  status?: string | null;
}

export const ListScheduleQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  eventType: ScheduleEventTypeSchema.optional(),
  classId: z.string().trim().optional(),
});
export type ListScheduleQueryDto = z.input<typeof ListScheduleQuerySchema>;

// ============================================================================
// 2. Dashboards Học viên & Nghiệp vụ Đào tạo (GV/CBQL)
// ============================================================================

export interface LearnerDashboardKpisDto {
  inProgressCount: number;
  completedCount: number;
  accumulatedHours: number;
  competencyCompliancePct: number;
  averageProgressPct: number;
  upcomingExamsCount: number;
  mandatoryPendingCount?: number;
  upcomingAssignmentsCount?: number;
  upcomingEventsCount?: number;
}

export interface LearnerRecentCourseDto {
  enrollmentId: string;
  classId: string;
  classCode: string;
  className: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  coverImageUrl: string | null;
  deliveryMode: DeliveryMode;
  isMandatory: boolean;
  preventFastForward: boolean;
  progressPct: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  lastLessonId: string | null;
  lastLessonTitle: string | null;
  lastAccessedAt: string | null;
  endDate: string;
}

export interface LearnerUpcomingAssignmentDto {
  id: string;
  classId: string;
  classCode: string;
  className: string;
  courseTitle: string;
  lessonId: string | null;
  title: string;
  dueAt: string;
  submissionStatus: AssignmentSubmissionStatus | null;
  score: number | null;
  maxScore: number;
  isOverdue: boolean;
}

export interface LearnerDashboardDto {
  kpis: LearnerDashboardKpisDto;
  recentCourses: LearnerRecentCourseDto[];
  upcomingAssignments: LearnerUpcomingAssignmentDto[];
  upcomingSchedule: ScheduleEventDto[];
  generatedAt?: string;
}

export interface OpsDashboardKpisDto {
  activeClassesCount: number;
  totalLearnersCount: number;
  pendingEnrollmentsCount: number;
  pendingGradingCount: number;
  averageCompletionPct?: number;
}

export interface OpsRecentClassDto {
  id: string;
  code: string;
  name: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  hostOrgId: string;
  hostOrgName: string;
  instructorId: string | null;
  instructorName: string | null;
  deliveryMode: DeliveryMode;
  status: ClassStatus;
  startDate: string;
  endDate: string;
  enrolledCount: number;
  activeCount: number;
  maxLearners: number;
  pendingApprovalCount: number;
  pendingGradingCount: number;
  averageProgressPct: number;
}

export interface OpsPendingGradingItemDto {
  submissionId: string;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  classCode: string;
  className: string;
  enrollmentId: string;
  learnerId: string;
  learnerFullName: string;
  learnerEmployeeCode: string | null;
  learnerOrgName: string | null;
  submittedAt: string;
  dueAt: string | null;
  maxScore: number;
  status: AssignmentSubmissionStatus;
}

export interface OpsPendingEnrollmentItemDto {
  enrollmentId: string;
  classId: string;
  classCode: string;
  className: string;
  learnerId: string;
  learnerFullName: string;
  learnerEmployeeCode: string | null;
  learnerOrgName: string | null;
  source: EnrollmentSource;
  isMandatory: boolean;
  note: string | null;
  enrolledAt: string;
}

export interface OpsDashboardDto {
  kpis: OpsDashboardKpisDto;
  recentClasses: OpsRecentClassDto[];
  pendingGradingSubmissions: OpsPendingGradingItemDto[];
  pendingEnrollments: OpsPendingEnrollmentItemDto[];
  generatedAt?: string;
}

// ============================================================================
// 3. Course Player, Tiến độ Video HLS chống tua, SCORM CMI & Ghi chú bài học
// ============================================================================

export type WatchedInterval = [number, number];

export interface LessonProgressDto {
  id?: string;
  enrollmentId: string;
  lessonId: string;
  materialId: string | null;
  status: LessonProgressStatus;
  progressPct: number;
  watchedSeconds: number;
  watchedIntervals: WatchedInterval[];
  maxWatchedSecond: number;
  lastPositionSec: number;
  durationSeconds: number | null;
  isCompleted: boolean;
  completedAt: string | null;
  updatedAt: string | null;
}

export interface ScormAttemptStateDto {
  id?: string;
  enrollmentId: string;
  lessonId: string;
  materialId: string;
  scormVersion: ScormVersion;
  attemptNo: number;
  lessonStatus: string | null;
  lessonLocation: string | null;
  scoreRaw: number | null;
  suspendData: string | null;
  cmiData: Record<string, unknown>;
  updatedAt: string | null;
}

export interface LearningLessonMaterialDto {
  id: string;
  lessonId: string;
  materialId: string;
  sortOrder: number;
  isRequired: boolean;
  title: string;
  materialType: MaterialType;
  durationSeconds: number | null;
  pageCount: number | null;
  fileSizeBytes: number;
  transcodeStatus: TranscodeStatus;
  hlsManifestUrl: string | null;
  scormLaunchUrl: string | null;
  downloadUrl?: string | null;
  scormVersion?: ScormVersion | null;
  scormState?: ScormAttemptStateDto | null;
}

export interface LearningLessonDto {
  id: string;
  chapterId: string;
  lessonOrder: number;
  title: string;
  summaryHtml: string | null;
  durationMinutes: number | null;
  isMandatory: boolean;
  isUnlocked: boolean;
  lockedReason?: string | null;
  progress: LessonProgressDto;
  materials: LearningLessonMaterialDto[];
  primaryMaterialType?: MaterialType | null;
  hlsManifestUrl?: string | null;
  scormLaunchUrl?: string | null;
}

export interface LearningChapterDto {
  id: string;
  courseId: string;
  chapterOrder: number;
  title: string;
  unlockSequentially: boolean;
  isUnlocked: boolean;
  completedLessonsCount: number;
  totalLessonsCount: number;
  lessons: LearningLessonDto[];
}

export interface CourseLearningCourseInfoDto {
  id: string;
  code: string;
  title: string;
  description: string | null;
  coverImageUrl: string | null;
  estimatedHours: number;
  hasCertificate: boolean;
  preventFastForward: boolean;
  isMandatory: boolean;
}

export interface CourseLearningEnrollmentInfoDto {
  id: string;
  status: EnrollmentStatus;
  progressPct: number;
  isMandatory: boolean;
  enrolledAt: string;
  completedAt: string | null;
}

export interface CourseLearningStateDto {
  classId: string;
  classCode: string;
  className: string;
  classStatus: ClassStatus;
  deliveryMode: DeliveryMode;
  startDate: string;
  endDate: string;
  instructorName: string | null;
  course: CourseLearningCourseInfoDto;
  enrollment: CourseLearningEnrollmentInfoDto;
  preventFastForward: boolean;
  unlockSequentially: boolean;
  mandatoryVideoMinPct: number;
  mandatoryMaxPlaybackRate: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  currentLessonId: string | null;
  chapters: LearningChapterDto[];
  assignments: AssignmentSummaryDto[];
}

export const VideoHeartbeatSchema = z
  .object({
    enrollmentId: z
      .string({ required_error: 'Thiếu mã ghi danh (enrollmentId).' })
      .trim()
      .min(1, 'Mã ghi danh không được để trống.'),
    lessonId: z
      .string({ required_error: 'Thiếu mã bài học (lessonId).' })
      .trim()
      .min(1, 'Mã bài học không được để trống.'),
    materialId: z.string().trim().min(1).nullable().optional(),
    segmentStart: z
      .number({ required_error: 'Thiếu mốc bắt đầu đoạn xem (segmentStart).' })
      .min(0, 'Mốc bắt đầu đoạn xem không được âm.'),
    segmentEnd: z
      .number({ required_error: 'Thiếu mốc kết thúc đoạn xem (segmentEnd).' })
      .min(0, 'Mốc kết thúc đoạn xem không được âm.'),
    currentPosition: z
      .number({ required_error: 'Thiếu vị trí phát hiện tại (currentPosition).' })
      .min(0, 'Vị trí phát hiện tại không được âm.'),
    durationSeconds: z
      .number({ required_error: 'Thiếu tổng thời lượng video (durationSeconds).' })
      .positive('Tổng thời lượng video phải lớn hơn 0 giây.'),
    playbackRate: z
      .number({ required_error: 'Thiếu tốc độ phát (playbackRate).' })
      .positive('Tốc độ phát phải lớn hơn 0.')
      .max(4, 'Tốc độ phát không hợp lệ.')
      .default(1),
  })
  .refine((data) => data.segmentEnd >= data.segmentStart, {
    message: 'Mốc kết thúc đoạn xem (segmentEnd) phải lớn hơn hoặc bằng mốc bắt đầu (segmentStart).',
    path: ['segmentEnd'],
  });
export type VideoHeartbeatDto = z.input<typeof VideoHeartbeatSchema>;

export interface VideoHeartbeatResponseDto {
  lessonProgress: LessonProgressDto;
  enrollmentProgressPercent: number;
  unlockedNextLessonId: string | null;
  fastForwardRejected: boolean;
  allowedMaxPosition?: number;
  message?: string | null;
}

export const ScormCommitSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh không được để trống.'),
  lessonId: z
    .string({ required_error: 'Thiếu mã bài học (lessonId).' })
    .trim()
    .min(1, 'Mã bài học không được để trống.'),
  materialId: z.string().trim().min(1).nullable().optional(),
  scormVersion: ScormVersionSchema,
  cmiData: z.record(z.string(), z.unknown()).default({}),
  lessonStatus: z.string().trim().max(64).nullable().optional(),
  lessonLocation: z.string().trim().max(255).nullable().optional(),
  scoreRaw: z
    .number()
    .min(0, 'Điểm SCORM không được âm.')
    .max(100, 'Điểm SCORM tối đa là 100.')
    .nullable()
    .optional(),
  suspendData: z.string().max(65536, 'Dữ liệu suspend_data vượt quá giới hạn cho phép.').nullable().optional(),
});
export type ScormCommitDto = z.input<typeof ScormCommitSchema>;

export const ScormStateQuerySchema = ScormCommitSchema.pick({ enrollmentId: true, lessonId: true });
export type ScormStateQueryDto = z.input<typeof ScormStateQuerySchema>;

export interface ScormCommitResponseDto {
  scormAttempt: ScormAttemptStateDto;
  lessonProgress: LessonProgressDto;
  enrollmentProgressPercent: number;
  unlockedNextLessonId: string | null;
}

export const MarkLessonCompletedSchema = z.object({
  enrollmentId: z.string().trim().min(1).optional(),
  materialId: z.string().trim().min(1).nullable().optional(),
});
export type MarkLessonCompletedDto = z.input<typeof MarkLessonCompletedSchema>;

export interface MarkLessonCompletedResponseDto {
  lessonProgress: LessonProgressDto;
  enrollmentProgressPercent: number;
  unlockedNextLessonId: string | null;
}

export interface LessonNoteDto {
  id: string;
  enrollmentId: string;
  lessonId: string;
  videoTimestampSec: number | null;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export const CreateLessonNoteSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh không được để trống.'),
  lessonId: z
    .string({ required_error: 'Thiếu mã bài học (lessonId).' })
    .trim()
    .min(1, 'Mã bài học không được để trống.'),
  videoTimestampSec: z
    .number()
    .int('Mốc thời gian video phải là số giây nguyên.')
    .min(0, 'Mốc thời gian video không được âm.')
    .nullable()
    .optional(),
  content: z
    .string({ required_error: 'Vui lòng nhập nội dung ghi chú.' })
    .trim()
    .min(1, 'Nội dung ghi chú không được để trống.')
    .max(5000, 'Nội dung ghi chú không được vượt quá 5000 ký tự.'),
});
export type CreateLessonNoteDto = z.input<typeof CreateLessonNoteSchema>;

export const UpdateLessonNoteSchema = z.object({
  videoTimestampSec: z
    .number()
    .int('Mốc thời gian video phải là số giây nguyên.')
    .min(0, 'Mốc thời gian video không được âm.')
    .nullable()
    .optional(),
  content: z
    .string({ required_error: 'Vui lòng nhập nội dung ghi chú.' })
    .trim()
    .min(1, 'Nội dung ghi chú không được để trống.')
    .max(5000, 'Nội dung ghi chú không được vượt quá 5000 ký tự.'),
});
export type UpdateLessonNoteDto = z.input<typeof UpdateLessonNoteSchema>;

// ============================================================================
// 4. Bài tự luận & Chấm điểm (/api/v1/learning/assignments, /submissions)
// ============================================================================

export interface AssignmentQuestionDto {
  id: string;
  order: number;
  promptHtml: string;
  maxPoints: number;
  rubricHint?: string | null;
}

export interface AssignmentAttachmentDto {
  id?: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  downloadUrl?: string | null;
  uploadedAt?: string | null;
}

export interface AssignmentSubmissionDto {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  classId?: string;
  classCode?: string;
  className?: string;
  enrollmentId: string;
  learnerId: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  learnerOrgName?: string | null;
  answersHtml: Record<string, string>;
  contentHtml?: string | null;
  attachments: AssignmentAttachmentDto[];
  status: AssignmentSubmissionStatus;
  lastAutosavedAt: string | null;
  submittedAt: string | null;
  score: number | null;
  maxScore?: number;
  teacherFeedback: string | null;
  gradedBy: string | null;
  gradedByName?: string | null;
  gradedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignmentSummaryDto {
  id: string;
  classId: string;
  classCode?: string;
  className?: string;
  courseId?: string;
  courseTitle?: string;
  lessonId: string | null;
  lessonTitle?: string | null;
  title: string;
  descriptionHtml?: string | null;
  dueAt: string | null;
  maxScore: number;
  maxFileSizeMb: number;
  allowedExtensions: string[];
  questionCount?: number;
  mySubmission?: Pick<
    AssignmentSubmissionDto,
    'id' | 'status' | 'score' | 'submittedAt' | 'gradedAt' | 'lastAutosavedAt'
  > | null;
  submissionStats?: {
    totalEnrolled: number;
    submittedCount: number;
    gradedCount: number;
    pendingGradeCount: number;
  };
}

export interface AssignmentDto extends Omit<AssignmentSummaryDto, 'mySubmission'> {
  questions: AssignmentQuestionDto[];
  instructionsHtml?: string | null;
  mySubmission?: AssignmentSubmissionDto | null;
  createdAt?: string;
  updatedAt?: string;
}

export const AssignmentAttachmentInputSchema = z.object({
  id: z.string().trim().optional(),
  storageKey: z
    .string({ required_error: 'Thiếu đường dẫn lưu trữ tệp (storageKey).' })
    .trim()
    .min(1, 'storageKey không được để trống.')
    .max(512),
  fileName: z
    .string({ required_error: 'Thiếu tên tệp đính kèm.' })
    .trim()
    .min(1, 'Tên tệp không được để trống.')
    .max(255),
  mimeType: z
    .string({ required_error: 'Thiếu định dạng MIME của tệp.' })
    .trim()
    .min(1)
    .max(150),
  fileSizeBytes: z
    .number({ required_error: 'Thiếu dung lượng tệp.' })
    .int('Dung lượng tệp phải là số nguyên (byte).')
    .positive('Dung lượng tệp phải lớn hơn 0 byte.'),
});

export const SaveAssignmentDraftSchema = z.object({
  enrollmentId: z.string().trim().min(1).optional(),
  answersHtml: z.record(z.string(), z.string().max(100000)).optional(),
  contentHtml: z.string().max(200000).nullable().optional(),
  attachments: z.array(AssignmentAttachmentInputSchema).max(10).optional(),
});
export type SaveAssignmentDraftDto = z.input<typeof SaveAssignmentDraftSchema>;

export const SubmitAssignmentSchema = z.object({
  enrollmentId: z.string().trim().min(1).optional(),
  answersHtml: z.record(z.string(), z.string().max(100000)).optional(),
  contentHtml: z.string().max(200000).nullable().optional(),
  attachments: z.array(AssignmentAttachmentInputSchema).max(10).optional(),
  confirmSubmit: z.boolean().default(true),
});
export type SubmitAssignmentDto = z.input<typeof SubmitAssignmentSchema>;

export const GradeAssignmentSchema = z.object({
  score: z
    .number({ required_error: 'Vui lòng nhập điểm chấm bài tự luận.' })
    .min(0, 'Điểm chấm không được âm.')
    .max(100, 'Điểm chấm không được vượt quá 100.'),
  teacherFeedback: z
    .string()
    .trim()
    .max(5000, 'Nhận xét của giảng viên không được vượt quá 5000 ký tự.')
    .nullable()
    .optional(),
  returnForRevision: z.boolean().default(false),
});
export type GradeAssignmentDto = z.input<typeof GradeAssignmentSchema>;

export const RequestAssignmentUploadUrlSchema = z.object({
  fileName: z
    .string({ required_error: 'Thiếu tên tệp đính kèm.' })
    .trim()
    .min(1, 'Tên tệp không được để trống.')
    .max(255, 'Tên tệp quá dài.'),
  mimeType: z
    .string({ required_error: 'Thiếu định dạng MIME của tệp.' })
    .trim()
    .min(1, 'Định dạng MIME không được để trống.')
    .max(150),
  fileSizeBytes: z
    .number({ required_error: 'Thiếu dung lượng tệp.' })
    .int('Dung lượng tệp phải là số nguyên (byte).')
    .positive('Dung lượng tệp phải lớn hơn 0 byte.'),
});
export type RequestAssignmentUploadUrlDto = z.input<typeof RequestAssignmentUploadUrlSchema>;

export interface AssignmentUploadUrlResponseDto {
  uploadUrl: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  expiresInSeconds: number;
  method?: 'PUT' | 'POST';
  headers?: Record<string, string>;
}

export const ListAssignmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  classId: z.string().trim().optional(),
  courseId: z.string().trim().optional(),
  status: AssignmentSubmissionStatusSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListAssignmentsQueryDto = z.input<typeof ListAssignmentsQuerySchema>;

export const ListAssignmentSubmissionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  status: AssignmentSubmissionStatusSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListAssignmentSubmissionsQueryDto = z.input<
  typeof ListAssignmentSubmissionsQuerySchema
>;
