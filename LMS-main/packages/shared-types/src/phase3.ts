import { z } from 'zod';
import {
  AI_INTERACTION_MODES,
  type AiInteractionMode,
  AI_PROVIDER_MODES,
  type AiProviderMode,
  BADGE_CRITERIA_TYPES,
  type BadgeCriteriaType,
  type ExamDifficulty,
  type ExamQuestionType,
  LEADERBOARD_PERIODS,
  type LeaderboardPeriod,
  LEADERBOARD_SCOPES,
  type LeaderboardScope,
  type MaterialType,
  OFFLINE_LEASE_STATUSES,
  type OfflineLeaseStatus,
  type RecertAlertStatus,
  RECERT_ALERT_STATUSES,
  type RecertAlertWindow,
  REWARD_CATEGORIES,
  type RewardCategory,
  XP_REASON_CODES,
  type XpReasonCode,
} from './enums';
import {
  type ExamChoiceDto,
  ExamDifficultySchema,
  type MatchingPairDto,
} from './exams';

// ============================================================================
// Enum Zod Schemas — Phase 3
// ============================================================================

export const LeaderboardPeriodSchema = z.enum(LEADERBOARD_PERIODS, {
  errorMap: () => ({
    message: 'Chu kỳ bảng xếp hạng không hợp lệ (chỉ chấp nhận MONTH, QUARTER, YEAR, ALL_TIME).',
  }),
});

export const LeaderboardScopeSchema = z.enum(LEADERBOARD_SCOPES, {
  errorMap: () => ({
    message: 'Phạm vi bảng xếp hạng không hợp lệ (chỉ chấp nhận UNIT, TKV).',
  }),
});

export const XpReasonCodeSchema = z.enum(XP_REASON_CODES, {
  errorMap: () => ({
    message:
      'Mã lý do điểm kinh nghiệm không hợp lệ (LESSON_COMPLETED, EXAM_PASSED, ATTENDANCE_PRESENT, CERT_ISSUED, DISCUSSION_HELPFUL, BADGE_BONUS, REWARD_REDEEM).',
  }),
});

export const BadgeCriteriaTypeSchema = z.enum(BADGE_CRITERIA_TYPES, {
  errorMap: () => ({
    message:
      'Nhóm tiêu chí huy hiệu không hợp lệ (XP_MILESTONE, COURSES_COMPLETED, EXAM_EXCELLENCE, ATTENDANCE_COUNT, UNIT_TOP_FIVE, SAFETY_CHAMPION, FORUM_CONTRIBUTOR).',
  }),
});

export const RewardCategorySchema = z.enum(REWARD_CATEGORIES, {
  errorMap: () => ({
    message:
      'Danh mục quà đổi thưởng không hợp lệ (LEARNING_MATERIAL, CANTEEN_VOUCHER, SAFETY_GEAR_GIFT, HONOR_TITLE).',
  }),
});

export const OfflineLeaseStatusSchema = z.enum(OFFLINE_LEASE_STATUSES, {
  errorMap: () => ({
    message: 'Trạng thái giấy phép ngoại tuyến không hợp lệ (ACTIVE, EXPIRED, REVOKED).',
  }),
});

export const RecertAlertWindowSchema = z.union([z.literal(30), z.literal(60)], {
  errorMap: () => ({
    message: 'Ngưỡng ngày cảnh báo tái sát hạch không hợp lệ (chỉ chấp nhận 30 hoặc 60 ngày).',
  }),
});

export const RecertAlertStatusSchema = z.enum(RECERT_ALERT_STATUSES, {
  errorMap: () => ({
    message:
      'Trạng thái cảnh báo tái sát hạch không hợp lệ (PENDING, NOTIFIED, ENROLLED_RENEWAL).',
  }),
});

export const AiInteractionModeSchema = z.enum(AI_INTERACTION_MODES, {
  errorMap: () => ({
    message: 'Chế độ AI không hợp lệ (chỉ chấp nhận TUTOR_QA, QUIZ_GEN).',
  }),
});

export const AiProviderModeSchema = z.enum(AI_PROVIDER_MODES, {
  errorMap: () => ({
    message: 'Nguồn xử lý AI nội bộ không hợp lệ (chỉ chấp nhận LOCAL_RAG, INTRANET_LLM).',
  }),
});

