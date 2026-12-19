'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  COMPLETION_DECISIONS,
  COMPLETION_DECISION_LABELS_VN,
  COMPLETION_PROPOSALS,
  COMPLETION_PROPOSAL_LABELS_VN,
  type ApproveClassCompletionDto,
  type CompletionApprovalDecision,
  type CompletionDecision,
  type CompletionProposal,
  type CompletionReviewItemDto,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  ClassStatusBadge,
  DeliveryModeBadge,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  extractOpsError,
} from '@/components/ops/OpsUi';
import {
  CompletionDecisionBadge,
  CompletionProposalBadge,
  resolveVerifyPath,
} from '@/components/certificates-ops';

function inferDefaultApprovalDecision(item: CompletionReviewItemDto): CompletionApprovalDecision {
  if (item.finalDecision === 'APPROVED_PASS' || item.finalDecision === 'APPROVED_FAIL') {
    return item.finalDecision;
  }
  return item.systemProposal === 'FAIL' ? 'APPROVED_FAIL' : 'APPROVED_PASS';
}

function CompletionReviewsContent() {
  const queryClient = useQueryClient();

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [proposalFilter, setProposalFilter] = useState<CompletionProposal | 'ALL'>('ALL');
  const [decisionFilter, setDecisionFilter] = useState<CompletionDecision | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [recalculateApproved, setRecalculateApproved] = useState(false);

  // Trạng thái chọn tích nhiều học viên & quyết định từng dòng
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<Set<string>>(new Set());
  const [decisionOverrides, setDecisionOverrides] = useState<
    Record<string, CompletionApprovalDecision>
  >({});
  const [batchNote, setBatchNote] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [issueCertificates, setIssueCertificates] = useState<boolean>(true);

  // 1. Tải danh sách lớp học theo Data Scope (CBQL: T, AD: A)
  const classesQuery = useQuery({
    queryKey: ['ops-completion-classes'],
    queryFn: () => apiClient.listClasses({ page: 1, limit: 200 }),
  });

  const classes = useMemo(() => classesQuery.data?.data ?? [], [classesQuery.data?.data]);

  // Tự động chọn lớp đầu tiên (ưu tiên lớp IN_PROGRESS / COMPLETED có học viên)
  useEffect(() => {
    if (selectedClassId || classes.length === 0) return;
    const preferred =
      classes.find(
        (c) =>
          (c.status === 'IN_PROGRESS' || c.status === 'COMPLETED') &&
          (c.enrolledCount ?? c.activeCount ?? 0) > 0
      ) ??
      classes.find((c) => c.status === 'IN_PROGRESS' || c.status === 'COMPLETED') ??
      classes[0];
    if (preferred) {
      setSelectedClassId(preferred.id);
    }
  }, [classes, selectedClassId]);

  // 2. Tải danh sách mẫu chứng chỉ
  const templatesQuery = useQuery({
    queryKey: ['ops-certificate-templates'],
    queryFn: () => apiClient.listCertificateTemplates(),
  });

  const activeTemplates = useMemo(
    () => (templatesQuery.data?.data ?? []).filter((t) => t.isActive),
    [templatesQuery.data?.data]
  );

  // 3. Tải dữ liệu xét hoàn thành của lớp đang chọn
  const overviewQuery = useQuery({
    queryKey: ['ops-class-completion', selectedClassId],
    queryFn: () => apiClient.listClassCompletionReviews(selectedClassId),
    enabled: Boolean(selectedClassId),
  });

  const overview = overviewQuery.data?.data ?? null;

  // Khởi tạo mẫu chứng chỉ mặc định và trạng thái tự động cấp chứng chỉ khi đổi lớp
  useEffect(() => {
    if (!overview) return;
    setIssueCertificates(overview.hasCertificate !== false);
    if (overview.defaultTemplateId) {
      setSelectedTemplateId(overview.defaultTemplateId);
      return;
    }
    if (!selectedTemplateId && activeTemplates.length > 0) {
      const def = activeTemplates.find((t) => t.isDefault) ?? activeTemplates[0];
      if (def) setSelectedTemplateId(def.id);
    }
  }, [overview, activeTemplates, selectedTemplateId]);

  // Đặt lại danh sách chọn tích khi đổi sang lớp khác
  useEffect(() => {
    setSelectedEnrollmentIds(new Set());
    setDecisionOverrides({});
    setBatchNote('');
  }, [selectedClassId]);

  const items = useMemo(() => overview?.items ?? [], [overview?.items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (proposalFilter !== 'ALL' && item.systemProposal !== proposalFilter) return false;
      if (decisionFilter !== 'ALL' && item.finalDecision !== decisionFilter) return false;
      if (searchQuery.trim()) {
        return (
          matchesSearchVN(item.learnerFullName, searchQuery) ||
          matchesSearchVN(item.learnerEmployeeCode, searchQuery) ||
          matchesSearchVN(item.orgName, searchQuery) ||
          matchesSearchVN(item.positionName, searchQuery) ||
          matchesSearchVN(item.certCode, searchQuery)
        );
      }
      return true;
    });
  }, [items, proposalFilter, decisionFilter, searchQuery]);

  // Mutation: Chạy đối chiếu tiêu chí tự động
  const evaluateMutation = useMutation({
    mutationFn: () =>
      apiClient.evaluateClassCompletion(selectedClassId, {
        recalculateApproved,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['ops-class-completion', selectedClassId], res);
      const st = res.data.stats;
      toast.success(
        'Đã chạy đối chiếu tiêu chí tự động',
        `Đề xuất Đạt: ${formatNumberVN(st.proposedPassCount, 0)} · Cần xem xét: ${formatNumberVN(
          st.proposedReviewCount,
          0
        )} · Chưa đạt: ${formatNumberVN(st.proposedFailCount, 0)}.`
      );
      // Tự động tích chọn sẵn các học viên Đề xuất Đạt đang chờ duyệt để CBQL thao tác nhanh
      const autoPassPending = res.data.items.filter(
        (it) => it.systemProposal === 'PASS' && it.finalDecision === 'PENDING'
      );
      if (autoPassPending.length > 0) {
        const nextSet = new Set<string>();
        const nextOverrides: Record<string, CompletionApprovalDecision> = {};
        for (const it of autoPassPending) {
          nextSet.add(it.enrollmentId);
          nextOverrides[it.enrollmentId] = 'APPROVED_PASS';
        }
        setSelectedEnrollmentIds(nextSet);
        setDecisionOverrides((prev) => ({ ...prev, ...nextOverrides }));
      }
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể chạy đối chiếu tiêu chí hoàn thành.');
      toast.error('Đối chiếu tự động thất bại', info.message);
    },
  });

  // Mutation: Phê duyệt chính thức & tự động phát hành chứng chỉ VBS-YYYY-XXXX
  const approveMutation = useMutation({
    mutationFn: (payload: ApproveClassCompletionDto) =>
      apiClient.approveClassCompletion(selectedClassId, payload),
    onSuccess: (res) => {
      queryClient.setQueryData(
        ['ops-class-completion', selectedClassId],
        {
          success: true,
          data: res.data.overview,
        }
      );
      void queryClient.invalidateQueries({ queryKey: ['ops-certificates'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-certificate-templates'] });

      toast.success(
        'Phê duyệt xét hoàn thành thành công',
        `Duyệt Đạt: ${formatNumberVN(res.data.approvedPassCount, 0)} · Không đạt: ${formatNumberVN(
          res.data.approvedFailCount,
          0
        )} · Phát hành ${formatNumberVN(res.data.issuedCertificatesCount, 0)} chứng chỉ mới.`
      );
      setSelectedEnrollmentIds(new Set());
      setBatchNote('');
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể phê duyệt kết quả xét hoàn thành.');
      toast.error('Phê duyệt thất bại', info.message);
    },
  });

  const getEffectiveDecision = (item: CompletionReviewItemDto): CompletionApprovalDecision => {
    return decisionOverrides[item.enrollmentId] ?? inferDefaultApprovalDecision(item);
  };

  const handleToggleRow = (item: CompletionReviewItemDto, checked: boolean) => {
    setSelectedEnrollmentIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(item.enrollmentId);
      } else {
        next.delete(item.enrollmentId);
      }
      return next;
    });
    if (checked && !decisionOverrides[item.enrollmentId]) {
      setDecisionOverrides((prev) => ({
        ...prev,
        [item.enrollmentId]: inferDefaultApprovalDecision(item),
      }));
    }
  };

  const allVisibleSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedEnrollmentIds.has(item.enrollmentId));

  const handleToggleAllVisible = (checked: boolean) => {
    if (!checked) {
      setSelectedEnrollmentIds((prev) => {
        const next = new Set(prev);
        for (const item of filteredItems) {
          next.delete(item.enrollmentId);
        }
        return next;
      });
      return;
    }
    const nextOverrides: Record<string, CompletionApprovalDecision> = {};
    setSelectedEnrollmentIds((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) {
        next.add(item.enrollmentId);
        nextOverrides[item.enrollmentId] =
          decisionOverrides[item.enrollmentId] ?? inferDefaultApprovalDecision(item);
      }
      return next;
    });
    setDecisionOverrides((prev) => ({ ...prev, ...nextOverrides }));
  };

  const handleSelectProposedPassPending = () => {
    const candidates = items.filter(
      (it) => it.systemProposal === 'PASS' && it.finalDecision === 'PENDING'
    );
    if (candidates.length === 0) {
      toast.info(
        'Không có học viên Đề xuất Đạt chờ duyệt',
        'Tất cả học viên đủ điều kiện trong lớp đã được phê duyệt hoặc chưa chạy đối chiếu.'
      );
      return;
    }
    const nextSet = new Set<string>();
    const nextOverrides: Record<string, CompletionApprovalDecision> = {};
    for (const it of candidates) {
      nextSet.add(it.enrollmentId);
      nextOverrides[it.enrollmentId] = 'APPROVED_PASS';
    }
    setSelectedEnrollmentIds(nextSet);
    setDecisionOverrides((prev) => ({ ...prev, ...nextOverrides }));
  };

  const handleSetBatchDecisionForSelected = (decision: CompletionApprovalDecision) => {
    if (selectedEnrollmentIds.size === 0) return;
    setDecisionOverrides((prev) => {
      const next = { ...prev };
      selectedEnrollmentIds.forEach((enrollmentId) => {
        next[enrollmentId] = decision;
      });
      return next;
    });
  };

  const selectionSummary = useMemo(() => {
    let passCount = 0;
    let failCount = 0;
    for (const item of items) {
      if (!selectedEnrollmentIds.has(item.enrollmentId)) continue;
      const dec = decisionOverrides[item.enrollmentId] ?? inferDefaultApprovalDecision(item);
      if (dec === 'APPROVED_PASS') passCount += 1;
      else failCount += 1;
    }
    return {
      total: selectedEnrollmentIds.size,
      passCount,
      failCount,
    };
  }, [items, selectedEnrollmentIds, decisionOverrides]);

  const handleApproveSubmit = () => {
    if (!selectedClassId || selectedEnrollmentIds.size === 0) {
      toast.warning(
        'Chưa chọn học viên',
        'Vui lòng tích chọn ít nhất 1 học viên trong bảng để phê duyệt kết quả.'
      );
      return;
    }

    const trimmedNote = batchNote.trim();
    const decisions = items
      .filter((item) => selectedEnrollmentIds.has(item.enrollmentId))
      .map((item) => ({
        enrollmentId: item.enrollmentId,
        decision: getEffectiveDecision(item),
        note: trimmedNote ? trimmedNote : undefined,
      }));

    approveMutation.mutate({
      decisions,
      templateId: issueCertificates && selectedTemplateId ? selectedTemplateId : null,
      issueCertificates,
    });
  };

  const stats = overview?.stats;

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Xét hoàn thành khóa học' }]} />

      <OpsPageHeader
        title="Xét hoàn thành khóa học & Phê duyệt cấp chứng chỉ"
        subtitle="Đối chiếu tự động tiến độ học liệu, chuyên cần, bài kiểm tra, điểm thi cuối khóa và phê duyệt cấp chứng chỉ điện tử VBS-YYYY-XXXX."
        badge={<Badge variant="brand">Chỉ dành cho CBQL &amp; AD</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void classesQuery.refetch();
                if (selectedClassId) void overviewQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  classesQuery.isFetching || overviewQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Làm mới
            </button>

            <button
              type="button"
              disabled={!selectedClassId || evaluateMutation.isPending}
              onClick={() => evaluateMutation.mutate()}
              className="vbs-btn vbs-btn-accent"
            >
              <Sparkles
                className={`h-4 w-4 ${evaluateMutation.isPending ? 'animate-spin' : ''}`}
              />
              {evaluateMutation.isPending
                ? 'Đang đối chiếu tiêu chí…'
                : 'Chạy đối chiếu tiêu chí tự động'}
            </button>

            <Link href="/ops/certificates" className="vbs-btn vbs-btn-secondary">
              <Award className="h-4 w-4" />
              Sổ chứng chỉ
            </Link>
          </>
        }
      />

      {classesQuery.isError ? (
        <OpsErrorBanner
          error={classesQuery.error}
          onRetry={() => void classesQuery.refetch()}
          title="Không thể tải danh sách lớp học"
        />
      ) : null}

      {overviewQuery.isError ? (
        <OpsErrorBanner
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
          title="Không thể tải bảng xét hoàn thành của lớp học"
        />
      ) : null}

      {/* Thanh chọn Lớp học & Tóm tắt tiêu chí trọng số */}
      <section className="vbs-card mb-5 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <label
              htmlFor="completion-class-select"
              className="mb-1.5 block text-[13px] font-bold text-vbs-text"
            >
              Chọn lớp học cần xét hoàn thành
            </label>
            {classesQuery.isLoading ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <select
                id="completion-class-select"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="vbs-input"
              >
                {classes.length === 0 ? (
                  <option value="">-- Chưa có lớp học nào trong phạm vi đơn vị --</option>
                ) : null}
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    [{cls.code}] {cls.name}
                    {cls.courseTitle ? ` — ${cls.courseTitle}` : ''}
                    {cls.hostOrgName ? ` (${cls.hostOrgName})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-6">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-vbs-muted">
              <input
                type="checkbox"
                checked={recalculateApproved}
                onChange={(e) => setRecalculateApproved(e.target.checked)}
                className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
              />
              <span>Tính lại điểm đối với cả học viên đã phê duyệt trước đó</span>
            </label>

            {overview?.lastEvaluatedAt ? (
              <span className="text-[12px] text-vbs-faint">
                Đối chiếu gần nhất:{' '}
                <strong className="text-vbs-muted">
                  {formatDateTimeVN(overview.lastEvaluatedAt)}
                </strong>
              </span>
            ) : null}
          </div>
        </div>

        {overview ? (
          <div className="mt-4 flex flex-col gap-3 rounded-vbs border border-brand/15 bg-brand-50/70 px-4 py-3 text-[13px] lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-2.5">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-brand">
                    {overview.classCode} · {overview.courseTitle}
                  </strong>
                  <ClassStatusBadge status={overview.classStatus} />
                  <DeliveryModeBadge mode={overview.deliveryMode} />
                  <span className="text-[12px] text-vbs-muted">
                    ({formatDateVN(overview.startDate)} – {formatDateVN(overview.endDate)} ·{' '}
                    {overview.hostOrgName})
                  </span>
                </div>
                <div className="text-[12.5px] text-vbs-text">
                  <strong>Ngưỡng đạt tối thiểu:</strong> Nội dung ≥{' '}
                  <b className="vbs-tabular">
                    {formatNumberVN(overview.thresholds.minContentPct ?? 80, 0)}%
                  </b>{' '}
                  · Điểm danh ≥{' '}
                  <b className="vbs-tabular">
                    {formatNumberVN(overview.thresholds.minAttendancePct ?? 80, 0)}%
                  </b>{' '}
                  {overview.thresholds.minQuizScore !== undefined ? (
                    <>
                      · Bài tập/KT ≥{' '}
                      <b className="vbs-tabular">
                        {formatNumberVN(overview.thresholds.minQuizScore, 1)}
                      </b>{' '}
                    </>
                  ) : null}
                  · Thi cuối khóa ≥{' '}
                  <b className="vbs-tabular">
                    {formatNumberVN(overview.thresholds.minFinalScore ?? 7.0, 1)}
                  </b>
                </div>
              </div>
            </div>

            <div className="vbs-tabular shrink-0 rounded-lg border border-brand/20 bg-white px-3 py-1.5 text-[12px] text-vbs-muted">
              Trọng số: Nội dung <b className="text-vbs-text">{overview.weights.content}%</b> + Điểm
              danh <b className="text-vbs-text">{overview.weights.attendance}%</b> + KT/BT{' '}
              <b className="text-vbs-text">{overview.weights.quiz}%</b> + Thi cuối{' '}
              <b className="text-vbs-text">{overview.weights.finalExam}%</b>
            </div>
          </div>
        ) : null}
      </section>

      {/* 4 Thẻ KPI Tổng quan lớp học */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng học viên trong lớp"
          value={stats?.totalEnrolled ?? 0}
          subtitle={`${formatNumberVN(stats?.pendingDecisionCount ?? 0, 0)} học viên chờ phê duyệt`}
          tone="brand"
          icon={<Users className="h-5 w-5" />}
          loading={overviewQuery.isLoading}
        />
        <OpsKpiCard
          label="Hệ thống đề xuất Đạt"
          value={stats?.proposedPassCount ?? 0}
          subtitle={`Đã duyệt Đạt: ${formatNumberVN(stats?.approvedPassCount ?? 0, 0)} học viên`}
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
          loading={overviewQuery.isLoading}
        />
        <OpsKpiCard
          label="Cần xem xét / Chưa đạt"
          value={(stats?.proposedReviewCount ?? 0) + (stats?.proposedFailCount ?? 0)}
          subtitle={`${formatNumberVN(stats?.proposedReviewCount ?? 0, 0)} xem xét · ${formatNumberVN(
            stats?.proposedFailCount ?? 0,
            0
          )} chưa đạt`}
          tone="amber"
          icon={<AlertTriangle className="h-5 w-5" />}
          loading={overviewQuery.isLoading}
        />
        <OpsKpiCard
          label="Đã cấp chứng chỉ"
          value={stats?.certificatesIssuedCount ?? 0}
          subtitle={
            overview?.hasCertificate === false
              ? 'Khóa học không gắn cấp chứng chỉ'
              : overview?.certValidityMonths
                ? `Hiệu lực ${formatNumberVN(overview.certValidityMonths, 0)} tháng`
                : 'Chứng chỉ điện tử VBS-YYYY-XXXX'
          }
          tone="brand"
          icon={<Award className="h-5 w-5" />}
          loading={overviewQuery.isLoading}
        />
      </section>

      {/* Khung Phê duyệt chính thức & Phát hành chứng chỉ VBS-YYYY-XXXX */}
      <section className="vbs-card mb-5 border-brand/25 bg-gradient-to-r from-[#F6F9FF] via-white to-[#FFFBF2] p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid flex-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            {/* Mẫu phôi chứng chỉ */}
            <div className="lg:col-span-4">
              <label
                htmlFor="approval-template-select"
                className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
              >
                Mẫu phôi chứng chỉ phát hành
              </label>
              <select
                id="approval-template-select"
                value={selectedTemplateId}
                disabled={!issueCertificates}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="vbs-input"
              >
                <option value="">-- Sử dụng mẫu mặc định của hệ thống VBS --</option>
                {activeTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                    {tpl.defaultValidityMonths
                      ? ` (${tpl.defaultValidityMonths} tháng)`
                      : ' (Không thời hạn)'}
                    {tpl.isDefault ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Ghi chú phê duyệt */}
            <div className="lg:col-span-4">
              <label
                htmlFor="approval-batch-note"
                className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
              >
                Căn cứ / Ghi chú quyết định phê duyệt
              </label>
              <input
                id="approval-batch-note"
                type="text"
                maxLength={1000}
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                placeholder="VD: Quyết định công nhận tốt nghiệp đợt 12/2026..."
                className="vbs-input"
              />
            </div>

            {/* Công tắc tự động phát hành chứng chỉ VBS-YYYY-XXXX */}
            <div className="flex items-center lg:col-span-4">
              <label className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-vbs-border bg-white px-3.5 py-2.5 shadow-sm">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-vbs-text">
                    Tự động phát hành chứng chỉ VBS-YYYY-XXXX
                  </div>
                  <div className="text-[11px] text-vbs-muted">
                    Cấp ngay mã &amp; QR cho học viên được duyệt Đạt
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={issueCertificates}
                  onClick={() => setIssueCertificates((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                    issueCertificates ? 'bg-brand' : 'bg-vbs-borderStrong'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      issueCertificates ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 xl:justify-end">
            <div className="vbs-tabular text-[12.5px] text-vbs-muted">
              Đã chọn <strong className="text-vbs-text">{selectionSummary.total}</strong> học viên (
              <span className="font-semibold text-success">
                {selectionSummary.passCount} Đạt
              </span>{' '}
              ·{' '}
              <span className="font-semibold text-danger">
                {selectionSummary.failCount} Không đạt
              </span>
              )
            </div>

            <button
              type="button"
              disabled={
                !selectedClassId ||
                selectionSummary.total === 0 ||
                approveMutation.isPending
              }
              onClick={handleApproveSubmit}
              className="vbs-btn vbs-btn-primary"
            >
              <CheckCheck className="h-4 w-4" />
              {approveMutation.isPending ? 'Đang phê duyệt…' : 'Phê duyệt chính thức'}
            </button>
          </div>
        </div>
      </section>

      {/* Bảng xét hoàn thành chi tiết */}
      <section className="vbs-card overflow-hidden">
        {/* Bộ lọc & Tìm kiếm tiếng Việt */}
        <div className="flex flex-col gap-3 border-b border-vbs-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã NV, họ tên, đơn vị, mã chứng chỉ..."
                className="vbs-input pl-9"
              />
            </div>

            <select
              aria-label="Lọc theo đề xuất hệ thống"
              value={proposalFilter}
              onChange={(e) => setProposalFilter(e.target.value as CompletionProposal | 'ALL')}
              className="vbs-input w-auto min-w-[165px]"
            >
              <option value="ALL">Mọi đề xuất tự động</option>
              {COMPLETION_PROPOSALS.map((p) => (
                <option key={p} value={p}>
                  {COMPLETION_PROPOSAL_LABELS_VN[p]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo quyết định phê duyệt"
              value={decisionFilter}
              onChange={(e) => setDecisionFilter(e.target.value as CompletionDecision | 'ALL')}
              className="vbs-input w-auto min-w-[165px]"
            >
              <option value="ALL">Mọi trạng thái duyệt</option>
              {COMPLETION_DECISIONS.map((d) => (
                <option key={d} value={d}>
                  {COMPLETION_DECISION_LABELS_VN[d]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSelectProposedPassPending}
              className="rounded-lg border border-success/30 bg-success-50 px-3 py-1.5 text-[12px] font-semibold text-success transition-colors hover:bg-success hover:text-white"
            >
              Chọn nhanh Đề xuất Đạt chờ duyệt
            </button>

            {selectedEnrollmentIds.size > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSetBatchDecisionForSelected('APPROVED_PASS')}
                  className="rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1.5 text-[12px] font-semibold text-vbs-text transition-colors hover:border-success hover:text-success"
                >
                  Đặt mục chọn → Duyệt Đạt
                </button>
                <button
                  type="button"
                  onClick={() => handleSetBatchDecisionForSelected('APPROVED_FAIL')}
                  className="rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1.5 text-[12px] font-semibold text-vbs-text transition-colors hover:border-danger hover:text-danger"
                >
                  Đặt mục chọn → Không đạt
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEnrollmentIds(new Set())}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-medium text-vbs-muted hover:text-danger"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Bỏ chọn
                </button>
              </>
            ) : null}
          </div>
        </div>

        {!selectedClassId ? (
          <div className="p-6">
            <EmptyState
              icon={<Target className="h-6 w-6" />}
              title="Chưa chọn lớp học để xét hoàn thành"
              description="Vui lòng chọn một lớp học ở thanh phía trên để xem bảng tổng hợp tiêu chí hoàn thành và phê duyệt cấp chứng chỉ."
            />
          </div>
        ) : overviewQuery.isLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title={
                items.length === 0
                  ? 'Lớp học chưa có danh sách học viên ghi danh xét hoàn thành'
                  : 'Không tìm thấy học viên khớp điều kiện lọc'
              }
              description={
                items.length === 0
                  ? 'Hãy kiểm tra danh sách học viên đã duyệt ghi danh trong lớp hoặc bấm "Chạy đối chiếu tiêu chí tự động".'
                  : 'Thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc đề xuất / quyết định về "Tất cả".'
              }
              action={
                items.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => evaluateMutation.mutate()}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Sparkles className="h-4 w-4" />
                    Chạy đối chiếu tiêu chí tự động
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setProposalFilter('ALL');
                      setDecisionFilter('ALL');
                    }}
                    className="vbs-btn vbs-btn-secondary"
                  >
                    Đặt lại bộ lọc
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1140px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-bold uppercase tracking-wide text-vbs-muted">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả học viên đang hiển thị"
                      checked={allVisibleSelected}
                      onChange={(e) => handleToggleAllVisible(e.target.checked)}
                      className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
                    />
                  </th>
                  <th className="px-3 py-3">Mã NV</th>
                  <th className="px-3 py-3">Họ và tên</th>
                  <th className="px-3 py-3">Đơn vị công tác</th>
                  <th className="px-3 py-3 text-right">% Nội dung</th>
                  <th className="px-3 py-3 text-right">% Điểm danh</th>
                  <th className="px-3 py-3 text-right">Bài tập / KT</th>
                  <th className="px-3 py-3 text-right">Thi cuối khóa</th>
                  <th className="px-3 py-3 text-right">Tổng điểm TS</th>
                  <th className="px-3 py-3 text-center">Đề xuất tự động</th>
                  <th className="px-3 py-3">Quyết định CBQL</th>
                  <th className="px-4 py-3">Chứng chỉ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                {filteredItems.map((item) => {
                  const isSelected = selectedEnrollmentIds.has(item.enrollmentId);
                  const effectiveDecision = getEffectiveDecision(item);
                  const quizOrAssignment = item.quizScore ?? item.assignmentScore;
                  const minContent = item.thresholds?.minContentPct ?? 80;
                  const minAttendance = item.thresholds?.minAttendancePct ?? 80;
                  const minFinal = item.thresholds?.minFinalScore ?? 7.0;

                  return (
                    <tr
                      key={item.enrollmentId}
                      className={`transition-colors ${
                        isSelected ? 'bg-brand-50/55' : 'hover:bg-vbs-surface2'
                      }`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <input
                          type="checkbox"
                          aria-label={`Chọn học viên ${item.learnerFullName}`}
                          checked={isSelected}
                          onChange={(e) => handleToggleRow(item, e.target.checked)}
                          className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
                        />
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 align-middle font-mono text-[12.5px] font-semibold text-vbs-text">
                        {item.learnerEmployeeCode || '—'}
                      </td>

                      <td className="px-3 py-3 align-middle">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-[11.5px] font-bold text-white">
                            {getInitialsVN(item.learnerFullName)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-vbs-text">
                              {item.learnerFullName}
                            </div>
                            {item.positionName ? (
                              <div className="truncate text-[11.5px] text-vbs-muted">
                                {item.positionName}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className="max-w-[210px] px-3 py-3 align-middle">
                        <div className="truncate font-medium text-vbs-text" title={item.orgName}>
                          {item.orgName}
                        </div>
                        {item.orgCode ? (
                          <div className="font-mono text-[11px] text-vbs-faint">{item.orgCode}</div>
                        ) : null}
                      </td>

                      <td className="vbs-tabular whitespace-nowrap px-3 py-3 text-right align-middle">
                        <span
                          className={
                            item.contentPct >= minContent
                              ? 'font-semibold text-vbs-text'
                              : 'font-semibold text-danger'
                          }
                        >
                          {formatPercentVN(item.contentPct, 1)}
                        </span>
                      </td>

                      <td className="vbs-tabular whitespace-nowrap px-3 py-3 text-right align-middle">
                        <span
                          className={
                            item.attendancePct >= minAttendance
                              ? 'font-semibold text-vbs-text'
                              : 'font-semibold text-danger'
                          }
                        >
                          {formatPercentVN(item.attendancePct, 1)}
                        </span>
                      </td>

                      <td className="vbs-tabular whitespace-nowrap px-3 py-3 text-right align-middle text-vbs-text">
                        {quizOrAssignment !== null && quizOrAssignment !== undefined ? (
                          formatNumberVN(quizOrAssignment, 2)
                        ) : (
                          <span className="text-vbs-faint">—</span>
                        )}
                      </td>

                      <td className="vbs-tabular whitespace-nowrap px-3 py-3 text-right align-middle">
                        {item.finalExamScore !== null && item.finalExamScore !== undefined ? (
                          <strong
                            className={
                              item.finalExamScore >= minFinal ? 'text-vbs-text' : 'text-danger'
                            }
                          >
                            {formatNumberVN(item.finalExamScore, 2)}
                          </strong>
                        ) : (
                          <span className="text-vbs-faint">—</span>
                        )}
                      </td>

                      <td className="vbs-tabular whitespace-nowrap px-3 py-3 text-right align-middle">
                        <strong className="rounded-md bg-vbs-bg px-2 py-0.5 text-[13px] text-brand">
                          {formatNumberVN(item.finalWeightedScore, 2)}
                        </strong>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 text-center align-middle">
                        <CompletionProposalBadge
                          proposal={item.systemProposal}
                          reasons={item.proposalReasons}
                        />
                      </td>

                      <td className="px-3 py-3 align-middle">
                        <div className="flex flex-col gap-1.5">
                          <CompletionDecisionBadge decision={item.finalDecision} />
                          {isSelected ? (
                            <select
                              aria-label={`Chọn quyết định phê duyệt cho ${item.learnerFullName}`}
                              value={effectiveDecision}
                              onChange={(e) =>
                                setDecisionOverrides((prev) => ({
                                  ...prev,
                                  [item.enrollmentId]: e.target
                                    .value as CompletionApprovalDecision,
                                }))
                              }
                              className="h-8 rounded-lg border border-brand/40 bg-white px-2 text-[12px] font-semibold text-vbs-text focus:border-brand focus:outline-none"
                            >
                              <option value="APPROVED_PASS">→ Duyệt Đạt</option>
                              <option value="APPROVED_FAIL">→ Không đạt</option>
                            </select>
                          ) : item.reviewedByName || item.reviewedAt ? (
                            <span className="text-[11px] text-vbs-faint">
                              {item.reviewedByName ? `${item.reviewedByName} · ` : ''}
                              {formatDateVN(item.reviewedAt)}
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 align-middle">
                        {item.certCode ? (
                          <div className="flex flex-col gap-1">
                            <Link
                              href={`/ops/certificates?search=${encodeURIComponent(item.certCode)}`}
                              className="inline-flex items-center gap-1 font-mono text-[12.5px] font-bold text-brand hover:underline"
                            >
                              <Award className="h-3.5 w-3.5 text-accent" />
                              <span>{item.certCode}</span>
                            </Link>
                            <Link
                              href={resolveVerifyPath(item.certCode)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-vbs-muted hover:text-brand"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Tra cứu QR</span>
                            </Link>
                          </div>
                        ) : isSelected &&
                          effectiveDecision === 'APPROVED_PASS' &&
                          issueCertificates &&
                          overview?.hasCertificate !== false ? (
                          <Badge variant="accent">Sẽ phát hành khi duyệt</Badge>
                        ) : (
                          <span className="text-[12px] text-vbs-faint">Chưa cấp</span>
                        )}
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

export default function OpsCompletionReviewsPage() {
  return (
    <PermissionGate
      permission="CERT_COMPLETION"
      fallback={
        <OpsAccessDenied
          title="Chức năng Xét hoàn thành chỉ dành cho CBQL Đào tạo & Quản trị Hệ thống"
          description="Theo quy định phân quyền RBAC VBS–TKV (FR-EXM-06), kết quả xét hoàn thành chính thức và phê duyệt cấp chứng chỉ yêu cầu quyền CERT_COMPLETION (ẩn và chặn đối với vai trò Giảng viên thuần túy)."
        />
      }
    >
      <CompletionReviewsContent />
    </PermissionGate>
  );
}
