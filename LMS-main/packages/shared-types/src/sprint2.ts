import { z } from 'zod';
import {
  CLASS_STATUSES,
  ClassStatus,
  COURSE_STATUSES,
  CourseStatus,
  DELIVERY_MODES,
  DeliveryMode,
  ENROLLMENT_SOURCES,
  ENROLLMENT_STATUSES,
  EnrollmentSource,
  EnrollmentStatus,
  LEARNER_COURSE_FILTER_STATUSES,
  LearnerCourseFilterStatus,
  MATERIAL_TYPES,
  MaterialType,
  PROGRAM_STATUSES,
  ProgramStatus,
  TRANSCODE_STATUSES,
  TranscodeStatus,
} from './enums';

// ============================================================================
// Enum Zod Schemas — Sprint 2 (Học liệu, Khóa học & Lớp học)
// ============================================================================

export const ProgramStatusSchema = z.enum(PROGRAM_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái chương trình không hợp lệ (chỉ chấp nhận ACTIVE, DRAFT, ARCHIVED).',
  }),
});

export const MaterialTypeSchema = z.enum(MATERIAL_TYPES, {
  errorMap: () => ({
    message:
      'Loại học liệu không hợp lệ (chỉ chấp nhận VIDEO_HLS, SCORM_12, SCORM_2004, PDF, SLIDE, ARCHIVE).',
  }),
});

export const TranscodeStatusSchema = z.enum(TRANSCODE_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái xử lý học liệu không hợp lệ (PENDING, PROCESSING, READY, FAILED).',
  }),
});

export const DeliveryModeSchema = z.enum(DELIVERY_MODES, {
  errorMap: () => ({
    message: 'Hình thức đào tạo không hợp lệ (chỉ chấp nhận ONLINE, OFFLINE, BLENDED).',
  }),
});

export const CourseStatusSchema = z.enum(COURSE_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái khóa học không hợp lệ (chỉ chấp nhận DRAFT, PUBLISHED, ARCHIVED).',
  }),
});

export const ClassStatusSchema = z.enum(CLASS_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái lớp học không hợp lệ (DRAFT, OPEN_ENROLLMENT, IN_PROGRESS, COMPLETED, CANCELLED).',
  }),
});

export const EnrollmentStatusSchema = z.enum(ENROLLMENT_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái ghi danh không hợp lệ (PENDING_APPROVAL, ACTIVE, WAITLISTED, REJECTED, DROPPED, COMPLETED).',
  }),
});

export const EnrollmentSourceSchema = z.enum(ENROLLMENT_SOURCES, {
  errorMap: () => ({
    message: 'Nguồn ghi danh không hợp lệ (SELF_REGISTERED, ASSIGNED, IMPORTED).',
  }),
});

export const LearnerCourseFilterStatusSchema = z.enum(LEARNER_COURSE_FILTER_STATUSES, {
  errorMap: () => ({
    message:
      'Bộ lọc trạng thái khóa học không hợp lệ (IN_PROGRESS, COMPLETED, OPEN_ENROLLMENT, NOT_ENROLLED, MANDATORY, OVERDUE).',
  }),
});

// ============================================================================
// 1. Chương trình & Chủ đề Đào tạo (/api/v1/planning/programs) — FR-PLN-01
// ============================================================================

