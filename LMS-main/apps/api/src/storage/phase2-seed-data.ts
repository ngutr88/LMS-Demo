import { createHash } from 'crypto';
import type {
  AnnualPlanItemStatus,
  AnnualPlanStatus,
  AttendanceMethod,
  AttendanceStatus,
  CompetencyGroup,
  CostCategory,
  DeliveryMode,
  FeedbackRelevanceLevel,
  InstructorType,
  NeedRequestStatus,
  NeedSurveyQuestionDto,
  NeedSurveyAnswerItemDto,
  NeedSurveyProposedTopicDto,
  NeedSurveyStatus,
  PlanQuarter,
} from '@lms/shared-types';
import { SEED_ORG_IDS, SEED_POSITION_IDS, SEED_USER_IDS } from './seed-data';
import { SEED_SPRINT2_IDS } from './sprint2-seed-data';

// =============================================================================
// Stored Record Types cho 15 bảng Phase 2 (khớp 100% 13-phase2-planning-interaction-kpi.sql)
// =============================================================================

export interface StoredCompetencyRecord {
  id: string;
  code: string;
  name: string;
  groupType: CompetencyGroup;
  description: string | null;
  maxLevel: number;
  status: 'ACTIVE' | 'INACTIVE';
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredPositionCompetencyRecord {
  id: string;
  positionId: string;
  competencyId: string;
  requiredLevel: number;
  isMandatory: boolean;
  sortOrder: number;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCompetencyCourseRecord {
  positionCompetencyId: string;
  courseId: string;
  stepOrder: number;
  isRequired: boolean;
  createdAt: string;
}

export interface StoredNeedSurveyRecord {
  id: string;
  code: string | null;
  title: string;
  surveyYear: number;
  description: string | null;
  questionsSchema: NeedSurveyQuestionDto[];
  targetOrgIds: string[];
  deadline: string;
  status: NeedSurveyStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredNeedSurveyResponseRecord {
  id: string;
  surveyId: string;
  orgId: string;
  submittedBy: string | null;
  answers: NeedSurveyAnswerItemDto[] | Record<string, unknown>;
  proposedTopics: NeedSurveyProposedTopicDto[];
  note: string | null;
  submittedAt: string;
  updatedAt: string;
}

export interface StoredAnnualPlanRecord {
  id: string;
  year: number;
  title: string;
  description: string | null;
  totalBudget: number;
  status: AnnualPlanStatus;
  submittedBy: string | null;
  submittedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalNote: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAnnualPlanItemRecord {
  id: string;
  planId: string;
  programId: string;
  courseId: string | null;
  orgId: string | null;
  quarter: PlanQuarter;
  topicTitle: string | null;
  deliveryMode: DeliveryMode;
  plannedClasses: number;
  plannedLearners: number;
  allocatedBudget: number;
  status: AnnualPlanItemStatus | string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredTrainingNeedRequestRecord {
  id: string;
  orgId: string;
  programId: string | null;
  courseId: string | null;
  topicName: string;
  reason: string | null;
  targetPositions: string | null;
  expectedLearners: number;
  preferredQuarter: PlanQuarter;
  estimatedBudget: number | null;
  status: NeedRequestStatus;
  requestedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredInstructorProfileRecord {
  userId: string;
  instructorType: InstructorType;
  academicTitle: string | null;
  specialty: string;
  bio: string | null;
  certifications: string[];
  hourlyRate: number;
  avgRating: number;
  totalReviews: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredClassCostRecord {
  id: string;
  classId: string;
  costCategory: CostCategory;
  title: string | null;
  amount: number;
  currency: string;
  invoiceRef: string | null;
  note: string | null;
  recordedBy: string | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAttendanceSessionRecord {
  id: string;
  classId: string;
  sessionTitle: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  roomLocation: string | null;
  qrTokenSecret: string;
  qrExpiresAt: string;
  qrRotationSeconds: number;
  lateAfterMinutes: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAttendanceRecord {
  id: string;
  sessionId: string;
  enrollmentId: string;
  status: AttendanceStatus;
  checkinMethod: AttendanceMethod;
  checkedAt: string;
  note: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredDiscussionThreadRecord {
  id: string;
  classId: string;
  lessonId: string | null;
  authorId: string;
  title: string;
  body: string;
  tags: string[];
  likesCount: number;
  likedUserIds: string[];
  repliesCount: number;
  isPinned: boolean;
  isResolved: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredDiscussionReplyRecord {
  id: string;
  threadId: string;
  authorId: string;
  isInstructorAnswer: boolean;
  body: string;
  likesCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/**
 * Khảo sát đánh giá sau khóa học — ẨN DANH TUYỆT ĐỐI (Zero-Identity-Leak):
 * Không chứa learnerId hay enrollmentId, chỉ lưu mã băm một chiều enrollmentHash (SHA-256).
 */
export interface StoredCourseFeedbackSurveyRecord {
  id: string;
  classId: string;
  enrollmentHash: string;
  ratingStars: number;
  instructorRating: number;
  relevanceLevel: FeedbackRelevanceLevel;
  comment: string | null;
  createdAt: string;
}

export interface Phase2SeedSnapshot {
  competencies: StoredCompetencyRecord[];
  positionCompetencies: StoredPositionCompetencyRecord[];
  competencyCourses: StoredCompetencyCourseRecord[];
  needSurveys: StoredNeedSurveyRecord[];
  needSurveyResponses: StoredNeedSurveyResponseRecord[];
  annualPlans: StoredAnnualPlanRecord[];
  annualPlanItems: StoredAnnualPlanItemRecord[];
  trainingNeedRequests: StoredTrainingNeedRequestRecord[];
  instructorProfiles: StoredInstructorProfileRecord[];
  classCosts: StoredClassCostRecord[];
  attendanceSessions: StoredAttendanceSessionRecord[];
  attendanceRecords: StoredAttendanceRecord[];
  discussionThreads: StoredDiscussionThreadRecord[];
  discussionReplies: StoredDiscussionReplyRecord[];
  courseFeedbackSurveys: StoredCourseFeedbackSurveyRecord[];
}

export const FEEDBACK_ANON_HASH_SALT =
  process.env.FEEDBACK_ANON_HASH_SALT ?? 'vbs-feedback-anon-v1';

/**
 * Hàm băm một chiều SHA-256 khớp 100% với encode(digest(convert_to('vbs-feedback-anon-v1|' || enrollment_id, 'UTF8'), 'sha256'), 'hex')
 * trong infra/postgres/14-seed-phase2-vbs-tkv.sql
 */
export function computeAnonymousEnrollmentHash(enrollmentId: string): string {
  return createHash('sha256')
    .update(`${FEEDBACK_ANON_HASH_SALT}|${enrollmentId}`, 'utf8')
    .digest('hex');
}

// =============================================================================
// Dải UUIDv7 Phase 2 (0193b250..0193b264) khớp 100% 14-seed-phase2-vbs-tkv.sql
// =============================================================================

export const SEED_PHASE2_IDS = {
  COMPETENCIES: {
    ATLD_MO: '0193b250-0000-7000-8000-000000000001',
    KT_KHIMO: '0193b250-0000-7000-8000-000000000002',
    KT_CGH: '0193b250-0000-7000-8000-000000000003',
    QT_DINHMUC: '0193b250-0000-7000-8000-000000000004',
    KNM_GIAOCA: '0193b250-0000-7000-8000-000000000005',
    CDS_ATTT: '0193b250-0000-7000-8000-000000000006',
  },
  POSITION_COMPETENCIES: {
    QD_ATLD: '0193b251-0000-7000-8000-000000000001',
    QD_GIAOCA: '0193b251-0000-7000-8000-000000000002',
    QD_DINHMUC: '0193b251-0000-7000-8000-000000000003',
    QD_ATTT: '0193b251-0000-7000-8000-000000000004',
    KS_ATLD: '0193b251-0000-7000-8000-000000000005',
    KS_KHIMO: '0193b251-0000-7000-8000-000000000006',
    KS_CGH: '0193b251-0000-7000-8000-000000000007',
    KS_ATTT: '0193b251-0000-7000-8000-000000000008',
    CN_ATLD: '0193b251-0000-7000-8000-000000000009',
    CN_KHIMO: '0193b251-0000-7000-8000-000000000010',
    CN_ATTT: '0193b251-0000-7000-8000-000000000011',
  },
  NEED_SURVEYS: {
    SURV_TKV_2027: '0193b253-0000-7000-8000-000000000001',
  },
  NEED_SURVEY_RESPONSES: {
    HALAM_2027: '0193b254-0000-7000-8000-000000000001',
    NUIBEO_2027: '0193b254-0000-7000-8000-000000000002',
  },
  ANNUAL_PLANS: {
    PLAN_2026: '0193b255-0000-7000-8000-000000000001',
  },
  ANNUAL_PLAN_ITEMS: {
    Q1_ATLD_BASE: '0193b256-0000-7000-8000-000000000001',
    Q2_QUAN_DOC: '0193b256-0000-7000-8000-000000000002',
    Q3_CDS_ATTT: '0193b256-0000-7000-8000-000000000003',
    Q4_ATLD_CH4: '0193b256-0000-7000-8000-000000000004',
  },
  NEED_REQUESTS: {
    HALAM_CGH_PENDING: '0193b257-0000-7000-8000-000000000001',
    CAOSON_XETAI_APPROVED: '0193b257-0000-7000-8000-000000000002',
  },
  CLASS_COSTS: {
    AT01_INSTRUCTOR: '0193b259-0000-7000-8000-000000000001',
    AT01_MATERIAL: '0193b259-0000-7000-8000-000000000002',
    AT12_MATERIAL_HL: '0193b259-0000-7000-8000-000000000003',
    QT05_VENUE: '0193b259-0000-7000-8000-000000000004',
    CDS03_INSTRUCTOR: '0193b259-0000-7000-8000-000000000005',
  },
  ATTENDANCE_SESSIONS: {
    QT05_SESSION_01: '0193b260-0000-7000-8000-000000000001',
    AT12_SESSION_01: '0193b260-0000-7000-8000-000000000002',
  },
  ATTENDANCE_RECORDS: {
    AN_QT05_PRESENT: '0193b261-0000-7000-8000-000000000001',
    HUONG_QT05_LATE: '0193b261-0000-7000-8000-000000000002',
    AN_AT12_PRESENT: '0193b261-0000-7000-8000-000000000003',
  },
  DISCUSSION_THREADS: {
    AT01_CH4_RELAY: '0193b262-0000-7000-8000-000000000001',
    QT05_GIAOCA_15P: '0193b262-0000-7000-8000-000000000002',
    CDS03_MFA_RESET: '0193b262-0000-7000-8000-000000000003',
  },
  DISCUSSION_REPLIES: {
    NAM_AT01_ANSWER: '0193b263-0000-7000-8000-000000000001',
    BINH_AT01_COMMENT: '0193b263-0000-7000-8000-000000000002',
    HAI_QT05_ANSWER: '0193b263-0000-7000-8000-000000000003',
    HAI_CDS03_ANSWER: '0193b263-0000-7000-8000-000000000004',
  },
  FEEDBACK_SURVEYS: {
    AT01_FEEDBACK_1: '0193b264-0000-7000-8000-000000000001',
    QT05_FEEDBACK_1: '0193b264-0000-7000-8000-000000000002',
  },
} as const;

/**
 * Ánh xạ classes.plan_item_id từ 14-seed-phase2-vbs-tkv.sql (dòng 477-488)
 * phục vụ chế độ In-Memory không cần sửa sprint2-seed-data.ts
 */
export const SEED_CLASS_PLAN_ITEM_LINKS: Readonly<Record<string, string>> = {
  [SEED_SPRINT2_IDS.CLASSES.AT_2026_01]: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q1_ATLD_BASE,
  [SEED_SPRINT2_IDS.CLASSES.QT_2026_05]: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q2_QUAN_DOC,
  [SEED_SPRINT2_IDS.CLASSES.QT_2026_08]: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q2_QUAN_DOC,
  [SEED_SPRINT2_IDS.CLASSES.CDS_2026_03]: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q3_CDS_ATTT,
  [SEED_SPRINT2_IDS.CLASSES.AT_2026_12]: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q4_ATLD_CH4,
};

const BASE_PHASE2_TIME = '2026-12-01T02:00:00.000Z';

export function createPhase2SeedSnapshot(): Phase2SeedSnapshot {
  const competencies: StoredCompetencyRecord[] = [
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.ATLD_MO,
      code: 'COMP-ATLD-MO',
      name: 'An toàn vệ sinh lao động & Tuân thủ nội quy mỏ hầm lò',
      groupType: 'BAT_BUOC',
      description:
        'Năng lực bắt buộc theo Nghị định 44/2016/NĐ-CP về nhận diện mối nguy, sử dụng trang bị bảo hộ cá nhân, bình tự cứu cách ly và tuân thủ kỷ luật an toàn mỏ.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.HUONG_LT,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.KT_KHIMO,
      code: 'COMP-KT-KHIMO',
      name: 'Kiểm soát khí mê-tan (CH4), Thông gió & Ứng cứu sự cố mỏ',
      groupType: 'CHUYEN_MON',
      description:
        'Đo kiểm khí độc/khí nổ theo QCVN 01:2011/BCT, vận hành hệ thống quạt gió chính - thông gió cục bộ và chỉ huy xử lý tình huống khẩn cấp dưới hầm lò.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.KT_CGH,
      code: 'COMP-KT-CGH',
      name: 'Kỹ thuật Khai thác, Chống giữ lò & Vận hành cơ giới hóa đồng bộ',
      groupType: 'CHUYEN_MON',
      description:
        'Thực thi hộ chiếu khai thác, chống giữ vì neo/thủy lực và vận hành giàn chống tự hành, máy khấu than tại gương lò chợ công suất cao.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.QT_DINHMUC,
      code: 'COMP-QT-DINHMUC',
      name: 'Quản trị Chi phí & Định mức Kinh tế - Kỹ thuật công đoạn mỏ',
      groupType: 'CHUYEN_MON',
      description:
        'Kiểm soát định mức tiêu hao vật tư chống giữ, điện năng, nhiên liệu và phân tích chênh lệch giá thành khai thác than tại phân xưởng/công ty.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.KNM_GIAOCA,
      code: 'COMP-KNM-GIAOCA',
      name: 'Điều hành Giao ca sản xuất 15 phút & Huấn luyện kèm cặp hiện trường',
      groupType: 'KY_NANG_MEM',
      description:
        'Tổ chức giao ca ngắn gọn - kỷ luật - đồng tâm, phân bổ tổ đội hợp lý, giải quyết xung đột ca kíp và kèm cặp thợ mới tại hiện trường sản xuất.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.COMPETENCIES.CDS_ATTT,
      code: 'COMP-CDS-ATTT',
      name: 'Nhận thức An toàn thông tin Cấp độ 2 & Số hóa điều hành mỏ',
      groupType: 'BAT_BUOC',
      description:
        'Tuân thủ tiêu chuẩn TCVN 11930:2017 Cấp độ 2, bảo mật tài khoản AD-Domain/MFA, phòng chống Phishing và khai thác phần mềm điều hành sản xuất số TKV.',
      maxLevel: 5,
      status: 'ACTIVE',
      createdBy: SEED_USER_IDS.ADMIN_CNTT,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
      deletedAt: null,
    },
  ];

  const positionCompetencies: StoredPositionCompetencyRecord[] = [
    // A. Quản đốc Công trường / Phân xưởng (POS-QD-CTPX)
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_ATLD,
      positionId: SEED_POSITION_IDS.POS_QD_CTPX,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.ATLD_MO,
      requiredLevel: 4,
      isMandatory: true,
      sortOrder: 1,
      note: 'Chịu trách nhiệm trực tiếp về an toàn lao động toàn công trường theo NĐ 44/2016/NĐ-CP.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_GIAOCA,
      positionId: SEED_POSITION_IDS.POS_QD_CTPX,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.KNM_GIAOCA,
      requiredLevel: 4,
      isMandatory: true,
      sortOrder: 2,
      note: 'Chuẩn hóa năng lực chủ trì giao ca 15 phút và điều phối nhân lực 3 ca sản xuất.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_DINHMUC,
      positionId: SEED_POSITION_IDS.POS_QD_CTPX,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.QT_DINHMUC,
      requiredLevel: 4,
      isMandatory: true,
      sortOrder: 3,
      note: 'Quản trị khoáng sản, định mức vật tư chống giữ và tiết giảm chi phí công đoạn.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_ATTT,
      positionId: SEED_POSITION_IDS.POS_QD_CTPX,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.CDS_ATTT,
      requiredLevel: 3,
      isMandatory: true,
      sortOrder: 4,
      note: 'Vận hành báo cáo giao ca số và bảo vệ dữ liệu điều hành nội bộ TKV.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },

    // B. Kỹ sư Khai thác & Thông gió mỏ (POS-KS-KTMO)
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_ATLD,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.ATLD_MO,
      requiredLevel: 4,
      isMandatory: true,
      sortOrder: 1,
      note: 'Nắm vững quy định pháp luật ATVSLĐ và thẩm định hộ chiếu an toàn hầm lò.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_KHIMO,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.KT_KHIMO,
      requiredLevel: 5,
      isMandatory: true,
      sortOrder: 2,
      note: 'Chuyên gia thiết kế mạng thông gió, kiểm soát khí CH4 và lập phương án thủ tiêu sự cố.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_CGH,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.KT_CGH,
      requiredLevel: 4,
      isMandatory: true,
      sortOrder: 3,
      note: 'Thiết kế công nghệ khai thác lò chợ cơ giới hóa đồng bộ và giám sát địa cơ học.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_ATTT,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.CDS_ATTT,
      requiredLevel: 3,
      isMandatory: true,
      sortOrder: 4,
      note: 'Khai thác hệ thống quan trắc khí tự động SCADA/IoT và tuân thủ ATTT Cấp độ 2.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },

    // C. Công nhân Khai thác mỏ hầm lò (POS-CN-KTHL — chức danh của HV Nguyễn Văn An)
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_ATLD,
      positionId: SEED_POSITION_IDS.POS_CN_KTHL,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.ATLD_MO,
      requiredLevel: 3,
      isMandatory: true,
      sortOrder: 1,
      note: 'Bắt buộc đạt chứng nhận huấn luyện ATVSLĐ Nhóm 3 định kỳ 24 tháng trước khi xuống lò.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_KHIMO,
      positionId: SEED_POSITION_IDS.POS_CN_KTHL,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.KT_KHIMO,
      requiredLevel: 3,
      isMandatory: true,
      sortOrder: 2,
      note: 'Biết nhận diện cảnh báo đầu đo CH4 vượt ngưỡng và đeo bình tự cứu cách ly trong 60 giây.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      id: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_ATTT,
      positionId: SEED_POSITION_IDS.POS_CN_KTHL,
      competencyId: SEED_PHASE2_IDS.COMPETENCIES.CDS_ATTT,
      requiredLevel: 2,
      isMandatory: true,
      sortOrder: 3,
      note: 'Sử dụng an toàn tài khoản E-Learning/Mobile App nội bộ và phòng tránh lừa đảo mạng.',
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
  ];

  const competencyCourses: StoredCompetencyCourseRecord[] = [
    // Quản đốc Công trường
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_ATLD,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_ATLD,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      stepOrder: 2,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_GIAOCA,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_DINHMUC,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_DINHMUC,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_CP_02,
      stepOrder: 2,
      isRequired: false,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.QD_ATTT,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },

    // Kỹ sư Khai thác & Thông gió mỏ
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_ATLD,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_KHIMO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_CGH,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.KS_ATTT,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },

    // Công nhân Khai thác mỏ hầm lò (Nguyễn Văn An đã hoàn thành ATLD_BASE_01)
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_ATLD,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_KHIMO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
    {
      positionCompetencyId: SEED_PHASE2_IDS.POSITION_COMPETENCIES.CN_ATTT,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      stepOrder: 1,
      isRequired: true,
      createdAt: BASE_PHASE2_TIME,
    },
  ];

  const needSurveys: StoredNeedSurveyRecord[] = [
    {
      id: SEED_PHASE2_IDS.NEED_SURVEYS.SURV_TKV_2027,
      code: 'SURV-TKV-2027',
      title: 'Khảo sát nhu cầu đào tạo, bồi dưỡng & sát hạch ATVSLĐ năm 2027 — Tập đoàn TKV',
      surveyYear: 2027,
      description:
        'Đợt rà soát tổng thể nhu cầu huấn luyện ATVSLĐ định kỳ, thi nâng bậc thợ kỹ thuật mỏ và bồi dưỡng cán bộ quản lý cấp trung năm 2027 tại 42+ đơn vị thành viên Tập đoàn TKV.',
      questionsSchema: [
        {
          id: 'q_safety_headcount',
          questionOrder: 1,
          prompt:
            'Số lượng nhân sự dự kiến cần huấn luyện & sát hạch lại ATVSLĐ định kỳ (Nhóm 1–6) trong năm 2027',
          type: 'NUMBER',
          required: true,
        },
        {
          id: 'q_manager_headcount',
          questionOrder: 2,
          prompt:
            'Số lượng Quản đốc / Phó Quản đốc / Cấp phòng đăng ký bồi dưỡng chuẩn hóa năng lực quản trị',
          type: 'NUMBER',
          required: true,
        },
        {
          id: 'q_priority_topics',
          questionOrder: 3,
          prompt: 'Chuyên đề kỹ thuật & chuyển đổi số ưu tiên mở lớp tại đơn vị',
          type: 'MULTIPLE_CHOICE',
          options: [
            'Kiểm soát khí CH4 & Thông gió hầm lò',
            'Vận hành cơ giới hóa lò chợ đồng bộ',
            'Quản trị định mức kinh tế - kỹ thuật',
            'An toàn thông tin Cấp độ 2 & Mỏ thông minh',
          ],
          required: true,
        },
        {
          id: 'q_preferred_mode',
          questionOrder: 4,
          prompt: 'Hình thức tổ chức đào tạo đề xuất chủ đạo',
          type: 'SINGLE_CHOICE',
          options: ['ONLINE', 'BLENDED', 'OFFLINE'],
          required: true,
        },
        {
          id: 'q_special_notes',
          questionOrder: 5,
          prompt: 'Đề xuất lịch mở lớp theo mùa vụ sản xuất và kiến nghị đặc thù của đơn vị',
          type: 'TEXT',
          required: false,
        },
      ],
      targetOrgIds: [
        SEED_ORG_IDS.HL,
        SEED_ORG_IDS.NB,
        SEED_ORG_IDS.VD,
        SEED_ORG_IDS.CS,
        SEED_ORG_IDS.CO,
      ],
      deadline: '2027-01-31T16:59:59.000Z',
      status: 'OPEN',
      createdBy: SEED_USER_IDS.HUONG_LT,
      createdAt: '2026-12-05T02:00:00.000Z',
      updatedAt: '2026-12-05T02:00:00.000Z',
    },
  ];

  const needSurveyResponses: StoredNeedSurveyResponseRecord[] = [
    {
      id: SEED_PHASE2_IDS.NEED_SURVEY_RESPONSES.HALAM_2027,
      surveyId: SEED_PHASE2_IDS.NEED_SURVEYS.SURV_TKV_2027,
      orgId: SEED_ORG_IDS.HL,
      submittedBy: SEED_USER_IDS.CBQL_HALAM_SQL,
      answers: [
        { questionId: 'q_safety_headcount', value: 620 },
        { questionId: 'q_manager_headcount', value: 28 },
        {
          questionId: 'q_priority_topics',
          value: [
            'Kiểm soát khí CH4 & Thông gió hầm lò',
            'Vận hành cơ giới hóa lò chợ đồng bộ',
            'An toàn thông tin Cấp độ 2 & Mỏ thông minh',
          ],
        },
        { questionId: 'q_preferred_mode', value: 'BLENDED' },
        {
          questionId: 'q_special_notes',
          value:
            'Đề nghị Trường VBS bố trí phần lý thuyết học trực tuyến ngoài giờ ca 1 và tổ chức thực hành bình tự cứu ngay tại Hội trường tầng 2 Than Hà Lầm trong Quý I & Quý II/2027.',
        },
      ],
      proposedTopics: [
        {
          programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
          topicName: 'Vận hành giàn chống tự hành cơ giới hóa lò chợ -300',
          expectedLearners: 35,
          preferredQuarter: 'Q1',
        },
      ],
      note: 'Đã được Giám đốc và Phòng TCLĐ Công ty CP Than Hà Lầm thống nhất số liệu biên chế năm 2027.',
      submittedAt: '2026-12-11T08:30:00.000Z',
      updatedAt: '2026-12-11T08:30:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.NEED_SURVEY_RESPONSES.NUIBEO_2027,
      surveyId: SEED_PHASE2_IDS.NEED_SURVEYS.SURV_TKV_2027,
      orgId: SEED_ORG_IDS.NB,
      submittedBy: SEED_USER_IDS.HUONG_LT,
      answers: [
        { questionId: 'q_safety_headcount', value: 480 },
        { questionId: 'q_manager_headcount', value: 22 },
        {
          questionId: 'q_priority_topics',
          value: ['Kiểm soát khí CH4 & Thông gió hầm lò', 'Quản trị định mức kinh tế - kỹ thuật'],
        },
        { questionId: 'q_preferred_mode', value: 'BLENDED' },
        {
          questionId: 'q_special_notes',
          value:
            'Than Núi Béo đang chuyển dịch hoàn toàn sang khai thác hầm lò công suất lớn, ưu tiên mở sớm 2 lớp Quản trị định mức KT-KT và 4 lớp ATLĐ hầm lò trong Quý I/2027.',
        },
      ],
      proposedTopics: [
        {
          programId: SEED_SPRINT2_IDS.PROGRAMS.QT_QLCT,
          topicName: 'Quản trị chi phí & định mức kinh tế - kỹ thuật hầm lò',
          expectedLearners: 40,
          preferredQuarter: 'Q1',
        },
      ],
      note: 'Tổng hợp theo Công văn số 1428/TNB-TCLĐ ngày 12/12/2026 của Công ty CP Than Núi Béo.',
      submittedAt: '2026-12-12T09:45:00.000Z',
      updatedAt: '2026-12-12T09:45:00.000Z',
    },
  ];

  const annualPlans: StoredAnnualPlanRecord[] = [
    {
      id: SEED_PHASE2_IDS.ANNUAL_PLANS.PLAN_2026,
      year: 2026,
      title: 'Kế hoạch Đào tạo, Bồi dưỡng Chức danh & Sát hạch ATVSLĐ Tập đoàn TKV năm 2026',
      description:
        'Kế hoạch đào tạo trọng tâm năm 2026 của Trường Quản trị Kinh doanh - Vinacomin (VBS) phối hợp 42+ đơn vị thành viên TKV: đảm bảo 100% nhân sự hầm lò hoàn thành huấn luyện ATVSLĐ định kỳ và chuẩn hóa đội ngũ Quản đốc, cán bộ quản lý cấp trung.',
      totalBudget: 4850000000,
      status: 'APPROVED',
      submittedBy: SEED_USER_IDS.HUONG_LT,
      submittedAt: '2026-01-08T03:00:00.000Z',
      approvedBy: SEED_USER_IDS.LANHDAO_TKV,
      approvedAt: '2026-01-12T08:00:00.000Z',
      approvalNote:
        'Phê duyệt Kế hoạch đào tạo năm 2026 với tổng dự toán 4,85 tỷ VNĐ. Yêu cầu Trường VBS ưu tiên triển khai mô hình E-Learning chống tua kết hợp thực hành hiện trường (Blended) để tiết giảm thời gian ngừng việc tại mỏ.',
      createdBy: SEED_USER_IDS.HUONG_LT,
      createdAt: '2026-01-05T02:00:00.000Z',
      updatedAt: '2026-01-12T08:00:00.000Z',
    },
  ];

  const annualPlanItems: StoredAnnualPlanItemRecord[] = [
    {
      id: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q1_ATLD_BASE,
      planId: SEED_PHASE2_IDS.ANNUAL_PLANS.PLAN_2026,
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      orgId: null,
      quarter: 'Q1',
      topicTitle:
        'Đợt 1: Huấn luyện & Sát hạch Nhập môn ATVSLĐ mỏ hầm lò cho công nhân mới và định kỳ đầu năm',
      deliveryMode: 'ONLINE',
      plannedClasses: 8,
      plannedLearners: 800,
      allocatedBudget: 1150000000,
      status: 'COMPLETED',
      note: 'Triển khai trực tuyến chống tua nhanh 1.0x cho 13 đơn vị khai thác than hầm lò vùng Hạ Long, Cẩm Phả, Uông Bí.',
      createdAt: '2026-01-12T09:00:00.000Z',
      updatedAt: '2026-01-12T09:00:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q2_QUAN_DOC,
      planId: SEED_PHASE2_IDS.ANNUAL_PLANS.PLAN_2026,
      programId: SEED_SPRINT2_IDS.PROGRAMS.QT_QLCT,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      orgId: null,
      quarter: 'Q2',
      topicTitle:
        'Chương trình chuẩn hóa Năng lực Quản đốc Công trường & Quản trị định mức KT-KT TKV',
      deliveryMode: 'BLENDED',
      plannedClasses: 6,
      plannedLearners: 240,
      allocatedBudget: 1350000000,
      status: 'IN_PROGRESS',
      note: 'Kết hợp tự học video tình huống trên LMS và hội thảo chuyên đề tập trung tại Giảng đường B201 Trường VBS.',
      createdAt: '2026-01-12T09:05:00.000Z',
      updatedAt: '2026-01-12T09:05:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q3_CDS_ATTT,
      planId: SEED_PHASE2_IDS.ANNUAL_PLANS.PLAN_2026,
      programId: SEED_SPRINT2_IDS.PROGRAMS.CDS_ATTT,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      orgId: null,
      quarter: 'Q3',
      topicTitle:
        'Đào tạo diện rộng Nhận thức ATTT Cấp độ 2 (TCVN 11930:2017) & Phòng chống Phishing TKV',
      deliveryMode: 'ONLINE',
      plannedClasses: 5,
      plannedLearners: 1500,
      allocatedBudget: 850000000,
      status: 'IN_PROGRESS',
      note: 'Áp dụng gói SCORM 2004 bắt buộc cho toàn bộ tài khoản AD-Domain và cán bộ nghiệp vụ 42+ đơn vị.',
      createdAt: '2026-01-12T09:10:00.000Z',
      updatedAt: '2026-01-12T09:10:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ANNUAL_PLAN_ITEMS.Q4_ATLD_CH4,
      planId: SEED_PHASE2_IDS.ANNUAL_PLANS.PLAN_2026,
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      orgId: SEED_ORG_IDS.HL,
      quarter: 'Q4',
      topicTitle:
        'Huấn luyện ATLĐ chuyên sâu: Kiểm soát khí CH4, Thông gió & Thực hành bình tự cứu cuối năm',
      deliveryMode: 'BLENDED',
      plannedClasses: 6,
      plannedLearners: 360,
      allocatedBudget: 1500000000,
      status: 'IN_PROGRESS',
      note: 'Tổ chức huấn luyện thực địa kết hợp sát hạch cuối năm cho khối mỏ hầm lò sâu (-300m) tại Hà Lầm, Núi Béo, Khe Chàm.',
      createdAt: '2026-01-12T09:15:00.000Z',
      updatedAt: '2026-01-12T09:15:00.000Z',
    },
  ];

  const trainingNeedRequests: StoredTrainingNeedRequestRecord[] = [
    {
      id: SEED_PHASE2_IDS.NEED_REQUESTS.HALAM_CGH_PENDING,
      orgId: SEED_ORG_IDS.HL,
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      topicName:
        'Bồi dưỡng vận hành an toàn & bảo dưỡng giàn chống tự hành cơ giới hóa lò chợ -300 Hà Lầm',
      reason:
        'Công ty mới tiếp nhận dây chuyền cơ giới hóa đồng bộ công suất 1,2 triệu tấn/năm cho Công trường KT1 & KT2, cần huấn luyện bổ sung kíp thợ vận hành trước khi vào ca chính thức.',
      targetPositions:
        'Công nhân Khai thác hầm lò bậc 4–6, Công nhân Cơ điện lò chợ, Quản đốc KT1/KT2',
      expectedLearners: 35,
      preferredQuarter: 'Q1',
      estimatedBudget: 68000000,
      status: 'PENDING',
      requestedBy: SEED_USER_IDS.CBQL_HALAM_SQL,
      reviewedBy: null,
      reviewedAt: null,
      decisionNote: null,
      createdAt: '2026-12-13T03:30:00.000Z',
      updatedAt: '2026-12-13T03:30:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.NEED_REQUESTS.CAOSON_XETAI_APPROVED,
      orgId: SEED_ORG_IDS.CS,
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      courseId: null,
      topicName:
        'Huấn luyện chuyên đề: Vận hành an toàn xe tải mỏ tải trọng lớn 90–130 tấn trên đường tầng lộ thiên mùa mưa bão',
      reason:
        'Chuẩn bị chiến dịch phòng chống mưa bão và chống trượt lở tầng khai trường lộ thiên Cao Sơn — Cẩm Phả.',
      targetPositions: 'Lái xe tải mỏ nặng, Quản đốc Công trường Vận tải Ô tô 1, Cán bộ ATVSLĐ',
      expectedLearners: 48,
      preferredQuarter: 'Q2',
      estimatedBudget: 75000000,
      status: 'APPROVED',
      requestedBy: SEED_USER_IDS.HUONG_LT,
      reviewedBy: SEED_USER_IDS.HUONG_LT,
      reviewedAt: '2026-12-14T07:00:00.000Z',
      decisionNote:
        'Đồng ý bổ sung vào lịch mở lớp chuyên đề thực địa Quý II tại khai trường Cao Sơn; giao Khoa Kỹ thuật & An toàn phối hợp giảng viên hiện trường.',
      createdAt: '2026-12-10T04:15:00.000Z',
      updatedAt: '2026-12-14T07:00:00.000Z',
    },
  ];

  const instructorProfiles: StoredInstructorProfileRecord[] = [
    {
      userId: SEED_USER_IDS.GV_VBS_SQL,
      instructorType: 'INTERNAL',
      academicTitle: 'Thạc sĩ Quản trị Kinh doanh',
      specialty:
        'Quản trị sản xuất mỏ, Năng lực Quản đốc Công trường & Định mức Kinh tế - Kỹ thuật TKV',
      bio: '14 năm kinh nghiệm giảng dạy và tư vấn chuẩn hóa quy trình điều hành giao ca 15 phút, quản trị chi phí công đoạn khai thác than cho hơn 30 đơn vị thành viên Tập đoàn TKV.',
      certifications: [
        'Chứng chỉ Giảng viên nguồn Quản trị sản xuất TKV',
        'Chứng chỉ Sư phạm Đào tạo doanh nghiệp nâng cao',
      ],
      hourlyRate: 450000,
      avgRating: 4.85,
      totalReviews: 42,
      isActive: true,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      userId: SEED_USER_IDS.GV_PARTNER_LOCAL,
      instructorType: 'VISITING',
      academicTitle: 'Tiến sĩ Kỹ thuật Mỏ hầm lò',
      specialty:
        'Thông gió mỏ, Kiểm soát khí mê-tan (CH4) theo QCVN 01:2011/BCT & Chỉ huy Ứng cứu sự cố',
      bio: 'Chuyên gia đầu ngành về an toàn khí mỏ và phòng chống cháy nổ hầm lò sâu; cố vấn chuyên môn xây dựng bộ học liệu mô phỏng SCORM bình tự cứu cá nhân cho Trường VBS.',
      certifications: [
        'Giấy chứng nhận Giảng viên huấn luyện ATVSLĐ hạng I — Bộ LĐTBXH',
        'Chuyên gia thẩm định phương án thông gió & phòng nổ khí CH4',
      ],
      hourlyRate: 850000,
      avgRating: 4.92,
      totalReviews: 68,
      isActive: true,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
    {
      userId: SEED_USER_IDS.ADMIN_CNTT,
      instructorType: 'INTERNAL',
      academicTitle: 'Kỹ sư An toàn thông tin',
      specialty:
        'Chuyển đổi số điều hành mỏ thông minh & An toàn thông tin Cấp độ 2 (TCVN 11930:2017)',
      bio: 'Phụ trách hạ tầng học liệu số Trường VBS, trực tiếp biên soạn và giảng dạy chuyên đề bảo mật tài khoản AD-Domain, xác thực MFA 2 lớp và phòng chống tấn công Phishing nội bộ TKV.',
      certifications: [
        'Chứng chỉ Chuyên gia Bảo mật Hệ thống thông tin TCVN 11930:2017',
        'Chứng chỉ Quản trị Hạ tầng Cloud & SOC nội bộ',
      ],
      hourlyRate: 400000,
      avgRating: 4.78,
      totalReviews: 31,
      isActive: true,
      createdAt: BASE_PHASE2_TIME,
      updatedAt: BASE_PHASE2_TIME,
    },
  ];

  const classCosts: StoredClassCostRecord[] = [
    {
      id: SEED_PHASE2_IDS.CLASS_COSTS.AT01_INSTRUCTOR,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      costCategory: 'INSTRUCTOR',
      title: 'Thù lao giảng dạy trực tuyến, giải đáp chuyên đề & chấm bài tự luận ATLĐ Đợt 1/2026',
      amount: 18500000,
      currency: 'VND',
      invoiceRef: 'CT-VBS-2026-1104',
      note: 'Thanh toán thù lao chuyên gia TS. Vũ Hoàng Nam theo định mức giờ giảng và chấm bài tự luận.',
      recordedBy: SEED_USER_IDS.HUONG_LT,
      recordedAt: '2026-11-25T04:00:00.000Z',
      createdAt: '2026-11-25T04:00:00.000Z',
      updatedAt: '2026-11-25T04:00:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.CLASS_COSTS.AT01_MATERIAL,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      costCategory: 'MATERIAL_EQUIP',
      title: 'Chi phí sản xuất bài giảng Video HLS chống tua & gói mô phỏng SCORM 1.2 bình tự cứu',
      amount: 24000000,
      currency: 'VND',
      invoiceRef: 'CT-VBS-2026-1112',
      note: 'Biên tập kịch bản, quay dựng studio và kiểm định an toàn gói SCORM 1.2 tái sử dụng nhiều khóa.',
      recordedBy: SEED_USER_IDS.HUONG_LT,
      recordedAt: '2026-11-28T08:30:00.000Z',
      createdAt: '2026-11-28T08:30:00.000Z',
      updatedAt: '2026-11-28T08:30:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.CLASS_COSTS.AT12_MATERIAL_HL,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      costCategory: 'MATERIAL_EQUIP',
      title: 'Vật tư bình tự cứu mẫu thực hành & hiệu chuẩn bộ máy đo đa khí CH4/CO tại Than Hà Lầm',
      amount: 32500000,
      currency: 'VND',
      invoiceRef: 'CT-HL-2026-1203',
      note: 'Phục vụ buổi huấn luyện thực hành thao tác đeo bình tự cứu cách ly 60 giây tại Hội trường tầng 2 Hà Lầm.',
      recordedBy: SEED_USER_IDS.CBQL_HALAM_SQL,
      recordedAt: '2026-12-10T03:15:00.000Z',
      createdAt: '2026-12-10T03:15:00.000Z',
      updatedAt: '2026-12-10T03:15:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.CLASS_COSTS.QT05_VENUE,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      costCategory: 'VENUE_OTHER',
      title: 'Chi phí giảng đường B201, tài liệu in màu & hậu cần lưu trú học viên lớp Quản đốc K05',
      amount: 28000000,
      currency: 'VND',
      invoiceRef: 'CT-VBS-2026-1209',
      note: 'Bố trí phòng học tập trung, giải khát giữa giờ và lưu trú cho học viên các mỏ vùng Cẩm Phả, Vàng Danh.',
      recordedBy: SEED_USER_IDS.HUONG_LT,
      recordedAt: '2026-12-12T06:45:00.000Z',
      createdAt: '2026-12-12T06:45:00.000Z',
      updatedAt: '2026-12-12T06:45:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.CLASS_COSTS.CDS03_INSTRUCTOR,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      costCategory: 'INSTRUCTOR',
      title: 'Thù lao biên soạn kịch bản diễn tập Phishing & chuyên đề ATTT Cấp độ 2 Đợt 3/2026',
      amount: 12000000,
      currency: 'VND',
      invoiceRef: 'CT-VBS-2026-1214',
      note: 'Chi trả thù lao giảng viên nội bộ tổ chức hội thảo trực tuyến và cập nhật câu hỏi sát hạch TCVN 11930:2017.',
      recordedBy: SEED_USER_IDS.ADMIN_CNTT,
      recordedAt: '2026-12-14T09:00:00.000Z',
      createdAt: '2026-12-14T09:00:00.000Z',
      updatedAt: '2026-12-14T09:00:00.000Z',
    },
  ];

  const attendanceSessions: StoredAttendanceSessionRecord[] = [
    {
      id: SEED_PHASE2_IDS.ATTENDANCE_SESSIONS.QT05_SESSION_01,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      sessionTitle: 'Buổi tập trung 01: Kỹ năng điều hành giao ca 15 phút & Xử lý tình huống hiện trường',
      sessionDate: '2026-12-14',
      startTime: '2026-12-14T01:00:00.000Z',
      endTime: '2026-12-14T04:30:00.000Z',
      roomLocation: 'Giảng đường B201 — Trường QTKD Vinacomin (VBS)',
      qrTokenSecret: 'vbs_qr_sec_qt202605_s01_9f4a2c8d1e7b3056',
      qrExpiresAt: '2026-12-14T01:30:00.000Z',
      qrRotationSeconds: 120,
      lateAfterMinutes: 15,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-13T10:00:00.000Z',
      updatedAt: '2026-12-14T01:00:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ATTENDANCE_SESSIONS.AT12_SESSION_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      sessionTitle: 'Buổi thực hành tập trung: Đo kiểm khí CH4 & Thao tác bình tự cứu cách ly 60 giây',
      sessionDate: '2026-12-20',
      startTime: '2026-12-20T01:00:00.000Z',
      endTime: '2026-12-20T04:30:00.000Z',
      roomLocation: 'Hội trường tầng 2 — Công ty CP Than Hà Lầm (TP. Hạ Long)',
      qrTokenSecret: 'vbs_qr_sec_at202612_s01_7c1d8e3a4b902f61',
      qrExpiresAt: '2027-12-31T16:59:59.000Z',
      qrRotationSeconds: 120,
      lateAfterMinutes: 15,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-15T00:30:00.000Z',
      updatedAt: '2026-12-15T00:30:00.000Z',
    },
  ];

  const attendanceRecords: StoredAttendanceRecord[] = [
    {
      id: SEED_PHASE2_IDS.ATTENDANCE_RECORDS.AN_QT05_PRESENT,
      sessionId: SEED_PHASE2_IDS.ATTENDANCE_SESSIONS.QT05_SESSION_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      status: 'PRESENT',
      checkinMethod: 'QR',
      checkedAt: '2026-12-14T00:56:20.000Z',
      note: 'Điểm danh thành công qua ứng dụng di động VBS E-Learning.',
      updatedBy: null,
      createdAt: '2026-12-14T00:56:20.000Z',
      updatedAt: '2026-12-14T00:56:20.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ATTENDANCE_RECORDS.HUONG_QT05_LATE,
      sessionId: SEED_PHASE2_IDS.ATTENDANCE_SESSIONS.QT05_SESSION_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.HUONG_QT_2026_05,
      status: 'LATE',
      checkinMethod: 'MANUAL',
      checkedAt: '2026-12-14T01:22:10.000Z',
      note: 'Xin phép đến muộn 22 phút do xử lý công văn điều phối ca thi sát hạch Phòng Đào tạo VBS.',
      updatedBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-14T01:22:10.000Z',
      updatedAt: '2026-12-14T01:22:10.000Z',
    },
    {
      id: SEED_PHASE2_IDS.ATTENDANCE_RECORDS.AN_AT12_PRESENT,
      sessionId: SEED_PHASE2_IDS.ATTENDANCE_SESSIONS.AT12_SESSION_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_12,
      status: 'PRESENT',
      checkinMethod: 'QR',
      checkedAt: '2026-12-15T01:02:00.000Z',
      note: 'Đã nhận bình tự cứu mẫu thực hành số #HL-14.',
      updatedBy: null,
      createdAt: '2026-12-15T01:02:00.000Z',
      updatedAt: '2026-12-15T01:02:00.000Z',
    },
  ];

  const discussionThreads: StoredDiscussionThreadRecord[] = [
    {
      id: SEED_PHASE2_IDS.DISCUSSION_THREADS.AT01_CH4_RELAY,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000001',
      authorId: SEED_USER_IDS.HV_HALAM_KT1,
      title: 'Thắc mắc quy trình cắt điện liên động khi đầu đo CH4 báo 1,0% ở luồng gió thải lò chợ',
      body: 'Thưa thầy Vũ Hoàng Nam, tại Công trường KT1 Hà Lầm khi máy khấu đang cắt than ở cuối ca mà cảm biến mê-tan treo tại luồng gió thải chạm ngưỡng 1,0% trong khoảng 15 giây rồi hạ xuống 0,8%, tổ sản xuất có bắt buộc dừng máy khấu và lập biên bản khử khí ngay không ạ?',
      tags: ['QCVN-01-2011', 'khi-metan-CH4', 'an-toan-ham-lo'],
      likesCount: 3,
      likedUserIds: [
        SEED_USER_IDS.GV_PARTNER_LOCAL,
        SEED_USER_IDS.HV_NUIBEO,
        SEED_USER_IDS.HUONG_LT,
      ],
      repliesCount: 2,
      isPinned: true,
      isResolved: true,
      createdAt: '2026-12-06T07:20:00.000Z',
      updatedAt: '2026-12-06T09:30:00.000Z',
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.DISCUSSION_THREADS.QT05_GIAOCA_15P,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      lessonId: '0193b215-0000-7000-8000-000000000007',
      authorId: SEED_USER_IDS.HUONG_LT,
      title: 'Chia sẻ mẫu phiếu kiểm điểm an toàn 5 phút đầu ca cho công trường quy mô trên 45 công nhân',
      body: 'Khi công trường có hơn 45 công nhân chia làm 4 tổ chuyên môn (khấu than, chống xén, cơ điện, vận tải), việc điểm danh kèm kiểm tra trang bị bảo hộ thường kéo dài quá 15 phút. Nhờ thầy Hải gợi ý cách phân cấp cho Tổ trưởng kiểm tra chéo trước giờ giao ca chính thức.',
      tags: ['giao-ca-15-phut', 'quan-doc', 'dieu-hanh-san-xuat'],
      likesCount: 2,
      likedUserIds: [SEED_USER_IDS.GV_VBS_SQL, SEED_USER_IDS.HV_HALAM_KT1],
      repliesCount: 1,
      isPinned: true,
      isResolved: true,
      createdAt: '2026-12-11T03:40:00.000Z',
      updatedAt: '2026-12-11T04:25:00.000Z',
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.DISCUSSION_THREADS.CDS03_MFA_RESET,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      lessonId: '0193b215-0000-7000-8000-000000000009',
      authorId: SEED_USER_IDS.HV_HALAM_KT1,
      title: 'Hướng dẫn cấp lại mã TOTP xác thực 2 lớp khi công nhân thay điện thoại di động mới',
      body: 'Trong phân xưởng em có một số anh em dùng tài khoản cục bộ hoặc đăng nhập ứng dụng di động khi đổi máy điện thoại bị mất ứng dụng Authenticator. Quy trình xin cấp lại MFA đúng chuẩn ATTT Cấp độ 2 cần liên hệ đầu mối nào để không bị khóa tài khoản ạ?',
      tags: ['ATTT-cap-do-2', 'MFA-TOTP', 'ho-tro-tai-khoan'],
      likesCount: 2,
      likedUserIds: [SEED_USER_IDS.ADMIN_CNTT, SEED_USER_IDS.GV_VBS_SQL],
      repliesCount: 1,
      isPinned: false,
      isResolved: true,
      createdAt: '2026-12-13T08:10:00.000Z',
      updatedAt: '2026-12-13T09:00:00.000Z',
      deletedAt: null,
    },
  ];

  const discussionReplies: StoredDiscussionReplyRecord[] = [
    {
      id: SEED_PHASE2_IDS.DISCUSSION_REPLIES.NAM_AT01_ANSWER,
      threadId: SEED_PHASE2_IDS.DISCUSSION_THREADS.AT01_CH4_RELAY,
      authorId: SEED_USER_IDS.GV_PARTNER_LOCAL,
      isInstructorAnswer: true,
      body: 'Chào anh An, câu hỏi rất sát thực tế lò chợ! Theo QCVN 01:2011/BCT, ngay khi nồng độ CH4 ở luồng gió thải chạm 1,0% (dù chỉ trong thời gian ngắn), rơ-le liên động phải ngắt điện máy khấu và tổ sản xuất BẮT BUỘC dừng cắt than ngay, giữ nguyên quạt gió hoạt động, dùng máy đo cầm tay kiểm tra lại túi khí tích tụ ở góc trên lò chợ và báo Trực ban Thông gió xác nhận CH4 ổn định dưới 0,8% mới được đóng điện chạy lại.',
      likesCount: 4,
      createdAt: '2026-12-06T08:05:00.000Z',
      updatedAt: '2026-12-06T08:05:00.000Z',
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.DISCUSSION_REPLIES.BINH_AT01_COMMENT,
      threadId: SEED_PHASE2_IDS.DISCUSSION_THREADS.AT01_CH4_RELAY,
      authorId: SEED_USER_IDS.HV_NUIBEO,
      isInstructorAnswer: false,
      body: 'Cảm ơn thầy Nam và anh An! Tại Than Núi Béo bên em cũng quy định mọi sự kiện đầu đo chạm ngưỡng cảnh báo đều tự động lưu vào nhật ký trạm quan trắc trung tâm nên ca trưởng tuyệt đối phải ghi sổ giao ca để đối chiếu cuối ngày.',
      likesCount: 2,
      createdAt: '2026-12-06T09:30:00.000Z',
      updatedAt: '2026-12-06T09:30:00.000Z',
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.DISCUSSION_REPLIES.HAI_QT05_ANSWER,
      threadId: SEED_PHASE2_IDS.DISCUSSION_THREADS.QT05_GIAOCA_15P,
      authorId: SEED_USER_IDS.GV_VBS_SQL,
      isInstructorAnswer: true,
      body: 'Giải pháp chuẩn TKV đang áp dụng hiệu quả là mô hình "3 phút Tổ trưởng trước giờ G": 4 Tổ trưởng tự kiểm tra thẻ bài, đèn lò, bình tự cứu và nồng độ cồn của tổ mình trước giờ họp giao ca 5 phút. Khi Quản đốc bước vào bục giao ca 15 phút, Tổ trưởng chỉ báo cáo quân số sẵn sàng trong 30 giây, dành trọn 12 phút cho an toàn gương lò và giao khoán định mức ca.',
      likesCount: 3,
      createdAt: '2026-12-11T04:25:00.000Z',
      updatedAt: '2026-12-11T04:25:00.000Z',
      deletedAt: null,
    },
    {
      id: SEED_PHASE2_IDS.DISCUSSION_REPLIES.HAI_CDS03_ANSWER,
      threadId: SEED_PHASE2_IDS.DISCUSSION_THREADS.CDS03_MFA_RESET,
      authorId: SEED_USER_IDS.GV_VBS_SQL,
      isInstructorAnswer: true,
      body: 'Chào bạn An, học viên tuyệt đối không nhập mật khẩu hay mã khôi phục vào bất kỳ đường link lạ nào. Bạn liên hệ CBQL Đào tạo đơn vị xác nhận Mã nhân viên để Quản trị Hệ thống CNTT VBS thực hiện thao tác "Reset MFA" trên cổng quản trị (thao tác này được ghi nhận vào Audit Log), sau đó bạn đăng nhập lại để quét mã QR TOTP mới trên điện thoại mới nhé.',
      likesCount: 3,
      createdAt: '2026-12-13T09:00:00.000Z',
      updatedAt: '2026-12-13T09:00:00.000Z',
      deletedAt: null,
    },
  ];

  const courseFeedbackSurveys: StoredCourseFeedbackSurveyRecord[] = [
    {
      id: SEED_PHASE2_IDS.FEEDBACK_SURVEYS.AT01_FEEDBACK_1,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      enrollmentHash: computeAnonymousEnrollmentHash(SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01),
      ratingStars: 5,
      instructorRating: 5,
      relevanceLevel: 'HIGH',
      comment:
        'Bài giảng video rõ nét và phần mô phỏng SCORM thao tác đeo bình tự cứu rất trực quan, sát thực tế công việc dưới hầm lò. Đề xuất Trường VBS mở thêm nhiều mô phỏng xử lý sự cố trạm quạt gió.',
      createdAt: '2026-12-12T09:15:00.000Z',
    },
    {
      id: SEED_PHASE2_IDS.FEEDBACK_SURVEYS.QT05_FEEDBACK_1,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      enrollmentHash: computeAnonymousEnrollmentHash(SEED_SPRINT2_IDS.ENROLLMENTS.HUONG_QT_2026_05),
      ratingStars: 4,
      instructorRating: 5,
      relevanceLevel: 'HIGH',
      comment:
        'Chuyên đề điều hành giao ca 15 phút và quản trị định mức kinh tế - kỹ thuật giúp Quản đốc hệ thống hóa rất tốt công tác kiểm soát vật tư ca kíp. Mong có thêm tệp biểu mẫu Excel định mức mẫu.',
      createdAt: '2026-12-15T04:20:00.000Z',
    },
  ];

  return {
    competencies,
    positionCompetencies,
    competencyCourses,
    needSurveys,
    needSurveyResponses,
    annualPlans,
    annualPlanItems,
    trainingNeedRequests,
    instructorProfiles,
    classCosts,
    attendanceSessions,
    attendanceRecords,
    discussionThreads,
    discussionReplies,
    courseFeedbackSurveys,
  };
}
