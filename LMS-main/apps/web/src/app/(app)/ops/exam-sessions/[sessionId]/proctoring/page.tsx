'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  FilePenLine,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  EXAM_SESSION_STATUS_LABELS_VN,
  type ApiSuccessResponse,
  type ExamSessionDto,
  type ExamSessionMonitorDto,
  type ExamSessionProctoringItemDto,
  type ExamSessionStatus,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
  formatTimeVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  extractOpsError,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
} from '@/components/ops/OpsUi';
import {
  AttemptStatusBadge,
  EssayGradingModal,
  formatViolationTypeVN,
  matchesExamSearchVN,
  ProctoringModeBadge,
  SessionStatusBadge,
} from '@/components/exams-ops';
import {
  CandidateProctorGrid,
  type LiveViolationLogEntry,
  ViolationEventFeed,
} from '@/components/attendance-proctor';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  createProctoringSocket,
  PROCTORING_SOCKET_STATUS_LABELS_VN,
  type ProctoringSocket,
  type ProctoringSocketStatus,
} from '@/lib/proctoring-socket';

/** Khi WebSocket đang trực tiếp, vẫn đối soát REST thưa (60s) để chống lệch trạng thái */
const WS_SAFETY_RECONCILE_MS = 60_000;
/** Polling dự phòng khi WebSocket mất kết nối */
const FALLBACK_POLL_MS = 5000;

function upsertProctoringItem(
  list: ExamSessionProctoringItemDto[],
  item: ExamSessionProctoringItemDto
): ExamSessionProctoringItemDto[] {
  const idx = list.findIndex((a) => a.attemptId === item.attemptId);
  if (idx === -1) return [...list, item];
  const next = list.slice();
  next[idx] = { ...list[idx], ...item };
  return next;
}

function RealtimeConnectionBadge({
  status,
  fallbackPolling,
}: {
  status: ProctoringSocketStatus;
  fallbackPolling: boolean;
}) {
  if (status === 'open') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger-50 px-2.5 py-0.5 text-[11.5px] font-bold text-danger"
        title="Sự kiện vi phạm / đình chỉ / nộp bài được đẩy tức thời qua WebSocket /ws/proctoring"
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
        TRỰC TIẾP · WebSocket
      </span>
    );
  }
  if (status === 'connecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-bold text-brand">
        <Loader2 className="h-3 w-3 animate-spin" />
        {PROCTORING_SOCKET_STATUS_LABELS_VN.connecting}
      </span>
    );
  }
  const label =
    status === 'reconnecting'
      ? 'Mất kết nối thời gian thực — đang thử lại'
      : PROCTORING_SOCKET_STATUS_LABELS_VN[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-50 px-2.5 py-0.5 text-[11.5px] font-bold text-[#9A6310]"
      title="Kênh WebSocket không khả dụng — màn hình chuyển sang chế độ dự phòng tự làm mới định kỳ"
    >
      <WifiOff className="h-3 w-3" />
      {label}
      {fallbackPolling ? ' · Dự phòng làm mới 5s' : ' · Dự phòng đang tắt'}
    </span>
  );
}

type ProctorFilterKey =
  | 'ALL'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'WARNED'
  | 'SUSPENDED'
  | 'PENDING_ESSAY';

const PROCTOR_FILTERS: Array<{ key: ProctorFilterKey; label: string }> = [
  { key: 'ALL', label: 'Tất cả thí sinh' },
  { key: 'IN_PROGRESS', label: 'Đang làm bài' },
  { key: 'WARNED', label: 'Có cảnh báo vi phạm' },
  { key: 'SUBMITTED', label: 'Đã nộp bài' },
  { key: 'SUSPENDED', label: 'Đã đình chỉ' },
  { key: 'PENDING_ESSAY', label: 'Chờ chấm tự luận' },
];

export default function LiveExamProctoringPage() {
  return (
    <PermissionGate
      permission="EXAM_PROCTOR"
      fallback={
        <OpsAccessDenied
          title="Không có quyền Giám sát Thi Trực tuyến"
          description="Bảng điều khiển giám sát phòng thi thời gian thực và đình chỉ bài làm vi phạm quy chế yêu cầu quyền Giám sát thi (EXAM_PROCTOR) dành cho Giảng viên (GV) hoặc CBQL Đào tạo."
        />
      }
    >
      <LiveExamProctoringWorkspace />
    </PermissionGate>
  );
}