// ============================================================================
// 1. Gamification: Sổ cái XP, Bảng xếp hạng, Huy hiệu & Đổi điểm (FR-LRN-07)
//    Endpoints: GET /learning/leaderboard, POST /learning/rewards/:rewardId/redeem
// ============================================================================

export const LeaderboardQuerySchema = z.object({
  period: LeaderboardPeriodSchema.optional(),
  scope: LeaderboardScopeSchema.optional(),
  orgId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type LeaderboardQueryDto = z.input<typeof LeaderboardQuerySchema>;

export interface LeaderboardRankEntryDto {
  rank: number;
  userId: string;
  fullName: string;
  employeeCode: string | null;
  avatarUrl?: string | null;
  orgId: string;
  orgCode?: string | null;
  orgName: string;
  positionName?: string | null;
  xp: number;
  totalXp?: number;
  badgesCount: number;
  completedCoursesCount?: number;
  isCurrentUser?: boolean;
}

export interface LeaderboardUnitRankEntryDto {
  rank: number;
  orgId: string;
  orgCode: string;
  orgName: string;
  totalXp: number;
  avgXpPerLearner: number;
  activeLearnersCount: number;
  badgesEarnedCount?: number;
  isCurrentUserUnit?: boolean;
}

export interface XpTransactionDto {
  id: string;
  userId: string;
  amount: number;
  balanceAfter?: number;
  reasonCode: XpReasonCode;
  reasonLabel?: string;
  refType?: string | null;
  refId?: string | null;
  description: string;
  createdAt: string;
}

export interface BadgeDto {
  id: string;
  code: string;
  name: string;
  description: string;
  iconKey: string;
  criteriaType: BadgeCriteriaType;
  criteriaThreshold: number;
  bonusXp: number;
  isEarned: boolean;
  awardedAt: string | null;
  progressCurrent?: number;
  progressPct: number;
}

export interface RewardItemDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  category: RewardCategory;
  xpCost: number;
  stockQuantity: number;
  isActive: boolean;
  canRedeem?: boolean;
  imageKey?: string | null;
}

export type RewardRedemptionStatus = 'ISSUED' | 'USED' | 'CANCELLED';

export interface RewardRedemptionDto {
  id: string;
  rewardId: string;
  rewardCode: string;
  rewardName: string;
  category: RewardCategory;
  userId: string;
  xpSpent: number;
  voucherCode: string;
  status: RewardRedemptionStatus;
  note?: string | null;
  redeemedAt: string;
}

export interface LearnerLeaderboardOverviewDto {
  period: LeaderboardPeriod;
  scope: LeaderboardScope;
  orgId: string;
  orgName: string;
  myRank: number | null;
  myUnitRank?: number | null;
  myPeriodXp: number;
  totalEarnedXp: number;
  redeemedXp: number;
  availableXp: number;
  earnedBadgesCount: number;
  totalBadgesCount: number;
  nextMilestoneXp?: number | null;
  rankings: LeaderboardRankEntryDto[];
  unitRankings: LeaderboardUnitRankEntryDto[];
  badges: BadgeDto[];
  recentTransactions: XpTransactionDto[];
  rewards: RewardItemDto[];
  myRedemptions: RewardRedemptionDto[];
}

export const RedeemRewardSchema = z.object({
  note: z
    .string()
    .trim()
    .max(500, 'Ghi chú đổi quà không vượt quá 500 ký tự.')
    .nullable()
    .optional(),
});
export type RedeemRewardDto = z.input<typeof RedeemRewardSchema>;

export interface RedeemRewardResponseDto {
  redemption: RewardRedemptionDto;
  transaction: XpTransactionDto;
  remainingAvailableXp: number;
  updatedReward: RewardItemDto;
}

// ============================================================================
// 2. Chế độ Học Ngoại tuyến Vùng Mỏ trên Mobile (FR-MOB — AES-256-GCM Lease)
//    Endpoints: GET /learning/offline/packages,
//               POST /learning/offline/packages/:packageId/lease,
//               POST /learning/offline/leases/:leaseId/revoke,
//               POST /learning/offline/sync-progress
// ============================================================================

export const ListOfflinePackagesQuerySchema = z.object({
  classId: z.string().trim().min(1).optional(),
  deviceId: z.string().trim().min(1).max(128).optional(),
});
export type ListOfflinePackagesQueryDto = z.input<typeof ListOfflinePackagesQuerySchema>;

export interface OfflineLessonBundleItemDto {
  lessonId: string;
  chapterTitle?: string | null;
  lessonOrder?: number;
  title: string;
  materialId?: string | null;
  materialType: MaterialType;
  durationSeconds: number;
  summaryText: string;
  keySafetyPoints: string[];
  encryptedPayloadBase64: string;
  ivBase64?: string;
  authTagBase64?: string;
  sha256Checksum: string;
}

export interface OfflinePackageDto {
  packageId: string;
  packageCode?: string;
  title?: string;
  enrollmentId?: string | null;
  classId: string | null;
  classCode?: string | null;
  className?: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programCategory?: string | null;
  isMandatorySafety?: boolean;
  version: string;
  encryptionAlgo?: 'AES-256-GCM';
  keyFingerprint?: string;
  lessonsCount: number;
  totalDurationSeconds: number;
  estimatedSizeBytes: number;
  totalSizeBytes?: number;
  leaseTtlHours: number;
  leaseDurationHours?: number;
  packageSha256: string;
  status?: 'READY' | 'ARCHIVED';
  activeLeaseId?: string | null;
  activeLeaseExpiresAt?: string | null;
  activeLeaseStatus?: OfflineLeaseStatus | null;
  updatedAt: string;
}

export interface OfflineDeviceLeaseDto {
  leaseId: string;
  packageId: string;
  packageCode?: string;
  enrollmentId?: string | null;
  classId?: string | null;
  courseId?: string;
  courseTitle?: string;
  userId?: string;
  deviceId: string;
  deviceName?: string | null;
  encryptionAlgo: 'AES-256-GCM';
  encryptedCek: string;
  keyFingerprint: string;
  leasedAt: string;
  expiresAt: string;
  lastSyncedAt?: string | null;
  revokedAt?: string | null;
  status: OfflineLeaseStatus;
  bundleItems: OfflineLessonBundleItemDto[];
}

export const CreateOfflineLeaseSchema = z.object({
  deviceId: z
    .string({ required_error: 'Thiếu mã định danh thiết bị ngoại tuyến (deviceId).' })
    .trim()
    .min(2, 'Mã định danh thiết bị phải có ít nhất 2 ký tự.')
    .max(128, 'Mã định danh thiết bị không vượt quá 128 ký tự.'),
  deviceName: z
    .string()
    .trim()
    .max(150, 'Tên thiết bị không vượt quá 150 ký tự.')
    .nullable()
    .optional(),
  ttlHours: z
    .number()
    .int('Thời hạn giấy phép ngoại tuyến phải là số giờ nguyên.')
    .min(1, 'Thời hạn giấy phép tối thiểu 1 giờ.')
    .max(720, 'Thời hạn giấy phép ngoại tuyến tối đa 720 giờ (30 ngày).')
    .optional(),
});
export type CreateOfflineLeaseDto = z.input<typeof CreateOfflineLeaseSchema>;

export const RevokeOfflineLeaseSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Lý do thu hồi giấy phép ngoại tuyến không vượt quá 500 ký tự.')
    .nullable()
    .optional(),
  deviceId: z.string().trim().min(1).max(128).optional(),
});
export type RevokeOfflineLeaseDto = z.input<typeof RevokeOfflineLeaseSchema>;

