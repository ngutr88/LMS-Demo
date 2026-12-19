import {
  ClassStatus,
  CompletionThresholdsDto,
  CompletionWeightsDto,
  CourseStatus,
  DeliveryMode,
  EnrollmentSource,
  EnrollmentStatus,
  MaterialType,
  ProgramStatus,
  TranscodeStatus,
} from '@lms/shared-types';
import { SEED_ORG_IDS } from './seed-data';

// =============================================================================
// Stored Record Types cho 9 bảng Sprint 2
// =============================================================================

export interface StoredProgramRecord {
  id: string;
  code: string;
  name: string;
  category: string;
  programType: string;
  description: string | null;
  orgId: string | null;
  status: ProgramStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredMaterialRecord {
  id: string;
  orgId: string;
  title: string;
  description: string | null;
  materialType: MaterialType;
  storageKey: string;
  hlsManifestKey: string | null;
  scormLaunchUrl: string | null;
  mimeType: string | null;
  originalFilename: string | null;
  durationSeconds: number | null;
  pageCount: number | null;
  fileSizeBytes: number;
  isShared: boolean;
  transcodeStatus: TranscodeStatus;
  transcodeError: string | null;
  tags: string[];
  metadata: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredCourseRecord {
  id: string;
  code: string;
  programId: string | null;
  orgId: string | null;
  title: string;
  description: string | null;
  objectives: string[];
  coverImageUrl: string | null;
  estimatedHours: number;
  defaultDeliveryMode: DeliveryMode;
  hasCertificate: boolean;
  certValidityMonths: number | null;
  preventFastForward: boolean;
  isMandatory: boolean;
  status: CourseStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredCoursePrerequisiteRecord {
  id: string;
  courseId: string;
  prereqCourseId: string | null;
  prereqCompetencyId: string | null;
  minCompetencyLevel: number | null;
  createdAt: string;
}

export interface StoredCourseChapterRecord {
  id: string;
  courseId: string;
  chapterOrder: number;
  title: string;
  unlockSequentially: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredLessonRecord {
  id: string;
  chapterId: string;
  lessonOrder: number;
  title: string;
  summaryHtml: string | null;
  durationMinutes: number | null;
  isMandatory: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredLessonMaterialRecord {
  id: string;
  lessonId: string;
  materialId: string;
  sortOrder: number;
  isRequired: boolean;
  createdAt: string;
}

export interface StoredClassRecord {
  id: string;
  code: string;
  courseId: string;
  planItemId: string | null;
  hostOrgId: string;
  instructorId: string | null;
  name: string;
  deliveryMode: DeliveryMode;
  roomLocation: string | null;
  meetingUrl: string | null;
  startDate: string;
  endDate: string;
  registrationDeadline: string | null;
  maxLearners: number;
  allowWaitlist: boolean;
  enrollmentApprovalRequired: boolean;
  completionWeights: CompletionWeightsDto;
  completionThresholds: CompletionThresholdsDto;
  status: ClassStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredClassEnrollmentRecord {
  id: string;
  classId: string;
  learnerId: string;
  source: EnrollmentSource;
  isMandatory: boolean;
  status: EnrollmentStatus;
  progressPct: number;
  waitlistPosition: number | null;
  note: string | null;
  rejectionReason: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  enrolledAt: string;
  completedAt: string | null;
  updatedAt: string;
}

export interface Sprint2SeedSnapshot {
  programs: StoredProgramRecord[];
  materials: StoredMaterialRecord[];
  courses: StoredCourseRecord[];
  coursePrerequisites: StoredCoursePrerequisiteRecord[];
  courseChapters: StoredCourseChapterRecord[];
  lessons: StoredLessonRecord[];
  lessonMaterials: StoredLessonMaterialRecord[];
  classes: StoredClassRecord[];
  classEnrollments: StoredClassEnrollmentRecord[];
}

// =============================================================================
// UUID Đồng bộ 100% với infra/postgres/05-seed-sprint2-vbs-tkv.sql
// =============================================================================

const SEED_USER_UUID = {
  ADMIN: '0193b204-0000-7000-8000-000000000001',
  CBQL_VBS: '0193b204-0000-7000-8000-000000000003',
  CBQL_HL: '0193b204-0000-7000-8000-000000000004',
  GV_HAI: '0193b204-0000-7000-8000-000000000005',
  GV_NAM: '0193b204-0000-7000-8000-000000000006',
  HV_AN: '0193b204-0000-7000-8000-000000000007',
  HV_BINH: '0193b204-0000-7000-8000-000000000008',
} as const;

export const SEED_SPRINT2_IDS = {
  PROGRAMS: {
    ATLD_MO: '0193b210-0000-7000-8000-000000000001',
    QT_QLCT: '0193b210-0000-7000-8000-000000000002',
    CDS_ATTT: '0193b210-0000-7000-8000-000000000003',
  },
  MATERIALS: {
    VIDEO_CH4: '0193b211-0000-7000-8000-000000000001',
    SCORM12_TUCUU: '0193b211-0000-7000-8000-000000000002',
    PDF_ATLD_NHOM3: '0193b211-0000-7000-8000-000000000003',
    SLIDE_HL_THONG_GIO: '0193b211-0000-7000-8000-000000000004',
    VIDEO_GIAO_CA: '0193b211-0000-7000-8000-000000000005',
    SCORM2004_ATTT: '0193b211-0000-7000-8000-000000000006',
    PDF_DINH_MUC: '0193b211-0000-7000-8000-000000000007',
    VIDEO_HL_PROCESSING: '0193b211-0000-7000-8000-000000000008',
  },
  COURSES: {
    ATLD_BASE_01: '0193b212-0000-7000-8000-000000000001',
    ATLD_HL_02: '0193b212-0000-7000-8000-000000000002',
    QT_QD_01: '0193b212-0000-7000-8000-000000000003',
    CDS_ATTT_01: '0193b212-0000-7000-8000-000000000004',
    QT_CP_02: '0193b212-0000-7000-8000-000000000005',
  },
  PREREQUISITES: {
    ATLD_HL_02_REQUIRES_BASE: '0193b213-0000-7000-8000-000000000001',
  },
  CLASSES: {
    AT_2026_01: '0193b217-0000-7000-8000-000000000001',
    AT_2026_12: '0193b217-0000-7000-8000-000000000002',
    QT_2026_05: '0193b217-0000-7000-8000-000000000003',
    CDS_2026_03: '0193b217-0000-7000-8000-000000000004',
    QT_2026_08: '0193b217-0000-7000-8000-000000000005',
  },
  ENROLLMENTS: {
    AN_AT_2026_01: '0193b218-0000-7000-8000-000000000001',
    BINH_AT_2026_01: '0193b218-0000-7000-8000-000000000002',
    AN_AT_2026_12: '0193b218-0000-7000-8000-000000000003',
    HUONG_QT_2026_05: '0193b218-0000-7000-8000-000000000004',
    AN_QT_2026_05: '0193b218-0000-7000-8000-000000000005',
    BINH_QT_2026_05: '0193b218-0000-7000-8000-000000000006',
    AN_CDS_2026_03: '0193b218-0000-7000-8000-000000000007',
  },
} as const;

const BASE_SEED_TIME = '2026-11-01T01:00:00.000Z';

export function createSprint2SeedSnapshot(): Sprint2SeedSnapshot {
  const programs: StoredProgramRecord[] = [
    {
      id: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      code: 'PRG-ATLD-MO',
      name: 'Huấn luyện An toàn vệ sinh lao động & Kỹ thuật mỏ hầm lò',
      category: 'An toàn & Kỹ thuật mỏ',
      programType: 'Sát hạch định kỳ',
      description:
        'Chương trình huấn luyện bắt buộc theo Nghị định 44/2016/NĐ-CP và QCVN 01:2011/BCT cho cán bộ, kỹ sư và công nhân khai thác mỏ hầm lò TKV.',
      orgId: SEED_ORG_IDS.VBS,
      status: 'ACTIVE',
      createdBy: SEED_USER_UUID.CBQL_VBS,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.PROGRAMS.QT_QLCT,
      code: 'PRG-QT-QLCT',
      name: 'Quản trị Doanh nghiệp & Năng lực Quản đốc / Cấp phòng TKV',
      category: 'Quản trị & Kinh doanh',
      programType: 'Bồi dưỡng',
      description:
        'Chương trình chuẩn hóa năng lực điều hành sản xuất, quản trị định mức kinh tế - kỹ thuật cho đội ngũ Quản đốc công trường và cán bộ cấp phòng.',
      orgId: SEED_ORG_IDS.VBS,
      status: 'ACTIVE',
      createdBy: SEED_USER_UUID.CBQL_VBS,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.PROGRAMS.CDS_ATTT,
      code: 'PRG-CDS-ATTT',
      name: 'Chuyển đổi số, Mỏ thông minh & An toàn thông tin Cấp độ 2',
      category: 'Công nghệ & Chuyển đổi số',
      programType: 'Bồi dưỡng',
      description:
        'Trang bị kiến thức vận hành hệ thống số hóa mỏ và tuân thủ An toàn thông tin Cấp độ 2 (TCVN 11930:2017) cho toàn thể CBCNV Tập đoàn TKV.',
      orgId: SEED_ORG_IDS.VBS_CNTT,
      status: 'ACTIVE',
      createdBy: SEED_USER_UUID.ADMIN,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
  ];

  const materials: StoredMaterialRecord[] = [
    {
      id: SEED_SPRINT2_IDS.MATERIALS.VIDEO_CH4,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Video bài giảng: Quy chuẩn QCVN 01:2011/BCT — Kiểm soát khí mê-tan (CH4) hầm lò',
      description:
        'Bài giảng video chuẩn HLS đa độ phân giải (360p/720p) trình bày quy trình đo khí CH4, CO2 và xử lý vượt ngưỡng an toàn trong gương lò chợ.',
      materialType: 'VIDEO_HLS',
      storageKey: 'raw/videos/0193b211-0000-7000-8000-000000000001/qcvn01-khi-metan-ch4.mp4',
      hlsManifestKey: 'hls/0193b211-0000-7000-8000-000000000001/master.m3u8',
      scormLaunchUrl: null,
      mimeType: 'video/mp4',
      originalFilename: 'qcvn01-khi-metan-ch4.mp4',
      durationSeconds: 1800,
      pageCount: null,
      fileSizeBytes: 185600000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['ATLĐ', 'QCVN 01', 'CH4', 'HLS'],
      metadata: { renditions: ['360p', '720p'], codec: 'h264', segmentSeconds: 6 },
      createdBy: SEED_USER_UUID.GV_NAM,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.SCORM12_TUCUU,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Gói SCORM 1.2: Mô phỏng xử lý sự cố cháy nổ khí mỏ & sử dụng bình tự cứu',
      description:
        'Học liệu tương tác SCORM 1.2 chạy trên subdomain cô lập scorm-content, đánh giá thao tác đeo bình tự cứu cá nhân trong 60 giây.',
      materialType: 'SCORM_12',
      storageKey: 'scorm-packages/0193b211-0000-7000-8000-000000000002/scorm-tu-cuu-ham-lo.zip',
      hlsManifestKey: null,
      scormLaunchUrl: 'scorm/0193b211-0000-7000-8000-000000000002/index_lms.html',
      mimeType: 'application/zip',
      originalFilename: 'scorm-tu-cuu-ham-lo.zip',
      durationSeconds: 1200,
      pageCount: null,
      fileSizeBytes: 42800000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['SCORM 1.2', 'Bình tự cứu', 'Hầm lò'],
      metadata: {
        scormVersion: '1.2',
        manifestTitle: 'Mo phong binh tu cuu ham lo',
        zipSlipChecked: true,
      },
      createdBy: SEED_USER_UUID.GV_NAM,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.PDF_ATLD_NHOM3,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Giáo trình PDF: An toàn vệ sinh lao động Nhóm 3 — Khai thác mỏ hầm lò',
      description:
        'Tài liệu chính thức của Trường VBS cập nhật năm 2026 về nội quy an toàn, hộ chiếu chống giữ lò và quy trình giao nhận ca hầm lò.',
      materialType: 'PDF',
      storageKey: 'documents/0193b211-0000-7000-8000-000000000003/giao-trinh-atld-nhom3-2026.pdf',
      hlsManifestKey: null,
      scormLaunchUrl: null,
      mimeType: 'application/pdf',
      originalFilename: 'giao-trinh-atld-nhom3-2026.pdf',
      durationSeconds: null,
      pageCount: 48,
      fileSizeBytes: 9450000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['Giáo trình', 'ATLĐ Nhóm 3', 'PDF'],
      metadata: { watermark: 'VBS-TKV-INTERNAL' },
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.SLIDE_HL_THONG_GIO,
      orgId: SEED_ORG_IDS.HL,
      title: 'Slide bài giảng: Quy trình vận hành trạm quạt gió chính & thông gió cục bộ Hà Lầm',
      description:
        'Bộ slide trực quan lưu hành nội bộ Công ty CP Than Hà Lầm phục vụ tập huấn công trường Thông gió - Thoát nước.',
      materialType: 'SLIDE',
      storageKey: 'slides/0193b211-0000-7000-8000-000000000004/thong-gio-ham-lo-halam.pdf',
      hlsManifestKey: null,
      scormLaunchUrl: null,
      mimeType: 'application/pdf',
      originalFilename: 'thong-gio-ham-lo-halam.pdf',
      durationSeconds: null,
      pageCount: 32,
      fileSizeBytes: 6200000,
      isShared: false,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['Hà Lầm', 'Thông gió', 'Slide'],
      metadata: { sourceFormat: 'pptx' },
      createdBy: SEED_USER_UUID.CBQL_HL,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.VIDEO_GIAO_CA,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Video bài giảng: Kỹ năng giao ca sản xuất & điều hành Công trường mỏ an toàn',
      description:
        'Bài giảng tình huống thực tế của Khoa Quản trị Doanh nghiệp VBS về phương pháp điều hành ca sản xuất và quản lý rủi ro tại hiện trường.',
      materialType: 'VIDEO_HLS',
      storageKey: 'raw/videos/0193b211-0000-7000-8000-000000000005/ky-nang-giao-ca-quan-doc.mp4',
      hlsManifestKey: 'hls/0193b211-0000-7000-8000-000000000005/master.m3u8',
      scormLaunchUrl: null,
      mimeType: 'video/mp4',
      originalFilename: 'ky-nang-giao-ca-quan-doc.mp4',
      durationSeconds: 1500,
      pageCount: null,
      fileSizeBytes: 142000000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['Quản đốc', 'Giao ca', 'HLS'],
      metadata: { renditions: ['360p', '720p'], codec: 'h264', segmentSeconds: 6 },
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.SCORM2004_ATTT,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      title: 'Gói SCORM 2004: Nhận thức An toàn thông tin Cấp độ 2 & Phòng chống Phishing TKV',
      description:
        'Khóa tương tác SCORM 2004 hướng dẫn bảo vệ tài khoản AD-Domain, xác thực MFA 2 lớp và nhận diện email giả mạo trong mạng nội bộ TKV.',
      materialType: 'SCORM_2004',
      storageKey: 'scorm-packages/0193b211-0000-7000-8000-000000000006/scorm-attt-capdo2.zip',
      hlsManifestKey: null,
      scormLaunchUrl: 'scorm/0193b211-0000-7000-8000-000000000006/story.html',
      mimeType: 'application/zip',
      originalFilename: 'scorm-attt-capdo2.zip',
      durationSeconds: 900,
      pageCount: null,
      fileSizeBytes: 31500000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['SCORM 2004', 'ATTT Cấp độ 2', 'Phishing'],
      metadata: { scormVersion: '2004_4th', zipSlipChecked: true },
      createdBy: SEED_USER_UUID.ADMIN,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.PDF_DINH_MUC,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Sổ tay PDF: Định mức kinh tế - kỹ thuật & Quản trị giá thành khai thác than TKV',
      description:
        'Tài liệu tham khảo phân tích cấu trúc chi phí công đoạn đào lò, khai thác, vận tải và sàng tuyển than.',
      materialType: 'PDF',
      storageKey: 'documents/0193b211-0000-7000-8000-000000000007/so-tay-dinh-muc-ktkt-tkv.pdf',
      hlsManifestKey: null,
      scormLaunchUrl: null,
      mimeType: 'application/pdf',
      originalFilename: 'so-tay-dinh-muc-ktkt-tkv.pdf',
      durationSeconds: null,
      pageCount: 36,
      fileSizeBytes: 7850000,
      isShared: true,
      transcodeStatus: 'READY',
      transcodeError: null,
      tags: ['Định mức', 'Chi phí', 'PDF'],
      metadata: { watermark: 'VBS-TKV-INTERNAL' },
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.MATERIALS.VIDEO_HL_PROCESSING,
      orgId: SEED_ORG_IDS.HL,
      title: 'Video hiện trường: Vận hành giàn chống tự hành cơ giới hóa lò chợ -300 Hà Lầm',
      description:
        'Video quay thực tế tại lò chợ cơ giới hóa đồng bộ công suất 1,2 triệu tấn/năm (đang trong hàng đợi Worker chuyển mã HLS).',
      materialType: 'VIDEO_HLS',
      storageKey: 'raw/videos/0193b211-0000-7000-8000-000000000008/co-gioi-hoa-lo-cho-halam.mp4',
      hlsManifestKey: null,
      scormLaunchUrl: null,
      mimeType: 'video/mp4',
      originalFilename: 'co-gioi-hoa-lo-cho-halam.mp4',
      durationSeconds: 2100,
      pageCount: null,
      fileSizeBytes: 248000000,
      isShared: false,
      transcodeStatus: 'PROCESSING',
      transcodeError: null,
      tags: ['Hà Lầm', 'Cơ giới hóa', 'HLS'],
      metadata: { queuedAt: '2026-12-11T09:00:00Z' },
      createdBy: SEED_USER_UUID.CBQL_HL,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
  ];

  const courses: StoredCourseRecord[] = [
    {
      id: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      code: 'ATLD-BASE-01',
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Nhập môn An toàn vệ sinh lao động mỏ hầm lò',
      description:
        'Khóa học nền tảng bắt buộc cho toàn bộ công nhân, kỹ sư làm việc trong hầm lò trước khi tham gia các chuyên đề sát hạch an toàn chuyên sâu.',
      objectives: [
        'Nắm vững quy định pháp luật về ATVSLĐ theo Nghị định 44/2016/NĐ-CP',
        'Tuân thủ nghiêm ngặt quy trình giao nhận ca và trang bị bảo hộ cá nhân',
        'Nhận diện sớm nguy cơ tụt lở nóc lò và rò rỉ khí độc',
      ],
      coverImageUrl: '/images/courses/atld-base-01.jpg',
      estimatedHours: 8.0,
      defaultDeliveryMode: 'ONLINE',
      hasCertificate: true,
      certValidityMonths: 24,
      preventFastForward: true,
      isMandatory: true,
      status: 'PUBLISHED',
      createdBy: SEED_USER_UUID.GV_NAM,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      code: 'ATLD-HL-02',
      programId: SEED_SPRINT2_IDS.PROGRAMS.ATLD_MO,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Huấn luyện ATLĐ chuyên sâu: Thông gió, Khí mỏ CH4 & Ứng cứu sự cố hầm lò',
      description:
        'Khóa huấn luyện chuyên sâu bắt buộc chống tua nhanh (1.0x, >= 95% thời lượng), kết hợp mô phỏng SCORM bình tự cứu và thực hành tại mỏ. Yêu cầu hoàn thành khóa tiên quyết ATLD-BASE-01.',
      objectives: [
        'Thành thạo kiểm soát nồng độ khí mê-tan (CH4) theo QCVN 01:2011/BCT',
        'Thao tác chính xác bình tự cứu cá nhân trong sự cố cháy nổ khí mỏ',
        'Thực hiện đúng quy trình thông gió cục bộ và sơ tán khẩn cấp',
      ],
      coverImageUrl: '/images/courses/atld-hl-02.jpg',
      estimatedHours: 16.0,
      defaultDeliveryMode: 'BLENDED',
      hasCertificate: true,
      certValidityMonths: 24,
      preventFastForward: true,
      isMandatory: true,
      status: 'PUBLISHED',
      createdBy: SEED_USER_UUID.GV_NAM,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      code: 'QT-QD-01',
      programId: SEED_SPRINT2_IDS.PROGRAMS.QT_QLCT,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Năng lực Quản đốc Công trường & Điều hành sản xuất an toàn TKV',
      description:
        'Chương trình bồi dưỡng kết hợp (Blended) dành cho Quản đốc, Phó Quản đốc công trường/phân xưởng trực thuộc các công ty thành viên TKV.',
      objectives: [
        'Tổ chức giao ca sản xuất hiệu quả gắn với kiểm soát rủi ro an toàn',
        'Quản lý năng suất lao động và phối hợp liên phân xưởng',
        'Áp dụng công cụ số trong báo cáo sản lượng và điều độ ca',
      ],
      coverImageUrl: '/images/courses/qt-qd-01.jpg',
      estimatedHours: 24.0,
      defaultDeliveryMode: 'BLENDED',
      hasCertificate: true,
      certValidityMonths: 60,
      preventFastForward: false,
      isMandatory: false,
      status: 'PUBLISHED',
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      code: 'CDS-ATTT-01',
      programId: SEED_SPRINT2_IDS.PROGRAMS.CDS_ATTT,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      title: 'Nhận thức An toàn thông tin Cấp độ 2 & Bảo mật hệ thống nội bộ TKV',
      description:
        'Khóa đào tạo trực tuyến bắt buộc về quy chuẩn bảo mật TCVN 11930:2017, bảo vệ thông tin nội bộ Tập đoàn và phòng chống tấn công xã hội.',
      objectives: [
        'Tuân thủ chính sách mật khẩu, SSO AD-Domain và xác thực MFA 2 lớp',
        'Phát hiện và báo cáo kịp thời email lừa đảo (Phishing) và mã độc',
        'Bảo vệ dữ liệu nhân sự, sản lượng và tài liệu mật của TKV',
      ],
      coverImageUrl: '/images/courses/cds-attt-01.jpg',
      estimatedHours: 4.0,
      defaultDeliveryMode: 'ONLINE',
      hasCertificate: true,
      certValidityMonths: 36,
      preventFastForward: true,
      isMandatory: true,
      status: 'PUBLISHED',
      createdBy: SEED_USER_UUID.ADMIN,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.COURSES.QT_CP_02,
      code: 'QT-CP-02',
      programId: SEED_SPRINT2_IDS.PROGRAMS.QT_QLCT,
      orgId: SEED_ORG_IDS.VBS,
      title: 'Quản trị chi phí và định mức kinh tế - kỹ thuật trong khai thác than',
      description:
        'Chuyên đề chuyên sâu đang hoàn thiện giáo trình cho cán bộ phòng Kế hoạch, Kế toán và Định mức tại các đơn vị sản xuất than.',
      objectives: [
        'Xây dựng định mức vật tư, năng lượng theo từng công đoạn mỏ',
        'Phân tích chênh lệch giá thành thực tế so với kế hoạch giao',
      ],
      coverImageUrl: '/images/courses/qt-cp-02.jpg',
      estimatedHours: 12.0,
      defaultDeliveryMode: 'OFFLINE',
      hasCertificate: false,
      certValidityMonths: null,
      preventFastForward: false,
      isMandatory: false,
      status: 'DRAFT',
      createdBy: SEED_USER_UUID.GV_HAI,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
  ];

  const coursePrerequisites: StoredCoursePrerequisiteRecord[] = [
    {
      id: SEED_SPRINT2_IDS.PREREQUISITES.ATLD_HL_02_REQUIRES_BASE,
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      prereqCourseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      prereqCompetencyId: null,
      minCompetencyLevel: null,
      createdAt: BASE_SEED_TIME,
    },
  ];

  const courseChapters: StoredCourseChapterRecord[] = [
    {
      id: '0193b214-0000-7000-8000-000000000001',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      chapterOrder: 1,
      title: 'Chương 1: Khung pháp lý ATVSLĐ & Nội quy mỏ hầm lò',
      unlockSequentially: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000002',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      chapterOrder: 2,
      title: 'Chương 2: Nhận diện mối nguy & Trang bị bảo hộ cá nhân',
      unlockSequentially: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000003',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      chapterOrder: 1,
      title: 'Chương 1: Kiểm soát khí mê-tan (CH4) & Quy chuẩn QCVN 01:2011/BCT',
      unlockSequentially: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000004',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      chapterOrder: 2,
      title: 'Chương 2: Thông gió mỏ & Thực hành mô phỏng bình tự cứu',
      unlockSequentially: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000005',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      chapterOrder: 1,
      title: 'Chương 1: Vai trò Quản đốc & Kỹ năng điều hành giao ca sản xuất',
      unlockSequentially: false,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000006',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      chapterOrder: 2,
      title: 'Chương 2: Quản trị chi phí & Định mức kinh tế - kỹ thuật tại công trường',
      unlockSequentially: false,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000007',
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      chapterOrder: 1,
      title: 'Chương 1: An toàn thông tin Cấp độ 2 & Phòng chống tấn công mạng TKV',
      unlockSequentially: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b214-0000-7000-8000-000000000008',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_CP_02,
      chapterOrder: 1,
      title: 'Chương 1: Phương pháp lập định mức kinh tế - kỹ thuật công đoạn mỏ',
      unlockSequentially: false,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
  ];

  const lessons: StoredLessonRecord[] = [
    {
      id: '0193b215-0000-7000-8000-000000000001',
      chapterId: '0193b214-0000-7000-8000-000000000001',
      lessonOrder: 1,
      title: 'Bài 1.1: Tổng quan Nghị định 44/2016/NĐ-CP và trách nhiệm an toàn hầm lò',
      summaryHtml:
        '<p>Hệ thống hóa quyền, nghĩa vụ của người lao động và quy trình kiểm tra an toàn trước khi xuống lò.</p>',
      durationMinutes: 45,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000002',
      chapterId: '0193b214-0000-7000-8000-000000000002',
      lessonOrder: 1,
      title: 'Bài 2.1: Nhận diện nguy cơ khí mỏ và kiểm tra bình tự cứu cá nhân',
      summaryHtml:
        '<p>Hướng dẫn kiểm tra áp suất, niêm phong bình tự cứu và lộ trình thoát hiểm hầm lò.</p>',
      durationMinutes: 30,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000003',
      chapterId: '0193b214-0000-7000-8000-000000000003',
      lessonOrder: 1,
      title: 'Bài 1.1: Cơ chế phát sinh và phương pháp đo kiểm khí mê-tan (CH4)',
      summaryHtml:
        '<p>Yêu cầu xem tối thiểu 95% thời lượng video với tốc độ chuẩn 1.0x (chống tua nhanh).</p>',
      durationMinutes: 30,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000004',
      chapterId: '0193b214-0000-7000-8000-000000000003',
      lessonOrder: 2,
      title: 'Bài 1.2: Tài liệu tra cứu QCVN 01:2011/BCT — Ngưỡng cảnh báo khí độc',
      summaryHtml:
        '<p>Nghiên cứu bảng ngưỡng giới hạn cho phép của CH4, CO, H2S và lưu lượng gió tối thiểu.</p>',
      durationMinutes: 40,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000005',
      chapterId: '0193b214-0000-7000-8000-000000000004',
      lessonOrder: 1,
      title: 'Bài 2.1: Quy trình vận hành trạm quạt gió chính & thông gió cục bộ',
      summaryHtml:
        '<p>Tài liệu slide chuẩn hóa quy trình kiểm tra áp suất quạt và chuyển đổi quạt dự phòng.</p>',
      durationMinutes: 35,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000006',
      chapterId: '0193b214-0000-7000-8000-000000000004',
      lessonOrder: 2,
      title: 'Bài 2.2: Thực hành tương tác SCORM xử lý sự cố cháy nổ khí mỏ',
      summaryHtml:
        '<p>Hoàn thành bài mô phỏng tình huống khẩn cấp trên môi trường SCORM Sandbox cô lập.</p>',
      durationMinutes: 20,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000007',
      chapterId: '0193b214-0000-7000-8000-000000000005',
      lessonOrder: 1,
      title: 'Bài 1.1: Quy trình điều hành giao ca 15 phút chuẩn TKV',
      summaryHtml:
        '<p>Phân bổ nhân lực, kiểm điểm an toàn ca trước và chốt mục tiêu sản lượng ca mới.</p>',
      durationMinutes: 25,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000008',
      chapterId: '0193b214-0000-7000-8000-000000000006',
      lessonOrder: 1,
      title: 'Bài 2.1: Kiểm soát chi phí vật tư, điện năng & định mức công đoạn',
      summaryHtml:
        '<p>Áp dụng sổ tay định mức KTKT để giảm chi phí trên mỗi tấn than nguyên khai.</p>',
      durationMinutes: 35,
      isMandatory: false,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000009',
      chapterId: '0193b214-0000-7000-8000-000000000007',
      lessonOrder: 1,
      title: 'Bài 1.1: Mô phỏng phòng chống Phishing & Bảo mật tài khoản AD/MFA',
      summaryHtml:
        '<p>Bài học tương tác SCORM 2004 bắt buộc hoàn thành 100% kịch bản kiểm tra.</p>',
      durationMinutes: 15,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
    {
      id: '0193b215-0000-7000-8000-000000000010',
      chapterId: '0193b214-0000-7000-8000-000000000008',
      lessonOrder: 1,
      title: 'Bài 1.1: Cấu trúc giá thành khai thác than hầm lò và lộ thiên',
      summaryHtml:
        '<p>Giáo trình dự thảo dành cho lớp tập huấn định mức tại các đơn vị thành viên.</p>',
      durationMinutes: 40,
      isMandatory: true,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
    },
  ];

  const lessonMaterials: StoredLessonMaterialRecord[] = [
    {
      id: '0193b216-0000-7000-8000-000000000001',
      lessonId: '0193b215-0000-7000-8000-000000000001',
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_ATLD_NHOM3,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000002',
      lessonId: '0193b215-0000-7000-8000-000000000002',
      materialId: SEED_SPRINT2_IDS.MATERIALS.SCORM12_TUCUU,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000003',
      lessonId: '0193b215-0000-7000-8000-000000000003',
      materialId: SEED_SPRINT2_IDS.MATERIALS.VIDEO_CH4,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000004',
      lessonId: '0193b215-0000-7000-8000-000000000004',
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_ATLD_NHOM3,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000005',
      lessonId: '0193b215-0000-7000-8000-000000000005',
      materialId: SEED_SPRINT2_IDS.MATERIALS.SLIDE_HL_THONG_GIO,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000006',
      lessonId: '0193b215-0000-7000-8000-000000000006',
      materialId: SEED_SPRINT2_IDS.MATERIALS.SCORM12_TUCUU,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000007',
      lessonId: '0193b215-0000-7000-8000-000000000007',
      materialId: SEED_SPRINT2_IDS.MATERIALS.VIDEO_GIAO_CA,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000008',
      lessonId: '0193b215-0000-7000-8000-000000000008',
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_DINH_MUC,
      sortOrder: 1,
      isRequired: false,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000009',
      lessonId: '0193b215-0000-7000-8000-000000000009',
      materialId: SEED_SPRINT2_IDS.MATERIALS.SCORM2004_ATTT,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
    {
      id: '0193b216-0000-7000-8000-000000000010',
      lessonId: '0193b215-0000-7000-8000-000000000010',
      materialId: SEED_SPRINT2_IDS.MATERIALS.PDF_DINH_MUC,
      sortOrder: 1,
      isRequired: true,
      createdAt: BASE_SEED_TIME,
    },
  ];

  const classes: StoredClassRecord[] = [
    {
      id: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      code: 'AT-2026-01',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_BASE_01,
      planItemId: null,
      hostOrgId: SEED_ORG_IDS.VBS,
      instructorId: SEED_USER_UUID.GV_NAM,
      name: 'Lớp Huấn luyện Nhập môn ATLĐ mỏ hầm lò — Đợt 1/2026',
      deliveryMode: 'ONLINE',
      roomLocation: null,
      meetingUrl: null,
      startDate: '2026-11-01T01:00:00.000Z',
      endDate: '2027-01-31T16:59:59.000Z',
      registrationDeadline: '2026-12-31T16:59:59.000Z',
      maxLearners: 100,
      allowWaitlist: true,
      enrollmentApprovalRequired: false,
      completionWeights: { content: 50, attendance: 0, quiz: 10, finalExam: 40 },
      completionThresholds: { minContentPct: 100, minAttendancePct: 0, minFinalScore: 8.0 },
      status: 'IN_PROGRESS',
      createdBy: SEED_USER_UUID.CBQL_VBS,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      code: 'AT-2026-12',
      courseId: SEED_SPRINT2_IDS.COURSES.ATLD_HL_02,
      planItemId: null,
      hostOrgId: SEED_ORG_IDS.HL,
      instructorId: SEED_USER_UUID.GV_NAM,
      name: 'Lớp ATLĐ Chuyên sâu Khí mỏ CH4 & Ứng cứu sự cố — Than Hà Lầm',
      deliveryMode: 'BLENDED',
      roomLocation: 'Hội trường tầng 2 — Công ty CP Than Hà Lầm (TP. Hạ Long)',
      meetingUrl: null,
      startDate: '2026-12-20T01:00:00.000Z',
      endDate: '2027-02-20T16:59:59.000Z',
      registrationDeadline: '2026-12-19T16:59:59.000Z',
      maxLearners: 30,
      allowWaitlist: true,
      enrollmentApprovalRequired: true,
      completionWeights: { content: 40, attendance: 20, quiz: 10, finalExam: 30 },
      completionThresholds: { minContentPct: 100, minAttendancePct: 80, minFinalScore: 8.0 },
      status: 'OPEN_ENROLLMENT',
      createdBy: SEED_USER_UUID.CBQL_HL,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      code: 'QT-2026-05',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_QD_01,
      planItemId: null,
      hostOrgId: SEED_ORG_IDS.VBS,
      instructorId: SEED_USER_UUID.GV_HAI,
      name: 'Lớp Bồi dưỡng Quản đốc Công trường TKV — Khóa K05',
      deliveryMode: 'BLENDED',
      roomLocation: 'Giảng đường B201 — Trường QTKD Vinacomin (VBS)',
      meetingUrl: null,
      startDate: '2026-12-25T01:00:00.000Z',
      endDate: '2027-03-15T16:59:59.000Z',
      registrationDeadline: '2026-12-24T16:59:59.000Z',
      maxLearners: 2,
      allowWaitlist: true,
      enrollmentApprovalRequired: true,
      completionWeights: { content: 40, attendance: 20, quiz: 10, finalExam: 30 },
      completionThresholds: { minContentPct: 90, minAttendancePct: 80, minFinalScore: 7.0 },
      status: 'OPEN_ENROLLMENT',
      createdBy: SEED_USER_UUID.CBQL_VBS,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      code: 'CDS-2026-03',
      courseId: SEED_SPRINT2_IDS.COURSES.CDS_ATTT_01,
      planItemId: null,
      hostOrgId: SEED_ORG_IDS.VBS_CNTT,
      instructorId: SEED_USER_UUID.GV_HAI,
      name: 'Lớp Nhận thức An toàn thông tin Cấp độ 2 toàn Tập đoàn — Đợt 3',
      deliveryMode: 'ONLINE',
      roomLocation: null,
      meetingUrl: null,
      startDate: '2026-12-01T01:00:00.000Z',
      endDate: '2027-03-31T16:59:59.000Z',
      registrationDeadline: '2027-02-28T16:59:59.000Z',
      maxLearners: 500,
      allowWaitlist: false,
      enrollmentApprovalRequired: false,
      completionWeights: { content: 60, attendance: 0, quiz: 0, finalExam: 40 },
      completionThresholds: { minContentPct: 100, minAttendancePct: 0, minFinalScore: 7.0 },
      status: 'IN_PROGRESS',
      createdBy: SEED_USER_UUID.ADMIN,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
    {
      id: SEED_SPRINT2_IDS.CLASSES.QT_2026_08,
      code: 'QT-2026-08',
      courseId: SEED_SPRINT2_IDS.COURSES.QT_CP_02,
      planItemId: null,
      hostOrgId: SEED_ORG_IDS.NB,
      instructorId: SEED_USER_UUID.GV_HAI,
      name: 'Lớp Tập huấn Định mức Kinh tế - Kỹ thuật — Than Núi Béo',
      deliveryMode: 'OFFLINE',
      roomLocation: 'Phòng họp A1 — Công ty CP Than Núi Béo (TP. Hạ Long)',
      meetingUrl: null,
      startDate: '2027-01-15T01:00:00.000Z',
      endDate: '2027-01-25T10:00:00.000Z',
      registrationDeadline: '2027-01-10T16:59:59.000Z',
      maxLearners: 40,
      allowWaitlist: true,
      enrollmentApprovalRequired: true,
      completionWeights: { content: 20, attendance: 40, quiz: 10, finalExam: 30 },
      completionThresholds: { minContentPct: 80, minAttendancePct: 90, minFinalScore: 7.0 },
      status: 'DRAFT',
      createdBy: SEED_USER_UUID.CBQL_VBS,
      createdAt: BASE_SEED_TIME,
      updatedAt: BASE_SEED_TIME,
      deletedAt: null,
    },
  ];

  const classEnrollments: StoredClassEnrollmentRecord[] = [
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      learnerId: SEED_USER_UUID.HV_AN,
      source: 'ASSIGNED',
      isMandatory: true,
      status: 'COMPLETED',
      progressPct: 100,
      waitlistPosition: null,
      note: null,
      rejectionReason: null,
      approvedBy: SEED_USER_UUID.CBQL_VBS,
      approvedAt: '2026-11-01T02:00:00.000Z',
      enrolledAt: '2026-11-01T01:30:00.000Z',
      completedAt: '2026-11-15T08:00:00.000Z',
      updatedAt: '2026-11-15T08:00:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_AT_2026_01,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_01,
      learnerId: SEED_USER_UUID.HV_BINH,
      source: 'ASSIGNED',
      isMandatory: true,
      status: 'ACTIVE',
      progressPct: 45,
      waitlistPosition: null,
      note: null,
      rejectionReason: null,
      approvedBy: SEED_USER_UUID.CBQL_VBS,
      approvedAt: '2026-11-02T02:00:00.000Z',
      enrolledAt: '2026-11-02T01:30:00.000Z',
      completedAt: null,
      updatedAt: '2026-11-10T09:00:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.AN_AT_2026_12,
      classId: SEED_SPRINT2_IDS.CLASSES.AT_2026_12,
      learnerId: SEED_USER_UUID.HV_AN,
      source: 'SELF_REGISTERED',
      isMandatory: true,
      status: 'PENDING_APPROVAL',
      progressPct: 0,
      waitlistPosition: null,
      note: 'Đăng ký tham gia huấn luyện chuyên sâu đợt 12/2026',
      rejectionReason: null,
      approvedBy: null,
      approvedAt: null,
      enrolledAt: '2026-12-10T08:15:00.000Z',
      completedAt: null,
      updatedAt: '2026-12-10T08:15:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.HUONG_QT_2026_05,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      learnerId: SEED_USER_UUID.CBQL_VBS,
      source: 'SELF_REGISTERED',
      isMandatory: false,
      status: 'ACTIVE',
      progressPct: 30,
      waitlistPosition: null,
      note: null,
      rejectionReason: null,
      approvedBy: SEED_USER_UUID.ADMIN,
      approvedAt: '2026-12-08T03:00:00.000Z',
      enrolledAt: '2026-12-08T02:30:00.000Z',
      completedAt: null,
      updatedAt: '2026-12-08T03:00:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.AN_QT_2026_05,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      learnerId: SEED_USER_UUID.HV_AN,
      source: 'SELF_REGISTERED',
      isMandatory: false,
      status: 'ACTIVE',
      progressPct: 10,
      waitlistPosition: null,
      note: null,
      rejectionReason: null,
      approvedBy: SEED_USER_UUID.CBQL_VBS,
      approvedAt: '2026-12-09T04:00:00.000Z',
      enrolledAt: '2026-12-09T03:30:00.000Z',
      completedAt: null,
      updatedAt: '2026-12-09T04:00:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.BINH_QT_2026_05,
      classId: SEED_SPRINT2_IDS.CLASSES.QT_2026_05,
      learnerId: SEED_USER_UUID.HV_BINH,
      source: 'SELF_REGISTERED',
      isMandatory: false,
      status: 'WAITLISTED',
      progressPct: 0,
      waitlistPosition: 1,
      note: 'Xếp hàng đợi tự động do lớp đủ sĩ số 2/2',
      rejectionReason: null,
      approvedBy: null,
      approvedAt: null,
      enrolledAt: '2026-12-10T09:00:00.000Z',
      completedAt: null,
      updatedAt: '2026-12-10T09:00:00.000Z',
    },
    {
      id: SEED_SPRINT2_IDS.ENROLLMENTS.AN_CDS_2026_03,
      classId: SEED_SPRINT2_IDS.CLASSES.CDS_2026_03,
      learnerId: SEED_USER_UUID.HV_AN,
      source: 'ASSIGNED',
      isMandatory: true,
      status: 'ACTIVE',
      progressPct: 60,
      waitlistPosition: null,
      note: null,
      rejectionReason: null,
      approvedBy: SEED_USER_UUID.ADMIN,
      approvedAt: '2026-12-01T02:00:00.000Z',
      enrolledAt: '2026-12-01T01:30:00.000Z',
      completedAt: null,
      updatedAt: '2026-12-05T10:00:00.000Z',
    },
  ];

  return {
    programs,
    materials,
    courses,
    coursePrerequisites,
    courseChapters,
    lessons,
    lessonMaterials,
    classes,
    classEnrollments,
  };
}
