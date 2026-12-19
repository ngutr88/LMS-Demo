'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  Banknote,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Clock,
  FilePenLine,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ENROLLMENT_SOURCE_LABELS_VN,
  ROLE_LABELS_VN,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
} from '@lms/design-tokens';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { PermissionGate } from '@/components/shell/permission-gate';
import {
  ClassStatusBadge,
  DeliveryModeBadge,
  extractOpsError,
} from '@/components/ops/OpsUi';
import { AssignmentStatusBadge } from '@/components/assignments';
import { useAuthStore } from '@/stores/auth-store';
import { cn } from '@/lib/cn';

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

  const dashboardQuery = useQuery({
    queryKey: ['ops-dashboard', activeRole],
    queryFn: () => apiClient.getOpsDashboard(),
  });

  const dashboard = dashboardQuery.data?.data ?? null;
  const kpis = dashboard?.kpis;
  const recentClasses = dashboard?.recentClasses ?? [];
  const pendingGrading = dashboard?.pendingGradingSubmissions ?? [];
  const pendingEnrollments = dashboard?.pendingEnrollments ?? [];

  const errorInfo = dashboardQuery.isError
    ? extractOpsError(dashboardQuery.error, 'Không thể tải dữ liệu Tổng quan Nghiệp vụ Đào tạo.')
    : null;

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
              ? 'Không gian Giảng dạy & Chấm bài (Giảng viên)'
              : 'Tổng quan Quản lý Đào tạo & Vận hành (CBQL)'}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {orgName} (<code className="text-brand">{orgPath}</code>)
            {dashboard?.generatedAt
              ? ` · Cập nhật lúc ${formatDateTimeVN(dashboard.generatedAt)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void dashboardQuery.refetch()}
            disabled={dashboardQuery.isFetching}
            className="vbs-btn vbs-btn-secondary"
          >
            <RefreshCw className={cn('h-4 w-4', dashboardQuery.isFetching && 'animate-spin')} />
            Làm mới
          </button>
          <Link href="/ops/assignments" className="vbs-btn vbs-btn-secondary">
            <FilePenLine className="h-4 w-4" />
            Chấm bài tự luận
          </Link>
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
              Lớp học / Chấm bài: <DataScopeBadge scope={classScope} showLabel />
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
      </div>

      {/* Lỗi tải dữ liệu */}
      {errorInfo ? (
        <div className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50/70 p-4 text-[13px] text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorInfo.message}</span>
          </div>
          <button
            type="button"
            onClick={() => void dashboardQuery.refetch()}
            className="vbs-btn vbs-btn-secondary text-[12px]"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {/* 4 Thẻ KPI Nghiệp vụ (Dữ liệu sống từ apiClient.getOpsDashboard) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardQuery.isLoading ? (
          [1, 2, 3, 4].map((i) => (
            <div key={i} className="vbs-card space-y-2.5 p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))
        ) : (
          <>
            <div className="vbs-card relative p-5">
              <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="text-[12.5px] font-medium text-vbs-muted">Lớp đang phụ trách</div>
              <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
                {formatNumberVN(kpis?.activeClassesCount ?? 0, 0)}
              </div>
              <div className="mt-1.5 text-[12px] font-semibold text-brand">
                {kpis?.averageCompletionPct !== undefined
                  ? `Tiến độ TB: ${formatPercentVN(kpis.averageCompletionPct, 0)}`
                  : 'Trong phạm vi được phân công'}
              </div>
            </div>

            <div className="vbs-card relative p-5">
              <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
                <Users className="h-5 w-5" />
              </div>
              <div className="text-[12.5px] font-medium text-vbs-muted">Tổng học viên</div>
              <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
                {formatNumberVN(kpis?.totalLearnersCount ?? 0, 0)}
              </div>
              <div className="mt-1.5 text-[12px] font-semibold text-success">
                Đang ghi danh trong phạm vi
              </div>
            </div>

            <div className="vbs-card relative p-5">
              <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-warning-50 text-[#B4791A]">
                <UserCheck className="h-5 w-5" />
              </div>
              <div className="text-[12.5px] font-medium text-vbs-muted">Đăng ký chờ duyệt</div>
              <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
                {formatNumberVN(kpis?.pendingEnrollmentsCount ?? 0, 0)}
              </div>
              <div className="mt-1.5 text-[12px] font-semibold text-[#B4791A]">
                {(kpis?.pendingEnrollmentsCount ?? 0) > 0
                  ? 'Cần xem xét phê duyệt'
                  : 'Không có hồ sơ tồn đọng'}
              </div>
            </div>

            <div className="vbs-card relative p-5">
              <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div className="text-[12.5px] font-medium text-vbs-muted">Bài tự luận chờ chấm</div>
              <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
                {formatNumberVN(kpis?.pendingGradingCount ?? 0, 0)}
              </div>
              <div className="mt-1.5 text-[12px] font-semibold text-brand">
                <Link href="/ops/assignments" className="hover:underline">
                  Mở danh sách chấm bài →
                </Link>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bảng Lớp học gần đây */}
      <div className="vbs-card overflow-hidden p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-vbs-text">Lớp học gần đây</h2>
            <p className="text-[12px] text-vbs-muted">
              Các lớp đào tạo đang vận hành thuộc phạm vi quản lý của bạn
            </p>
          </div>
          <Link
            href="/ops/classes"
            className="text-[12.5px] font-semibold text-brand hover:underline"
          >
            Xem toàn bộ lớp học →
          </Link>
        </div>

        {dashboardQuery.isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : recentClasses.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="Chưa có lớp học nào trong phạm vi"
            description="Khi có lớp học được phân công hoặc mở mới trong đơn vị, danh sách sẽ hiển thị tại đây."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-3.5 py-2.5">Mã &amp; Tên lớp học</th>
                  <th className="px-3.5 py-2.5">Giảng viên</th>
                  <th className="px-3.5 py-2.5">Hình thức</th>
                  <th className="px-3.5 py-2.5">Sĩ số</th>
                  <th className="px-3.5 py-2.5">Tiến độ TB</th>
                  <th className="px-3.5 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                {recentClasses.map((cls) => {
                  const pct = Math.max(0, Math.min(100, Math.round(cls.averageProgressPct ?? 0)));
                  return (
                    <tr key={cls.id} className="hover:bg-brand-50/35">
                      <td className="px-3.5 py-3">
                        <div className="font-bold text-vbs-text">
                          {cls.code} · {cls.name}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-vbs-faint">
                          {cls.courseTitle} · {formatDateVN(cls.startDate)} – {formatDateVN(cls.endDate)}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-vbs-text">
                        {cls.instructorName ?? <span className="text-vbs-faint">Chưa phân công</span>}
                      </td>
                      <td className="px-3.5 py-3">
                        <DeliveryModeBadge mode={cls.deliveryMode} />
                      </td>
                      <td className="vbs-tabular px-3.5 py-3 font-medium text-vbs-text">
                        {formatNumberVN(cls.activeCount, 0)}/{formatNumberVN(cls.maxLearners, 0)}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-[#EAEEF6]">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                pct >= 85 ? 'bg-success' : 'bg-brand'
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="vbs-tabular text-[12px] font-semibold text-vbs-muted">
                            {pct}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <ClassStatusBadge status={cls.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2 Khối nghiệp vụ xử lý nhanh: Bài tự luận chờ chấm & Đăng ký chờ phê duyệt (CBQL) */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Khối Bài tự luận chờ chấm */}
        <div className="vbs-card flex flex-col justify-between p-5">
          <div>
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-vbs-text">Bài tự luận chờ chấm</h2>
                <p className="text-[12px] text-vbs-muted">
                  Các bài nộp mới nhất của học viên đang chờ Giảng viên chấm điểm
                </p>
              </div>
              <Link
                href="/ops/assignments"
                className="shrink-0 text-[12.5px] font-semibold text-brand hover:underline"
              >
                Chấm bài ngay →
              </Link>
            </div>

            {dashboardQuery.isLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : pendingGrading.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title="Không có bài tự luận chờ chấm"
                description="Tất cả bài nộp tự luận trong phạm vi của bạn đã được xử lý."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-vbs-border">
                {pendingGrading.map((item) => (
                  <li
                    key={item.submissionId}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-bold text-vbs-text">
                        {item.assignmentTitle}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-vbs-muted">
                        <span className="font-semibold text-vbs-text">
                          {item.learnerFullName}
                        </span>
                        {item.learnerEmployeeCode ? <span>({item.learnerEmployeeCode})</span> : null}
                        <span>· Lớp {item.classCode}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11.5px] text-vbs-faint">
                        <Clock className="h-3 w-3" />
                        Nộp lúc {formatDateTimeVN(item.submittedAt)}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <AssignmentStatusBadge status={item.status} />
                      <Link
                        href={`/ops/assignments?assignmentId=${encodeURIComponent(item.assignmentId)}`}
                        className="vbs-btn vbs-btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        Chấm điểm
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Khối Đăng ký chờ phê duyệt — bọc PermissionGate permission="CLASS_ENROLL" để ẩn với GV thuần túy */}
        <PermissionGate permission="CLASS_ENROLL">
          <div className="vbs-card flex flex-col justify-between p-5">
            <div>
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-bold text-vbs-text">Đăng ký chờ phê duyệt</h2>
                  <p className="text-[12px] text-vbs-muted">
                    Hồ sơ học viên đăng ký lớp cần Cán bộ quản lý đào tạo xem xét
                  </p>
                </div>
                <Link
                  href="/ops/classes"
                  className="shrink-0 text-[12.5px] font-semibold text-brand hover:underline"
                >
                  Duyệt tại Lớp học →
                </Link>
              </div>

              {dashboardQuery.isLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full" />
                  ))}
                </div>
              ) : pendingEnrollments.length === 0 ? (
                <EmptyState
                  icon={<UserCheck className="h-5 w-5" />}
                  title="Không có đăng ký chờ phê duyệt"
                  description="Toàn bộ yêu cầu ghi danh lớp học trong phạm vi đơn vị đã được duyệt."
                  className="py-8"
                />
              ) : (
                <ul className="divide-y divide-vbs-border">
                  {pendingEnrollments.map((item) => (
                    <li
                      key={item.enrollmentId}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-bold text-vbs-text">
                          {item.learnerFullName}
                          {item.learnerEmployeeCode ? (
                            <span className="ml-1.5 text-[12px] font-medium text-vbs-muted">
                              ({item.learnerEmployeeCode})
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-vbs-muted">
                          <span className="font-semibold text-brand">{item.classCode}</span>
                          <span>· {item.className}</span>
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-vbs-faint">
                          {item.learnerOrgName ? `${item.learnerOrgName} · ` : ''}
                          {ENROLLMENT_SOURCE_LABELS_VN[item.source]} · {formatDateTimeVN(item.enrolledAt)}
                        </div>
                      </div>

                      <Link
                        href="/ops/classes"
                        className="vbs-btn vbs-btn-secondary shrink-0 px-3 py-1.5 text-[12px]"
                      >
                        Xét duyệt
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </PermissionGate>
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
                  Phân bổ chỉ tiêu đào tạo toàn tập đoàn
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
    </div>
  );
}
