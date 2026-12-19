import { z } from 'zod';
import {
  ANNUAL_PLAN_ITEM_STATUSES,
  type AnnualPlanItemStatus,
  ANNUAL_PLAN_STATUSES,
  type AnnualPlanStatus,
  ATTENDANCE_METHODS,
  type AttendanceMethod,
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
  COMPETENCY_GROUPS,
  type CompetencyGroup,
  COST_CATEGORIES,
  type CostCategory,
  FEEDBACK_RELEVANCE_LEVELS,
  type FeedbackRelevanceLevel,
  INSTRUCTOR_TYPES,
  type InstructorType,
  NEED_REQUEST_STATUSES,
  type NeedRequestStatus,
  NEED_SURVEY_QUESTION_TYPES,
  type NeedSurveyQuestionType,
  NEED_SURVEY_STATUSES,
  type NeedSurveyStatus,
  PLAN_QUARTERS,
  type PlanQuarter,
  type RoleCode,
} from './enums';
import {
  type ReportDeliveryModeBreakdownDto,
  type ReportUnitSummaryItemDto,
} from './sprint5';

// ============================================================================
// Enum Zod Schemas — Phase 2
// ============================================================================

export const CompetencyGroupSchema = z.enum(COMPETENCY_GROUPS, {
  errorMap: () => ({
    message:
      'Nhóm năng lực không hợp lệ (chỉ chấp nhận CHUYEN_MON, KY_NANG_MEM, BAT_BUOC).',
  }),
});

export const AnnualPlanStatusSchema = z.enum(ANNUAL_PLAN_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái kế hoạch đào tạo năm không hợp lệ (DRAFT, PENDING_APPROVAL, APPROVED, REJECTED).',
  }),
});

export const AnnualPlanItemStatusSchema = z.enum(ANNUAL_PLAN_ITEM_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái dòng kế hoạch không hợp lệ (NOT_STARTED, IN_PROGRESS, ON_TRACK, DELAYED, COMPLETED).',
  }),
});

export const PlanQuarterSchema = z.enum(PLAN_QUARTERS, {
  errorMap: () => ({
    message: 'Quý kế hoạch không hợp lệ (chỉ chấp nhận Q1, Q2, Q3, Q4).',
  }),
});

export const NeedSurveyStatusSchema = z.enum(NEED_SURVEY_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái đợt khảo sát nhu cầu không hợp lệ (DRAFT, OPEN, CLOSED).',
  }),
});

export const NeedSurveyQuestionTypeSchema = z.enum(NEED_SURVEY_QUESTION_TYPES, {
  errorMap: () => ({
    message:
      'Loại câu hỏi khảo sát nhu cầu không hợp lệ (SINGLE_CHOICE, MULTIPLE_CHOICE, NUMBER, TEXT).',
  }),
});

export const NeedRequestStatusSchema = z.enum(NEED_REQUEST_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái đề xuất mở lớp không hợp lệ (PENDING, APPROVED, REJECTED).',
  }),
});

export const InstructorTypeSchema = z.enum(INSTRUCTOR_TYPES, {
  errorMap: () => ({
    message: 'Phân loại giảng viên không hợp lệ (chỉ chấp nhận INTERNAL, VISITING).',
  }),
});

export const CostCategorySchema = z.enum(COST_CATEGORIES, {
  errorMap: () => ({
    message:
      'Khoản mục chi phí không hợp lệ (chỉ chấp nhận INSTRUCTOR, MATERIAL_EQUIP, VENUE_OTHER).',
  }),
});

export const AttendanceStatusSchema = z.enum(ATTENDANCE_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái điểm danh không hợp lệ (chỉ chấp nhận PRESENT, LATE, ABSENT, EXCUSED).',
  }),
});

export const AttendanceMethodSchema = z.enum(ATTENDANCE_METHODS, {
  errorMap: () => ({
    message: 'Phương thức điểm danh không hợp lệ (chỉ chấp nhận QR, MANUAL).',
  }),
});

export const FeedbackRelevanceLevelSchema = z.enum(FEEDBACK_RELEVANCE_LEVELS, {
  errorMap: () => ({
    message: 'Mức độ phù hợp công việc không hợp lệ (chỉ chấp nhận HIGH, MEDIUM, LOW).',
  }),
});

// ============================================================================
// 1. Khung Năng lực & Lộ trình Chức danh (/planning/competencies, /competency-frameworks)
//    Tham chiếu: docs/API.md §2.3, docs/DATABASE.md §2.2 (FR-PLN-02)
// ============================================================================