export interface ProgramDto {
  id: string;
  code: string;
  name: string;
  category: string;
  programType: string;
  description: string | null;
  orgId: string | null;
  orgName?: string | null;
  status: ProgramStatus;
  courseCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export const CreateProgramSchema = z.object({
  code: z
    .string({ required_error: 'Vui lòng nhập mã chương trình đào tạo.' })
    .trim()
    .min(2, 'Mã chương trình phải có ít nhất 2 ký tự.')
    .max(64, 'Mã chương trình không được vượt quá 64 ký tự.'),
  name: z
    .string({ required_error: 'Vui lòng nhập tên chương trình đào tạo.' })
    .trim()
    .min(2, 'Tên chương trình phải có ít nhất 2 ký tự.')
    .max(255, 'Tên chương trình không được vượt quá 255 ký tự.'),
  category: z
    .string({ required_error: 'Vui lòng chọn hoặc nhập chủ đề đào tạo.' })
    .trim()
    .min(2, 'Tên chủ đề phải có ít nhất 2 ký tự.')
    .max(120, 'Tên chủ đề không được vượt quá 120 ký tự.'),
  programType: z
    .string()
    .trim()
    .min(2, 'Loại hình chương trình phải có ít nhất 2 ký tự.')
    .max(120, 'Loại hình chương trình không được vượt quá 120 ký tự.')
    .default('Bồi dưỡng'),
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả không được vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
  orgId: z.string().trim().min(1).nullable().optional(),
  status: ProgramStatusSchema.default('ACTIVE'),
});
export type CreateProgramDto = z.input<typeof CreateProgramSchema>;

export const UpdateProgramSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Mã chương trình phải có ít nhất 2 ký tự.')
    .max(64, 'Mã chương trình không được vượt quá 64 ký tự.')
    .optional(),
  name: z
    .string()
    .trim()
    .min(2, 'Tên chương trình phải có ít nhất 2 ký tự.')
    .max(255, 'Tên chương trình không được vượt quá 255 ký tự.')
    .optional(),
  category: z
    .string()
    .trim()
    .min(2, 'Tên chủ đề phải có ít nhất 2 ký tự.')
    .max(120, 'Tên chủ đề không được vượt quá 120 ký tự.')
    .optional(),
  programType: z
    .string()
    .trim()
    .min(2, 'Loại hình chương trình phải có ít nhất 2 ký tự.')
    .max(120, 'Loại hình chương trình không được vượt quá 120 ký tự.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả không được vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
  orgId: z.string().trim().min(1).nullable().optional(),
  status: ProgramStatusSchema.optional(),
});
export type UpdateProgramDto = z.input<typeof UpdateProgramSchema>;

export const ListProgramsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  category: z.string().trim().optional(),
  programType: z.string().trim().optional(),
  status: ProgramStatusSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListProgramsQueryDto = z.input<typeof ListProgramsQuerySchema>;

// ============================================================================
// 2. Thư viện Học liệu Số (/api/v1/materials) — FR-CLS
// ============================================================================

export interface MaterialDto {
  id: string;
  orgId: string;
  orgCode?: string;
  orgName?: string;
  title: string;
  description?: string | null;
  materialType: MaterialType;
  fileName?: string | null;
  mimeType?: string | null;
  storageKey: string;
  hlsManifestKey: string | null;
  scormLaunchUrl: string | null;
  durationSeconds: number | null;
  pageCount: number | null;
  fileSizeBytes: number;
  isShared: boolean;
  transcodeStatus: TranscodeStatus;
  transcodeError?: string | null;
  tags?: string[];
  metadata?: Record<string, unknown>;
  createdBy: string;
  createdByName?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export const RequestUploadUrlSchema = z.object({
  title: z
    .string({ required_error: 'Vui lòng nhập tiêu đề học liệu.' })
    .trim()
    .min(2, 'Tiêu đề học liệu phải có ít nhất 2 ký tự.')
    .max(255, 'Tiêu đề học liệu không được vượt quá 255 ký tự.'),
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả học liệu không được vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
  materialType: MaterialTypeSchema,
  fileName: z
    .string({ required_error: 'Thiếu tên tệp tải lên.' })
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
  isShared: z.boolean().default(false),
  orgId: z.string().trim().min(1).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});
export type RequestUploadUrlDto = z.input<typeof RequestUploadUrlSchema>;

export interface UploadUrlResponseDto {
  materialId: string;
  uploadUrl: string;
  storageKey: string;
  expiresInSeconds: number;
  method?: 'PUT' | 'POST';
  headers?: Record<string, string>;
  material?: MaterialDto;
}

export const FinalizeMaterialSchema = z.object({
  checksumSha256: z.string().trim().max(128).optional(),
  fileSizeBytes: z.number().int().positive().optional(),
  durationSeconds: z.number().int().min(0).nullable().optional(),
  pageCount: z.number().int().min(0).nullable().optional(),
  magicBytesHex: z.string().trim().max(64).optional(),
});
export type FinalizeMaterialDto = z.input<typeof FinalizeMaterialSchema>;

export const UpdateMaterialSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Tiêu đề học liệu phải có ít nhất 2 ký tự.')
    .max(255, 'Tiêu đề học liệu không được vượt quá 255 ký tự.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả học liệu không được vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
  isShared: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});