export const OfflineProgressSyncItemSchema = z.object({
  enrollmentId: z
    .string({ required_error: 'Thiếu mã ghi danh lớp học (enrollmentId).' })
    .trim()
    .min(1, 'Mã ghi danh lớp học không được để trống.'),
  lessonId: z
    .string({ required_error: 'Thiếu mã bài giảng (lessonId).' })
    .trim()
    .min(1, 'Mã bài giảng không được để trống.'),
  watchedSeconds: z
    .number({ required_error: 'Thiếu số giây đã học ngoại tuyến (watchedSeconds).' })
    .min(0, 'Số giây đã học không được âm.')
    .max(864000, 'Số giây đã học vượt quá ngưỡng hợp lệ.'),
  durationSeconds: z
    .number({ required_error: 'Thiếu tổng thời lượng bài giảng (durationSeconds).' })
    .min(0, 'Tổng thời lượng bài giảng không được âm.')
    .max(864000, 'Tổng thời lượng bài giảng vượt quá ngưỡng hợp lệ.'),
  completedOfflineAt: z
    .string({ required_error: 'Thiếu mốc thời gian hoàn thành ngoại tuyến (completedOfflineAt).' })
    .trim()
    .min(1, 'Mốc thời gian học ngoại tuyến không được để trống.'),
});
export type OfflineProgressSyncItemDto = z.input<typeof OfflineProgressSyncItemSchema>;

