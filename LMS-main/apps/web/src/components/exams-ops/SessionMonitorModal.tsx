'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  FilePenLine,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  ExamSessionDto,
  ExamSessionProctoringItemDto,
  ExamSessionStatus,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import { extractOpsError, OpsErrorBanner } from '@/components/ops/OpsUi';
import { cn } from '@/lib/cn';
import {
  AttemptStatusBadge,
  formatViolationTypeVN,
  matchesExamSearchVN,
  ProctoringModeBadge,
  SessionStatusBadge,
} from './exam-ops-helpers';
import { EssayGradingModal } from './EssayGradingModal';

export interface SessionMonitorModalProps {
  open: boolean;
  onClose: () => void;
  session: ExamSessionDto | null;
  onSessionChanged: () => void;
}

type MonitorFilterKey =
  | 'ALL'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'AUTO_SUBMITTED'
  | 'SUSPENDED'
  | 'WARNED'
  | 'PENDING_ESSAY';

const MONITOR_FILTERS: Array<{ key: MonitorFilterKey; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'IN_PROGRESS', label: 'Đang làm bài' },
  { key: 'SUBMITTED', label: 'Đã nộp bài' },
  { key: 'AUTO_SUBMITTED', label: 'Thu tự động' },
  { key: 'WARNED', label: 'Có vi phạm' },
  { key: 'SUSPENDED', label: 'Bị đình chỉ' },
  { key: 'PENDING_ESSAY', label: 'Chờ chấm tự luận' },
];