export type UpdateMaterialDto = z.input<typeof UpdateMaterialSchema>;

export const ListMaterialsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  materialType: MaterialTypeSchema.optional(),
  transcodeStatus: TranscodeStatusSchema.optional(),
  isShared: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  orgId: z.string().trim().optional(),
  search: z.string().trim().optional(),
});
export type ListMaterialsQueryDto = z.input<typeof ListMaterialsQuerySchema>;

// ============================================================================
// 3. Khóa học, Đề cương Chương/Bài & Điều kiện Tiên quyết (/api/v1/courses)
// ============================================================================

export interface CoursePrerequisiteDto {
  id?: string;
  courseId?: string;
  prereqCourseId: string | null;
  prereqCourseCode?: string | null;
  prereqCourseTitle?: string | null;
  prereqCompetencyId?: string | null;
  prereqCompetencyName?: string | null;
  minCompetencyLevel?: number | null;
}

export interface LessonMaterialDto {
  id?: string;
  lessonId?: string;
  materialId: string;
  sortOrder: number;
  isRequired: boolean;
  material?: Pick<
    MaterialDto,
    | 'id'
    | 'title'
    | 'materialType'
    | 'durationSeconds'
    | 'pageCount'
    | 'fileSizeBytes'
    | 'transcodeStatus'
    | 'hlsManifestKey'
    | 'scormLaunchUrl'
  >;
}

export interface LessonDto {
  id?: string;
  chapterId?: string;
  lessonOrder: number;
  title: string;
  summaryHtml?: string | null;
  durationMinutes?: number | null;
  isMandatory: boolean;
  materials: LessonMaterialDto[];
}

export interface CourseChapterDto {
  id?: string;
  courseId?: string;
  chapterOrder: number;
  title: string;
  unlockSequentially: boolean;
  lessons: LessonDto[];
}

