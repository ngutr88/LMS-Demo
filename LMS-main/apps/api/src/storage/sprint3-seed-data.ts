import {
  AssignmentSubmissionStatus,
  LessonProgressStatus,
  ScheduleEventType,
  WatchedInterval,
} from '@lms/shared-types';
import { SEED_SPRINT2_IDS } from './sprint2-seed-data';

// =============================================================================
// Stored Record Types cho 5 bảng Sprint 3 (khớp 06-sprint3-learning-assignments.sql)
// =============================================================================

export interface StoredLessonProgressRecord {
  id: string;
  enrollmentId: string;
  lessonId: string;
  status: LessonProgressStatus;
  watchedIntervals: WatchedInterval[];
  watchedSeconds: number;
  durationSeconds: number;
  completionPercent: number;
  lastPositionSeconds: number;
  maxReachedSeconds: number;
  scormCmiData: Record<string, unknown>;
  scormLessonStatus: string | null;
  scormScoreRaw: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredLessonNoteRecord {
  id: string;
  enrollmentId: string;
  lessonId: string;
  learnerId: string;
  timestampSeconds: number;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAssignmentRecord {
  id: string;
  courseId: string;
  classId: string | null;
  lessonId: string | null;
  title: string;
  instructions: string;
  maxScore: number;
  passingScore: number;
  dueAt: string | null;
  allowLateSubmission: boolean;
  maxFileSizeMb: number;
  allowedExtensions: string[];
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredAssignmentAttachment {
  id: string;
  fileName: string;
  objectKey: string;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
}

export interface StoredAssignmentSubmissionRecord {
  id: string;
  assignmentId: string;
  enrollmentId: string;
  learnerId: string;
  status: AssignmentSubmissionStatus;
  contentHtml: string;
  answersHtml: Record<string, string>;
  attachments: StoredAssignmentAttachment[];
  submittedAt: string | null;
  score: number | null;
  feedback: string | null;
  gradedBy: string | null;
  gradedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredClassSessionRecord {
  id: string;
  classId: string;
  title: string;
  sessionType: ScheduleEventType;
  startAt: string;
  endAt: string;
  locationOrUrl: string | null;
  instructorId: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Sprint3SeedSnapshot {
  lessonProgress: StoredLessonProgressRecord[];
  lessonNotes: StoredLessonNoteRecord[];
  assignments: StoredAssignmentRecord[];
  assignmentSubmissions: StoredAssignmentSubmissionRecord[];
  classSessions: StoredClassSessionRecord[];
}

// =============================================================================
// UUID Đồng bộ 100% với infra/postgres/07-seed-sprint3-vbs-tkv.sql
// =============================================================================

const SEED_USER_UUID = {
  GV_HAI: '0193b204-0000-7000-8000-000000000005',
  GV_NAM: '0193b204-0000-7000-8000-000000000006',
  HV_AN: '0193b204-0000-7000-8000-000000000007',
  HV_BINH: '0193b204-0000-7000-8000-000000000008',
} as const;

export const SEED_SPRINT3_IDS = {
  LESSON_PROGRESS: {
    AN_AT_L1: '0193b220-0000-7000-8000-000000000001',
    AN_AT_L2: '0193b220-0000-7000-8000-000000000002',
    BINH_AT_L1: '0193b220-0000-7000-8000-000000000003',
    BINH_AT_L2: '0193b220-0000-7000-8000-000000000004',
    AN_QT_L1: '0193b220-0000-7000-8000-000000000005',
    AN_CDS_L1: '0193b220-0000-7000-8000-000000000006',
  },
  LESSON_NOTES: {
    AN_QT_NOTE1: '0193b221-0000-7000-8000-000000000001',
    AN_CDS_NOTE1: '0193b221-0000-7000-8000-000000000002',
    BINH_AT_NOTE1: '0193b221-0000-7000-8000-000000000003',
  },
  ASSIGNMENTS: {
    ATLD_01: '0193b222-0000-7000-8000-000000000001',
    QT_01: '0193b222-0000-7000-8000-000000000002',
    CDS_ATTT_01: '0193b222-0000-7000-8000-000000000003',
  },
  ASSIGNMENT_SUBMISSIONS: {
    AN_ATLD_GRADED: '0193b223-0000-7000-8000-000000000001',
    BINH_ATLD_SUBMITTED: '0193b223-0000-7000-8000-000000000002',
    AN_QT_DRAFT: '0193b223-0000-7000-8000-000000000003',
  },
  CLASS_SESSIONS: {
    AT_01_ONLINE_LIVE: '0193b224-0000-7000-8000-000000000001',
    CDS_03_ONLINE_LIVE: '0193b224-0000-7000-8000-000000000002',
    AT_12_OFFLINE_CLASS: '0193b224-0000-7000-8000-000000000003',
    AT_01_ASSIGNMENT_DEADLINE: '0193b224-0000-7000-8000-000000000004',
    QT_05_OFFLINE_CLASS: '0193b224-0000-7000-8000-000000000005',
    AT_01_EXAM_REMINDER: '0193b224-0000-7000-8000-000000000006',
  },
} as const;

const BASE_SEED_TIME = '2026-12-01T01:00:00.000Z';

export function createSprint3SeedSnapshot(): Sprint3SeedSnapshot {
  const lessonProgress: StoredLessonProgressRecord[] = [
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.AN_AT_L1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000001',
      status: 'COMPLETED',
      watchedIntervals: [[0, 900]],
      watchedSeconds: 900,
      durationSeconds: 900,
      completionPercent: 100,
      lastPositionSeconds: 900,
      maxReachedSeconds: 900,
      scormCmiData: {},
      scormLessonStatus: null,
      scormScoreRaw: null,
      completedAt: '2026-11-10T08:30:00.000Z',
      createdAt: '2026-11-10T08:00:00.000Z',
      updatedAt: '2026-11-10T08:30:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.AN_AT_L2,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000002',
      status: 'COMPLETED',
      watchedIntervals: [[0, 1200]],
      watchedSeconds: 1200,
      durationSeconds: 1200,
      completionPercent: 100,
      lastPositionSeconds: 1200,
      maxReachedSeconds: 1200,
      scormCmiData: {
        'cmi.core.lesson_status': 'passed',
        'cmi.core.lesson_location': 'slide_12_complete',
        'cmi.core.score.raw': '92',
        'cmi.core.total_time': '00:20:00',
        'cmi.suspend_data': 'step=12;oxygen_check=ok;seal_ok=true',
      },
      scormLessonStatus: 'passed',
      scormScoreRaw: 92,
      completedAt: '2026-11-12T09:45:00.000Z',
      createdAt: '2026-11-12T09:20:00.000Z',
      updatedAt: '2026-11-12T09:45:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.BINH_AT_L1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000001',
      status: 'COMPLETED',
      watchedIntervals: [
        [0, 480],
        [480, 860],
      ],
      watchedSeconds: 860,
      durationSeconds: 900,
      completionPercent: 95.56,
      lastPositionSeconds: 860,
      maxReachedSeconds: 860,
      scormCmiData: {},
      scormLessonStatus: null,
      scormScoreRaw: null,
      completedAt: '2026-11-20T07:15:00.000Z',
      createdAt: '2026-11-20T06:55:00.000Z',
      updatedAt: '2026-11-20T07:15:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.BINH_AT_L2,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000002',
      status: 'IN_PROGRESS',
      watchedIntervals: [
        [0, 300],
        [300, 540],
      ],
      watchedSeconds: 540,
      durationSeconds: 1200,
      completionPercent: 45,
      lastPositionSeconds: 540,
      maxReachedSeconds: 540,
      scormCmiData: {
        'cmi.core.lesson_status': 'incomplete',
        'cmi.core.lesson_location': 'slide_05_mask_strap',
        'cmi.core.score.raw': '40',
        'cmi.core.total_time': '00:09:00',
        'cmi.suspend_data': 'step=5;oxygen_check=pending',
      },
      scormLessonStatus: 'incomplete',
      scormScoreRaw: 40,
      completedAt: null,
      createdAt: '2026-11-21T08:00:00.000Z',
      updatedAt: '2026-11-21T08:15:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.AN_QT_L1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      lessonId: '0193b215-0000-7000-8000-000000000007',
      status: 'IN_PROGRESS',
      watchedIntervals: [
        [0, 180],
        [180, 420],
      ],
      watchedSeconds: 420,
      durationSeconds: 1500,
      completionPercent: 28,
      lastPositionSeconds: 420,
      maxReachedSeconds: 420,
      scormCmiData: {},
      scormLessonStatus: null,
      scormScoreRaw: null,
      completedAt: null,
      createdAt: '2026-12-05T07:00:00.000Z',
      updatedAt: '2026-12-05T07:10:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_PROGRESS.AN_CDS_L1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_CDS_2026_03,
      lessonId: '0193b215-0000-7000-8000-000000000009',
      status: 'IN_PROGRESS',
      watchedIntervals: [
        [0, 320],
        [320, 540],
      ],
      watchedSeconds: 540,
      durationSeconds: 900,
      completionPercent: 60,
      lastPositionSeconds: 540,
      maxReachedSeconds: 540,
      scormCmiData: {
        'cmi.completion_status': 'incomplete',
        'cmi.location': 'module_3_phishing_quiz',
        'cmi.score.raw': '75',
        'cmi.suspend_data': 'm1=done;m2=done;m3=in_progress',
      },
      scormLessonStatus: 'incomplete',
      scormScoreRaw: 75,
      completedAt: null,
      createdAt: '2026-12-06T09:00:00.000Z',
      updatedAt: '2026-12-06T09:20:00.000Z',
    },
  ];

  const lessonNotes: StoredLessonNoteRecord[] = [
    {
      id: SEED_SPRINT3_IDS.LESSON_NOTES.AN_QT_NOTE1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      lessonId: '0193b215-0000-7000-8000-000000000007',
      learnerId: SEED_USER_UUID.HV_AN,
      timestampSeconds: 185,
      content:
        'Quy tắc giao ca 15 phút chuẩn TKV: 5 phút kiểm điểm an toàn ca trước, 5 phút chốt hộ chiếu chống giữ & sản lượng ca mới, 5 phút kiểm tra trang bị bảo hộ cá nhân trước khi xuống lò.',
      createdAt: '2026-12-05T07:05:00.000Z',
      updatedAt: '2026-12-05T07:05:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_NOTES.AN_CDS_NOTE1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_CDS_2026_03,
      lessonId: '0193b215-0000-7000-8000-000000000009',
      learnerId: SEED_USER_UUID.HV_AN,
      timestampSeconds: 320,
      content:
        'Lưu ý ATTT Cấp độ 2: Không chia sẻ mật khẩu AD-Domain, luôn kiểm tra tên miền người gửi trước khi mở tệp đính kèm và bật xác thực MFA 2 lớp.',
      createdAt: '2026-12-06T09:12:00.000Z',
      updatedAt: '2026-12-06T09:12:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.LESSON_NOTES.BINH_AT_NOTE1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000002',
      learnerId: SEED_USER_UUID.HV_BINH,
      timestampSeconds: 410,
      content:
        'Thời gian thao tác đeo bình tự cứu cách ly tối đa 60 giây — phải kiểm tra niêm phong, kẹp mũi và ống ngậm trước khi di chuyển theo hướng gió sạch.',
      createdAt: '2026-11-21T08:10:00.000Z',
      updatedAt: '2026-11-21T08:10:00.000Z',
    },
  ];

  const assignments: StoredAssignmentRecord[] = [
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENTS.ATLD_01,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      lessonId: '0193b215-0000-7000-8000-000000000001',
      title: 'Bài tự luận ATLĐ 01: Quy trình kiểm tra an toàn đầu ca & xử lý sự cố khí mỏ hầm lò',
      instructions:
        '<p><strong>Yêu cầu bài làm:</strong></p><ol><li>Trình bày quy trình 5 bước kiểm tra an toàn trước khi vào gương lò chợ theo Nghị định 44/2016/NĐ-CP và QCVN 01:2011/BCT.</li><li>Phân tích phương án xử lý tại chỗ khi cảm biến phát hiện nồng độ khí CH4 vượt ngưỡng 1,0% tại đơn vị anh/chị đang công tác.</li><li>Đính kèm sơ đồ tuyến thoát hiểm hoặc bảng kiểm an toàn đầu ca (định dạng PDF/DOCX, tối đa 20MB).</li></ol>',
      maxScore: 10,
      passingScore: 7,
      dueAt: '2026-12-22T16:59:59.000Z',
      allowLateSubmission: true,
      maxFileSizeMb: 20,
      allowedExtensions: ['.pdf', '.doc', '.docx'],
      createdBy: SEED_USER_UUID.GV_NAM,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENTS.QT_01,
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      lessonId: '0193b215-0000-7000-8000-000000000007',
      title:
        'Bài tự luận Quản trị 01: Lập kịch bản điều hành giao ca 15 phút & kiểm soát định mức công trường',
      instructions:
        '<p><strong>Yêu cầu bài làm:</strong></p><ol><li>Xây dựng kịch bản điều hành giao ca 15 phút mẫu cho một công trường khai thác hầm lò (hoặc lộ thiên) gồm 45 công nhân/ca.</li><li>Đề xuất 3 giải pháp cụ thể giúp giảm tiêu hao vật tư chống giữ và điện năng trên mỗi tấn than nguyên khai.</li></ol>',
      maxScore: 10,
      passingScore: 5,
      dueAt: '2026-12-28T16:59:59.000Z',
      allowLateSubmission: false,
      maxFileSizeMb: 20,
      allowedExtensions: ['.pdf', '.doc', '.docx', '.xlsx'],
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENTS.CDS_ATTT_01,
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      lessonId: '0193b215-0000-7000-8000-000000000009',
      title:
        'Bài tập tình huống ATTT Cấp độ 2: Ứng cứu sự cố email giả mạo (Phishing) tại đơn vị TKV',
      instructions:
        '<p><strong>Tình huống:</strong> Bạn nhận được email có tiêu đề <em>"[KHẨN] Cập nhật bảng lương tháng 12 TKV"</em> từ địa chỉ lạ kèm tệp <code>.zip</code> yêu cầu đăng nhập lại mật khẩu AD-Domain.</p><p>Hãy nêu rõ 4 dấu hiệu nhận diện tấn công Phishing và quy trình báo cáo ứng cứu sự cố theo chuẩn TCVN 11930:2017.</p>',
      maxScore: 10,
      passingScore: 6,
      dueAt: '2026-12-30T16:59:59.000Z',
      allowLateSubmission: true,
      maxFileSizeMb: 20,
      allowedExtensions: ['.pdf', '.doc', '.docx'],
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
  ];

  const assignmentSubmissions: StoredAssignmentSubmissionRecord[] = [
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENT_SUBMISSIONS.AN_ATLD_GRADED,
      assignmentId: SEED_SPRINT3_IDS.ASSIGNMENTS.ATLD_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      learnerId: SEED_USER_UUID.HV_AN,
      status: 'GRADED',
      contentHtml:
        '<h3>1. Quy trình 5 bước kiểm tra an toàn đầu ca tại Công trường KT1 - Than Hà Lầm</h3><p>Bước 1: Kiểm tra trạng thái sức khỏe, thẻ bài, đèn lò và bình tự cứu cá nhân trước khi xuống giếng.<br/>Bước 2: Đo kiểm nồng độ khí CH4, CO2, O2 tại khu vực đầu gương lò bằng máy đo đa khí cầm tay.<br/>Bước 3: Kiểm tra tình trạng vì chống thủy lực, nóc lò và gương than theo đúng hộ chiếu khai thác.<br/>Bước 4: Kiểm tra hệ thống quạt gió cục bộ, đường ống gió và cảm biến cảnh báo khí tự động.<br/>Bước 5: Ký xác nhận sổ giao nhận ca an toàn cùng ca trưởng trước khi khởi động máy khấu.</p><h3>2. Phương án xử lý khi CH4 vượt 1,0%</h3><p>Lập tức ngừng toàn bộ thiết bị điện không phòng nổ trong khu vực, báo trực ban điều độ mỏ, kiểm tra lưu lượng quạt gió cục bộ và sơ tán công nhân ra tuyến gió sạch theo sơ đồ đính kèm.</p>',
      answersHtml: {},
      attachments: [
        {
          id: 'att-0193b223-01',
          fileName: 'quy-trinh-atld-dau-ca-nguyenvanan.pdf',
          objectKey:
            'submissions/0193b223-0000-7000-8000-000000000001/quy-trinh-atld-dau-ca-nguyenvanan.pdf',
          sizeBytes: 1482500,
          mimeType: 'application/pdf',
          uploadedAt: '2026-12-08T09:28:10.000Z',
        },
      ],
      submittedAt: '2026-12-08T09:30:00.000Z',
      score: 9,
      feedback:
        'Bài làm trình bày mạch lạc, đúng quy chuẩn QCVN 01:2011/BCT và gắn sát thực tế Công trường Khai thác 1 - Than Hà Lầm. Sơ đồ tuyến thoát hiểm rõ ràng. Đạt yêu cầu xuất sắc.',
      gradedBy: SEED_USER_UUID.GV_NAM,
      gradedAt: '2026-12-09T14:20:00.000Z',
      createdAt: '2026-12-08T09:00:00.000Z',
      updatedAt: '2026-12-09T14:20:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENT_SUBMISSIONS.BINH_ATLD_SUBMITTED,
      assignmentId: SEED_SPRINT3_IDS.ASSIGNMENTS.ATLD_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      learnerId: SEED_USER_UUID.HV_BINH,
      status: 'SUBMITTED',
      contentHtml:
        '<h3>Báo cáo kiểm tra an toàn đầu ca &amp; giám sát khí mỏ — Công ty CP Than Núi Béo</h3><p>Tại công trường khai thác hầm lò, cán bộ ATVSLĐ phối hợp ca trưởng thực hiện kiểm tra nhật ký đo khí ca trước, đối chiếu hệ thống quan trắc khí tập trung tại phòng điều khiển trung tâm và rà soát 100% thiết bị bảo hộ của công nhân.</p><p>Khi nồng độ CH4 tiệm cận ngưỡng cảnh báo, thực hiện tăng cường lưu lượng gió cục bộ, cắt điện khu vực bị ảnh hưởng và thông báo ngay cho Phó Giám đốc An toàn trực ca.</p>',
      answersHtml: {},
      attachments: [
        {
          id: 'att-0193b223-02',
          fileName: 'bang-kiem-atld-nuibeo-tranthibinh.docx',
          objectKey:
            'submissions/0193b223-0000-7000-8000-000000000002/bang-kiem-atld-nuibeo-tranthibinh.docx',
          sizeBytes: 845200,
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          uploadedAt: '2026-12-10T11:12:40.000Z',
        },
      ],
      submittedAt: '2026-12-10T11:15:00.000Z',
      score: null,
      feedback: null,
      gradedBy: null,
      gradedAt: null,
      createdAt: '2026-12-10T10:30:00.000Z',
      updatedAt: '2026-12-10T11:15:00.000Z',
    },
    {
      id: SEED_SPRINT3_IDS.ASSIGNMENT_SUBMISSIONS.AN_QT_DRAFT,
      assignmentId: SEED_SPRINT3_IDS.ASSIGNMENTS.QT_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      learnerId: SEED_USER_UUID.HV_AN,
      status: 'DRAFT',
      contentHtml:
        '<h3>Bản nháp kịch bản giao ca 15 phút — Công trường Khai thác Hầm lò 1</h3><p>- Phút 00–05: Tổng kết tình hình an toàn, khí mỏ và tồn tại kỹ thuật ca trước.<br/>- Phút 05–10: Phân công tổ đội theo từng diện sản xuất, chốt định mức vật tư gỗ chèn &amp; vì neo.<br/>- Phút 10–15: (Đang hoàn thiện phương án tối ưu điện năng băng tải...)</p>',
      answersHtml: {},
      attachments: [],
      submittedAt: null,
      score: null,
      feedback: null,
      gradedBy: null,
      gradedAt: null,
      createdAt: '2026-12-10T15:00:00.000Z',
      updatedAt: '2026-12-10T15:25:00.000Z',
    },
  ];

  const classSessions: StoredClassSessionRecord[] = [
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.AT_01_ONLINE_LIVE,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      title: 'Giải đáp trực tuyến: Quy chuẩn QCVN 01:2011/BCT & Kiểm soát khí CH4 hầm lò',
      sessionType: 'ONLINE_LIVE',
      startAt: '2026-12-14T01:30:00.000Z',
      endAt: '2026-12-14T03:30:00.000Z',
      locationOrUrl: 'https://meet.vbs.edu.vn/rooms/at-2026-01-qcvn01',
      instructorId: SEED_USER_UUID.GV_NAM,
      description:
        'Giảng viên trực tiếp giải đáp tình huống kiểm tra khí mỏ và hướng dẫn hoàn thiện Bài tự luận ATLĐ 01.',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.CDS_03_ONLINE_LIVE,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      title: 'Hội thảo trực tuyến: Nhận diện email Phishing & Cấu hình MFA 2 lớp TKV',
      sessionType: 'ONLINE_LIVE',
      startAt: '2026-12-16T07:00:00.000Z',
      endAt: '2026-12-16T09:00:00.000Z',
      locationOrUrl: 'https://meet.vbs.edu.vn/rooms/cds-2026-03-attt',
      instructorId: SEED_USER_UUID.GV_HAI,
      description:
        'Hướng dẫn thực hành phòng chống tấn công xã hội và tuân thủ tiêu chuẩn ATTT Cấp độ 2 (TCVN 11930:2017).',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.AT_12_OFFLINE_CLASS,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      title: 'Khai giảng & Thực hành trực tiếp: Sử dụng bình tự cứu cá nhân hầm lò',
      sessionType: 'OFFLINE_CLASS',
      startAt: '2026-12-20T01:00:00.000Z',
      endAt: '2026-12-20T04:30:00.000Z',
      locationOrUrl: 'Hội trường tầng 2 — Công ty CP Than Hà Lầm (TP. Hạ Long)',
      instructorId: SEED_USER_UUID.GV_NAM,
      description:
        'Buổi học tập trung có điểm danh QR và kiểm tra thao tác đeo bình tự cứu cá nhân trong 60 giây.',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.AT_01_ASSIGNMENT_DEADLINE,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      title: 'Hạn cuối nộp Bài tự luận ATLĐ 01: Kiểm tra an toàn đầu ca hầm lò',
      sessionType: 'ASSIGNMENT_DEADLINE',
      startAt: '2026-12-22T15:59:59.000Z',
      endAt: '2026-12-22T16:59:59.000Z',
      locationOrUrl: '/hoc-vien/bai-tap/0193b222-0000-7000-8000-000000000001',
      instructorId: SEED_USER_UUID.GV_NAM,
      description:
        'Học viên hoàn tất bài tự luận và tải lên tệp sơ đồ thoát hiểm trước 23:59 ngày 22/12/2026.',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.QT_05_OFFLINE_CLASS,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      title: 'Khai giảng & Chuyên đề tập trung: Năng lực Quản đốc Công trường TKV K05',
      sessionType: 'OFFLINE_CLASS',
      startAt: '2026-12-25T01:30:00.000Z',
      endAt: '2026-12-25T09:30:00.000Z',
      locationOrUrl: 'Giảng đường B201 — Trường QTKD Vinacomin (VBS)',
      instructorId: SEED_USER_UUID.GV_HAI,
      description:
        'Thảo luận tình huống điều hành sản xuất an toàn và quản trị định mức kinh tế - kỹ thuật tại công trường.',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: SEED_SPRINT3_IDS.CLASS_SESSIONS.AT_01_EXAM_REMINDER,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      title: 'Nhắc lịch Ca thi sát hạch cuối khóa: Nhập môn ATLĐ mỏ hầm lò (Đợt 1/2026)',
      sessionType: 'EXAM_REMINDER',
      startAt: '2026-12-29T01:00:00.000Z',
      endAt: '2026-12-29T02:30:00.000Z',
      locationOrUrl: 'Phòng thi trực tuyến LMS VBS (Giám sát trình duyệt BROWSER_GUARD)',
      instructorId: SEED_USER_UUID.GV_NAM,
      description:
        'Yêu cầu hoàn thành >= 95% thời lượng các bài giảng bắt buộc trước khi vào phòng thi sát hạch.',
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
  ];

  return {
    lessonProgress,
    lessonNotes,
    assignments,
    assignmentSubmissions,
    classSessions,
  };
}
