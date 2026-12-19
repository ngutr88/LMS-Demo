'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CalendarClock,
  Clock,
  Eye,
  FilePenLine,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  EXAM_SESSION_STATUS_LABELS_VN,
  EXAM_SESSION_STATUSES,
  type ClassDto,
  type ExamPaperDto,
  type ExamSessionDto,
  type ExamSessionStatus,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  extractOpsError,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
} from '@/components/ops/OpsUi';
import {
  ExamSessionFormModal,
  matchesExamSearchVN,
  ProctoringModeBadge,
  SessionMonitorModal,
  SessionStatusBadge,
} from '@/components/exams-ops';
import { cn } from '@/lib/cn';

function ExamSessionsContent() {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExamSessionStatus>('ALL');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<ExamSessionDto | null>(null);
  const [monitoringSession, setMonitoringSession] = useState<ExamSessionDto | null>(null);

  // Tải danh sách ca thi, lớp học & mã đề
  const sessionsQuery = useQuery({
    queryKey: ['ops-exam-sessions'],
    queryFn: () => apiClient.listExamSessions({ limit: 200 }),
  });

  const classesQuery = useQuery({
    queryKey: ['ops-classes-for-exams'],
    queryFn: () => apiClient.listClasses({ limit: 100 }),
  });

  const papersQuery = useQuery({
    queryKey: ['ops-exam-papers'],
    queryFn: () => apiClient.listExamPapers(),
  });

  const sessions: ExamSessionDto[] = useMemo(
    () => sessionsQuery.data?.data ?? [],
    [sessionsQuery.data?.data]
  );
  const classes: ClassDto[] = useMemo(
    () => classesQuery.data?.data ?? [],
    [classesQuery.data?.data]
  );
  const papers: ExamPaperDto[] = useMemo(
    () => papersQuery.data?.data ?? [],
    [papersQuery.data?.data]
  );

  const classMap = useMemo(
    () => new Map(classes.map((cls) => [cls.id, cls])),
    [classes]
  );
  const paperMap = useMemo(
    () => new Map(papers.map((paper) => [paper.id, paper])),
    [papers]
  );

  // Lọc danh sách ca thi với tìm kiếm Tiếng Việt (.toLocaleLowerCase('vi'))
  const filteredSessions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('vi');
    return sessions.filter((session) => {
      if (classFilter && session.classId !== classFilter) return false;
      if (statusFilter !== 'ALL' && session.status !== statusFilter) return false;
      if (normalizedSearch) {
        const cls = classMap.get(session.classId);
        const paper = paperMap.get(session.paperId);
        const haystack = `${session.title ?? ''} ${session.classCode ?? cls?.code ?? ''} ${session.className ?? cls?.name ?? ''} ${session.courseTitle ?? ''} ${session.paperCode ?? paper?.code ?? ''}`.toLocaleLowerCase('vi');
        if (!haystack.includes(normalizedSearch) && !matchesExamSearchVN(haystack, normalizedSearch)) {
          return false;
        }
      }
      return true;
    });
  }, [sessions, classFilter, statusFilter, search, classMap, paperMap]);

  // Chỉ số KPI tổng hợp các ca thi
  const kpiStats = useMemo(() => {
    const openCount = sessions.filter((s) => s.status === 'OPEN').length;
    const inProgressCandidates = sessions.reduce(
      (sum, s) => sum + (s.stats?.inProgressCount ?? 0),
      0
    );
    const pendingGrading = sessions.reduce(
      (sum, s) => sum + (s.stats?.pendingGradingCount ?? 0),
      0
    );
    return {
      total: sessions.length,
      openCount,
      inProgressCandidates,
      pendingGrading,
    };
  }, [sessions]);

  // Đổi nhanh trạng thái Mở / Đóng ca thi
  const toggleStatusMutation = useMutation({
    mutationFn: ({
      sessionId,
      nextStatus,
    }: {
      sessionId: string;
      nextStatus: ExamSessionStatus;
    }) => apiClient.updateExamSession(sessionId, { status: nextStatus }),
    onSuccess: (res) => {
      toast.success(
        res.data.status === 'OPEN'
          ? 'Đã mở ca thi cho học viên vào làm bài'
          : res.data.status === 'CLOSED'
            ? 'Đã đóng ca thi'
            : 'Đã chuyển ca thi về trạng thái lập lịch'
      );
      void queryClient.invalidateQueries({ queryKey: ['ops-exam-sessions'] });
    },
    onError: (err) => {
      toast.error('Không thể đổi trạng thái ca thi', extractOpsError(err).message);
    },
  });

  const handleOpenCreate = () => {
    setEditingSession(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (session: ExamSessionDto) => {
    setEditingSession(session);
    setFormModalOpen(true);
  };

  const refreshAll = () => {
    void Promise.all([
      sessionsQuery.refetch(),
      classesQuery.refetch(),
      papersQuery.refetch(),
    ]);
  };

  const isRefreshing =
    sessionsQuery.isFetching || classesQuery.isFetching || papersQuery.isFetching;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <OpsBreadcrumb items={[{ label: 'Tổ chức & Giám sát ca thi' }]} />

      <OpsPageHeader
        title="Tổ chức & Giám sát ca thi trực tuyến"
        subtitle="Lập lịch ca thi gắn mã đề, điều hành mở/đóng phòng thi, theo dõi cảnh báo vi phạm Browser Guard, đình chỉ thi và chấm câu tự luận."
        actions={
          <>
            <button
              type="button"
              onClick={refreshAll}
              disabled={isRefreshing}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Lập ca thi mới
            </button>
          </>
        }
      />

      {sessionsQuery.isError ? (
        <OpsErrorBanner
          error={sessionsQuery.error}
          onRetry={() => void sessionsQuery.refetch()}
        />
      ) : null}

      {/* 4 Thẻ KPI vận hành ca thi */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng số ca thi"
          value={kpiStats.total}
          subtitle="Trong phạm vi đơn vị & lớp phụ trách"
          tone="brand"
          icon={<CalendarClock className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Ca thi đang mở (OPEN)"
          value={kpiStats.openCount}
          subtitle="Sẵn sàng đón thí sinh vào phòng thi"
          tone="green"
          icon={<Activity className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Thí sinh đang làm bài"
          value={kpiStats.inProgressCandidates}
          subtitle="Giám sát trực tuyến Browser Guard"
          tone="amber"
          icon={<ShieldAlert className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Bài thi chờ chấm tự luận"
          value={kpiStats.pendingGrading}
          subtitle="Cần Giảng viên chấm chốt điểm"
          tone={kpiStats.pendingGrading > 0 ? 'red' : 'green'}
          icon={<FilePenLine className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
      </section>

      {/* Bộ lọc tìm kiếm tiếng Việt, lớp học & trạng thái */}
      <section className="vbs-card space-y-3 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <label className="relative block md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              className="vbs-input pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên ca thi, mã lớp, khóa học, mã đề..."
            />
          </label>

          <select
            className="vbs-input md:col-span-4"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Lọc ca thi theo lớp học"
          >
            <option value="">Tất cả lớp học</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.code} — {cls.name}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end gap-2 text-[12px] text-vbs-muted md:col-span-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-brand" />
            <span>Kiểm soát theo EXAM_MANAGE</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={cn(
                'rounded-full border px-3.5 py-1 text-[12px] font-semibold transition-colors',
                statusFilter === 'ALL'
                  ? 'border-brand bg-brand text-white'
                  : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
              )}
            >
              Tất cả trạng thái ({formatNumberVN(sessions.length, 0)})
            </button>

            {EXAM_SESSION_STATUSES.map((st) => {
              const count = sessions.filter((s) => s.status === st).length;
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(active ? 'ALL' : st)}
                  className={cn(
                    'rounded-full border px-3.5 py-1 text-[12px] font-semibold transition-colors',
                    active
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
                  )}
                >
                  {EXAM_SESSION_STATUS_LABELS_VN[st]} ({formatNumberVN(count, 0)})
                </button>
              );
            })}
          </div>

          {(search || classFilter || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setClassFilter('');
                setStatusFilter('ALL');
              }}
              className="text-[12px] font-semibold text-brand hover:underline"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </section>

      {/* Bảng quản lý Ca thi */}
      {sessionsQuery.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-24 w-full" />
          ))}
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="vbs-card p-6">
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="Chưa có ca thi phù hợp"
            description="Lập ca thi mới từ các lớp học đang triển khai và gắn mã đề đã sinh từ ngân hàng câu hỏi."
            action={
              <button
                type="button"
                className="vbs-btn vbs-btn-primary"
                onClick={handleOpenCreate}
              >
                <Plus className="h-4 w-4" />
                Lập ca thi đầu tiên
              </button>
            }
          />
        </div>
      ) : (
        <div className="vbs-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-4 py-3">Ca thi &amp; Lớp học</th>
                  <th className="px-4 py-3">Mã đề &amp; Cấu hình</th>
                  <th className="px-4 py-3">Thời gian mở – đóng</th>
                  <th className="px-4 py-3">Giám sát &amp; Quy chế</th>
                  <th className="px-4 py-3">Tiến độ bài làm</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Điều hành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                {filteredSessions.map((session) => {
                  const cls = classMap.get(session.classId);
                  const paper = paperMap.get(session.paperId);
                  const classCode = session.classCode || cls?.code || '';
                  const className = session.className || cls?.name || session.classId;
                  const paperCode = session.paperCode || paper?.code || session.paperId;
                  const duration = session.durationMinutes ?? 45;
                  const passingPct = session.passingScorePct ?? 70;
                  const maxViolations = session.maxViolations ?? 3;
                  const proctoringMode = session.proctoringMode ?? 'BROWSER_GUARD';
                  const pendingEssay = session.stats?.pendingGradingCount ?? 0;

                  return (
                    <tr key={session.id} className="hover:bg-brand-50/25">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-vbs-text">
                          {session.title || `Ca thi lớp ${classCode || className}`}
                        </div>
                        <div className="mt-0.5 text-[12px] text-vbs-muted">
                          {classCode ? (
                            <span className="font-semibold text-brand">{classCode}</span>
                          ) : null}
                          {classCode ? ' · ' : ''}
                          <span>{className}</span>
                        </div>
                        {session.courseTitle ? (
                          <div className="mt-0.5 text-[11.5px] text-vbs-faint">
                            {session.courseTitle}
                          </div>
                        ) : null}
                      </td>

                      <td className="px-4 py-3.5">
                        <Badge variant="brand">{paperCode}</Badge>
                        <div className="vbs-tabular mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-vbs-muted">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-brand" />
                            {formatNumberVN(duration, 0)} phút
                          </span>
                          <span>·</span>
                          <span>Đạt ≥ {formatPercentVN(passingPct, 0)}</span>
                          <span>·</span>
                          <span>{formatNumberVN(session.maxAttempts, 0)} lượt</span>
                        </div>
                      </td>

                      <td className="vbs-tabular px-4 py-3.5 text-[12.5px] text-vbs-muted">
                        <div>
                          <span className="text-vbs-faint">Mở: </span>
                          <span className="font-medium text-vbs-text">
                            {formatDateTimeVN(session.startsAt)}
                          </span>
                        </div>
                        <div className="mt-0.5">
                          <span className="text-vbs-faint">Đóng: </span>
                          <span className="font-medium text-vbs-text">
                            {formatDateTimeVN(session.endsAt)}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <ProctoringModeBadge mode={proctoringMode} />
                        <div className="mt-1 text-[11.5px] text-vbs-muted">
                          {proctoringMode === 'BROWSER_GUARD'
                            ? `Đình chỉ ở ${formatNumberVN(maxViolations, 0)} vi phạm`
                            : 'Không khóa chuyển tab'}
                          {' · '}
                          {session.allowReviewAnswers ? (
                            <span className="inline-flex items-center gap-0.5 text-success">
                              <Eye className="h-3 w-3" /> Xem đáp án
                            </span>
                          ) : (
                            'Ẩn đáp án'
                          )}
                        </div>
                      </td>

                      <td className="vbs-tabular px-4 py-3.5 text-[12px]">
                        {session.stats ? (
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-brand">
                                {formatNumberVN(session.stats.inProgressCount, 0)} đang thi
                              </span>
                              <span>·</span>
                              <span className="font-semibold text-success">
                                {formatNumberVN(session.stats.submittedCount, 0)} đã nộp
                              </span>
                              {session.stats.suspendedCount > 0 ? (
                                <>
                                  <span>·</span>
                                  <span className="font-semibold text-danger">
                                    {formatNumberVN(session.stats.suspendedCount, 0)} đình chỉ
                                  </span>
                                </>
                              ) : null}
                            </div>
                            {pendingEssay > 0 ? (
                              <Badge variant="warning">
                                {formatNumberVN(pendingEssay, 0)} bài chờ chấm tự luận
                              </Badge>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-vbs-faint">Nhấn Giám sát để xem trực tiếp</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <SessionStatusBadge status={session.status} />
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMonitoringSession(session)}
                            className="vbs-btn vbs-btn-primary min-h-[34px] px-3 py-1.5 text-[12px]"
                          >
                            <Activity className="h-3.5 w-3.5" />
                            Giám sát &amp; Chấm bài
                          </button>

                          {session.status !== 'OPEN' ? (
                            <button
                              type="button"
                              disabled={toggleStatusMutation.isPending}
                              onClick={() =>
                                toggleStatusMutation.mutate({
                                  sessionId: session.id,
                                  nextStatus: 'OPEN',
                                })
                              }
                              className="vbs-btn vbs-btn-secondary min-h-[34px] px-2.5 py-1.5 text-[12px]"
                              title="Mở phòng thi cho học viên"
                            >
                              <Play className="h-3.5 w-3.5 text-success" />
                              Mở ca
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={toggleStatusMutation.isPending}
                              onClick={() =>
                                toggleStatusMutation.mutate({
                                  sessionId: session.id,
                                  nextStatus: 'CLOSED',
                                })
                              }
                              className="vbs-btn vbs-btn-secondary min-h-[34px] px-2.5 py-1.5 text-[12px]"
                              title="Đóng ca thi"
                            >
                              <Lock className="h-3.5 w-3.5 text-danger" />
                              Đóng ca
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(session)}
                            className="vbs-btn vbs-btn-secondary min-h-[34px] px-2.5 py-1.5 text-[12px]"
                            aria-label="Cấu hình ca thi"
                            title="Cập nhật cấu hình ca thi"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tạo / Cập nhật Ca thi */}
      <ExamSessionFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingSession(null);
        }}
        session={editingSession}
        classes={classes}
        papers={papers}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['ops-exam-sessions'] });
        }}
      />

      {/* Modal Giám sát trực tuyến, Đình chỉ thi & Chấm tự luận */}
      <SessionMonitorModal
        open={Boolean(monitoringSession)}
        onClose={() => setMonitoringSession(null)}
        session={monitoringSession}
        onSessionChanged={() => {
          void queryClient.invalidateQueries({ queryKey: ['ops-exam-sessions'] });
        }}
      />
    </div>
  );
}

export default function ExamSessionsPage() {
  return (
    <PermissionGate
      permission="EXAM_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền tổ chức & giám sát ca thi"
          description="Chức năng này yêu cầu quyền EXAM_MANAGE theo ma trận phân quyền RBAC của VBS–TKV."
        />
      }
    >
      <ExamSessionsContent />
    </PermissionGate>
  );
}