export interface CourseDto {
  id: string;
  code: string;
  programId: string | null;
  programCode?: string | null;
  programName?: string | null;
  programCategory?: string | null;
  orgId?: string | null;
  orgName?: string | null;
  title: string;
  description: string | null;
  objectives: string[];
  coverImageUrl: string | null;
  estimatedHours: number;
  defaultDeliveryMode: DeliveryMode;
  hasCertificate: boolean;
  certValidityMonths: number | null;
  preventFastForward: boolean;
  isMandatory?: boolean;
  status: CourseStatus;
  chapterCount?: number;
  lessonCount?: number;
  openClassCount?: number;
  enrolledCount?: number;
  learnerStatus?: LearnerCourseFilterStatus;
  learnerProgressPct?: number;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CourseInstructorSummaryDto {
  id: string;
  fullName: string;
  email?: string | null;
  positionName?: string | null;
  orgName?: string | null;
  avatarUrl?: string | null;
}

export interface CourseDetailDto extends CourseDto {
  chapters: CourseChapterDto[];
  prerequisites: CoursePrerequisiteDto[];
  openClasses?: ClassDto[];
  instructors?: CourseInstructorSummaryDto[];
}

export const CoursePrerequisiteInputSchema = z
  .object({
    prereqCourseId: z.string().trim().min(1).nullable().optional(),
    prereqCompetencyId: z.string().trim().min(1).nullable().optional(),
    minCompetencyLevel: z.number().int().min(1).max(5).nullable().optional(),
  })
  .refine((p) => Boolean(p.prereqCourseId || p.prereqCompetencyId), {
    message: 'Điều kiện tiên quyết phải chỉ định khóa học hoặc năng lực tiên quyết.',
  });

export const LessonMaterialInputSchema = z.object({
  id: z.string().trim().optional(),
  materialId: z
    .string({ required_error: 'Vui lòng chọn học liệu gắn vào bài giảng.' })
    .trim()
    .min(1, 'Mã học liệu không được để trống.'),
  sortOrder: z.number().int().min(0).default(0),
  isRequired: z.boolean().default(true),
});

export const LessonInputSchema = z.object({
  id: z.string().trim().optional(),
  lessonOrder: z.number().int().min(1).default(1),
  title: z
    .string({ required_error: 'Vui lòng nhập tên bài học.' })
    .trim()
    .min(2, 'Tên bài học phải có ít nhất 2 ký tự.')
    .max(255, 'Tên bài học không được vượt quá 255 ký tự.'),
  summaryHtml: z.string().max(10000).nullable().optional(),
  durationMinutes: z.number().int().min(0).max(10000).nullable().optional(),
  isMandatory: z.boolean().default(true),
  materials: z.array(LessonMaterialInputSchema).default([]),
});

export const CourseChapterInputSchema = z.object({
  id: z.string().trim().optional(),
  chapterOrder: z.number().int().min(1).default(1),
  title: z
    .string({ required_error: 'Vui lòng nhập tên chương học.' })
    .trim()
    .min(2, 'Tên chương học phải có ít nhất 2 ký tự.')
    .max(255, 'Tên chương học không được vượt quá 255 ký tự.'),
  unlockSequentially: z.boolean().default(true),
  lessons: z.array(LessonInputSchema).default([]),
});

export const CreateCourseSchema = z.object({
  code: z
    .string({ required_error: 'Vui lòng nhập mã khóa học.' })
    .trim()
    .min(2, 'Mã khóa học phải có ít nhất 2 ký tự.')
    .max(64, 'Mã khóa học không được vượt quá 64 ký tự.'),
  programId: z.string().trim().min(1).nullable().optional(),
  orgId: z.string().trim().min(1).nullable().optional(),
  title: z
    .string({ required_error: 'Vui lòng nhập tên khóa học.' })
    .trim()
    .min(2, 'Tên khóa học phải có ít nhất 2 ký tự.')
    .max(255, 'Tên khóa học không được vượt quá 255 ký tự.'),
  description: z
    .string()
    .trim()
    .max(5000, 'Mô tả khóa học không được vượt quá 5000 ký tự.')
    .nullable()
    .optional(),
  objectives: z.array(z.string().trim().min(1).max(500)).default([]),
  coverImageUrl: z.string().trim().max(2048).nullable().optional(),
  estimatedHours: z
    .number({ required_error: 'Vui lòng nhập thời lượng dự kiến (giờ).' })
    .min(0.5, 'Thời lượng khóa học phải tối thiểu 0.5 giờ.')
    .max(1000, 'Thời lượng khóa học không hợp lệ.')
    .default(4),
  defaultDeliveryMode: DeliveryModeSchema.default('ONLINE'),
  hasCertificate: z.boolean().default(true),
  certValidityMonths: z
    .number()
    .int('Thời hạn chứng chỉ phải là số tháng nguyên.')
    .min(1, 'Thời hạn chứng chỉ tối thiểu 1 tháng.')
    .max(120, 'Thời hạn chứng chỉ tối đa 120 tháng.')
    .nullable()
    .optional(),
  preventFastForward: z.boolean().default(false),
  isMandatory: z.boolean().default(false),
  status: CourseStatusSchema.default('DRAFT'),
  chapters: z.array(CourseChapterInputSchema).optional(),
  prerequisites: z.array(CoursePrerequisiteInputSchema).optional(),
});
export type CreateCourseDto = z.input<typeof CreateCourseSchema>;

export const UpdateCourseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Mã khóa học phải có ít nhất 2 ký tự.')
    .max(64, 'Mã khóa học không được vượt quá 64 ký tự.')
    .optional(),
  programId: z.string().trim().min(1).nullable().optional(),
  orgId: z.string().trim().min(1).nullable().optional(),
  title: z
    .string()
    .trim()
    .min(2, 'Tên khóa học phải có ít nhất 2 ký tự.')
    .max(255, 'Tên khóa học không được vượt quá 255 ký tự.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(5000, 'Mô tả khóa học không được vượt quá 5000 ký tự.')
    .nullable()
    .optional(),
  objectives: z.array(z.string().trim().min(1).max(500)).optional(),
  coverImageUrl: z.string().trim().max(2048).nullable().optional(),
  estimatedHours: z
    .number()
    .min(0.5, 'Thời lượng khóa học phải tối thiểu 0.5 giờ.')
    .max(1000, 'Thời lượng khóa học không hợp lệ.')
    .optional(),
  defaultDeliveryMode: DeliveryModeSchema.optional(),
  hasCertificate: z.boolean().optional(),
  certValidityMonths: z
    .number()
    .int('Thời hạn chứng chỉ phải là số tháng nguyên.')
    .min(1, 'Thời hạn chứng chỉ tối thiểu 1 tháng.')
    .max(120, 'Thời hạn chứng chỉ tối đa 120 tháng.')
    .nullable()
    .optional(),
  preventFastForward: z.boolean().optional(),
  isMandatory: z.boolean().optional(),
  status: CourseStatusSchema.optional(),
  chapters: z.array(CourseChapterInputSchema).optional(),
  prerequisites: z.array(CoursePrerequisiteInputSchema).optional(),
});
export type UpdateCourseDto = z.input<typeof UpdateCourseSchema>;

