'use client';

import React from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  PlayCircle,
  ShieldCheck,
  Star,
  Target,
  UserCheck,
} from 'lucide-react';
import { AUTH_SOURCE_LABELS_VN, ROLE_LABELS_VN } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth-store';

const FEATURED_COURSES = [
  {
    id: 'atld-2026',
    title: 'Huấn luyện An toàn vệ sinh lao động trong khai thác mỏ hầm lò',
    subtitle: 'Bài 6/10 · Kỹ thuật thông gió & kiểm soát khí Mê-tan (Khóa chống tua >= 95%)',
    progress: 62,
    cover: '/course-covers/safety.jpg',
    mandatory: true,
    href: '/learner/classes/atld-2026/learn/bai-06',
  },
  {
    id: 'qtkd-2026',
    title: 'Quản trị kinh doanh & Tối ưu chi phí sản xuất than - khoáng sản',
    subtitle: 'Bài 12/16 · Lập kế hoạch tài chính công trường / phân xưởng',
    progress: 75,
    cover: '/course-covers/analytics.jpg',
    mandatory: false,
    href: '/learner/classes/qtkd-2026/learn/bai-12',
  },
  {
    id: 'ld-2026',
    title: 'Kỹ năng lãnh đạo cấp trung & Điều hành đội nhóm hiện trường',
    subtitle: 'Bài 3/8 · Giao tiếp an toàn & bàn giao ca sản xuất',
    progress: 38,
    cover: '/course-covers/leadership.jpg',
    mandatory: false,
    href: '/learner/classes/ld-2026/learn/bai-03',
  },
];

