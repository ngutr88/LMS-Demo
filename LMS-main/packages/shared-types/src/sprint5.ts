import { z } from 'zod';
import {
  CERTIFICATE_SIGNATURE_MODES,
  type CertificateSignatureMode,
  CERTIFICATE_STATUSES,
  type CertificateStatus,
  type ClassStatus,
  COMPLETION_DECISIONS,
  type CompletionDecision,
  COMPLETION_PROPOSALS,
  type CompletionProposal,
  type DeliveryMode,
  type EnrollmentStatus,
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  NOTIFICATION_TYPES,
  type NotificationType,
  REPORT_ANALYTICS_VIEWS,
  type ReportAnalyticsView,
  REPORT_EXPORT_FORMATS,
  type ReportExportFormat,
  REPORT_EXPORT_TYPES,
  type ReportExportType,
} from './enums';
import {
  type CompletionThresholdsDto,
  type CompletionWeightsDto,
} from './sprint2';

// ============================================================================
// Hằng số nghiệp vụ Sprint 5 (khớp docs/INTEGRATION_SIGNOFF_P0_4.md §2.3 & §3)
// ============================================================================

export const CERT_CODE_DEFAULT_PREFIX = 'VBS';
export const CERT_CODE_PATTERN = /^VBS-\d{4}-\d{4,}$/;
export const DEFAULT_SAFETY_CERT_VALIDITY_MONTHS = 24;
export const CERT_EXPIRING_SOON_DAYS = 60;
export const DEFAULT_CERTIFICATE_DYNAMIC_FIELDS = [
  'holderFullName',
  'holderEmployeeCode',
  'orgName',
  'courseTitle',
  'classCode',
  'issuedAt',
  'expiresAt',
  'certCode',
  'qrVerifyUrl',
] as const;

// ============================================================================
// Enum Zod Schemas — Sprint 5
// ============================================================================

export const CompletionProposalSchema = z.enum(COMPLETION_PROPOSALS, {
  errorMap: () => ({
    message: 'Đề xuất xét hoàn thành không hợp lệ (chỉ chấp nhận PASS, FAIL, REVIEW).',
  }),
});

export const CompletionDecisionSchema = z.enum(COMPLETION_DECISIONS, {
  errorMap: () => ({
    message:
      'Quyết định xét hoàn thành không hợp lệ (chỉ chấp nhận PENDING, APPROVED_PASS, APPROVED_FAIL).',
  }),
});

export const CertificateStatusSchema = z.enum(CERTIFICATE_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái chứng chỉ không hợp lệ (chỉ chấp nhận VALID, EXPIRED, REVOKED).',
  }),
});

export const CertificateSignatureModeSchema = z.enum(CERTIFICATE_SIGNATURE_MODES, {
  errorMap: () => ({
    message: 'Chế độ ký số chứng chỉ không hợp lệ (chỉ chấp nhận QR_SEAL, PKCS11_HSM).',
  }),
});

export const NotificationCategorySchema = z.enum(NOTIFICATION_CATEGORIES, {
  errorMap: () => ({
    message:
      'Danh mục thông báo không hợp lệ (chỉ chấp nhận TRAINING, EXAM, CERTIFICATE, SECURITY, SYSTEM).',
  }),
});

export const NotificationTypeSchema = z.enum(NOTIFICATION_TYPES, {
  errorMap: () => ({
    message:
      'Loại thông báo không hợp lệ (EXAM_REMINDER, ENROLLMENT_APPROVED, CERT_ISSUED, CERT_REVOKED, COMPLETION_APPROVED, ASSIGNMENT_GRADED, SECURITY_ALERT).',
  }),
});

export const ReportAnalyticsViewSchema = z.enum(REPORT_ANALYTICS_VIEWS, {
  errorMap: () => ({
    message: 'Góc nhìn báo cáo không hợp lệ (chỉ chấp nhận OVERVIEW, UNIT, LEARNER).',
  }),
});

export const ReportExportFormatSchema = z.enum(REPORT_EXPORT_FORMATS, {
  errorMap: () => ({
    message: 'Định dạng xuất báo cáo không hợp lệ (chỉ chấp nhận CSV, XLSX, PDF).',
  }),
});

export const ReportExportTypeSchema = z.enum(REPORT_EXPORT_TYPES, {
  errorMap: () => ({
    message:
      'Loại báo cáo xuất không hợp lệ (chỉ chấp nhận OVERVIEW, UNITS, LEARNERS, CERTIFICATES).',
  }),
});