export const SyncOfflineProgressBatchSchema = z.object({
  leaseId: z
    .string({ required_error: 'Thiếu mã giấy phép ngoại tuyến (leaseId).' })
    .trim()
    .min(1, 'Mã giấy phép ngoại tuyến không được để trống.'),
  deviceId: z
    .string({ required_error: 'Thiếu mã định danh thiết bị (deviceId).' })
    .trim()
    .min(1, 'Mã định danh thiết bị không được để trống.')
    .max(128, 'Mã định danh thiết bị không vượt quá 128 ký tự.'),
  items: z
    .array(OfflineProgressSyncItemSchema)
    .min(1, 'Phải có ít nhất 1 bản ghi tiến độ ngoại tuyến cần đồng bộ.')
    .max(500, 'Mỗi lô đồng bộ tối đa 500 bản ghi tiến độ.'),
});
export type SyncOfflineProgressBatchDto = z.input<typeof SyncOfflineProgressBatchSchema>;

export interface SyncOfflineProgressBatchResponseDto {
  leaseId?: string;
  deviceId?: string;
  syncedCount: number;
  completedLessonsCount: number;
  earnedXp: number;
  syncedAt: string;
}

// ============================================================================
// 3. Nhắc hạn Tái sát hạch Chứng chỉ An toàn Lao động (30 / 60 ngày)
//    Endpoints: GET /certificates/recertification-alerts,
//               POST /certificates/recertification-alerts/scan
// ============================================================================