export default function LearnerDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'HV';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const learnScope = getPermissionScope('COURSE_LEARN');
  const orgName = user?.organization?.name ?? user?.orgName ?? 'Đơn vị thành viên TKV';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';
  const positionName = user?.position?.name ?? user?.positionName ?? 'Học viên Tập đoàn TKV';

  return (
    <div className="space-y-5">
      {/* Header chào mừng */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Không gian Học viên › Trang chủ</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Xin chào, {user?.fullName ?? 'Học viên VBS'}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {positionName} · <strong>{orgName}</strong> — Bạn còn 2 chuyên đề bắt buộc cần hoàn tất
            trong tháng này.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/profile" className="vbs-btn vbs-btn-secondary">
            <UserCheck className="h-4 w-4" />
            Hồ sơ HR-TKV
          </Link>
          <Link
            href="/learner/classes/atld-2026/learn/bai-06"
            className="vbs-btn vbs-btn-primary"
          >
            <PlayCircle className="h-4 w-4" />
            Tiếp tục học
          </Link>
        </div>
      </div>

      {/* Thanh trạng thái Phiên người dùng & Data Scope hiệu lực (Sprint 1 Live) */}
      <div className="vbs-card border-l-4 border-l-brand p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand">
              <ShieldCheck className="h-4 w-4" />
              Phiên xác thực Sprint 1:
            </span>
            <Badge variant="brand">{ROLE_LABELS_VN[activeRole]}</Badge>
            <DataScopeBadge scope={learnScope} showLabel />
            <span className="inline-flex items-center gap-1 text-vbs-muted">
              <Building2 className="h-3.5 w-3.5 text-vbs-faint" />
              {orgName} (<code className="text-[11.5px] text-brand">{orgPath}</code>)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {user?.authSource ? (
              <Badge variant="neutral">{AUTH_SOURCE_LABELS_VN[user.authSource]}</Badge>
            ) : null}
            {user?.hrSynced ? (
              <Badge variant="success">Đồng bộ HR-TKV</Badge>
            ) : null}
          </div>
        </div>
      </div>

      {/* 4 Thẻ KPI Học tập */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Khóa đang theo học</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
            4
          </div>
          <div className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-success">
            <CheckCircle2 className="h-3.5 w-3.5" />2 khóa sắp hoàn thành
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
            <Target className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tiến độ trung bình</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
            68%
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">
            +12% so với tuần trước
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-warning-50 text-[#B4791A]">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Ca thi sát hạch sắp tới</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
            2
          </div>
          <div className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[#B4791A]">
            <Clock className="h-3.5 w-3.5" />
            Gần nhất: 09/07 · 09:00
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
            <Star className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Điểm tích lũy học tập</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
            {formatNumberVN(1240)}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">
            Hạng 8/152 tại đơn vị
          </div>
        </div>
      </div>

      {/* Nội dung 2 cột: Tiếp tục học + Lộ trình chức danh */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Danh sách khóa học tiếp tục học (ảnh bìa nội bộ /public/course-covers/*) */}
          <div className="vbs-card p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-vbs-text">Tiếp tục học tập</h2>
              <Link
                href="/learner/courses"
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Xem tất cả khóa học →
              </Link>
            </div>

            <div className="divide-y divide-vbs-border">
              {FEATURED_COURSES.map((course) => (
                <div
                  key={course.id}
                  className="flex flex-col gap-3.5 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center"
                >
                  <img
                    src={course.cover}
                    alt={course.title}
                    className="h-14 w-20 shrink-0 rounded-[10px] border border-vbs-border object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-bold text-vbs-text">{course.title}</span>
                      {course.mandatory ? (
                        <Badge variant="danger">Bắt buộc ATLĐ</Badge>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[12px] text-vbs-muted">{course.subtitle}</div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EAEEF6]">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${course.progress}%` }}
                        />
                      </div>
                      <span className="vbs-tabular text-[12px] font-semibold text-vbs-muted">
                        {course.progress}%
                      </span>
                    </div>
                  </div>
                  <Link
                    href={course.href}
                    className="vbs-btn vbs-btn-secondary shrink-0 px-3 py-1.5 text-[12.5px]"
                  >
                    Học tiếp
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* Lịch học & thi sắp tới */}
          <div className="vbs-card overflow-hidden p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-vbs-text">Lịch học &amp; ca thi sắp tới</h2>
              <Link
                href="/learner/schedule"
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Lịch tháng 07/2026
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-3.5 py-2.5">Nội dung</th>
                    <th className="px-3.5 py-2.5">Hình thức</th>
                    <th className="px-3.5 py-2.5">Thời gian</th>
                    <th className="px-3.5 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  <tr className="hover:bg-brand-50/40">
                    <td className="px-3.5 py-3 font-semibold text-vbs-text">
                      Thi sát hạch cuối khóa — An toàn lao động mỏ
                    </td>
                    <td className="px-3.5 py-3 text-vbs-muted">Trực tuyến (Giám sát trình duyệt)</td>
                    <td className="vbs-tabular px-3.5 py-3 text-vbs-text">09/07/2026 · 09:00</td>
                    <td className="px-3.5 py-3">
                      <Badge variant="warning">Sắp diễn ra</Badge>
                    </td>
                  </tr>
                  <tr className="hover:bg-brand-50/40">
                    <td className="px-3.5 py-3 font-semibold text-vbs-text">
                      Chuyên đề tập trung — Quản trị sản xuất cấp Phân xưởng
                    </td>
                    <td className="px-3.5 py-3 text-vbs-muted">Trực tiếp · Hội trường VBS</td>
                    <td className="vbs-tabular px-3.5 py-3 text-vbs-text">11/07/2026 · 14:00</td>
                    <td className="px-3.5 py-3">
                      <Badge variant="brand">Điểm danh QR</Badge>
                    </td>
                  </tr>
                  <tr className="hover:bg-brand-50/40">
                    <td className="px-3.5 py-3 font-semibold text-vbs-text">
                      Khảo sát đánh giá chất lượng sau đào tạo
                    </td>
                    <td className="px-3.5 py-3 text-vbs-muted">Trực tuyến ẩn danh</td>
                    <td className="vbs-tabular px-3.5 py-3 text-vbs-text">12/07/2026</td>
                    <td className="px-3.5 py-3">
                      <Badge variant="neutral">Chờ mở</Badge>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Cột phải: Lộ trình chức danh & Lộ trình Sprint tiếp theo */}
        <div className="space-y-5">
          <div className="vbs-card p-5">
            <h2 className="text-[16px] font-bold text-vbs-text">Lộ trình theo chức danh</h2>
            <div className="my-4 flex flex-col items-center">
              <div className="relative flex h-32 w-32 items-center justify-center">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#EAEEF6"
                    strokeWidth="12"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#1c498c"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray="314"
                    strokeDashoffset="107"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="vbs-tabular text-[24px] font-bold text-vbs-text">66%</span>
                  <span className="text-[11px] text-vbs-muted">Chuẩn năng lực</span>
                </div>
              </div>
              <div className="mt-1 text-[13px] font-semibold text-brand">{positionName}</div>
            </div>

            <div className="divide-y divide-vbs-border text-[13px]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-text">1. An toàn vệ sinh lao động bắt buộc</span>
                <Badge variant="success">Đã đạt</Badge>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-text">2. Nghiệp vụ kỹ thuật chuyên ngành</span>
                <Badge variant="brand">Đang học</Badge>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-text">3. Kỹ năng quản trị &amp; chuyển đổi số</span>
                <Badge variant="neutral">Sprint 2</Badge>
              </div>
            </div>
          </div>

          <div className="vbs-card bg-vbs-surface2 p-5">
            <div className="flex items-center gap-2 text-[14px] font-bold text-vbs-text">
              <CalendarClock className="h-4 w-4 text-accent" />
              Lộ trình Phân hệ Học viên
            </div>
            <ul className="mt-3 space-y-2 text-[12.5px] text-vbs-muted">
              <li>
                • <strong>Sprint 1 (Hiện tại):</strong> Đăng nhập SSO/MFA, Chuyển vai trò, Hồ sơ cá
                nhân khóa trường HR-TKV &amp; Thông báo.
              </li>
              <li>
                • <strong>Sprint 2–3:</strong> Ghi danh lớp học, Video HLS khóa chống tua &amp; SCORM
                1.2/2004, Nộp bài tự luận.
              </li>
              <li>
                • <strong>Sprint 4–5:</strong> Phòng thi chống rớt mạng IndexedDB &amp; Tải chứng chỉ
                PDF <code>VBS-YYYY-XXXX</code>.
              </li>
            </ul>
            <Link
              href="/learner/certificates"
              className="mt-3.5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand hover:underline"
            >
              <Award className="h-4 w-4" />
              Xem lộ trình Chứng chỉ điện tử →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
