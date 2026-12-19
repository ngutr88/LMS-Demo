'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ANNUAL_PLAN_ITEM_STATUSES,
  ANNUAL_PLAN_ITEM_STATUS_LABELS_VN,
  PLAN_QUARTERS,
  PLAN_QUARTER_LABELS_VN,
  type AnnualPlanItemDto,
  type AnnualPlanItemStatus,
  type ApproveAnnualPlanDto,
  type CreateAnnualPlanDto,
  type DecideTrainingNeedRequestDto,
  type PlanQuarter,
  type TrainingNeedRequestDto,
  type UpsertAnnualPlanItemDto,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  getInitialsVN,
  matchesSearchVN,
} from '@lms/design-tokens';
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
  AnnualPlanItemModal,
  AnnualPlanItemStatusBadge,
  AnnualPlanStatusBadge,
  ApproveAnnualPlanModal,
  CreateAnnualPlanModal,
  DecideNeedRequestModal,
  PlanQuarterBadge,
  flattenOrgTreeOptions,
  formatVndCompact,
  formatVndFull,
} from '@/components/planning';

function AnnualPlansPageContent() {
  const queryClient = useQueryClient();

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [quarterFilter, setQuarterFilter] = useState<PlanQuarter | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<AnnualPlanItemStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [createPlanOpen, setCreatePlanOpen] = useState<boolean>(false);
  const [itemModalOpen, setItemModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<AnnualPlanItemDto | null>(null);
  const [approveModalState, setApproveModalState] = useState<{
    open: boolean;
    action: 'SUBMIT' | 'APPROVE' | 'REJECT';
  }>({ open: false, action: 'APPROVE' });
  const [quickDecideTarget, setQuickDecideTarget] = useState<TrainingNeedRequestDto | null>(null);

  // 1. Tải danh sách Kế hoạch đào tạo năm
  const plansQuery = useQuery({
    queryKey: ['ops-planning-annual-plans'],
    queryFn: () => apiClient.planning.listAnnualPlans(),
  });

  // 2. Danh sách chương trình đào tạo & cây đơn vị TKV
  const programsQuery = useQuery({
    queryKey: ['ops-planning-programs-lookup'],
    queryFn: () => apiClient.planning.listPrograms({ page: 1, limit: 200 }),
    retry: false,
  });

  const orgsQuery = useQuery({
    queryKey: ['ops-planning-orgs-tree'],
    queryFn: () => apiClient.admin.getOrganizationsTree(),
    retry: false,
  });

  // 3. Đề xuất nhu cầu chờ duyệt (hiển thị cột phải như ke-hoach-dao-tao.html)
  const pendingRequestsQuery = useQuery({
    queryKey: ['ops-planning-need-requests-pending'],
    queryFn: () => apiClient.planning.listNeedRequests({ status: 'PENDING', limit: 20 }),
    retry: false,
  });

  const plans = useMemo(() => plansQuery.data?.data ?? [], [plansQuery.data?.data]);
  const programs = useMemo(() => programsQuery.data?.data ?? [], [programsQuery.data?.data]);
  const orgOptions = useMemo(
    () => flattenOrgTreeOptions(orgsQuery.data?.data),
    [orgsQuery.data?.data]
  );
  const pendingRequests = useMemo(
    () => (pendingRequestsQuery.data?.data ?? []).filter((r) => r.status === 'PENDING'),
    [pendingRequestsQuery.data?.data]
  );

  // Chọn mặc định kế hoạch năm hiện tại / mới nhất
  useEffect(() => {
    if (plans.length === 0) return;
    if (!selectedPlanId || !plans.some((p) => p.id === selectedPlanId)) {
      const currentYear = new Date().getFullYear();
      const preferred =
        plans.find((p) => p.year === currentYear) ??
        [...plans].sort((a, b) => b.year - a.year)[0];
      if (preferred) {
        setSelectedPlanId(preferred.id);
      }
    }
  }, [plans, selectedPlanId]);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? null,
    [plans, selectedPlanId]
  );

  // Tính KPI tổng hợp của kế hoạch năm đang chọn
  const planKpis = useMemo(() => {
    if (!activePlan) {
      return {
        totalBudget: 0,
        allocatedBudget: 0,
        allocationPct: 0,
        actualCost: 0,
        disbursementPct: 0,
        plannedClasses: 0,
        actualClasses: 0,
        classExecutionPct: 0,
      };
    }

    const items = activePlan.items ?? [];
    const allocatedBudget =
      activePlan.allocatedBudgetTotal ??
      items.reduce((sum, it) => sum + (it.allocatedBudget ?? 0), 0);
    const actualCost =
      activePlan.actualCostTotal ?? items.reduce((sum, it) => sum + (it.actualCost ?? 0), 0);
    const plannedClasses =
      activePlan.totalPlannedClasses ??
      items.reduce((sum, it) => sum + (it.plannedClasses ?? 0), 0);
    const actualClasses =
      activePlan.totalActualClasses ??
      items.reduce((sum, it) => sum + (it.actualClasses ?? 0), 0);

    const allocationPct =
      activePlan.totalBudget > 0 ? (allocatedBudget / activePlan.totalBudget) * 100 : 0;
    const disbursementPct =
      activePlan.disbursementRatePct ??
      (activePlan.totalBudget > 0 ? (actualCost / activePlan.totalBudget) * 100 : 0);
    const classExecutionPct =
      plannedClasses > 0 ? (actualClasses / plannedClasses) * 100 : 0;

    return {
      totalBudget: activePlan.totalBudget,
      allocatedBudget,
      allocationPct,
      actualCost,
      disbursementPct,
      plannedClasses,
      actualClasses,
      classExecutionPct,
    };
  }, [activePlan]);

  // Tổng hợp theo 4 Quý Q1..Q4
  const quarterSummaries = useMemo(() => {
    const items = activePlan?.items ?? [];
    return PLAN_QUARTERS.map((q) => {
      const qItems = items.filter((it) => it.quarter === q);
      const planned = qItems.reduce((s, it) => s + (it.plannedClasses ?? 0), 0);
      const actual = qItems.reduce((s, it) => s + (it.actualClasses ?? 0), 0);
      const budget = qItems.reduce((s, it) => s + (it.allocatedBudget ?? 0), 0);
      return {
        quarter: q,
        label: PLAN_QUARTER_LABELS_VN[q],
        itemCount: qItems.length,
        plannedClasses: planned,
        actualClasses: actual,
        allocatedBudget: budget,
      };
    });
  }, [activePlan]);

  const filteredItems = useMemo(() => {
    const items = activePlan?.items ?? [];
    return items.filter((item) => {
      if (quarterFilter !== 'ALL' && item.quarter !== quarterFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        return (
          matchesSearchVN(item.programName, searchQuery) ||
          matchesSearchVN(item.programCode, searchQuery) ||
          matchesSearchVN(item.orgName, searchQuery) ||
          matchesSearchVN(item.note, searchQuery)
        );
      }
      return true;
    });
  }, [activePlan, quarterFilter, statusFilter, searchQuery]);

  // Mutations
  const createPlanMutation = useMutation({
    mutationFn: (payload: CreateAnnualPlanDto) => apiClient.planning.createAnnualPlan(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      setSelectedPlanId(res.data.id);
      toast.success(
        'Đã khởi tạo Kế hoạch đào tạo năm',
        `Năm ${res.data.year} · Ngân sách ${formatVndFull(res.data.totalBudget)}.`
      );
      setCreatePlanOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể khởi tạo kế hoạch đào tạo năm.');
      toast.error('Tạo kế hoạch năm thất bại', info.message);
    },
  });

  const addItemMutation = useMutation({
    mutationFn: ({
      planId,
      payload,
    }: {
      planId: string;
      payload: UpsertAnnualPlanItemDto;
    }) => apiClient.planning.addAnnualPlanItem(planId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      toast.success(
        editingItem ? 'Đã cập nhật dòng kế hoạch' : 'Đã thêm dòng kế hoạch Quý',
        `${PLAN_QUARTER_LABELS_VN[res.data.quarter]} · ${formatNumberVN(
          res.data.plannedClasses,
          0
        )} lớp · ${formatVndFull(res.data.allocatedBudget)}.`
      );
      setItemModalOpen(false);
      setEditingItem(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể lưu dòng kế hoạch Quý.');
      toast.error('Lưu dòng kế hoạch thất bại', info.message);
    },
  });

  const approvePlanMutation = useMutation({
    mutationFn: ({
      planId,
      payload,
    }: {
      planId: string;
      payload: ApproveAnnualPlanDto;
    }) => apiClient.planning.approveAnnualPlan(planId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      toast.success(
        res.data.status === 'APPROVED'
          ? 'Đã phê duyệt Kế hoạch đào tạo năm'
          : res.data.status === 'PENDING_APPROVAL'
            ? 'Đã trình phê duyệt Kế hoạch đào tạo năm'
            : 'Đã cập nhật trạng thái Kế hoạch năm',
        `Kế hoạch năm ${res.data.year} đã được ghi nhận.`
      );
      setApproveModalState((prev) => ({ ...prev, open: false }));
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể xử lý phê duyệt kế hoạch năm.');
      toast.error('Thao tác thất bại', info.message);
    },
  });

  const decideRequestMutation = useMutation({
    mutationFn: ({
      requestId,
      payload,
    }: {
      requestId: string;
      payload: DecideTrainingNeedRequestDto;
    }) => apiClient.planning.decideNeedRequest(requestId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-requests-pending'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      toast.success('Đã xử lý đề xuất nhu cầu', `"${res.data.topicName}" đã được cập nhật.`);
      setQuickDecideTarget(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể xét duyệt đề xuất nhu cầu.');
      toast.error('Xét duyệt thất bại', info.message);
    },
  });

  return (
    <div>
      <OpsBreadcrumb
        items={[{ label: 'Kế hoạch & Ngân sách' }, { label: 'Kế hoạch đào tạo năm' }]}
      />

      <OpsPageHeader
        title={
          activePlan
            ? `Kế hoạch Đào tạo Năm ${activePlan.year}`
            : 'Kế hoạch Đào tạo Năm theo Quý (Q1..Q4)'
        }
        subtitle={
          activePlan
            ? `${activePlan.title || `Phân bổ chỉ tiêu lớp học & ngân sách năm ${activePlan.year}`}${
                activePlan.approvedAt
                  ? ` · Phê duyệt ngày ${formatDateVN(activePlan.approvedAt)}`
                  : ''
              }`
            : 'Quản lý chỉ tiêu lớp học, lượt học viên và dự toán ngân sách đào tạo năm theo Quý Q1..Q4.'
        }
        badge={
          <div className="flex flex-wrap items-center gap-2">
            {activePlan ? <AnnualPlanStatusBadge status={activePlan.status} /> : null}
            <Badge variant="brand">FR-PLN-04</Badge>
          </div>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void plansQuery.refetch();
                void pendingRequestsQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${plansQuery.isFetching ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => setCreatePlanOpen(true)}
              className="vbs-btn vbs-btn-secondary"
            >
              <Calendar className="h-4 w-4" />
              Tạo kế hoạch năm
            </button>

            {activePlan ? (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setItemModalOpen(true);
                }}
                className="vbs-btn vbs-btn-secondary"
              >
                <Plus className="h-4 w-4" />
                Thêm dòng KH Quý
              </button>
            ) : null}

            {activePlan && activePlan.status !== 'APPROVED' ? (
              <button
                type="button"
                onClick={() =>
                  setApproveModalState({
                    open: true,
                    action: activePlan.status === 'DRAFT' ? 'SUBMIT' : 'APPROVE',
                  })
                }
                className="vbs-btn vbs-btn-primary"
              >
                {activePlan.status === 'DRAFT' ? (
                  <>
                    <Send className="h-4 w-4" />
                    Trình phê duyệt
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4" />
                    Phê duyệt kế hoạch
                  </>
                )}
              </button>
            ) : null}
          </>
        }
      />

      {plansQuery.isError ? (
        <OpsErrorBanner
          error={plansQuery.error}
          onRetry={() => void plansQuery.refetch()}
          title="Không thể tải danh sách Kế hoạch đào tạo năm"
        />
      ) : null}

      {/* Thanh chọn Năm kế hoạch & Trạng thái phê duyệt */}
      {plans.length > 0 ? (
        <section className="vbs-card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="annual-plan-select"
              className="text-[13px] font-bold text-vbs-text"
            >
              Kỳ kế hoạch năm:
            </label>
            <select
              id="annual-plan-select"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="vbs-input w-auto min-w-[270px]"
            >
              {[...plans]
                .sort((a, b) => b.year - a.year)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    Năm {p.year} — {p.title || `Kế hoạch đào tạo năm ${p.year}`}
                  </option>
                ))}
            </select>
          </div>

          {activePlan ? (
            <div className="flex flex-wrap items-center gap-2">
              {activePlan.status === 'PENDING_APPROVAL' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setApproveModalState({ open: true, action: 'APPROVE' })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-success/30 bg-success-50 px-3 py-1.5 text-[12.5px] font-semibold text-success hover:bg-success hover:text-white"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Phê duyệt ban hành
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproveModalState({ open: true, action: 'REJECT' })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger-50 px-3 py-1.5 text-[12.5px] font-semibold text-danger hover:bg-danger hover:text-white"
                  >
                    <XCircle className="h-4 w-4" />
                    Yêu cầu chỉnh sửa
                  </button>
                </>
              ) : activePlan.status === 'DRAFT' || activePlan.status === 'REJECTED' ? (
                <button
                  type="button"
                  onClick={() => setApproveModalState({ open: true, action: 'APPROVE' })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand/25 bg-brand-50 px-3 py-1.5 text-[12.5px] font-semibold text-brand hover:bg-brand hover:text-white"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Phê duyệt trực tiếp (LĐ / AD)
                </button>
              ) : (
                <span className="text-[12.5px] text-vbs-muted">
                  Người phê duyệt:{' '}
                  <strong className="text-vbs-text">
                    {activePlan.approvedByName || 'Lãnh đạo VBS–TKV'}
                  </strong>
                </span>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 4 Thẻ KPI Chiến lược (Ngân sách phân bổ, Tổng số lớp KH vs Thực tế, Giải ngân, Nhu cầu chờ duyệt) */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng ngân sách phân bổ"
          value={formatVndCompact(planKpis.allocatedBudget)}
          subtitle={`Hạn mức năm: ${formatVndCompact(planKpis.totalBudget)} (${formatNumberVN(
            planKpis.allocationPct,
            1
          )}%)`}
          tone="brand"
          icon={<Wallet className="h-5 w-5" />}
          loading={plansQuery.isLoading}
        />
        <OpsKpiCard
          label="Lớp kế hoạch vs Thực tế"
          value={`${formatNumberVN(planKpis.actualClasses, 0)} / ${formatNumberVN(
            planKpis.plannedClasses,
            0
          )}`}
          subtitle={`Đạt ${formatNumberVN(planKpis.classExecutionPct, 1)}% chỉ tiêu lớp năm`}
          tone="green"
          icon={<TrendingUp className="h-5 w-5" />}
          loading={plansQuery.isLoading}
        />
        <OpsKpiCard
          label="Thực chi lũy kế"
          value={formatVndCompact(planKpis.actualCost)}
          subtitle={`Giải ngân ${formatNumberVN(planKpis.disbursementPct, 1)}% tổng ngân sách`}
          tone="brand"
          icon={<ClipboardCheck className="h-5 w-5" />}
          loading={plansQuery.isLoading}
        />
        <OpsKpiCard
          label="Nhu cầu mở lớp chờ duyệt"
          value={pendingRequests.length}
          subtitle="Đề xuất phát sinh từ 42+ đơn vị"
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
          loading={pendingRequestsQuery.isLoading}
        />
      </section>

      {/* Thanh tổng quan 4 Quý Q1..Q4 (bấm để lọc nhanh theo Quý) */}
      {activePlan ? (
        <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quarterSummaries.map((qs) => {
            const selected = quarterFilter === qs.quarter;
            return (
              <button
                key={qs.quarter}
                type="button"
                onClick={() =>
                  setQuarterFilter((prev) => (prev === qs.quarter ? 'ALL' : qs.quarter))
                }
                className={`rounded-vbs border p-3.5 text-left transition-all ${
                  selected
                    ? 'border-brand bg-brand-50 shadow-sm'
                    : 'border-vbs-border bg-vbs-surface hover:border-brand/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <PlanQuarterBadge quarter={qs.quarter} />
                  <span className="vbs-tabular text-[11.5px] font-semibold text-vbs-muted">
                    {formatNumberVN(qs.itemCount, 0)} dòng KH
                  </span>
                </div>
                <div className="vbs-tabular mt-2 text-[15px] font-bold text-vbs-text">
                  {formatNumberVN(qs.actualClasses, 0)} / {formatNumberVN(qs.plannedClasses, 0)} lớp
                </div>
                <div className="vbs-tabular mt-0.5 text-[12px] text-brand">
                  Phân bổ: {formatVndFull(qs.allocatedBudget)}
                </div>
              </button>
            );
          })}
        </section>
      ) : null}

      {/* Bố cục 2 cột: Bảng dòng kế hoạch theo Quý (8/12) + Nhu cầu chờ duyệt (4/12) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Cột trái: Bảng dòng kế hoạch Q1..Q4 */}
        <section className="vbs-card overflow-hidden lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-vbs-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                Dòng kế hoạch đào tạo theo Quý (Q1..Q4)
              </h2>
              <p className="text-[12px] text-vbs-muted">
                Đối sánh chỉ tiêu lớp kế hoạch với số lớp thực tế đã mở và dự toán kinh phí phân bổ.
              </p>
            </div>

            {activePlan ? (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setItemModalOpen(true);
                }}
                className="vbs-btn vbs-btn-primary shrink-0 py-1.5 text-[12.5px]"
              >
                <Plus className="h-4 w-4" />
                Thêm dòng KH
              </button>
            ) : null}
          </div>

          {/* Bộ lọc */}
          <div className="flex flex-wrap items-center gap-2.5 border-b border-vbs-border bg-vbs-surface2 px-4 py-3">
            <div className="relative min-w-[210px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm chương trình, mã CT, đơn vị..."
                className="vbs-input h-9 pl-9 text-[12.5px]"
              />
            </div>

            <select
              aria-label="Lọc theo Quý"
              value={quarterFilter}
              onChange={(e) => setQuarterFilter(e.target.value as PlanQuarter | 'ALL')}
              className="vbs-input h-9 w-auto min-w-[130px] text-[12.5px]"
            >
              <option value="ALL">Tất cả Quý</option>
              {PLAN_QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {PLAN_QUARTER_LABELS_VN[q]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái dòng kế hoạch"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as AnnualPlanItemStatus | 'ALL')}
              className="vbs-input h-9 w-auto min-w-[155px] text-[12.5px]"
            >
              <option value="ALL">Mọi tiến độ</option>
              {ANNUAL_PLAN_ITEM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ANNUAL_PLAN_ITEM_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>
          </div>

          {plansQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : !activePlan ? (
            <div className="p-6">
              <EmptyState
                icon={<Calendar className="h-6 w-6" />}
                title="Chưa có Kế hoạch đào tạo năm"
                description="Khởi tạo Kế hoạch đào tạo năm mới để phân bổ chỉ tiêu lớp học và ngân sách theo từng Quý Q1..Q4."
                action={
                  <button
                    type="button"
                    onClick={() => setCreatePlanOpen(true)}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Khởi tạo kế hoạch năm
                  </button>
                }
              />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Calendar className="h-6 w-6" />}
                title={
                  activePlan.items.length === 0
                    ? 'Kế hoạch năm chưa có dòng phân bổ theo Quý'
                    : 'Không có dòng kế hoạch khớp điều kiện lọc'
                }
                description={
                  activePlan.items.length === 0
                    ? 'Bấm "Thêm dòng KH" để gắn chương trình đào tạo, chỉ tiêu lớp và kinh phí cho từng Quý Q1..Q4.'
                    : 'Thử bỏ lọc Quý / Tiến độ hoặc xóa từ khóa tìm kiếm.'
                }
                action={
                  activePlan.items.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(null);
                        setItemModalOpen(true);
                      }}
                      className="vbs-btn vbs-btn-primary"
                    >
                      <Plus className="h-4 w-4" />
                      Thêm dòng kế hoạch đầu tiên
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-2.5">Chương trình &amp; Đơn vị</th>
                    <th className="px-3 py-2.5 text-center">Quý</th>
                    <th className="px-3 py-2.5">Tiến độ lớp (TT/KH)</th>
                    <th className="px-4 py-2.5 text-right">Ngân sách phân bổ</th>
                    <th className="px-3 py-2.5">Trạng thái</th>
                    <th className="px-3 py-2.5 text-right">Sửa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {filteredItems.map((item) => {
                    const actualCls = item.actualClasses ?? 0;
                    const pct =
                      item.plannedClasses > 0
                        ? Math.min(100, Math.round((actualCls / item.plannedClasses) * 100))
                        : 0;
                    return (
                      <tr key={item.id} className="hover:bg-brand-50/35">
                        <td className="px-4 py-3">
                          <div className="font-bold text-vbs-text">
                            {item.programName || item.programCode || item.programId}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-vbs-faint">
                            {item.programCode ? (
                              <span className="font-mono font-semibold text-brand">
                                {item.programCode}
                              </span>
                            ) : null}
                            <span>· {item.orgName || 'Toàn Tập đoàn (42+ ĐV)'}</span>
                            {item.plannedLearners ? (
                              <span>· {formatNumberVN(item.plannedLearners, 0)} HV</span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-3 py-3 text-center">
                          <PlanQuarterBadge quarter={item.quarter} />
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-16 overflow-hidden rounded-full bg-[#E6ECF5]">
                              <div
                                className={`h-full rounded-full ${
                                  item.status === 'DELAYED' ? 'bg-accent' : 'bg-brand'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="vbs-tabular text-[12.5px] font-bold text-vbs-text">
                              {formatNumberVN(actualCls, 0)}/{formatNumberVN(item.plannedClasses, 0)}{' '}
                              lớp
                            </span>
                          </div>
                        </td>

                        <td className="vbs-tabular px-4 py-3 text-right">
                          <div className="font-bold text-vbs-text">
                            {formatVndFull(item.allocatedBudget)}
                          </div>
                          {item.actualCost !== undefined && item.actualCost > 0 ? (
                            <div className="text-[11px] text-vbs-muted">
                              Thực chi: {formatVndFull(item.actualCost)}
                            </div>
                          ) : null}
                        </td>

                        <td className="px-3 py-3">
                          <AnnualPlanItemStatusBadge status={item.status} />
                        </td>

                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setItemModalOpen(true);
                            }}
                            aria-label="Cập nhật dòng kế hoạch"
                            className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-white px-2.5 py-1 text-[12px] font-semibold text-vbs-text hover:border-brand hover:text-brand"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Cột phải: Đề xuất nhu cầu chờ duyệt (kế thừa ke-hoach-dao-tao.html) */}
        <aside className="vbs-card p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold text-vbs-text">Nhu cầu chờ duyệt</h2>
            <Badge variant={pendingRequests.length > 0 ? 'warning' : 'neutral'}>
              {pendingRequests.length}
            </Badge>
          </div>

          {pendingRequestsQuery.isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : pendingRequests.length === 0 ? (
            <div className="rounded-vbs border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-6 text-center text-[12.5px] text-vbs-muted">
              Không có đề xuất mở lớp nào đang chờ xét duyệt.
            </div>
          ) : (
            <div className="divide-y divide-vbs-border">
              {pendingRequests.slice(0, 6).map((req, idx) => (
                <div key={req.id} className="flex items-center justify-between gap-2.5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white ${
                        idx % 3 === 0
                          ? 'bg-brand'
                          : idx % 3 === 1
                            ? 'bg-accent'
                            : 'bg-success'
                      }`}
                    >
                      {getInitialsVN(req.orgName || req.topicName)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-vbs-text">
                        {req.orgName || req.orgCode || 'Đơn vị TKV'}
                      </div>
                      <div className="truncate text-[11.5px] text-vbs-muted">
                        {req.topicName} · {formatNumberVN(req.expectedLearners, 0)} HV (
                        {PLAN_QUARTER_LABELS_VN[req.preferredQuarter]})
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setQuickDecideTarget(req)}
                    className="shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-brand-700"
                  >
                    Duyệt
                  </button>
                </div>
              ))}
            </div>
          )}

          <Link
            href="/ops/need-surveys"
            className="vbs-btn vbs-btn-secondary mt-3 w-full text-[12.5px]"
          >
            Quản lý toàn bộ khảo sát &amp; nhu cầu
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </aside>
      </div>

      {/* Modals */}
      <CreateAnnualPlanModal
        open={createPlanOpen}
        existingYears={plans.map((p) => p.year)}
        submitting={createPlanMutation.isPending}
        onClose={() => setCreatePlanOpen(false)}
        onSubmit={async (payload) => {
          await createPlanMutation.mutateAsync(payload);
        }}
      />

      <AnnualPlanItemModal
        open={itemModalOpen}
        plan={activePlan}
        editingItem={editingItem}
        programs={programs}
        orgOptions={orgOptions}
        submitting={addItemMutation.isPending}
        onClose={() => {
          setItemModalOpen(false);
          setEditingItem(null);
        }}
        onSubmit={async (planId, payload) => {
          await addItemMutation.mutateAsync({ planId, payload });
        }}
      />

      <ApproveAnnualPlanModal
        open={approveModalState.open}
        plan={activePlan}
        defaultAction={approveModalState.action}
        submitting={approvePlanMutation.isPending}
        onClose={() => setApproveModalState((prev) => ({ ...prev, open: false }))}
        onSubmit={async (planId, payload) => {
          await approvePlanMutation.mutateAsync({ planId, payload });
        }}
      />

      <DecideNeedRequestModal
        open={Boolean(quickDecideTarget)}
        request={quickDecideTarget}
        defaultDecision="APPROVED"
        annualPlans={plans}
        submitting={decideRequestMutation.isPending}
        onClose={() => setQuickDecideTarget(null)}
        onSubmit={async (requestId, payload) => {
          await decideRequestMutation.mutateAsync({ requestId, payload });
        }}
      />
    </div>
  );
}

export default function OpsAnnualPlansPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng Kế hoạch đào tạo năm chỉ dành cho CBQL, Lãnh đạo & Quản trị"
          description="Phân hệ Kế hoạch đào tạo năm & Phân bổ ngân sách theo Quý (FR-PLN-04) yêu cầu quyền PLAN_BUDGET và được ẩn đối với vai trò Giảng viên (GV) thuần túy."
        />
      }
    >
      <AnnualPlansPageContent />
    </PermissionGate>
  );
}
