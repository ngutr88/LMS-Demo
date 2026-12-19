import {
  type AiInteractionMode,
  type AiProviderMode,
  type BadgeCriteriaType,
  type OfflineLeaseStatus,
  type OfflineLessonBundleItemDto,
  type RecertAlertStatus,
  type RecertAlertWindow,
  type RewardCategory,
  type RewardRedemptionStatus,
  type XpReasonCode,
} from '@lms/shared-types';
import { SEED_ORG_IDS, SEED_USER_IDS } from './seed-data';
import { SEED_SPRINT2_IDS } from './sprint2-seed-data';
import { SEED_SPRINT4_IDS } from './sprint4-seed-data';
import {
  computeSeedCertificateSha256,
  SEED_SPRINT5_IDS,
  type StoredCertificateRecord,
} from './sprint5-seed-data';

// =============================================================================
// Stored Record Types cho 10 bảng Phase 3 (15-phase3-gamification-offline-ai.sql)
// =============================================================================

export interface StoredXpTransactionRecord {
  id: string;
  learnerId: string;
  orgId: string;
  pointsDelta: number;
  reasonCode: XpReasonCode;
  referenceType: string | null;
  referenceId: string | null;
  description: string | null;
  createdAt: string;
}

export interface StoredBadgeRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: string;
  criteriaType: BadgeCriteriaType;
  thresholdValue: number;
  xpBonus: number;
  createdAt: string;
}

export interface StoredUserBadgeRecord {
  id: string;
  learnerId: string;
  badgeId: string;
  awardedAt: string;
}