function LiveExamProctoringWorkspace() {
  const params = useParams<{ sessionId?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageExam = hasPermission('EXAM_MANAGE');

  const routeSessionParam = decodeURIComponent(String(params?.sessionId ?? '')).trim();

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [autoRefresh5s, setAutoRefresh5s] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [filter, setFilter] = useState<ProctorFilterKey>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [suspendingTarget, setSuspendingTarget] =
    useState<ExamSessionProctoringItemDto | null>(null);
  const [suspendReason, setSuspendReason] = useState<string>(
    'Vi phạm quy chế phòng thi trực tuyến vượt ngưỡng cho phép (chuyển tab / rời cửa sổ)'
  );
  const [gradingAttemptId, setGradingAttemptId] = useState<string | null>(null);
  const [detectedTimestamps, setDetectedTimestamps] = useState<Record<string, string>>({});
  const prevCountsRef = useRef<Record<string, string>>({});

  // 1. Tải danh sách ca thi để tự chọn ca OPEN đầu tiên khi URL là /ops/exam-sessions/live/proctoring
  const sessionsQuery = useQuery({
    queryKey: ['ops-proctoring-exam-sessions'],
    queryFn: async () => (await apiClient.listExamSessions({ limit: 200 })).data ?? [],
  });

  const sessions: ExamSessionDto[] = useMemo(
    () => sessionsQuery.data ?? [],
    [sessionsQuery.data]
  );

  useEffect(() => {
    if (sessions.length === 0) return;

    if (selectedSessionId && sessions.some((s) => s.id === selectedSessionId)) {
      return;
    }

    if (routeSessionParam && routeSessionParam.toLowerCase() !== 'live') {
      const exact = sessions.find((s) => s.id === routeSessionParam);
      if (exact) {
        setSelectedSessionId(exact.id);
        return;
      }
    }

    const firstOpen =
      sessions.find((s) => s.status === 'OPEN') ??
      sessions.find((s) => s.status === 'SCHEDULED') ??
      sessions[0];

    if (firstOpen) {
      setSelectedSessionId(firstOpen.id);
    }
  }, [sessions, routeSessionParam, selectedSessionId]);

  // 2. Kênh WebSocket /ws/proctoring là nguồn dữ liệu chính; polling 5s chỉ là dự phòng khi mất kết nối
  const socketRef = useRef<ProctoringSocket | null>(null);
  const [wsStatus, setWsStatus] = useState<ProctoringSocketStatus>('idle');
  const wsLive = wsStatus === 'open';

  useEffect(() => {
    const socket = createProctoringSocket({ onStatusChange: setWsStatus });
    socketRef.current = socket;
    socket.connect();
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !selectedSessionId) return;
    const sessionId = selectedSessionId;
    socket.joinSession(sessionId);

    type MonitorCache = ApiSuccessResponse<ExamSessionMonitorDto>;
    type AttemptsCache = ApiSuccessResponse<ExamSessionProctoringItemDto[]>;

    const offJoined = socket.on('proctor:joined', (payload) => {
      if (payload.sessionId !== sessionId) return;
      queryClient.setQueryData<MonitorCache>(
        ['ops-live-proctor-monitor', sessionId],
        (old) => (old ? { ...old, data: payload.snapshot } : old)
      );
    });

    const offUpdate = socket.on('proctor:session-update', (payload) => {
      if (payload.sessionId !== sessionId) return;
      const { candidateEvent, attempt, counters } = payload;

      queryClient.setQueryData<MonitorCache>(
        ['ops-live-proctor-monitor', sessionId],
        (old) =>
          old
            ? {
                ...old,
                data: {
                  ...old.data,
                  serverNow: payload.serverNow,
                  counters: { ...old.data.counters, ...counters },
                  attempts: upsertProctoringItem(old.data.attempts ?? [], attempt),
                },
              }
            : old
      );
      queryClient.setQueryData<AttemptsCache>(
        ['ops-live-proctor-attempts', sessionId],
        (old) => (old ? { ...old, data: upsertProctoringItem(old.data ?? [], attempt) } : old)
      );

      if (candidateEvent.kind === 'VIOLATION' || candidateEvent.kind === 'SUSPENDED') {
        setDetectedTimestamps((prev) => ({
          ...prev,
          [candidateEvent.attemptId]: candidateEvent.occurredAt,
        }));
      }
      if (candidateEvent.kind === 'SUSPENDED') {
        toast.warning(
          'Thí sinh đã bị đình chỉ thi',
          `${candidateEvent.learnerName}${candidateEvent.unitName ? ` (${candidateEvent.unitName})` : ''} — ${candidateEvent.violationCount}/${candidateEvent.maxViolations} lần vi phạm.`
        );
      }
    });

    const offError = socket.on('ws:error', (payload) => {
      if (payload.event === 'proctor:join') {
        toast.error('Không thể theo dõi ca thi qua kênh thời gian thực', payload.message);
      }
    });

    return () => {
      offJoined();
      offUpdate();
      offError();
      socket.leaveSession(sessionId);
    };
  }, [selectedSessionId, queryClient]);

  const pollIntervalMs: number | false = !selectedSessionId
    ? false
    : wsLive
      ? WS_SAFETY_RECONCILE_MS
      : autoRefresh5s
        ? FALLBACK_POLL_MS
        : false;

  const monitorQuery = useQuery({
    queryKey: ['ops-live-proctor-monitor', selectedSessionId],
    queryFn: () => apiClient.getExamSessionMonitor(selectedSessionId),
    enabled: Boolean(selectedSessionId),
    refetchInterval: pollIntervalMs,
  });

  const attemptsQuery = useQuery({
    queryKey: ['ops-live-proctor-attempts', selectedSessionId],
    queryFn: () => apiClient.listExamSessionAttempts(selectedSessionId),
    enabled: Boolean(selectedSessionId),
    refetchInterval: pollIntervalMs,
  });

  const baseSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const liveSession = monitorQuery.data?.data?.session ?? baseSession;
  const serverNowIso = monitorQuery.data?.data?.serverNow ?? null;

  // Hợp nhất danh sách bài làm từ cả /monitor và /attempts
  const attempts: ExamSessionProctoringItemDto[] = useMemo(() => {
    const fromMonitor = monitorQuery.data?.data?.attempts ?? [];
    const fromList = attemptsQuery.data?.data ?? [];
    if (fromList.length === 0) return fromMonitor;
    if (fromMonitor.length === 0) return fromList;

    const merged = new Map<string, ExamSessionProctoringItemDto>();
    for (const item of fromMonitor) {
      merged.set(item.attemptId, item);
    }
    for (const item of fromList) {
      const existing = merged.get(item.attemptId);
      merged.set(item.attemptId, existing ? { ...existing, ...item } : item);
    }
    return Array.from(merged.values());
  }, [monitorQuery.data?.data?.attempts, attemptsQuery.data?.data]);

  const attemptsById = useMemo(
    () => new Map(attempts.map((a) => [a.attemptId, a])),
    [attempts]
  );

  // Ghi nhận mốc thời gian phát hiện vi phạm mới qua các chu kỳ poll 5 giây
  useEffect(() => {
    if (attempts.length === 0) return;
    const nowIso = serverNowIso || new Date().toISOString();
    const updates: Record<string, string> = {};

    for (const item of attempts) {
      const signature = `${item.violationCount ?? 0}:${item.status}:${item.lastViolationType ?? ''}`;
      if ((item.violationCount ?? 0) > 0 || item.status === 'SUSPENDED') {
        if (prevCountsRef.current[item.attemptId] !== signature) {
          prevCountsRef.current[item.attemptId] = signature;
          updates[item.attemptId] = item.submittedAt || nowIso;
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      setDetectedTimestamps((prev) => ({ ...prev, ...updates }));
    }
  }, [attempts, serverNowIso]);

  // 4 Chỉ số đếm Live cốt lõi
  const counters = useMemo(() => {
    const raw = monitorQuery.data?.data?.counters;
    const pendingEssay = attempts.filter((a) => a.requiresManualGrading).length;
    if (raw) {
      return {
        totalAttempts: raw.totalAttempts ?? attempts.length,
        inProgress: raw.inProgress,
        submitted: raw.submitted,
        warned: raw.warned,
        suspended: raw.suspended,
        pendingEssayGrading: raw.pendingEssayGrading ?? pendingEssay,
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
      pendingEssayGrading: pendingEssay,
    };
  }, [monitorQuery.data?.data?.counters, attempts]);

  // Dòng sự kiện nhật ký vi phạm sắp xếp ưu tiên đang thi có vi phạm cao -> đã đình chỉ
  const violationLogEntries: LiveViolationLogEntry[] = useMemo(() => {
    const defaultMax = liveSession?.maxViolations ?? 3;
    return attempts
      .filter((a) => (a.violationCount ?? 0) > 0 || a.status === 'SUSPENDED')
      .map((a) => ({
        id: `${a.attemptId}-${a.violationCount}-${a.status}`,
        attemptId: a.attemptId,
        learnerFullName: a.learnerFullName || a.learnerId,
        learnerEmployeeCode: a.learnerEmployeeCode,
        learnerOrgName: a.learnerOrgName,
        violationCount: a.violationCount ?? 0,
        maxViolations: a.maxViolations ?? defaultMax,
        violationType: a.lastViolationType ?? 'TAB_SWITCH',
        isSuspended: a.status === 'SUSPENDED',
        detectedAt: detectedTimestamps[a.attemptId] || a.submittedAt || a.startedAt,
      }))
      .sort((x, y) => {
        if (x.isSuspended !== y.isSuspended) return x.isSuspended ? 1 : -1;
        if (y.violationCount !== x.violationCount) {
          return y.violationCount - x.violationCount;
        }
        return Date.parse(y.detectedAt) - Date.parse(x.detectedAt);
      });
  }, [attempts, liveSession?.maxViolations, detectedTimestamps]);

  // Lọc và sắp xếp danh sách thí sinh
  const filteredAttempts = useMemo(() => {
    return attempts
      .filter((item) => {
        if (filter === 'IN_PROGRESS' && item.status !== 'IN_PROGRESS') return false;
        if (
          filter === 'SUBMITTED' &&
          item.status !== 'SUBMITTED' &&
          item.status !== 'AUTO_SUBMITTED'
        ) {
          return false;
        }
        if (filter === 'WARNED' && (item.violationCount ?? 0) <= 0) return false;
        if (filter === 'SUSPENDED' && item.status !== 'SUSPENDED') return false;
        if (filter === 'PENDING_ESSAY' && !item.requiresManualGrading) return false;

        if (searchQuery.trim()) {
          const haystack = `${item.learnerFullName ?? ''} ${item.learnerEmployeeCode ?? ''} ${item.learnerOrgName ?? ''}`;
          if (!matchesExamSearchVN(haystack, searchQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Đưa thí sinh đang thi có vi phạm lên đầu để giám thị chú ý ngay
        const aPriority =
          a.status === 'IN_PROGRESS' && (a.violationCount ?? 0) > 0
            ? 0
            : a.status === 'IN_PROGRESS'
              ? 1
              : a.status === 'SUSPENDED'
                ? 2
                : 3;
        const bPriority =
          b.status === 'IN_PROGRESS' && (b.violationCount ?? 0) > 0
            ? 0
            : b.status === 'IN_PROGRESS'
              ? 1
              : b.status === 'SUSPENDED'
                ? 2
                : 3;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return (b.violationCount ?? 0) - (a.violationCount ?? 0);
      });
  }, [attempts, filter, searchQuery]);

  const handleSelectSession = (nextSessionId: string) => {
    setSelectedSessionId(nextSessionId);
    setSuspendingTarget(null);
    router.replace(`/ops/exam-sessions/${encodeURIComponent(nextSessionId)}/proctoring`);
  };

  const refreshImmediately = () => {
    void Promise.all([
      sessionsQuery.refetch(),
      selectedSessionId ? monitorQuery.refetch() : Promise.resolve(),
      selectedSessionId ? attemptsQuery.refetch() : Promise.resolve(),
    ]);
  };

  // Mutation Mở / Đóng ca thi
  const sessionStatusMutation = useMutation({
    mutationFn: (nextStatus: ExamSessionStatus) => {
      if (!selectedSessionId) throw new Error('Chưa chọn ca thi.');
      return apiClient.updateExamSession(selectedSessionId, { status: nextStatus });
    },
    onSuccess: (res) => {
      toast.success(
        res.data.status === 'OPEN'
          ? 'Đã mở ca thi trực tuyến cho thí sinh vào làm bài'
          : 'Đã đóng ca thi trực tuyến'
      );
      void queryClient.invalidateQueries({ queryKey: ['ops-proctoring-exam-sessions'] });
      refreshImmediately();
    },
    onError: (err) => {
      toast.error('Không thể cập nhật trạng thái ca thi', extractOpsError(err).message);
    },
  });

  // Mutation Đình chỉ thi tức thời
  const suspendMutation = useMutation({
    mutationFn: async () => {
      if (!suspendingTarget) throw new Error('Chưa chọn bài thi cần đình chỉ.');
      return apiClient.suspendExamAttempt(suspendingTarget.attemptId, {
        reason:
          suspendReason.trim() ||
          'Đình chỉ thi tức thời theo quyết định của giám thị ca thi',
      });
    },
    onSuccess: () => {
      toast.warning(
        'Đã đình chỉ bài thi tức thời',
        `Thí sinh ${suspendingTarget?.learnerFullName ?? ''} đã bị khóa bài làm.`
      );
      setSuspendingTarget(null);
      refreshImmediately();
    },
    onError: (err) => {
      toast.error('Không thể đình chỉ lượt thi', extractOpsError(err).message);
    },
  });

  const isFetchingLive =
    sessionsQuery.isFetching || monitorQuery.isFetching || attemptsQuery.isFetching;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <OpsBreadcrumb
        items={[
          { label: 'Tổ chức ca thi', href: '/ops/exam-sessions' },
          {
            label: liveSession
              ? `Giám sát thi trực tuyến — ${liveSession.title || liveSession.classCode || 'Ca thi'}`
              : 'Giám sát thi trực tuyến',
          },
        ]}
      />

      {/* Header Bảng điều khiển Giám sát Thi Trực tuyến kèm Dropdown chuyển ca thi */}
      <header className="vbs-card p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-bold tracking-tight text-vbs-text">
                Bảng điều khiển Giám sát Thi Trực tuyến
              </h1>
              {liveSession ? (
                <>
                  <SessionStatusBadge status={liveSession.status} />
                  <ProctoringModeBadge mode={liveSession.proctoringMode} />
                </>
              ) : null}
              <RealtimeConnectionBadge status={wsStatus} fallbackPolling={autoRefresh5s} />
            </div>

            <p className="mt-1 text-[13.5px] text-vbs-muted">
              {liveSession ? (
                <>
                  Lớp <strong>{liveSession.classCode || liveSession.className || '—'}</strong> · Mã đề{' '}
                  <strong>{liveSession.paperCode || liveSession.paperId}</strong> · Thời lượng{' '}
                  {formatNumberVN(liveSession.durationMinutes, 0)} phút · Điểm đạt ≥{' '}
                  {formatPercentVN(liveSession.passingScorePct, 0)} · Ngưỡng đình chỉ:{' '}
                  <strong>{formatNumberVN(liveSession.maxViolations, 0)} lần vi phạm</strong>
                  {serverNowIso ? ` · Đồng bộ lúc ${formatTimeVN(serverNowIso)}` : ''}
                </>
              ) : (
                'Theo dõi tiến độ làm bài, cảnh báo chuyển tab / thoát toàn màn hình (Browser Guard) và đình chỉ thi tức thời.'
              )}
            </p>
          </div>

          {/* Bộ chọn chuyển ca thi + Điều khiển 5s + Nút làm mới tức thì */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="proctor-session-switcher"
                className="whitespace-nowrap text-[12.5px] font-semibold text-vbs-muted"
              >
                Ca thi:
              </label>
              <select
                id="proctor-session-switcher"
                value={selectedSessionId}
                onChange={(e) => handleSelectSession(e.target.value)}
                disabled={sessionsQuery.isLoading || sessions.length === 0}
                className="vbs-input h-10 min-w-[250px] max-w-[360px] font-semibold text-vbs-text"
              >
                {sessions.length === 0 ? (
                  <option value="">Chưa có ca thi nào</option>
                ) : (
                  sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{EXAM_SESSION_STATUS_LABELS_VN[s.status]}] {s.title || s.classCode || s.id}{' '}
                      {s.paperCode ? `(${s.paperCode})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setAutoRefresh5s((v) => !v)}
              className="vbs-btn vbs-btn-secondary"
              title={
                autoRefresh5s
                  ? 'Tắt polling dự phòng 5 giây (dùng khi WebSocket mất kết nối)'
                  : 'Bật polling dự phòng 5 giây khi WebSocket mất kết nối'
              }
            >
              {autoRefresh5s ? (
                <>
                  <Pause className="h-4 w-4 text-accent" />
                  Dự phòng: 5s
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4 text-brand" />
                  Bật dự phòng 5s
                </>
              )}
            </button>

            <button
              type="button"
              onClick={refreshImmediately}
              disabled={isFetchingLive}
              className="vbs-btn vbs-btn-primary"
            >
              <RefreshCw className={cn('h-4 w-4', isFetchingLive && 'animate-spin')} />
              Làm mới tức thì
            </button>

            {canManageExam && liveSession ? (
              liveSession.status !== 'OPEN' ? (
                <button
                  type="button"
                  onClick={() => sessionStatusMutation.mutate('OPEN')}
                  disabled={sessionStatusMutation.isPending}
                  className="vbs-btn vbs-btn-secondary"
                >
                  <Play className="h-4 w-4 text-success" />
                  Mở ca thi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sessionStatusMutation.mutate('CLOSED')}
                  disabled={sessionStatusMutation.isPending}
                  className="vbs-btn vbs-btn-secondary"
                >
                  <Lock className="h-4 w-4 text-danger" />
                  Đóng ca thi
                </button>
              )
            ) : null}
          </div>
        </div>
      </header>

      {sessionsQuery.isError ? (
        <OpsErrorBanner
          error={sessionsQuery.error}
          onRetry={() => void sessionsQuery.refetch()}
        />
      ) : null}

      {monitorQuery.isError && attemptsQuery.isError ? (
        <OpsErrorBanner
          error={monitorQuery.error ?? attemptsQuery.error}
          onRetry={refreshImmediately}
        />
      ) : null}

      {/* 4 Thẻ đếm Live thời gian thực */}
      <section className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <OpsKpiCard
          label="Đang làm bài"
          value={counters.inProgress}
          subtitle={`Trên tổng số ${formatNumberVN(counters.totalAttempts, 0)} lượt vào thi`}
          tone="brand"
          icon={<Activity className="h-5 w-5" />}
          loading={monitorQuery.isLoading && attemptsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đã nộp bài"
          value={counters.submitted}
          subtitle={
            counters.pendingEssayGrading > 0
              ? `${formatNumberVN(counters.pendingEssayGrading, 0)} bài chờ chấm tự luận`
              : 'Bao gồm nộp chủ động & thu tự động'
          }
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
          loading={monitorQuery.isLoading && attemptsQuery.isLoading}
        />
        <OpsKpiCard
          label="Cảnh báo vi phạm chuyển tab"
          value={counters.warned}
          subtitle="Phát hiện bởi Browser Guard (rời tab / cửa sổ)"
          tone="amber"
          icon={<ShieldAlert className="h-5 w-5" />}
          loading={monitorQuery.isLoading && attemptsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đã đình chỉ"
          value={counters.suspended}
          subtitle="Vượt ngưỡng vi phạm hoặc giám thị khóa bài"
          tone="red"
          icon={<Ban className="h-5 w-5" />}
          loading={monitorQuery.isLoading && attemptsQuery.isLoading}
        />
      </section>

      {/* Khung xác nhận lập biên bản Đình chỉ thi tức thời */}
      {suspendingTarget ? (
        <section
          role="alert"
          className="rounded-vbs border-2 border-danger/50 bg-danger-50 p-4 shadow-vbs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-danger" />
            <div className="flex-1 space-y-2.5">
              <div>
                <h2 className="text-[15px] font-bold text-danger">
                  Xác nhận đình chỉ thi tức thời — Thí sinh{' '}
                  {suspendingTarget.learnerFullName}
                  {suspendingTarget.learnerEmployeeCode
                    ? ` (MS: ${suspendingTarget.learnerEmployeeCode})`
                    : ''}
                </h2>
                <p className="mt-0.5 text-[13px] text-vbs-text">
                  Phiên làm bài của thí sinh sẽ bị khóa ngay lập tức sang trạng thái{' '}
                  <strong>Bị đình chỉ</strong> (hiện đã ghi nhận{' '}
                  <strong>
                    {formatNumberVN(suspendingTarget.violationCount ?? 0, 0)}/
                    {formatNumberVN(
                      suspendingTarget.maxViolations ?? liveSession?.maxViolations ?? 3,
                      0
                    )}{' '}
                    lần vi phạm
                  </strong>
                  ) và lưu bất biến vào Nhật ký kiểm toán (Audit Log).
                </p>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="text"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Nhập lý do lập biên bản đình chỉ thi..."
                  className="vbs-input flex-1 bg-white"
                />
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSuspendingTarget(null)}
                    disabled={suspendMutation.isPending}
                    className="vbs-btn vbs-btn-secondary"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => suspendMutation.mutate()}
                    disabled={suspendMutation.isPending}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-danger px-4 py-2 text-[13px] font-bold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {suspendMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Ban className="h-4 w-4" />
                    )}
                    Đình chỉ bài thi ngay
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Khu vực giám sát chính: Lưới thí sinh (9/12) + Nhật ký sự kiện vi phạm (3/12) */}
      {sessionsQuery.isLoading ? (
        <div className="grid gap-5 xl:grid-cols-12">
          <Skeleton className="h-[480px] xl:col-span-9" />
          <Skeleton className="h-[480px] xl:col-span-3" />
        </div>
      ) : !liveSession ? (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title="Chưa có ca thi nào để giám sát"
          description="Vui lòng lập lịch và mở ca thi tại phân hệ Tổ chức ca thi để bắt đầu giám sát phòng thi trực tuyến."
        />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-12">
          {/* Cột chính (9/12): Lưới thẻ thí sinh trực quan / Bảng chi tiết */}
          <section className="vbs-card overflow-hidden p-4 sm:p-5 xl:col-span-9">
            <div className="mb-4 flex flex-col gap-3 border-b border-vbs-border pb-4 lg:flex-row lg:items-center lg:justify-between">
              {/* Bộ lọc trạng thái thí sinh */}
              <div className="flex flex-wrap items-center gap-1.5">
                {PROCTOR_FILTERS.map((item) => {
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

              {/* Tìm kiếm tiếng Việt + Đổi kiểu hiển thị Lưới / Bảng */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative block flex-1 sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm thí sinh, mã NV, đơn vị..."
                    className="vbs-input h-9 pl-9 text-[13px]"
                  />
                </label>

                <div
                  role="group"
                  aria-label="Chế độ hiển thị danh sách thí sinh"
                  className="inline-flex rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('GRID')}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-semibold transition-colors',
                      viewMode === 'GRID'
                        ? 'bg-white text-brand shadow-sm'
                        : 'text-vbs-muted hover:text-vbs-text'
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Lưới thẻ
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('TABLE')}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-semibold transition-colors',
                      viewMode === 'TABLE'
                        ? 'bg-white text-brand shadow-sm'
                        : 'text-vbs-muted hover:text-vbs-text'
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    Bảng
                  </button>
                </div>
              </div>
            </div>

            {monitorQuery.isLoading && attemptsQuery.isLoading ? (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <Skeleton key={idx} className="h-52 w-full" />
                ))}
              </div>
            ) : filteredAttempts.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title={
                  attempts.length === 0
                    ? 'Chưa có thí sinh nào vào phòng thi'
                    : 'Không có thí sinh khớp bộ lọc hiện tại'
                }
                description={
                  attempts.length === 0
                    ? 'Ngay khi học viên bắt đầu bài thi, thẻ giám sát trực quan và cảnh báo Browser Guard sẽ hiển thị tức thời qua kênh thời gian thực (dự phòng làm mới 5 giây khi mất kết nối).'
                    : 'Thử chuyển bộ lọc về Tất cả thí sinh hoặc xóa từ khóa tìm kiếm.'
                }
              />
            ) : viewMode === 'GRID' ? (
              <CandidateProctorGrid
                attempts={filteredAttempts}
                defaultMaxViolations={liveSession.maxViolations}
                onRequestSuspend={(target) => {
                  setSuspendingTarget(target);
                  setSuspendReason(
                    'Vi phạm quy chế phòng thi trực tuyến vượt ngưỡng cho phép (chuyển tab / rời cửa sổ)'
                  );
                }}
                onRequestEssayGrade={(attemptId) => setGradingAttemptId(attemptId)}
              />
            ) : (
              <div className="overflow-x-auto rounded-vbs border border-vbs-border">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-3.5 py-2.5">Thí sinh &amp; Đơn vị</th>
                      <th className="px-3.5 py-2.5">Trạng thái</th>
                      <th className="px-3.5 py-2.5">Tiến độ câu</th>
                      <th className="px-3.5 py-2.5">Vi phạm Browser Guard</th>
                      <th className="px-3.5 py-2.5">Điểm / Kết quả</th>
                      <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border bg-vbs-surface">
                    {filteredAttempts.map((item) => {
                      const maxV =
                        item.maxViolations ?? liveSession.maxViolations ?? 3;
                      const vCount = item.violationCount ?? 0;
                      const pct =
                        item.totalQuestions > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (item.answeredCount / item.totalQuestions) * 100
                              )
                            )
                          : 0;

                      return (
                        <tr
                          key={item.attemptId}
                          className={cn(
                            'hover:bg-brand-50/30',
                            item.status === 'SUSPENDED' && 'bg-danger-50/35'
                          )}
                        >
                          <td className="px-3.5 py-3">
                            <div className="font-bold text-vbs-text">
                              {item.learnerFullName || item.learnerId}
                            </div>
                            <div className="text-[11.5px] text-vbs-muted">
                              {item.learnerEmployeeCode
                                ? `${item.learnerEmployeeCode} · `
                                : ''}
                              {item.learnerOrgName || 'Đơn vị TKV'} · Lượt #{item.attemptNo}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <AttemptStatusBadge status={item.status} />
                            <div className="vbs-tabular mt-1 text-[11px] text-vbs-faint">
                              {formatDateTimeVN(item.submittedAt || item.startedAt)}
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="vbs-tabular font-semibold">
                              {formatNumberVN(item.answeredCount, 0)}/
                              {formatNumberVN(item.totalQuestions, 0)} câu
                            </div>
                            <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-vbs-border">
                              <div
                                className="h-full rounded-full bg-brand"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3.5 py-3">
                            <Badge
                              variant={
                                item.status === 'SUSPENDED'
                                  ? 'danger'
                                  : vCount > 0
                                    ? 'warning'
                                    : 'success'
                              }
                            >
                              {formatNumberVN(vCount, 0)} / {formatNumberVN(maxV, 0)} lần
                            </Badge>
                            {item.lastViolationType ? (
                              <div className="mt-1 text-[11px] text-[#B4791A]">
                                {formatViolationTypeVN(item.lastViolationType)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3.5 py-3">
                            {item.requiresManualGrading ? (
                              <Badge variant="warning">Chờ chấm tự luận</Badge>
                            ) : item.score !== null && item.score !== undefined ? (
                              <span className="vbs-tabular font-bold text-vbs-text">
                                {formatNumberVN(item.score, 2)}/
                                {formatNumberVN(item.maxScore ?? 10, 2)} (
                                {formatPercentVN(item.percentage ?? 0, 1)})
                              </span>
                            ) : (
                              <span className="text-[12px] text-vbs-faint">
                                Đang làm bài
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            {item.status === 'IN_PROGRESS' ? (
                              <button
                                type="button"
                                onClick={() => setSuspendingTarget(item)}
                                className="inline-flex min-h-[30px] items-center gap-1 rounded-[7px] border border-danger/35 bg-danger-50 px-2.5 py-1 text-[11.5px] font-semibold text-danger hover:bg-danger hover:text-white"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                Đình chỉ thi
                              </button>
                            ) : item.requiresManualGrading ? (
                              <button
                                type="button"
                                onClick={() => setGradingAttemptId(item.attemptId)}
                                className="vbs-btn vbs-btn-primary min-h-[30px] px-2.5 py-1 text-[11.5px]"
                              >
                                <FilePenLine className="h-3.5 w-3.5" />
                                Chấm tự luận
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Cột phải (3/12): Nhật ký sự kiện vi phạm thời gian thực */}
          <div className="xl:col-span-3">
            <ViolationEventFeed
              entries={violationLogEntries}
              attemptsById={attemptsById}
              onRequestSuspend={(target) => {
                setSuspendingTarget(target);
                setSuspendReason(
                  'Vi phạm quy chế phòng thi trực tuyến vượt ngưỡng cho phép (chuyển tab / rời cửa sổ)'
                );
              }}
            />
          </div>
        </div>
      )}

      {/* Modal chấm câu tự luận */}
      <EssayGradingModal
        open={Boolean(gradingAttemptId)}
        onClose={() => setGradingAttemptId(null)}
        attemptId={gradingAttemptId}
        onGraded={() => refreshImmediately()}
      />
    </div>
  );
}
