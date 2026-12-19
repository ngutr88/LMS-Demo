import { createHash } from 'crypto';
import {
  type CertificateSignatureMode,
  type CertificateSnapshotDto,
  type CertificateStatus,
  type CompletionDecision,
  type CompletionProposal,
  type NotificationCategory,
  type NotificationType,
} from '@lms/shared-types';
import { SEED_ORG_IDS, SEED_USER_IDS } from './seed-data';
import { SEED_SPRINT2_IDS } from './sprint2-seed-data';

// =============================================================================
// Stored Record Types cho 4 bảng Sprint 5 (11-sprint5-certificates-notifications.sql)
// =============================================================================

export type CertificateTemplateRecordStatus = 'ACTIVE' | 'ARCHIVED';

export interface StoredCertificateTemplateRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  titleText: string;
  issuerName: string;
  signerName: string;
  signerTitle: string;
  layoutHtml: string;
  backgroundKey: string | null;
  accentColor: string;
  dynamicFields: string[];
  defaultValidityMonths: number | null;
  signatureMode: CertificateSignatureMode;
  isDefault: boolean;
  status: CertificateTemplateRecordStatus;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCompletionReviewRecord {
  id: string;
  enrollmentId: string;
  classId: string;
  learnerId: string;
  contentPct: number;
  attendancePct: number;
  quizScore: number | null;
  finalExamScore: number | null;
  assignmentScore: number | null;
  finalWeightedScore: number;
  systemProposal: CompletionProposal;
  proposalReasons: string[];
  finalDecision: CompletionDecision;
  reviewedBy: string | null;
  reviewedAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCertificateSnapshotPayload extends CertificateSnapshotDto {
  certCode?: string;
  holderEmployeeCodeMasked?: string | null;
  parentOrgCode?: string | null;
  parentOrgName?: string | null;
  programCode?: string | null;
  programName?: string | null;
  gradeRank?: string | null;
  validityMonths?: number | null;
  issuedAt?: string;
  expiresAt?: string | null;
  templateCode?: string;
  issuerOrganization?: string;
}

export interface StoredCertificateRecord {
  id: string;
  certCode: string;
  serialYear: number;
  serialNumber: number;
  enrollmentId: string;
  completionReviewId: string | null;
  learnerId: string;
  courseId: string;
  classId: string;
  templateId: string;
  issuedAt: string;
  expiresAt: string | null;
  validityMonths: number | null;
  pdfStorageKey: string | null;
  verificationHash: string;
  signatureMode: CertificateSignatureMode;
  qrVerifyUrl: string;
  snapshotPayload: StoredCertificateSnapshotPayload;
  status: CertificateStatus;
  issuedBy: string | null;
  revokedBy: string | null;
  revokedReason: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredNotificationRecord {
  id: string;
  recipientId: string;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  body: string;
  actionUrl: string | null;
  metadata: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface Sprint5SeedSnapshot {
  certificateTemplates: StoredCertificateTemplateRecord[];
  completionReviews: StoredCompletionReviewRecord[];
  certificates: StoredCertificateRecord[];
  notifications: StoredNotificationRecord[];
}

// =============================================================================
// UUID Đồng bộ 100% với infra/postgres/12-seed-sprint5-vbs-tkv.sql (0193b240..0193b243)
// =============================================================================

export const SEED_SPRINT5_IDS = {
  TEMPLATES: {
    TPL_ATLD_24M: '0193b240-0000-7000-8000-000000000001',
    TPL_QTKD_PERM: '0193b240-0000-7000-8000-000000000002',
  },
  COMPLETION_REVIEWS: {
    AN_AT_2026_01: '0193b241-0000-7000-8000-000000000001',
    BINH_AT_2026_01: '0193b241-0000-7000-8000-000000000002',
    AN_QT_2026_05: '0193b241-0000-7000-8000-000000000003',
    HUONG_QT_2026_05: '0193b241-0000-7000-8000-000000000004',
  },
  CERTIFICATES: {
    VBS_2026_0001: '0193b242-0000-7000-8000-000000000001',
  },
  NOTIFICATIONS: {
    AN_CERT_ISSUED: '0193b243-0000-7000-8000-000000000001',
    AN_ASSIGNMENT_GRADED: '0193b243-0000-7000-8000-000000000002',
    AN_EXAM_REMINDER_QT: '0193b243-0000-7000-8000-000000000003',
    BINH_EXAM_REMINDER_AT: '0193b243-0000-7000-8000-000000000004',
    BINH_ENROLLMENT_APPROVED: '0193b243-0000-7000-8000-000000000005',
    HUONG_COMPLETION_PENDING: '0193b243-0000-7000-8000-000000000006',
    HUNG_ENROLLMENT_REQUEST: '0193b243-0000-7000-8000-000000000007',
    ADMIN_SECURITY_ALERT: '0193b243-0000-7000-8000-000000000008',
  },
} as const;

export function computeSeedCertificateSha256(canonicalPayload: string): string {
  return createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

export function createSprint5SeedSnapshot(): Sprint5SeedSnapshot {
  const atldLayoutHtml =
    '<div class="vbs-cert vbs-cert--atld" style="font-family: \'Be Vietnam Pro\', sans-serif; border: 6px double #1c498c; padding: 36px;">' +
    '<header style="text-align: center;">' +
    '<p style="margin: 0; font-weight: 700; color: #1c498c;">TẬP ĐOÀN CÔNG NGHIỆP THAN - KHOÁNG SẢN VIỆT NAM (TKV)</p>' +
    '<h2 style="margin: 4px 0 16px; color: #1c498c;">TRƯỜNG QUẢN TRỊ KINH DOANH - VINACOMIN (VBS)</h2>' +
    '<h1 style="margin: 12px 0; color: #b91c1c; letter-spacing: 1px;">GIẤY CHỨNG NHẬN HUẤN LUYỆN AN TOÀN VỆ SINH LAO ĐỘNG</h1>' +
    '<p style="margin: 0; font-size: 13px;">Mã chứng nhận: <strong>{{certCode}}</strong></p>' +
    '</header>' +
    '<section style="margin: 24px 0; line-height: 1.7;">' +
    '<p>Chứng nhận học viên: <strong>{{holderFullName}}</strong> — Mã nhân viên: <strong>{{employeeCode}}</strong></p>' +
    '<p>Đơn vị công tác: <strong>{{orgName}}</strong></p>' +
    '<p>Đã hoàn thành chương trình huấn luyện &amp; sát hạch: <strong>{{courseTitle}}</strong> (Lớp: <strong>{{classCode}}</strong>)</p>' +
    '<p>Điểm tổng kết: <strong>{{finalWeightedScore}}/100</strong> — Xếp loại: <strong>{{gradeRank}}</strong></p>' +
    '<p>Ngày cấp: <strong>{{issuedDate}}</strong> — Có giá trị đến ngày: <strong>{{expiresDate}}</strong></p>' +
    '</section>' +
    '<footer style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px;">' +
    '<div class="qr-box"><small>Tra cứu QR: {{qrVerifyUrl}}<br/>SHA-256: {{verificationHash}}</small></div>' +
    '<div class="signer-box" style="text-align: center;"><strong>{{signerTitle}}</strong><br/><br/><strong>{{signerName}}</strong></div>' +
    '</footer></div>';

  const qtkdLayoutHtml =
    '<div class="vbs-cert vbs-cert--qtkd" style="font-family: \'Be Vietnam Pro\', sans-serif; border: 6px double #D99A2B; padding: 36px;">' +
    '<header style="text-align: center;">' +
    '<p style="margin: 0; font-weight: 700; color: #1c498c;">TẬP ĐOÀN CÔNG NGHIỆP THAN - KHOÁNG SẢN VIỆT NAM (TKV)</p>' +
    '<h2 style="margin: 4px 0 16px; color: #1c498c;">TRƯỜNG QUẢN TRỊ KINH DOANH - VINACOMIN (VBS)</h2>' +
    '<h1 style="margin: 12px 0; color: #1c498c; letter-spacing: 1px;">CHỨNG CHỈ BỒI DƯỠNG QUẢN TRỊ CẤP TRUNG</h1>' +
    '<p style="margin: 0; font-size: 13px;">Số hiệu chứng chỉ: <strong>{{certCode}}</strong></p>' +
    '</header>' +
    '<section style="margin: 24px 0; line-height: 1.7;">' +
    '<p>Cấp cho học viên: <strong>{{holderFullName}}</strong> — Mã nhân viên: <strong>{{employeeCode}}</strong></p>' +
    '<p>Đơn vị công tác: <strong>{{orgName}}</strong></p>' +
    '<p>Đã hoàn thành khóa bồi dưỡng: <strong>{{courseTitle}}</strong> (Lớp: <strong>{{classCode}}</strong>)</p>' +
    '<p>Điểm tổng kết: <strong>{{finalWeightedScore}}/100</strong> — Hiệu lực: <strong>Vô thời hạn</strong></p>' +
    '<p>Ngày cấp: <strong>{{issuedDate}}</strong></p>' +
    '</section>' +
    '<footer style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px;">' +
    '<div class="qr-box"><small>Xác thực trực tuyến: {{qrVerifyUrl}}<br/>SHA-256: {{verificationHash}}</small></div>' +
    '<div class="signer-box" style="text-align: center;"><strong>{{signerTitle}}</strong><br/><br/><strong>{{signerName}}</strong></div>' +
    '</footer></div>';

  const certificateTemplates: StoredCertificateTemplateRecord[] = [
    {
      id: SEED_SPRINT5_IDS.TEMPLATES.TPL_ATLD_24M,
      code: 'TPL-ATLD-24M',
      name: 'Chứng nhận Huấn luyện ATVSLĐ Mỏ Hầm lò — Hiệu lực 24 tháng',
      description:
        'Mẫu chứng nhận chuẩn Nghị định 44/2016/NĐ-CP và QCVN 01:2011/BCT dành cho các khóa huấn luyện An toàn vệ sinh lao động và kỹ thuật mỏ hầm lò bắt buộc tại Tập đoàn TKV (thời hạn 24 tháng, nhúng QR xác thực và dấu bảo mật SHA-256).',
      titleText: 'GIẤY CHỨNG NHẬN HUẤN LUYỆN AN TOÀN VỆ SINH LAO ĐỘNG',
      issuerName: 'TRƯỜNG QUẢN TRỊ KINH DOANH - VINACOMIN (VBS)',
      signerName: 'TS. Nguyễn Văn Hiệu',
      signerTitle: 'Hiệu trưởng Trường Quản trị Kinh doanh - Vinacomin (VBS)',
      layoutHtml: atldLayoutHtml,
      backgroundKey: 'certificates/templates/vbs-atld-24m-a4.png',
      accentColor: '#1C498C',
      dynamicFields: [
        'certCode',
        'holderFullName',
        'employeeCode',
        'orgName',
        'courseTitle',
        'classCode',
        'finalWeightedScore',
        'gradeRank',
        'issuedDate',
        'expiresDate',
        'qrVerifyUrl',
        'verificationHash',
        'signerName',
        'signerTitle',
      ],
      defaultValidityMonths: 24,
      signatureMode: 'QR_SEAL',
      isDefault: true,
      status: 'ACTIVE',
      isActive: true,
      createdBy: SEED_USER_IDS.HUONG_LT,
      createdAt: '2026-11-15T02:00:00.000Z',
      updatedAt: '2026-11-15T02:00:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.TEMPLATES.TPL_QTKD_PERM,
      code: 'TPL-QTKD-PERM',
      name: 'Chứng chỉ Bồi dưỡng Quản trị Cấp Trung TKV — Vô thời hạn',
      description:
        'Mẫu chứng chỉ bồi dưỡng nghiệp vụ quản trị doanh nghiệp, năng lực Quản đốc công trường và cán bộ quản lý cấp phòng trực thuộc Tập đoàn TKV (không giới hạn thời hạn hiệu lực).',
      titleText: 'CHỨNG CHỈ BỒI DƯỠNG QUẢN TRỊ CẤP TRUNG',
      issuerName: 'TRƯỜNG QUẢN TRỊ KINH DOANH - VINACOMIN (VBS)',
      signerName: 'TS. Nguyễn Văn Hiệu',
      signerTitle: 'Hiệu trưởng Trường Quản trị Kinh doanh - Vinacomin (VBS)',
      layoutHtml: qtkdLayoutHtml,
      backgroundKey: 'certificates/templates/vbs-qtkd-perm-a4.png',
      accentColor: '#D99A2B',
      dynamicFields: [
        'certCode',
        'holderFullName',
        'employeeCode',
        'orgName',
        'courseTitle',
        'classCode',
        'finalWeightedScore',
        'issuedDate',
        'qrVerifyUrl',
        'verificationHash',
        'signerName',
        'signerTitle',
      ],
      defaultValidityMonths: null,
      signatureMode: 'QR_SEAL',
      isDefault: false,
      status: 'ACTIVE',
      isActive: true,
      createdBy: SEED_USER_IDS.HUONG_LT,
      createdAt: '2026-11-15T02:30:00.000Z',
      updatedAt: '2026-11-15T02:30:00.000Z',
    },
  ];

  const completionReviews: StoredCompletionReviewRecord[] = [
    {
      id: SEED_SPRINT5_IDS.COMPLETION_REVIEWS.AN_AT_2026_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      contentPct: 100.0,
      attendancePct: 100.0,
      quizScore: 7.5,
      finalExamScore: 9.75,
      assignmentScore: 9.0,
      finalWeightedScore: 96.5,
      systemProposal: 'PASS',
      proposalReasons: [
        'Hoàn thành 100% học liệu bắt buộc (đạt ngưỡng >= 100%).',
        'Bài thi sát hạch cuối khóa đạt 9.75/10 (đạt ngưỡng >= 8.0/10).',
        'Điểm tổng kết trọng số đạt 96.50/100 (Xuất sắc).',
      ],
      finalDecision: 'APPROVED_PASS',
      reviewedBy: SEED_USER_IDS.HUONG_LT,
      reviewedAt: '2026-12-12T08:15:00.000Z',
      note: 'Hoàn thành 100% học liệu chống tua, bài tự luận đạt 9,0/10 và bài thi sát hạch cuối khóa đạt 9,75/10 (tổng kết 96,5/100 điểm — Xuất sắc). Đủ điều kiện cấp chứng nhận ATVSLĐ hiệu lực 24 tháng.',
      createdAt: '2026-12-12T07:30:00.000Z',
      updatedAt: '2026-12-12T08:15:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.COMPLETION_REVIEWS.BINH_AT_2026_01,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      learnerId: SEED_USER_IDS.HV_NUIBEO,
      contentPct: 45.0,
      attendancePct: 100.0,
      quizScore: 4.0,
      finalExamScore: 0.0,
      assignmentScore: 0.0,
      finalWeightedScore: 26.5,
      systemProposal: 'FAIL',
      proposalReasons: [
        'Tiến độ học liệu đạt 45% (chưa đạt ngưỡng tối thiểu 100%).',
        'Chưa tham dự hoặc chưa hoàn thành bài thi sát hạch cuối khóa (ngưỡng tối thiểu 8.0/10).',
      ],
      finalDecision: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      note: 'Chưa đạt ngưỡng tiến độ học liệu bắt buộc (45% < 100%, bài mô phỏng SCORM bình tự cứu đang học dở ở slide 05) và chưa tham dự ca thi sát hạch cuối khóa.',
      createdAt: '2026-12-12T07:30:00.000Z',
      updatedAt: '2026-12-12T07:30:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.COMPLETION_REVIEWS.AN_QT_2026_05,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      contentPct: 95.0,
      attendancePct: 90.0,
      quizScore: 8.5,
      finalExamScore: 8.2,
      assignmentScore: 8.5,
      finalWeightedScore: 89.1,
      systemProposal: 'PASS',
      proposalReasons: [
        'Tiến độ học liệu đạt 95% (đạt ngưỡng >= 90%).',
        'Tỷ lệ chuyên cần đạt 90% (đạt ngưỡng >= 80%).',
        'Điểm thi cuối khóa đạt 8.2/10 (đạt ngưỡng >= 7.0/10).',
      ],
      finalDecision: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      note: 'Đạt đầy đủ các ngưỡng tiêu chí lớp Bồi dưỡng Quản đốc K05 (tiến độ 95% >= 90%, chuyên cần 90% >= 80%, thi cuối khóa 8,2/10 >= 7,0). Đề xuất CBQL phê duyệt Đạt.',
      createdAt: '2026-12-14T03:00:00.000Z',
      updatedAt: '2026-12-14T03:00:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.COMPLETION_REVIEWS.HUONG_QT_2026_05,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.HUONG_QT_2026_05,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      learnerId: SEED_USER_IDS.HUONG_LT,
      contentPct: 92.0,
      attendancePct: 85.0,
      quizScore: 8.0,
      finalExamScore: 7.33,
      assignmentScore: 7.5,
      finalWeightedScore: 83.79,
      systemProposal: 'REVIEW',
      proposalReasons: [
        'Bài thi cuối khóa còn câu hỏi tự luận đang chờ chấm/đối soát điểm cuối (điểm khách quan hiện tại 7.33/10 >= 7.0/10).',
        'Đề xuất CBQL xem xét hồ sơ trước khi phê duyệt cấp chứng chỉ.',
      ],
      finalDecision: 'PENDING',
      reviewedBy: null,
      reviewedAt: null,
      note: 'Điểm phần thi khách quan đạt 7,33/10 (>= 7,0), câu tự luận điều hành giao ca đang chờ đối soát điểm cuối và có 1 buổi học tập trung xin phép đến muộn do công tác điều phối đào tạo — đề xuất CBQL xem xét phê duyệt.',
      createdAt: '2026-12-14T03:05:00.000Z',
      updatedAt: '2026-12-14T03:05:00.000Z',
    },
  ];

  // Khớp chính xác công thức pgcrypto digest() trong 12-seed-sprint5-vbs-tkv.sql dòng 244..253
  const seedCertHash = computeSeedCertificateSha256(
    'VBS-2026-0001|0193b204-0000-7000-8000-000000000007|20260145|ATLD-BASE-01|AT-2026-01|2026-12-12T08:30:00Z|2028-12-12T08:30:00Z',
  );

  const certificates: StoredCertificateRecord[] = [
    {
      id: SEED_SPRINT5_IDS.CERTIFICATES.VBS_2026_0001,
      certCode: 'VBS-2026-0001',
      serialYear: 2026,
      serialNumber: 1,
      enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      completionReviewId: SEED_SPRINT5_IDS.COMPLETION_REVIEWS.AN_AT_2026_01,
      learnerId: SEED_USER_IDS.HV_HALAM_KT1,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      templateId: SEED_SPRINT5_IDS.TEMPLATES.TPL_ATLD_24M,
      issuedAt: '2026-12-12T08:30:00.000Z',
      expiresAt: '2028-12-12T08:30:00.000Z',
      validityMonths: 24,
      pdfStorageKey: 'certificates/2026/VBS-2026-0001.pdf',
      verificationHash: seedCertHash,
      signatureMode: 'QR_SEAL',
      qrVerifyUrl: 'https://lms.vbs.edu.vn/xac-thuc/VBS-2026-0001',
      snapshotPayload: {
        certCode: 'VBS-2026-0001',
        holderFullName: 'Nguyễn Văn An',
        holderEmployeeCode: '20260145',
        holderEmployeeCodeMasked: '2026****',
        positionName: 'Công nhân Khai thác mỏ hầm lò',
        orgId: SEED_ORG_IDS.HL_KT1,
        orgCode: 'HL-KT1',
        orgName: 'Công trường Khai thác Hầm lò 1 - Than Hà Lầm',
        parentOrgCode: 'HL',
        parentOrgName: 'Công ty Cổ phần Than Hà Lầm - Vinacomin',
        programCode: 'PRG-ATLD-MO',
        programName: 'Huấn luyện An toàn vệ sinh lao động & Kỹ thuật mỏ hầm lò',
        programCategory: 'An toàn & Kỹ thuật mỏ',
        courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
        courseCode: 'ATLD-BASE-01',
        courseTitle: 'Nhập môn An toàn vệ sinh lao động mỏ hầm lò',
        estimatedHours: 8.0,
        classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
        classCode: 'AT-2026-01',
        className: 'Lớp Huấn luyện Nhập môn ATLĐ mỏ hầm lò — Đợt 1/2026',
        finalWeightedScore: 96.5,
        finalExamScore: 9.75,
        gradeRank: 'Xuất sắc',
        validityMonths: 24,
        issuedAt: '2026-12-12T08:30:00.000Z',
        expiresAt: '2028-12-12T08:30:00.000Z',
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
      createdAt: '2026-12-12T08:30:00.000Z',
      updatedAt: '2026-12-12T08:30:00.000Z',
    },
  ];

  const notifications: StoredNotificationRecord[] = [
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.AN_CERT_ISSUED,
      recipientId: SEED_USER_IDS.HV_HALAM_KT1,
      category: 'CERTIFICATE',
      type: 'CERT_ISSUED',
      title: 'Đã cấp chứng nhận ATVSLĐ điện tử mã VBS-2026-0001',
      body: 'Chúc mừng bạn đã hoàn thành xuất sắc lớp AT-2026-01 (96,5/100 điểm) và được Trường VBS cấp chứng nhận điện tử VBS-2026-0001 (hiệu lực 24 tháng đến ngày 12/12/2028). Bạn có thể tải tệp PDF có mã QR xác thực ngay trên hệ thống.',
      actionUrl: '/certificates',
      metadata: {
        certificateId: SEED_SPRINT5_IDS.CERTIFICATES.VBS_2026_0001,
        certCode: 'VBS-2026-0001',
        classCode: 'AT-2026-01',
        validityMonths: 24,
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-12T08:31:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.AN_ASSIGNMENT_GRADED,
      recipientId: SEED_USER_IDS.HV_HALAM_KT1,
      category: 'TRAINING',
      type: 'ASSIGNMENT_GRADED',
      title: 'Bài tự luận ATLĐ 01 đã được giảng viên chấm điểm (9,0/10)',
      body: 'TS. Vũ Hoàng Nam đã chấm điểm và gửi nhận xét cho Bài tự luận ATLĐ 01 của bạn trong lớp AT-2026-01: Bài làm bám sát QCVN 01:2011/BCT và thực tế Công trường KT1 - Than Hà Lầm.',
      actionUrl: '/assignments/0193b222-0000-7000-8000-000000000001',
      metadata: {
        assignmentId: '0193b222-0000-7000-8000-000000000001',
        submissionId: '0193b223-0000-7000-8000-000000000001',
        score: 9.0,
        maxScore: 10.0,
      },
      isRead: true,
      readAt: '2026-12-10T01:20:00.000Z',
      createdAt: '2026-12-09T14:25:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.AN_EXAM_REMINDER_QT,
      recipientId: SEED_USER_IDS.HV_HALAM_KT1,
      category: 'EXAM',
      type: 'EXAM_REMINDER',
      title: 'Nhắc lịch ca thi cuối khóa: Năng lực Quản đốc Công trường TKV (QT-2026-05)',
      body: 'Ca thi cuối khóa lớp QT-2026-05 đang mở trên hệ thống (thời lượng 45 phút, chế độ giám sát trình duyệt BROWSER_GUARD). Hồ sơ xét hoàn thành của bạn đã sẵn sàng chờ Hội đồng Đào tạo phê duyệt.',
      actionUrl: '/exams',
      metadata: {
        sessionId: '0193b232-0000-7000-8000-000000000002',
        classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
        classCode: 'QT-2026-05',
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-14T01:00:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.BINH_EXAM_REMINDER_AT,
      recipientId: SEED_USER_IDS.HV_NUIBEO,
      category: 'EXAM',
      type: 'EXAM_REMINDER',
      title: 'Cần hoàn thành 100% học liệu bắt buộc trước khi thi sát hạch lớp AT-2026-01',
      body: 'Tiến độ học tập hiện tại của bạn ở lớp AT-2026-01 đạt 45%. Vui lòng hoàn thành bài mô phỏng SCORM 1.2 sử dụng bình tự cứu cá nhân hầm lò để mở khóa ca thi sát hạch cuối khóa.',
      actionUrl: `/my-classes/${SEED_SPRINT2_IDS.CLASSES.AT_2026_01}`,
      metadata: {
        classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
        classCode: 'AT-2026-01',
        progressPct: 45.0,
        requiredPct: 100.0,
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-13T02:00:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.BINH_ENROLLMENT_APPROVED,
      recipientId: SEED_USER_IDS.HV_NUIBEO,
      category: 'TRAINING',
      type: 'ENROLLMENT_APPROVED',
      title: 'Ghi danh thành công vào lớp huấn luyện bắt buộc AT-2026-01',
      body: 'Phòng Đào tạo Trường VBS đã phê duyệt ghi danh của bạn vào lớp Nhập môn ATLĐ mỏ hầm lò — Đợt 1/2026. Khóa học áp dụng kiểm soát chống tua video (1.0x) theo quy định an toàn TKV.',
      actionUrl: `/my-classes/${SEED_SPRINT2_IDS.CLASSES.AT_2026_01}`,
      metadata: {
        classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
        enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
        classCode: 'AT-2026-01',
      },
      isRead: true,
      readAt: '2026-11-02T03:15:00.000Z',
      createdAt: '2026-11-02T02:05:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.HUONG_COMPLETION_PENDING,
      recipientId: SEED_USER_IDS.HUONG_LT,
      category: 'CERTIFICATE',
      type: 'COMPLETION_APPROVED',
      title: '2 hồ sơ xét hoàn thành lớp QT-2026-05 đang chờ CBQL phê duyệt cấp chứng chỉ',
      body: 'Hệ thống đã chạy đối chiếu tự động tiêu chí hoàn thành lớp Bồi dưỡng Quản đốc Công trường TKV — Khóa K05 (1 đề xuất Đạt, 1 đề xuất Cần xem xét). Vui lòng kiểm tra và phê duyệt phát hành chứng chỉ hàng loạt.',
      actionUrl: '/ops/completion',
      metadata: {
        classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
        classCode: 'QT-2026-05',
        pendingReviews: 2,
        proposedPass: 1,
        proposedReview: 1,
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-14T03:10:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.HUNG_ENROLLMENT_REQUEST,
      recipientId: SEED_USER_IDS.CBQL_HALAM_SQL,
      category: 'TRAINING',
      type: 'ENROLLMENT_APPROVED',
      title: 'Hồ sơ đăng ký chờ duyệt: Lớp ATLĐ Chuyên sâu Khí mỏ CH4 (AT-2026-12)',
      body: 'Công nhân Nguyễn Văn An (Mã NV 20260145 — Công trường KT1 Hà Lầm) đã được cấp chứng nhận khóa tiên quyết ATLD-BASE-01 (VBS-2026-0001) và gửi yêu cầu tham gia lớp AT-2026-12.',
      actionUrl: '/ops/classes',
      metadata: {
        classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
        enrollmentId: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_12,
        employeeCode: '20260145',
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-12T09:00:00.000Z',
    },
    {
      id: SEED_SPRINT5_IDS.NOTIFICATIONS.ADMIN_SECURITY_ALERT,
      recipientId: SEED_USER_IDS.ADMIN_CNTT,
      category: 'SECURITY',
      type: 'SECURITY_ALERT',
      title: 'Đối soát toàn vẹn Audit Log & Chữ ký băm SHA-256 Chứng chỉ số (ATTT Cấp độ 2)',
      body: 'Tác vụ kiểm định bảo mật tự động xác nhận phân vùng audit_logs_2026_12 đảm bảo tính bất biến Append-Only và 100% chứng chỉ điện tử VBS-2026-* khớp chữ ký băm SHA-256.',
      actionUrl: '/admin/audit-logs',
      metadata: {
        standard: 'TCVN_11930_2017_LEVEL_2',
        auditPartition: 'audit_logs_2026_12',
        verifiedCertCount: 1,
        signatureDriver: 'QR_SEAL',
      },
      isRead: false,
      readAt: null,
      createdAt: '2026-12-15T00:30:00.000Z',
    },
  ];

  return {
    certificateTemplates,
    completionReviews,
    certificates,
    notifications,
  };
}