export interface StoredRewardItemRecord {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: RewardCategory;
  costXp: number;
  stockQty: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredRewardRedemptionRecord {
  id: string;
  learnerId: string;
  rewardId: string;
  spentXp: number;
  voucherCode: string;
  status: RewardRedemptionStatus;
  note?: string | null;
  redeemedAt: string;
}

export interface StoredOfflinePackageManifest {
  packageCode?: string;
  encryptionAlgo?: 'AES-256-GCM';
  offlineAntiSkipPolicy?: {
    minWatchPct: number;
    maxPlaybackRate: number;
  };
  bundleItems: OfflineLessonBundleItemDto[];
}

export interface StoredOfflineContentPackageRecord {
  id: string;
  packageCode: string;
  courseId: string;
  classId: string | null;
  title: string;
  version: string;
  encryptionAlgo: 'AES-256-GCM';
  keyFingerprint: string;
  manifestJson: StoredOfflinePackageManifest;
  totalSizeBytes: number;
  leaseDurationHours: number;
  status: 'READY' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
}

export interface StoredOfflineDeviceLeaseRecord {
  id: string;
  packageId: string;
  learnerId: string;
  enrollmentId: string | null;
  deviceId: string;
  deviceName: string | null;
  encryptedCek: string;
  leasedAt: string;
  expiresAt: string;
  lastSyncedAt: string | null;
  reviewSeconds?: Record<string, number>;
  revokedAt?: string | null;
  revokedReason?: string | null;
  status: OfflineLeaseStatus;
}

export interface StoredRecertificationAlertRecord {
  id: string;
  certificateId: string;
  learnerId: string;
  orgId: string;
  courseId: string;
  alertWindowDays: RecertAlertWindow;
  daysRemaining: number;
  suggestedClassId: string | null;
  status: RecertAlertStatus;
  notifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAiKnowledgeChunkRecord {
  id: string;
  courseId: string | null;
  materialId: string | null;
  topic: string;
  sourceTitle: string;
  sectionRef: string;
  contentText: string;
  keywords: string[];
  createdAt: string;
}

export interface StoredAiTutorInteractionRecord {
  id: string;
  userId: string;
  courseId: string | null;
  mode: AiInteractionMode;
  promptText: string;
  responseJson: Record<string, unknown>;
  providerMode: AiProviderMode;
  createdAt: string;
}

export interface Phase3SeedSnapshot {
  badges: StoredBadgeRecord[];
  xpTransactions: StoredXpTransactionRecord[];
  userBadges: StoredUserBadgeRecord[];
  rewardItems: StoredRewardItemRecord[];
  rewardRedemptions: StoredRewardRedemptionRecord[];
  offlinePackages: StoredOfflineContentPackageRecord[];
  offlineLeases: StoredOfflineDeviceLeaseRecord[];
  recertificationAlerts: StoredRecertificationAlertRecord[];
  aiKnowledgeChunks: StoredAiKnowledgeChunkRecord[];
  aiTutorInteractions: StoredAiTutorInteractionRecord[];
  historicalCertificates: StoredCertificateRecord[];
}

// =============================================================================
// UUID Đồng bộ 100% với infra/postgres/16-seed-phase3-vbs-tkv.sql (0193b270..0193b279)
// =============================================================================

export const SEED_PHASE3_IDS = {
  BADGES: {
    TAN_BINH: '0193b270-0000-7000-8000-000000000001',
    ATLD_TIEN_PHONG: '0193b270-0000-7000-8000-000000000002',
    THU_KHOA_MO: '0193b270-0000-7000-8000-000000000003',
    CHUYEN_CAN: '0193b270-0000-7000-8000-000000000004',
    CHIA_SE_TRI_THUC: '0193b270-0000-7000-8000-000000000005',
    DI_HOC_DEU: '0193b270-0000-7000-8000-000000000006',
    TOP_5: '0193b270-0000-7000-8000-000000000007',
  },
  XP_TRANSACTIONS: {
    TX_01: '0193b271-0000-7000-8000-000000000001',
    TX_02: '0193b271-0000-7000-8000-000000000002',
    TX_03: '0193b271-0000-7000-8000-000000000003',
    TX_04: '0193b271-0000-7000-8000-000000000004',
    TX_05: '0193b271-0000-7000-8000-000000000005',
    TX_06: '0193b271-0000-7000-8000-000000000006',
    TX_07: '0193b271-0000-7000-8000-000000000007',
    TX_08: '0193b271-0000-7000-8000-000000000008',
    TX_09: '0193b271-0000-7000-8000-000000000009',
    TX_10: '0193b271-0000-7000-8000-000000000010',
    TX_11: '0193b271-0000-7000-8000-000000000011',
    TX_12: '0193b271-0000-7000-8000-000000000012',
    TX_13: '0193b271-0000-7000-8000-000000000013',
    TX_14: '0193b271-0000-7000-8000-000000000014',
    TX_15: '0193b271-0000-7000-8000-000000000015',
    TX_16: '0193b271-0000-7000-8000-000000000016',
    TX_17: '0193b271-0000-7000-8000-000000000017',
    TX_18: '0193b271-0000-7000-8000-000000000018',
  },
  USER_BADGES: {
    AN_TAN_BINH: '0193b272-0000-7000-8000-000000000001',
    AN_THU_KHOA: '0193b272-0000-7000-8000-000000000002',
    AN_CHUYEN_CAN: '0193b272-0000-7000-8000-000000000003',
    AN_ATLD: '0193b272-0000-7000-8000-000000000004',
    BINH_TAN_BINH: '0193b272-0000-7000-8000-000000000005',
    HUONG_CHIA_SE: '0193b272-0000-7000-8000-000000000006',
    HUONG_TAN_BINH: '0193b272-0000-7000-8000-000000000007',
  },
  REWARD_ITEMS: {
    SOTAY_QCVN01: '0193b273-0000-7000-8000-000000000001',
    CANTEEN_CA1: '0193b273-0000-7000-8000-000000000002',
    BINHNHIET_ATLD: '0193b273-0000-7000-8000-000000000003',
    DANHHIEU_DAISU_SO: '0193b273-0000-7000-8000-000000000004',
  },
  REWARD_REDEMPTIONS: {
    AN_SOTAY_QCVN01: '0193b274-0000-7000-8000-000000000001',
  },
  OFFLINE_PACKAGES: {
    PKG_ATLD_BASE_V1: '0193b275-0000-7000-8000-000000000001',
    PKG_ATLD_HL_V1: '0193b275-0000-7000-8000-000000000002',
  },
  OFFLINE_LEASES: {
    AN_TAB_KT1_HL: '0193b276-0000-7000-8000-000000000001',
  },
  RECERTIFICATION: {
    ALERT_BINH_60D: '0193b277-0000-7000-8000-000000000001',
    ALERT_BINH_30D: '0193b277-0000-7000-8000-000000000002',
    CERT_VBS_2025_0088: '0193b277-0000-7000-8000-000000000088',
    CLASS_AT_2025_01: '0193b277-0000-7000-8000-000000000101',
    ENROLLMENT_BINH_AT_2025_01: '0193b277-0000-7000-8000-000000000102',
  },
  AI_KNOWLEDGE_CHUNKS: {
    CHUNK_01_CH4: '0193b278-0000-7000-8000-000000000001',
    CHUNK_02_CO_O2: '0193b278-0000-7000-8000-000000000002',
    CHUNK_03_THONG_GIO: '0193b278-0000-7000-8000-000000000003',
    CHUNK_04_BINH_TU_CUU: '0193b278-0000-7000-8000-000000000004',
    CHUNK_05_CHONG_GIU_CGH: '0193b278-0000-7000-8000-000000000005',
    CHUNK_06_DIEN_EX_NO_MIN: '0193b278-0000-7000-8000-000000000006',
    CHUNK_07_GIAO_CA_15P: '0193b278-0000-7000-8000-000000000007',
    CHUNK_08_ATTT_LEVEL2: '0193b278-0000-7000-8000-000000000008',
  },
  AI_TUTOR_INTERACTIONS: {
    AN_TUTOR_CH4: '0193b279-0000-7000-8000-000000000001',
    NAM_QUIZ_THONG_GIO: '0193b279-0000-7000-8000-000000000002',
  },
} as const;

export function createPhase3SeedSnapshot(): Phase3SeedSnapshot {
  const badges: StoredBadgeRecord[] = [
    {
      id: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      code: 'BDG-TAN-BINH',
      name: 'Tân binh Kỷ luật & Đồng tâm',
      description:
        'Chinh phục mốc 200 XP học tập đầu tiên trên hệ thống E-Learning VBS, khởi đầu hành trình rèn luyện chuẩn mực người thợ mỏ TKV.',
      iconKey: 'helmet',
      criteriaType: 'XP_MILESTONE',
      thresholdValue: 200,
      xpBonus: 50,
      createdAt: '2026-11-01T00:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.ATLD_TIEN_PHONG,
      code: 'BDG-ATLD-TIEN-PHONG',
      name: 'Chiến sĩ Tiên phong ATLĐ Mỏ',
      description:
        'Hoàn thành 100% học liệu bắt buộc chống tua nhanh và được cấp Chứng nhận Huấn luyện ATVSLĐ mỏ hầm lò đạt chuẩn Nghị định 44/2016/NĐ-CP.',
      iconKey: 'shield-check',
      criteriaType: 'SAFETY_CHAMPION',
      thresholdValue: 1,
      xpBonus: 150,
      createdAt: '2026-11-01T00:05:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.THU_KHOA_MO,
      code: 'BDG-THU-KHOA-MO',
      name: 'Thủ khoa Sát hạch Vùng Mỏ',
      description:
        'Đạt từ 95% tổng điểm trở lên trong kỳ thi sát hạch trực tuyến có giám sát chống gian lận BROWSER_GUARD của Trường VBS.',
      iconKey: 'trophy',
      criteriaType: 'EXAM_EXCELLENCE',
      thresholdValue: 95,
      xpBonus: 200,
      createdAt: '2026-11-01T00:10:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.CHUYEN_CAN,
      code: 'BDG-CHUYEN-CAN',
      name: 'Thợ mỏ Chuyên cần Tiêu biểu',
      description:
        'Hoàn thành trọn vẹn tối thiểu 01 khóa đào tạo chính thức đúng tiến độ kế hoạch giao của đơn vị thành viên TKV.',
      iconKey: 'medal',
      criteriaType: 'COURSES_COMPLETED',
      thresholdValue: 1,
      xpBonus: 100,
      createdAt: '2026-11-01T00:15:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.CHIA_SE_TRI_THUC,
      code: 'BDG-CHIA-SE-TRI-THUC',
      name: 'Cố vấn Chia sẻ Tri thức Mỏ',
      description:
        'Đóng góp câu hỏi tình huống thực tiễn hoặc kinh nghiệm điều hành sản xuất an toàn hữu ích được Giảng viên VBS xác nhận trên diễn đàn.',
      iconKey: 'messages',
      criteriaType: 'FORUM_CONTRIBUTOR',
      thresholdValue: 1,
      xpBonus: 80,
      createdAt: '2026-11-01T00:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.DI_HOC_DEU,
      code: 'BDG-DI-HOC-DEU',
      name: 'Chuyên cần',
      description: 'Điểm danh đúng giờ trong ít nhất 3 buổi học.',
      iconKey: 'calendar-check',
      criteriaType: 'ATTENDANCE_COUNT',
      thresholdValue: 3,
      xpBonus: 60,
      createdAt: '2026-11-01T00:25:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.BADGES.TOP_5,
      code: 'BDG-TOP-5',
      name: 'Top 5 đơn vị',
      description: 'Lọt vào Top 5 tháng khi có ít nhất 5 người tích lũy XP trong đơn vị.',
      iconKey: 'award',
      criteriaType: 'UNIT_TOP_FIVE',
      thresholdValue: 1,
      xpBonus: 0,
      createdAt: '2026-11-01T00:30:00.000Z',
    },
  ];

  const rewardItems: StoredRewardItemRecord[] = [
    {
      id: SEED_PHASE3_IDS.REWARD_ITEMS.SOTAY_QCVN01,
      code: 'RWD-SOTAY-QCVN01',
      title: 'Sổ tay bỏ túi chống thấm: Quy chuẩn QCVN 01:2011/BCT & Bảng tra nhanh khí mỏ',
      description:
        'Ấn phẩm chuyên khảo của Trường VBS in trên giấy nhựa tổng hợp chống thấm nước, chống bám bụi than để kỹ sư, ca trưởng tra cứu nhanh ngưỡng CH4, CO, H2S ngay tại nhà giao ca.',
      category: 'LEARNING_MATERIAL',
      costXp: 200,
      stockQty: 119,
      isActive: true,
      createdAt: '2026-11-05T01:00:00.000Z',
      updatedAt: '2026-12-13T04:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.REWARD_ITEMS.CANTEEN_CA1,
      code: 'RWD-CANTEEN-CA1',
      title: 'Voucher suất ăn tự chọn bồi dưỡng sau ca lò & nước khoáng mặn Quang Hanh',
      description:
        'Phiếu điện tử sử dụng tại hệ thống Nhà ăn tự chọn / Căng-tin các đơn vị sản xuất than vùng Hạ Long, Cẩm Phả, Uông Bí và Giảng đường Trường VBS.',
      category: 'CANTEEN_VOUCHER',
      costXp: 300,
      stockQty: 200,
      isActive: true,
      createdAt: '2026-11-05T01:05:00.000Z',
      updatedAt: '2026-11-05T01:05:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.REWARD_ITEMS.BINHNHIET_ATLD,
      code: 'RWD-BINHNHIET-ATLD',
      title: 'Bộ bình giữ nhiệt Inox 316 khắc laser VBS–TKV & túi đeo bảo hộ phản quang',
      description:
        'Quà tặng khích lệ phong trào tự học trực tuyến dành cho công nhân, cán bộ kỹ thuật tích cực hoàn thành sớm chương trình huấn luyện an toàn hàng quý.',
      category: 'SAFETY_GEAR_GIFT',
      costXp: 550,
      stockQty: 45,
      isActive: true,
      createdAt: '2026-11-05T01:10:00.000Z',
      updatedAt: '2026-11-05T01:10:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.REWARD_ITEMS.DANHHIEU_DAISU_SO,
      code: 'RWD-DANHHIEU-DAISU-SO',
      title: 'Chứng nhận Vinh danh "Đại sứ Học tập Số & An toàn Vùng Mỏ TKV"',
      description:
        'Danh hiệu vinh danh gắn trên Hồ sơ năng lực cá nhân và Bảng vàng thi đua quý gửi Phòng TCLĐ đơn vị làm căn cứ xét thưởng sáng kiến - học tập cuối năm.',
      category: 'HONOR_TITLE',
      costXp: 800,
      stockQty: 30,
      isActive: true,
      createdAt: '2026-11-05T01:15:00.000Z',
      updatedAt: '2026-11-05T01:15:00.000Z',
    },
  ];

  const userBadges: StoredUserBadgeRecord[] = [
    {
      id: SEED_PHASE3_IDS.USER_BADGES.AN_TAN_BINH,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      badgeId: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      awardedAt: '2026-11-12T09:50:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.AN_THU_KHOA,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      badgeId: SEED_PHASE3_IDS.BADGES.THU_KHOA_MO,
      awardedAt: '2026-12-12T04:15:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.AN_CHUYEN_CAN,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      badgeId: SEED_PHASE3_IDS.BADGES.CHUYEN_CAN,
      awardedAt: '2026-12-12T08:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.AN_ATLD,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      badgeId: SEED_PHASE3_IDS.BADGES.ATLD_TIEN_PHONG,
      awardedAt: '2026-12-12T08:32:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.BINH_TAN_BINH,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      badgeId: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      awardedAt: '2026-11-20T07:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.HUONG_CHIA_SE,
      learnerId: SEED_USER_IDS.HUONG_LT,
      badgeId: SEED_PHASE3_IDS.BADGES.CHIA_SE_TRI_THUC,
      awardedAt: '2026-12-11T04:30:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.USER_BADGES.HUONG_TAN_BINH,
      learnerId: SEED_USER_IDS.HUONG_LT,
      badgeId: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      awardedAt: '2026-12-13T02:45:00.000Z',
    },
  ];

  const rewardRedemptions: StoredRewardRedemptionRecord[] = [
    {
      id: SEED_PHASE3_IDS.REWARD_REDEMPTIONS.AN_SOTAY_QCVN01,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      rewardId: SEED_PHASE3_IDS.REWARD_ITEMS.SOTAY_QCVN01,
      spentXp: 200,
      voucherCode: 'VBS-RWD-2026-HL0145',
      status: 'ISSUED',
      note: null,
      redeemedAt: '2026-12-13T04:00:00.000Z',
    },
  ];

  const xpTransactions: StoredXpTransactionRecord[] = [
    // A. Nguyễn Văn An (Công trường KT1 - Than Hà Lầm)
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_01,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 80,
      reasonCode: 'LESSON_COMPLETED',
      referenceType: 'LESSON',
      referenceId: '0193b215-0000-7000-8000-000000000001',
      description:
        'Hoàn thành 100% Bài 1.1: Tổng quan Nghị định 44/2016/NĐ-CP và trách nhiệm an toàn hầm lò',
      createdAt: '2026-11-10T08:31:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_02,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 120,
      reasonCode: 'LESSON_COMPLETED',
      referenceType: 'LESSON',
      referenceId: '0193b215-0000-7000-8000-000000000002',
      description:
        'Hoàn thành mô phỏng SCORM 1.2: Nhận diện nguy cơ khí mỏ và kiểm tra bình tự cứu cá nhân (92/100đ)',
      createdAt: '2026-11-12T09:46:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_03,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 50,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      description: 'Thưởng đạt Huy hiệu "Tân binh Kỷ luật & Đồng tâm" (cán mốc 200 XP)',
      createdAt: '2026-11-12T09:50:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_04,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 60,
      reasonCode: 'DISCUSSION_HELPFUL',
      referenceType: 'DISCUSSION_THREAD',
      referenceId: '0193b262-0000-7000-8000-000000000001',
      description:
        'Chủ đề hỏi đáp thực tiễn cắt điện liên động khí CH4 1,0% được Giảng viên ghim tiêu biểu',
      createdAt: '2026-12-06T08:10:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_05,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 250,
      reasonCode: 'EXAM_PASSED',
      referenceType: 'EXAM_ATTEMPT',
      referenceId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      description:
        'Vượt qua kỳ thi sát hạch cuối khóa Nhập môn ATLĐ mỏ hầm lò với điểm số Xuất sắc (9,75/10)',
      createdAt: '2026-12-12T04:12:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_06,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 200,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.THU_KHOA_MO,
      description: 'Thưởng đạt Huy hiệu "Thủ khoa Sát hạch Vùng Mỏ" (>= 95% điểm sát hạch)',
      createdAt: '2026-12-12T04:15:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_07,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 100,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.CHUYEN_CAN,
      description: 'Thưởng đạt Huy hiệu "Thợ mỏ Chuyên cần Tiêu biểu" (hoàn thành lớp AT-2026-01)',
      createdAt: '2026-12-12T08:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_08,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 300,
      reasonCode: 'CERT_ISSUED',
      referenceType: 'CERTIFICATE',
      referenceId: SEED_SPRINT5_IDS.CERTIFICATES.VBS_2026_0001,
      description:
        'Được cấp Giấy chứng nhận huấn luyện ATVSLĐ điện tử VBS-2026-0001 (hiệu lực 24 tháng)',
      createdAt: '2026-12-12T08:30:30.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_09,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: 150,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.ATLD_TIEN_PHONG,
      description: 'Thưởng đạt Huy hiệu "Chiến sĩ Tiên phong ATLĐ Mỏ"',
      createdAt: '2026-12-12T08:32:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_10,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      orgId: SEED_ORG_IDS.HL_KT1,
      pointsDelta: -200,
      reasonCode: 'REWARD_REDEEM',
      referenceType: 'REWARD_REDEMPTION',
      referenceId: SEED_PHASE3_IDS.REWARD_REDEMPTIONS.AN_SOTAY_QCVN01,
      description:
        'Đổi 200 XP nhận Sổ tay bỏ túi chống thấm QCVN 01:2011/BCT (Mã voucher: VBS-RWD-2026-HL0145)',
      createdAt: '2026-12-13T04:00:00.000Z',
    },
    // B. Trần Thị Bình (Công trường KT1 - Than Núi Béo)
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_11,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      pointsDelta: 160,
      reasonCode: 'CERT_ISSUED',
      referenceType: 'CERTIFICATE',
      referenceId: SEED_PHASE3_IDS.RECERTIFICATION.CERT_VBS_2025_0088,
      description:
        'Tích lũy chứng nhận huấn luyện chuyên sâu Khí mỏ & Thông gió VBS-2025-0088',
      createdAt: '2026-10-15T03:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_12,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      pointsDelta: 80,
      reasonCode: 'LESSON_COMPLETED',
      referenceType: 'LESSON',
      referenceId: '0193b215-0000-7000-8000-000000000001',
      description: 'Hoàn thành Bài 1.1: Tổng quan Nghị định 44/2016/NĐ-CP tại lớp AT-2026-01',
      createdAt: '2026-11-20T07:16:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_13,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      pointsDelta: 50,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.TAN_BINH,
      description: 'Thưởng đạt Huy hiệu "Tân binh Kỷ luật & Đồng tâm"',
      createdAt: '2026-11-20T07:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_14,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      pointsDelta: 60,
      reasonCode: 'DISCUSSION_HELPFUL',
      referenceType: 'DISCUSSION_REPLY',
      referenceId: '0193b263-0000-7000-8000-000000000002',
      description:
        'Chia sẻ quy trình đối chiếu nhật ký trạm quan trắc khí tự động tại Công ty CP Than Núi Béo',
      createdAt: '2026-12-06T09:35:00.000Z',
    },
    // C. Lê Thu Hương (Phòng Đào tạo - Trường VBS)
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_15,
      learnerId: SEED_USER_IDS.HUONG_LT,
      orgId: SEED_ORG_IDS.VBS_PDT,
      pointsDelta: 90,
      reasonCode: 'DISCUSSION_HELPFUL',
      referenceType: 'DISCUSSION_THREAD',
      referenceId: '0193b262-0000-7000-8000-000000000002',
      description:
        'Chia sẻ mẫu phiếu kiểm điểm an toàn 5 phút đầu ca cho công trường > 45 công nhân',
      createdAt: '2026-12-11T04:26:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_16,
      learnerId: SEED_USER_IDS.HUONG_LT,
      orgId: SEED_ORG_IDS.VBS_PDT,
      pointsDelta: 80,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: SEED_PHASE3_IDS.BADGES.CHIA_SE_TRI_THUC,
      description: 'Thưởng đạt Huy hiệu "Cố vấn Chia sẻ Tri thức Mỏ"',
      createdAt: '2026-12-11T04:30:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_17,
      learnerId: SEED_USER_IDS.HUONG_LT,
      orgId: SEED_ORG_IDS.VBS_PDT,
      pointsDelta: 180,
      reasonCode: 'EXAM_PASSED',
      referenceType: 'EXAM_ATTEMPT',
      referenceId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      description:
        'Đạt điểm phần thi khách quan lớp Bồi dưỡng Quản đốc Công trường TKV K05 (7,33/10)',
      createdAt: '2026-12-13T02:40:00.000Z',
    },
    // D. Phạm Văn Hùng (CBQL Đào tạo - Công ty CP Than Hà Lầm)
    {
      id: SEED_PHASE3_IDS.XP_TRANSACTIONS.TX_18,
      learnerId: SEED_USER_IDS.CBQL_HALAM_SQL,
      orgId: SEED_ORG_IDS.HL,
      pointsDelta: 150,
      reasonCode: 'DISCUSSION_HELPFUL',
      referenceType: 'QUESTION_BANK',
      referenceId: SEED_SPRINT4_IDS.QUESTIONS.Q13_HALAM_PRIVATE_SINGLE,
      description:
        'Đóng góp tình huống sát hạch vận hành giàn chống tự hành cơ giới hóa mức -300 Than Hà Lầm',
      createdAt: '2026-12-03T04:05:00.000Z',
    },
  ];

  const offlinePackages: StoredOfflineContentPackageRecord[] = [
    {
      id: SEED_PHASE3_IDS.OFFLINE_PACKAGES.PKG_ATLD_BASE_V1,
      packageCode: 'PKG-ATLD-BASE-V1',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      title: 'Gói học ngoại tuyến: Nhập môn ATVSLĐ mỏ hầm lò & Thao tác bình tự cứu 60 giây',
      version: '1.0.0',
      encryptionAlgo: 'AES-256-GCM',
      keyFingerprint:
        'sha256:8f4e2b9a1c7d3056e9a04c2b7d1f6e83a5c9b0d2f4e6a8c1d3b5f7a9c2e4d6b8',
      manifestJson: {
        packageCode: 'PKG-ATLD-BASE-V1',
        encryptionAlgo: 'AES-256-GCM',
        offlineAntiSkipPolicy: { minWatchPct: 95, maxPlaybackRate: 1.0 },
        bundleItems: [
          {
            lessonId: '0193b215-0000-7000-8000-000000000001',
            title:
              'Bài 1.1: Tổng quan Nghị định 44/2016/NĐ-CP và trách nhiệm an toàn hầm lò',
            materialType: 'PDF',
            durationSeconds: 900,
            summaryText:
              'Hệ thống hóa quyền từ chối làm việc khi gương lò mất an toàn, quy trình kiểm tra thẻ bài - đèn lò - bình tự cứu và 5 bước giao nhận ca đầu giếng.',
            keySafetyPoints: [
              '100% nhân sự Nhóm 3 hầm lò phải có thẻ/chứng nhận ATVSLĐ còn hiệu lực (định kỳ 24 tháng).',
              'Tuyệt đối cấm mang thuốc lá, bật lửa và thiết bị điện tử không phòng nổ (Ex) qua cửa giếng.',
              'Kiểm tra tình trạng nóc lò, vì chống và đo khí trước khi cho máy móc hoạt động.',
            ],
            encryptedPayloadBase64:
              'QUVTMjU2R0NNLUVOQy1WQlMtUEtHLUFUTEQtQkFTRS1MMTEtTkQ0NC0yMDE2',
            sha256Checksum:
              '3a7f9c1e5b2d8046c9e1a3f5b7d9e0c2a4f6b8d0e2c4a6f8b1d3e5a7c9f0b2d4',
          },
          {
            lessonId: '0193b215-0000-7000-8000-000000000002',
            title: 'Bài 2.1: Nhận diện nguy cơ khí mỏ và kiểm tra bình tự cứu cá nhân',
            materialType: 'SCORM_12',
            durationSeconds: 1200,
            summaryText:
              'Hướng dẫn kiểm tra chỉ thị độ ẩm, kẹp niêm phong bình tự cứu cách ly và quy trình 6 bước đeo bình trong tối đa 60 giây khi có cháy nổ khí mỏ.',
            keySafetyPoints: [
              'Hoàn tất mở bình, ngậm ống thở, kẹp mũi và đeo dây cố định trong không quá 60 giây.',
              'Không tháo ống ngậm khi vỏ bình nóng lên (phản ứng sinh oxy hóa học đang hoạt động bình thường).',
              'Di chuyển bình tĩnh ngược chiều luồng gió bẩn để ra tuyến luồng gió sạch.',
            ],
            encryptedPayloadBase64:
              'QUVTMjU2R0NNLUVOQy1WQlMtUEtHLUFUTEQtQkFTRS1MMjEtQklOSFRVQ1VVLTYwUw==',
            sha256Checksum:
              '7c2e4a6f8b0d1e3c5a7f9b2d4e6c8a0f1b3d5e7c9a2f4b6d8e0c1a3f5b7d9e2a',
          },
        ],
      },
      totalSizeBytes: 52250000,
      leaseDurationHours: 168,
      status: 'READY',
      createdAt: '2026-12-01T03:00:00.000Z',
      updatedAt: '2026-12-01T03:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.OFFLINE_PACKAGES.PKG_ATLD_HL_V1,
      packageCode: 'PKG-ATLD-HL-V1',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      title:
        'Gói học ngoại tuyến: Kiểm soát khí CH4 (QCVN 01:2011/BCT) & Thông gió hầm lò sâu',
      version: '1.1.0',
      encryptionAlgo: 'AES-256-GCM',
      keyFingerprint:
        'sha256:5d9a1c3e7f2b4068a1c3e5f7b9d0e2a4c6e8f0b2d4a6c8e1f3a5b7c9d1e3f5a7',
      manifestJson: {
        packageCode: 'PKG-ATLD-HL-V1',
        encryptionAlgo: 'AES-256-GCM',
        offlineAntiSkipPolicy: { minWatchPct: 95, maxPlaybackRate: 1.0 },
        bundleItems: [
          {
            lessonId: '0193b215-0000-7000-8000-000000000003',
            title: 'Bài 1.1: Cơ chế phát sinh và phương pháp đo kiểm khí mê-tan (CH4)',
            materialType: 'VIDEO_HLS',
            durationSeconds: 1800,
            summaryText:
              'Video HLS nén chuẩn 360p ngoại tuyến trình bày đặc tính khí CH4 nhẹ hơn không khí (0,554), vị trí đặt đầu đo cách nóc lò 10–20cm và ngưỡng cắt điện 1,0%.',
            keySafetyPoints: [
              'Giới hạn nổ mạnh của CH4 trong không khí nằm trong khoảng 5% đến 16% thể tích.',
              'Luồng gió thải lò chợ/gương đào lò đạt 1,0% CH4 phải cắt điện máy khấu ngay lập tức.',
              'Đạt 1,5% CH4 tại gương sản xuất phải dừng việc, rút toàn bộ người ra luồng gió sạch và rào chắn.',
            ],
            encryptedPayloadBase64:
              'QUVTMjU2R0NNLUVOQy1WQlMtUEtHLUFUTEQtSEwtTDExLVZJREVPLUhMUy1DSDQ=',
            sha256Checksum:
              '9e1c3a5f7b9d2e4c6a8f0b1d3e5c7a9f2b4d6e8c0a1f3b5d7e9c2a4f6b8d0e1c',
          },
          {
            lessonId: '0193b215-0000-7000-8000-000000000004',
            title: 'Bài 1.2: Tài liệu tra cứu QCVN 01:2011/BCT — Ngưỡng cảnh báo khí độc',
            materialType: 'PDF',
            durationSeconds: 900,
            summaryText:
              'Bảng tra cứu giới hạn nồng độ tối đa cho phép của khí CO (0,0024%), H2S (0,00066%), SO2 (0,0005%), NO2 (0,00025%) và nồng độ O2 tối thiểu >= 20%.',
            keySafetyPoints: [
              'Hàm lượng Oxy (O2) tại nơi có người làm việc trong hầm lò không được thấp hơn 20% thể tích.',
              'Nồng độ khí CO không được vượt quá 0,0024% (24 ppm) trong suốt ca làm việc.',
              'Đo khí CO2 ở sát nền lò (cách nền 20–30cm) do tỷ trọng CO2 nặng gấp 1,52 lần không khí.',
            ],
            encryptedPayloadBase64:
              'QUVTMjU2R0NNLUVOQy1WQlMtUEtHLUFUTEQtSEwtTDEyLVFDVk4wMS1QREY=',
            sha256Checksum:
              '4b6d8f0a2c4e6a8c0e2f4a6b8d0c2e4f6a8b0d2e4c6a8f0b2d4e6c8a0f2b4d6e',
          },
          {
            lessonId: '0193b215-0000-7000-8000-000000000005',
            title: 'Bài 2.1: Quy trình vận hành trạm quạt gió chính & thông gió cục bộ',
            materialType: 'SLIDE',
            durationSeconds: 900,
            summaryText:
              'Quy chuẩn lắp đặt quạt cục bộ ở luồng gió sạch cách cửa lò độc đầu >= 10m, khoảng cách từ miệng ống gió tới gương lò không quá 8m (với mỏ có khí CH4).',
            keySafetyPoints: [
              'Quạt gió cục bộ phải chạy liên tục 24/24h và có liên động điện với thiết bị trong gương lò độc đầu.',
              'Cấm dùng 1 quạt cục bộ thông gió đồng thời cho 2 gương lò độc đầu mà không có thiết kế thẩm định.',
              'Khi quạt cục bộ ngừng chạy do mất điện phải rút người ra luồng gió chính, đo khí đạt chuẩn mới được khôi phục.',
            ],
            encryptedPayloadBase64:
              'QUVTMjU2R0NNLUVOQy1WQlMtUEtHLUFUTEQtSEwtTDIxLVRIT05HR0lPLVNMSURF',
            sha256Checksum:
              '1f3a5c7e9b0d2f4a6c8e0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a',
          },
        ],
      },
      totalSizeBytes: 201250000,
      leaseDurationHours: 168,
      status: 'READY',
      createdAt: '2026-12-10T02:00:00.000Z',
      updatedAt: '2026-12-12T05:00:00.000Z',
    },
  ];

  const offlineLeases: StoredOfflineDeviceLeaseRecord[] = [
    {
      id: SEED_PHASE3_IDS.OFFLINE_LEASES.AN_TAB_KT1_HL,
      packageId: SEED_PHASE3_IDS.OFFLINE_PACKAGES.PKG_ATLD_HL_V1,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_12,
      deviceId: 'tkv-hl-android-tab-kt1-07',
      deviceName: 'Máy tính bảng học tập Nhà giao ca KT1 - Than Hà Lầm',
      encryptedCek: 'aes256gcm:cek:v1:dGt2LWhsLWt0MS1vZmZsaW5lLWNlay1zZWVkLTIwMjY=',
      leasedAt: '2026-12-15T01:00:00.000Z',
      expiresAt: '2026-12-22T01:00:00.000Z',
      lastSyncedAt: '2026-12-16T00:30:00.000Z',
      revokedAt: null,
      revokedReason: null,
      status: 'ACTIVE',
    },
  ];

  // Chứng chỉ mẫu VBS-2025-0088 của Trần Thị Bình hết hạn 10/01/2027 (khớp 16-seed-phase3-vbs-tkv.sql §7b)
  const cert2025Hash = computeSeedCertificateSha256(
    'VBS-2025-0088|0193b204-0000-7000-8000-000000000008|20260289|ATLD-HL-02|AT-2025-01|2025-01-10T08:00:00Z|2027-01-10T08:00:00Z',
  );

  const historicalCertificates: StoredCertificateRecord[] = [
    {
      id: SEED_PHASE3_IDS.RECERTIFICATION.CERT_VBS_2025_0088,
      certCode: 'VBS-2025-0088',
      serialYear: 2025,
      serialNumber: 88,
      enrollmentId: SEED_PHASE3_IDS.RECERTIFICATION.ENROLLMENT_BINH_AT_2025_01,
      completionReviewId: null,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      classId: SEED_PHASE3_IDS.RECERTIFICATION.CLASS_AT_2025_01,
      templateId: SEED_SPRINT5_IDS.TEMPLATES.TPL_ATLD_24M,
      issuedAt: '2025-01-10T08:00:00.000Z',
      expiresAt: '2027-01-10T08:00:00.000Z',
      validityMonths: 24,
      pdfStorageKey: 'certificates/2025/VBS-2025-0088.pdf',
      verificationHash: cert2025Hash,
      signatureMode: 'QR_SEAL',
      qrVerifyUrl: 'https://lms.vbs.edu.vn/xac-thuc/VBS-2025-0088',
      snapshotPayload: {
        certCode: 'VBS-2025-0088',
        holderFullName: 'Trần Thị Bình',
        holderEmployeeCode: '20260289',
        holderEmployeeCodeMasked: '2026****',
        positionName: 'Cán bộ An toàn - Vệ sinh lao động',
        orgId: SEED_ORG_IDS.NB_KT1,
        orgCode: 'NB-KT1',
        orgName: 'Công trường Khai thác 1 - Than Núi Béo',
        parentOrgCode: 'NB',
        parentOrgName: 'Công ty Cổ phần Than Núi Béo - Vinacomin',
        programCode: 'PRG-ATLD-MO',
        programName: 'Huấn luyện An toàn vệ sinh lao động & Kỹ thuật mỏ hầm lò',
        programCategory: 'An toàn & Kỹ thuật mỏ',
        courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
        courseCode: 'ATLD-HL-02',
        courseTitle:
          'Huấn luyện ATLĐ chuyên sâu: Thông gió, Khí mỏ CH4 & Ứng cứu sự cố hầm lò',
        estimatedHours: 16.0,
        classId: SEED_PHASE3_IDS.RECERTIFICATION.CLASS_AT_2025_01,
        classCode: 'AT-2025-01',
        className:
          'Lớp Huấn luyện ATLĐ Chuyên sâu Khí mỏ & Thông gió — Đợt 1/2025 (Than Núi Béo)',
        finalWeightedScore: 91.0,
        finalExamScore: 9.0,
        gradeRank: 'Xuất sắc',
        validityMonths: 24,
        issuedAt: '2025-01-10T08:00:00.000Z',
        expiresAt: '2027-01-10T08:00:00.000Z',
        templateCode: 'TPL-ATLD-24M',
        templateName: 'Chứng nhận Huấn luyện ATVSLĐ Mỏ Hầm lò — Hiệu lực 24 tháng',
        titleText: 'GIẤY CHỨNG NHẬN HUẤN LUYỆN AN TOÀN VỆ SINH LAO ĐỘNG',
        issuerName: 'TRƯỜNG QUẢN TRỊ KINH DOANH - VINACOMIN (VBS)',
        signerName: 'TS. Nguyễn Văn Hiệu',
        signerTitle: 'Hiệu trưởng Trường Quản trị Kinh doanh - Vinacomin (VBS)',
        issuerOrganization: 'Trường Quản trị Kinh doanh - Vinacomin (VBS)',
      },
      status: 'VALID',
      issuedBy: SEED_USER_IDS.HUONG_LT,
      revokedBy: null,
      revokedReason: null,
      revokedAt: null,
      createdAt: '2025-01-10T08:00:00.000Z',
      updatedAt: '2025-01-10T08:00:00.000Z',
    },
  ];

  const recertificationAlerts: StoredRecertificationAlertRecord[] = [
    {
      id: SEED_PHASE3_IDS.RECERTIFICATION.ALERT_BINH_60D,
      certificateId: SEED_PHASE3_IDS.RECERTIFICATION.CERT_VBS_2025_0088,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      alertWindowDays: 60,
      daysRemaining: 25,
      suggestedClassId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      status: 'NOTIFIED',
      notifiedAt: '2026-11-11T02:00:00.000Z',
      createdAt: '2026-11-11T02:00:00.000Z',
      updatedAt: '2026-12-16T01:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.RECERTIFICATION.ALERT_BINH_30D,
      certificateId: SEED_PHASE3_IDS.RECERTIFICATION.CERT_VBS_2025_0088,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      orgId: SEED_ORG_IDS.NB_KT1,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      alertWindowDays: 30,
      daysRemaining: 25,
      suggestedClassId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      status: 'PENDING',
      notifiedAt: null,
      createdAt: '2026-12-16T01:00:00.000Z',
      updatedAt: '2026-12-16T01:00:00.000Z',
    },
  ];

  const aiKnowledgeChunks: StoredAiKnowledgeChunkRecord[] = [
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_01_CH4,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      materialId: SEED_SPRINT2_IDS.MATERIALS.VIDEO_CH4,
      topic: 'Kiểm soát khí Mê-tan (CH4)',
      sourceTitle:
        'Quy chuẩn kỹ thuật quốc gia QCVN 01:2011/BCT về An toàn trong khai thác than hầm lò',
      sectionRef: 'QCVN 01:2011/BCT — Chương III, Điều 42 & Điều 45',
      contentText:
        'Khí mê-tan (CH4) không màu, không mùi, nhẹ hơn không khí (tỷ trọng 0,554) nên thường tích tụ sát nóc lò và các hốc cao. Hỗn hợp CH4 trong không khí gây cháy nổ mạnh ở nồng độ từ 5% đến 16% (nổ dữ dội nhất ở 9,5%). Theo QCVN 01:2011/BCT: (1) Trong luồng gió thải của mỏ hoặc một cánh mỏ, hàm lượng CH4 không được vượt quá 0,75%; (2) Trong luồng gió thải từ gương lò chợ hoặc gương đào lò chuẩn bị, nồng độ CH4 tối đa cho phép là 1,0% — ngay khi chạm 1,0% hệ thống quan trắc tự động phải cắt điện liên động toàn bộ máy khấu, thiết bị điện động lực trong khu vực; (3) Khi CH4 tại gương sản xuất đạt từ 1,5% trở lên hoặc tích tụ cục bộ >= 2,0%, ca trưởng bắt buộc ngừng ngay công việc, cắt điện, rút toàn bộ công nhân ra luồng gió sạch, đặt rào chắn cảnh báo và báo cáo khẩn cho Trực ban Điều độ & Thông gió mỏ để xử lý khử khí.',
      keywords: [
        'ch4',
        'metan',
        'mê-tan',
        'khi-mo',
        'qcvn-01-2011',
        '1.0%',
        '1.5%',
        'cat-dien-lien-dong',
        'luong-gio-thai',
        'noc-lo',
      ],
      createdAt: '2026-12-01T01:00:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_02_CO_O2,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_ATLD_NHOM3,
      topic: 'Khí độc hầm lò CO, CO2, H2S & Oxy',
      sourceTitle:
        'Quy chuẩn kỹ thuật quốc gia QCVN 01:2011/BCT & Giáo trình ATVSLĐ Nhóm 3 Trường VBS',
      sectionRef: 'QCVN 01:2011/BCT — Chương III, Điều 39 & Điều 44',
      contentText:
        'Không khí tại mọi vị trí có người làm việc trong mỏ hầm lò phải đảm bảo hàm lượng Oxy (O2) không thấp hơn 20% theo thể tích. Giới hạn nồng độ tối đa cho phép đối với các khí độc hại: (1) Khí Cacbon monoxit (CO — sinh ra khi nổ mìn, cháy than tự nhiên hoặc nổ khí/bụi, có ái lực kết hợp Hemoglobin gấp ~250–300 lần Oxy gây ngộ độc máu cấp tính) không được vượt quá 0,0024% (tương đương 24 ppm); (2) Khí Hydro sunfua (H2S — mùi trứng thối, dễ tan trong nước đọng lò cũ) không vượt quá 0,00066%; (3) Khí Sunfurơ (SO2) không vượt quá 0,0005%; (4) Nitơ oxit (NO2) không vượt quá 0,00025%; (5) Khí Cacbon đioxit (CO2 — tỷ trọng 1,52 nặng hơn không khí, tích tụ sát nền lò thấp gây ngạt) không quá 0,5% tại nơi làm việc và 0,75% ở luồng gió thải chính. Khi đo kiểm cầm tay: đặt đầu đo CH4 cách nóc lò 10–20cm, đặt đầu đo CO ngang tầm hô hấp và đặt đầu đo CO2 cách nền lò 20–30cm.',
      keywords: [
        'co',
        'cacbon-monoxit',
        'co2',
        'h2s',
        'oxy',
        'o2',
        '24ppm',
        '0.0024%',
        'khi-doc',
        'vi-tri-do-khi',
        'qcvn-01-2011',
      ],
      createdAt: '2026-12-01T01:05:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_03_THONG_GIO,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      materialId: SEED_SPRINT2_IDS.MATERIALS.SLIDE_HL_THONG_GIO,
      topic: 'Thông gió cục bộ & Quạt gió hầm lò',
      sourceTitle: 'Quy trình Vận hành Trạm quạt gió chính & Thông gió cục bộ hầm lò TKV',
      sectionRef: 'QCVN 01:2011/BCT — Điều 51 & Quy trình Thông gió Hà Lầm Mục 3.2',
      contentText:
        'Mọi gương đào lò độc đầu bắt buộc phải được thông gió liên tục 24/24h bằng quạt gió cục bộ trước và trong suốt thời gian thi công. Quy tắc an toàn bắt buộc: (1) Quạt gió cục bộ đẩy phải đặt trong luồng gió sạch, cách cửa gương lò độc đầu tối thiểu 10m để chống tuần hoàn gió bẩn (hút lại khí thải từ lò độc đầu); (2) Lưu lượng luồng gió sạch đi qua vị trí đặt quạt phải lớn hơn tối thiểu 1,3 lần lưu lượng hút thực tế của quạt; (3) Khoảng cách từ miệng ống dẫn gió tới gương lò độc đầu không được vượt quá 8m đối với mỏ có khí CH4 ( và không quá 12m đối với mỏ không có khí); (4) Quạt cục bộ phải đấu nối liên động điện gió-điện khí: khi quạt ngừng chạy hoặc lưu lượng gió tụt dưới định mức, rơ-le tự động ngắt toàn bộ nguồn điện trong gương lò độc đầu; công nhân phải rút ngay ra luồng gió chính và chỉ được đóng điện trở lại sau khi đo CH4 dưới 1,0% cả ở gương lò lẫn vị trí đặt quạt.',
      keywords: [
        'thong-gio',
        'thong-gio-cuc-bo',
        'quat-gio',
        'lo-doc-dau',
        '10m',
        '8m',
        'tuan-hoan-gio',
        'ong-gio',
        'lien-dong-gio-dien',
      ],
      createdAt: '2026-12-01T01:10:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_04_BINH_TU_CUU,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      materialId: SEED_SPRINT2_IDS.MATERIALS.SCORM12_TUCUU,
      topic: 'Tự cứu cá nhân & Thoát hiểm sự cố mỏ',
      sourceTitle:
        'Giáo trình Huấn luyện ATVSLĐ Nhóm 3 & Kịch bản SCORM Bình tự cứu Trường VBS',
      sectionRef: 'Giáo trình ATVSLĐ Nhóm 3 VBS — Chương 4, Mục 4.2 & 4.3',
      contentText:
        'Mỗi người lao động xuống hầm lò bắt buộc mang theo 01 bình tự cứu cá nhân kiểu cách ly (sinh oxy hóa học KO2) đã kiểm tra còn nguyên kẹp chì niêm phong và cửa sổ chỉ thị độ ẩm đạt chuẩn. Khi xảy ra cháy mỏ, nổ khí CH4/bụi than hoặc xuất hiện khói khí CO, công nhân phải nín thở và hoàn tất 6 bước đeo bình tự cứu trong thời gian TỐI ĐA 60 GIÂY: (1) Đưa bình ra trước ngực, giật đứt đai khóa mở nắp vỏ bình; (2) Rút túi thở ra khỏi vỏ để kích hoạt bộ phận khởi động sinh oxy ban đầu; (3) Đưa ống ngậm vào miệng, cắn chặt hai vấu cao su và ngậm kín vành môi; (4) Kẹp chặt kẹp mũi để thở hoàn toàn bằng miệng qua túi thở; (5) Quàng dây đeo qua cổ/ngực cố định bình và đội lại mũ lò; (6) Bình tĩnh rút lui đều bước (không chạy gấp gây tốn oxy) theo biển chỉ dẫn thoát hiểm NGƯỢC CHIỀU LUỒNG GIÓ BẨN để ra luồng gió sạch (riêng sự cố bục nước phải lập tức di chuyển lên các đường lò mức cao hơn). Tuyệt đối không tháo ống ngậm khi thấy vỏ bình nóng hoặc khí thở ấm khô vì đó là dấu hiệu bình đang phản ứng tái tạo oxy bình thường.',
      keywords: [
        'binh-tu-cuu',
        'tu-cuu',
        '60-giay',
        '60s',
        'cach-ly',
        'thoat-hiem',
        'chay-no-khi',
        'buc-nuoc',
        'nguoc-chieu-gio',
      ],
      createdAt: '2026-12-01T01:15:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_05_CHONG_GIU_CGH,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      materialId: SEED_SPRINT2_IDS.MATERIALS.VIDEO_HL_PROCESSING,
      topic: 'Chống giữ lò chợ & Cơ giới hóa hầm lò',
      sourceTitle:
        'Quy phạm Hộ chiếu chống giữ lò chợ & Hướng dẫn vận hành giàn chống tự hành TKV',
      sectionRef: 'QCVN 01:2011/BCT — Chương II, Điều 18 & Quy trình CGH Hà Lầm Mục 2.4',
      contentText:
        'Tụt lở đá vách, gương than là một trong những nhóm nguy cơ tai nạn hàng đầu dưới hầm lò, do đó mọi gương lò chợ và gương đào lò phải thi công đúng 100% Hộ chiếu chống giữ đã được Giám đốc/Phó Giám đốc Kỹ thuật phê duyệt. Quy định bắt buộc tại lò chợ: (1) Trước khi vào gương làm việc phải thực hiện "gõ vách - cạy om": đứng ở vị trí dưới vì chống kiên cố phía luồng gió vào, dùng xà beng dài cạy hết các tảng than/đá om nứt nẻ có nguy cơ rơi lở; nghiêm cấm làm việc dưới khoảng trống chưa chống tạm (khoảng trống không chống vượt hộ chiếu); (2) Đối với cột chống thủy lực đơn và giàn chống tự hành cơ giới hóa đồng bộ (như lò chợ -300 Hà Lầm), công nhân phải kiểm tra đồng hồ áp suất sơ cấp ngay đầu ca và sau mỗi chu kỳ di chuyển giàn, đảm bảo áp suất làm việc đạt trị số thiết kế (thường 25–32 MPa), tuyệt đối không để cột chống mất áp, rò dịch nhũ tương hoặc nghiêng đổ quá góc cho phép; (3) Khi thu hồi vì chống/phá hỏa phải có thợ bậc cao quan sát áp lực mỏ và bố trí đầy đủ hàng cột chắn bảo vệ.',
      keywords: [
        'chong-giu',
        'lo-cho',
        'ho-chieu-chong-giu',
        'noc-lo',
        'cay-om',
        'gian-chong',
        'co-gioi-hoa',
        'thuy-luc',
        'ap-suat-cot-chong',
      ],
      createdAt: '2026-12-01T01:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_06_DIEN_EX_NO_MIN,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_ATLD_NHOM3,
      topic: 'An toàn điện phòng nổ & Nổ mìn hầm lò',
      sourceTitle:
        'Quy chuẩn kỹ thuật quốc gia QCVN 01:2011/BCT — Thiết bị điện mỏ & Công tác nổ mìn',
      sectionRef: 'QCVN 01:2011/BCT — Chương VI & Chương VII (Điều 98, Điều 112)',
      contentText:
        'Trong các mỏ hầm lò có khí CH4 và bụi than nổ thuộc Tập đoàn TKV: (1) Toàn bộ thiết bị đóng cắt, động cơ điện, chiếu sáng và thông tin liên lạc dưới lò bắt buộc phải là chủng loại PHÒNG NỔ MỎ (ký hiệu ExdI / ExiaI), có đầy đủ rơ-le bảo vệ rò điện tác động nhanh cắt mạch dưới 0,2 giây. Nghiêm cấm tuyệt đối việc mở nắp hộp đấu dây thiết bị phòng nổ khi chưa cắt điện, chưa khóa liên động cơ khí và chưa đo xác nhận nồng độ CH4 dưới 0,5%; (2) Về công tác nổ mìn hầm lò: chỉ sử dụng thuốc nổ an toàn và kíp điện vi sai an toàn được phép dùng trong mỏ khí/bụi nổ; phải thực hiện nghiêm chế độ "1 lần nổ mìn - 3 lần đo khí CH4" (trước khi nạp thuốc, trước khi điểm hỏa và sau khi thông gió khử khói mìn tối thiểu 15–30 phút). Nếu trong phạm vi bán kính 20m quanh gương nổ mìn có nồng độ CH4 đạt từ 1,0% trở lên thì TUYỆT ĐỐI CẤM nạp thuốc hoặc điểm hỏa nổ mìn, đồng thời phải phun nước dập bụi than trước khi nổ.',
      keywords: [
        'dien-phong-no',
        'ex',
        'no-min',
        'kip-vi-sai',
        '1-lan-no-3-lan-do',
        'ro-dien',
        'bui-than',
        '20m',
        'atld-dien-mo',
      ],
      createdAt: '2026-12-01T01:25:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_07_GIAO_CA_15P,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      materialId: SEED_SPRINT2_IDS.MATERIALS.VIDEO_GIAO_CA,
      topic: 'Giao ca 15 phút & Kỷ luật đầu giếng',
      sourceTitle:
        'Sổ tay Điều hành Giao ca sản xuất 15 phút chuẩn TKV & Nghị định 44/2016/NĐ-CP',
      sectionRef: 'Quy chuẩn Giao ca Sản xuất TKV — Chương 1, Mục 1.3',
      contentText:
        'Quy trình điều hành giao ca 15 phút chuẩn tại các công trường khai thác Tập đoàn TKV áp dụng nguyên tắc "An toàn là số 1 — Kỷ luật và Đồng tâm": (1) Trước giờ họp giao ca 5 phút, Tổ trưởng các tổ chuyên môn kiểm tra quân số, nồng độ cồn (0% tuyệt đối), thẻ định vị nhân sự, đèn lò và bình tự cứu của từng công nhân; (2) Phút 00–05 của buổi giao ca: Quản đốc/Phó Quản đốc trực ca kiểm điểm bắt buộc tình hình an toàn, diễn biến khí CH4/nước mỏ và các nguy cơ tồn tại từ ca trước bàn giao lại; (3) Phút 05–10: Phân công nhân lực theo đúng bậc thợ và hiệu lực thẻ ATVSLĐ (hệ thống tự động cảnh báo nhân sự có chứng chỉ ATVSLĐ sắp hết hạn trong 30/60 ngày để bố trí tái sát hạch kịp thời), kèm cặp 1-1 đối với công nhân mới; (4) Phút 10–15: Chốt hộ chiếu kỹ thuật, khoán định mức vật tư và đọc cam kết an toàn trước khi xuống lò.',
      keywords: [
        'giao-ca',
        'giao-ca-15-phut',
        'quan-doc',
        'nong-do-con',
        'tai-sat-hach',
        '30-ngay',
        '60-ngay',
        'nd-44-2016',
        'kem-cap',
      ],
      createdAt: '2026-12-01T01:30:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_08_ATTT_LEVEL2,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      materialId: SEED_SPRINT2_IDS.MATERIALS.SCORM2004_ATTT,
      topic: 'An toàn thông tin Cấp độ 2 (TCVN 11930:2017)',
      sourceTitle:
        'Quy định Bảo mật Hệ thống E-Learning VBS đạt chuẩn ATTT Cấp độ 2 & Phòng chống Phishing TKV',
      sectionRef: 'TCVN 11930:2017 & Hồ sơ Tích hợp P0.4 Signoff (§2.1, §2.2, §2.4)',
      contentText:
        'Hệ thống E-Learning VBS và hạ tầng số nội bộ Tập đoàn TKV vận hành theo tiêu chuẩn An toàn thông tin Cấp độ 2 (TCVN 11930:2017): (1) Tài khoản nội bộ xác thực tập trung qua miền AD-Domain (SSO); mọi tài khoản cục bộ (giảng viên thỉnh giảng, đối tác ngoài miền AD) bắt buộc đặt mật khẩu tối thiểu 10 ký tự (chữ hoa, chữ thường, chữ số, ký tự đặc biệt, băm Argon2id), kích hoạt xác thực đa nhân tố MFA 2 lớp (TOTP 6 số) và tự động khóa tạm thời 15 phút sau 5 lần đăng nhập sai liên tiếp; (2) Nhật ký kiểm toán (Audit Log) được lưu trữ bất biến (Append-Only) tối thiểu 24 tháng, cấm xóa/sửa từ tầng ứng dụng; (3) Khi nhận được email hoặc tin nhắn đáng ngờ (Phishing) yêu cầu mở tệp .zip/.exe hoặc đăng nhập lại mật khẩu AD-Domain, cán bộ nhân viên tuyệt đối không bấm liên kết lạ, kiểm tra kỹ tên miền người gửi và báo cáo ngay đầu mối Quản trị ATTT đơn vị / Trung tâm CNTT Trường VBS.',
      keywords: [
        'attt',
        'attt-cap-do-2',
        'tcvn-11930',
        'mfa',
        'totp',
        'ad-sso',
        'phishing',
        'audit-log',
        '24-thang',
        'argon2id',
      ],
      createdAt: '2026-12-01T01:35:00.000Z',
    },
  ];

  const aiTutorInteractions: StoredAiTutorInteractionRecord[] = [
    {
      id: SEED_PHASE3_IDS.AI_TUTOR_INTERACTIONS.AN_TUTOR_CH4,
      userId: SEED_USER_IDS.HV_HALAM_KT1,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      mode: 'TUTOR_QA',
      promptText:
        'Cho tôi hỏi nồng độ khí CH4 bao nhiêu phần trăm thì phải cắt điện máy khấu lò chợ và khi đạt 1,5% thì xử lý thế nào theo QCVN 01:2011/BCT?',
      responseJson: {
        answerMarkdown:
          'Theo **QCVN 01:2011/BCT (Chương III, Điều 42 & Điều 45)** về an toàn khai thác than hầm lò:\n\n1. **Ngưỡng 1,0% CH4 tại luồng gió thải gương lò chợ / lò chuẩn bị:** Đây là nồng độ tối đa cho phép; ngay khi chạm **1,0%**, hệ thống phải **cắt điện liên động** toàn bộ máy khấu và thiết bị điện động lực trong khu vực, đồng thời duy trì quạt thông gió hoạt động để khử khí.\n2. **Ngưỡng >= 1,5% CH4 tại gương sản xuất (hoặc tích tụ cục bộ >= 2,0%):** Ca trưởng bắt buộc **ngừng ngay công việc**, cắt điện, **rút toàn bộ công nhân ra luồng gió sạch**, đặt rào chắn cảnh báo và báo cáo khẩn cho Trực ban Điều độ & Thông gió mỏ.',
        citations: [
          {
            chunkId: SEED_PHASE3_IDS.AI_KNOWLEDGE_CHUNKS.CHUNK_01_CH4,
            sourceTitle:
              'Quy chuẩn kỹ thuật quốc gia QCVN 01:2011/BCT về An toàn trong khai thác than hầm lò',
            sectionRef: 'QCVN 01:2011/BCT — Chương III, Điều 42 & Điều 45',
            excerpt:
              'Trong luồng gió thải từ gương lò chợ hoặc gương đào lò chuẩn bị, nồng độ CH4 tối đa cho phép là 1,0% — ngay khi chạm 1,0% hệ thống quan trắc tự động phải cắt điện liên động...',
            relevanceScore: 0.96,
          },
        ],
        followUpSuggestions: [
          'Vị trí đặt đầu đo khí CH4, CO và CO2 trong hầm lò khác nhau như thế nào?',
          'Quy trình đeo bình tự cứu cá nhân cách ly trong 60 giây gồm những bước nào?',
        ],
      },
      providerMode: 'LOCAL_RAG',
      createdAt: '2026-12-15T06:20:00.000Z',
    },
    {
      id: SEED_PHASE3_IDS.AI_TUTOR_INTERACTIONS.NAM_QUIZ_THONG_GIO,
      userId: SEED_USER_IDS.GV_PARTNER_LOCAL,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      mode: 'QUIZ_GEN',
      promptText:
        'Quạt gió cục bộ đẩy phải đặt trong luồng gió sạch, cách cửa gương lò độc đầu tối thiểu 10m để chống tuần hoàn gió bẩn; khoảng cách từ miệng ống dẫn gió tới gương lò độc đầu không vượt quá 8m đối với mỏ có khí CH4.',
      responseJson: {
        generatedCount: 1,
        savedQuestionIds: [],
        drafts: [
          {
            topic: 'Thông gió cục bộ & Quạt gió hầm lò',
            questionType: 'SINGLE',
            difficulty: 'MEDIUM',
            stem: 'Theo quy chuẩn thông gió cục bộ cho gương đào lò độc đầu tại mỏ hầm lò có khí CH4, quạt gió cục bộ đẩy phải đặt trong luồng gió sạch cách cửa lò độc đầu tối thiểu bao nhiêu mét và miệng ống gió cách gương lò tối đa bao nhiêu mét?',
            choices: [
              {
                id: 'a',
                text: 'Cách cửa lò tối thiểu 10m; miệng ống gió cách gương lò tối đa 8m',
              },
              {
                id: 'b',
                text: 'Cách cửa lò tối thiểu 3m; miệng ống gió cách gương lò tối đa 20m',
              },
              {
                id: 'c',
                text: 'Đặt ngay trong cửa lò độc đầu; miệng ống gió cách gương lò tối đa 15m',
              },
              {
                id: 'd',
                text: 'Cách cửa lò tối thiểu 5m; không quy định khoảng cách miệng ống gió',
              },
            ],
            correctAnswer: 'a',
            explanation:
              'Theo QCVN 01:2011/BCT Điều 51, quạt cục bộ đẩy đặt ở luồng gió sạch cách cửa lò độc đầu >= 10m để chống tuần hoàn gió bẩn và miệng ống gió cách gương <= 8m với mỏ có khí CH4.',
            points: 1.0,
          },
        ],
      },
      providerMode: 'LOCAL_RAG',
      createdAt: '2026-12-15T08:45:00.000Z',
    },
  ];

  return {
    badges,
    xpTransactions,
    userBadges,
    rewardItems,
    rewardRedemptions,
    offlinePackages,
    offlineLeases,
    recertificationAlerts,
    aiKnowledgeChunks,
    aiTutorInteractions,
    historicalCertificates,
  };
}