export const ListCoursesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  programId: z.string().trim().optional(),
  deliveryMode: DeliveryModeSchema.optional(),
  status: CourseStatusSchema.optional(),
  learnerStatus: LearnerCourseFilterStatusSchema.optional(),
  hasCertificate: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  search: z.string().trim().optional(),
});
export type ListCoursesQueryDto = z.input<typeof ListCoursesQuerySchema>;

// ============================================================================
// 4. Lớp học & Tiêu chí Hoàn thành (/api/v1/classes) — FR-CLS
// ============================================================================

/**
 * Trọng số hoàn thành khóa học: tổng content + attendance + quiz + finalExam BẮT BUỘC === 100
 */
export const CompletionWeightsSchema = z
  .object({
    content: z
      .number({ required_error: 'Vui lòng nhập trọng số Nội dung học liệu.' })
      .min(0, 'Trọng số không được âm.')
      .max(100, 'Trọng số tối đa là 100%.'),
    attendance: z
      .number({ required_error: 'Vui lòng nhập trọng số Chuyên cần.' })
      .min(0, 'Trọng số không được âm.')
      .max(100, 'Trọng số tối đa là 100%.'),
    quiz: z
      .number({ required_error: 'Vui lòng nhập trọng số Kiểm tra / Bài tập.' })
      .min(0, 'Trọng số không được âm.')
      .max(100, 'Trọng số tối đa là 100%.'),
    finalExam: z
      .number({ required_error: 'Vui lòng nhập trọng số Thi cuối khóa.' })
      .min(0, 'Trọng số không được âm.')
      .max(100, 'Trọng số tối đa là 100%.'),
  })
  .refine((w) => w.content + w.attendance + w.quiz + w.finalExam === 100, {
    message:
      'Tổng trọng số tiêu chí hoàn thành (Nội dung + Chuyên cần + Kiểm tra + Thi cuối khóa) phải bằng đúng 100%.',
  });
export type CompletionWeightsDto = z.infer<typeof CompletionWeightsSchema>;

