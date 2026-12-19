import { PermissionCode, WorkspaceCode } from '@lms/shared-types';

export type NavIconKey =
  | 'home'
  | 'book'
  | 'play'
  | 'doc'
  | 'calendar'
  | 'quiz'
  | 'flag'
  | 'users'
  | 'cert'
  | 'star'
  | 'settings'
  | 'video'
  | 'shield'
  | 'check'
  | 'money'
  | 'target'
  | 'list'
  | 'chart'
  | 'bell';

export type PermissionAlias = PermissionCode | 'PLAN_VIEW';

export interface SidebarNavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconKey;
  badge?: string;
  /** Mã quyền RBAC cần thiết để hiển thị menu (ẩn với GV thuần túy khi là quyền của CBQL) */
  permission?: PermissionAlias;
  /** Nhãn giai đoạn triển khai cho các phân hệ Sprint 2..5 */
  sprintTag?: string;
  /** Mã yêu cầu chức năng trong PRD.md */
  frCode?: string;
  description?: string;
}

export interface SidebarNavSection {
  caption: string;
  /** Quyền áp dụng cho cả nhóm (nếu toàn bộ nhóm chỉ dành cho CBQL) */
  permission?: PermissionAlias;
  items: SidebarNavItem[];
}

export const SIDEBAR_NAVIGATION: Record<WorkspaceCode, SidebarNavSection[]> = {
  hv: [
    {
      caption: 'Học tập',
      items: [
        {
          id: 'hv-dash',
          label: 'Trang chủ',
          href: '/learner/dashboard',
          icon: 'home',
          frCode: 'FR-LRN-01',
        },
        {
          id: 'hv-courses',
          label: 'Khóa học của tôi',
          href: '/learner/courses',
          icon: 'book',
          badge: '4',
          sprintTag: 'Sprint 2',
          frCode: 'FR-LRN-02',
          description: 'Danh mục khóa học được phân công bắt buộc và khóa tự đăng ký theo khung năng lực.',
        },
        {
          id: 'hv-learn',
          label: 'Học bài giảng',
          href: '/learner/dashboard#tiep-tuc-hoc',
          icon: 'play',
          sprintTag: 'Sprint 3',
          frCode: 'FR-LRN-03',
          description: 'Trình phát Video HLS khóa chống tua nhanh (>= 95%) và gói bài giảng SCORM 1.2/2004.',
        },
        {
          id: 'hv-essay',
          label: 'Bài tự luận',
          href: '/learner/assignments',
          icon: 'doc',
          sprintTag: 'Sprint 3',
          frCode: 'FR-LRN-04',
          description: 'Soạn thảo bài tập tự luận trực tuyến, tự động lưu nháp và nộp tệp đính kèm <= 20MB.',
        },
        {
          id: 'hv-schedule',
          label: 'Lịch học & thi',
          href: '/learner/schedule',
          icon: 'calendar',
          sprintTag: 'Sprint 3',
          frCode: 'FR-LRN-05',
          description: 'Theo dõi lịch học trực tuyến/trực tiếp, lịch ca thi sát hạch và hạn nộp bài tập.',
        },
        {
          id: 'hv-exam',
          label: 'Làm bài thi',
          href: '/learner/exams',
          icon: 'quiz',
          sprintTag: 'Sprint 4',
          frCode: 'FR-EXM-03',
          description: 'Phòng thi trực tuyến chống mất kết nối (IndexedDB + Redis) và giám sát quy chế.',
        },
        {
          id: 'hv-result',
          label: 'Kết quả bài thi',
          href: '/learner/exams/attempts/kq-01/result',
          icon: 'flag',
          sprintTag: 'Sprint 4',
          frCode: 'FR-EXM-05',
          description: 'Xem điểm chi tiết, xếp loại đạt/chưa đạt và đối chiếu đáp án sau ca thi.',
        },
      ],
    },
    {
      caption: 'Tương tác',
      items: [
        {
          id: 'hv-discussion',
          label: 'Thảo luận & hỏi đáp',
          href: '/learner/discussions',
          icon: 'users',
          sprintTag: 'Phase 2',
          frCode: 'FR-LRN-06',
          description: 'Diễn đàn trao đổi chuyên môn theo lớp học/bài giảng cùng Giảng viên phụ trách.',
        },
        {
          id: 'hv-survey',
          label: 'Khảo sát sau đào tạo',
          href: '/learner/surveys/ks-2026',
          icon: 'doc',
          sprintTag: 'Phase 2',
          frCode: 'FR-LRN-06',
          description: 'Đánh giá chất lượng giảng dạy và công tác tổ chức lớp học (ẩn danh).',
        },
      ],
    },
    {
      caption: 'Thành tích',
      items: [
        {
          id: 'hv-cert',
          label: 'Chứng chỉ của tôi',
          href: '/learner/certificates',
          icon: 'cert',
          sprintTag: 'Sprint 5',
          frCode: 'FR-EXM-06',
          description: 'Tra cứu, tải PDF chứng chỉ VBS-YYYY-XXXX có mã QR xác thực và theo dõi hạn tái sát hạch.',
        },
        {
          id: 'hv-rank',
          label: 'Xếp hạng & điểm XP',
          href: '/learner/leaderboard',
          icon: 'star',
          sprintTag: 'Phase 3',
          frCode: 'FR-LRN-07',
          description: 'Bảng xếp hạng học tập trong đơn vị thành viên theo Tháng/Quý/Năm và huy hiệu.',
        },
      ],
    },
    {
      caption: 'Tài khoản',
      items: [
        {
          id: 'hv-notif',
          label: 'Trung tâm thông báo',
          href: '/notifications',
          icon: 'bell',
          frCode: 'FR-LRN-05',
        },
        {
          id: 'hv-profile',
          label: 'Thông tin cá nhân',
          href: '/profile',
          icon: 'settings',
          frCode: 'FR-ADM-01',
        },
      ],
    },
  ],

  gv: [
    {
      caption: 'Nghiệp vụ đào tạo',
      items: [
        {
          id: 'gv-dash',
          label: 'Tổng quan đào tạo',
          href: '/ops/dashboard',
          icon: 'home',
          frCode: 'FR-CLS-01',
        },
        {
          id: 'gv-classes',
          label: 'Quản lý lớp học',
          href: '/ops/classes',
          icon: 'book',
          permission: 'CLASS_MANAGE',
          sprintTag: 'Sprint 2',
          frCode: 'FR-CLS-02',
          description: 'Tổ chức lớp Online/Offline/Blended, kiểm tra tiên quyết, sĩ số, Waitlist và trọng số.',
        },
        {
          id: 'gv-content',
          label: 'Nội dung & học liệu',
          href: '/ops/materials',
          icon: 'video',
          permission: 'MATERIAL_MANAGE',
          sprintTag: 'Sprint 2',
          frCode: 'FR-CLS-01',
          description: 'Thư viện học liệu số MinIO, chuyển mã Video HLS và kiểm định gói SCORM 1.2/2004.',
        },
        {
          id: 'gv-exam',
          label: 'Ngân hàng đề thi',
          href: '/ops/question-bank',
          icon: 'quiz',
          permission: 'EXAM_MANAGE',
          sprintTag: 'Sprint 4',
          frCode: 'FR-EXM-01',
          description: 'Quản lý 5 dạng câu hỏi và sinh đề tự động theo ma trận chuyên đề × độ khó.',
        },
        {
          id: 'gv-examsession',
          label: 'Tổ chức ca thi',
          href: '/ops/exam-sessions',
          icon: 'flag',
          permission: 'EXAM_MANAGE',
          sprintTag: 'Sprint 4',
          frCode: 'FR-EXM-02',
          description: 'Lập lịch ca thi tập trung, phân bổ danh sách thí sinh và cấu hình chế độ giám sát.',
        },
        {
          id: 'gv-proctor',
          label: 'Giám sát thi trực tuyến',
          href: '/ops/exam-sessions/live/proctoring',
          icon: 'shield',
          permission: 'EXAM_PROCTOR',
          sprintTag: 'Phase 2',
          frCode: 'FR-EXM-04',
          description: 'Theo dõi trạng thái phòng thi thời gian thực qua WebSocket và cảnh báo chuyển tab.',
        },
        {
          id: 'gv-grade',
          label: 'Điểm danh & chấm điểm',
          href: '/ops/classes/atld-2026/attendance-grading',
          icon: 'check',
          permission: 'ATTENDANCE_GRADE',
          sprintTag: 'Sprint 3',
          frCode: 'FR-CLS-04',
          description: 'Sinh mã QR động điểm danh lớp trực tiếp và chấm điểm bài tập tự luận.',
        },
        {
          id: 'gv-completion',
          label: 'Xét hoàn thành',
          href: '/ops/completion-reviews',
          icon: 'check',
          permission: 'CERT_COMPLETION',
          sprintTag: 'Sprint 5',
          frCode: 'FR-EXM-06',
          description: 'Đối chiếu tiêu chí hoàn thành tự động và phê duyệt danh sách học viên đủ điều kiện.',
        },
        {
          id: 'gv-cert',
          label: 'Quản lý chứng chỉ',
          href: '/ops/certificates',
          icon: 'cert',
          permission: 'CERT_COMPLETION',
          sprintTag: 'Sprint 5',
          frCode: 'FR-EXM-06',
          description: 'Phát hành chứng chỉ VBS-YYYY-XXXX (hiệu lực 24 tháng với ATLĐ) và quản lý thu hồi.',
        },
        {
          id: 'gv-ai-recert',
          label: 'Tái sát hạch & AI Trợ lý',
          href: '/ops/ai-recertification',
          icon: 'star',
          permission: 'EXAM_MANAGE',
          sprintTag: 'Phase 3',
          frCode: 'FR-EXM-06',
          description: 'Cảnh báo chứng chỉ ATLĐ sắp hết hạn 30/60 ngày và Trợ lý AI sinh câu hỏi trắc nghiệm từ giáo trình.',
        },
      ],
    },
    {
      caption: 'Kế hoạch & Ngân sách (CBQL)',
      permission: 'PLAN_BUDGET',
      items: [
        {
          id: 'gv-plan',
          label: 'Kế hoạch đào tạo năm',
          href: '/ops/annual-plans',
          icon: 'calendar',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Phase 2',
          frCode: 'FR-PLN-04',
          description: 'Lập kế hoạch đào tạo năm theo Quý, phân bổ chỉ tiêu cho 42+ đơn vị thành viên TKV.',
        },
        {
          id: 'gv-needsurvey',
          label: 'Khảo sát nhu cầu',
          href: '/ops/need-surveys',
          icon: 'doc',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Phase 2',
          frCode: 'FR-PLN-03',
          description: 'Phát hành và tổng hợp đăng ký nhu cầu đào tạo từ các công ty thành viên.',
        },
        {
          id: 'gv-cost',
          label: 'Chi phí đào tạo',
          href: '/ops/costs',
          icon: 'money',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Phase 2',
          frCode: 'FR-PLN-05',
          description: 'Theo dõi dự toán và quyết toán chi phí thù lao giảng viên, học liệu, tổ chức lớp.',
        },
      ],
    },
    {
      caption: 'Chương trình & Năng lực (CBQL)',
      permission: 'PLAN_BUDGET',
      items: [
        {
          id: 'gv-competency',
          label: 'Khung năng lực',
          href: '/ops/competencies',
          icon: 'target',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Phase 2',
          frCode: 'FR-PLN-02',
          description: 'Thiết lập tiêu chuẩn năng lực cấp 1..5 và lộ trình khóa học theo từng chức danh TKV.',
        },
        {
          id: 'gv-program',
          label: 'Chủ đề & chương trình',
          href: '/ops/programs',
          icon: 'book',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Sprint 2',
          frCode: 'FR-PLN-01',
          description: 'Quản lý cấu trúc Chủ đề — Chương trình — Chuyên đề đào tạo chuẩn Trường VBS.',
        },
        {
          id: 'gv-instructor',
          label: 'Quản lý giảng viên',
          href: '/ops/instructors',
          icon: 'users',
          permission: 'PLAN_BUDGET',
          sprintTag: 'Phase 2',
          frCode: 'FR-PLN-06',
          description: 'Hồ sơ đội ngũ giảng viên cơ hữu VBS và chuyên gia thỉnh giảng Tập đoàn.',
        },
      ],
    },
  ],

  ad: [
    {
      caption: 'Quản trị hệ thống',
      items: [
        {
          id: 'ad-users',
          label: 'Quản lý người dùng',
          href: '/admin/users',
          icon: 'users',
          badge: '42+ ĐV',
          permission: 'USER_ORG_MANAGE',
          frCode: 'FR-ADM-02',
        },
        {
          id: 'ad-rbac',
          label: 'Phân quyền (RBAC)',
          href: '/admin/rbac',
          icon: 'shield',
          permission: 'RBAC_AUDIT_SYSTEM',
          frCode: 'FR-ADM-04',
        },
        {
          id: 'ad-catalog',
          label: 'Danh mục hệ thống',
          href: '/admin/catalogs',
          icon: 'list',
          permission: 'USER_ORG_MANAGE',
          frCode: 'FR-ADM-03',
        },
      ],
    },
    {
      caption: 'Cấu hình & Kiểm toán',
      items: [
        {
          id: 'ad-config',
          label: 'Thiết lập hệ thống',
          href: '/admin/settings',
          icon: 'settings',
          permission: 'RBAC_AUDIT_SYSTEM',
          frCode: 'FR-ADM-05',
        },
        {
          id: 'ad-log',
          label: 'Nhật ký hệ thống',
          href: '/admin/audit-logs',
          icon: 'doc',
          permission: 'RBAC_AUDIT_SYSTEM',
          frCode: 'FR-ADM-06',
        },
        {
          id: 'ad-reports',
          label: 'Báo cáo thống kê',
          href: '/admin/reports',
          icon: 'chart',
          permission: 'REPORT_VIEW',
          frCode: 'FR-RPT-01',
        },
      ],
    },
  ],

  ld: [
    {
      caption: 'Báo cáo & Điều hành',
      items: [
        {
          id: 'ld-dash',
          label: 'Dashboard tổng hợp',
          href: '/executive/dashboard',
          icon: 'chart',
          permission: 'REPORT_VIEW',
          frCode: 'FR-RPT-01',
        },
        {
          id: 'ld-kpi',
          label: 'KPI & ROI đào tạo',
          href: '/executive/kpis',
          icon: 'target',
          permission: 'REPORT_VIEW',
          sprintTag: 'Phase 2',
          frCode: 'FR-RPT-02',
          description: 'Chỉ số giờ đào tạo bình quân, tỷ lệ đạt chuẩn chức danh và hiệu quả chi phí đào tạo.',
        },
        {
          id: 'ld-unit',
          label: 'So sánh 42+ đơn vị',
          href: '/executive/unit-comparison',
          icon: 'users',
          permission: 'REPORT_VIEW',
          sprintTag: 'Phase 2',
          frCode: 'FR-RPT-03',
          description: 'Bảng đối sánh tiến độ thực hiện kế hoạch và tỷ lệ cấp chứng chỉ giữa các đơn vị TKV.',
        },
      ],
    },
  ],
};

export function resolvePermissionCode(permission: PermissionAlias): PermissionCode {
  if (permission === 'PLAN_VIEW') {
    return 'PLAN_BUDGET';
  }
  return permission;
}

export function findNavItemByPath(pathname: string): SidebarNavItem | null {
  for (const sections of Object.values(SIDEBAR_NAVIGATION)) {
    for (const section of sections) {
      for (const item of section.items) {
        if (item.href === pathname) {
          return item;
        }
      }
    }
  }
  return null;
}