export function SessionMonitorModal({
  open,
  onClose,
  session,
  onSessionChanged,
}: SessionMonitorModalProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<MonitorFilterKey>('ALL');
  const [search, setSearch] = useState('');
  const [suspendingTarget, setSuspendingTarget] =
    useState<ExamSessionProctoringItemDto | null>(null);
  const [suspendReason, setSuspendReason] = useState(
    'Vi phạm quy chế phòng thi trực tuyến vượt ngưỡng cho phép'
  );
  const [gradingAttemptId, setGradingAttemptId] = useState<string | null>(null);

  const sessionId = session?.id ?? '';

  const monitorQuery = useQuery({
    queryKey: ['ops-exam-session-monitor', sessionId],
    queryFn: () => apiClient.getExamSessionMonitor(sessionId),
    enabled: open && Boolean(sessionId),
    refetchInterval: open && session?.status === 'OPEN' ? 10000 : false,
  });

  const attemptsQuery = useQuery({
    queryKey: ['ops-exam-session-attempts', sessionId],
    queryFn: () => apiClient.listExamSessionAttempts(sessionId),
    enabled: open && Boolean(sessionId),
    refetchInterval: open && session?.status === 'OPEN' ? 10000 : false,
  });

  const liveSession = monitorQuery.data?.data?.session ?? session;

  const attempts: ExamSessionProctoringItemDto[] = useMemo(() => {
    const fromAttemptsList = attemptsQuery.data?.data ?? [];
    const fromMonitor = monitorQuery.data?.data?.attempts ?? [];
    if (fromAttemptsList.length === 0) return fromMonitor;
    if (fromMonitor.length === 0) return fromAttemptsList;

    // Hợp nhất ưu tiên bản ghi giàu thông tin hơn theo attemptId
    const mergedMap = new Map<string, ExamSessionProctoringItemDto>();
    for (const item of fromMonitor) {
      mergedMap.set(item.attemptId, item);
    }
    for (const item of fromAttemptsList) {
      const prev = mergedMap.get(item.attemptId);
      mergedMap.set(item.attemptId, prev ? { ...prev, ...item } : item);
    }
    return Array.from(mergedMap.values());
  }, [attemptsQuery.data?.data, monitorQuery.data?.data?.attempts]);

  const counters = useMemo(() => {
    const raw = monitorQuery.data?.data?.counters;
    const pendingEssayCount = attempts.filter((a) => a.requiresManualGrading).length;
    if (raw) {
      return {
        totalAttempts: raw.totalAttempts ?? attempts.length,
        inProgress: raw.inProgress,
        submitted: raw.submitted,
        warned: raw.warned,
        suspended: raw.suspended,
        pendingEssayGrading: raw.pendingEssayGrading ?? pendingEssayCount,
      };
    }
    return {
      totalAttempts: attempts.length,
      inProgress: attempts.filter((a) => a.status === 'IN_PROGRESS').length,
      submitted: attempts.filter(
        (a) => a.status === 'SUBMITTED' || a.status === 'AUTO_SUBMITTED'
      ).length,
      warned: attempts.filter((a) => (a.violationCount ?? 0) > 0).length,
      suspended: attempts.filter((a) => a.status === 'SUSPENDED').length,
      pendingEssayGrading: pendingEssayCount,
    };
  }, [monitorQuery.data?.data?.counters, attempts]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((item) => {
      if (filter === 'IN_PROGRESS' && item.status !== 'IN_PROGRESS') return false;
      if (filter === 'SUBMITTED' && item.status !== 'SUBMITTED') return false;
      if (filter === 'AUTO_SUBMITTED' && item.status !== 'AUTO_SUBMITTED') return false;
      if (filter === 'SUSPENDED' && item.status !== 'SUSPENDED') return false;
      if (filter === 'WARNED' && (item.violationCount ?? 0) <= 0) return false;
      if (filter === 'PENDING_ESSAY' && !item.requiresManualGrading) return false;

      if (search.trim()) {
        const haystack = `${item.learnerFullName ?? ''} ${item.learnerEmployeeCode ?? ''} ${item.learnerOrgName ?? ''}`;
        if (!matchesExamSearchVN(haystack, search)) return false;
      }
      return true;
    });
  }, [attempts, filter, search]);

  const refreshAll = () => {
    void Promise.all([
      monitorQuery.refetch(),
      attemptsQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ['ops-exam-sessions'] }),
    ]);
    onSessionChanged();
  };

  const statusMutation = useMutation({
    mutationFn: (nextStatus: ExamSessionStatus) =>
      apiClient.updateExamSession(sessionId, { status: nextStatus }),
    onSuccess: (res) => {
      toast.success(
        res.data.status === 'OPEN'
          ? 'Đã mở phòng thi cho thí sinh vào làm bài'
          : 'Đã đóng ca thi'
      );
      refreshAll();
    },
    onError: (err) =>
      toast.error('Không thể cập nhật trạng thái ca thi', extractOpsError(err).message),
  });

  const suspendMutation = useMutation({
    mutationFn: async () => {
      if (!suspendingTarget) throw new Error('Chưa chọn lượt thi cần đình chỉ.');
      return apiClient.suspendExamAttempt(suspendingTarget.attemptId, {
        reason: suspendReason.trim() || 'Đình chỉ theo quyết định của giám thị ca thi',
      });
    },
    onSuccess: () => {
      toast.warning(
        'Đã đình chỉ lượt làm bài của thí sinh',
        suspendingTarget?.learnerFullName
      );
      setSuspendingTarget(null);
      refreshAll();
    },
    onError: (err) => {
      toast.error('Không thể đình chỉ lượt thi', extractOpsError(err).message);
    },
  });

  if (!liveSession) return null;

  const isLoading = monitorQuery.isLoading && attemptsQuery.isLoading;
  const isFetching = monitorQuery.isFetching || attemptsQuery.isFetching;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        maxWidthClassName="max-w-5xl"
        title={`Giám sát Ca thi & Bài làm — ${liveSession.title || `Lớp ${liveSession.classCode || liveSession.classId}`}`}
        description={`Mã đề: ${liveSession.paperCode || liveSession.paperId} · Thời lượng ${formatNumberVN(liveSession.durationMinutes, 0)} phút · Điểm đạt ≥ ${formatPercentVN(liveSession.passingScorePct, 0)}`}
        footer={
          <>
            {liveSession.status !== 'OPEN' ? (
              <button
                type="button"
                className="vbs-btn vbs-btn-secondary"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate('OPEN')}
              >
                <Play className="h-4 w-4 text-success" />
                Mở ca thi ngay
              </button>
            ) : (
              <button
                type="button"
                className="vbs-btn vbs-btn-secondary"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate('CLOSED')}
              >
                <Lock className="h-4 w-4 text-danger" />
                Đóng ca thi
              </button>
            )}
            <button type="button" className="vbs-btn vbs-btn-primary" onClick={onClose}>
              Đóng cửa sổ giám sát
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Thanh trạng thái trực tiếp */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <SessionStatusBadge status={liveSession.status} />
              <ProctoringModeBadge mode={liveSession.proctoringMode} />
              {liveSession.proctoringMode === 'BROWSER_GUARD' ? (
                <Badge variant="warning">
                  Đình chỉ ở lần vi phạm thứ {formatNumberVN(liveSession.maxViolations, 0)}
                </Badge>
              ) : null}
              <span className="text-[12px] text-vbs-muted">
                {formatDateTimeVN(liveSession.startsAt)} – {formatDateTimeVN(liveSession.endsAt)}
              </span>
            </div>

            <button
              type="button"
              onClick={refreshAll}
              disabled={isFetching}
              className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
              Làm mới tức thời
            </button>
          </div>

          {monitorQuery.isError && attemptsQuery.isError ? (
            <OpsErrorBanner
              error={monitorQuery.error ?? attemptsQuery.error}
              onRetry={refreshAll}
            />
          ) : null}

          {/* 5 Thẻ chỉ số giám sát thời gian thực */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface px-3.5 py-2.5">
              <div className="text-[11.5px] font-medium text-vbs-muted">Đang làm bài</div>
              <div className="vbs-tabular mt-0.5 text-[20px] font-bold text-brand">
                {formatNumberVN(counters.inProgress, 0)}
              </div>
            </div>
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface px-3.5 py-2.5">
              <div className="text-[11.5px] font-medium text-vbs-muted">Đã nộp / Thu tự động</div>
              <div className="vbs-tabular mt-0.5 text-[20px] font-bold text-success">
                {formatNumberVN(counters.submitted, 0)}
              </div>
            </div>
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface px-3.5 py-2.5">
              <div className="text-[11.5px] font-medium text-vbs-muted">Cảnh báo vi phạm</div>
              <div className="vbs-tabular mt-0.5 text-[20px] font-bold text-[#B4791A]">
                {formatNumberVN(counters.warned, 0)}
              </div>
            </div>
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface px-3.5 py-2.5">
              <div className="text-[11.5px] font-medium text-vbs-muted">Bị đình chỉ</div>
              <div className="vbs-tabular mt-0.5 text-[20px] font-bold text-danger">
                {formatNumberVN(counters.suspended, 0)}
              </div>
            </div>
            <div className="col-span-2 rounded-vbs border border-vbs-border bg-vbs-surface px-3.5 py-2.5 sm:col-span-1">
              <div className="text-[11.5px] font-medium text-vbs-muted">Chờ chấm tự luận</div>
              <div className="vbs-tabular mt-0.5 text-[20px] font-bold text-accent">
                {formatNumberVN(counters.pendingEssayGrading, 0)}
              </div>
            </div>
          </div>

          {/* Hộp xác nhận Đình chỉ thi ngay trong cửa sổ giám sát */}
          {suspendingTarget ? (
            <div className="rounded-vbs border border-danger/40 bg-danger-50 p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
                <div className="flex-1 space-y-2.5">
                  <div>
                    <h3 className="text-[14px] font-bold text-danger">
                      Xác nhận đình chỉ bài thi của {suspendingTarget.learnerFullName}
                    </h3>
                    <p className="text-[12.5px] text-vbs-text">
                      Bài làm sẽ bị khóa ngay lập tức sang trạng thái <strong>Bị đình chỉ</strong> và ghi vào Nhật ký kiểm toán (Audit Log).
                    </p>
                  </div>
                  <input
                    className="vbs-input bg-white"
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Nhập lý do lập biên bản đình chỉ thi..."
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSuspendingTarget(null)}
                      disabled={suspendMutation.isPending}
                      className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="button"
                      onClick={() => suspendMutation.mutate()}
                      disabled={suspendMutation.isPending}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] bg-danger px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {suspendMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Ban className="h-3.5 w-3.5" />
                      )}
                      Xác nhận đình chỉ ngay
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Thanh lọc trạng thái bài làm & Tìm kiếm thí sinh */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {MONITOR_FILTERS.map((item) => {
                const active = filter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <label className="relative block w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                className="vbs-input h-9 pl-9 text-[13px]"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm thí sinh, mã NV, đơn vị..."
              />
            </label>
          </div>

          {/* Danh sách thí sinh & bài làm */}
          {isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((k) => (
                <Skeleton key={k} className="h-14 w-full" />
              ))}
            </div>
          ) : filteredAttempts.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Chưa có bài làm khớp bộ lọc"
              description="Khi học viên bắt đầu vào phòng thi hoặc nộp bài, tiến độ và cảnh báo vi phạm sẽ hiển thị trực tiếp tại đây."
            />
          ) : (
            <div className="overflow-x-auto rounded-vbs border border-vbs-border">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-3.5 py-2.5">Thí sinh &amp; Đơn vị</th>
                    <th className="px-3.5 py-2.5">Trạng thái</th>
                    <th className="px-3.5 py-2.5">Tiến độ câu</th>
                    <th className="px-3.5 py-2.5">Vi phạm quy chế</th>
                    <th className="px-3.5 py-2.5">Kết quả / Điểm</th>
                    <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border bg-vbs-surface">
                  {filteredAttempts.map((item) => {
                    const progressPct =
                      item.totalQuestions > 0
                        ? Math.min(
                            100,
                            Math.round((item.answeredCount / item.totalQuestions) * 100)
                          )
                        : 0;
                    const hasViolations = (item.violationCount ?? 0) > 0;

                    return (
                      <tr
                        key={item.attemptId}
                        className={cn(
                          'transition-colors hover:bg-brand-50/30',
                          item.status === 'SUSPENDED' && 'bg-danger-50/30'
                        )}
                      >
                        <td className="px-3.5 py-3">
                          <div className="font-bold text-vbs-text">
                            {item.learnerFullName || item.learnerId}
                          </div>
                          <div className="text-[11.5px] text-vbs-faint">
                            {item.learnerEmployeeCode
                              ? `${item.learnerEmployeeCode} · `
                              : ''}
                            {item.learnerOrgName || 'Học viên TKV'} · Lượt #{item.attemptNo}
                          </div>
                        </td>

                        <td className="px-3.5 py-3">
                          <AttemptStatusBadge status={item.status} />
                          <div className="vbs-tabular mt-1 text-[11px] text-vbs-faint">
                            {item.submittedAt
                              ? `Nộp: ${formatDateTimeVN(item.submittedAt)}`
                              : `Vào: ${formatDateTimeVN(item.startedAt)}`}
                          </div>
                        </td>

                        <td className="px-3.5 py-3">
                          <div className="vbs-tabular text-[12.5px] font-semibold text-vbs-text">
                            {formatNumberVN(item.answeredCount, 0)} /{' '}
                            {formatNumberVN(item.totalQuestions, 0)} câu
                          </div>
                          <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-vbs-border">
                            <div
                              className="h-full rounded-full bg-brand transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </td>

                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant={
                                item.status === 'SUSPENDED'
                                  ? 'danger'
                                  : hasViolations
                                    ? 'warning'
                                    : 'success'
                              }
                            >
                              <ShieldAlert className="h-3 w-3" />
                              {formatNumberVN(item.violationCount ?? 0, 0)} /{' '}
                              {formatNumberVN(
                                item.maxViolations ?? liveSession.maxViolations ?? 3,
                                0
                              )}{' '}
                              lần
                            </Badge>
                          </div>
                          {item.lastViolationType ? (
                            <div className="mt-1 text-[11px] text-[#B4791A]">
                              Gần nhất: {formatViolationTypeVN(item.lastViolationType)}
                            </div>
                          ) : null}
                        </td>

                        <td className="px-3.5 py-3">
                          {item.requiresManualGrading ? (
                            <Badge variant="warning">Chờ chấm tự luận</Badge>
                          ) : item.score !== null && item.score !== undefined ? (
                            <div>
                              <div className="vbs-tabular font-bold text-vbs-text">
                                {formatNumberVN(item.score, 2)} /{' '}
                                {formatNumberVN(item.maxScore ?? 10, 2)} (
                                {formatPercentVN(item.percentage ?? 0, 1)})
                              </div>
                              {item.passed !== null && item.passed !== undefined ? (
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 text-[11.5px] font-semibold',
                                    item.passed ? 'text-success' : 'text-danger'
                                  )}
                                >
                                  {item.passed ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : null}
                                  {item.passed ? 'Đạt yêu cầu' : 'Chưa đạt'}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[12px] text-vbs-faint">Đang làm bài</span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {item.status === 'IN_PROGRESS' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendingTarget(item);
                                  setSuspendReason(
                                    'Vi phạm quy chế phòng thi trực tuyến vượt ngưỡng cho phép'
                                  );
                                }}
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] border border-danger/35 bg-danger-50 px-2.5 py-1 text-[12px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Đình chỉ thi
                              </button>
                            ) : null}

                            {item.requiresManualGrading ? (
                              <button
                                type="button"
                                onClick={() => setGradingAttemptId(item.attemptId)}
                                className="vbs-btn vbs-btn-primary min-h-[32px] px-3 py-1 text-[12px]"
                              >
                                <FilePenLine className="h-3.5 w-3.5" />
                                Chấm câu tự luận
                              </button>
                            ) : item.status === 'SUBMITTED' ||
                              item.status === 'AUTO_SUBMITTED' ? (
                              <button
                                type="button"
                                onClick={() => setGradingAttemptId(item.attemptId)}
                                className="vbs-btn vbs-btn-secondary min-h-[32px] px-2.5 py-1 text-[12px]"
                              >
                                <FilePenLine className="h-3.5 w-3.5" />
                                Xem / Chấm tự luận
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal chấm câu hỏi tự luận */}
      <EssayGradingModal
        open={Boolean(gradingAttemptId)}
        onClose={() => setGradingAttemptId(null)}
        attemptId={gradingAttemptId}
        onGraded={() => refreshAll()}
      />
    </>
  );
}
