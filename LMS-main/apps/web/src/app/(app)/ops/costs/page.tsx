'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  BookOpen,
  Download,
  GraduationCap,
  Layers,
  List,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  COST_CATEGORIES,
  PLAN_QUARTERS,
  PLAN_QUARTER_LABELS_VN,
  type CostCategory,
  type CreateClassCostDto,
  type PlanQuarter,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  extractOpsError,
} from '@/components/ops/OpsUi';
import {
  COST_CATEGORY_DISPLAY_LABELS_VN,
  CostBreakdownDonut,
  CostCategoryBadge,
  CostFormModal,
  formatVndCompact,
  formatVndFull,
} from '@/components/planning';

interface AggregatedClassCostRow {
  classId: string;
  classCode: string;
  className: string;
  hostOrgName: string | null;
  instructorAmount: number;
  materialAmount: number;
  venueAmount: number;
  totalAmount: number;
  itemCount: number;
}

function TrainingCostsPageContent() {
  const queryClient = useQueryClient();
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>(currentYear);
  const [quarterFilter, setQuarterFilter] = useState<PlanQuarter | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CostCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [tableView, setTableView] = useState<'by-class' | 'ledger'>('by-class');

  const [costModalOpen, setCostModalOpen] = useState<boolean>(false);
  const [preselectedClassId, setPreselectedClassId] = useState<string>('');

  // 1. Tải thống kê & danh sách chi phí đào tạo
  const costsQuery = useQuery({
    queryKey: ['ops-planning-costs', selectedYear, quarterFilter],
    queryFn: () =>
      apiClient.planning.listTrainingCosts({
        year: selectedYear === 'ALL' ? undefined : selectedYear,
        quarter: quarterFilter === 'ALL' ? undefined : quarterFilter,
        limit: 200,
      }),
  });

  // 2. Danh sách lớp học phục vụ Modal nhập chi phí
  const classesQuery = useQuery({
    queryKey: ['ops-planning-classes-for-cost'],
    queryFn: () => apiClient.classes.list({ page: 1, limit: 200 }),
    retry: false,
  });

  const summary = costsQuery.data?.data ?? null;
  const classes = useMemo(() => classesQuery.data?.data ?? [], [classesQuery.data?.data]);
  const rawItems = useMemo(() => summary?.items ?? [], [summary?.items]);

  // Lọc khoản chi chi tiết
  const filteredItems = useMemo(() => {
    return rawItems.filter((item) => {
      if (categoryFilter !== 'ALL' && item.costCategory !== categoryFilter) return false;
      if (searchQuery.trim()) {
        return (
          matchesSearchVN(item.classCode, searchQuery) ||
          matchesSearchVN(item.className, searchQuery) ||
          matchesSearchVN(item.courseTitle, searchQuery) ||
          matchesSearchVN(item.hostOrgName, searchQuery) ||
          matchesSearchVN(item.note, searchQuery)
        );
      }
      return true;
    });
  }, [rawItems, categoryFilter, searchQuery]);

  // Tổng hợp chi phí gộp theo từng Lớp học (khớp mẫu chi-phi-dao-tao.html)
  const aggregatedByClass = useMemo<AggregatedClassCostRow[]>(() => {
    const map = new Map<string, AggregatedClassCostRow>();
    for (const item of filteredItems) {
      const existing = map.get(item.classId) ?? {
        classId: item.classId,
        classCode: item.classCode ?? item.classId,
        className: item.className ?? item.courseTitle ?? 'Lớp học đào tạo',
        hostOrgName: item.hostOrgName ?? null,
        instructorAmount: 0,
        materialAmount: 0,
        venueAmount: 0,
        totalAmount: 0,
        itemCount: 0,
      };
      if (item.costCategory === 'INSTRUCTOR') {
        existing.instructorAmount += item.amount;
      } else if (item.costCategory === 'MATERIAL_EQUIP') {
        existing.materialAmount += item.amount;
      } else {
        existing.venueAmount += item.amount;
      }
      existing.totalAmount += item.amount;
      existing.itemCount += 1;
      map.set(item.classId, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [filteredItems]);

  // Tính nhanh số liệu 3 nhóm khoản mục từ summary.byCategory
  const categoryStats = useMemo(() => {
    const byCat = summary?.byCategory ?? [];
    const getCat = (cat: CostCategory) =>
      byCat.find((c) => c.costCategory === cat) ?? {
        costCategory: cat,
        label: COST_CATEGORY_DISPLAY_LABELS_VN[cat],
        amount: rawItems
          .filter((i) => i.costCategory === cat)
          .reduce((s, i) => s + i.amount, 0),
        percentage: 0,
        itemCount: rawItems.filter((i) => i.costCategory === cat).length,
      };

    const inst = getCat('INSTRUCTOR');
    const mat = getCat('MATERIAL_EQUIP');
    const venue = getCat('VENUE_OTHER');
    return { inst, mat, venue };
  }, [summary?.byCategory, rawItems]);

  // Mutation: Ghi nhận khoản chi đào tạo mới
  const createCostMutation = useMutation({
    mutationFn: (payload: CreateClassCostDto) => apiClient.planning.createTrainingCost(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-costs'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      toast.success(
        'Đã ghi nhận khoản chi đào tạo',
        `${COST_CATEGORY_DISPLAY_LABELS_VN[res.data.costCategory]}: ${formatVndFull(
          res.data.amount
        )}.`
      );
      setCostModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể ghi nhận khoản chi đào tạo.');
      toast.error('Lưu chi phí thất bại', info.message);
    },
  });

  // Xuất tệp CSV nội bộ (0 CDN ngoài, chuẩn UTF-8 BOM cho Excel Tiếng Việt)
  const handleExportCsv = () => {
    if (filteredItems.length === 0) {
      toast.warning('Không có dữ liệu để xuất', 'Chưa có chứng từ chi phí nào trong bộ lọc hiện tại.');
      return;
    }
    const headers = [
      'Mã lớp',
      'Tên lớp học',
      'Đơn vị',
      'Khoản mục chi phí',
      'Số tiền (VNĐ)',
      'Ngày ghi nhận',
      'Diễn giải',
    ];
    const escapeCsv = (val: string | number | null | undefined) => {
      const str = val === null || val === undefined ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = filteredItems.map((it) =>
      [
        escapeCsv(it.classCode ?? it.classId),
        escapeCsv(it.className ?? it.courseTitle ?? ''),
        escapeCsv(it.hostOrgName ?? ''),
        escapeCsv(COST_CATEGORY_DISPLAY_LABELS_VN[it.costCategory]),
        it.amount,
        escapeCsv(formatDateVN(it.recordedAt)),
        escapeCsv(it.note ?? ''),
      ].join(',')
    );
    const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chi-phi-dao-tao-vbs-${selectedYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Đã xuất báo cáo chi phí CSV', `Tệp gồm ${filteredItems.length} dòng khoản chi.`);
  };

  const totalActualCost = summary?.totalActualCost ?? 0;
  const totalBudgetRef = summary?.totalAnnualBudget || summary?.totalAllocatedBudget || 0;
  const disbursementPct =
    summary?.disbursementRatePct ??
    (totalBudgetRef > 0 ? (totalActualCost / totalBudgetRef) * 100 : 0);

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Kế hoạch & Ngân sách' }, { label: 'Chi phí đào tạo' }]} />

      <OpsPageHeader
        title="Quản lý & Thống kê Chi phí Đào tạo"
        subtitle="Theo dõi quyết toán chi phí đào tạo theo lớp học và 3 nhóm khoản mục: Thù lao giảng viên, Học liệu & thiết bị, Hội trường & tổ chức."
        badge={<Badge variant="brand">FR-PLN-05 · Tiền tệ VNĐ</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => void costsQuery.refetch()}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${costsQuery.isFetching ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="vbs-btn vbs-btn-secondary"
            >
              <Download className="h-4 w-4" />
              Xuất báo cáo CSV
            </button>

            <button
              type="button"
              onClick={() => {
                setPreselectedClassId('');
                setCostModalOpen(true);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Nhập chi phí lớp học
            </button>
          </>
        }
      />

      {costsQuery.isError ? (
        <OpsErrorBanner
          error={costsQuery.error}
          onRetry={() => void costsQuery.refetch()}
          title="Không thể tải thống kê chi phí đào tạo"
        />
      ) : null}

      {/* 4 Thẻ KPI Tài chính Đào tạo */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng chi phí thực tế"
          value={formatVndCompact(totalActualCost)}
          subtitle={`${formatNumberVN(disbursementPct, 1)}% ngân sách kế hoạch`}
          tone="brand"
          icon={<Wallet className="h-5 w-5" />}
          loading={costsQuery.isLoading}
        />
        <OpsKpiCard
          label="Thù lao giảng viên"
          value={formatVndCompact(categoryStats.inst.amount)}
          subtitle={`Chiếm ${formatNumberVN(categoryStats.inst.percentage, 1)}% tổng thực chi`}
          tone="brand"
          icon={<GraduationCap className="h-5 w-5" />}
          loading={costsQuery.isLoading}
        />
        <OpsKpiCard
          label="Học liệu, TB & Hội trường"
          value={formatVndCompact(categoryStats.mat.amount + categoryStats.venue.amount)}
          subtitle={`Còn lại: ${formatVndCompact(summary?.remainingBudget ?? 0)}`}
          tone="amber"
          icon={<BookOpen className="h-5 w-5" />}
          loading={costsQuery.isLoading}
        />
        <OpsKpiCard
          label="Chi phí bình quân / Học viên"
          value={formatVndFull(summary?.avgCostPerLearner ?? 0)}
          subtitle={`${formatVndFull(summary?.avgCostPerTrainingHour ?? 0)} / giờ đào tạo`}
          tone="green"
          icon={<TrendingDown className="h-5 w-5" />}
          loading={costsQuery.isLoading}
        />
      </section>

      {/* Thanh công cụ lọc Năm, Quý, Nhóm chi phí & Chuyển góc nhìn */}
      <section className="vbs-card mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[230px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã lớp, tên lớp, đơn vị, diễn giải..."
              className="vbs-input pl-9"
            />
          </div>

          <select
            aria-label="Chọn năm tài chính"
            value={String(selectedYear)}
            onChange={(e) =>
              setSelectedYear(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="vbs-input w-auto min-w-[130px]"
          >
            <option value="ALL">Tất cả năm</option>
            {[currentYear + 1, currentYear, currentYear - 1].map((yr) => (
              <option key={yr} value={yr}>
                Năm {yr}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo Quý"
            value={quarterFilter}
            onChange={(e) => setQuarterFilter(e.target.value as PlanQuarter | 'ALL')}
            className="vbs-input w-auto min-w-[130px]"
          >
            <option value="ALL">Cả năm</option>
            {PLAN_QUARTERS.map((q) => (
              <option key={q} value={q}>
                {PLAN_QUARTER_LABELS_VN[q]}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo nhóm chi phí"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as CostCategory | 'ALL')}
            className="vbs-input w-auto min-w-[185px]"
          >
            <option value="ALL">Mọi khoản mục chi phí</option>
            {COST_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {COST_CATEGORY_DISPLAY_LABELS_VN[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex rounded-[9px] border border-vbs-border bg-vbs-surface2 p-1">
          <button
            type="button"
            onClick={() => setTableView('by-class')}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
              tableView === 'by-class'
                ? 'bg-brand text-white'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Tổng hợp theo lớp
          </button>
          <button
            type="button"
            onClick={() => setTableView('ledger')}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
              tableView === 'ledger'
                ? 'bg-brand text-white'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Sổ chi tiết ({filteredItems.length})
          </button>
        </div>
      </section>

      {/* Bố cục 2 cột: Bảng chi phí (8/12) + Cơ cấu chi phí SVG Donut (4/12) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <section className="vbs-card overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between border-b border-vbs-border px-5 py-4">
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                {tableView === 'by-class'
                  ? 'Bảng tổng hợp chi phí đào tạo theo lớp học'
                  : 'Sổ chi tiết chứng từ chi phí đào tạo'}
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Số liệu định dạng chuẩn tiền tệ Việt Nam (VNĐ).
              </p>
            </div>
          </div>

          {costsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Banknote className="h-6 w-6" />}
                title="Chưa có khoản chi đào tạo nào trong phạm vi lọc"
                description="Bấm 'Nhập chi phí lớp học' để hạch toán thù lao giảng viên, chi phí học liệu/thiết bị hoặc hội trường tổ chức."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setPreselectedClassId('');
                      setCostModalOpen(true);
                    }}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Nhập khoản chi đầu tiên
                  </button>
                }
              />
            </div>
          ) : tableView === 'by-class' ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-2.5">Lớp học đào tạo</th>
                    <th className="px-3 py-2.5 text-right">Thù lao GV</th>
                    <th className="px-3 py-2.5 text-right">Học liệu / TB</th>
                    <th className="px-3 py-2.5 text-right">Hội trường / TC</th>
                    <th className="px-4 py-2.5 text-right">Tổng cộng</th>
                    <th className="px-3 py-2.5 text-right">Thêm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {aggregatedByClass.map((row) => (
                    <tr key={row.classId} className="hover:bg-brand-50/35">
                      <td className="px-4 py-3">
                        <div className="font-bold text-vbs-text">{row.className}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-vbs-faint">
                          <span className="font-mono font-semibold text-brand">
                            {row.classCode}
                          </span>
                          {row.hostOrgName ? <span>· {row.hostOrgName}</span> : null}
                          <span>· {formatNumberVN(row.itemCount, 0)} khoản</span>
                        </div>
                      </td>
                      <td className="vbs-tabular px-3 py-3 text-right text-vbs-text">
                        {formatVndFull(row.instructorAmount)}
                      </td>
                      <td className="vbs-tabular px-3 py-3 text-right text-vbs-text">
                        {formatVndFull(row.materialAmount)}
                      </td>
                      <td className="vbs-tabular px-3 py-3 text-right text-vbs-text">
                        {formatVndFull(row.venueAmount)}
                      </td>
                      <td className="vbs-tabular px-4 py-3 text-right font-bold text-brand">
                        {formatVndFull(row.totalAmount)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setPreselectedClassId(row.classId);
                            setCostModalOpen(true);
                          }}
                          title="Ghi thêm khoản chi cho lớp này"
                          className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-white px-2 py-1 text-[12px] font-semibold text-vbs-text hover:border-brand hover:text-brand"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Chi
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-2.5">Ngày ghi nhận</th>
                    <th className="px-4 py-2.5">Lớp học &amp; Đơn vị</th>
                    <th className="px-3 py-2.5">Khoản mục</th>
                    <th className="px-4 py-2.5">Diễn giải chứng từ</th>
                    <th className="px-4 py-2.5 text-right">Số tiền (VNĐ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-brand-50/35">
                      <td className="vbs-tabular whitespace-nowrap px-4 py-3 text-[12.5px] text-vbs-muted">
                        <div>{formatDateVN(item.recordedAt)}</div>
                        {item.recordedByName ? (
                          <div className="text-[11px] text-vbs-faint">{item.recordedByName}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-vbs-text">
                          {item.className ?? item.courseTitle ?? item.classId}
                        </div>
                        <div className="text-[11.5px] text-vbs-faint">
                          <span className="font-mono font-semibold text-brand">
                            {item.classCode ?? item.classId}
                          </span>
                          {item.hostOrgName ? ` · ${item.hostOrgName}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <CostCategoryBadge category={item.costCategory} />
                      </td>
                      <td className="max-w-[240px] px-4 py-3 text-[12.5px] text-vbs-muted">
                        {item.note || '—'}
                      </td>
                      <td className="vbs-tabular whitespace-nowrap px-4 py-3 text-right font-bold text-brand">
                        {formatVndFull(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Cột phải: Biểu đồ cơ cấu chi phí (kế thừa chi-phi-dao-tao.html, 0 CDN ngoài) */}
        <aside className="vbs-card p-5 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[16px] font-bold text-vbs-text">Cơ cấu chi phí</h2>
            <Badge variant="neutral">
              {selectedYear === 'ALL' ? 'Toàn kỳ' : `Năm ${selectedYear}`}
            </Badge>
          </div>

          <CostBreakdownDonut
            breakdown={summary?.byCategory ?? []}
            totalActualCost={totalActualCost}
          />

          <div className="mt-4 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 text-[12.5px]">
            <div className="flex items-center justify-between">
              <span className="text-vbs-muted">Dự toán ngân sách năm:</span>
              <strong className="vbs-tabular text-vbs-text">
                {formatVndFull(summary?.totalAnnualBudget ?? 0)}
              </strong>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-vbs-muted">Đã phân bổ theo Quý:</span>
              <strong className="vbs-tabular text-vbs-text">
                {formatVndFull(summary?.totalAllocatedBudget ?? 0)}
              </strong>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-vbs-muted">Dư địa ngân sách còn lại:</span>
              <strong className="vbs-tabular text-success">
                {formatVndFull(summary?.remainingBudget ?? 0)}
              </strong>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-[11.5px] text-vbs-muted">
                <span>Tiến độ giải ngân</span>
                <strong className="vbs-tabular text-brand">
                  {formatNumberVN(disbursementPct, 1)}%
                </strong>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${Math.min(100, Math.max(0, disbursementPct))}%` }}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>

      <CostFormModal
        open={costModalOpen}
        classes={classes}
        defaultClassId={preselectedClassId}
        submitting={createCostMutation.isPending}
        onClose={() => setCostModalOpen(false)}
        onSubmit={async (payload) => {
          await createCostMutation.mutateAsync(payload);
        }}
      />
    </div>
  );
}

export default function OpsTrainingCostsPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng Chi phí đào tạo chỉ dành cho CBQL, Quản trị & Lãnh đạo"
          description="Phân hệ Thống kê & Quyết toán chi phí đào tạo (FR-PLN-05) yêu cầu quyền PLAN_BUDGET và được ẩn đối với vai trò Giảng viên (GV) thuần túy."
        />
      }
    >
      <TrainingCostsPageContent />
    </PermissionGate>
  );
}
