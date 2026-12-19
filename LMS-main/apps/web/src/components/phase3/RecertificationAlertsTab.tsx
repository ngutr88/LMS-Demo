'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  RECERT_ALERT_STATUS_LABELS_VN,
  RECERT_ALERT_STATUSES,
  type CourseDto,
  type RecertAlertStatus,
  type RecertAlertWindow,
  type RecertificationAlertDto,
  type RunRecertificationScanResponseDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import {
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { OpsErrorBanner, OpsKpiCard } from '@/components/ops/OpsUi';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  extractPhase3Error,
  RecertStatusBadge,
  RecertWindowBadge,
} from './phase3-helpers';

type WindowFilterMode = 'ALL' | 30 | 60;

export function RecertificationAlertsTab() {
  const queryClient = useQueryClient();

  const [windowFilter, setWindowFilter] = useState<WindowFilterMode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RecertAlertStatus>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Trạng thái Modal Quét hạn chứng chỉ & Gửi thông báo nhắc tái đào tạo
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanWindowDays, setScanWindowDays] = useState<RecertAlertWindow>(60);
  const [sendNotifications, setSendNotifications] = useState(true);
  const [lastScanResult, setLastScanResult] =
    useState<RunRecertificationScanResponseDto | null>(null);

  const coursesQuery = useQuery({
    queryKey: ['phase3', 'ops-courses-recert'],
    queryFn: async () => {
      const res = await apiClient.listCourses({ limit: 100 });
      return res.data ?? [];
    },
  });
  const courses: CourseDto[] = coursesQuery.data ?? [];

  const alertsQuery = useQuery({
    queryKey: [
      'phase3',
      'recertification-alerts',
      windowFilter,
      statusFilter,
      courseFilter,
    ],
    queryFn: async () => {
      const res = await apiClient.certificates.listRecertificationAlerts({
        windowDays: windowFilter === 'ALL' ? undefined : windowFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        courseId: courseFilter || undefined,
        limit: 200,
      });
      return res.data ?? [];
    },
  });

  const allAlerts: RecertificationAlertDto[] = useMemo(
    () => alertsQuery.data ?? [],
    [alertsQuery.data]
  );

  const filteredAlerts = useMemo(() => {
    if (!searchQuery.trim()) return allAlerts;
    return allAlerts.filter(
      (item) =>
        matchesSearchVN(item.learnerFullName, searchQuery) ||
        matchesSearchVN(item.learnerEmployeeCode ?? '', searchQuery) ||
        matchesSearchVN(item.certCode, searchQuery) ||
        matchesSearchVN(item.orgName, searchQuery) ||
        matchesSearchVN(item.courseTitle, searchQuery) ||
        matchesSearchVN(item.courseCode, searchQuery) ||
        matchesSearchVN(item.suggestedClassCode ?? '', searchQuery) ||
        matchesSearchVN(item.suggestedClassName ?? '', searchQuery)
    );
  }, [allAlerts, searchQuery]);

  const kpiStats = useMemo(() => {
    const total = allAlerts.length;
    const urgent30 = allAlerts.filter(
      (a) => a.daysRemaining <= 30 || a.alertWindowDays === 30
    ).length;
    const early60 = allAlerts.filter(
      (a) => a.daysRemaining > 30 && a.daysRemaining <= 60
    ).length;
    const notifiedOrEnrolled = allAlerts.filter(
      (a) => a.status === 'NOTIFIED' || a.status === 'ENROLLED_RENEWAL'
    ).length;
    return { total, urgent30, early60, notifiedOrEnrolled };
  }, [allAlerts]);

  const scanMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.certificates.runRecertificationScan({
        windowDays: scanWindowDays,
        sendNotifications,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setLastScanResult(data);
      setScanModalOpen(false);
      void queryClient.invalidateQueries({
        queryKey: ['phase3', 'recertification-alerts'],
      });
      toast.success(
        'Đã hoàn tất quét hạn chứng chỉ ATLĐ',
        `Đối soát ${formatNumberVN(data.scannedCertificates, 0)} chứng chỉ · Gửi mới ${formatNumberVN(data.newNotificationsSent, 0)} thông báo nhắc hạn.`
      );
    },
    onError: (err) => {
      const extracted = extractPhase3Error(
        err,
        'Không thể thực thi tác vụ quét hạn chứng chỉ ATLĐ.'
      );
      toast.error('Quét hạn chứng chỉ thất bại', extracted.message);
    },
  });

  return (
    <div className="space-y-5">
      {/* 4 Thẻ KPI Tổng quan Cảnh báo Tái sát hạch ATLĐ theo DataScope */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OpsKpiCard
          label="Tổng chứng chỉ sắp đến hạn"
          value={kpiStats.total}
          subtitle="Trong phạm vi đơn vị DataScope"
          tone="brand"
          loading={alertsQuery.isLoading}
          icon={<CalendarClock className="h-5 w-5" />}
        />
        <OpsKpiCard
          label="Khẩn cấp (<= 30 ngày)"
          value={kpiStats.urgent30}
          subtitle="Ưu tiên bố trí ca thi sát hạch lại"
          tone="red"
          loading={alertsQuery.isLoading}
          icon={<AlertOctagon className="h-5 w-5" />}
        />
        <OpsKpiCard
          label="Cảnh báo sớm (31 – 60 ngày)"
          value={kpiStats.early60}
          subtitle="Chủ động lập danh sách lớp kế tiếp"
          tone="amber"
          loading={alertsQuery.isLoading}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <OpsKpiCard
          label="Đã nhắc hạn / Ghi danh lại"
          value={kpiStats.notifiedOrEnrolled}
          subtitle="Đã gửi thông báo hoặc xếp lớp mới"
          tone="green"
          loading={alertsQuery.isLoading}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      {/* Banner kết quả sau khi chạy Quét hạn chứng chỉ & Gửi thông báo */}
      {lastScanResult ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-vbs border border-success/35 bg-success-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            <div className="text-[13px] text-vbs-text">
              <div className="font-bold text-vbs-text">
                Kết quả đợt quét chứng chỉ ATLĐ gần nhất
                {lastScanResult.referenceDate
                  ? ` (Ngày tham chiếu: ${formatDateVN(lastScanResult.referenceDate)})`
                  : ''}
              </div>
              <div className="vbs-tabular mt-0.5 text-vbs-muted">
                Đã đối soát{' '}
                <strong className="font-semibold text-vbs-text">
                  {formatNumberVN(lastScanResult.scannedCertificates, 0)}
                </strong>{' '}
                chứng chỉ · Phát hiện{' '}
                <strong className="font-semibold text-danger">
                  {formatNumberVN(lastScanResult.alerts30Days, 0)}
                </strong>{' '}
                cảnh báo &lt;= 30 ngày và{' '}
                <strong className="font-semibold text-[#B4791A]">
                  {formatNumberVN(lastScanResult.alerts60Days, 0)}
                </strong>{' '}
                cảnh báo &lt;= 60 ngày · Đã phát hành{' '}
                <strong className="font-semibold text-success">
                  {formatNumberVN(lastScanResult.newNotificationsSent, 0)}
                </strong>{' '}
                thông báo nhắc tái đào tạo.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastScanResult(null)}
            className="self-start text-[12px] font-semibold text-vbs-muted hover:text-vbs-text sm:self-center"
          >
            Ẩn thông báo
          </button>
        </div>
      ) : null}

      {alertsQuery.isError ? (
        <OpsErrorBanner
          error={alertsQuery.error}
          onRetry={() => void alertsQuery.refetch()}
          title="Không thể tải danh sách cảnh báo tái sát hạch ATLĐ"
        />
      ) : null}

      {/* Thanh Lọc mốc 30/60 ngày & Nút Quét hạn chứng chỉ (bọc PermissionGate CERT_COMPLETION) */}
      <div className="vbs-card p-4">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Bộ lọc mốc <= 30 ngày / <= 60 ngày */}
            <div
              role="group"
              aria-label="Lọc theo mốc ngày hết hạn chứng chỉ"
              className="flex flex-wrap items-center gap-1 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-1"
            >
              {(
                [
                  { value: 'ALL', label: 'Tất cả mốc cảnh báo' },
                  { value: 30, label: '<= 30 ngày (Khẩn cấp)' },
                  { value: 60, label: '<= 60 ngày (Toàn đợt)' },
                ] as const
              ).map((opt) => {
                const active = windowFilter === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setWindowFilter(opt.value)}
                    aria-pressed={active}
                    className={cn(
                      'rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                      active
                        ? opt.value === 30
                          ? 'bg-danger text-white shadow-sm'
                          : 'bg-brand text-white shadow-sm'
                        : 'text-vbs-muted hover:bg-brand-50 hover:text-brand'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Lọc trạng thái xử lý */}
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | RecertAlertStatus)
              }
              aria-label="Lọc theo trạng thái nhắc hạn"
              className="vbs-input h-9 w-auto min-w-[190px] py-0 text-[13px]"
            >
              <option value="ALL">Mọi trạng thái nhắc hạn</option>
              {RECERT_ALERT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {RECERT_ALERT_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>

            {/* Lọc khóa học ATLĐ */}
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Lọc theo khóa học an toàn lao động"
              className="vbs-input h-9 w-auto max-w-[240px] py-0 text-[13px]"
            >
              <option value="">Tất cả khóa học ATLĐ</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm học viên, mã CC, đơn vị, mã lớp..."
                aria-label="Tìm kiếm cảnh báo tái sát hạch"
                className="vbs-input h-9 pl-9 text-[13px]"
              />
            </div>

            <button
              type="button"
              onClick={() => void alertsQuery.refetch()}
              disabled={alertsQuery.isFetching}
              className="vbs-btn vbs-btn-secondary h-9 px-3 text-[12.5px]"
              title="Làm mới danh sách"
            >
              <RefreshCw
                className={cn('h-4 w-4', alertsQuery.isFetching ? 'animate-spin' : '')}
              />
              Làm mới
            </button>

            {/* Nút Quét hạn chứng chỉ & Gửi thông báo nhắc tái đào tạo — Bọc PermissionGate CERT_COMPLETION */}
            <PermissionGate
              permission="CERT_COMPLETION"
              fallback={
                <span
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12px] font-medium text-vbs-muted"
                  title="Chức năng quét toàn đơn vị & gửi thông báo nhắc hạn yêu cầu quyền Quản lý chứng chỉ (CBQL / AD)"
                >
                  <Lock className="h-3.5 w-3.5 text-vbs-faint" />
                  Quyền quét & gửi nhắc hạn: CBQL
                </span>
              }
            >
              <button
                type="button"
                onClick={() => setScanModalOpen(true)}
                disabled={scanMutation.isPending}
                className="vbs-btn vbs-btn-primary h-9 px-4 text-[13px]"
              >
                {scanMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang quét chứng chỉ...
                  </>
                ) : (
                  <>
                    <BellRing className="h-4 w-4" />
                    Quét hạn chứng chỉ & Gửi thông báo nhắc tái đào tạo
                  </>
                )}
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>

      {/* Bảng Danh sách Cảnh báo Chứng chỉ An toàn Lao động Sắp Hết hạn */}
      <section className="vbs-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <ShieldAlert className="h-5 w-5 text-danger" />
              Danh sách Chứng chỉ An toàn Lao động Sắp hết hạn Hiệu lực
            </h2>
            <p className="mt-0.5 text-[12.5px] text-vbs-muted">
              Tự động đối chiếu thời hạn chứng chỉ 24 tháng và gợi ý lớp tái sát hạch đang mở đăng ký phù hợp nhất
            </p>
          </div>
          <Badge variant="brand">
            {formatNumberVN(filteredAlerts.length, 0)} chứng chỉ cần theo dõi
          </Badge>
        </div>

        {alertsQuery.isLoading ? (
          <div className="space-y-2.5 p-5">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="Không có chứng chỉ ATLĐ nào sắp hết hạn trong bộ lọc này"
              description="Bạn có thể đổi bộ lọc sang '<= 60 ngày' hoặc chạy tác vụ Quét hạn chứng chỉ để cập nhật dữ liệu mới nhất."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[12px] font-semibold uppercase tracking-wide text-vbs-muted">
                  <th className="px-4 py-3">Học viên & Đơn vị</th>
                  <th className="px-4 py-3">Mã Chứng chỉ & Khóa ATLĐ</th>
                  <th className="px-4 py-3">Hiệu lực & Hạn còn lại</th>
                  <th className="px-4 py-3">Lớp tái sát hạch gợi ý</th>
                  <th className="px-4 py-3">Trạng thái nhắc hạn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border text-[13.5px]">
                {filteredAlerts.map((alert) => {
                  const isUrgent = alert.daysRemaining <= 30;
                  return (
                    <tr
                      key={alert.id}
                      className={cn(
                        'transition-colors hover:bg-vbs-surface2',
                        isUrgent ? 'bg-danger-50/30' : ''
                      )}
                    >
                      {/* Học viên & Đơn vị */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-vbs-text">
                          {alert.learnerFullName}
                          {alert.learnerEmployeeCode ? (
                            <span className="ml-1.5 font-mono text-[12px] font-normal text-vbs-muted">
                              ({alert.learnerEmployeeCode})
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[12px] text-vbs-muted">
                          {alert.orgName}
                          {alert.orgCode ? ` (${alert.orgCode})` : ''}
                          {alert.positionName ? ` · ${alert.positionName}` : ''}
                        </div>
                      </td>

                      {/* Mã Chứng chỉ & Khóa học */}
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="rounded bg-brand-50 px-2 py-0.5 font-mono text-[12px] font-bold text-brand">
                            {alert.certCode}
                          </code>
                          <span className="font-mono text-[11.5px] text-vbs-faint">
                            {alert.courseCode}
                          </span>
                        </div>
                        <div className="mt-1 font-medium text-vbs-text">
                          {alert.courseTitle}
                        </div>
                      </td>

                      {/* Thời hạn còn lại */}
                      <td className="vbs-tabular px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'text-[13.5px] font-bold',
                              alert.daysRemaining <= 0
                                ? 'text-danger'
                                : isUrgent
                                  ? 'text-danger'
                                  : 'text-[#B4791A]'
                            )}
                          >
                            {alert.daysRemaining <= 0
                              ? `Quá hạn ${formatNumberVN(Math.abs(alert.daysRemaining), 0)} ngày`
                              : `Còn ${formatNumberVN(alert.daysRemaining, 0)} ngày`}
                          </span>
                          <RecertWindowBadge
                            windowDays={alert.alertWindowDays}
                            daysRemaining={alert.daysRemaining}
                          />
                        </div>
                        <div className="mt-1 text-[12px] text-vbs-muted">
                          Cấp: {formatDateVN(alert.issuedAt)} → Hết hạn:{' '}
                          <strong className="font-semibold text-vbs-text">
                            {formatDateVN(alert.expiresAt)}
                          </strong>
                        </div>
                      </td>

                      {/* Lớp tái sát hạch gợi ý (suggestedClassCode) */}
                      <td className="px-4 py-3.5">
                        {alert.suggestedClassCode ? (
                          <div className="rounded-[9px] border border-brand/20 bg-brand-50/55 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <code className="font-mono text-[12.5px] font-bold text-brand">
                                {alert.suggestedClassCode}
                              </code>
                              <Link
                                href="/ops/classes"
                                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
                              >
                                Mở lớp
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </div>
                            {alert.suggestedClassName ? (
                              <div className="mt-0.5 line-clamp-1 text-[12px] text-vbs-text">
                                {alert.suggestedClassName}
                              </div>
                            ) : null}
                            {alert.suggestedClassStartDate ? (
                              <div className="vbs-tabular mt-0.5 text-[11px] text-vbs-muted">
                                Khai giảng: {formatDateVN(alert.suggestedClassStartDate)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="text-[12.5px] italic text-vbs-faint">
                            Chưa có lớp tái sát hạch mở mới
                          </div>
                        )}
                      </td>

                      {/* Trạng thái nhắc hạn */}
                      <td className="px-4 py-3.5">
                        <RecertStatusBadge status={alert.status} />
                        {alert.notifiedAt ? (
                          <div className="vbs-tabular mt-1 text-[11.5px] text-vbs-faint">
                            Đã nhắc: {formatDateTimeVN(alert.notifiedAt)}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Cấu hình Quét hạn chứng chỉ & Gửi thông báo nhắc tái đào tạo */}
      <Modal
        open={scanModalOpen}
        onClose={() => {
          if (!scanMutation.isPending) setScanModalOpen(false);
        }}
        title="Quét hạn chứng chỉ ATLĐ & Gửi thông báo nhắc tái đào tạo"
        description="Hệ thống sẽ rà soát toàn bộ chứng chỉ An toàn lao động trong phạm vi đơn vị quản lý, ghép lớp tái sát hạch gợi ý và gửi thông báo tới Học viên."
        maxWidthClassName="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setScanModalOpen(false)}
              disabled={scanMutation.isPending}
              className="vbs-btn vbs-btn-secondary"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => scanMutation.mutate()}
              disabled={scanMutation.isPending}
              className="vbs-btn vbs-btn-primary"
            >
              {scanMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang quét & gửi thông báo...
                </>
              ) : (
                <>
                  <BellRing className="h-4 w-4" />
                  Thực thi quét & gửi nhắc hạn
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <span className="mb-2 block text-[13px] font-semibold text-vbs-text">
              Ngưỡng ngày cảnh báo cần quét *
            </span>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {([30, 60] as const).map((w) => {
                const selected = scanWindowDays === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setScanWindowDays(w)}
                    className={cn(
                      'rounded-vbs border p-3.5 text-left transition-colors',
                      selected
                        ? 'border-brand bg-brand-50/70 ring-2 ring-brand/15'
                        : 'border-vbs-border bg-white hover:border-brand/40'
                    )}
                  >
                    <div className="text-[14px] font-bold text-vbs-text">
                      Mốc &lt;= {w} ngày
                    </div>
                    <div className="mt-0.5 text-[12px] text-vbs-muted">
                      {w === 30
                        ? 'Chỉ quét nhóm khẩn cấp sắp hết hạn trong vòng 1 tháng'
                        : 'Bao phủ cả nhóm khẩn cấp 30 ngày và cảnh báo sớm 60 ngày'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
            <input
              type="checkbox"
              checked={sendNotifications}
              onChange={(e) => setSendNotifications(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-vbs-borderStrong accent-brand"
            />
            <div>
              <div className="text-[13.5px] font-semibold text-vbs-text">
                Tự động gửi thông báo nhắc tái sát hạch tới Học viên
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-vbs-muted">
                Đẩy thông báo trực tiếp vào Trung tâm thông báo của Học viên kèm mã chứng chỉ sắp hết hạn và mã lớp tái đào tạo gợi ý.
              </p>
            </div>
          </label>
        </div>
      </Modal>
    </div>
  );
}
