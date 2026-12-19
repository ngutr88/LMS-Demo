'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  FilePlus2,
  Plus,
  RefreshCw,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  NEED_REQUEST_STATUSES,
  NEED_REQUEST_STATUS_LABELS_VN,
  NEED_SURVEY_STATUSES,
  NEED_SURVEY_STATUS_LABELS_VN,
  PLAN_QUARTERS,
  PLAN_QUARTER_LABELS_VN,
  type CreateNeedSurveyDto,
  type CreateTrainingNeedRequestDto,
  type DecideTrainingNeedRequestDto,
  type NeedRequestStatus,
  type NeedSurveyDto,
  type NeedSurveyStatus,
  type PlanQuarter,
  type SubmitNeedSurveyResponseDto,
  type TrainingNeedRequestDto,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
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
  CreateNeedRequestModal,
  CreateNeedSurveyModal,
  DecideNeedRequestModal,
  NeedRequestStatusBadge,
  NeedSurveyDetailModal,
  NeedSurveyQuestionTypeBadge,
  NeedSurveyStatusBadge,
  PlanQuarterBadge,
  RespondNeedSurveyModal,
  flattenOrgTreeOptions,
  formatVndFull,
} from '@/components/planning';

function NeedSurveysPageContent() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const defaultOrgId = user?.organization?.id ?? user?.orgId ?? '';

  const [activeTab, setActiveTab] = useState<'surveys' | 'requests'>('surveys');

  // Bộ lọc Tab (a): Đợt khảo sát
  const [surveyStatusFilter, setSurveyStatusFilter] = useState<NeedSurveyStatus | 'ALL'>('ALL');
  const [surveySearch, setSurveySearch] = useState<string>('');

  // Bộ lọc Tab (b): Đề xuất mở lớp
  const [reqStatusFilter, setReqStatusFilter] = useState<NeedRequestStatus | 'ALL'>('ALL');
  const [reqQuarterFilter, setReqQuarterFilter] = useState<PlanQuarter | 'ALL'>('ALL');
  const [reqSearch, setReqSearch] = useState<string>('');

  // Trạng thái Modals
  const [createSurveyOpen, setCreateSurveyOpen] = useState<boolean>(false);
  const [respondSurveyTarget, setRespondSurveyTarget] = useState<NeedSurveyDto | null>(null);
  const [detailSurveyTarget, setDetailSurveyTarget] = useState<NeedSurveyDto | null>(null);

  const [createReqOpen, setCreateReqOpen] = useState<boolean>(false);
  const [decideTarget, setDecideTarget] = useState<{
    request: TrainingNeedRequestDto;
    defaultDecision: 'APPROVED' | 'REJECTED';
  } | null>(null);

  // 1. Danh sách các đợt khảo sát nhu cầu 42+ đơn vị
  const surveysQuery = useQuery({
    queryKey: ['ops-planning-need-surveys'],
    queryFn: () => apiClient.planning.listNeedSurveys({ page: 1, limit: 100 }),
  });

  // 2. Danh sách đề xuất mở lớp phát sinh từ đơn vị
  const requestsQuery = useQuery({
    queryKey: ['ops-planning-need-requests'],
    queryFn: () => apiClient.planning.listNeedRequests({ page: 1, limit: 200 }),
  });

  // 3. Cây tổ chức TKV, Chương trình ĐT & Kế hoạch năm phục vụ biểu mẫu
  const orgsQuery = useQuery({
    queryKey: ['ops-planning-orgs-tree'],
    queryFn: () => apiClient.admin.getOrganizationsTree(),
    retry: false,
  });

  const programsQuery = useQuery({
    queryKey: ['ops-planning-programs-lookup'],
    queryFn: () => apiClient.planning.listPrograms({ page: 1, limit: 200 }),
    retry: false,
  });

  const annualPlansQuery = useQuery({
    queryKey: ['ops-planning-annual-plans'],
    queryFn: () => apiClient.planning.listAnnualPlans(),
    retry: false,
  });

  const surveys = useMemo(() => surveysQuery.data?.data ?? [], [surveysQuery.data?.data]);
  const requests = useMemo(() => requestsQuery.data?.data ?? [], [requestsQuery.data?.data]);
  const orgOptions = useMemo(
    () => flattenOrgTreeOptions(orgsQuery.data?.data),
    [orgsQuery.data?.data]
  );
  const programs = useMemo(() => programsQuery.data?.data ?? [], [programsQuery.data?.data]);
  const annualPlans = useMemo(
    () => annualPlansQuery.data?.data ?? [],
    [annualPlansQuery.data?.data]
  );

  const filteredSurveys = useMemo(() => {
    return surveys.filter((s) => {
      if (surveyStatusFilter !== 'ALL' && s.status !== surveyStatusFilter) return false;
      if (surveySearch.trim()) {
        return (
          matchesSearchVN(s.title, surveySearch) ||
          matchesSearchVN(s.description, surveySearch) ||
          matchesSearchVN(String(s.surveyYear ?? ''), surveySearch)
        );
      }
      return true;
    });
  }, [surveys, surveyStatusFilter, surveySearch]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (reqStatusFilter !== 'ALL' && r.status !== reqStatusFilter) return false;
      if (reqQuarterFilter !== 'ALL' && r.preferredQuarter !== reqQuarterFilter) return false;
      if (reqSearch.trim()) {
        return (
          matchesSearchVN(r.topicName, reqSearch) ||
          matchesSearchVN(r.orgName, reqSearch) ||
          matchesSearchVN(r.orgCode, reqSearch) ||
          matchesSearchVN(r.programName, reqSearch) ||
          matchesSearchVN(r.reason, reqSearch)
        );
      }
      return true;
    });
  }, [requests, reqStatusFilter, reqQuarterFilter, reqSearch]);

  // Tổng hợp KPI
  const kpiSummary = useMemo(() => {
    const openSurveys = surveys.filter((s) => s.status === 'OPEN');
    const latestSurvey = openSurveys[0] ?? surveys[0] ?? null;
    const pendingReqs = requests.filter((r) => r.status === 'PENDING').length;
    const approvedReqs = requests.filter((r) => r.status === 'APPROVED').length;
    const totalExpectedLearners = requests.reduce(
      (acc, r) => acc + (r.expectedLearners ?? 0),
      0
    );

    return {
      totalSurveys: surveys.length,
      openSurveysCount: openSurveys.length,
      latestSurvey,
      totalRequests: requests.length,
      pendingReqs,
      approvedReqs,
      totalExpectedLearners,
    };
  }, [surveys, requests]);

  // Mutation 1: Tạo đợt khảo sát nhu cầu
  const createSurveyMutation = useMutation({
    mutationFn: (payload: CreateNeedSurveyDto) => apiClient.planning.createNeedSurvey(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-surveys'] });
      toast.success(
        'Đã khởi tạo bộ khảo sát nhu cầu',
        `"${res.data.title}" (${formatNumberVN(res.data.questions.length, 0)} câu hỏi · Hạn ${formatDateVN(
          res.data.deadline
        )}).`
      );
      setCreateSurveyOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể phát hành đợt khảo sát nhu cầu.');
      toast.error('Tạo đợt khảo sát thất bại', info.message);
    },
  });

  // Mutation 2: Gửi phản hồi khảo sát từ đơn vị
  const respondSurveyMutation = useMutation({
    mutationFn: ({
      surveyId,
      payload,
    }: {
      surveyId: string;
      payload: SubmitNeedSurveyResponseDto;
    }) => apiClient.planning.respondNeedSurvey(surveyId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-surveys'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-requests'] });
      toast.success(
        'Đã ghi nhận phản hồi khảo sát đơn vị',
        `Đơn vị ${res.data.orgName ?? res.data.orgId} đã nộp phiếu thành công.`
      );
      setRespondSurveyTarget(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể gửi phản hồi phiếu khảo sát.');
      toast.error('Gửi phản hồi thất bại', info.message);
    },
  });

  // Mutation 3: Tạo đề xuất mở lớp phát sinh
  const createRequestMutation = useMutation({
    mutationFn: (payload: CreateTrainingNeedRequestDto) =>
      apiClient.planning.createNeedRequest(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-requests'] });
      toast.success(
        'Đã gửi đề xuất mở lớp phát sinh',
        `"${res.data.topicName}" (${formatNumberVN(res.data.expectedLearners, 0)} học viên · ${
          PLAN_QUARTER_LABELS_VN[res.data.preferredQuarter]
        }).`
      );
      setCreateReqOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể tạo đề xuất mở lớp mới.');
      toast.error('Gửi đề xuất thất bại', info.message);
    },
  });

  // Mutation 4: Xét duyệt / Từ chối đề xuất mở lớp
  const decideRequestMutation = useMutation({
    mutationFn: ({
      requestId,
      payload,
    }: {
      requestId: string;
      payload: DecideTrainingNeedRequestDto;
    }) => apiClient.planning.decideNeedRequest(requestId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-need-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-annual-plans'] });
      toast.success(
        res.data.status === 'APPROVED'
          ? 'Đã phê duyệt đề xuất mở lớp'
          : 'Đã từ chối đề xuất mở lớp',
        `"${res.data.topicName}" (${res.data.orgName ?? 'Đơn vị thành viên'}).`
      );
      setDecideTarget(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể lưu quyết định xét duyệt đề xuất.');
      toast.error('Xét duyệt thất bại', info.message);
    },
  });

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Kế hoạch & Ngân sách' }, { label: 'Khảo sát nhu cầu' }]} />

      <OpsPageHeader
        title="Khảo sát Nhu cầu Đào tạo & Đề xuất Mở lớp (42+ Đơn vị)"
        subtitle="Phát hành phiếu khảo sát định kỳ tới 42+ đơn vị thành viên TKV và thẩm định các đề xuất mở lớp phát sinh theo từng Quý."
        badge={<Badge variant="brand">FR-PLN-03 · CBQL / AD / LĐ</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void surveysQuery.refetch();
                void requestsQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  surveysQuery.isFetching || requestsQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('requests');
                setCreateReqOpen(true);
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <FilePlus2 className="h-4 w-4" />
              Đề xuất mở lớp
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('surveys');
                setCreateSurveyOpen(true);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Tạo đợt khảo sát mới
            </button>
          </>
        }
      />

      {surveysQuery.isError ? (
        <OpsErrorBanner
          error={surveysQuery.error}
          onRetry={() => void surveysQuery.refetch()}
          title="Không thể tải danh sách bộ khảo sát nhu cầu"
        />
      ) : null}

      {requestsQuery.isError ? (
        <OpsErrorBanner
          error={requestsQuery.error}
          onRetry={() => void requestsQuery.refetch()}
          title="Không thể tải danh sách đề xuất mở lớp phát sinh"
        />
      ) : null}

      {/* 4 Thẻ KPI */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Đợt khảo sát nhu cầu"
          value={kpiSummary.totalSurveys}
          subtitle={`${formatNumberVN(kpiSummary.openSurveysCount, 0)} đợt đang mở tiếp nhận`}
          tone="brand"
          icon={<ClipboardList className="h-5 w-5" />}
          loading={surveysQuery.isLoading}
        />
        <OpsKpiCard
          label="Tiến độ đơn vị phản hồi"
          value={
            kpiSummary.latestSurvey
              ? `${formatNumberVN(kpiSummary.latestSurvey.respondedOrgCount, 0)}/${formatNumberVN(
                  kpiSummary.latestSurvey.targetOrgCount,
                  0
                )}`
              : '0/42'
          }
          subtitle={
            kpiSummary.latestSurvey
              ? `Đạt ${formatNumberVN(kpiSummary.latestSurvey.responseRatePct, 1)}% đợt gần nhất`
              : 'Chưa phát hành đợt khảo sát'
          }
          tone="green"
          icon={<Building2 className="h-5 w-5" />}
          loading={surveysQuery.isLoading}
        />
        <OpsKpiCard
          label="Đề xuất chờ xét duyệt"
          value={kpiSummary.pendingReqs}
          subtitle={`Tổng ${formatNumberVN(kpiSummary.totalRequests, 0)} đề xuất từ các đơn vị`}
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
          loading={requestsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đã duyệt đưa vào KH"
          value={kpiSummary.approvedReqs}
          subtitle={`Quy mô ${formatNumberVN(kpiSummary.totalExpectedLearners, 0)} lượt học viên`}
          tone="green"
          icon={<ClipboardCheck className="h-5 w-5" />}
          loading={requestsQuery.isLoading}
        />
      </section>

      {/* Thanh 2 Tab chính: (a) Bộ khảo sát nhu cầu 42+ đơn vị | (b) Đề xuất mở lớp phát sinh */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân mục khảo sát nhu cầu đào tạo"
          className="inline-flex rounded-[10px] border border-vbs-border bg-vbs-surface p-1 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'surveys'}
            onClick={() => setActiveTab('surveys')}
            className={`inline-flex items-center gap-2 rounded-[8px] px-4 py-2 text-[13px] font-semibold transition-colors ${
              activeTab === 'surveys'
                ? 'bg-brand text-white shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Bộ khảo sát nhu cầu 42+ đơn vị
            <Badge variant={activeTab === 'surveys' ? 'accent' : 'neutral'}>
              {surveys.length}
            </Badge>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'requests'}
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-2 rounded-[8px] px-4 py-2 text-[13px] font-semibold transition-colors ${
              activeTab === 'requests'
                ? 'bg-brand text-white shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <FilePlus2 className="h-4 w-4" />
            Đề xuất mở lớp phát sinh
            <Badge
              variant={
                kpiSummary.pendingReqs > 0
                  ? 'warning'
                  : activeTab === 'requests'
                    ? 'accent'
                    : 'neutral'
              }
            >
              {requests.length}
            </Badge>
          </button>
        </div>
      </div>

      {activeTab === 'surveys' ? (
        /* ================= TAB A: BỘ KHẢO SÁT NHU CẦU 42+ ĐƠN VỊ ================= */
        <section className="space-y-4">
          {/* Thanh lọc */}
          <div className="vbs-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  value={surveySearch}
                  onChange={(e) => setSurveySearch(e.target.value)}
                  placeholder="Tìm tên đợt khảo sát, năm kế hoạch..."
                  className="vbs-input pl-9"
                />
              </div>

              <select
                aria-label="Lọc trạng thái đợt khảo sát"
                value={surveyStatusFilter}
                onChange={(e) => setSurveyStatusFilter(e.target.value as NeedSurveyStatus | 'ALL')}
                className="vbs-input w-auto min-w-[180px]"
              >
                <option value="ALL">Mọi trạng thái khảo sát</option>
                {NEED_SURVEY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {NEED_SURVEY_STATUS_LABELS_VN[st]}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setCreateSurveyOpen(true)}
              className="vbs-btn vbs-btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" />
              Phát hành khảo sát mới
            </button>
          </div>

          {surveysQuery.isLoading ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-56 w-full" />
            </div>
          ) : filteredSurveys.length === 0 ? (
            <div className="vbs-card p-6">
              <EmptyState
                icon={<ClipboardList className="h-6 w-6" />}
                title="Chưa có đợt khảo sát nhu cầu đào tạo phù hợp"
                description="Tạo bộ câu hỏi khảo sát nhu cầu để gửi tới 42+ đơn vị thành viên Tập đoàn TKV trước kỳ lập kế hoạch năm."
                action={
                  <button
                    type="button"
                    onClick={() => setCreateSurveyOpen(true)}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Tạo bộ khảo sát đầu tiên
                  </button>
                }
              />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredSurveys.map((sv) => {
                const pct = Math.min(100, Math.max(0, sv.responseRatePct ?? 0));
                return (
                  <article
                    key={sv.id}
                    className="vbs-card flex flex-col justify-between p-5 transition-shadow hover:shadow-vbs-lg"
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <NeedSurveyStatusBadge status={sv.status} />
                          {sv.surveyYear ? (
                            <Badge variant="brand">Năm KH {sv.surveyYear}</Badge>
                          ) : null}
                          {sv.hasMyOrgResponded ? (
                            <Badge variant="success">Đơn vị đã nộp phiếu</Badge>
                          ) : null}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-vbs-muted">
                          <Calendar className="h-3.5 w-3.5 text-vbs-faint" />
                          Hạn: <strong className="text-vbs-text">{formatDateVN(sv.deadline)}</strong>
                        </span>
                      </div>

                      <h2 className="mt-3 text-[16.5px] font-bold leading-snug text-vbs-text">
                        {sv.title}
                      </h2>
                      {sv.description ? (
                        <p className="mt-1 line-clamp-2 text-[13px] text-vbs-muted">
                          {sv.description}
                        </p>
                      ) : null}

                      {/* Tóm tắt câu hỏi mẫu */}
                      <div className="mt-3.5 space-y-1.5 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3">
                        <div className="flex items-center justify-between text-[12px] font-semibold text-vbs-muted">
                          <span>Bộ phiếu gồm {formatNumberVN(sv.questions.length, 0)} câu hỏi</span>
                          <span>Phát hành: {formatDateVN(sv.createdAt)}</span>
                        </div>
                        {sv.questions.slice(0, 2).map((q, qIdx) => (
                          <div
                            key={q.id}
                            className="flex items-center justify-between gap-2 text-[12.5px]"
                          >
                            <span className="truncate text-vbs-text">
                              {qIdx + 1}. {q.prompt}
                            </span>
                            <NeedSurveyQuestionTypeBadge type={q.type} />
                          </div>
                        ))}
                        {sv.questions.length > 2 ? (
                          <div className="text-[11.5px] font-medium text-brand">
                            + {sv.questions.length - 2} câu hỏi khác trong phiếu khảo sát
                          </div>
                        ) : null}
                      </div>

                      {/* Thanh tiến độ đơn vị phản hồi (giống khao-sat-nhu-cau.html) */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-[12.5px]">
                          <span className="text-vbs-muted">
                            Trạng thái phản hồi:{' '}
                            <strong className="vbs-tabular text-vbs-text">
                              {formatNumberVN(sv.respondedOrgCount, 0)} /{' '}
                              {formatNumberVN(sv.targetOrgCount, 0)} đơn vị
                            </strong>
                          </span>
                          <Badge variant={pct >= 75 ? 'success' : pct >= 40 ? 'brand' : 'warning'}>
                            {formatNumberVN(pct, 1)}%
                          </Badge>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                          <div
                            className="h-full rounded-full bg-brand transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-vbs-border pt-3.5">
                      <button
                        type="button"
                        onClick={() => setDetailSurveyTarget(sv)}
                        className="vbs-btn vbs-btn-secondary py-1.5 text-[12.5px]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Xem câu hỏi &amp; kết quả
                      </button>

                      {sv.status === 'OPEN' ? (
                        <button
                          type="button"
                          onClick={() => setRespondSurveyTarget(sv)}
                          className="vbs-btn vbs-btn-primary py-1.5 text-[12.5px]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Gửi phản hồi đơn vị
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* ================= TAB B: ĐỀ XUẤT MỞ LỚP PHÁT SINH TỪ ĐƠN VỊ ================= */
        <section className="vbs-card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-vbs-border p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[240px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  value={reqSearch}
                  onChange={(e) => setReqSearch(e.target.value)}
                  placeholder="Tìm chuyên đề, đơn vị đề xuất..."
                  className="vbs-input pl-9"
                />
              </div>

              <select
                aria-label="Lọc trạng thái đề xuất"
                value={reqStatusFilter}
                onChange={(e) => setReqStatusFilter(e.target.value as NeedRequestStatus | 'ALL')}
                className="vbs-input w-auto min-w-[170px]"
              >
                <option value="ALL">Mọi trạng thái duyệt</option>
                {NEED_REQUEST_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {NEED_REQUEST_STATUS_LABELS_VN[st]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc Quý mong muốn"
                value={reqQuarterFilter}
                onChange={(e) => setReqQuarterFilter(e.target.value as PlanQuarter | 'ALL')}
                className="vbs-input w-auto min-w-[140px]"
              >
                <option value="ALL">Tất cả các Quý</option>
                {PLAN_QUARTERS.map((q) => (
                  <option key={q} value={q}>
                    {PLAN_QUARTER_LABELS_VN[q]}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setCreateReqOpen(true)}
              className="vbs-btn vbs-btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" />
              Tạo đề xuất mở lớp
            </button>
          </div>

          {requestsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FilePlus2 className="h-6 w-6" />}
                title="Chưa có đề xuất mở lớp phát sinh khớp bộ lọc"
                description="Các công ty thành viên có thể gửi đề xuất mở lớp đột xuất theo nhu cầu sản xuất thực tế để Phòng Đào tạo VBS phê duyệt."
                action={
                  <button
                    type="button"
                    onClick={() => setCreateReqOpen(true)}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Tạo đề xuất mở lớp mới
                  </button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-2.5">Đơn vị đề xuất</th>
                    <th className="px-4 py-2.5">Chuyên đề / Chương trình</th>
                    <th className="px-4 py-2.5 text-center">Quy mô &amp; Quý</th>
                    <th className="px-4 py-2.5 text-right">Dự toán kinh phí</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right">Xét duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-brand-50/35">
                      <td className="px-4 py-3">
                        <div className="font-bold text-vbs-text">
                          {req.orgName || req.orgCode || 'Đơn vị thành viên TKV'}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-vbs-faint">
                          {req.orgCode ? `${req.orgCode} · ` : ''}
                          Ngày gửi: {formatDateVN(req.createdAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-bold text-brand">{req.topicName}</div>
                        {req.programName ? (
                          <div className="mt-0.5 text-[11.5px] text-vbs-muted">
                            CT: {req.programName}
                          </div>
                        ) : null}
                        {req.reason ? (
                          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-vbs-faint">
                            Lý do: {req.reason}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <div className="vbs-tabular font-bold text-vbs-text">
                          {formatNumberVN(req.expectedLearners, 0)} học viên
                        </div>
                        <div className="mt-1">
                          <PlanQuarterBadge quarter={req.preferredQuarter} />
                        </div>
                      </td>

                      <td className="vbs-tabular px-4 py-3 text-right font-semibold text-vbs-text">
                        {req.estimatedBudget ? formatVndFull(req.estimatedBudget) : '—'}
                      </td>

                      <td className="px-4 py-3">
                        <NeedRequestStatusBadge status={req.status} />
                        {req.decisionNote ? (
                          <div className="mt-1 line-clamp-1 max-w-[190px] text-[11px] text-vbs-muted">
                            {req.decisionNote}
                          </div>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {req.status === 'PENDING' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDecideTarget({ request: req, defaultDecision: 'APPROVED' })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-success/30 bg-success-50 px-2.5 py-1.5 text-[12px] font-semibold text-success transition-colors hover:bg-success hover:text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDecideTarget({ request: req, defaultDecision: 'REJECTED' })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-danger/30 bg-danger-50 px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Từ chối
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-vbs-faint">
                            {req.reviewedByName
                              ? `Người duyệt: ${req.reviewedByName}`
                              : req.reviewedAt
                                ? `Đã xử lý ${formatDateVN(req.reviewedAt)}`
                                : 'Đã hoàn tất thẩm định'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modals cho Tab Khảo sát & Đề xuất mở lớp */}
      <CreateNeedSurveyModal
        open={createSurveyOpen}
        orgOptions={orgOptions}
        submitting={createSurveyMutation.isPending}
        onClose={() => setCreateSurveyOpen(false)}
        onSubmit={async (payload) => {
          await createSurveyMutation.mutateAsync(payload);
        }}
      />

      <RespondNeedSurveyModal
        open={Boolean(respondSurveyTarget)}
        survey={respondSurveyTarget}
        orgOptions={orgOptions}
        programs={programs}
        defaultOrgId={defaultOrgId}
        submitting={respondSurveyMutation.isPending}
        onClose={() => setRespondSurveyTarget(null)}
        onSubmit={async (surveyId, payload) => {
          await respondSurveyMutation.mutateAsync({ surveyId, payload });
        }}
      />

      <NeedSurveyDetailModal
        open={Boolean(detailSurveyTarget)}
        survey={detailSurveyTarget}
        onClose={() => setDetailSurveyTarget(null)}
        onRespondClick={(sv) => setRespondSurveyTarget(sv)}
      />

      <CreateNeedRequestModal
        open={createReqOpen}
        orgOptions={orgOptions}
        programs={programs}
        defaultOrgId={defaultOrgId}
        submitting={createRequestMutation.isPending}
        onClose={() => setCreateReqOpen(false)}
        onSubmit={async (payload) => {
          await createRequestMutation.mutateAsync(payload);
        }}
      />

      <DecideNeedRequestModal
        open={Boolean(decideTarget)}
        request={decideTarget?.request ?? null}
        defaultDecision={decideTarget?.defaultDecision ?? 'APPROVED'}
        annualPlans={annualPlans}
        submitting={decideRequestMutation.isPending}
        onClose={() => setDecideTarget(null)}
        onSubmit={async (requestId, payload) => {
          await decideRequestMutation.mutateAsync({ requestId, payload });
        }}
      />
    </div>
  );
}

export default function OpsNeedSurveysPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng Khảo sát nhu cầu chỉ dành cho CBQL, Quản trị & Lãnh đạo"
          description="Phân hệ Khảo sát nhu cầu đào tạo 42+ đơn vị & Thẩm định đề xuất mở lớp (FR-PLN-03) yêu cầu quyền PLAN_BUDGET và được ẩn với Giảng viên (GV) thuần túy."
        />
      }
    >
      <NeedSurveysPageContent />
    </PermissionGate>
  );
}
