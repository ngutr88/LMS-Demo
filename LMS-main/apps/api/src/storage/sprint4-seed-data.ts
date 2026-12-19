import type {
  ExamAttemptStatus,
  ExamChoiceDto,
  ExamDifficulty,
  ExamMatrixRuleDto,
  ExamProctoringMode,
  ExamQuestionType,
  ExamSessionStatus,
  ExamViolationType,
  MatchingPairDto,
  QuestionReportStatus,
} from '@lms/shared-types';
import { SEED_ORG_IDS, SEED_USER_IDS } from './seed-data';
import { SEED_SPRINT2_IDS } from './sprint2-seed-data';

// =============================================================================
// Stored Record Types cho 7 bảng Khảo thí Sprint 4 (09-sprint4-exams.sql)
// =============================================================================

export interface StoredExamQuestionRecord {
  id: string;
  orgId: string | null;
  courseId: string | null;
  topic: string;
  type: ExamQuestionType;
  difficulty: ExamDifficulty;
  stem: string;
  choices: ExamChoiceDto[];
  matchingPairs: MatchingPairDto[];
  correctAnswer: unknown;
  explanation: string | null;
  points: number;
  isShared: boolean;
  partialCredit: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredExamPaperRecord {
  id: string;
  code: string;
  title: string | null;
  courseId: string | null;
  questionIds: string[];
  matrixRules: ExamMatrixRuleDto[];
  totalPoints: number;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface StoredExamSessionRecord {
  id: string;
  classId: string;
  paperId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  passingScorePct: number;
  allowReviewAnswers: boolean;
  maxAttempts: number;
  maxViolations: number;
  proctoringMode: ExamProctoringMode;
  status: ExamSessionStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredExamAttemptResultDetail {
  questionId: string;
  points: number;
  earnedPoints: number;
  correct: boolean | null;
  explanation?: string | null;
  feedback?: string | null;
}

export interface StoredExamAttemptResult {
  score: number;
  objectiveScore?: number;
  essayScore?: number | null;
  maxScore: number;
  percentage: number;
  passed: boolean;
  requiresManualGrading?: boolean;
  details: StoredExamAttemptResultDetail[];
}

export interface StoredExamAttemptRecord {
  id: string;
  sessionId: string;
  learnerId: string;
  enrollmentId: string;
  attemptNo: number;
  paperQuestionOrder: string[];
  flaggedQuestionIds: string[];
  violationCount: number;
  startedAt: string;
  expiresAt: string;
  lastSyncedAt: string | null;
  submittedAt: string | null;
  status: ExamAttemptStatus;
  requiresManualGrading: boolean;
  gradedBy: string | null;
  gradedAt: string | null;
  result: StoredExamAttemptResult | null;
  createdAt: string;
}

export interface StoredExamAttemptAnswerRecord {
  attemptId: string;
  questionId: string;
  answer: unknown;
  isFlagged: boolean;
  earnedPoints: number | null;
  isCorrect: boolean | null;
  graderFeedback: string | null;
  savedAt: string;
}

export interface StoredExamViolationRecord {
  id: string;
  attemptId: string;
  learnerId: string;
  violationType: ExamViolationType;
  details: string | null;
  occurredAt: string;
}

export interface StoredExamQuestionReportRecord {
  id: string;
  questionId: string;
  attemptId: string | null;
  sessionId: string | null;
  reporterId: string;
  reason: string;
  description: string | null;
  status: QuestionReportStatus;
  resolvedBy: string | null;
  resolvedNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface Sprint4SeedSnapshot {
  questions: StoredExamQuestionRecord[];
  papers: StoredExamPaperRecord[];
  sessions: StoredExamSessionRecord[];
  attempts: StoredExamAttemptRecord[];
  attemptAnswers: StoredExamAttemptAnswerRecord[];
  violations: StoredExamViolationRecord[];
  questionReports: StoredExamQuestionReportRecord[];
}

// =============================================================================
// UUID Đồng bộ 100% với infra/postgres/10-seed-sprint4-vbs-tkv.sql (0193b230..0193b236)
// =============================================================================

export const SEED_SPRINT4_IDS = {
  QUESTIONS: {
    Q01_CH4_SINGLE: '0193b230-0000-7000-8000-000000000001',
    Q02_TUCUU_SINGLE: '0193b230-0000-7000-8000-000000000002',
    Q03_CH4_MULTIPLE: '0193b230-0000-7000-8000-000000000003',
    Q04_NOIQUY_TF: '0193b230-0000-7000-8000-000000000004',
    Q05_KHIMO_MATCHING: '0193b230-0000-7000-8000-000000000005',
    Q06_ATLD_ESSAY: '0193b230-0000-7000-8000-000000000006',
    Q07_GIAOCA_SINGLE: '0193b230-0000-7000-8000-000000000007',
    Q08_ATTT_SINGLE: '0193b230-0000-7000-8000-000000000008',
    Q09_DINHMUC_MULTIPLE: '0193b230-0000-7000-8000-000000000009',
    Q10_DATASCOPE_TF: '0193b230-0000-7000-8000-000000000010',
    Q11_QUANDOC_MATCHING: '0193b230-0000-7000-8000-000000000011',
    Q12_QUANDOC_ESSAY: '0193b230-0000-7000-8000-000000000012',
    Q13_HALAM_PRIVATE_SINGLE: '0193b230-0000-7000-8000-000000000013',
    Q14_PHISHING_MULTIPLE: '0193b230-0000-7000-8000-000000000014',
  },
  PAPERS: {
    VBS_ATLD_2026_A: '0193b231-0000-7000-8000-000000000001',
    VBS_QT_2026_A: '0193b231-0000-7000-8000-000000000002',
  },
  SESSIONS: {
    AT_2026_01_OPEN: '0193b232-0000-7000-8000-000000000001',
    QT_2026_05_OPEN: '0193b232-0000-7000-8000-000000000002',
    CDS_2026_03_SCHEDULED: '0193b232-0000-7000-8000-000000000003',
  },
  ATTEMPTS: {
    AN_AT_2026_01_ATTEMPT_1: '0193b233-0000-7000-8000-000000000001',
    HUONG_QT_2026_05_ATTEMPT_1: '0193b233-0000-7000-8000-000000000002',
  },
  ANSWER_SLOT_GROUP: '0193b234-0000-7000-8000-000000000001',
  VIOLATIONS: {
    AN_TAB_SWITCH_1: '0193b235-0000-7000-8000-000000000001',
  },
  REPORTS: {
    AN_REPORT_Q05_MATCHING: '0193b236-0000-7000-8000-000000000001',
  },
} as const;

export function createSprint4SeedSnapshot(): Sprint4SeedSnapshot {
  const Q = SEED_SPRINT4_IDS.QUESTIONS;

  const questions: StoredExamQuestionRecord[] = [
    // NHÓM A (Câu 01..06): SÁT HẠCH AN TOÀN VỆ SINH LAO ĐỘNG MỎ HẦM LÒ (Tổng 10.0 điểm)
    {
      id: Q.Q01_CH4_SINGLE,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'An toàn khí mỏ & Thông gió hầm lò',
      type: 'SINGLE',
      difficulty: 'EASY',
      stem: 'Theo Quy chuẩn kỹ thuật quốc gia QCVN 01:2011/BCT về an toàn trong khai thác than hầm lò, nồng độ khí mê-tan (CH4) tối đa cho phép trong luồng gió thải của gương lò chợ hoặc khu vực khai thác là bao nhiêu?',
      choices: [
        { id: 'a', text: '0,5% thể tích không khí' },
        { id: 'b', text: '1,0% thể tích không khí' },
        { id: 'c', text: '1,5% thể tích không khí' },
        { id: 'd', text: '2,0% thể tích không khí' },
      ],
      matchingPairs: [],
      correctAnswer: 'b',
      explanation:
        'Theo QCVN 01:2011/BCT, hàm lượng CH4 trong luồng gió thải từ gương lò chợ/đào lò chuẩn bị không được vượt quá 1,0%; khi đạt 1,0% phải cắt điện thiết bị trong khu vực.',
      points: 1.5,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:00:00.000Z',
      updatedAt: '2026-12-01T02:00:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q02_TUCUU_SINGLE,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'Ứng cứu sự cố & Nội quy hầm lò',
      type: 'SINGLE',
      difficulty: 'MEDIUM',
      stem: 'Khi xảy ra sự cố cháy nổ khí mỏ hoặc xuất hiện khói khí độc trong hầm lò, người lao động phải hoàn tất thao tác mở niêm phong và đeo bình tự cứu cá nhân cách ly trong thời gian tối đa bao lâu?',
      choices: [
        { id: 'a', text: 'Tối đa 60 giây trong trạng thái nín thở hoặc thở qua bộ lọc tạm' },
        { id: 'b', text: 'Tối đa 3 phút sau khi di chuyển tới trạm điện thoại mỏ' },
        { id: 'c', text: 'Tối đa 5 phút sau khi xin ý kiến Quản đốc trực ca' },
        { id: 'd', text: 'Không giới hạn thời gian nếu quạt gió cục bộ vẫn còn quay' },
      ],
      matchingPairs: [],
      correctAnswer: 'a',
      explanation:
        'Quy trình huấn luyện bình tự cứu cách ly yêu cầu công nhân thao tác thuần thục trong không quá 60 giây (nín thở, giật chốt mở bình, ngậm ống thở, kẹp mũi) trước khi rút lui ngược chiều gió bẩn ra luồng gió sạch.',
      points: 1.5,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:05:00.000Z',
      updatedAt: '2026-12-01T02:05:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q03_CH4_MULTIPLE,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'An toàn khí mỏ & Thông gió hầm lò',
      type: 'MULTIPLE',
      difficulty: 'MEDIUM',
      stem: 'Khi đầu đo khí tự động tại gương lò chợ phát tín hiệu cảnh báo nồng độ CH4 vượt ngưỡng 1,5%, ca trưởng và công nhân tại hiện trường bắt buộc phải thực hiện ngay những biện pháp nào sau đây? (Chọn tất cả đáp án đúng)',
      choices: [
        {
          id: 'a',
          text: 'Ngừng ngay công việc khai thác và cắt toàn bộ nguồn điện động lực không an toàn tia lửa trong khu vực',
        },
        {
          id: 'b',
          text: 'Rút toàn bộ người lao động khỏi vùng nguy hiểm ra luồng gió sạch và đặt rào chắn cảnh báo',
        },
        {
          id: 'c',
          text: 'Tự ý tháo đầu đo cảm biến mê-tan để tránh hệ thống điều độ trung tâm ngắt điện liên động',
        },
        {
          id: 'd',
          text: 'Báo cáo khẩn cấp cho Trực ban Điều độ mỏ và Trạm Thông gió để xử lý khử khí theo quy trình',
        },
      ],
      matchingPairs: [],
      correctAnswer: ['a', 'b', 'd'],
      explanation:
        'Khi CH4 >= 1,5% phải cắt điện, dừng sản xuất, rút người ra luồng gió sạch, rào chắn lối vào và báo Trực ban Điều độ/Thông gió. Hành vi che hoặc tháo đầu đo khí là vi phạm nghiêm trọng bị cấm tuyệt đối.',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:10:00.000Z',
      updatedAt: '2026-12-01T02:10:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q04_NOIQUY_TF,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'Ứng cứu sự cố & Nội quy hầm lò',
      type: 'TRUE_FALSE',
      difficulty: 'EASY',
      stem: 'Theo nội quy an toàn mỏ hầm lò của Tập đoàn TKV, công nhân được phép mang điện thoại di động cá nhân hoặc bật lửa xuống hầm lò với điều kiện đã tắt nguồn thiết bị trước khi qua cửa kiểm soát giếng.',
      choices: [
        { id: 'true', text: 'Đúng' },
        { id: 'false', text: 'Sai' },
      ],
      matchingPairs: [],
      correctAnswer: 'false',
      explanation:
        'Nhận định SAI. Nghiêm cấm tuyệt đối mang thuốc lá, bật lửa và mọi thiết bị điện tử không đạt chuẩn phòng nổ (Ex) xuống mỏ hầm lò có khí CH4 và bụi than nổ trong mọi trường hợp.',
      points: 1.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:15:00.000Z',
      updatedAt: '2026-12-01T02:15:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q05_KHIMO_MATCHING,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'An toàn khí mỏ & Thông gió hầm lò',
      type: 'MATCHING',
      difficulty: 'HARD',
      stem: 'Hãy ghép từng loại khí mỏ hầm lò ở cột bên trái với đặc tính nguy hiểm và vị trí tích tụ đặc trưng ở cột bên phải:',
      choices: [],
      matchingPairs: [
        {
          id: 'm1',
          left: 'Khí mê-tan (CH4)',
          right:
            'Nhẹ hơn không khí, tích tụ sát nóc lò và khoảng trống phá hỏa, nổ mạnh ở nồng độ 5%–16%',
        },
        {
          id: 'm2',
          left: 'Khí cacbon monoxit (CO)',
          right:
            'Sinh ra khi nổ mìn hoặc cháy than ngầm, kết hợp với Hemoglobin gây ngộ độc máu cấp tính',
        },
        {
          id: 'm3',
          left: 'Khí hydro sunfua (H2S)',
          right:
            'Có mùi trứng thối đặc trưng, dễ hòa tan trong nước đọng lò cũ và gây tê liệt khứu giác ở nồng độ cao',
        },
        {
          id: 'm4',
          left: 'Khí cacbon đioxit (CO2)',
          right:
            'Nặng hơn không khí (tỷ trọng 1,52), thường lắng đọng ở nền lò thấp gây ngạt thở do thiếu oxy',
        },
      ],
      correctAnswer: {
        m1: 'Nhẹ hơn không khí, tích tụ sát nóc lò và khoảng trống phá hỏa, nổ mạnh ở nồng độ 5%–16%',
        m2: 'Sinh ra khi nổ mìn hoặc cháy than ngầm, kết hợp với Hemoglobin gây ngộ độc máu cấp tính',
        m3: 'Có mùi trứng thối đặc trưng, dễ hòa tan trong nước đọng lò cũ và gây tê liệt khứu giác ở nồng độ cao',
        m4: 'Nặng hơn không khí (tỷ trọng 1,52), thường lắng đọng ở nền lò thấp gây ngạt thở do thiếu oxy',
      },
      explanation:
        'Cần nắm vững tỷ trọng từng loại khí để đặt vị trí đo đúng quy chuẩn: đo CH4 cách nóc lò 10–20cm, trong khi đo CO2 phải đặt đầu đo gần nền lò.',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:20:00.000Z',
      updatedAt: '2026-12-01T02:20:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q06_ATLD_ESSAY,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      topic: 'Ứng cứu sự cố & Nội quy hầm lò',
      type: 'ESSAY',
      difficulty: 'HARD',
      stem: 'Trình bày quy trình kiểm tra an toàn đầu ca trước khi vận hành gương lò chợ hầm lò và nêu các nguyên tắc sống còn khi rút lui thoát hiểm trong trường hợp xảy ra sự cố cháy khí mỏ hoặc bục nước.',
      choices: [],
      matchingPairs: [],
      correctAnswer: null,
      explanation:
        'Hướng dẫn chấm tự luận (2,0 điểm): (1) Nêu đủ 4 nội dung kiểm tra đầu ca: trang bị bảo hộ & bình tự cứu, đo khí CH4/CO/O2, kiểm tra hộ chiếu chống giữ nóc lò, kiểm tra thông gió & liên động điện (1,0đ); (2) Nêu đúng nguyên tắc thoát hiểm: đeo bình tự cứu <= 60s, đi ngược hướng gió bẩn ra luồng gió sạch khi cháy nổ khí, hoặc di chuyển lên mức lò cao hơn khi xảy ra bục nước (1,0đ).',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-01T02:25:00.000Z',
      updatedAt: '2026-12-01T02:25:00.000Z',
      deletedAt: null,
    },

    // NHÓM B (Câu 07..12): QUẢN TRỊ SẢN XUẤT, NĂNG LỰC QUẢN ĐỐC & ATTT TKV (Tổng 10.0 điểm)
    {
      id: Q.Q07_GIAOCA_SINGLE,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Quản trị sản xuất & Giao ca công trường',
      type: 'SINGLE',
      difficulty: 'EASY',
      stem: 'Trong quy trình điều hành giao ca 15 phút chuẩn TKV dành cho Quản đốc và Phó Quản đốc công trường, nội dung nào bắt buộc phải thực hiện ở 5 phút đầu tiên?',
      choices: [
        {
          id: 'a',
          text: 'Kiểm điểm tình hình an toàn, thông số khí mỏ, thiết bị và các nguy cơ tồn tại từ ca trước bàn giao lại',
        },
        { id: 'b', text: 'Phổ biến bảng lương thưởng cuối tháng của từng tổ sản xuất' },
        { id: 'c', text: 'Ký duyệt phiếu quyết toán vật tư văn phòng phẩm của phân xưởng' },
        {
          id: 'd',
          text: 'Cho công nhân xuống gương lò trước rồi mới đọc lệnh sản xuất qua bộ đàm',
        },
      ],
      matchingPairs: [],
      correctAnswer: 'a',
      explanation:
        'Nguyên tắc "An toàn là số 1" của TKV yêu cầu 5 phút đầu giao ca phải nhận diện triệt để rủi ro an toàn/khí mỏ từ ca trước và kiểm tra trạng thái sức khỏe công nhân trước khi giao nhiệm vụ sản lượng.',
      points: 1.5,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:00:00.000Z',
      updatedAt: '2026-12-02T03:00:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q08_ATTT_SINGLE,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Quản trị định mức & ATTT Cấp độ 2',
      type: 'SINGLE',
      difficulty: 'MEDIUM',
      stem: 'Theo quy định bảo mật hệ thống E-Learning VBS đạt chuẩn An toàn thông tin Cấp độ 2 (TCVN 11930:2017), chính sách xác thực nào được áp dụng bắt buộc đối với tài khoản cục bộ (ngoài miền AD-Domain TKV)?',
      choices: [
        {
          id: 'a',
          text: 'Chỉ cần mật khẩu tối thiểu 6 ký tự, không yêu cầu xác thực đa nhân tố',
        },
        {
          id: 'b',
          text: 'Cho phép chia sẻ chung một tài khoản giảng viên thỉnh giảng cho cả bộ môn',
        },
        {
          id: 'c',
          text: 'Mật khẩu tối thiểu 10 ký tự băm Argon2id, bắt buộc bật MFA 2 lớp và khóa tạm thời 15 phút sau 5 lần nhập sai',
        },
        { id: 'd', text: 'Tắt hoàn toàn việc ghi nhận Audit Log để tăng tốc độ đăng nhập' },
      ],
      matchingPairs: [],
      correctAnswer: 'c',
      explanation:
        'Theo Hồ sơ P0.4 Signoff (§2.1 & §2.2), mọi tài khoản ngoài miền AD bắt buộc mật khẩu >= 10 ký tự (Argon2id), kích hoạt MFA 2 lớp (TOTP/OTP) và áp dụng khóa chống brute-force 15 phút sau 5 lần sai liên tiếp.',
      points: 1.5,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:05:00.000Z',
      updatedAt: '2026-12-02T03:05:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q09_DINHMUC_MULTIPLE,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Quản trị định mức & ATTT Cấp độ 2',
      type: 'MULTIPLE',
      difficulty: 'MEDIUM',
      stem: 'Để quản trị tốt định mức kinh tế - kỹ thuật và tiết giảm chi phí sản xuất tại công trường khai thác than, Quản đốc phân xưởng cần triển khai đồng bộ những giải pháp nào sau đây? (Chọn tất cả đáp án đúng)',
      choices: [
        {
          id: 'a',
          text: 'Khoán quản trị chi phí vật tư chống giữ, gỗ chèn, sắt thép thu hồi tái sử dụng tới từng tổ đội sản xuất',
        },
        {
          id: 'b',
          text: 'Cắt giảm thời gian chạy quạt thông gió cục bộ dưới mức quy chuẩn để tiết kiệm điện năng',
        },
        {
          id: 'c',
          text: 'Tối ưu biểu đồ chạy băng tải, tời trục tránh chạy không tải kéo dài trong giờ thấp điểm sản lượng',
        },
        {
          id: 'd',
          text: 'Theo dõi sát nhật ký tiêu hao vật tư theo từng ca để đối chiếu chênh lệch với định mức giao',
        },
      ],
      matchingPairs: [],
      correctAnswer: ['a', 'c', 'd'],
      explanation:
        'Tiết kiệm chi phí phải gắn liền với an toàn tuyệt đối: được phép tối ưu phụ tải băng tải không tải, thu hồi vật tư tái sử dụng và khoán định mức theo ca; tuyệt đối cấm cắt giảm lưu lượng thông gió hầm lò.',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:10:00.000Z',
      updatedAt: '2026-12-02T03:10:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q10_DATASCOPE_TF,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Quản trị định mức & ATTT Cấp độ 2',
      type: 'TRUE_FALSE',
      difficulty: 'EASY',
      stem: 'Trong mô hình phân quyền phạm vi dữ liệu đa cấp (Data Scope A/T/O/S) của hệ thống E-Learning VBS, Cán bộ quản lý đào tạo được phân quyền riêng tại Công ty CP Than Hà Lầm có thể tự do xem và chỉnh sửa bảng điểm của học viên thuộc Công ty CP Than Núi Béo.',
      choices: [
        { id: 'true', text: 'Đúng' },
        { id: 'false', text: 'Sai' },
      ],
      matchingPairs: [],
      correctAnswer: 'false',
      explanation:
        'Nhận định SAI. DataScopeGuard giới hạn phạm vi cây đơn vị (/TKV/HL/ tách biệt hoàn toàn với /TKV/NB/) để chống lỗ hổng truy cập chéo đơn vị (anti-IDOR).',
      points: 1.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:15:00.000Z',
      updatedAt: '2026-12-02T03:15:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q11_QUANDOC_MATCHING,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Điều hành sản xuất mỏ TKV',
      type: 'MATCHING',
      difficulty: 'HARD',
      stem: 'Hãy ghép từng trụ cột điều hành của Quản đốc công trường mỏ ở cột bên trái với công cụ quản trị thực tiễn tương ứng tại Tập đoàn TKV ở cột bên phải:',
      choices: [],
      matchingPairs: [
        {
          id: 'm1',
          left: 'Quản trị An toàn & Vệ sinh lao động (ATVSLĐ)',
          right:
            'Nhật ký kiểm tra hộ chiếu chống giữ, sổ đo khí đầu ca và huấn luyện kèm cặp công nhân mới',
        },
        {
          id: 'm2',
          left: 'Quản trị Tiến độ & Sản lượng khai thác',
          right:
            'Biểu đồ điều độ chu kỳ khấu than/đào lò theo ca và phối hợp liên thông vận tải - sàng tuyển',
        },
        {
          id: 'm3',
          left: 'Quản trị Chi phí & Định mức KTKT',
          right:
            'Thẻ khoán vật tư công đoạn, định mức điện năng/tấn than và nghiệm thu thu hồi vì chống',
        },
        {
          id: 'm4',
          left: 'Quản trị Nhân lực & Kỷ luật Đồng tâm',
          right:
            'Chấm công - điểm danh số hóa, đánh giá bậc thợ định kỳ và đối thoại dân chủ tại phân xưởng',
        },
      ],
      correctAnswer: {
        m1: 'Nhật ký kiểm tra hộ chiếu chống giữ, sổ đo khí đầu ca và huấn luyện kèm cặp công nhân mới',
        m2: 'Biểu đồ điều độ chu kỳ khấu than/đào lò theo ca và phối hợp liên thông vận tải - sàng tuyển',
        m3: 'Thẻ khoán vật tư công đoạn, định mức điện năng/tấn than và nghiệm thu thu hồi vì chống',
        m4: 'Chấm công - điểm danh số hóa, đánh giá bậc thợ định kỳ và đối thoại dân chủ tại phân xưởng',
      },
      explanation:
        'Bốn trụ cột năng lực cốt lõi của Quản đốc TKV gắn kết chặt chẽ giữa An toàn, Sản lượng, Giá thành và Văn hóa "Kỷ luật và Đồng tâm".',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:20:00.000Z',
      updatedAt: '2026-12-02T03:20:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q12_QUANDOC_ESSAY,
      orgId: SEED_ORG_IDS.VBS,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      topic: 'Điều hành sản xuất mỏ TKV',
      type: 'ESSAY',
      difficulty: 'HARD',
      stem: 'Trên cương vị Quản đốc công trường, anh/chị hãy đề xuất kế hoạch tổ chức giao nhận ca số hóa kết hợp kèm cặp công nhân mới nhằm giảm thiểu tai nạn lao động tự gây và nâng cao năng suất lao động tại đơn vị.',
      choices: [],
      matchingPairs: [],
      correctAnswer: null,
      explanation:
        'Hướng dẫn chấm tự luận (2,0 điểm): (1) Thiết kế lưu đồ giao ca số hóa 15 phút rõ trách nhiệm Ca trưởng – Thợ bậc cao – Công nhân mới (1,0đ); (2) Cơ chế kèm cặp 1-1 tại gương lò trong 3 tháng đầu và chỉ số đo lường giảm vi phạm quy trình kỹ thuật (1,0đ).',
      points: 2.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-02T03:25:00.000Z',
      updatedAt: '2026-12-02T03:25:00.000Z',
      deletedAt: null,
    },

    // NHÓM C (Câu 13..14): CÂU HỎI BỔ SUNG KIỂM THỬ NGÂN HÀNG ĐỀ ĐƠN VỊ & ATTT
    {
      id: Q.Q13_HALAM_PRIVATE_SINGLE,
      orgId: SEED_ORG_IDS.HL,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      topic: 'An toàn khí mỏ & Thông gió hầm lò',
      type: 'SINGLE',
      difficulty: 'MEDIUM',
      stem: 'Tại lò chợ cơ giới hóa đồng bộ mức -300 Công ty CP Than Hà Lầm, việc kiểm tra áp suất làm việc của cột chống thủy lực giàn chống tự hành phải được thực hiện vào thời điểm nào?',
      choices: [
        {
          id: 'a',
          text: 'Kiểm tra ngay đầu mỗi ca sản xuất và liên tục theo dõi sau mỗi chu kỳ di chuyển giàn chống',
        },
        { id: 'b', text: 'Chỉ kiểm tra định kỳ mỗi tháng một lần khi dừng lò bảo dưỡng' },
        { id: 'c', text: 'Chỉ kiểm tra khi xuất hiện tiếng động lạ từ đá vách trực tiếp' },
        {
          id: 'd',
          text: 'Do phân xưởng Cơ điện kiểm tra hàng quý, công nhân vận hành không cần theo dõi',
        },
      ],
      matchingPairs: [],
      correctAnswer: 'a',
      explanation:
        'Câu hỏi lưu hành nội bộ Công ty CP Than Hà Lầm (is_shared = FALSE): công nhân vận hành giàn cơ giới hóa phải kiểm tra áp suất sơ cấp và áp suất làm việc của cột thủy lực đầu ca và sau từng bước xê dịch giàn.',
      points: 1.0,
      isShared: false,
      partialCredit: true,
      createdBy: SEED_USER_IDS.CBQL_HALAM_SQL,
      createdAt: '2026-12-03T04:00:00.000Z',
      updatedAt: '2026-12-03T04:00:00.000Z',
      deletedAt: null,
    },
    {
      id: Q.Q14_PHISHING_MULTIPLE,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      topic: 'Nhận thức An toàn thông tin Cấp độ 2',
      type: 'MULTIPLE',
      difficulty: 'EASY',
      stem: 'Khi nhận được email lạ tự xưng là Ban CNTT Tập đoàn yêu cầu mở tệp đính kèm .zip và nhập lại mật khẩu AD-Domain, cán bộ nhân viên TKV cần xử lý như thế nào? (Chọn tất cả đáp án đúng)',
      choices: [
        {
          id: 'a',
          text: 'Tuyệt đối không bấm vào liên kết lạ và không giải nén tệp đính kèm đáng ngờ',
        },
        {
          id: 'b',
          text: 'Chuyển tiếp hoặc báo ngay cho bộ phận Quản trị ATTT đơn vị / Trung tâm CNTT để cô lập nguồn phát tán',
        },
        {
          id: 'c',
          text: 'Nhập thử mật khẩu AD-Domain trên điện thoại cá nhân để kiểm tra trang web có thật hay không',
        },
        {
          id: 'd',
          text: 'Kiểm tra kỹ địa chỉ tên miền gốc của người gửi và cảnh báo đồng nghiệp trong phòng ban',
        },
      ],
      matchingPairs: [],
      correctAnswer: ['a', 'b', 'd'],
      explanation:
        'Quy tắc phòng chống Phishing chuẩn ATTT Cấp độ 2: không mở tệp/link nghi vấn, kiểm tra header tên miền người gửi và báo cáo ngay đầu mối ATTT.',
      points: 1.0,
      isShared: true,
      partialCredit: true,
      createdBy: SEED_USER_IDS.ADMIN_CNTT,
      createdAt: '2026-12-03T04:10:00.000Z',
      updatedAt: '2026-12-03T04:10:00.000Z',
      deletedAt: null,
    },
  ];

  const papers: StoredExamPaperRecord[] = [
    {
      id: SEED_SPRINT4_IDS.PAPERS.VBS_ATLD_2026_A,
      code: 'VBS-ATLD-2026-A',
      title: 'Đề thi Sát hạch An toàn vệ sinh lao động mỏ hầm lò — Mã đề A',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      questionIds: [
        Q.Q01_CH4_SINGLE,
        Q.Q02_TUCUU_SINGLE,
        Q.Q03_CH4_MULTIPLE,
        Q.Q04_NOIQUY_TF,
        Q.Q05_KHIMO_MATCHING,
        Q.Q06_ATLD_ESSAY,
      ],
      matrixRules: [
        { topic: 'An toàn khí mỏ & Thông gió hầm lò', difficulty: 'EASY', type: 'SINGLE', count: 1 },
        { topic: 'Ứng cứu sự cố & Nội quy hầm lò', difficulty: 'EASY', type: 'TRUE_FALSE', count: 1 },
        { topic: 'Ứng cứu sự cố & Nội quy hầm lò', difficulty: 'MEDIUM', type: 'SINGLE', count: 1 },
        { topic: 'An toàn khí mỏ & Thông gió hầm lò', difficulty: 'MEDIUM', type: 'MULTIPLE', count: 1 },
        { topic: 'An toàn khí mỏ & Thông gió hầm lò', difficulty: 'HARD', type: 'MATCHING', count: 1 },
        { topic: 'Ứng cứu sự cố & Nội quy hầm lò', difficulty: 'HARD', type: 'ESSAY', count: 1 },
      ],
      totalPoints: 10.0,
      shuffleQuestions: true,
      shuffleChoices: true,
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-05T02:00:00.000Z',
    },
    {
      id: SEED_SPRINT4_IDS.PAPERS.VBS_QT_2026_A,
      code: 'VBS-QT-2026-A',
      title: 'Đề thi Năng lực Quản đốc Công trường & Điều hành sản xuất TKV — Mã đề A',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      questionIds: [
        Q.Q07_GIAOCA_SINGLE,
        Q.Q08_ATTT_SINGLE,
        Q.Q09_DINHMUC_MULTIPLE,
        Q.Q10_DATASCOPE_TF,
        Q.Q11_QUANDOC_MATCHING,
        Q.Q12_QUANDOC_ESSAY,
      ],
      matrixRules: [
        { topic: 'Quản trị sản xuất & Giao ca công trường', difficulty: 'EASY', type: 'SINGLE', count: 1 },
        { topic: 'Quản trị định mức & ATTT Cấp độ 2', difficulty: 'EASY', type: 'TRUE_FALSE', count: 1 },
        { topic: 'Quản trị định mức & ATTT Cấp độ 2', difficulty: 'MEDIUM', type: 'SINGLE', count: 1 },
        { topic: 'Quản trị định mức & ATTT Cấp độ 2', difficulty: 'MEDIUM', type: 'MULTIPLE', count: 1 },
        { topic: 'Điều hành sản xuất mỏ TKV', difficulty: 'HARD', type: 'MATCHING', count: 1 },
        { topic: 'Điều hành sản xuất mỏ TKV', difficulty: 'HARD', type: 'ESSAY', count: 1 },
      ],
      totalPoints: 10.0,
      shuffleQuestions: true,
      shuffleChoices: true,
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-05T03:00:00.000Z',
    },
  ];

  const sessions: StoredExamSessionRecord[] = [
    {
      id: SEED_SPRINT4_IDS.SESSIONS.AT_2026_01_OPEN,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      paperId: SEED_SPRINT4_IDS.PAPERS.VBS_ATLD_2026_A,
      title: 'Ca thi sát hạch cuối khóa: Nhập môn ATLĐ mỏ hầm lò — Đợt 1/2026',
      startsAt: '2026-12-01T01:00:00.000Z',
      endsAt: '2027-03-31T16:59:59.000Z',
      durationMinutes: 45,
      passingScorePct: 80,
      allowReviewAnswers: true,
      maxAttempts: 2,
      maxViolations: 3,
      proctoringMode: 'BROWSER_GUARD',
      status: 'OPEN',
      createdBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      createdAt: '2026-12-06T01:00:00.000Z',
      updatedAt: '2026-12-06T01:00:00.000Z',
    },
    {
      id: SEED_SPRINT4_IDS.SESSIONS.QT_2026_05_OPEN,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      paperId: SEED_SPRINT4_IDS.PAPERS.VBS_QT_2026_A,
      title: 'Ca thi cuối khóa: Năng lực Quản đốc Công trường TKV — Khóa K05',
      startsAt: '2026-12-10T01:00:00.000Z',
      endsAt: '2027-03-31T16:59:59.000Z',
      durationMinutes: 45,
      passingScorePct: 70,
      allowReviewAnswers: false,
      maxAttempts: 2,
      maxViolations: 3,
      proctoringMode: 'BROWSER_GUARD',
      status: 'OPEN',
      createdBy: SEED_USER_IDS.GV_VBS_SQL,
      createdAt: '2026-12-10T01:00:00.000Z',
      updatedAt: '2026-12-10T01:00:00.000Z',
    },
    {
      id: SEED_SPRINT4_IDS.SESSIONS.CDS_2026_03_SCHEDULED,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      paperId: SEED_SPRINT4_IDS.PAPERS.VBS_QT_2026_A,
      title: 'Ca thi sát hạch Nhận thức An toàn thông tin Cấp độ 2 toàn Tập đoàn — Đợt 3',
      startsAt: '2027-02-15T01:00:00.000Z',
      endsAt: '2027-02-15T04:00:00.000Z',
      durationMinutes: 45,
      passingScorePct: 70,
      allowReviewAnswers: true,
      maxAttempts: 1,
      maxViolations: 3,
      proctoringMode: 'BROWSER_GUARD',
      status: 'SCHEDULED',
      createdBy: SEED_USER_IDS.ADMIN_CNTT,
      createdAt: '2026-12-11T02:00:00.000Z',
      updatedAt: '2026-12-11T02:00:00.000Z',
    },
  ];

  const attempts: StoredExamAttemptRecord[] = [
    {
      id: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      sessionId: SEED_SPRINT4_IDS.SESSIONS.AT_2026_01_OPEN,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      attemptNo: 1,
      paperQuestionOrder: [
        Q.Q01_CH4_SINGLE,
        Q.Q02_TUCUU_SINGLE,
        Q.Q03_CH4_MULTIPLE,
        Q.Q04_NOIQUY_TF,
        Q.Q05_KHIMO_MATCHING,
        Q.Q06_ATLD_ESSAY,
      ],
      flaggedQuestionIds: [Q.Q05_KHIMO_MATCHING],
      violationCount: 1,
      startedAt: '2026-12-12T01:30:00.000Z',
      expiresAt: '2026-12-12T02:15:00.000Z',
      lastSyncedAt: '2026-12-12T02:04:45.000Z',
      submittedAt: '2026-12-12T02:05:10.000Z',
      status: 'SUBMITTED',
      requiresManualGrading: false,
      gradedBy: SEED_USER_IDS.GV_PARTNER_LOCAL,
      gradedAt: '2026-12-12T04:10:00.000Z',
      result: {
        score: 9.75,
        objectiveScore: 8.0,
        essayScore: 1.75,
        maxScore: 10,
        percentage: 97.5,
        passed: true,
        requiresManualGrading: false,
        details: [
          { questionId: Q.Q01_CH4_SINGLE, points: 1.5, earnedPoints: 1.5, correct: true },
          { questionId: Q.Q02_TUCUU_SINGLE, points: 1.5, earnedPoints: 1.5, correct: true },
          { questionId: Q.Q03_CH4_MULTIPLE, points: 2.0, earnedPoints: 2.0, correct: true },
          { questionId: Q.Q04_NOIQUY_TF, points: 1.0, earnedPoints: 1.0, correct: true },
          { questionId: Q.Q05_KHIMO_MATCHING, points: 2.0, earnedPoints: 2.0, correct: true },
          {
            questionId: Q.Q06_ATLD_ESSAY,
            points: 2.0,
            earnedPoints: 1.75,
            correct: true,
            feedback:
              'Nêu đầy đủ quy trình kiểm tra đầu ca và phân biệt chính xác hướng rút lui khi cháy khí so với bục nước. Bổ sung thêm bước báo cáo bộ đàm điều độ mỏ sau khi ra vùng an toàn.',
          },
        ],
      },
      createdAt: '2026-12-12T01:30:00.000Z',
    },
    {
      id: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      sessionId: SEED_SPRINT4_IDS.SESSIONS.QT_2026_05_OPEN,
      learnerId: SEED_USER_IDS.HUONG_LT,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.HUONG_QT_2026_05,
      attemptNo: 1,
      paperQuestionOrder: [
        Q.Q07_GIAOCA_SINGLE,
        Q.Q08_ATTT_SINGLE,
        Q.Q09_DINHMUC_MULTIPLE,
        Q.Q10_DATASCOPE_TF,
        Q.Q11_QUANDOC_MATCHING,
        Q.Q12_QUANDOC_ESSAY,
      ],
      flaggedQuestionIds: [],
      violationCount: 0,
      startedAt: '2026-12-13T02:00:00.000Z',
      expiresAt: '2026-12-13T02:45:00.000Z',
      lastSyncedAt: '2026-12-13T02:38:00.000Z',
      submittedAt: '2026-12-13T02:38:15.000Z',
      status: 'SUBMITTED',
      requiresManualGrading: true,
      gradedBy: null,
      gradedAt: null,
      result: {
        score: 7.33,
        objectiveScore: 7.33,
        essayScore: null,
        maxScore: 10,
        percentage: 73.3,
        passed: true,
        requiresManualGrading: true,
        details: [
          { questionId: Q.Q07_GIAOCA_SINGLE, points: 1.5, earnedPoints: 1.5, correct: true },
          { questionId: Q.Q08_ATTT_SINGLE, points: 1.5, earnedPoints: 1.5, correct: true },
          { questionId: Q.Q09_DINHMUC_MULTIPLE, points: 2.0, earnedPoints: 1.33, correct: false },
          { questionId: Q.Q10_DATASCOPE_TF, points: 1.0, earnedPoints: 1.0, correct: true },
          { questionId: Q.Q11_QUANDOC_MATCHING, points: 2.0, earnedPoints: 2.0, correct: true },
          { questionId: Q.Q12_QUANDOC_ESSAY, points: 2.0, earnedPoints: 0.0, correct: null },
        ],
      },
      createdAt: '2026-12-13T02:00:00.000Z',
    },
  ];

  const attemptAnswers: StoredExamAttemptAnswerRecord[] = [
    // Đáp án Lượt thi 1 (Nguyễn Văn An — AT-2026-01)
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q01_CH4_SINGLE,
      answer: 'b',
      isFlagged: false,
      earnedPoints: 1.5,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-12T01:35:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q02_TUCUU_SINGLE,
      answer: 'a',
      isFlagged: false,
      earnedPoints: 1.5,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-12T01:39:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q03_CH4_MULTIPLE,
      answer: ['a', 'b', 'd'],
      isFlagged: false,
      earnedPoints: 2.0,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-12T01:45:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q04_NOIQUY_TF,
      answer: 'false',
      isFlagged: false,
      earnedPoints: 1.0,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-12T01:48:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q05_KHIMO_MATCHING,
      answer: {
        m1: 'Nhẹ hơn không khí, tích tụ sát nóc lò và khoảng trống phá hỏa, nổ mạnh ở nồng độ 5%–16%',
        m2: 'Sinh ra khi nổ mìn hoặc cháy than ngầm, kết hợp với Hemoglobin gây ngộ độc máu cấp tính',
        m3: 'Có mùi trứng thối đặc trưng, dễ hòa tan trong nước đọng lò cũ và gây tê liệt khứu giác ở nồng độ cao',
        m4: 'Nặng hơn không khí (tỷ trọng 1,52), thường lắng đọng ở nền lò thấp gây ngạt thở do thiếu oxy',
      },
      isFlagged: true,
      earnedPoints: 2.0,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-12T01:55:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      questionId: Q.Q06_ATLD_ESSAY,
      answer:
        'Đầu ca tại Công trường KT1 Hà Lầm, công nhân kiểm tra bình tự cứu, đèn lò, đo khí CH4/CO/O2 cách nóc lò 15cm, rà soát vì chống thủy lực theo hộ chiếu và kiểm tra ống gió cục bộ. Khi cháy nổ khí phải đeo bình tự cứu trong 60 giây và đi ngược chiều gió bẩn ra luồng gió sạch; khi bục nước phải di chuyển khẩn cấp lên các đường lò mức cao hơn.',
      isFlagged: false,
      earnedPoints: 1.75,
      isCorrect: true,
      graderFeedback:
        'Nêu đầy đủ quy trình kiểm tra đầu ca và phân biệt chính xác hướng rút lui khi cháy khí so với bục nước. Bổ sung thêm bước báo cáo bộ đàm điều độ mỏ sau khi ra vùng an toàn.',
      savedAt: '2026-12-12T02:04:45.000Z',
    },

    // Đáp án Lượt thi 2 (Lê Thu Hương — QT-2026-05)
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q07_GIAOCA_SINGLE,
      answer: 'a',
      isFlagged: false,
      earnedPoints: 1.5,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-13T02:06:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q08_ATTT_SINGLE,
      answer: 'c',
      isFlagged: false,
      earnedPoints: 1.5,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-13T02:11:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q09_DINHMUC_MULTIPLE,
      answer: ['a', 'd'],
      isFlagged: false,
      earnedPoints: 1.33,
      isCorrect: false,
      graderFeedback: null,
      savedAt: '2026-12-13T02:18:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q10_DATASCOPE_TF,
      answer: 'false',
      isFlagged: false,
      earnedPoints: 1.0,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-13T02:22:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q11_QUANDOC_MATCHING,
      answer: {
        m1: 'Nhật ký kiểm tra hộ chiếu chống giữ, sổ đo khí đầu ca và huấn luyện kèm cặp công nhân mới',
        m2: 'Biểu đồ điều độ chu kỳ khấu than/đào lò theo ca và phối hợp liên thông vận tải - sàng tuyển',
        m3: 'Thẻ khoán vật tư công đoạn, định mức điện năng/tấn than và nghiệm thu thu hồi vì chống',
        m4: 'Chấm công - điểm danh số hóa, đánh giá bậc thợ định kỳ và đối thoại dân chủ tại phân xưởng',
      },
      isFlagged: false,
      earnedPoints: 2.0,
      isCorrect: true,
      graderFeedback: null,
      savedAt: '2026-12-13T02:29:00.000Z',
    },
    {
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.HUONG_QT_2026_05_ATTEMPT_1,
      questionId: Q.Q12_QUANDOC_ESSAY,
      answer:
        'Đề xuất áp dụng bảng kiểm giao ca điện tử 15 phút trên máy tính bảng tại nhà giao ca công trường, đồng thời phân công mỗi thợ bậc 5/6 kèm cặp trực tiếp 1 công nhân mới trong suốt 90 ca đầu tiên có ký xác nhận an toàn hàng ca.',
      isFlagged: false,
      earnedPoints: null,
      isCorrect: null,
      graderFeedback: null,
      savedAt: '2026-12-13T02:38:00.000Z',
    },
  ];

  const violations: StoredExamViolationRecord[] = [
    {
      id: SEED_SPRINT4_IDS.VIOLATIONS.AN_TAB_SWITCH_1,
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      violationType: 'TAB_SWITCH',
      details:
        'Trình duyệt phát hiện chuyển tab khỏi màn hình phòng thi (cảnh báo lần 1/3 — BROWSER_GUARD).',
      occurredAt: '2026-12-12T01:51:20.000Z',
    },
  ];

  const questionReports: StoredExamQuestionReportRecord[] = [
    {
      id: SEED_SPRINT4_IDS.REPORTS.AN_REPORT_Q05_MATCHING,
      questionId: Q.Q05_KHIMO_MATCHING,
      attemptId: SEED_SPRINT4_IDS.ATTEMPTS.AN_AT_2026_01_ATTEMPT_1,
      sessionId: SEED_SPRINT4_IDS.SESSIONS.AT_2026_01_OPEN,
      reporterId: SEED_USER_IDS.HV_HALAM_KT1,
      reason: 'Đề xuất làm rõ thuật ngữ chuyên ngành',
      description:
        'Đề nghị ghi rõ thêm ký hiệu tỷ trọng khí CO2 so với không khí (1,52) ở vế phải câu ghép đôi để công nhân mới dễ phân biệt với khí CO.',
      status: 'OPEN',
      resolvedBy: null,
      resolvedNote: null,
      createdAt: '2026-12-12T01:56:00.000Z',
      resolvedAt: null,
    },
  ];

  return {
    questions,
    papers,
    sessions,
    attempts,
    attemptAnswers,
    violations,
    questionReports,
  };
}