export const DEFAULT_COMPLETION_WEIGHTS: CompletionWeightsDto = {
  content: 40,
  attendance: 20,
  quiz: 10,
  finalExam: 30,
};

/**
 * Ngưỡng tối thiểu để xét hoàn thành lớp học
 */
export const CompletionThresholdsSchema = z.object({
  minContentPct: z
    .number()
    .min(0, 'Tỷ lệ hoàn thành nội dung tối thiểu không được âm.')
    .max(100, 'Tỷ lệ hoàn thành nội dung tối đa 100%.')
    .default(80),
  minAttendancePct: z
    .number()
    .min(0, 'Tỷ lệ chuyên cần tối thiểu không được âm.')
    .max(100, 'Tỷ lệ chuyên cần tối đa 100%.')
    .default(80),
  minQuizScore: z
    .number()
    .min(0, 'Điểm kiểm tra tối thiểu không được âm.')
    .max(100, 'Điểm kiểm tra tối đa 100.')
    .optional(),
  minFinalScore: z
    .number()
    .min(0, 'Điểm thi cuối khóa tối thiểu không được âm.')
    .max(100, 'Điểm thi cuối khóa tối đa 100.')
    .default(7.0),
});
export type CompletionThresholdsDto = z.input<typeof CompletionThresholdsSchema>;

export const DEFAULT_COMPLETION_THRESHOLDS: Required<
  Pick<CompletionThresholdsDto, 'minContentPct' | 'minAttendancePct' | 'minFinalScore'>
> = {
  minContentPct: 80,
  minAttendancePct: 80,
  minFinalScore: 7.0,
};