// ============================================================================
// 1. Xét hoàn thành Khóa học & Phê duyệt Cấp Chứng chỉ (/classes/:id/completion)
//    Tham chiếu: docs/API.md §2.6, docs/DATABASE.md §2.5 (FR-EXM-06)
// ============================================================================

export interface CompletionReviewItemDto {
  id: string;
  classId: string;
  enrollmentId: string;
  learnerId: string;
  learnerUsername?: string;
  learnerFullName: string;
  learnerEmployeeCode: string | null;
  orgId: string;
  orgCode?: string | null;
  orgName: string;
  positionName?: string | null;
  enrollmentStatus?: EnrollmentStatus;
  contentPct: number;
  attendancePct: number;
  quizScore: number | null;
  finalExamScore: number | null;
  assignmentScore: number | null;
  finalWeightedScore: number;
  weights: CompletionWeightsDto;
  thresholds: CompletionThresholdsDto;
  systemProposal: CompletionProposal;
  proposalReasons: string[];
  finalDecision: CompletionDecision;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
  note: string | null;
  certificateId?: string | null;
  certCode?: string | null;
  certificateStatus?: CertificateStatus | null;
  evaluatedAt?: string | null;
  updatedAt?: string | null;
}

export interface ClassCompletionStatsDto {
  totalEnrolled: number;
  proposedPassCount: number;
  proposedFailCount: number;
  proposedReviewCount: number;
  pendingDecisionCount: number;
  approvedPassCount: number;
  approvedFailCount: number;
  certificatesIssuedCount: number;
}

export interface ClassCompletionOverviewDto {
  classId: string;
  classCode: string;
  className: string;
  classStatus: ClassStatus;
  deliveryMode: DeliveryMode;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  hasCertificate: boolean;
  certValidityMonths: number | null;
  hostOrgId: string;
  hostOrgName: string;
  instructorName?: string | null;
  startDate: string;
  endDate: string;
  weights: CompletionWeightsDto;
  thresholds: CompletionThresholdsDto;
  stats: ClassCompletionStatsDto;
  defaultTemplateId?: string | null;
  lastEvaluatedAt: string | null;
  items: CompletionReviewItemDto[];
}

export const EvaluateClassCompletionSchema = z.object({
  enrollmentIds: z.array(z.string().trim().min(1)).max(5000).optional(),
  recalculateApproved: z.boolean().default(false),
});
export type EvaluateClassCompletionDto = z.input<typeof EvaluateClassCompletionSchema>;

export const CompletionApprovalDecisionSchema = z.enum(['APPROVED_PASS', 'APPROVED_FAIL'], {
  errorMap: () => ({
    message: 'Quyết định phê duyệt chỉ chấp nhận APPROVED_PASS hoặc APPROVED_FAIL.',
  }),
});
export type CompletionApprovalDecision = z.infer<typeof CompletionApprovalDecisionSchema>;

export const CompletionApprovalItemSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh học viên (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh học viên không được để trống.'),
  decision: CompletionApprovalDecisionSchema,
  note: z
    .string()
    .trim()
    .max(1000, 'Ghi chú phê duyệt không vượt quá 1000 ký tự.')
    .nullable()
    .optional(),
});
export type CompletionApprovalItemDto = z.input<typeof CompletionApprovalItemSchema>;

export const ApproveClassCompletionSchema = z.object({
  decisions: z
    .array(CompletionApprovalItemSchema)
    .min(1, 'Vui lòng chọn ít nhất 1 học viên để phê duyệt kết quả xét hoàn thành.')
    .max(5000, 'Tối đa 5000 học viên trong một lần phê duyệt.'),
  templateId: z.string().trim().min(1).nullable().optional(),
  issueCertificates: z.boolean().default(true),
});
export type ApproveClassCompletionDto = z.input<typeof ApproveClassCompletionSchema>;

export interface ApproveClassCompletionResponseDto {
  classId: string;
  approvedPassCount: number;
  approvedFailCount: number;
  issuedCertificatesCount: number;
  issuedCertificates: CertificateDto[];
  overview: ClassCompletionOverviewDto;
}

// ============================================================================
// 2. Mẫu Chứng chỉ & Chứng chỉ Điện tử VBS-YYYY-XXXX (/certificates/*)
//    Tham chiếu: docs/API.md §2.6, docs/INTEGRATION_SIGNOFF_P0_4.md §2.3
// ============================================================================

