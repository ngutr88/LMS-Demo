'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ArrowLeft,
  Award,
  Banknote,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import type {
  ReportExportFormat,
  ReportUnitSummaryItemDto,
} from '@lms/shared-types';
import {
  formatNumberVN,
  formatPercentVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { triggerBase64FileDownload } from '@/components/certificates-learner';
import {
  ExecutiveAccessDenied,
  ExecutiveErrorBanner,
  ExecutiveSessionStrip,
  extractExecutiveError,
  formatCompactVnd,
  type UnitChartMetric,
  UnitComparisonHorizontalChart,
} from '@/components/executive';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type SortField =
  | 'COMPLETION_RATE'
  | 'CERTIFICATES'
  | 'COST'
  | 'LEARNERS'
  | 'HOURS'
  | 'SCORE';

type TierFilter = 'ALL' | 'LEADING' | 'ON_TRACK' | 'NEEDS_ATTENTION';

const EXPORT_BUTTONS: Array<{
  format: ReportExportFormat;
  label: string;
  icon: 'csv' | 'xlsx' | 'pdf';
}> = [
  { format: 'CSV', label: 'CSV', icon: 'csv' },
  { format: 'XLSX', label: 'Excel (.xlsx)', icon: 'xlsx' },
  { format: 'PDF', label: 'PDF', icon: 'pdf' },
];

export default function ExecutiveUnitComparisonPage() {
  return (
    <PermissionGate permission="REPORT_VIEW" fallback={<ExecutiveAccessDenied />}>
      <UnitComparisonWorkspace />
    </PermissionGate>
  );
}

function UnitComparisonWorkspace() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? user?.activeRole ?? 'LD';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const reportScope = getPermissionScope('REPORT_VIEW');
  const orgName = user?.organization?.name ?? user?.orgName ?? 'Tập đoàn TKV';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';

  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('COMPLETION_RATE');
  const [sortDir, setSortDir] = useState<'DESC' | 'ASC'>('DESC');
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null);

  const isInvalidDateRange = useMemo(() => {
    if (!fromDate || !toDate) return false;
    return Date.parse(toDate) < Date.parse(fromDate);
  }, [fromDate, toDate]);

  // 1. API sống: Bảng đối sánh kết quả đào tạo 42+ đơn vị thành viên TKV
  const unitsQuery = useQuery({
    queryKey: [
      'executive',
      'unit-comparison-full',
      activeRole,
      selectedCourseId,
      fromDate,
      toDate,
    ],
    queryFn: async () => {
      const res = await apiClient.getUnitComparisonReport({
        courseId: selectedCourseId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      return res.data ?? [];
    },
    enabled: !isInvalidDateRange,
  });

  // 2. Danh sách khóa học để Lãnh đạo đối sánh riêng theo từng khóa (ví dụ khóa ATLĐ bắt buộc)
  const coursesQuery = useQuery({
    queryKey: ['executive', 'courses-options'],
    queryFn: async () => (await apiClient.listCourses({ limit: 100 })).data ?? [],
  });

  const allUnits: ReportUnitSummaryItemDto[] = useMemo(
    () => unitsQuery.data ?? [],
    [unitsQuery.data]
  );

  // Thống kê tổng hợp toàn bảng
  const aggregateStats = useMemo(() => {
    const unitCount = allUnits.length;
    let totalLearners = 0;
    let totalEnrollments = 0;
    let totalCompleted = 0;
    let totalCerts = 0;
    let totalCost = 0;

    for (const u of allUnits) {
      totalLearners += u.totalLearners || 0;
      totalEnrollments += u.totalEnrollments || 0;
      totalCompleted += u.completedEnrollments || 0;
      totalCerts += u.certificatesIssued || 0;
      totalCost += u.estimatedCostVnd || 0;
    }

    const avgCompletionPct =
      totalEnrollments > 0
        ? (totalCompleted / totalEnrollments) * 100
        : unitCount > 0
          ? allUnits.reduce((acc, u) => acc + (u.completionRatePct || 0), 0) / unitCount
          : 0;

    return {
      unitCount,
      totalLearners,
      totalEnrollments,
      totalCerts,
      totalCost,
      avgCompletionPct,
    };
  }, [allUnits]);

  // Lọc tìm kiếm tiếng Việt (.toLocaleLowerCase('vi') + không dấu) & Sắp xếp đa tiêu chí
  const filteredAndSortedUnits = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('vi');

    const filtered = allUnits.filter((unit) => {
      if (tierFilter === 'LEADING' && unit.completionRatePct < 80) return false;
      if (
        tierFilter === 'ON_TRACK' &&
        (unit.completionRatePct < 65 || unit.completionRatePct >= 80)
      ) {
        return false;
      }
      if (tierFilter === 'NEEDS_ATTENTION' && unit.completionRatePct >= 65) {
        return false;
      }

      if (q) {
        const haystack = `${unit.orgName} ${unit.orgCode}`;
        if (
          !haystack.toLocaleLowerCase('vi').includes(q) &&
          !matchesSearchVN(haystack, q)
        ) {
          return false;
        }
      }
      return true;
    });

    const getMetricValue = (u: ReportUnitSummaryItemDto): number => {
      switch (sortField) {
        case 'COMPLETION_RATE':
          return u.completionRatePct || 0;
        case 'CERTIFICATES':
          return u.certificatesIssued || 0;
        case 'COST':
          return u.estimatedCostVnd || 0;
        case 'LEARNERS':
          return u.totalEnrollments || u.totalLearners || 0;
        case 'HOURS':
          return u.totalTrainingHours || 0;
        case 'SCORE':
          return u.averageScore ?? -1;
        default:
          return u.completionRatePct || 0;
      }
    };

    return [...filtered].sort((a, b) => {
      const diff = getMetricValue(b) - getMetricValue(a);
      if (diff !== 0) {
        return sortDir === 'DESC' ? diff : -diff;
      }
      return a.orgName.localeCompare(b.orgName, 'vi');
    });
  }, [allUnits, searchQuery, tierFilter, sortField, sortDir]);

  const chartMetric: UnitChartMetric = useMemo(() => {
    if (sortField === 'CERTIFICATES') return 'CERTIFICATES';
    if (sortField === 'COST') return 'COST';
    if (sortField === 'LEARNERS') return 'LEARNERS';
    return 'COMPLETION_RATE';
  }, [sortField]);

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'DESC' ? 'ASC' : 'DESC'));
    } else {
      setSortField(field);
      setSortDir('DESC');
    }
  };

  const handleExportUnits = async (format: ReportExportFormat) => {
    if (isInvalidDateRange) {
      toast.error('Khoảng ngày lọc chưa hợp lệ', 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
      return;
    }
    try {
      setExportingFormat(format);
      const res = await apiClient.exportReport({
        format,
        reportType: 'UNITS',
        courseId: selectedCourseId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      triggerBase64FileDownload(
        res.data.contentBase64,
        res.data.fileName,
        res.data.mimeType
      );
      toast.success(
        `Đã xuất bảng đối sánh đơn vị (${format})`,
        `${formatNumberVN(res.data.rowCount, 0)} dòng dữ liệu · ${res.data.fileName}`
      );
    } catch (err) {
      toast.error('Xuất báo cáo đơn vị thất bại', extractExecutiveError(err).message);
    } finally {
      setExportingFormat(null);
    }
  };

  const resetFilters = () => {
    setSelectedCourseId('');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
    setTierFilter('ALL');
    setSortField('COMPLETION_RATE');
    setSortDir('DESC');
  };

  return (
    <div className="space-y-5">
      {/* Header + Cụm xuất báo cáo CSV / XLSX / PDF */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian Lãnh đạo › So sánh 42+ đơn vị thành viên
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Bảng Xếp hạng &amp; Đối sánh 42+ Đơn vị Thành viên TKV
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Đối chiếu tiến độ hoàn thành khóa học, số lượng chứng chỉ VBS đã cấp, giờ học tích lũy và kinh phí đào tạo giữa các đơn vị
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/executive/dashboard" className="vbs-btn vbs-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
          <Link href="/executive/kpis" className="vbs-btn vbs-btn-secondary">
            <TrendingUp className="h-4 w-4" />
            KPI &amp; ROI
          </Link>

          {EXPORT_BUTTONS.map((btn) => {
            const busy = exportingFormat === btn.format;
            return (
              <button
                key={btn.format}
                type="button"
                onClick={() => void handleExportUnits(btn.format)}
                disabled={exportingFormat !== null || isInvalidDateRange}
                className={cn(
                  'vbs-btn',
                  btn.format === 'PDF' ? 'vbs-btn-primary' : 'vbs-btn-secondary'
                )}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : btn.icon === 'xlsx' ? (
                  <FileSpreadsheet className="h-4 w-4 text-success" />
                ) : btn.icon === 'pdf' ? (
                  <Download className="h-4 w-4" />
                ) : (
                  <FileText className="h-4 w-4 text-brand" />
                )}
                Xuất {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Thanh Phạm vi Dữ liệu */}
      <ExecutiveSessionStrip
        activeRole={activeRole}
        reportScope={reportScope}
        orgName={orgName}
        orgPath={orgPath}
      />

      {/* 4 Thẻ chỉ số tổng hợp toàn bộ đơn vị hiển thị */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-[11px] bg-brand-50 text-brand">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Đơn vị thành viên tham gia
          </div>
          {unitsQuery.isLoading ? (
            <Skeleton className="mt-2 h-8 w-20" />
          ) : (
            <div className="vbs-tabular mt-1.5 text-[26px] font-bold text-vbs-text">
              {formatNumberVN(aggregateStats.unitCount, 0)}
            </div>
          )}
          <div className="mt-1 text-[12px] text-vbs-muted">
            Trong phạm vi phân quyền hiện tại
          </div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-[11px] bg-success-50 text-success">
            <Users className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Tổng lượt ghi danh / Học viên
          </div>
          {unitsQuery.isLoading ? (
            <Skeleton className="mt-2 h-8 w-28" />
          ) : (
            <div className="vbs-tabular mt-1.5 text-[26px] font-bold text-vbs-text">
              {formatNumberVN(aggregateStats.totalEnrollments, 0)}
            </div>
          )}
          <div className="mt-1 text-[12px] font-semibold text-success">
            Tỷ lệ hoàn thành TB: {formatPercentVN(aggregateStats.avgCompletionPct, 1)}
          </div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-[11px] bg-accent-50 text-accent">
            <Award className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Tổng chứng chỉ VBS đã cấp
          </div>
          {unitsQuery.isLoading ? (
            <Skeleton className="mt-2 h-8 w-24" />
          ) : (
            <div className="vbs-tabular mt-1.5 text-[26px] font-bold text-vbs-text">
              {formatNumberVN(aggregateStats.totalCerts, 0)}
            </div>
          )}
          <div className="mt-1 text-[12px] text-vbs-muted">
            Chứng chỉ điện tử xác thực mã QR
          </div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-[11px] bg-warning-50 text-[#B4791A]">
            <Banknote className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Tổng kinh phí đào tạo ghi nhận
          </div>
          {unitsQuery.isLoading ? (
            <Skeleton className="mt-2 h-8 w-28" />
          ) : (
            <div className="vbs-tabular mt-1.5 text-[26px] font-bold text-vbs-text">
              {formatCompactVnd(aggregateStats.totalCost)}
            </div>
          )}
          <div className="mt-1 text-[12px] text-vbs-muted">
            Tổng hợp theo lớp học &amp; đơn vị
          </div>
        </div>
      </section>

      {/* Thanh bộ lọc Khóa học, Kỳ thời gian, Tìm kiếm tiếng Việt & Tiêu chí sắp xếp */}
      <section className="vbs-card space-y-3.5 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đơn vị thành viên theo tên hoặc mã (ví dụ: Hà Lầm, Cao Sơn, VBS)..."
              className="vbs-input h-9 pl-9 text-[13px]"
            />
          </label>

          <select
            aria-label="Lọc theo khóa học"
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="vbs-input h-9 min-w-[210px] max-w-[290px] py-1 text-[13px]"
          >
            <option value="">Tất cả khóa học</option>
            {(coursesQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-vbs-muted" />
            <input
              type="date"
              aria-label="Từ ngày"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="vbs-input h-9 w-36 py-1 text-[12.5px]"
            />
            <span className="text-vbs-faint">→</span>
            <input
              type="date"
              aria-label="Đến ngày"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="vbs-input h-9 w-36 py-1 text-[12.5px]"
            />
          </div>

          <button
            type="button"
            onClick={() => void unitsQuery.refetch()}
            disabled={unitsQuery.isFetching}
            className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 text-[12.5px]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', unitsQuery.isFetching && 'animate-spin')} />
            Làm mới
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 text-[12.5px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Đặt lại
          </button>
        </div>

        {isInvalidDateRange ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            Ngày kết thúc kỳ đối sánh phải lớn hơn hoặc bằng ngày bắt đầu.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-vbs-border pt-3">
          {/* Nhóm phân tầng tiến độ */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: `Tất cả (${formatNumberVN(allUnits.length, 0)})` },
                { key: 'LEADING', label: 'Nhóm dẫn đầu (≥ 80%)' },
                { key: 'ON_TRACK', label: 'Đạt yêu cầu (65% – 79%)' },
                { key: 'NEEDS_ATTENTION', label: 'Cần đôn đốc (< 65%)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTierFilter(tab.key)}
                className={cn(
                  'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                  tierFilter === tab.key
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Sắp xếp nhanh */}
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="inline-flex items-center gap-1 font-semibold text-vbs-muted">
              <ArrowDownUp className="h-3.5 w-3.5" />
              Xếp hạng theo:
            </span>
            <select
              aria-label="Chọn tiêu chí xếp hạng đơn vị"
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className="vbs-input h-8 w-48 py-0.5 text-[12.5px] font-semibold"
            >
              <option value="COMPLETION_RATE">Tỷ lệ hoàn thành (%)</option>
              <option value="CERTIFICATES">Số chứng chỉ đã cấp</option>
              <option value="COST">Chi phí đào tạo</option>
              <option value="LEARNERS">Tổng lượt học viên</option>
              <option value="HOURS">Tổng giờ đào tạo</option>
              <option value="SCORE">Điểm thi trung bình</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'DESC' ? 'ASC' : 'DESC'))}
              className="vbs-btn vbs-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
            >
              {sortDir === 'DESC' ? 'Cao → Thấp' : 'Thấp → Cao'}
            </button>
          </div>
        </div>
      </section>

      {unitsQuery.isError ? (
        <ExecutiveErrorBanner
          error={unitsQuery.error}
          onRetry={() => void unitsQuery.refetch()}
        />
      ) : null}

      {/* Biểu đồ SVG thanh ngang Top 8 đơn vị theo tiêu chí đang chọn */}
      <section className="vbs-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-vbs-text">
              Biểu đồ Đối sánh Trực quan Top Đơn vị Thành viên
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Hiển thị 8 đơn vị đứng đầu danh sách lọc hiện tại theo tiêu chí xếp hạng đã chọn
            </p>
          </div>
          <Badge variant="brand">
            Hiển thị {formatNumberVN(filteredAndSortedUnits.length, 0)} /{' '}
            {formatNumberVN(allUnits.length, 0)} đơn vị
          </Badge>
        </div>

        <UnitComparisonHorizontalChart
          units={filteredAndSortedUnits}
          metric={chartMetric}
          loading={unitsQuery.isLoading}
        />
      </section>

      {/* Bảng xếp hạng chi tiết 42+ đơn vị thành viên TKV */}
      <section className="vbs-card overflow-hidden p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold text-vbs-text">
            Bảng Xếp hạng Chi tiết các Đơn vị Thành viên TKV
          </h2>
          <span className="text-[12px] text-vbs-muted">
            Nhấn vào tiêu đề cột để đảo chiều sắp xếp
          </span>
        </div>

        {unitsQuery.isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : filteredAndSortedUnits.length === 0 ? (
          <EmptyState
            icon={<Building2 className="h-6 w-6" />}
            title="Không tìm thấy đơn vị thành viên khớp bộ lọc"
            description="Thử xóa từ khóa tìm kiếm hoặc đặt lại bộ lọc nhóm tiến độ / thời gian."
          />
        ) : (
          <div className="overflow-x-auto rounded-vbs border border-vbs-border">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-3 py-2.5 text-center">Hạng</th>
                  <th className="px-3.5 py-2.5">Đơn vị thành viên</th>
                  <th className="px-3 py-2.5 text-right">Số lớp</th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('LEARNERS')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Lượt HV
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('COMPLETION_RATE')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Tỷ lệ hoàn thành
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('CERTIFICATES')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Chứng chỉ
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('HOURS')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Giờ học
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('SCORE')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Điểm TB
                    </button>
                  </th>
                  <th className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('COST')}
                      className="inline-flex items-center gap-1 font-semibold uppercase hover:text-brand"
                    >
                      Chi phí
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border bg-vbs-surface">
                {filteredAndSortedUnits.map((unit, index) => {
                  const rank = index + 1;
                  const pct = Math.min(100, Math.max(0, unit.completionRatePct || 0));

                  return (
                    <tr key={unit.orgId} className="hover:bg-brand-50/40">
                      <td className="vbs-tabular px-3 py-3 text-center">
                        <span
                          className={cn(
                            'inline-grid h-6 w-6 place-items-center rounded-full text-[11.5px] font-bold',
                            rank === 1
                              ? 'bg-accent text-white'
                              : rank <= 3
                                ? 'bg-brand text-white'
                                : 'bg-vbs-surface2 text-vbs-muted'
                          )}
                        >
                          {rank}
                        </span>
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="font-bold text-vbs-text">{unit.orgName}</div>
                        <div className="font-mono text-[11.5px] text-brand">
                          {unit.orgCode} · {formatNumberVN(unit.totalLearners, 0)} nhân sự học
                        </div>
                      </td>

                      <td className="vbs-tabular px-3 py-3 text-right">
                        {formatNumberVN(unit.totalClasses, 0)}
                      </td>

                      <td className="vbs-tabular px-3 py-3 text-right font-medium">
                        {formatNumberVN(unit.totalEnrollments, 0)}
                        <div className="text-[11px] text-vbs-faint">
                          Đạt: {formatNumberVN(unit.completedEnrollments, 0)}
                        </div>
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                pct >= 80
                                  ? 'bg-success'
                                  : pct >= 65
                                    ? 'bg-brand'
                                    : 'bg-accent'
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <Badge
                            variant={
                              pct >= 80
                                ? 'success'
                                : pct >= 65
                                  ? 'brand'
                                  : 'warning'
                            }
                          >
                            {formatPercentVN(unit.completionRatePct, 1)}
                          </Badge>
                        </div>
                      </td>

                      <td className="vbs-tabular px-3 py-3 text-right font-bold text-success">
                        {formatNumberVN(unit.certificatesIssued, 0)}
                      </td>

                      <td className="vbs-tabular px-3 py-3 text-right">
                        {formatNumberVN(unit.totalTrainingHours, 1)}h
                      </td>

                      <td className="vbs-tabular px-3 py-3 text-right font-semibold">
                        {unit.averageScore !== null && unit.averageScore !== undefined
                          ? formatNumberVN(unit.averageScore, 2)
                          : '—'}
                      </td>

                      <td className="vbs-tabular px-3.5 py-3 text-right font-semibold text-vbs-text">
                        {unit.estimatedCostVnd !== undefined
                          ? formatCompactVnd(unit.estimatedCostVnd)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