export interface ClassDto {
  id: string;
  code: string;
  courseId: string;
  courseCode?: string;
  courseTitle?: string;
  planItemId?: string | null;
  hostOrgId: string;
  hostOrgCode?: string;
  hostOrgName?: string;
  hostOrgPath?: string;
  instructorId: string | null;
  instructorName?: string | null;
  instructorEmail?: string | null;
  name: string;
  deliveryMode: DeliveryMode;
  roomLocation: string | null;
  meetingUrl?: string | null;
  startDate: string;
  endDate: string;
  registrationDeadline: string | null;
  maxLearners: number;
  allowWaitlist: boolean;
  enrollmentApprovalRequired: boolean;
  completionWeights: CompletionWeightsDto;
  completionThresholds: CompletionThresholdsDto;
  status: ClassStatus;
  enrolledCount?: number;
  activeCount?: number;
  pendingApprovalCount?: number;
  waitlistedCount?: number;
  completedCount?: number;
  myEnrollmentStatus?: EnrollmentStatus | null;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClassDetailDto extends ClassDto {
  course?: CourseDetailDto | CourseDto;
  enrollments?: ClassEnrollmentDto[];
}

export const CreateClassSchema = z
  .object({
    code: z
      .string({ required_error: 'Vui lòng nhập mã lớp học (ví dụ: AT-2026-12).' })
      .trim()
      .min(2, 'Mã lớp học phải có ít nhất 2 ký tự.')
      .max(64, 'Mã lớp học không được vượt quá 64 ký tự.'),
    courseId: z
      .string({ required_error: 'Vui lòng chọn khóa học gốc.' })
      .trim()
      .min(1, 'Vui lòng chọn khóa học gốc.'),
    planItemId: z.string().trim().min(1).nullable().optional(),
    hostOrgId: z
      .string({ required_error: 'Vui lòng chọn đơn vị chủ trì tổ chức lớp.' })
      .trim()
      .min(1, 'Vui lòng chọn đơn vị chủ trì tổ chức lớp.'),
    instructorId: z.string().trim().min(1).nullable().optional(),
    name: z
      .string({ required_error: 'Vui lòng nhập tên lớp học.' })
      .trim()
      .min(2, 'Tên lớp học phải có ít nhất 2 ký tự.')
      .max(255, 'Tên lớp học không được vượt quá 255 ký tự.'),
    deliveryMode: DeliveryModeSchema.default('ONLINE'),
    roomLocation: z.string().trim().max(255).nullable().optional(),
    meetingUrl: z.string().trim().max(2048).nullable().optional(),
    startDate: z
      .string({ required_error: 'Vui lòng chọn ngày khai giảng.' })
      .trim()
      .min(1, 'Vui lòng chọn ngày khai giảng.'),
    endDate: z
      .string({ required_error: 'Vui lòng chọn ngày kết thúc lớp học.' })
      .trim()
      .min(1, 'Vui lòng chọn ngày kết thúc lớp học.'),
    registrationDeadline: z.string().trim().nullable().optional(),
    maxLearners: z
      .number({ required_error: 'Vui lòng nhập sĩ số tối đa.' })
      .int('Sĩ số tối đa phải là số nguyên.')
      .min(1, 'Sĩ số tối đa phải từ 1 học viên trở lên.')
      .max(5000, 'Sĩ số tối đa không vượt quá 5000 học viên.')
      .default(50),
    allowWaitlist: z.boolean().default(true),
    enrollmentApprovalRequired: z.boolean().default(false),
    completionWeights: CompletionWeightsSchema.default(DEFAULT_COMPLETION_WEIGHTS),
    completionThresholds: CompletionThresholdsSchema.default(DEFAULT_COMPLETION_THRESHOLDS),
    status: ClassStatusSchema.default('DRAFT'),
  })
  .refine(
    (data) => {
      const start = Date.parse(data.startDate);
      const end = Date.parse(data.endDate);
      if (Number.isNaN(start) || Number.isNaN(end)) return true;
      return end >= start;
    },
    {
      message: 'Ngày kết thúc lớp học phải lớn hơn hoặc bằng ngày khai giảng.',
      path: ['endDate'],
    }
  );
export type CreateClassDto = z.input<typeof CreateClassSchema>;

export const UpdateClassSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, 'Mã lớp học phải có ít nhất 2 ký tự.')
      .max(64, 'Mã lớp học không được vượt quá 64 ký tự.')
      .optional(),
    planItemId: z.string().trim().min(1).nullable().optional(),
    hostOrgId: z.string().trim().min(1).optional(),
    instructorId: z.string().trim().min(1).nullable().optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Tên lớp học phải có ít nhất 2 ký tự.')
      .max(255, 'Tên lớp học không được vượt quá 255 ký tự.')
      .optional(),
    deliveryMode: DeliveryModeSchema.optional(),
    roomLocation: z.string().trim().max(255).nullable().optional(),
    meetingUrl: z.string().trim().max(2048).nullable().optional(),
    startDate: z.string().trim().min(1).optional(),
    endDate: z.string().trim().min(1).optional(),
    registrationDeadline: z.string().trim().nullable().optional(),
    maxLearners: z
      .number()
      .int('Sĩ số tối đa phải là số nguyên.')
      .min(1, 'Sĩ số tối đa phải từ 1 học viên trở lên.')
      .max(5000, 'Sĩ số tối đa không vượt quá 5000 học viên.')
      .optional(),
    allowWaitlist: z.boolean().optional(),
    enrollmentApprovalRequired: z.boolean().optional(),
    completionWeights: CompletionWeightsSchema.optional(),
    completionThresholds: CompletionThresholdsSchema.optional(),
    status: ClassStatusSchema.optional(),
  })
  .refine(
    (data) => {
      if (!data.startDate || !data.endDate) return true;
      const start = Date.parse(data.startDate);
      const end = Date.parse(data.endDate);
      if (Number.isNaN(start) || Number.isNaN(end)) return true;
      return end >= start;
    },
    {
      message: 'Ngày kết thúc lớp học phải lớn hơn hoặc bằng ngày khai giảng.',
      path: ['endDate'],
    }
  );
export type UpdateClassDto = z.input<typeof UpdateClassSchema>;

