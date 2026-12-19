'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Clock,
  Download,
  HardHat,
  Loader2,
  Sparkles,
  Star,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  PLAN_QUARTER_LABELS_VN,
  type PlanQuarter,
  type ReportExportFormat,
} from '@lms/shared-types';
import {
  formatCurrencyVN,
  formatNumberVN,
  formatPercentVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { triggerBase64FileDownload } from '@/components/certificates-learner';
import {
  ExecutiveAccessDenied,
  ExecutiveErrorBanner,
  ExecutiveFilterToolbar,
  ExecutiveSessionStrip,
  extractExecutiveError,
  formatCompactVnd,
  MonthlyKpiTrendSvgChart,
  PositionReadinessChart,
} from '@/components/executive';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

export default function ExecutiveKpisPage() {
  return (
    <PermissionGate permission="REPORT_VIEW" fallback={<ExecutiveAccessDenied />}>
      <ExecutiveKpisWorkspace />
    </PermissionGate>
  );
}

function ExecutiveKpisWorkspace() {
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

  // 1. API sống: Báo cáo 5 chỉ số KPI chiến lược & ROI đào tạo /reports/executive/kpis
  const kpisQuery = useQuery({
    queryKey: ['executive', 'kpis-roi', activeRole, year, quarter, selectedOrgId],
    queryFn: async () => {
      const res = await apiClient.getExecutiveKpis({
        year,
        quarter: quarter || undefined,
        orgId: selectedOrgId || undefined,
      });
      return res.data;
    },
  });

  // 2. Danh sách đơn vị phục vụ bộ lọc Đơn vị trong phạm vi Data Scope
  const unitsQuery = useQuery({
    queryKey: ['executive', 'unit-filter-options', activeRole],
    queryFn: async () => (await apiClient.getUnitComparisonReport()).data ?? [],
  });

  const report = kpisQuery.data;
  const roi = report?.roiEstimate;

  const unitOptions = useMemo(
    () =>
      (unitsQuery.data ?? []).map((u) => ({
        orgId: u.orgId,
        label: `${u.orgName} (${u.orgCode})`,
      })),
    [unitsQuery.data]
  );

  const handleExport = async (format: ReportExportFormat) => {
    try {
      setExportingFormat(format);
      const res = await apiClient.exportReport({
        format,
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
        `Đã xuất báo cáo KPI & ROI (${format})`,
        `Tệp ${res.data.fileName}`
      );
    } catch (err) {
      toast.error('Không thể xuất tệp báo cáo', extractExecutiveError(err).message);
    } finally {
      setExportingFormat(null);
    }
  };

  const hoursMetTarget =
    report !== undefined &&
    report.avgTrainingHoursPerLearner >= (report.targetTrainingHoursPerLearner || 30);

  const satisfactionMetTarget =
    report !== undefined &&
    report.postTrainingSatisfactionScore >= (report.targetSatisfactionScore || 4.5);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian Lãnh đạo › KPI &amp; ROI đào tạo
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Chỉ số KPI Đào tạo Chiến lược &amp; Hiệu quả Chi phí (ROI)
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Đo lường giờ đào tạo bình quân, tỷ lệ đạt chuẩn Khung năng lực chức danh, sát hạch ATLĐ và lợi tức đầu tư ·{' '}
            {quarter ? `${PLAN_QUARTER_LABELS_VN[quarter]}/${year}` : `Năm ${year}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/executive/dashboard" className="vbs-btn vbs-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Dashboard tổng hợp
          </Link>
          <button
            type="button"
            onClick={() => void handleExport('PDF')}
            disabled={exportingFormat !== null}
            className="vbs-btn vbs-btn-secondary"
          >
            {exportingFormat === 'PDF' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Xuất PDF
          </button>
          <Link href="/executive/unit-comparison" className="vbs-btn vbs-btn-primary">
            <Building2 className="h-4 w-4" />
            So sánh 42+ đơn vị
          </Link>
        </div>
      </div>

      {/* Thanh Phạm vi Dữ liệu */}
      <ExecutiveSessionStrip
        activeRole={activeRole}
        reportScope={reportScope}
        orgName={orgName}
        orgPath={orgPath}
        generatedAt={report?.generatedAt}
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
        isRefreshing={kpisQuery.isFetching}
        onRefresh={() => void kpisQuery.refetch()}
      />

      {kpisQuery.isError ? (
        <ExecutiveErrorBanner
          error={kpisQuery.error}
          onRetry={() => void kpisQuery.refetch()}
        />
      ) : null}

      {/* 5 Chỉ số KPI Chiến lược chuẩn PRD VBS–TKV */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* KPI 1: Giờ đào tạo bình quân / người */}
        <article className="vbs-card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-vbs-muted">
              Giờ đào tạo BQ / người
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          {kpisQuery.isLoading ? (
            <Skeleton className="my-2 h-8 w-24" />
          ) : (
            <div className="vbs-tabular my-2 text-[26px] font-bold text-vbs-text">
              {formatNumberVN(report?.avgTrainingHoursPerLearner ?? 0, 1)}h
            </div>
          )}
          <div
            className={cn(
              'text-[11.5px] font-semibold',
              hoursMetTarget ? 'text-success' : 'text-[#B4791A]'
            )}
          >
            Chỉ tiêu ≥ {formatNumberVN(report?.targetTrainingHoursPerLearner ?? 30, 0)}h / năm
          </div>
        </article>

        {/* KPI 2: % đạt chuẩn Khung năng lực chức danh */}
        <article className="vbs-card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-vbs-muted">
              Đạt chuẩn chức danh
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-success-50 text-success">
              <Target className="h-4 w-4" />
            </span>
          </div>
          {kpisQuery.isLoading ? (
            <Skeleton className="my-2 h-8 w-24" />
          ) : (
            <div className="vbs-tabular my-2 text-[26px] font-bold text-vbs-text">
              {formatPercentVN(report?.competencyReadinessPct ?? 0, 1)}
            </div>
          )}
          <div className="vbs-tabular text-[11.5px] font-medium text-vbs-muted">
            {formatNumberVN(report?.qualifiedStaffCount ?? 0, 0)} /{' '}
            {formatNumberVN(report?.totalEvaluatedStaffCount ?? 0, 0)} nhân sự đạt chuẩn
          </div>
        </article>

        {/* KPI 3: Chi phí / giờ học */}
        <article className="vbs-card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-vbs-muted">
              Chi phí BQ / giờ học
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-warning-50 text-[#B4791A]">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          {kpisQuery.isLoading ? (
            <Skeleton className="my-2 h-8 w-28" />
          ) : (
            <div className="vbs-tabular my-2 text-[25px] font-bold text-vbs-text">
              {formatCompactVnd(report?.avgCostPerTrainingHourVnd ?? 0)}
            </div>
          )}
          <div className="vbs-tabular text-[11.5px] font-medium text-vbs-muted">
            {formatCompactVnd(report?.avgCostPerQualifiedLearnerVnd ?? 0)} / HV đạt chuẩn
          </div>
        </article>

        {/* KPI 4: Hài lòng sau đào tạo /5.0 */}
        <article className="vbs-card flex flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-vbs-muted">
              Hài lòng sau đào tạo
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-accent-50 text-accent">
              <Star className="h-4 w-4" />
            </span>
          </div>
          {kpisQuery.isLoading ? (
            <Skeleton className="my-2 h-8 w-24" />
          ) : (
            <div className="vbs-tabular my-2 text-[26px] font-bold text-vbs-text">
              {formatNumberVN(report?.postTrainingSatisfactionScore ?? 0, 2)} / 5,0
            </div>
          )}
          <div
            className={cn(
              'text-[11.5px] font-semibold',
              satisfactionMetTarget ? 'text-success' : 'text-vbs-muted'
            )}
          >
            Chỉ tiêu ≥ {formatNumberVN(report?.targetSatisfactionScore ?? 4.5, 1)} (
            {formatNumberVN(report?.totalFeedbackResponses ?? 0, 0)} phiếu ẩn danh)
          </div>
        </article>

        {/* KPI 5: Tỷ lệ hoàn thành sát hạch ATLĐ bắt buộc */}
        <article className="vbs-card flex flex-col justify-between p-4 sm:col-span-2 lg:col-span-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-vbs-muted">
              Hoàn thành sát hạch ATLĐ
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand">
              <HardHat className="h-4 w-4" />
            </span>
          </div>
          {kpisQuery.isLoading ? (
            <Skeleton className="my-2 h-8 w-24" />
          ) : (
            <div className="vbs-tabular my-2 text-[26px] font-bold text-vbs-text">
              {formatPercentVN(report?.mandatorySafetyCompletionRatePct ?? 0, 1)}
            </div>
          )}
          <div className="vbs-tabular text-[11.5px] font-medium text-vbs-muted">
            {formatNumberVN(report?.mandatorySafetyCompleted ?? 0, 0)} /{' '}
            {formatNumberVN(report?.mandatorySafetyTotalAssigned ?? 0, 0)} lượt bắt buộc
          </div>
        </article>
      </section>

      {/* Hàng chính: Biểu đồ SVG xu hướng tháng (7/12) + Phân tích ROI đào tạo (5/12) */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="vbs-card p-5 lg:col-span-7">
          <div className="mb-3">
            <h2 className="text-[16px] font-bold text-vbs-text">
              Xu hướng Tích lũy Giờ học &amp; Học viên Hoàn thành theo Tháng
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Diễn biến sản lượng đào tạo và cấp chứng chỉ điện tử qua các tháng trong năm {year}
            </p>
          </div>

          <MonthlyKpiTrendSvgChart
            points={report?.monthlyKpiTrends ?? []}
            loading={kpisQuery.isLoading}
          />
        </div>

        {/* Khối Phân tích ROI Đào tạo & Hiệu quả Chi phí */}
        <div className="vbs-card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-vbs-text">
                  Phân tích Chi phí vs Kết quả (ROI Đào tạo)
                </h2>
                <p className="text-[12px] text-vbs-muted">
                  Đối chiếu tổng chi phí đầu tư với tiết kiệm chuyển đổi số E-Learning
                </p>
              </div>
              {roi ? (
                <Badge variant={roi.roiPct >= 0 ? 'success' : 'warning'}>
                  <TrendingUp className="h-3.5 w-3.5" />
                  ROI {roi.roiPct >= 0 ? '+' : ''}
                  {formatPercentVN(roi.roiPct, 1)}
                </Badge>
              ) : null}
            </div>

            {kpisQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !roi ? (
              <div className="py-10 text-center text-[13px] text-vbs-muted">
                Chưa có dữ liệu ước tính ROI đào tạo cho kỳ này.
              </div>
            ) : (
              <div className="divide-y divide-vbs-border text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-vbs-muted">Tổng kinh phí đầu tư thực tế</span>
                  <strong className="vbs-tabular text-vbs-text">
                    {formatCurrencyVN(roi.totalInvestmentVnd)}
                  </strong>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-vbs-muted">
                    Giá trị quy đổi &amp; tiết kiệm ước tính
                  </span>
                  <strong className="vbs-tabular text-brand">
                    {formatCurrencyVN(roi.estimatedSavingsAndValueVnd)}
                  </strong>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-vbs-muted">
                    Tiết kiệm nhờ E-Learning / Blended
                  </span>
                  <strong className="vbs-tabular text-success">
                    {formatCompactVnd(roi.onlineDeliverySavingsVnd)}
                  </strong>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-vbs-muted">Lợi ích ròng (Net Benefit)</span>
                  <strong
                    className={cn(
                      'vbs-tabular font-bold',
                      roi.netBenefitVnd >= 0 ? 'text-success' : 'text-danger'
                    )}
                  >
                    {roi.netBenefitVnd >= 0 ? '+' : ''}
                    {formatCurrencyVN(roi.netBenefitVnd)}
                  </strong>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-vbs-muted">
                    Gia tăng tỷ lệ nhân sự đạt chuẩn
                  </span>
                  <strong className="vbs-tabular text-accent">
                    +{formatPercentVN(roi.qualifiedStaffRateDeltaPct, 1)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {roi?.methodologyNoteVn ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-vbs-sm border border-brand/20 bg-brand-50/70 p-3 text-[12px] text-vbs-text">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <span>{roi.methodologyNoteVn}</span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Tỷ lệ sẵn sàng năng lực theo nhóm chức danh */}
      <section className="vbs-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-bold text-vbs-text">
              Tỷ lệ Sẵn sàng Năng lực theo Nhóm Chức danh Chủ chốt TKV
            </h2>
            <p className="text-[12px] text-vbs-muted">
              Đối chiếu hồ sơ đào tạo &amp; chứng chỉ thực tế của đội ngũ nhân sự với Khung năng lực chuẩn VBS
            </p>
          </div>
          <Badge variant="brand">
            {formatNumberVN((report?.positionReadinessBreakdown ?? []).length, 0)} nhóm chức danh
          </Badge>
        </div>

        <PositionReadinessChart
          items={report?.positionReadinessBreakdown}
          loading={kpisQuery.isLoading}
        />
      </section>
    </div>
  );
}
