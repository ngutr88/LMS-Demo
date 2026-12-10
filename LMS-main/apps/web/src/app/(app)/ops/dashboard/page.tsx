'use client';

import React from 'react';
import Link from 'next/link';
import {
  Award,
  Banknote,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Flag,
  Plus,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { ROLE_LABELS_VN } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { PermissionGate } from '@/components/shell/permission-gate';
import { useAuthStore } from '@/stores/auth-store';

export default function TrainingOpsDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'GV';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const classScope = getPermissionScope('CLASS_MANAGE');
  const planScope = getPermissionScope('PLAN_BUDGET');
  const certScope = getPermissionScope('CERT_COMPLETION');

  const orgName = user?.organization?.name ?? user?.orgName ?? 'Trường QTKD Vinacomin (VBS)';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/VBS/';
  const isPureInstructor = activeRole === 'GV';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Nghiệp vụ Đào tạo ({ROLE_LABELS_VN[activeRole]}) › Tổng quan
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            {isPureInstructor
              ? 'Không gian Giảng dạy & Khảo thí (Giảng viên)'
              : 'Tổng quan Quản lý Đào tạo & Kế hoạch (CBQL)'}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {orgName} (<code className="text-brand">{orgPath}</code>) · Quý III/2026
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate permission="PLAN_BUDGET">
            <Link href="/ops/annual-plans" className="vbs-btn vbs-btn-secondary">
              <CalendarDays className="h-4 w-4" />
              Kế hoạch năm (CBQL)
            </Link>
          </PermissionGate>
          <Link href="/ops/classes" className="vbs-btn vbs-btn-primary">
            <Plus className="h-4 w-4" />
            Quản lý lớp học
          </Link>
        </div>
      </div>

      {/* Thanh đối chiếu quyền GV vs CBQL & Data Scope */}
      <div className="vbs-card border-l-4 border-l-brand p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand">
              <ShieldCheck className="h-4 w-4" />
              Phân tách Quyền hạn &amp; Phạm vi Dữ liệu:
            </span>
            <Badge variant="brand">Vai trò: {ROLE_LABELS_VN[activeRole]}</Badge>
            <span className="inline-flex items-center gap-1 text-vbs-muted">
              Lớp học / Học liệu: <DataScopeBadge scope={classScope} showLabel />
            </span>
            <span className="inline-flex items-center gap-1 text-vbs-muted">
              Kế hoạch / Chứng chỉ: <DataScopeBadge scope={planScope} />
            </span>
          </div>
          <div className="text-[12px] text-vbs-muted">
            <Building2 className="mr-1 inline h-3.5 w-3.5 text-brand" />
            Cây đơn vị hiệu lực: <code className="font-bold text-brand">{orgPath}</code>
          </div>
        </div>
        {isPureInstructor ? (
          <p className="mt-2 text-[12px] text-vbs-muted">
            Đang ở chế độ <strong>Giảng viên thuần túy (GV)</strong>: Các phân hệ quản trị chỉ dành
            cho <code>CBQL</code> (<em>Kế hoạch năm, Chi phí đào tạo, Xét hoàn thành, Quản lý chứng
            chỉ, Khung năng lực</em>) đã được ẩn tự động bởi <code>&lt;PermissionGate&gt;</code> trên
            cả Sidebar và trang Tổng quan.
          </p>
        ) : null}
      </div>

      {/* 4 Thẻ KPI Nghiệp vụ */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            {isPureInstructor ? 'Lớp được phân công giảng dạy' : 'Lớp đào tạo đang mở'}
          </div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
            {isPureInstructor ? '6' : '28'}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">+2 lớp khai giảng mới</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
            <Users className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Học viên trong phạm vi</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
            {isPureInstructor ? formatNumberVN(245) : formatNumberVN(1842)}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">92,4% tỷ lệ chuyên cần</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-warning-50 text-[#B4791A]">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            {isPureInstructor ? 'Bài tự luận chờ chấm' : 'Hồ sơ đăng ký chờ duyệt'}
          </div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
            {isPureInstructor ? '14' : '37'}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-[#B4791A]">Cần xử lý trong tuần</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
            <Target className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tỷ lệ hoàn thành tiến độ</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">74%</div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">+8% so với Quý II/2026</div>
        </div>
      </div>

      {/* Khối chức năng đặc quyền CBQL (được bảo vệ bởi PermissionGate) */}
      <PermissionGate permission="PLAN_BUDGET">
        <div className="vbs-card border border-brand/20 bg-brand-50/35 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-bold text-vbs-text">
                Bàn điều hành Chuyên trách Cán bộ Quản lý Đào tạo (CBQL)
              </h2>
              <p className="text-[12.5px] text-vbs-muted">
                Các nghiệp vụ phê duyệt cấp đơn vị / Trường VBS (Phạm vi{' '}
                <strong>{certScope}</strong> trên cây tổ chức <code>{orgPath}</code>)
              </p>
            </div>
            <Badge variant="brand">Chỉ hiển thị với CBQL &amp; AD</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/ops/annual-plans"
              className="flex items-start gap-3 rounded-vbs border border-vbs-border bg-white p-3.5 transition-colors hover:border-brand"
            >
              <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <div className="text-[13.5px] font-bold text-vbs-text">Kế hoạch đào tạo năm</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Phân bổ chỉ tiêu Quý III–IV/2026
                </div>
              </div>
            </Link>

            <Link
              href="/ops/completion-reviews"
              className="flex items-start gap-3 rounded-vbs border border-vbs-border bg-white p-3.5 transition-colors hover:border-brand"
            >
              <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              <div>
                <div className="text-[13.5px] font-bold text-vbs-text">Xét hoàn thành khóa học</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Đối chiếu trọng số &amp; duyệt đạt
                </div>
              </div>
            </Link>

            <Link
              href="/ops/certificates"
              className="flex items-start gap-3 rounded-vbs border border-vbs-border bg-white p-3.5 transition-colors hover:border-brand"
            >
              <Award className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <div className="text-[13.5px] font-bold text-vbs-text">Quản lý chứng chỉ</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Cấp mã VBS-2026-XXXX &amp; thu hồi
                </div>
              </div>
            </Link>

            <Link
              href="/ops/costs"
              className="flex items-start gap-3 rounded-vbs border border-vbs-border bg-white p-3.5 transition-colors hover:border-brand"
            >
              <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              <div>
                <div className="text-[13.5px] font-bold text-vbs-text">Chi phí đào tạo</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Thù lao giảng dạy &amp; tổ chức lớp
                </div>
              </div>
            </Link>
          </div>
        </div>
      </PermissionGate>

      {/* Bảng lớp học & Biểu đồ SVG nội bộ */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="vbs-card overflow-hidden p-5 lg:col-span-2">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-vbs-text">Lớp học đang vận hành</h2>
            <Link
              href="/ops/classes"
              className="text-[12.5px] font-semibold text-brand hover:underline"
            >
              Danh sách lớp học →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-3.5 py-2.5">Mã &amp; Tên lớp học</th>
                  <th className="px-3.5 py-2.5">Giảng viên</th>
                  <th className="px-3.5 py-2.5">Sĩ số</th>
                  <th className="px-3.5 py-2.5">Tiến độ</th>
                  <th className="px-3.5 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                <tr className="hover:bg-brand-50/40">
                  <td className="px-3.5 py-3">
                    <div className="font-bold text-vbs-text">AT-2026-12 · An toàn lao động mỏ</div>
                    <div className="text-[11.5px] text-vbs-faint">
                      Online + Sát hạch tập trung · Khai giảng 05/07/2026
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-vbs-text">ThS. Trần Minh</td>
                  <td className="vbs-tabular px-3.5 py-3">42/45</td>
                  <td className="px-3.5 py-3">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                      <div className="h-full w-[62%] rounded-full bg-brand" />
                    </div>
                  </td>
                  <td className="px-3.5 py-3">
                    <Badge variant="brand">Đang diễn ra</Badge>
                  </td>
                </tr>

                <tr className="hover:bg-brand-50/40">
                  <td className="px-3.5 py-3">
                    <div className="font-bold text-vbs-text">
                      QTKD-2026-04 · Quản trị chi phí khai thác
                    </div>
                    <div className="text-[11.5px] text-vbs-faint">
                      Blended · Công ty Than Hà Lầm &amp; Núi Béo
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-vbs-text">TS. Lê Thị Hoa</td>
                  <td className="vbs-tabular px-3.5 py-3">48/50</td>
                  <td className="px-3.5 py-3">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                      <div className="h-full w-[75%] rounded-full bg-brand" />
                    </div>
                  </td>
                  <td className="px-3.5 py-3">
                    <Badge variant="warning">Chờ xét duyệt</Badge>
                  </td>
                </tr>

                <tr className="hover:bg-brand-50/40">
                  <td className="px-3.5 py-3">
                    <div className="font-bold text-vbs-text">
                      LD-2026-02 · Quản đốc &amp; Chỉ huy sản xuất
                    </div>
                    <div className="text-[11.5px] text-vbs-faint">Trực tiếp tại VBS</div>
                  </td>
                  <td className="px-3.5 py-3 text-vbs-text">ThS. Phạm Quốc</td>
                  <td className="vbs-tabular px-3.5 py-3">30/30</td>
                  <td className="px-3.5 py-3">
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                      <div className="h-full w-[96%] rounded-full bg-success" />
                    </div>
                  </td>
                  <td className="px-3.5 py-3">
                    <Badge variant="success">Sắp hoàn thành</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Biểu đồ SVG nội bộ (Zero External CDN) */}
        <div className="vbs-card p-5">
          <h2 className="text-[16px] font-bold text-vbs-text">Tiến độ hoàn thành theo tháng</h2>
          <p className="mt-0.5 text-[12px] text-vbs-muted">Tỷ lệ học viên đạt chuẩn (%)</p>
          <svg
            viewBox="0 0 300 170"
            className="mt-3 h-auto w-full"
            role="img"
            aria-label="Biểu đồ tỷ lệ hoàn thành khóa học từ tháng 3 đến tháng 7"
          >
            <g stroke="#EAEEF6" strokeWidth="1">
              <line x1="34" y1="20" x2="34" y2="140" />
              <line x1="34" y1="140" x2="290" y2="140" />
            </g>
            <g fontSize="9" fill="#8A94A6" textAnchor="end">
              <text x="28" y="24">100%</text>
              <text x="28" y="84">50%</text>
              <text x="28" y="143">0%</text>
            </g>
            <g fill="#1c498c">
              <rect x="52" y="80" width="26" height="60" rx="4" />
              <rect x="98" y="62" width="26" height="78" rx="4" />
              <rect x="144" y="50" width="26" height="90" rx="4" />
              <rect x="190" y="38" width="26" height="102" rx="4" />
              <rect x="236" y="30" width="26" height="110" rx="4" fill="#D99A2B" />
            </g>
            <g fontSize="10" fill="#5A6579" textAnchor="middle">
              <text x="65" y="156">T3</text>
              <text x="111" y="156">T4</text>
              <text x="157" y="156">T5</text>
              <text x="203" y="156">T6</text>
              <text x="249" y="156">T7</text>
            </g>
          </svg>

          <div className="mt-3 flex items-start gap-2.5 rounded-[10px] border border-[#F0DCB4] bg-accent-50 p-3 text-[12.5px]">
            <Flag className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div>
              <strong>Lộ trình Sprint 2–4:</strong> Tích hợp Upload học liệu MinIO, Mở lớp có điều
              kiện tiên quyết và Ngân hàng câu hỏi 5 dạng.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