export interface RecertificationAlertDto {
  id: string;
  certificateId: string;
  certCode: string;
  issuedAt: string;
  expiresAt: string;
  learnerId: string;
  learnerFullName: string;
  learnerEmployeeCode: string | null;
  orgId: string;
  orgCode?: string | null;
  orgName: string;
  positionName?: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  programCategory?: string | null;
  daysRemaining: number;
  alertWindowDays: RecertAlertWindow;
  suggestedClassId: string | null;
  suggestedClassCode: string | null;
  suggestedClassName?: string | null;
  suggestedClassStartDate?: string | null;
  status: RecertAlertStatus;
  notifiedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const ListRecertificationAlertsQuerySchema = z.object({
  windowDays: z.coerce
    .number()
    .pipe(RecertAlertWindowSchema)
    .optional(),
  status: RecertAlertStatusSchema.optional(),
  orgId: z.string().trim().min(1).optional(),
  courseId: z.string().trim().min(1).optional(),
  learnerId: z.string().trim().min(1).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export interface ListRecertificationAlertsQueryDto {
  windowDays?: RecertAlertWindow;
  status?: RecertAlertStatus;
  orgId?: string;
  courseId?: string;
  learnerId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const RunRecertificationScanSchema = z.object({
  referenceDate: z
    .string()
    .trim()
    .min(1, 'Ngày tham chiếu quét chứng chỉ không hợp lệ.')
    .optional(),
  windowDays: z
    .number()
    .int('Ngưỡng quét ngày hết hạn phải là số nguyên.')
    .min(1, 'Ngưỡng quét tối thiểu là 1 ngày.')
    .max(365, 'Ngưỡng quét tối đa là 365 ngày.')
    .default(60),
  sendNotifications: z.boolean().default(true),
});
export type RunRecertificationScanDto = z.input<typeof RunRecertificationScanSchema>;

export interface RunRecertificationScanResponseDto {
  referenceDate?: string;
  scannedCertificates: number;
  alerts30Days: number;
  alerts60Days: number;
  newNotificationsSent: number;
  items: RecertificationAlertDto[];
}

// ============================================================================
// 4. AI Trợ giảng Nội bộ & Sinh Câu hỏi Trắc nghiệm (100% Intranet Offline Ready)
//    Endpoints: POST /ai/tutor/ask, POST /ai/authoring/generate-questions
// ============================================================================

export interface AiCitationDto {
  chunkId: string;
  documentCode?: string | null;
  courseId?: string | null;
  sourceTitle: string;
  sectionRef: string;
  excerpt: string;
  relevanceScore: number;
}

export const AskAiTutorSchema = z.object({
  question: z
    .string({ required_error: 'Vui lòng nhập câu hỏi cần tra cứu với Trợ giảng AI.' })
    .trim()
    .min(3, 'Câu hỏi phải có ít nhất 3 ký tự.')
    .max(2000, 'Câu hỏi không vượt quá 2000 ký tự.'),
  courseId: z.string().trim().min(1).nullable().optional(),
  lessonId: z.string().trim().min(1).nullable().optional(),
  topic: z
    .string()
    .trim()
    .max(150, 'Chủ đề tra cứu không vượt quá 150 ký tự.')
    .nullable()
    .optional(),
});
export type AskAiTutorDto = z.input<typeof AskAiTutorSchema>;

export interface AskAiTutorResponseDto {
  interactionId: string;
  mode?: AiInteractionMode;
  question?: string;
  answerMarkdown: string;
  citations: AiCitationDto[];
  followUpSuggestions: string[];
  providerMode: AiProviderMode;
  latencyMs?: number;
  answeredAt: string;
}

export interface AiPdfTextDto {
  sourceText: string;
  pageCount: number;
}

export interface AiCourseDto {
  id: string;
  code: string;
  title: string;
}

export const GenerateAiQuizSchema = z.object({
  sourceText: z
    .string({ required_error: 'Vui lòng nhập đoạn văn bản giáo trình / quy chuẩn nguồn.' })
    .trim()
    .min(20, 'Nội dung giáo trình nguồn phải có ít nhất 20 ký tự để sinh câu hỏi.')
    .max(50000, 'Nội dung giáo trình nguồn không vượt quá 50.000 ký tự.'),
  topic: z
    .string({ required_error: 'Vui lòng nhập chuyên đề cho bộ câu hỏi cần sinh.' })
    .trim()
    .min(2, 'Chuyên đề câu hỏi phải có ít nhất 2 ký tự.')
    .max(120, 'Chuyên đề câu hỏi không vượt quá 120 ký tự.'),
  courseId: z.string().trim().min(1).nullable().optional(),
  difficulty: ExamDifficultySchema.default('MEDIUM'),
  questionCount: z
    .number()
    .int('Số lượng câu hỏi cần sinh phải là số nguyên.')
    .min(1, 'Số lượng câu hỏi tối thiểu là 1 câu.')
    .max(10, 'Mỗi lượt sinh tự động tối đa 10 câu hỏi.')
    .default(5),
  saveToBank: z.literal(false, {
    errorMap: () => ({ message: 'Vui lòng duyệt từng câu hỏi trước khi lưu vào ngân hàng đề.' }),
  }).default(false),
  isShared: z.boolean().default(false).optional(),
});
export type GenerateAiQuizDto = z.input<typeof GenerateAiQuizSchema>;

/**
 * Bản nháp câu hỏi do AI sinh ra từ giáo trình nội bộ — tương thích trực tiếp với `CreateExamQuestionDto`
 * để Giảng viên / CBQL duyệt từng câu trước khi lưu vào Ngân hàng câu hỏi.
 */
export interface GeneratedAiQuestionDraftDto {
  topic: string;
  type: ExamQuestionType;
  difficulty: ExamDifficulty;
  stem: string;
  choices: ExamChoiceDto[];
  matchingPairs?: MatchingPairDto[];
  correctAnswer: unknown;
  explanation: string | null;
  points: number;
  courseId?: string | null;
  isShared?: boolean;
  partialCredit?: boolean;
  sourceExcerpt?: string | null;
  savedQuestionId?: string | null;
}

export interface GenerateAiQuizResponseDto {
  interactionId: string;
  topic?: string;
  generatedCount: number;
  savedToBank?: boolean;
  savedQuestionIds: string[];
  drafts: GeneratedAiQuestionDraftDto[];
  citations?: AiCitationDto[];
  providerMode: AiProviderMode;
  generatedAt?: string;
}
