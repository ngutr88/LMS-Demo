'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Loader2,
  PieChart,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  REPORT_EXPORT_TYPE_LABELS_VN,
  ROLE_DEFAULT_ROUTE,
  ROLE_LABELS_VN,
  type ReportAnalyticsView,
  type ReportExportFormat,
  type ReportExportType,
  type ReportUnitSummaryItemDto,
} from '@lms/shared-types';
import {
  formatCurrencyVN,
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminPagination,
  AdminTableSkeleton,
  extractErrorMessage,
  flattenOrganizationTree,
  getAvatarColor,
} from '@/components/admin/AdminUi';
import {
  DeliveryModeDonutChart,
  MonthlyTrendChart,
  ScoreDistributionChart,
} from '@/components/reports';
import { triggerBase64FileDownload } from '@/components/certificates-learner';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const VIEW_TABS: Array<{
  key: ReportAnalyticsView;
  title: string;
  subtitle: string;
  exportDefault: ReportExportType;
}> = [
  {
    key: 'OVERVIEW',
    title: 'Tổng quan toàn đơn vị',
    subtitle: 'Bức tranh tổng thể ghi danh, hoàn thành và cấp chứng chỉ',
    exportDefault: 'OVERVIEW',
  },
  {
    key: 'UNIT',
    title: 'Phân tích theo Đơn vị thành viên',
    subtitle: 'Đối sánh tỷ lệ hoàn thành, giờ học và chứng chỉ giữa các đơn vị',
    exportDefault: 'UNITS',
  },
  {
    key: 'LEARNER',
    title: 'Chi tiết Tiến độ Học viên',
    subtitle: 'Theo dõi lộ trình, điểm thi và giờ tích lũy từng cán bộ nhân viên',
    exportDefault: 'LEARNERS',
  },
];

const EXPORT_FORMATS: Array<{
  format: ReportExportFormat;
  shortLabel: string;
  title: string;
}> = [
  { format: 'CSV', shortLabel: 'CSV', title: 'Xuất tệp CSV chuẩn UTF-8 (.csv)' },
  { format: 'XLSX', shortLabel: 'XLSX', title: 'Xuất bảng tính Excel (.xlsx)' },
  { format: 'PDF', shortLabel: 'PDF', title: 'Xuất báo cáo định dạng PDF (.pdf)' },
];

export default function AdminReportsPage() {
  return (
    <PermissionGate
      permission="REPORT_VIEW"
      fallback={
        <div className="vbs-card mx-auto max-w-xl p-8 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-danger-50 text-danger">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-[17px] font-bold text-vbs-text">
            Không có quyền truy cập Báo cáo Quản trị
          </h1>
          <p className="mt-1.5 text-[13.5px] text-vbs-muted">
            Phân hệ này yêu cầu quyền Báo cáo thống kê (REPORT_VIEW) dành cho Quản trị Hệ thống (AD — Scope A) hoặc Cán bộ Quản lý Đào tạo (CBQL — Scope T).
          </p>
        </div>
      }
    >
      <AdminReportsWorkspace />
    </PermissionGate>
  );
}