export interface CertificateTemplateDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  titleText: string;
  issuerName: string;
  signerName: string;
  signerTitle: string;
  layoutHtml: string | null;
  backgroundKey: string | null;
  accentColor: string;
  dynamicFields: string[];
  defaultValidityMonths: number | null;
  signatureMode: CertificateSignatureMode;
  isDefault: boolean;
  isActive: boolean;
  issuedCount?: number;
  createdBy?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export const CreateCertificateTemplateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Mã mẫu chứng chỉ phải có ít nhất 2 ký tự.')
    .max(64, 'Mã mẫu chứng chỉ không vượt quá 64 ký tự.')
    .optional(),
  name: z
    .string({ required_error: 'Vui lòng nhập tên mẫu chứng chỉ.' })
    .trim()
    .min(2, 'Tên mẫu chứng chỉ phải có ít nhất 2 ký tự.')
    .max(255, 'Tên mẫu chứng chỉ không vượt quá 255 ký tự.'),
  description: z
    .string()
    .trim()
    .max(1000, 'Mô tả mẫu chứng chỉ không vượt quá 1000 ký tự.')
    .nullable()
    .optional(),
  titleText: z
    .string()
    .trim()
    .min(2, 'Tiêu đề chứng chỉ phải có ít nhất 2 ký tự.')
    .max(200, 'Tiêu đề chứng chỉ không vượt quá 200 ký tự.')
    .default('CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC'),
  issuerName: z
    .string()
    .trim()
    .min(2, 'Tên đơn vị cấp không được để trống.')
    .max(255, 'Tên đơn vị cấp không vượt quá 255 ký tự.')
    .default('TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)'),
  signerName: z
    .string()
    .trim()
    .min(2, 'Họ tên người ký phải có ít nhất 2 ký tự.')
    .max(150, 'Họ tên người ký không vượt quá 150 ký tự.')
    .default('TS. Nguyễn Văn Minh'),
  signerTitle: z
    .string()
    .trim()
    .min(2, 'Chức danh người ký phải có ít nhất 2 ký tự.')
    .max(150, 'Chức danh người ký không vượt quá 150 ký tự.')
    .default('Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin'),
  layoutHtml: z.string().max(100000).nullable().optional(),
  backgroundKey: z.string().trim().max(512).nullable().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu nhấn chứng chỉ phải ở dạng HEX (#RRGGBB).')
    .default('#D99A2B'),
  dynamicFields: z
    .array(z.string().trim().min(1).max(80))
    .max(30)
    .default([...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS]),
  defaultValidityMonths: z
    .number()
    .int('Thời hạn hiệu lực mặc định phải là số tháng nguyên.')
    .min(1, 'Thời hạn hiệu lực tối thiểu 1 tháng.')
    .max(240, 'Thời hạn hiệu lực tối đa 240 tháng.')
    .nullable()
    .optional(),
  signatureMode: CertificateSignatureModeSchema.default('QR_SEAL'),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type CreateCertificateTemplateDto = z.input<typeof CreateCertificateTemplateSchema>;

export const UpdateCertificateTemplateSchema = z
  .object({
    code: z.string().trim().min(2).max(64).optional(),
    name: z
      .string()
      .trim()
      .min(2, 'Tên mẫu chứng chỉ phải có ít nhất 2 ký tự.')
      .max(255, 'Tên mẫu chứng chỉ không vượt quá 255 ký tự.')
      .optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    titleText: z.string().trim().min(2).max(200).optional(),
    issuerName: z.string().trim().min(2).max(255).optional(),
    signerName: z.string().trim().min(2).max(150).optional(),
    signerTitle: z.string().trim().min(2).max(150).optional(),
    layoutHtml: z.string().max(100000).nullable().optional(),
    backgroundKey: z.string().trim().max(512).nullable().optional(),
    accentColor: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Mã màu nhấn chứng chỉ phải ở dạng HEX (#RRGGBB).')
      .optional(),
    dynamicFields: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    defaultValidityMonths: z.number().int().min(1).max(240).nullable().optional(),
    signatureMode: CertificateSignatureModeSchema.optional(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Phải cung cấp ít nhất một trường thông tin mẫu chứng chỉ cần cập nhật.',
  });
export type UpdateCertificateTemplateDto = z.input<typeof UpdateCertificateTemplateSchema>;

/**
 * Snapshot bất biến đóng băng thông tin học viên, đơn vị, khóa học & người ký tại thời điểm cấp
 */
export interface CertificateSnapshotDto {
  holderFullName: string;
  holderEmployeeCode: string | null;
  orgId: string;
  orgCode?: string | null;
  orgName: string;
  positionName?: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programCategory?: string | null;
  estimatedHours?: number;
  classId: string;
  classCode: string;
  className: string;
  finalWeightedScore?: number | null;
  finalExamScore?: number | null;
  templateName: string;
  titleText: string;
  issuerName: string;
  signerName: string;
  signerTitle: string;
}

export interface CertificateDto {
  id: string;
  certCode: string;
  enrollmentId: string;
  completionReviewId?: string | null;
  learnerId: string;
  courseId: string;
  classId: string;
  templateId: string;
  issuedAt: string;
  expiresAt: string | null;
  validityMonths: number | null;
  isExpiringSoon?: boolean;
  status: CertificateStatus;
  signatureMode: CertificateSignatureMode;
  pdfStorageKey?: string | null;
  verificationHash: string;
  qrVerifyUrl: string;
  snapshot: CertificateSnapshotDto;
  issuedBy?: string | null;
  issuedByName?: string | null;
  revokedBy?: string | null;
  revokedByName?: string | null;
  revokedReason?: string | null;
  revokedAt?: string | null;
}

export const ListCertificatesQuerySchema = z.object({
  status: CertificateStatusSchema.optional(),
  expiringSoon: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  orgId: z.string().trim().optional(),
  courseId: z.string().trim().optional(),
  classId: z.string().trim().optional(),
  learnerId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListCertificatesQueryDto = z.input<typeof ListCertificatesQuerySchema>;
export type ParsedListCertificatesQueryDto = z.output<typeof ListCertificatesQuerySchema>;

export interface CertificatePdfDownloadDto {
  certCode: string;
  fileName: string;
  mimeType: 'application/pdf';
  pdfBase64: string;
  sizeBytes: number;
  verificationHash: string;
  qrVerifyUrl: string;
}

export const RevokeCertificateSchema = z.object({
  reason: z
    .string({ required_error: 'Vui lòng nhập lý do thu hồi chứng chỉ.' })
    .trim()
    .min(5, 'Lý do thu hồi chứng chỉ phải có ít nhất 5 ký tự.')
    .max(1000, 'Lý do thu hồi chứng chỉ không vượt quá 1000 ký tự.'),
});
export type RevokeCertificateDto = z.input<typeof RevokeCertificateSchema>;

export interface PublicCertificateVerificationDto {
  found: boolean;
  certCode: string;
  status: CertificateStatus | null;
  isValid: boolean;
  statusMessageVn: string;
  holderFullName: string | null;
  holderEmployeeCodeMasked: string | null;
  orgName: string | null;
  courseCode: string | null;
  courseTitle: string | null;
  classCode: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  signatureMode: CertificateSignatureMode | null;
  signerName: string | null;
  signerTitle: string | null;
  verificationHash: string | null;
  revokedAt?: string | null;
  revokedReason?: string | null;
}

// ============================================================================
// 3. Báo cáo Quản trị & Phân tích 3 Góc nhìn (/reports/* — FR-RPT-03)
//    Tham chiếu: docs/API.md §2.7, docs/FE.md §2.3 (/admin/reports)
// ============================================================================

export const ReportDateRangeQuerySchema = z
  .object({
    view: ReportAnalyticsViewSchema.optional(),
    orgId: z.string().trim().optional(),
    courseId: z.string().trim().optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    search: z.string().trim().optional(),
  })
  .refine(
    (val) => {
      if (!val.from || !val.to) return true;
      const start = Date.parse(val.from);
      const end = Date.parse(val.to);
      if (Number.isNaN(start) || Number.isNaN(end)) return true;
      return end >= start;
    },
    {
      message: 'Ngày kết thúc kỳ báo cáo phải lớn hơn hoặc bằng ngày bắt đầu.',
      path: ['to'],
    }
  );
export type ReportDateRangeQueryDto = z.input<typeof ReportDateRangeQuerySchema>;

export interface ReportOverviewKpisDto {
  totalLearners: number;
  totalClasses: number;
  totalEnrollments: number;
  completedEnrollments: number;
  inProgressEnrollments: number;
  notStartedEnrollments: number;
  completionRatePct: number;
  averageScore: number | null;
  totalTrainingHours: number;
  certificatesIssued: number;
  certificatesValid?: number;
  certificatesRevoked?: number;
}

export interface ReportMonthlyTrendPointDto {
  period: string;
  label: string;
  enrolledCount: number;
  inProgressCount: number;
  completedCount: number;
  certificatesIssuedCount: number;
}

export interface ReportScoreDistributionBinDto {
  bucket: string;
  label: string;
  minScore?: number;
  maxScore?: number;
  count: number;
  percentage: number;
}

export interface ReportUnitSummaryItemDto {
  orgId: string;
  orgCode: string;
  orgName: string;
  totalClasses: number;
  totalLearners: number;
  totalEnrollments: number;
  completedEnrollments: number;
  inProgressEnrollments: number;
  notStartedEnrollments: number;
  completionRatePct: number;
  averageScore: number | null;
  certificatesIssued: number;
  totalTrainingHours: number;
  estimatedCostVnd?: number;
}

export interface ReportLearnerProgressItemDto {
  learnerId: string;
  learnerFullName: string;
  employeeCode: string | null;
  orgId: string;
  orgCode?: string | null;
  orgName: string;
  positionName?: string | null;
  totalEnrollments: number;
  completedEnrollments: number;
  inProgressEnrollments: number;
  notStartedEnrollments: number;
  averageProgressPct: number;
  averageExamScore: number | null;
  accumulatedHours: number;
  certificatesCount: number;
}

export interface ReportDeliveryModeBreakdownDto {
  deliveryMode: DeliveryMode;
  label: string;
  classCount: number;
  enrollmentCount: number;
  percentage: number;
}

export interface ReportTopCourseItemDto {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programCategory?: string | null;
  enrolledCount: number;
  completedCount: number;
  inProgressCount: number;
  completionRatePct: number;
}

export interface ReportAnalyticsResponseDto {
  view: ReportAnalyticsView;
  filters: {
    orgId: string | null;
    courseId: string | null;
    from: string | null;
    to: string | null;
  };
  kpis: ReportOverviewKpisDto;
  monthlyTrends: ReportMonthlyTrendPointDto[];
  scoreDistribution: ReportScoreDistributionBinDto[];
  deliveryModeBreakdown: ReportDeliveryModeBreakdownDto[];
  unitSummaries: ReportUnitSummaryItemDto[];
  learnerProgress: ReportLearnerProgressItemDto[];
  topCourses?: ReportTopCourseItemDto[];
  generatedAt: string;
}

export const ExportReportSchema = z
  .object({
    format: ReportExportFormatSchema,
    reportType: ReportExportTypeSchema,
    orgId: z.string().trim().min(1).optional(),
    courseId: z.string().trim().min(1).optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
  })
  .refine(
    (val) => {
      if (!val.from || !val.to) return true;
      const start = Date.parse(val.from);
      const end = Date.parse(val.to);
      if (Number.isNaN(start) || Number.isNaN(end)) return true;
      return end >= start;
    },
    {
      message: 'Ngày kết thúc kỳ xuất báo cáo phải lớn hơn hoặc bằng ngày bắt đầu.',
      path: ['to'],
    }
  );
export type ExportReportDto = z.input<typeof ExportReportSchema>;

export interface ExportReportResponseDto {
  fileName: string;
  mimeType: string;
  contentBase64: string;
  rowCount: number;
  generatedAt: string;
}

// ============================================================================
// 4. Trung tâm Thông báo (/notifications)
//    Tham chiếu: docs/API.md §2.5, docs/DATABASE.md §2.4, docs/FE.md §2.3
// ============================================================================

export interface NotificationDto {
  id: string;
  recipientId: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export const ListNotificationsQuerySchema = z.object({
  category: NotificationCategorySchema.optional(),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : v))
    .optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListNotificationsQueryDto = z.input<typeof ListNotificationsQuerySchema>;
export type ParsedListNotificationsQueryDto = z.output<typeof ListNotificationsQuerySchema>;

export interface ListNotificationsResponseDto {
  items: NotificationDto[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
}

export interface MarkNotificationsReadResponseDto {
  updatedCount: number;
  unreadCount: number;
  notification?: NotificationDto | null;
  readAt: string;
}

export type { ReportExportFormat, ReportExportType };