export interface CompetencyDto {
  id: string;
  code: string;
  name: string;
  groupType: CompetencyGroup;
  description: string | null;
  maxLevel: number;
  mappedPositionCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export const CreateCompetencySchema = z.object({
  code: z
    .string({ required_error: 'Vui lòng nhập mã năng lực (ví dụ: NL-ATLD-01).' })
    .trim()
    .min(2, 'Mã năng lực phải có ít nhất 2 ký tự.')
    .max(64, 'Mã năng lực không vượt quá 64 ký tự.'),
  name: z
    .string({ required_error: 'Vui lòng nhập tên năng lực.' })
    .trim()
    .min(2, 'Tên năng lực phải có ít nhất 2 ký tự.')
    .max(255, 'Tên năng lực không vượt quá 255 ký tự.'),
  groupType: CompetencyGroupSchema,
  description: z
    .string()
    .trim()
    .max(2000, 'Mô tả năng lực không vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
  maxLevel: z
    .number()
    .int('Cấp độ tối đa phải là số nguyên.')
    .min(1, 'Cấp độ tối đa tối thiểu là 1.')
    .max(5, 'Cấp độ tối đa không vượt quá 5.')
    .default(5),
});
export type CreateCompetencyDto = z.input<typeof CreateCompetencySchema>;

export const ListCompetenciesQuerySchema = z.object({
  groupType: CompetencyGroupSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListCompetenciesQueryDto = z.input<typeof ListCompetenciesQuerySchema>;

export interface CompetencyCourseStepDto {
  courseId: string;
  courseCode?: string | null;
  courseTitle?: string | null;
  estimatedHours?: number | null;
  stepOrder: number;
  isCompletedByLearner?: boolean;
  learnerProgressPct?: number | null;
}

export interface PositionCompetencyItemDto {
  id?: string;
  positionId: string;
  competencyId: string;
  competencyCode: string;
  competencyName: string;
  groupType: CompetencyGroup;
  description?: string | null;
  maxLevel: number;
  requiredLevel: number;
  isMandatory: boolean;
  sortOrder: number;
  courses: CompetencyCourseStepDto[];
  /** Thông tin mức độ đáp ứng của học viên khi truy vấn theo HV / learnerId */
  achievedLevel?: number | null;
  isMet?: boolean;
  learnerCompletionPct?: number | null;
}

export interface PositionCompetencyFrameworkDto {
  positionId: string;
  positionCode: string;
  positionName: string;
  groupName: string | null;
  totalCompetencies: number;
  mandatoryCompetencies: number;
  mappedCoursesCount: number;
  items: PositionCompetencyItemDto[];
  /** Tỷ lệ % đạt chuẩn khung năng lực chức danh nếu truy vấn cho học viên (HV / learnerId) */
  learnerId?: string | null;
  learnerFullName?: string | null;
  achievedCompetenciesCount?: number | null;
  readinessPct?: number | null;
  mandatoryReadinessPct?: number | null;
}

export const UpsertPositionCompetencyCourseInputSchema = z.object({
  courseId: z
    .string({ required_error: 'Vui lòng chọn khóa học ánh xạ.' })
    .trim()
    .min(1, 'Mã khóa học không được để trống.'),
  stepOrder: z.number().int().min(1).max(100).default(1),
});
export type UpsertPositionCompetencyCourseInputDto = z.input<
  typeof UpsertPositionCompetencyCourseInputSchema
>;

export const UpsertPositionCompetencyItemInputSchema = z.object({
  competencyId: z
    .string({ required_error: 'Vui lòng chọn năng lực từ từ điển năng lực.' })
    .trim()
    .min(1, 'Mã năng lực không được để trống.'),
  requiredLevel: z
    .number({ required_error: 'Vui lòng chọn cấp độ năng lực yêu cầu (1–5).' })
    .int('Cấp độ yêu cầu phải là số nguyên từ 1 đến 5.')
    .min(1, 'Cấp độ yêu cầu tối thiểu là 1.')
    .max(5, 'Cấp độ yêu cầu tối đa là 5.'),
  isMandatory: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(500).default(1),
  courses: z.array(UpsertPositionCompetencyCourseInputSchema).max(50).optional(),
  courseIds: z.array(z.string().trim().min(1)).max(50).optional(),
});
export type UpsertPositionCompetencyItemInputDto = z.input<
  typeof UpsertPositionCompetencyItemInputSchema
>;

export const UpsertPositionCompetenciesSchema = z.object({
  items: z
    .array(UpsertPositionCompetencyItemInputSchema)
    .max(100, 'Một chức danh không gắn quá 100 năng lực.'),
});
export type UpsertPositionCompetenciesDto = z.input<typeof UpsertPositionCompetenciesSchema>;

export const ListCompetencyFrameworksQuerySchema = z.object({
  positionId: z.string().trim().optional(),
  learnerId: z.string().trim().optional(),
  groupType: CompetencyGroupSchema.optional(),
  search: z.string().trim().optional(),
});
export type ListCompetencyFrameworksQueryDto = z.input<
  typeof ListCompetencyFrameworksQuerySchema
>;

// ============================================================================
// 2. Khảo sát Nhu cầu Đào tạo 42+ Đơn vị & Đề xuất Mở lớp (/planning/need-surveys, /need-requests)
//    Tham chiếu: docs/API.md §2.3, docs/DATABASE.md §2.2 (FR-PLN-03, FR-PLN-04)
// ============================================================================

export interface NeedSurveyQuestionDto {
  id: string;
  questionOrder?: number;
  prompt: string;
  type: NeedSurveyQuestionType;
  required: boolean;
  options?: string[];
  placeholder?: string | null;
}

export interface NeedSurveyAnswerItemDto {
  questionId: string;
  value: string | number | string[] | null;
  note?: string | null;
}

export interface NeedSurveyProposedTopicDto {
  programId?: string | null;
  topicName: string;
  expectedLearners: number;
  preferredQuarter?: PlanQuarter | null;
  note?: string | null;
}

export interface NeedSurveyResponseDto {
  id: string;
  surveyId: string;
  orgId: string;
  orgCode?: string | null;
  orgName?: string | null;
  submittedBy: string;
  submittedByName?: string | null;
  answers: NeedSurveyAnswerItemDto[] | Record<string, unknown>;
  proposedTopics?: NeedSurveyProposedTopicDto[];
  note?: string | null;
  submittedAt: string;
}

export interface NeedSurveyDto {
  id: string;
  title: string;
  description: string | null;
  surveyYear?: number | null;
  questions: NeedSurveyQuestionDto[];
  targetOrgIds: string[];
  targetOrgCount: number;
  respondedOrgCount: number;
  responseRatePct: number;
  deadline: string;
  status: NeedSurveyStatus;
  hasMyOrgResponded?: boolean;
  myOrgResponse?: NeedSurveyResponseDto | null;
  responses?: NeedSurveyResponseDto[];
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export const NeedSurveyQuestionInputSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  questionOrder: z.number().int().min(1).max(200).optional(),
  prompt: z
    .string({ required_error: 'Vui lòng nhập nội dung câu hỏi khảo sát.' })
    .trim()
    .min(3, 'Nội dung câu hỏi khảo sát phải có ít nhất 3 ký tự.')
    .max(1000, 'Nội dung câu hỏi khảo sát không vượt quá 1000 ký tự.'),
  type: NeedSurveyQuestionTypeSchema.default('TEXT'),
  required: z.boolean().default(true),
  options: z.array(z.string().trim().min(1).max(255)).max(30).optional(),
  placeholder: z.string().trim().max(255).nullable().optional(),
});

export const CreateNeedSurveySchema = z.object({
  title: z
    .string({ required_error: 'Vui lòng nhập tiêu đề đợt khảo sát nhu cầu đào tạo.' })
    .trim()
    .min(3, 'Tiêu đề đợt khảo sát phải có ít nhất 3 ký tự.')
    .max(255, 'Tiêu đề đợt khảo sát không vượt quá 255 ký tự.'),
  description: z
    .string()
    .trim()
    .max(3000, 'Mô tả đợt khảo sát không vượt quá 3000 ký tự.')
    .nullable()
    .optional(),
  surveyYear: z.number().int().min(2020).max(2100).nullable().optional(),
  questions: z
    .array(NeedSurveyQuestionInputSchema)
    .min(1, 'Bộ khảo sát nhu cầu phải có ít nhất 1 câu hỏi.')
    .max(50, 'Tối đa 50 câu hỏi trong một bộ khảo sát.'),
  targetOrgIds: z.array(z.string().trim().min(1)).max(200).default([]),
  deadline: z
    .string({ required_error: 'Vui lòng chọn thời hạn gửi phản hồi khảo sát.' })
    .trim()
    .min(1, 'Thời hạn gửi phản hồi không được để trống.'),
  status: NeedSurveyStatusSchema.default('OPEN'),
});
export type CreateNeedSurveyDto = z.input<typeof CreateNeedSurveySchema>;

export const NeedSurveyAnswerItemSchema = z.object({
  questionId: z
    .string({ required_error: 'Thiếu mã câu hỏi khảo sát (questionId).' })
    .trim()
    .min(1, 'Mã câu hỏi khảo sát không được để trống.'),
  value: z.union([z.string(), z.number(), z.array(z.string()), z.null()]),
  note: z.string().trim().max(1000).nullable().optional(),
});

export const NeedSurveyProposedTopicSchema = z.object({
  programId: z.string().trim().min(1).nullable().optional(),
  topicName: z
    .string({ required_error: 'Vui lòng nhập tên chuyên đề đề xuất.' })
    .trim()
    .min(2, 'Tên chuyên đề đề xuất phải có ít nhất 2 ký tự.')
    .max(255, 'Tên chuyên đề đề xuất không vượt quá 255 ký tự.'),
  expectedLearners: z
    .number({ required_error: 'Vui lòng nhập số lượng học viên dự kiến.' })
    .int('Số lượng học viên dự kiến phải là số nguyên.')
    .min(1, 'Số lượng học viên dự kiến tối thiểu là 1.')
    .max(10000, 'Số lượng học viên dự kiến không vượt quá 10.000.'),
  preferredQuarter: PlanQuarterSchema.nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});

export const SubmitNeedSurveyResponseSchema = z.object({
  orgId: z.string().trim().min(1).optional(),
  answers: z.union([
    z
      .array(NeedSurveyAnswerItemSchema)
      .min(1, 'Vui lòng trả lời ít nhất 1 câu hỏi trong phiếu khảo sát.'),
    z.record(z.string(), z.unknown()),
  ]),
  proposedTopics: z.array(NeedSurveyProposedTopicSchema).max(50).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});
export type SubmitNeedSurveyResponseDto = z.input<typeof SubmitNeedSurveyResponseSchema>;

export const ListNeedSurveysQuerySchema = z.object({
  status: NeedSurveyStatusSchema.optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListNeedSurveysQueryDto = z.input<typeof ListNeedSurveysQuerySchema>;

export interface TrainingNeedRequestDto {
  id: string;
  orgId: string;
  orgCode?: string | null;
  orgName?: string | null;
  programId?: string | null;
  programCode?: string | null;
  programName?: string | null;
  topicName: string;
  expectedLearners: number;
  preferredQuarter: PlanQuarter;
  estimatedBudget?: number | null;
  reason?: string | null;
  status: NeedRequestStatus;
  requestedBy?: string | null;
  requestedByName?: string | null;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  decisionNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export const CreateTrainingNeedRequestSchema = z.object({
  orgId: z.string().trim().min(1).optional(),
  programId: z.string().trim().min(1).nullable().optional(),
  topicName: z
    .string({ required_error: 'Vui lòng nhập tên chuyên đề / lớp học đề xuất.' })
    .trim()
    .min(2, 'Tên chuyên đề đề xuất phải có ít nhất 2 ký tự.')
    .max(255, 'Tên chuyên đề đề xuất không vượt quá 255 ký tự.'),
  expectedLearners: z
    .number({ required_error: 'Vui lòng nhập số lượng học viên dự kiến.' })
    .int('Số lượng học viên dự kiến phải là số nguyên.')
    .min(1, 'Số lượng học viên dự kiến phải từ 1 trở lên.')
    .max(10000, 'Số lượng học viên dự kiến không vượt quá 10.000.'),
  preferredQuarter: PlanQuarterSchema.default('Q2'),
  estimatedBudget: z
    .number()
    .min(0, 'Kinh phí dự kiến không được âm.')
    .max(100_000_000_000)
    .nullable()
    .optional(),
  reason: z
    .string()
    .trim()
    .max(2000, 'Lý do đề xuất mở lớp không vượt quá 2000 ký tự.')
    .nullable()
    .optional(),
});
export type CreateTrainingNeedRequestDto = z.input<typeof CreateTrainingNeedRequestSchema>;

export const DecideTrainingNeedRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED'], {
    errorMap: () => ({
      message: 'Quyết định xét duyệt đề xuất chỉ chấp nhận APPROVED hoặc REJECTED.',
    }),
  }),
  note: z
    .string()
    .trim()
    .max(1500, 'Ghi chú xét duyệt không vượt quá 1500 ký tự.')
    .nullable()
    .optional(),
  planId: z.string().trim().min(1).nullable().optional(),
});
export type DecideTrainingNeedRequestDto = z.input<typeof DecideTrainingNeedRequestSchema>;

export const ListNeedRequestsQuerySchema = z.object({
  status: NeedRequestStatusSchema.optional(),
  orgId: z.string().trim().optional(),
  preferredQuarter: PlanQuarterSchema.optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListNeedRequestsQueryDto = z.input<typeof ListNeedRequestsQuerySchema>;

// ============================================================================
// 3. Kế hoạch Đào tạo Năm, Quản lý Chi phí & Giảng viên (/planning/annual-plans, /costs, /instructors)
//    Tham chiếu: docs/API.md §2.3, docs/DATABASE.md §2.2 (FR-PLN-04..06)
// ============================================================================

export interface AnnualPlanItemDto {
  id: string;
  planId: string;
  programId: string;
  programCode?: string | null;
  programName?: string | null;
  programCategory?: string | null;
  orgId: string | null;
  orgCode?: string | null;
  orgName?: string | null;
  quarter: PlanQuarter;
  plannedClasses: number;
  actualClasses?: number;
  plannedLearners?: number | null;
  actualLearners?: number;
  allocatedBudget: number;
  actualCost?: number;
  status: AnnualPlanItemStatus | string;
  note?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AnnualPlanDto {
  id: string;
  year: number;
  title?: string | null;
  totalBudget: number;
  allocatedBudgetTotal?: number;
  actualCostTotal?: number;
  disbursementRatePct?: number;
  totalPlannedClasses?: number;
  totalActualClasses?: number;
  status: AnnualPlanStatus;
  note?: string | null;
  approvedBy: string | null;
  approvedByName?: string | null;
  approvedAt: string | null;
  items: AnnualPlanItemDto[];
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const UpsertAnnualPlanItemSchema = z.object({
  id: z.string().trim().min(1).optional(),
  programId: z
    .string({ required_error: 'Vui lòng chọn chương trình đào tạo.' })
    .trim()
    .min(1, 'Mã chương trình đào tạo không được để trống.'),
  orgId: z.string().trim().min(1).nullable().optional(),
  quarter: PlanQuarterSchema,
  plannedClasses: z
    .number({ required_error: 'Vui lòng nhập chỉ tiêu số lớp kế hoạch.' })
    .int('Số lớp kế hoạch phải là số nguyên.')
    .min(1, 'Số lớp kế hoạch tối thiểu là 1.')
    .max(2000, 'Số lớp kế hoạch không vượt quá 2000.'),
  plannedLearners: z
    .number()
    .int('Số lượt học viên kế hoạch phải là số nguyên.')
    .min(0)
    .max(200000)
    .nullable()
    .optional(),
  allocatedBudget: z
    .number({ required_error: 'Vui lòng nhập ngân sách phân bổ (VNĐ).' })
    .min(0, 'Ngân sách phân bổ không được âm.')
    .max(500_000_000_000, 'Ngân sách phân bổ vượt quá ngưỡng cho phép.'),
  status: AnnualPlanItemStatusSchema.default('NOT_STARTED'),
  note: z.string().trim().max(1000).nullable().optional(),
});
export type UpsertAnnualPlanItemDto = z.input<typeof UpsertAnnualPlanItemSchema>;

export const CreateAnnualPlanSchema = z.object({
  year: z
    .number({ required_error: 'Vui lòng nhập năm kế hoạch đào tạo (ví dụ: 2026).' })
    .int('Năm kế hoạch phải là số nguyên.')
    .min(2020, 'Năm kế hoạch không hợp lệ.')
    .max(2100, 'Năm kế hoạch không hợp lệ.'),
  title: z
    .string()
    .trim()
    .max(255, 'Tiêu đề kế hoạch năm không vượt quá 255 ký tự.')
    .nullable()
    .optional(),
  totalBudget: z
    .number({ required_error: 'Vui lòng nhập tổng ngân sách kế hoạch năm (VNĐ).' })
    .min(0, 'Tổng ngân sách kế hoạch năm không được âm.')
    .max(1_000_000_000_000, 'Tổng ngân sách vượt quá giới hạn hệ thống.'),
  status: AnnualPlanStatusSchema.default('DRAFT'),
  note: z.string().trim().max(2000).nullable().optional(),
  items: z.array(UpsertAnnualPlanItemSchema).max(500).optional(),
});
export type CreateAnnualPlanDto = z.input<typeof CreateAnnualPlanSchema>;

export const ApproveAnnualPlanSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT']).default('APPROVE'),
  note: z
    .string()
    .trim()
    .max(1500, 'Ý kiến phê duyệt kế hoạch năm không vượt quá 1500 ký tự.')
    .nullable()
    .optional(),
});
export type ApproveAnnualPlanDto = z.input<typeof ApproveAnnualPlanSchema>;

export const ListAnnualPlansQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  status: AnnualPlanStatusSchema.optional(),
});
export type ListAnnualPlansQueryDto = z.input<typeof ListAnnualPlansQuerySchema>;

export interface ClassCostDto {
  id: string;
  classId: string;
  classCode?: string | null;
  className?: string | null;
  courseTitle?: string | null;
  hostOrgId?: string | null;
  hostOrgCode?: string | null;
  hostOrgName?: string | null;
  costCategory: CostCategory;
  amount: number;
  note: string | null;
  recordedBy: string | null;
  recordedByName?: string | null;
  recordedAt: string;
}

export const CreateClassCostSchema = z.object({
  classId: z
    .string({ required_error: 'Vui lòng chọn lớp học phát sinh chi phí.' })
    .trim()
    .min(1, 'Mã lớp học không được để trống.'),
  costCategory: CostCategorySchema,
  amount: z
    .number({ required_error: 'Vui lòng nhập số tiền chi phí (VNĐ).' })
    .positive('Số tiền chi phí phải lớn hơn 0 VNĐ.')
    .max(100_000_000_000, 'Số tiền chi phí vượt quá giới hạn cho phép.'),
  note: z
    .string()
    .trim()
    .max(1000, 'Diễn giải khoản chi không vượt quá 1000 ký tự.')
    .nullable()
    .optional(),
  recordedAt: z.string().trim().optional(),
});
export type CreateClassCostDto = z.input<typeof CreateClassCostSchema>;

export interface CostCategoryBreakdownDto {
  costCategory: CostCategory;
  label: string;
  amount: number;
  percentage: number;
  itemCount: number;
}

export interface CostSummaryDto {
  year: number | null;
  totalAnnualBudget: number;
  totalAllocatedBudget: number;
  totalActualCost: number;
  disbursementRatePct: number;
  remainingBudget: number;
  avgCostPerLearner: number;
  avgCostPerTrainingHour: number;
  byCategory: CostCategoryBreakdownDto[];
  items: ClassCostDto[];
}

export const ListTrainingCostsQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  classId: z.string().trim().optional(),
  orgId: z.string().trim().optional(),
  costCategory: CostCategorySchema.optional(),
  quarter: PlanQuarterSchema.optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListTrainingCostsQueryDto = z.input<typeof ListTrainingCostsQuerySchema>;

export interface InstructorProfileDto {
  userId: string;
  employeeCode?: string | null;
  username?: string;
  fullName: string;
  email: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  orgId?: string | null;
  orgCode?: string | null;
  orgName?: string | null;
  positionName?: string | null;
  instructorType: InstructorType;
  specialty: string;
  bio: string | null;
  hourlyRate: number;
  avgRating: number | null;
  totalClassesTaught?: number;
  activeClassesCount?: number;
  totalLearnersTaught?: number;
  upcomingSessionsCount?: number;
  updatedAt?: string;
}

export const UpsertInstructorProfileSchema = z.object({
  userId: z
    .string({ required_error: 'Vui lòng chọn tài khoản giảng viên.' })
    .trim()
    .min(1, 'Mã người dùng giảng viên không được để trống.'),
  instructorType: InstructorTypeSchema.default('INTERNAL'),
  specialty: z
    .string({ required_error: 'Vui lòng nhập lĩnh vực chuyên môn giảng dạy.' })
    .trim()
    .min(2, 'Lĩnh vực chuyên môn phải có ít nhất 2 ký tự.')
    .max(255, 'Lĩnh vực chuyên môn không vượt quá 255 ký tự.'),
  bio: z
    .string()
    .trim()
    .max(3000, 'Tiểu sử / kinh nghiệm giảng viên không vượt quá 3000 ký tự.')
    .nullable()
    .optional(),
  hourlyRate: z
    .number({ required_error: 'Vui lòng nhập định mức thù lao theo giờ (VNĐ).' })
    .min(0, 'Định mức thù lao theo giờ không được âm.')
    .max(100_000_000, 'Định mức thù lao theo giờ vượt quá ngưỡng hợp lệ.')
    .default(0),
});
export type UpsertInstructorProfileDto = z.input<typeof UpsertInstructorProfileSchema>;

export const ListInstructorsQuerySchema = z.object({
  instructorType: InstructorTypeSchema.optional(),
  orgId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListInstructorsQueryDto = z.input<typeof ListInstructorsQuerySchema>;

// ============================================================================
// 4. Điểm danh Mã QR Động & Điểm danh Thủ công (/classes/:id/attendance-sessions, /attendance/*)
//    Tham chiếu: docs/API.md §2.4, docs/DATABASE.md §2.3 (FR-CLS-04)
// ============================================================================

export interface AttendanceRecordDto {
  id: string;
  sessionId: string;
  enrollmentId: string;
  learnerId?: string;
  learnerFullName?: string;
  learnerEmployeeCode?: string | null;
  orgId?: string | null;
  orgName?: string | null;
  status: AttendanceStatus;
  checkinMethod: AttendanceMethod;
  checkedAt: string | null;
  note?: string | null;
}

export interface AttendanceSessionDto {
  id: string;
  classId: string;
  classCode?: string | null;
  className?: string | null;
  sessionTitle: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  qrPayload: string | null;
  qrExpiresAt: string | null;
  isQrActive: boolean;
  totalEnrolledCount?: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount?: number;
  records?: AttendanceRecordDto[];
  createdBy?: string | null;
  createdAt?: string;
}

export const CreateAttendanceSessionSchema = z.object({
  sessionTitle: z
    .string({ required_error: 'Vui lòng nhập tiêu đề buổi học điểm danh.' })
    .trim()
    .min(2, 'Tiêu đề buổi học phải có ít nhất 2 ký tự.')
    .max(255, 'Tiêu đề buổi học không vượt quá 255 ký tự.'),
  sessionDate: z
    .string({ required_error: 'Vui lòng chọn ngày diễn ra buổi học.' })
    .trim()
    .min(1, 'Ngày diễn ra buổi học không được để trống.'),
  startTime: z
    .string({ required_error: 'Vui lòng nhập giờ bắt đầu buổi học (HH:mm).' })
    .trim()
    .min(1, 'Giờ bắt đầu buổi học không được để trống.'),
  endTime: z
    .string({ required_error: 'Vui lòng nhập giờ kết thúc buổi học (HH:mm).' })
    .trim()
    .min(1, 'Giờ kết thúc buổi học không được để trống.'),
  qrTtlMinutes: z
    .number()
    .int('Thời hạn hiệu lực mã QR phải là số phút nguyên.')
    .min(1, 'Thời hạn mã QR tối thiểu 1 phút.')
    .max(180, 'Thời hạn mã QR tối đa 180 phút.')
    .default(15),
});
export type CreateAttendanceSessionDto = z.input<typeof CreateAttendanceSessionSchema>;

export const RefreshAttendanceQrSchema = z.object({
  qrTtlMinutes: z
    .number()
    .int('Thời hạn hiệu lực mã QR phải là số phút nguyên.')
    .min(1, 'Thời hạn mã QR tối thiểu 1 phút.')
    .max(180, 'Thời hạn mã QR tối đa 180 phút.')
    .default(15),
});
export type RefreshAttendanceQrDto = z.input<typeof RefreshAttendanceQrSchema>;

export const QrCheckinSchema = z.object({
  qrToken: z
    .string({ required_error: 'Vui lòng quét hoặc nhập mã QR điểm danh.' })
    .trim()
    .min(6, 'Mã QR điểm danh không hợp lệ.')
    .max(2048, 'Mã QR điểm danh vượt quá độ dài cho phép.'),
});
export type QrCheckinDto = z.input<typeof QrCheckinSchema>;

export interface QrCheckinResponseDto extends AttendanceRecordDto {
  classId?: string;
  classCode?: string | null;
  className?: string | null;
  sessionTitle?: string;
  sessionDate?: string;
  attendancePct?: number;
}

export const AttendanceRecordUpdateItemSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh học viên (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh học viên không được để trống.'),
  status: AttendanceStatusSchema,
  note: z
    .string()
    .trim()
    .max(500, 'Ghi chú điểm danh không vượt quá 500 ký tự.')
    .nullable()
    .optional(),
});
export type AttendanceRecordUpdateItemDto = z.input<typeof AttendanceRecordUpdateItemSchema>;

export const BulkUpdateAttendanceRecordsSchema = z.object({
  records: z
    .array(AttendanceRecordUpdateItemSchema)
    .min(1, 'Vui lòng chọn ít nhất 1 học viên để cập nhật điểm danh.')
    .max(2000, 'Tối đa 2000 bản ghi điểm danh trong một lần lưu.'),
});
export type BulkUpdateAttendanceRecordsDto = z.input<typeof BulkUpdateAttendanceRecordsSchema>;

// ============================================================================
// 5. Thảo luận Lớp học & Khảo sát Đánh giá Ẩn danh (/classes/:classId/discussions, /feedback-survey)
//    Tham chiếu: docs/API.md §2.5, docs/DATABASE.md §2.4 (FR-LRN-06)
// ============================================================================

export interface DiscussionReplyDto {
  id: string;
  threadId: string;
  authorId: string;
  authorFullName: string;
  authorRole?: RoleCode | null;
  authorOrgName?: string | null;
  authorAvatarUrl?: string | null;
  isInstructorAnswer: boolean;
  body: string;
  likesCount: number;
  createdAt: string;
}

export interface DiscussionThreadDto {
  id: string;
  classId: string;
  classCode?: string | null;
  className?: string | null;
  lessonId: string | null;
  lessonTitle?: string | null;
  authorId: string;
  authorFullName: string;
  authorRole?: RoleCode | null;
  authorOrgName?: string | null;
  authorAvatarUrl?: string | null;
  title: string;
  body: string;
  tags: string[];
  likesCount: number;
  repliesCount: number;
  isPinned: boolean;
  hasInstructorAnswer?: boolean;
  isLikedByCurrentUser?: boolean;
  replies?: DiscussionReplyDto[];
  createdAt: string;
  updatedAt?: string;
}

export const CreateDiscussionThreadSchema = z.object({
  lessonId: z.string().trim().min(1).nullable().optional(),
  title: z
    .string({ required_error: 'Vui lòng nhập tiêu đề câu hỏi / chủ đề thảo luận.' })
    .trim()
    .min(3, 'Tiêu đề thảo luận phải có ít nhất 3 ký tự.')
    .max(255, 'Tiêu đề thảo luận không vượt quá 255 ký tự.'),
  body: z
    .string({ required_error: 'Vui lòng nhập nội dung câu hỏi / thảo luận.' })
    .trim()
    .min(3, 'Nội dung thảo luận phải có ít nhất 3 ký tự.')
    .max(10000, 'Nội dung thảo luận không vượt quá 10.000 ký tự.'),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(10, 'Tối đa 10 thẻ chủ đề (tag) cho một câu hỏi.')
    .default([]),
});
export type CreateDiscussionThreadDto = z.input<typeof CreateDiscussionThreadSchema>;

export const CreateDiscussionReplySchema = z.object({
  body: z
    .string({ required_error: 'Vui lòng nhập nội dung phản hồi thảo luận.' })
    .trim()
    .min(1, 'Nội dung phản hồi không được để trống.')
    .max(10000, 'Nội dung phản hồi không vượt quá 10.000 ký tự.'),
});
export type CreateDiscussionReplyDto = z.input<typeof CreateDiscussionReplySchema>;

export const TogglePinDiscussionSchema = z.object({
  isPinned: z.boolean().optional(),
});
export type TogglePinDiscussionDto = z.input<typeof TogglePinDiscussionSchema>;

export const ListClassDiscussionsQuerySchema = z.object({
  lessonId: z.string().trim().optional(),
  tag: z.string().trim().optional(),
  pinnedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  unansweredOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListClassDiscussionsQueryDto = z.input<typeof ListClassDiscussionsQuerySchema>;

export interface FeedbackStarDistributionItemDto {
  stars: number;
  count: number;
  percentage: number;
}

/**
 * Nhận xét ẩn danh sau đào tạo — TUYỆT ĐỐI KHÔNG chứa learnerId / enrollmentId
 */
export interface AnonymousFeedbackCommentDto {
  id: string;
  ratingStars: number;
  relevanceLevel: FeedbackRelevanceLevel;
  instructorRating: number;
  comment: string;
  createdAt: string;
}

export interface FeedbackSurveySummaryDto {
  classId: string;
  classCode?: string | null;
  className?: string | null;
  courseTitle?: string | null;
  totalResponses: number;
  totalEligibleLearners?: number;
  responseRatePct?: number;
  avgRatingStars: number;
  avgInstructorRating: number;
  starDistribution: FeedbackStarDistributionItemDto[];
  relevanceBreakdown: Record<FeedbackRelevanceLevel, number>;
  anonymousComments: AnonymousFeedbackCommentDto[];
  hasCurrentUserSubmitted: boolean;
}

export const SubmitFeedbackSurveySchema = z.object({
  ratingStars: z
    .number({ required_error: 'Vui lòng chọn mức đánh giá chất lượng khóa học (1–5 sao).' })
    .int('Số sao đánh giá phải là số nguyên từ 1 đến 5.')
    .min(1, 'Số sao đánh giá tối thiểu là 1 sao.')
    .max(5, 'Số sao đánh giá tối đa là 5 sao.'),
  relevanceLevel: FeedbackRelevanceLevelSchema,
  instructorRating: z
    .number({ required_error: 'Vui lòng đánh giá giảng viên phụ trách (1–5 sao).' })
    .int('Điểm đánh giá giảng viên phải là số nguyên từ 1 đến 5.')
    .min(1, 'Điểm đánh giá giảng viên tối thiểu là 1 sao.')
    .max(5, 'Điểm đánh giá giảng viên tối đa là 5 sao.'),
  comment: z
    .string()
    .trim()
    .max(3000, 'Ý kiến đóng góp không vượt quá 3000 ký tự.')
    .nullable()
    .optional(),
});
export type SubmitFeedbackSurveyDto = z.input<typeof SubmitFeedbackSurveySchema>;

// ============================================================================
// 6. Dashboard Tổng hợp Lãnh đạo & Báo cáo KPI / ROI (/reports/executive/*)
//    Tham chiếu: docs/API.md §2.7, docs/PRD.md §5.6 (FR-RPT-01..02)
// ============================================================================

export const ExecutiveReportQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  quarter: PlanQuarterSchema.optional(),
  orgId: z.string().trim().optional(),
});
export type ExecutiveReportQueryDto = z.input<typeof ExecutiveReportQuerySchema>;

export interface ExecutiveStrategicKpisDto {
  totalClasses: number;
  plannedClasses: number;
  classExecutionRatePct: number;
  totalEnrollments: number;
  completedEnrollments: number;
  completionRatePct: number;
  certificatesIssued: number;
  totalBudgetVnd: number;
  actualCostVnd: number;
  budgetExecutionRatePct: number;
  yoyLearnerGrowthPct?: number | null;
  yoyCompletionDeltaPct?: number | null;
}

export interface ExecutiveQuarterComparisonItemDto {
  quarter: PlanQuarter;
  label: string;
  plannedClasses: number;
  actualClasses: number;
  plannedLearners?: number;
  actualLearners: number;
  allocatedBudgetVnd: number;
  actualCostVnd: number;
  executionRatePct: number;
}

export interface ExecutiveBudgetBreakdownDto {
  totalAnnualBudgetVnd: number;
  allocatedBudgetVnd: number;
  actualCostVnd: number;
  remainingBudgetVnd: number;
  disbursementRatePct: number;
  byCategory: CostCategoryBreakdownDto[];
}

export interface ExecutiveSafetyAlertUnitDto {
  orgId: string;
  orgCode: string;
  orgName: string;
  mandatoryAssignedCount: number;
  mandatoryCompletedCount: number;
  overdueCount: number;
  expiringCertificatesCount: number;
  complianceRatePct: number;
  severity: 'CRITICAL' | 'WARNING' | 'NORMAL';
  alertMessageVn: string;
}

export interface ExecutiveOverviewDto {
  year: number;
  orgId: string | null;
  strategicKpis: ExecutiveStrategicKpisDto;
  quarterlyPlanVsActual: ExecutiveQuarterComparisonItemDto[];
  budgetOverview: ExecutiveBudgetBreakdownDto;
  deliveryModeBreakdown: ReportDeliveryModeBreakdownDto[];
  safetyComplianceAlerts: ExecutiveSafetyAlertUnitDto[];
  topPerformingUnits?: ReportUnitSummaryItemDto[];
  generatedAt: string;
}

export interface ExecutiveRoiEstimateDto {
  totalInvestmentVnd: number;
  estimatedSavingsAndValueVnd: number;
  netBenefitVnd: number;
  roiPct: number;
  onlineDeliverySavingsVnd: number;
  qualifiedStaffRateDeltaPct: number;
  methodologyNoteVn: string;
}

export interface ExecutiveMonthlyKpiPointDto {
  period: string;
  label: string;
  trainingHours: number;
  completedLearners: number;
  certificatesIssued: number;
  actualCostVnd: number;
  satisfactionScore: number | null;
}

export interface ExecutivePositionReadinessItemDto {
  positionId: string;
  positionCode: string;
  positionName: string;
  totalStaff: number;
  qualifiedStaff: number;
  readinessPct: number;
}

export interface ExecutiveKpiReportDto {
  year: number;
  orgId: string | null;
  /** Giờ đào tạo bình quân/người (chỉ tiêu PRD ≥ 30 giờ/người/năm) */
  avgTrainingHoursPerLearner: number;
  targetTrainingHoursPerLearner: number;
  /** % nhân sự đạt chuẩn khung năng lực chức danh */
  competencyReadinessPct: number;
  totalEvaluatedStaffCount: number;
  qualifiedStaffCount: number;
  /** Chi phí đào tạo bình quân trên mỗi giờ học (VNĐ/giờ) */
  avgCostPerTrainingHourVnd: number;
  avgCostPerQualifiedLearnerVnd: number;
  /** Mức độ hài lòng sau đào tạo trên thang /5.0 (chỉ tiêu PRD ≥ 4.5) */
  postTrainingSatisfactionScore: number;
  targetSatisfactionScore: number;
  totalFeedbackResponses: number;
  /** Chỉ số hoàn thành sát hạch ATLĐ bắt buộc (%) */
  mandatorySafetyCompletionRatePct: number;
  mandatorySafetyTotalAssigned: number;
  mandatorySafetyCompleted: number;
  /** Ước tính hiệu quả chi phí & lợi tức đầu tư đào tạo (ROI) */
  roiEstimate: ExecutiveRoiEstimateDto;
  monthlyKpiTrends: ExecutiveMonthlyKpiPointDto[];
  positionReadinessBreakdown?: ExecutivePositionReadinessItemDto[];
  generatedAt: string;
}