function AdminReportsWorkspace() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? user?.activeRole ?? 'AD';
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const reportScope = getPermissionScope('REPORT_VIEW');
  const canManageOrgs = hasPermission('USER_ORG_MANAGE');

  const [activeView, setActiveView] = useState<ReportAnalyticsView>('OVERVIEW');
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [exportType, setExportType] = useState<ReportExportType>('OVERVIEW');
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null);
  const [tablePage, setTablePage] = useState<number>(1);
  const tablePageSize = 8;

  // Đồng bộ loại xuất báo cáo mặc định khi chuyển góc nhìn
  const handleSwitchView = (view: ReportAnalyticsView) => {
    setActiveView(view);
    setTablePage(1);
    const meta = VIEW_TABS.find((t) => t.key === view);
    if (meta) {
      setExportType(meta.exportDefault);
    }
  };

  useEffect(() => {
    setTablePage(1);
  }, [selectedOrgId, selectedCourseId, fromDate, toDate, tableSearch]);

  const isInvalidDateRange = useMemo(() => {
    if (!fromDate || !toDate) return false;
    return Date.parse(toDate) < Date.parse(fromDate);
  }, [fromDate, toDate]);

  // 1. Cây đơn vị (chỉ gọi khi có quyền USER_ORG_MANAGE của AD để tránh lỗi 403 với CBQL Scope T)
  const orgTreeQuery = useQuery({
    queryKey: ['reports', 'organizations-tree'],
    queryFn: async () => (await apiClient.admin.getOrganizationsTree()).data ?? [],
    enabled: canManageOrgs,
  });

  // 2. Danh mục khóa học phục vụ bộ lọc khóa học
  const coursesQuery = useQuery({
    queryKey: ['reports', 'courses-filter-options'],
    queryFn: async () => (await apiClient.listCourses({ limit: 100 })).data ?? [],
  });

  // 3. API sống: Phân tích báo cáo đa chiều /reports/analytics
  const analyticsQuery = useQuery({
    queryKey: [
      'reports',
      'analytics',
      activeRole,
      activeView,
      selectedOrgId,
      selectedCourseId,
      fromDate,
      toDate,
    ],
    queryFn: async () => {
      const res = await apiClient.getReportAnalytics({
        view: activeView,
        orgId: selectedOrgId || undefined,
        courseId: selectedCourseId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      return res.data;
    },
    enabled: !isInvalidDateRange,
  });

  // 4. API sống: Đối sánh kết quả theo đơn vị thành viên /reports/units/comparison
  const unitComparisonQuery = useQuery({
    queryKey: [
      'reports',
      'units-comparison',
      activeRole,
      selectedOrgId,
      selectedCourseId,
      fromDate,
      toDate,
    ],
    queryFn: async () => {
      const res = await apiClient.getUnitComparisonReport({
        orgId: selectedOrgId || undefined,
        courseId: selectedCourseId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      return res.data ?? [];
    },
    enabled: !isInvalidDateRange,
  });

  const analytics = analyticsQuery.data;

  // Tổng hợp danh sách Đơn vị cho dropdown lọc (tương thích cả AD Scope A và CBQL Scope T)
  const orgFilterOptions = useMemo(() => {
    if (canManageOrgs && orgTreeQuery.data && orgTreeQuery.data.length > 0) {
      return flattenOrganizationTree(orgTreeQuery.data).map((o) => ({
        id: o.id,
        label: o.indentLabel,
      }));
    }
    const map = new Map<string, string>();
    for (const u of unitComparisonQuery.data ?? []) {
      map.set(u.orgId, `${u.orgName} (${u.orgCode})`);
    }
    for (const u of analytics?.unitSummaries ?? []) {
      if (!map.has(u.orgId)) {
        map.set(u.orgId, `${u.orgName} (${u.orgCode})`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [canManageOrgs, orgTreeQuery.data, unitComparisonQuery.data, analytics?.unitSummaries]);

  // Tổng hợp danh sách Khóa học cho dropdown lọc
  const courseFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of coursesQuery.data ?? []) {
      map.set(c.id, `${c.code} — ${c.title}`);
    }
    for (const tc of analytics?.topCourses ?? []) {
      if (!map.has(tc.courseId)) {
        map.set(tc.courseId, `${tc.courseCode} — ${tc.courseTitle}`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [coursesQuery.data, analytics?.topCourses]);

  // Dữ liệu bảng Đơn vị thành viên (ưu tiên unitComparisonQuery sống, fallback analytics.unitSummaries)
  const rawUnits: ReportUnitSummaryItemDto[] = useMemo(() => {
    if (unitComparisonQuery.data && unitComparisonQuery.data.length > 0) {
      return unitComparisonQuery.data;
    }
    return analytics?.unitSummaries ?? [];
  }, [unitComparisonQuery.data, analytics?.unitSummaries]);

  const filteredUnits = useMemo(() => {
    return rawUnits.filter((u) => {
      if (selectedOrgId && u.orgId !== selectedOrgId) return false;
      if (!tableSearch.trim()) return true;
      return (
        matchesSearchVN(u.orgName, tableSearch) ||
        matchesSearchVN(u.orgCode, tableSearch)
      );
    });
  }, [rawUnits, selectedOrgId, tableSearch]);

  const filteredLearners = useMemo(() => {
    const list = analytics?.learnerProgress ?? [];
    return list.filter((l) => {
      if (selectedOrgId && l.orgId !== selectedOrgId) return false;
      if (!tableSearch.trim()) return true;
      return (
        matchesSearchVN(l.learnerFullName, tableSearch) ||
        matchesSearchVN(l.employeeCode, tableSearch) ||
        matchesSearchVN(l.orgName, tableSearch) ||
        matchesSearchVN(l.orgCode, tableSearch) ||
        matchesSearchVN(l.positionName, tableSearch)
      );
    });
  }, [analytics?.learnerProgress, selectedOrgId, tableSearch]);

  // Áp dụng chọn nhanh kỳ báo cáo
  const applyQuickPeriod = (preset: 'ALL' | 'LAST_30D' | 'LAST_6M' | 'YEAR_2026') => {
    if (preset === 'ALL') {
      setFromDate('');
      setToDate('');
      return;
    }
    if (preset === 'YEAR_2026') {
      setFromDate('2026-01-01');
      setToDate('2026-12-31');
      return;
    }
    const now = new Date();
    const endIso = now.toISOString().slice(0, 10);
    const start = new Date(now);
    if (preset === 'LAST_30D') {
      start.setDate(start.getDate() - 30);
    } else {
      start.setMonth(start.getMonth() - 6);
    }
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(endIso);
  };

  const handleResetFilters = () => {
    setSelectedOrgId('');
    setSelectedCourseId('');
    setFromDate('');
    setToDate('');
    setTableSearch('');
  };

  const handleRefreshAll = () => {
    void analyticsQuery.refetch();
    void unitComparisonQuery.refetch();
  };

  // Xuất báo cáo CSV / XLSX / PDF từ contentBase64
  const handleExportReport = async (format: ReportExportFormat) => {
    if (isInvalidDateRange) {
      toast.error(
        'Khoảng ngày không hợp lệ',
        'Ngày kết thúc kỳ báo cáo phải lớn hơn hoặc bằng ngày bắt đầu.'
      );
      return;
    }
    if (exportingFormat) return;

    setExportingFormat(format);
    try {
      const res = await apiClient.exportReport({
        format,
        reportType: exportType,
        orgId: selectedOrgId || undefined,
        courseId: selectedCourseId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      const data = res.data;
      if (!data?.contentBase64) {
        throw new Error('Máy chủ không trả về nội dung tệp báo cáo.');
      }
      const fallbackExt = format.toLowerCase();
      const fileName =
        data.fileName || `bao-cao-${exportType.toLowerCase()}-vbs.${fallbackExt}`;
      triggerBase64FileDownload(
        data.contentBase64,
        fileName,
        data.mimeType || 'application/octet-stream'
      );
      toast.success(
        `Đã xuất báo cáo ${format}`,
        `Tệp ${fileName} (${formatNumberVN(data.rowCount ?? 0, 0)} dòng dữ liệu) đã được tải xuống.`
      );
    } catch (err) {
      const info = extractErrorMessage(err, 'Không thể xuất tệp báo cáo. Vui lòng thử lại.');
      toast.error(`Xuất báo cáo ${format} thất bại`, info.message);
    } finally {
      setExportingFormat(null);
    }
  };

  const kpis = analytics?.kpis;
  const isLoadingMain = analyticsQuery.isLoading;

  // Dữ liệu phân trang cho bảng đang hiển thị
  const activeTotalItems =
    activeView === 'LEARNER' ? filteredLearners.length : filteredUnits.length;
  const activeTotalPages = Math.max(1, Math.ceil(activeTotalItems / tablePageSize));
  const safeTablePage = Math.min(tablePage, activeTotalPages);

  const pagedUnits = useMemo(() => {
    const start = (safeTablePage - 1) * tablePageSize;
    return filteredUnits.slice(start, start + tablePageSize);
  }, [filteredUnits, safeTablePage]);

  const pagedLearners = useMemo(() => {
    const start = (safeTablePage - 1) * tablePageSize;
    return filteredLearners.slice(start, start + tablePageSize);
  }, [filteredLearners, safeTablePage]);

  const formattedDateRangeBadge = useMemo(() => {
    if (fromDate && toDate) {
      return `${formatDateVN(fromDate)} – ${formatDateVN(toDate)}`;
    }
    if (fromDate) {
      return `Từ ${formatDateVN(fromDate)}`;
    }
    if (toDate) {
      return `Đến ${formatDateVN(toDate)}`;
    }
    return 'Toàn kỳ đào tạo';
  }, [fromDate, toDate]);

  return (
    <div className="mx-auto max-w-[1480px] min-w-0 space-y-5">
      {/* Breadcrumb thích ứng cho cả AD và CBQL */}
      <nav
        aria-label="Đường dẫn điều hướng"
        className="flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
      >
        <Link
          href={ROLE_DEFAULT_ROUTE[activeRole]}
          className="transition-colors hover:text-brand"
        >
          {ROLE_LABELS_VN[activeRole]}
        </Link>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <span className="font-semibold text-vbs-text">Báo cáo Quản trị Đa chiều</span>
      </nav>

      {/* Header & Khối Xuất Báo cáo CSV / XLSX / PDF */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[23px] font-bold tracking-tight text-vbs-text sm:text-[25px]">
              Báo cáo Quản trị &amp; Phân tích Đào tạo Đa chiều
            </h1>
            <DataScopeBadge scope={reportScope} showLabel />
          </div>
          <p className="mt-1 text-[13.5px] text-vbs-muted">
            Phân tích kết quả học tập, sát hạch và phát hành chứng chỉ VBS — TKV theo{' '}
            {reportScope === 'A'
              ? 'toàn bộ 42+ đơn vị thành viên Tập đoàn'
              : `cây đơn vị phụ trách (${user?.organization?.name ?? user?.orgName ?? 'Đơn vị chủ quản'})`}
            .
          </p>
        </div>

        {/* Thanh Xuất báo cáo trực tiếp từ contentBase64 */}
        <div className="flex flex-wrap items-center gap-2 rounded-vbs border border-vbs-border bg-vbs-surface p-2 shadow-vbs">
          <label className="flex items-center gap-1.5 px-2 text-[12px] font-semibold text-vbs-muted">
            <FileSpreadsheet className="h-4 w-4 text-brand" />
            <span className="hidden sm:inline">Mẫu xuất:</span>
            <select
              value={exportType}
              onChange={(e) => setExportType(e.target.value as ReportExportType)}
              aria-label="Chọn loại dữ liệu xuất báo cáo"
              className="rounded-md border border-vbs-border bg-vbs-surface2 px-2 py-1 text-[12px] font-semibold text-vbs-text focus:border-brand focus:outline-none"
            >
              {(Object.keys(REPORT_EXPORT_TYPE_LABELS_VN) as ReportExportType[]).map(
                (typeKey) => (
                  <option key={typeKey} value={typeKey}>
                    {REPORT_EXPORT_TYPE_LABELS_VN[typeKey]}
                  </option>
                )
              )}
            </select>
          </label>

          <div className="flex items-center gap-1.5">
            {EXPORT_FORMATS.map(({ format, shortLabel, title }) => {
              const busy = exportingFormat === format;
              return (
                <button
                  key={format}
                  type="button"
                  title={title}
                  disabled={Boolean(exportingFormat) || isInvalidDateRange}
                  onClick={() => void handleExportReport(format)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-vbs-sm px-2.5 text-[12px] font-bold transition-colors disabled:opacity-55',
                    format === 'XLSX'
                      ? 'bg-brand text-white hover:bg-brand-700'
                      : 'border border-vbs-borderStrong bg-vbs-surface2 text-vbs-text hover:border-brand hover:bg-brand-50 hover:text-brand'
                  )}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Xuất {shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Bộ lọc Đa chiều: Đơn vị, Khóa học, Khoảng ngày (DD/MM/YYYY) */}
      <section className="vbs-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          {/* Lọc Đơn vị */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
              Đơn vị thành viên ({reportScope === 'A' ? 'Toàn Tập đoàn' : 'Phạm vi cây đơn vị'})
            </label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              aria-label="Lọc theo đơn vị thành viên"
              className="vbs-input h-9 text-[13px]"
            >
              <option value="">Tất cả đơn vị trong phạm vi</option>
              {orgFilterOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Lọc Khóa học */}
          <div className="xl:col-span-3">
            <label className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
              Chương trình / Khóa đào tạo
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              aria-label="Lọc theo khóa đào tạo"
              className="vbs-input h-9 text-[13px]"
            >
              <option value="">Tất cả khóa đào tạo</option>
              {courseFilterOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Từ ngày */}
          <div className="xl:col-span-2">
            <label className="mb-1 flex items-center justify-between text-[11.5px] font-semibold text-vbs-muted">
              <span>Từ ngày</span>
              {fromDate ? (
                <span className="font-mono text-[11px] text-brand">
                  {formatDateVN(fromDate)}
                </span>
              ) : null}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Từ ngày báo cáo"
              className="vbs-input h-9 text-[12.5px]"
            />
          </div>

          {/* Đến ngày */}
          <div className="xl:col-span-2">
            <label className="mb-1 flex items-center justify-between text-[11.5px] font-semibold text-vbs-muted">
              <span>Đến ngày</span>
              {toDate ? (
                <span className="font-mono text-[11px] text-brand">{formatDateVN(toDate)}</span>
              ) : null}
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Đến ngày báo cáo"
              className={cn(
                'vbs-input h-9 text-[12.5px]',
                isInvalidDateRange ? 'border-danger focus:border-danger' : ''
              )}
            />
          </div>

          {/* Thao tác bộ lọc */}
          <div className="flex items-end gap-2 xl:col-span-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="vbs-btn vbs-btn-secondary h-9 flex-1 px-3 text-[12.5px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại</span>
            </button>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={analyticsQuery.isFetching || unitComparisonQuery.isFetching}
              title="Đồng bộ lại số liệu"
              aria-label="Đồng bộ lại số liệu"
              className="vbs-btn vbs-btn-secondary h-9 px-3 text-[12.5px]"
            >
              <RefreshCw
                className={cn(
                  'h-3.5 w-3.5',
                  analyticsQuery.isFetching || unitComparisonQuery.isFetching
                    ? 'animate-spin'
                    : ''
                )}
              />
            </button>
          </div>
        </div>

        {/* Hàng chọn nhanh kỳ báo cáo & Hiển thị kỳ DD/MM/YYYY */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-vbs-border pt-2.5 text-[12px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-medium text-vbs-muted">
              <Calendar className="h-3.5 w-3.5 text-brand" />
              Kỳ báo cáo ({formattedDateRangeBadge}):
            </span>
            {(
              [
                { id: 'ALL', label: 'Toàn thời gian' },
                { id: 'LAST_30D', label: '30 ngày qua' },
                { id: 'LAST_6M', label: '6 tháng gần nhất' },
                { id: 'YEAR_2026', label: 'Năm 2026' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyQuickPeriod(p.id)}
                className="rounded-full border border-vbs-border bg-vbs-surface2 px-2.5 py-0.5 text-[11.5px] font-semibold text-vbs-muted transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand"
              >
                {p.label}
              </button>
            ))}
          </div>

          {analytics?.generatedAt ? (
            <span className="text-[11.5px] text-vbs-faint tabular-nums">
              Cập nhật lúc: {formatDateTimeVN(analytics.generatedAt)}
            </span>
          ) : null}
        </div>

        {isInvalidDateRange ? (
          <p role="alert" className="mt-2 text-[12px] font-semibold text-danger">
            Ngày kết thúc kỳ báo cáo phải lớn hơn hoặc bằng ngày bắt đầu.
          </p>
        ) : null}
      </section>

      {/* Thanh chuyển đổi 3 Góc nhìn: OVERVIEW / UNIT / LEARNER */}
      <nav
        role="tablist"
        aria-label="Chuyển đổi 3 góc nhìn báo cáo quản trị"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {VIEW_TABS.map((tab) => {
          const active = activeView === tab.key;
          const Icon =
            tab.key === 'OVERVIEW'
              ? BarChart3
              : tab.key === 'UNIT'
                ? Building2
                : GraduationCap;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSwitchView(tab.key)}
              className={cn(
                'flex items-start gap-3 rounded-vbs border p-3.5 text-left transition-all',
                active
                  ? 'border-brand bg-vbs-surface ring-2 ring-brand/15 shadow-vbs'
                  : 'border-vbs-border bg-vbs-surface/80 hover:border-brand/50 hover:bg-vbs-surface'
              )}
            >
              <div
                className={cn(
                  'grid h-10 w-10 shrink-0 place-items-center rounded-[10px]',
                  active ? 'bg-brand text-white' : 'bg-brand-50 text-brand'
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div
                  className={cn(
                    'text-[14px] font-bold',
                    active ? 'text-brand' : 'text-vbs-text'
                  )}
                >
                  {tab.title}
                </div>
                <div className="mt-0.5 text-[12px] leading-snug text-vbs-muted">
                  {tab.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Thông báo lỗi nếu kết nối API thất bại */}
      {analyticsQuery.isError ? (
        <AdminErrorBanner
          error={analyticsQuery.error}
          onRetry={() => void analyticsQuery.refetch()}
          title="Không thể tải dữ liệu phân tích báo cáo (/reports/analytics)"
        />
      ) : null}

      {/* 5 Thẻ KPI Tổng hợp khớp bao-cao.html */}
      <section
        aria-label="Chỉ số KPI đào tạo tổng hợp"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <article className="vbs-card flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Tổng số học viên
            </span>
            {isLoadingMain ? (
              <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-vbs-border" />
            ) : (
              <strong className="mt-0.5 block text-[22px] font-bold text-vbs-text tabular-nums">
                {formatNumberVN(kpis?.totalLearners ?? 0, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              {formatNumberVN(kpis?.totalClasses ?? 0, 0)} lớp ·{' '}
              {formatNumberVN(kpis?.totalEnrollments ?? 0, 0)} lượt ghi danh
            </small>
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand">
            <Users className="h-5 w-5" />
          </div>
        </article>

        <article className="vbs-card flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Đã hoàn thành khóa học
            </span>
            {isLoadingMain ? (
              <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-vbs-border" />
            ) : (
              <strong className="mt-0.5 block text-[22px] font-bold text-success tabular-nums">
                {formatNumberVN(kpis?.completedEnrollments ?? 0, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] font-semibold text-success">
              Tỷ lệ đạt: {formatPercentVN(kpis?.completionRatePct ?? 0, 1)}
            </small>
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-success-50 text-success">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </article>

        <article className="vbs-card flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Đang học / Chưa bắt đầu
            </span>
            {isLoadingMain ? (
              <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-vbs-border" />
            ) : (
              <strong className="mt-0.5 block text-[22px] font-bold text-vbs-text tabular-nums">
                {formatNumberVN(kpis?.inProgressEnrollments ?? 0, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              Chưa bắt đầu: {formatNumberVN(kpis?.notStartedEnrollments ?? 0, 0)} lượt
            </small>
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F2EBFF] text-[#7C3AED]">
            <BookOpen className="h-5 w-5" />
          </div>
        </article>

        <article className="vbs-card flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Tổng giờ học &amp; Điểm TB
            </span>
            {isLoadingMain ? (
              <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-vbs-border" />
            ) : (
              <strong className="mt-0.5 block text-[22px] font-bold text-vbs-text tabular-nums">
                {formatNumberVN(kpis?.totalTrainingHours ?? 0, 1)}h
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              Điểm sát hạch TB:{' '}
              {kpis?.averageScore !== null && kpis?.averageScore !== undefined
                ? formatNumberVN(kpis.averageScore, 2)
                : '—'}
            </small>
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#FEF2E8] text-[#E07A1F]">
            <Clock className="h-5 w-5" />
          </div>
        </article>

        <article className="vbs-card flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Chứng chỉ đã cấp
            </span>
            {isLoadingMain ? (
              <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-vbs-border" />
            ) : (
              <strong className="mt-0.5 block text-[22px] font-bold text-[#A87114] tabular-nums">
                {formatNumberVN(kpis?.certificatesIssued ?? 0, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              {kpis?.certificatesValid !== undefined
                ? `Hiệu lực: ${formatNumberVN(kpis.certificatesValid, 0)}`
                : 'Mã chuẩn VBS-YYYY-XXXX'}
              {kpis?.certificatesRevoked
                ? ` · Thu hồi: ${formatNumberVN(kpis.certificatesRevoked, 0)}`
                : ''}
            </small>
          </div>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-50 text-[#B4791A]">
            <Award className="h-5 w-5" />
          </div>
        </article>
      </section>

      {/* Khu vực 3 Biểu đồ SVG Thuần Nội bộ (0 CDN ngoài) */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Biểu đồ 1: Xu hướng ghi danh — hoàn thành — cấp chứng chỉ theo tháng */}
        <article className="vbs-card p-5 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
                <TrendingUp className="h-4 w-4 text-brand" />
                Xu hướng Ghi danh — Hoàn thành — Cấp chứng chỉ theo tháng
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Đối chiếu lưu lượng mở lớp, kết quả hoàn thành và số chứng chỉ phát hành hàng tháng
              </p>
            </div>
            <Badge variant="brand">SVG Nội bộ · vi-VN</Badge>
          </div>

          <MonthlyTrendChart
            data={analytics?.monthlyTrends ?? []}
            loading={isLoadingMain}
          />
        </article>

        {/* Biểu đồ 2: Cơ cấu hình thức học Online / Offline / Blended */}
        <article className="vbs-card flex flex-col justify-between p-5 xl:col-span-5">
          <div className="mb-3">
            <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
              <PieChart className="h-4 w-4 text-brand" />
              Cơ cấu Hình thức Đào tạo (Online / Offline / Blended)
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Phân bổ số lớp mở và tỷ trọng lượt học viên theo mô hình tổ chức lớp học
            </p>
          </div>

          <DeliveryModeDonutChart
            items={analytics?.deliveryModeBreakdown ?? []}
            loading={isLoadingMain}
          />
        </article>
      </section>

      {/* Hàng biểu đồ 3: Phổ điểm thi cuối khóa + Top khóa học được học nhiều nhất */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <article className="vbs-card p-5 xl:col-span-7">
          <div className="mb-3">
            <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
              <BarChart3 className="h-4 w-4 text-brand" />
              Phổ điểm Thi sát hạch cuối khóa
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Phân phối chất lượng điểm thi cuối khóa và tỷ trọng xếp loại học tập
            </p>
          </div>

          <ScoreDistributionChart
            bins={analytics?.scoreDistribution ?? []}
            loading={isLoadingMain}
          />
        </article>

        {/* Top Khóa học nổi bật khớp bao-cao.html */}
        <article className="vbs-card flex flex-col justify-between p-5 xl:col-span-5">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-bold text-vbs-text">
                  Top khóa học có lượt học cao nhất
                </h2>
                <p className="text-[12px] text-vbs-muted">
                  Xếp hạng theo quy mô ghi danh và tỷ lệ hoàn thành thực tế
                </p>
              </div>
              {selectedCourseId ? (
                <button
                  type="button"
                  onClick={() => setSelectedCourseId('')}
                  className="text-[12px] font-semibold text-brand hover:underline"
                >
                  Bỏ lọc khóa
                </button>
              ) : null}
            </div>

            {isLoadingMain ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-11 animate-pulse rounded-vbs-sm bg-vbs-surface2"
                  />
                ))}
              </div>
            ) : !analytics?.topCourses || analytics.topCourses.length === 0 ? (
              <div className="flex h-48 items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
                Chưa có dữ liệu xếp hạng khóa học trong phạm vi bộ lọc hiện tại.
              </div>
            ) : (
              <ol className="divide-y divide-vbs-border">
                {analytics.topCourses.slice(0, 5).map((course, index) => {
                  const isSelected = selectedCourseId === course.courseId;
                  return (
                    <li
                      key={course.courseId}
                      className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11.5px] font-bold tabular-nums',
                            index === 0
                              ? 'bg-accent text-white'
                              : index === 1
                                ? 'bg-brand text-white'
                                : 'bg-brand-50 text-brand'
                          )}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCourseId(isSelected ? '' : course.courseId)
                            }
                            className={cn(
                              'block truncate text-left font-semibold hover:text-brand',
                              isSelected ? 'text-brand underline' : 'text-vbs-text'
                            )}
                          >
                            {course.courseTitle}
                          </button>
                          <span className="block truncate text-[11px] text-vbs-faint">
                            {course.courseCode}
                            {course.programCategory ? ` · ${course.programCategory}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <div className="font-bold text-brand">
                          {formatNumberVN(course.enrolledCount, 0)} HV
                        </div>
                        <div className="text-[11px] text-success">
                          HT {formatPercentVN(course.completionRatePct, 1)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </article>
      </section>

      {/* Bảng Dữ liệu Chi tiết theo Góc nhìn đang chọn (OVERVIEW / UNIT / LEARNER) */}
      <section className="vbs-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-bold text-vbs-text">
              {activeView === 'LEARNER'
                ? 'Bảng Chi tiết Tiến độ & Kết quả Học viên'
                : activeView === 'UNIT'
                  ? 'Bảng Đối sánh Kết quả Đào tạo theo Đơn vị Thành viên'
                  : 'Tổng hợp Kết quả Đào tạo các Đơn vị Thành viên'}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-vbs-muted">
              {activeView === 'LEARNER'
                ? 'Tra cứu tiến độ hoàn thành học liệu, điểm sát hạch trung bình, giờ tích lũy và số chứng chỉ của từng học viên.'
                : 'So sánh quy mô lớp học, tỷ lệ hoàn thành, giờ đào tạo và số chứng chỉ phát hành giữa các đơn vị trong phạm vi quản lý.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder={
                  activeView === 'LEARNER'
                    ? 'Tìm họ tên, mã NV, đơn vị, chức danh...'
                    : 'Tìm tên đơn vị hoặc mã đơn vị...'
                }
                aria-label="Tìm kiếm tiếng Việt trong bảng báo cáo"
                className="vbs-input h-9 pl-9 text-[13px]"
              />
            </div>

            {activeView === 'OVERVIEW' ? (
              <button
                type="button"
                onClick={() => handleSwitchView('LEARNER')}
                className="vbs-btn vbs-btn-secondary h-9 px-3 text-[12.5px]"
              >
                <span>Xem chi tiết Học viên</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Bảng Góc nhìn Học viên (LEARNER) vs Góc nhìn Đơn vị / Tổng quan (UNIT & OVERVIEW) */}
        {activeView === 'LEARNER' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-bold uppercase tracking-wider text-vbs-muted">
                  <th className="px-4 py-3">STT</th>
                  <th className="px-4 py-3">Học viên &amp; Mã NV</th>
                  <th className="px-4 py-3">Đơn vị &amp; Chức danh</th>
                  <th className="px-4 py-3 text-right">Khóa học</th>
                  <th className="px-4 py-3 text-right">Hoàn thành</th>
                  <th className="px-4 py-3">Tiến độ TB</th>
                  <th className="px-4 py-3 text-right">Điểm thi TB</th>
                  <th className="px-4 py-3 text-right">Giờ tích lũy</th>
                  <th className="px-4 py-3 text-right">Chứng chỉ</th>
                </tr>
              </thead>

              {isLoadingMain ? (
                <AdminTableSkeleton columns={9} rows={6} />
              ) : pagedLearners.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={9}>
                      <AdminEmptyState
                        title="Không có dữ liệu tiến độ học viên phù hợp"
                        description="Thử thay đổi bộ lọc đơn vị, khóa học hoặc xóa từ khóa tìm kiếm để xem toàn bộ danh sách."
                        actionLabel={
                          tableSearch || selectedOrgId || selectedCourseId
                            ? 'Đặt lại bộ lọc'
                            : undefined
                        }
                        onAction={
                          tableSearch || selectedOrgId || selectedCourseId
                            ? handleResetFilters
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody className="divide-y divide-vbs-border">
                  {pagedLearners.map((learner, idx) => {
                    const rowIndex = (safeTablePage - 1) * tablePageSize + idx + 1;
                    const progressClamped = Math.min(
                      100,
                      Math.max(0, learner.averageProgressPct || 0)
                    );
                    return (
                      <tr
                        key={learner.learnerId}
                        className="transition-colors hover:bg-vbs-surface2"
                      >
                        <td className="px-4 py-3 text-vbs-muted tabular-nums">
                          {formatNumberVN(rowIndex, 0)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold text-white"
                              style={{
                                backgroundColor: getAvatarColor(learner.learnerFullName),
                              }}
                            >
                              {getInitialsVN(learner.learnerFullName)}
                            </span>
                            <div>
                              <div className="font-semibold text-vbs-text">
                                {learner.learnerFullName}
                              </div>
                              <div className="font-mono text-[11.5px] text-vbs-faint">
                                {learner.employeeCode
                                  ? `Mã NV: ${learner.employeeCode}`
                                  : 'Chưa gắn mã HR'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-vbs-text">{learner.orgName}</div>
                          {learner.positionName ? (
                            <div className="text-[11.5px] text-vbs-muted">
                              {learner.positionName}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatNumberVN(learner.totalEnrollments, 0)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="font-bold text-success">
                            {formatNumberVN(learner.completedEnrollments, 0)}
                          </span>
                          <span className="text-[11.5px] text-vbs-faint">
                            {' '}
                            ({formatNumberVN(learner.inProgressEnrollments, 0)} đang học)
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E8EEF7]">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  progressClamped >= 80
                                    ? 'bg-success'
                                    : progressClamped >= 50
                                      ? 'bg-brand'
                                      : 'bg-accent'
                                )}
                                style={{ width: `${progressClamped}%` }}
                              />
                            </div>
                            <span className="text-[12px] font-semibold text-vbs-text tabular-nums">
                              {formatPercentVN(learner.averageProgressPct, 1)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {learner.averageExamScore !== null &&
                          learner.averageExamScore !== undefined
                            ? formatNumberVN(learner.averageExamScore, 2)
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatNumberVN(learner.accumulatedHours, 1)} giờ
                        </td>
                        <td className="px-4 py-3 text-right">
                          {learner.certificatesCount > 0 ? (
                            <Badge variant="accent">
                              {formatNumberVN(learner.certificatesCount, 0)} CC
                            </Badge>
                          ) : (
                            <span className="text-vbs-faint">0</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-bold uppercase tracking-wider text-vbs-muted">
                  <th className="px-4 py-3">STT</th>
                  <th className="px-4 py-3">Đơn vị thành viên</th>
                  <th className="px-4 py-3 text-right">Lớp mở</th>
                  <th className="px-4 py-3 text-right">Học viên</th>
                  <th className="px-4 py-3 text-right">Hoàn thành / Ghi danh</th>
                  <th className="px-4 py-3">Tỷ lệ hoàn thành</th>
                  <th className="px-4 py-3 text-right">Điểm TB</th>
                  <th className="px-4 py-3 text-right">Tổng giờ học</th>
                  <th className="px-4 py-3 text-right">Chứng chỉ</th>
                </tr>
              </thead>

              {isLoadingMain && unitComparisonQuery.isLoading ? (
                <AdminTableSkeleton columns={9} rows={6} />
              ) : pagedUnits.length === 0 ? (
                <tbody>
                  <tr>
                    <td colSpan={9}>
                      <AdminEmptyState
                        title="Không tìm thấy số liệu đơn vị thành viên"
                        description="Chưa có dữ liệu đơn vị khớp với bộ lọc hiện tại trong phạm vi phân quyền của bạn."
                        actionLabel={
                          tableSearch || selectedOrgId || selectedCourseId
                            ? 'Đặt lại bộ lọc'
                            : undefined
                        }
                        onAction={
                          tableSearch || selectedOrgId || selectedCourseId
                            ? handleResetFilters
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody className="divide-y divide-vbs-border">
                  {pagedUnits.map((unit, idx) => {
                    const rowIndex = (safeTablePage - 1) * tablePageSize + idx + 1;
                    const rateClamped = Math.min(
                      100,
                      Math.max(0, unit.completionRatePct || 0)
                    );
                    return (
                      <tr
                        key={unit.orgId}
                        className="transition-colors hover:bg-vbs-surface2"
                      >
                        <td className="px-4 py-3 text-vbs-muted tabular-nums">
                          {formatNumberVN(rowIndex, 0)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrgId(unit.orgId);
                              handleSwitchView('LEARNER');
                            }}
                            className="text-left font-bold text-vbs-text hover:text-brand hover:underline"
                          >
                            {unit.orgName}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-vbs-faint">
                            <span className="font-mono">Mã: {unit.orgCode}</span>
                            {unit.estimatedCostVnd ? (
                              <span>· Kinh phí: {formatCurrencyVN(unit.estimatedCostVnd)}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatNumberVN(unit.totalClasses, 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatNumberVN(unit.totalLearners, 0)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <strong className="font-bold text-success">
                            {formatNumberVN(unit.completedEnrollments, 0)}
                          </strong>{' '}
                          / {formatNumberVN(unit.totalEnrollments, 0)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E8EEF7]">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  rateClamped >= 80
                                    ? 'bg-success'
                                    : rateClamped >= 50
                                      ? 'bg-brand'
                                      : 'bg-accent'
                                )}
                                style={{ width: `${rateClamped}%` }}
                              />
                            </div>
                            <span className="text-[12px] font-bold text-vbs-text tabular-nums">
                              {formatPercentVN(unit.completionRatePct, 1)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {unit.averageScore !== null && unit.averageScore !== undefined
                            ? formatNumberVN(unit.averageScore, 2)
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatNumberVN(unit.totalTrainingHours, 1)} giờ
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Badge variant={unit.certificatesIssued > 0 ? 'brand' : 'neutral'}>
                            {formatNumberVN(unit.certificatesIssued, 0)} CC
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              )}
            </table>
          </div>
        )}

        <AdminPagination
          page={safeTablePage}
          limit={tablePageSize}
          totalItems={activeTotalItems}
          totalPages={activeTotalPages}
          itemLabel={activeView === 'LEARNER' ? 'học viên' : 'đơn vị thành viên'}
          onPageChange={setTablePage}
        />
      </section>

      {/* Lối tắt Quản trị nhanh dành riêng cho Quản trị Hệ thống (AD) */}
      {activeRole === 'AD' ? (
        <section className="grid grid-cols-1 gap-3.5 pt-1 md:grid-cols-3">
          <Link
            href="/admin/users"
            className="vbs-card group flex items-center justify-between gap-3 p-4 transition-colors hover:border-brand"
          >
            <div>
              <div className="text-[13.5px] font-bold text-vbs-text group-hover:text-brand">
                Quản lý người dùng &amp; HR-TKV
              </div>
              <div className="mt-0.5 text-[12px] text-vbs-muted">
                Đồng bộ nhân sự 42+ đơn vị &amp; Reset MFA
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-vbs-faint group-hover:text-brand" />
          </Link>

          <Link
            href="/admin/rbac"
            className="vbs-card group flex items-center justify-between gap-3 p-4 transition-colors hover:border-brand"
          >
            <div>
              <div className="text-[13.5px] font-bold text-vbs-text group-hover:text-brand">
                Ma trận phân quyền RBAC (5 × 12)
              </div>
              <div className="mt-0.5 text-[12px] text-vbs-muted">
                Kiểm soát Data Scope A / T / O / S / —
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-vbs-faint group-hover:text-brand" />
          </Link>

          <Link
            href="/admin/audit-logs"
            className="vbs-card group flex items-center justify-between gap-3 p-4 transition-colors hover:border-brand"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 shrink-0 text-brand" />
              <div>
                <div className="text-[13.5px] font-bold text-vbs-text group-hover:text-brand">
                  Nhật ký kiểm toán bất biến
                </div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Chuỗi băm SHA-256 chuẩn ATTT Cấp độ 2
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-vbs-faint group-hover:text-brand" />
          </Link>
        </section>
      ) : null}
    </div>
  );
}