export const ListClassesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  courseId: z.string().trim().optional(),
  hostOrgId: z.string().trim().optional(),
  instructorId: z.string().trim().optional(),
  deliveryMode: DeliveryModeSchema.optional(),
  status: ClassStatusSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListClassesQueryDto = z.input<typeof ListClassesQuerySchema>;

// ============================================================================
// 5. Ghi danh Lớp học (/api/v1/classes/:id/enroll & /enrollments/*) — FR-CLS
// ============================================================================

export interface ClassEnrollmentDto {
  id: string;
  classId: string;
  classCode?: string;
  className?: string;
  learnerId: string;
  learnerUsername?: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  learnerEmail?: string | null;
  learnerOrgId?: string;
  learnerOrgName?: string;
  learnerPositionName?: string | null;
  source: EnrollmentSource;
  isMandatory: boolean;
  status: EnrollmentStatus;
  progressPct: number;
  note?: string | null;
  approvedBy: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  enrolledAt: string;
  completedAt?: string | null;
}

export const EnrollClassSchema = z.object({
  acceptWaitlist: z.boolean().default(false),
  note: z.string().trim().max(500, 'Ghi chú không được vượt quá 500 ký tự.').nullable().optional(),
});
export type EnrollClassDto = z.input<typeof EnrollClassSchema>;

export interface EnrollClassResponseDto {
  enrollment: ClassEnrollmentDto;
  waitlisted: boolean;
  pendingApproval: boolean;
  message: string;
}

export const ApproveEnrollmentsSchema = z.object({
  enrollmentIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Vui lòng chọn ít nhất 1 yêu cầu ghi danh để xử lý.'),
  decision: z.enum(['APPROVE', 'REJECT'], {
    errorMap: () => ({ message: 'Quyết định chỉ chấp nhận APPROVE hoặc REJECT.' }),
  }),
  reason: z.string().trim().max(500, 'Lý do không được vượt quá 500 ký tự.').nullable().optional(),
});
export type ApproveEnrollmentsDto = z.input<typeof ApproveEnrollmentsSchema>;

export interface ApproveEnrollmentsResponseDto {
  processedCount: number;
  approvedCount: number;
  rejectedCount: number;
  waitlistedCount?: number;
  enrollments: ClassEnrollmentDto[];
}

export const ImportEnrollmentRowSchema = z
  .object({
    learnerId: z.string().trim().optional(),
    username: z.string().trim().optional(),
    employeeCode: z.string().trim().optional(),
    email: z.string().trim().optional(),
    isMandatory: z.boolean().optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (row) => Boolean(row.learnerId || row.username || row.employeeCode || row.email),
    {
      message: 'Mỗi dòng ghi danh phải có ít nhất một định danh (learnerId, username, employeeCode hoặc email).',
    }
  );
export type ImportEnrollmentRowDto = z.input<typeof ImportEnrollmentRowSchema>;

export const ImportEnrollmentsRequestSchema = z.object({
  rows: z.array(ImportEnrollmentRowSchema).optional(),
  csvContent: z.string().optional(),
  fileBase64: z.string().optional(),
  fileName: z.string().optional(),
  isMandatory: z.boolean().default(false),
  autoApprove: z.boolean().default(true),
});
export type ImportEnrollmentsRequestDto = z.input<typeof ImportEnrollmentsRequestSchema>;

export interface ImportEnrollmentsErrorItemDto {
  row: number;
  identifier?: string;
  code?: string;
  message: string;
}

export interface ImportEnrollmentsResponseDto {
  totalRows: number;
  enrolledCount: number;
  waitlistedCount: number;
  skippedCount: number;
  failedCount: number;
  errors: ImportEnrollmentsErrorItemDto[];
  enrollments?: ClassEnrollmentDto[];
}

export const ListClassEnrollmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  status: EnrollmentStatusSchema.optional(),
  source: EnrollmentSourceSchema.optional(),
  isMandatory: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  search: z.string().trim().optional(),
});
export type ListClassEnrollmentsQueryDto = z.input<typeof ListClassEnrollmentsQuerySchema>;
