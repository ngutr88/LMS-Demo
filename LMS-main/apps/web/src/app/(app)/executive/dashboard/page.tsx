'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Banknote,
  BookOpen,
  Building2,
  Download,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  PLAN_QUARTER_LABELS_VN,
  type PlanQuarter,
  type ReportExportFormat,
} from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { DeliveryModeDonutChart } from '@/components/reports';
import { triggerBase64FileDownload } from '@/components/certificates-learner';
import {
  ExecutiveAccessDenied,
  ExecutiveBudgetBreakdownCard,
  ExecutiveErrorBanner,
  ExecutiveFilterToolbar,
  ExecutiveSessionStrip,
  extractExecutiveError,
  formatCompactVnd,
  QuarterlyPlanActualChart,
  SafetyComplianceAlertTable,
} from '@/components/executive';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';

export default function ExecutiveDashboardPage() {
  return (
    <PermissionGate permission="REPORT_VIEW" fallback={<ExecutiveAccessDenied />}>
      <ExecutiveDashboardWorkspace />
    </PermissionGate>
  );
}

function ExecutiveDashboardWorkspace() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? user?.activeRole ?? 'LD';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const reportScope = getPermissionScope('REPORT_VIEW');
  const orgName = user?.organization?.name ?? user?.orgName ?? 'Tập đoàn TKV';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';

  const [year, setYear] = useState<number>(2026);
  const [quarter, setQuarter] = useState<'' | PlanQuarter>('');
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null);

  // 1. API sống: Tổng quan điều hành Lãnh đạo /reports/executive/overview
  const overviewQuery = useQuery({
    queryKey: ['executive', 'overview', activeRole, year, quarter, selectedOrgId],
    queryFn: async () => {
      const res = await apiClient.getExecutiveOverview({
        year,
        quarter: quarter || undefined,
        orgId: selectedOrgId || undefined,
      });
      return res.data;
    },
  });

  // 2. Danh sách đơn vị trong phạm vi Data Scope để đổ vào bộ lọc Đơn vị mà không cần quyền AD
  const unitsListQuery = useQuery({
    queryKey: ['executive', 'unit-filter-options', activeRole],
    queryFn: async () => (await apiClient.getUnitComparisonReport()).data ?? [],
  });

  const overview = overviewQuery.data;
  const kpis = overview?.strategicKpis;

  const unitOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of unitsListQuery.data ?? []) {
      map.set(u.orgId, `${u.orgName} (${u.orgCode})`);
    }
    for (const u of overview?.topPerformingUnits ?? []) {
      if (!map.has(u.orgId)) {
        map.set(u.orgId, `${u.orgName} (${u.orgCode})`);
      }
    }
    for (const a of overview?.safetyComplianceAlerts ?? []) {
      if (!map.has(a.orgId)) {
        map.set(a.orgId, `${a.orgName} (${a.orgCode})`);
      }
    }
    return Array.from(map.entries()).map(([orgId, label]) => ({ orgId, label }));
  }, [
    unitsListQuery.data,
    overview?.topPerformingUnits,
    overview?.safetyComplianceAlerts,
  ]);

  const topUnits = useMemo(() => {
    if (overview?.topPerformingUnits && overview.topPerformingUnits.length > 0) {
      return overview.topPerformingUnits.slice(0, 6);
    }
    return (unitsListQuery.data ?? []).slice(0, 6);
  }, [overview?.topPerformingUnits, unitsListQuery.data]);

  const handleExportPdf = async () => {
    try {
      setExportingFormat('PDF');
      const res = await apiClient.exportReport({
        format: 'PDF',
        reportType: 'OVERVIEW',
        orgId: selectedOrgId || undefined,
        from: `${year}-01-01`,
        to: `${year}-12-31`,
      });
      triggerBase64FileDownload(
        res.data.contentBase64,
        res.data.fileName,
        res.data.mimeType
      );
      toast.success(
        'Đã xuất báo cáo tổng hợp Lãnh đạo (PDF)',
        `Tệp ${res.data.fileName}`
      );
    } catch (err) {
      toast.error('Không thể xuất báo cáo PDF', extractExecutiveError(err).message);
    } finally {
      setExportingFormat(null);
    }
  };

  const criticalAlertsCount = useMemo(
    () =>
      (overview?.safetyComplianceAlerts ?? []).filter(
        (a) => a.severity === 'CRITICAL' || a.severity === 'WARNING'
      ).length,
    [overview?.safetyComplianceAlerts]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian Lãnh đạo › Dashboard tổng hợp
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Dashboard Điều hành Đào tạo Toàn Tập đoàn
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Trường Quản trị Kinh doanh Vinacomin &amp; 42+ Đơn vị thành viên TKV ·{' '}
            {quarter ? `${PLAN_QUARTER_LABELS_VN[quarter]}/${year}` : `Năm kế hoạch ${year}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exportingFormat !== null}
            className="vbs-btn vbs-btn-secondary"
          >
            {exportingFormat === 'PDF' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Xuất báo cáo PDF
          </button>
          <Link href="/executive/kpis" className="vbs-btn vbs-btn-secondary">
            <TrendingUp className="h-4 w-4" />
            Chỉ số KPI &amp; ROI
          </Link>
          <Link href="/executive/unit-comparison" className="vbs-btn vbs-btn-primary">
            <Building2 className="h-4 w-4" />
            Đối sánh 42+ đơn vị
          </Link>
        </div>
      </div>

      {/* Thanh Phạm vi Dữ liệu Lãnh đạo */}
      <ExecutiveSessionStrip
        activeRole={activeRole}
        reportScope={reportScope}
        orgName={orgName}
        orgPath={orgPath}
        generatedAt={overview?.generatedAt}
      />

      {/* Bộ lọc Năm / Quý / Đơn vị */}
      <ExecutiveFilterToolbar
        year={year}
        onYearChange={setYear}
        quarter={quarter}
        onQuarterChange={setQuarter}
        orgId={selectedOrgId}
        onOrgIdChange={setSelectedOrgId}
        unitOptions={unitOptions}
        isRefreshing={overviewQuery.isFetching}
        onRefresh={() => void overviewQuery.refetch()}
      />

      {overviewQuery.isError ? (
        <ExecutiveErrorBanner
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
        />
      ) : null}

      {/* 4 Thẻ KPI Chiến lược từ API sống getExecutiveOverview */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Tổng số lớp triển khai
          </div>
          {overviewQuery.isLoading ? (
            <Skeleton className="mt-2.5 h-8 w-24" />
          ) : (
            <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
              {formatNumberVN(kpis?.totalClasses ?? 0, 0)}
            </div>
          )}
          <div className="mt-1.5 text-[12px] font-semibold text-brand">
            {kpis
              ? `Kế hoạch ${formatNumberVN(kpis.plannedClasses, 0)} lớp (${formatPercentVN(kpis.classExecutionRatePct, 1)})`
              : 'Đang đồng bộ chỉ tiêu kế hoạch'}
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
            <Users className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Tổng lượt học viên
          </div>
          {overviewQuery.isLoading ? (
            <Skeleton className="mt-2.5 h-8 w-28" />
          ) : (
            <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
              {formatNumberVN(kpis?.totalEnrollments ?? 0, 0)}
            </div>
          )}
          <div className="mt-1.5 text-[12px] font-semibold text-success">
            {kpis
              ? `${formatNumberVN(kpis.completedEnrollments, 0)} lượt đã hoàn thành${
                  kpis.yoyLearnerGrowthPct !== null && kpis.yoyLearnerGrowthPct !== undefined
                    ? ` · ${kpis.yoyLearnerGrowthPct >= 0 ? '+' : ''}${formatPercentVN(kpis.yoyLearnerGrowthPct, 1)} YoY`
                    : ''
                }`
              : 'Đang đồng bộ dữ liệu ghi danh'}
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
            <Award className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Chứng chỉ VBS đã cấp
          </div>
          {overviewQuery.isLoading ? (
            <Skeleton className="mt-2.5 h-8 w-24" />
          ) : (
            <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
              {formatNumberVN(kpis?.certificatesIssued ?? 0, 0)}
            </div>
          )}
          <div className="mt-1.5 text-[12px] font-semibold text-success">
            {kpis
              ? `Tỷ lệ hoàn thành khóa học ${formatPercentVN(kpis.completionRatePct, 1)}`
              : 'Đang tổng hợp chứng chỉ điện tử'}
          </div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-warning-50 text-[#B4791A]">
            <Banknote className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">
            Giải ngân kinh phí đào tạo
          </div>
          {overviewQuery.isLoading ? (
            <Skeleton className="mt-2.5 h-8 w-28" />
          ) : (
            <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
              {formatCompactVnd(kpis?.actualCostVnd ?? 0)}
            </div>
          )}
          <div className="mt-1.5 text-[12px] font-semibold text-vbs-muted">
            {kpis
              ? `Đạt ${formatPercentVN(kpis.budgetExecutionRatePct, 1)} dự toán (${formatCompactVnd(kpis.totalBudgetVnd)})`
              : 'Đang tổng hợp quyết toán'}
          </div>
        </div>
      </section>

      {/* Hàng biểu đồ 1: Kế hoạch vs Thực hiện Q1–Q4 (SVG) & Ngân sách phân bổ vs Thực chi */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="vbs-card p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                Kế hoạch vs Thực hiện theo Quý (Q1 – Q4/{year})
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Đối sánh tiến độ mở lớp và giải ngân thực tế từng Quý trong năm kế hoạch
              </p>
            </div>
          </div>

          <QuarterlyPlanActualChart
            items={overview?.quarterlyPlanVsActual ?? []}
            loading={overviewQuery.isLoading}
          />
        </div>

        <div className="vbs-card p-5 lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-[16px] font-bold text-vbs-text">
              Ngân sách Phân bổ vs Thực chi Quyết toán
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Theo dõi trần ngân sách năm, số dư dự toán và tỷ trọng 3 nhóm chi phí
            </p>
          </div>

          <ExecutiveBudgetBreakdownCard
            budget={overview?.budgetOverview}
            loading={overviewQuery.isLoading}
          />
        </div>
      </section>

      {/* Hàng biểu đồ 2: Cơ cấu hình thức đào tạo (SVG Donut) + Top đơn vị tiêu biểu */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="vbs-card p-5 lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-[16px] font-bold text-vbs-text">
              Cơ cấu hình thức đào tạo
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Tỷ trọng Trực tuyến (E-Learning), Kết hợp (Blended) và Tập trung tại VBS/Mỏ
            </p>
          </div>

          <DeliveryModeDonutChart
            items={overview?.deliveryModeBreakdown ?? []}
            loading={overviewQuery.isLoading}
          />
        </div>

        <div className="vbs-card overflow-hidden p-5 lg:col-span-7">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                Đơn vị thành viên dẫn đầu tiến độ đào tạo
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Xếp hạng theo tỷ lệ hoàn thành và số chứng chỉ VBS đã phát hành
              </p>
            </div>
            <Link
              href="/executive/unit-comparison"
              className="text-[12.5px] font-semibold text-brand hover:underline"
            >
              Xem toàn bộ 42+ đơn vị →
            </Link>
          </div>

          {overviewQuery.isLoading && unitsListQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((k) => (
                <Skeleton key={k} className="h-12 w-full" />
              ))}
            </div>
          ) : topUnits.length === 0 ? (
            <div className="rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 p-8 text-center text-[13px] text-vbs-muted">
              Chưa có số liệu xếp hạng đơn vị thành viên trong kỳ đang chọn.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-vbs border border-vbs-border">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-3.5 py-2.5">Đơn vị thành viên</th>
                    <th className="px-3 py-2.5 text-right">Số lớp</th>
                    <th className="px-3 py-2.5 text-right">Lượt HV</th>
                    <th className="px-3.5 py-2.5">Tỷ lệ hoàn thành</th>
                    <th className="px-3 py-2.5 text-right">Chứng chỉ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border bg-vbs-surface">
                  {topUnits.map((unit) => (
                    <tr key={unit.orgId} className="hover:bg-brand-50/40">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-vbs-text">{unit.orgName}</div>
                        <div className="font-mono text-[11px] text-brand">
                          {unit.orgCode}
                        </div>
                      </td>
                      <td className="vbs-tabular px-3 py-2.5 text-right">
                        {formatNumberVN(unit.totalClasses, 0)}
                      </td>
                      <td className="vbs-tabular px-3 py-2.5 text-right">
                        {formatNumberVN(unit.totalEnrollments, 0)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded-full bg-[#EAEEF6]">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{
                                width: `${Math.min(100, Math.max(0, unit.completionRatePct))}%`,
                              }}
                            />
                          </div>
                          <span className="vbs-tabular font-semibold">
                            {formatPercentVN(unit.completionRatePct, 1)}
                          </span>
                        </div>
                      </td>
                      <td className="vbs-tabular px-3 py-2.5 text-right font-bold text-success">
                        {formatNumberVN(unit.certificatesIssued, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Bảng cảnh báo đơn vị chậm tiến độ huấn luyện An toàn lao động (ATLĐ) bắt buộc */}
      <section className="vbs-card overflow-hidden p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-danger-50 text-danger">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                Cảnh báo Đơn vị Chậm Tiến độ Huấn luyện &amp; Tái sát hạch ATLĐ Bắt buộc
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Giám sát học viên quá hạn khóa bắt buộc và chứng chỉ An toàn lao động mỏ sắp hết hiệu lực (≤ 60 ngày)
              </p>
            </div>
          </div>

          <Badge variant={criticalAlertsCount > 0 ? 'warning' : 'success'}>
            {criticalAlertsCount > 0
              ? `${formatNumberVN(criticalAlertsCount, 0)} đơn vị cần đôn đốc`
              : 'Toàn bộ đơn vị đạt ngưỡng an toàn'}
          </Badge>
        </div>

        <SafetyComplianceAlertTable
          alerts={overview?.safetyComplianceAlerts ?? []}
          loading={overviewQuery.isLoading}
        />
      </section>
    </div>
  );
}
