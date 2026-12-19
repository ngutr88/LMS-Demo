'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Database,
  Flag,
  Loader2,
  RefreshCw,
  Send,
  WifiOff,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DEFAULT_EXAM_MAX_VIOLATIONS,
  DEFAULT_EXAM_PROCTORING_MODE,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  type ExamAnswerSyncSource,
  type ExamProctoringMode,
  type ExamRoomQuestionDto,
  type ExamStartDto,
  type ExamViolationType,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  BrowserGuardMonitor,
  ExamQuestionRenderer,
  ExamSuspendedLockScreen,
  QuestionPalette,
  ReportQuestionModal,
  ServerClockTimer,
  SubmitExamConfirmModal,
  computeServerClockOffsetMs,
  formatSyncClockVN,
  isExamQuestionAnswered,
} from '@/components/exams-learner';
import {
  clearExamAttemptBuffer,
  getExamAttemptBuffer,
  isIndexedDbFallbackMode,
  markExamAttemptSynced,
  saveExamAttemptBuffer,
  subscribeExamBufferOnlineResync,
} from '@/lib/exam-indexeddb';
import { toast } from '@/stores/toast-store';
import { useAuthStore } from '@/stores/auth-store';
import { examResultKey } from '@/lib/exam-result-query';
import { cn } from '@/lib/cn';

/** Debounce đẩy đáp án lên Server khi thí sinh chọn/gõ liên tục */
const REALTIME_SAVE_DEBOUNCE_MS = 1200;
/** Chu kỳ heartbeat / đồng bộ định kỳ lên Server khi có thay đổi chưa đồng bộ */
const PERIODIC_SAVE_INTERVAL_MS = 15000;

type SyncBadgeState = 'IDLE' | 'SAVING' | 'SYNCED' | 'OFFLINE_BUFFERED' | 'ERROR_BUFFERED';

interface ActiveExamRoomState {
  attemptId: string;
  attemptNo: number;
  sessionTitle: string;
  courseTitle: string;
  classCode: string;
  expiresAt: string;
  proctoringMode: ExamProctoringMode;
  maxViolations: number;
  questions: ExamRoomQuestionDto[];
}

function ExamRoomContent() {
  const params = useParams<{ sessionId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const activeRole = useAuthStore((s) => s.activeRole);

  const sessionId = Array.isArray(params?.sessionId)
    ? params.sessionId[0]
    : (params?.sessionId ?? '');
  const queryEnrollmentId = searchParams.get('enrollmentId')?.trim() ?? '';

  // Nếu học viên mở trực tiếp `/learner/exams/[sessionId]/room` từ Sidebar mà chưa truyền `?enrollmentId=...`,
  // tự động tra cứu `listLearnerExamSessions()` để suy diễn `enrollmentId` hợp lệ của chính ca thi đó.
  const learnerSessionsFallbackQuery = useQuery({
    queryKey: ['learner-exam-sessions', 'resolve-enrollment', sessionId],
    queryFn: () => apiClient.listLearnerExamSessions(),
    enabled: Boolean(sessionId && !queryEnrollmentId),
  });

  const resolvedSessionItem = useMemo(() => {
    const list = learnerSessionsFallbackQuery.data?.data ?? [];
    if (list.length === 0) return null;
    const exact = list.find(
      (item) => item.sessionId === sessionId || item.id === sessionId
    );
    if (exact) return exact;
    // Nếu URL là slug mẫu từ Sidebar (ví dụ `ca-thi-atld`), ưu tiên ca đang làm dở hoặc ca OPEN đầu tiên
    return (
      list.find((item) => Boolean(item.activeAttemptId)) ??
      list.find((item) => item.status === 'OPEN' && item.canStart) ??
      null
    );
  }, [learnerSessionsFallbackQuery.data, sessionId]);

  const effectiveSessionId = resolvedSessionItem?.sessionId ?? sessionId;
  const effectiveEnrollmentId =
    queryEnrollmentId || (resolvedSessionItem?.enrollmentId ?? '');

  const [room, setRoom] = useState<ActiveExamRoomState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [syncState, setSyncState] = useState<SyncBadgeState>('IDLE');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingSync, setPendingSync] = useState<boolean>(false);

  const [violationCount, setViolationCount] = useState<number>(0);
  const [isSuspended, setIsSuspended] = useState<boolean>(false);
  const [lastViolationType, setLastViolationType] = useState<ExamViolationType | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [submitModalOpen, setSubmitModalOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Refs giữ snapshot mới nhất để callback async / interval 15s không đọc state cũ
  const answersRef = useRef<Record<string, unknown>>({});
  const flaggedRef = useRef<string[]>([]);
  const pendingSyncRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const isSuspendedRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const initializedAttemptRef = useRef<string | null>(null);

  answersRef.current = answers;
  flaggedRef.current = flaggedQuestionIds;
  pendingSyncRef.current = pendingSync;
  isSubmittingRef.current = isSubmitting;
  isSuspendedRef.current = isSuspended;

  const startQuery = useQuery({
    queryKey: ['learner-exam-start', effectiveSessionId, effectiveEnrollmentId],
    queryFn: () => apiClient.startExam(effectiveSessionId, effectiveEnrollmentId),
    enabled: Boolean(effectiveSessionId && effectiveEnrollmentId),
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Theo dõi trạng thái mạng online / offline của trình duyệt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOffline = () => {
      setIsOnline(false);
      setSyncState('OFFLINE_BUFFERED');
    };
    const handleOnline = () => {
      setIsOnline(true);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Điều hướng mượt sang trang Kết quả bài thi
  const navigateToResultPage = useCallback(
    async (attemptId: string, noticeTitle?: string, noticeDesc?: string) => {
      await clearExamAttemptBuffer(attemptId);
      if (noticeTitle) {
        toast.info(noticeTitle, noticeDesc);
      }
      router.replace(`/learner/exams/attempts/${encodeURIComponent(attemptId)}/result`);
    },
    [router]
  );

  // Đồng bộ đáp án & cờ đánh dấu lên Server
  const flushAnswersToServer = useCallback(
    async (source: ExamAnswerSyncSource = 'REALTIME') => {
      if (!room || isSubmittingRef.current || isSuspendedRef.current) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOnline(false);
        setSyncState('OFFLINE_BUFFERED');
        return;
      }

      const snapshotAnswers = { ...answersRef.current };
      const snapshotFlags = [...flaggedRef.current];
      const snapshotTimestamp = new Date().toISOString();

      // Schema yêu cầu có ít nhất 1 đáp án hoặc mảng flaggedQuestionIds được truyền tường minh
      setSyncState('SAVING');

      try {
        const res = await apiClient.saveExamAnswers(room.attemptId, {
          answers: snapshotAnswers,
          flaggedQuestionIds: snapshotFlags,
          clientTimestamp: snapshotTimestamp,
          syncSource: source,
        });

        const payload = res.data;
        if (payload.serverNow) {
          setClockOffsetMs(computeServerClockOffsetMs(payload.serverNow));
        }
        if (payload.expiresAt && payload.expiresAt !== room.expiresAt) {
          setRoom((prev) => (prev ? { ...prev, expiresAt: payload.expiresAt } : prev));
        }

        const updatedBuffer = await markExamAttemptSynced(room.attemptId, {
          syncedSnapshotUpdatedAt: snapshotTimestamp,
          serverSavedAt: payload.savedAt,
        });

        const stillDirty = Boolean(updatedBuffer?.pendingSync);
        setPendingSync(stillDirty);
        setLastSyncedAt(payload.savedAt || snapshotTimestamp);
        setSyncState(stillDirty ? 'SAVING' : 'SYNCED');

        if (payload.autoSubmitted) {
          await navigateToResultPage(
            room.attemptId,
            'Hệ thống đã tự động thu bài',
            'Thời gian làm bài đã kết thúc trên máy chủ khảo thí.'
          );
        }
      } catch (err) {
        if (isLmsApiError(err)) {
          if (err.code === 'EXAM_ATTEMPT_SUSPENDED') {
            setIsSuspended(true);
            setViolationCount((prev) => Math.max(prev, room.maxViolations));
            return;
          }
          if (
            err.code === 'EXAM_TIME_EXPIRED' ||
            err.code === 'EXAM_ATTEMPT_ALREADY_SUBMITTED'
          ) {
            await navigateToResultPage(
              room.attemptId,
              'Đã hết thời gian làm bài',
              'Bài thi của bạn đã được hệ thống thu tự động và chốt kết quả.'
            );
            return;
          }
        }

        const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        setIsOnline(!browserOffline);
        setSyncState(browserOffline ? 'OFFLINE_BUFFERED' : 'ERROR_BUFFERED');
      }
    },
    [room, navigateToResultPage]
  );

  // Khởi tạo phòng thi từ ExamStartDto + khôi phục dữ liệu mới hơn từ IndexedDB nếu từng rớt mạng
  useEffect(() => {
    const startData: ExamStartDto | undefined = startQuery.data?.data;
    if (!startData) return;

    const attempt = startData.attempt;
    if (initializedAttemptRef.current === attempt.id) return;
    initializedAttemptRef.current = attempt.id;

    // Nếu lượt thi đã nộp rồi thì chuyển thẳng sang trang kết quả
    if (attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED') {
      void navigateToResultPage(attempt.id);
      return;
    }

    const sessionMeta = startData.session;
    const proctoringMode = sessionMeta?.proctoringMode ?? DEFAULT_EXAM_PROCTORING_MODE;
    const maxViolations =
      attempt.maxViolations ?? sessionMeta?.maxViolations ?? DEFAULT_EXAM_MAX_VIOLATIONS;

    setClockOffsetMs(computeServerClockOffsetMs(startData.serverNow));
    setViolationCount(attempt.violationCount ?? 0);
    setIsSuspended(attempt.status === 'SUSPENDED');

    setRoom({
      attemptId: attempt.id,
      attemptNo: attempt.attemptNo,
      sessionTitle: sessionMeta?.title ?? 'Ca thi sát hạch trực tuyến VBS',
      courseTitle: sessionMeta?.courseTitle ?? sessionMeta?.className ?? 'Khóa đào tạo VBS',
      classCode: sessionMeta?.classCode ?? '',
      expiresAt: attempt.expiresAt,
      proctoringMode,
      maxViolations,
      questions: startData.questions,
    });

    // Hòa trộn dữ liệu Server với bộ đệm cục bộ IndexedDB (ưu tiên câu trả lời đang chờ đồng bộ trong IndexedDB)
    void (async () => {
      const serverAnswers = attempt.answers ?? {};
      const serverFlags = attempt.flaggedQuestionIds ?? [];
      const localBuffer = await getExamAttemptBuffer(attempt.id);

      if (localBuffer && localBuffer.pendingSync) {
        const mergedAnswers = {
          ...serverAnswers,
          ...localBuffer.answers,
        };
        const mergedFlags =
          localBuffer.flaggedQuestionIds.length > 0
            ? localBuffer.flaggedQuestionIds
            : serverFlags;

        setAnswers(mergedAnswers);
        setFlaggedQuestionIds(mergedFlags);
        setPendingSync(true);
        setLastSyncedAt(localBuffer.lastSyncedAt ?? null);

        await saveExamAttemptBuffer({
          attemptId: attempt.id,
          sessionId: attempt.sessionId,
          answers: mergedAnswers,
          flaggedQuestionIds: mergedFlags,
          pendingSync: true,
        });

        if (typeof navigator === 'undefined' || navigator.onLine) {
          toast.info(
            'Đã khôi phục bài làm từ thiết bị',
            'Đang đồng bộ bù các đáp án lưu ngoại tuyến lên máy chủ khảo thí...'
          );
          setTimeout(() => {
            void flushAnswersToServer('INDEXEDDB_RESYNC');
          }, 150);
        } else {
          setSyncState('OFFLINE_BUFFERED');
        }
      } else {
        setAnswers(serverAnswers);
        setFlaggedQuestionIds(serverFlags);
        setPendingSync(false);
        const nowIso = startData.serverNow || new Date().toISOString();
        setLastSyncedAt(nowIso);
        setSyncState('SYNCED');

        await saveExamAttemptBuffer({
          attemptId: attempt.id,
          sessionId: attempt.sessionId,
          answers: serverAnswers,
          flaggedQuestionIds: serverFlags,
          pendingSync: false,
          lastSyncedAt: nowIso,
        });
      }
    })();
  }, [startQuery.data, navigateToResultPage, flushAnswersToServer]);

  // Lắng nghe sự kiện `online` để tự động đồng bộ bù hàng loạt từ IndexedDB với `INDEXEDDB_RESYNC`
  useEffect(() => {
    if (!room) return;
    const unsubscribe = subscribeExamBufferOnlineResync({
      attemptIdFilter: room.attemptId,
      onOnlineDetected: () => {
        setIsOnline(true);
        if (pendingSyncRef.current) {
          setSyncState('SAVING');
        }
      },
      onResyncCompleted: (batch) => {
        const res = batch.responses[room.attemptId];
        if (res) {
          if (res.serverNow) {
            setClockOffsetMs(computeServerClockOffsetMs(res.serverNow));
          }
          setPendingSync(false);
          setLastSyncedAt(res.savedAt);
          setSyncState('SYNCED');
          toast.success(
            'Đã kết nối lại & đồng bộ đáp án',
            'Toàn bộ bài làm lưu trên thiết bị (IndexedDB) đã được cập nhật lên máy chủ.'
          );
          if (res.autoSubmitted) {
            void navigateToResultPage(
              room.attemptId,
              'Hệ thống đã tự động thu bài',
              'Thời gian làm bài đã kết thúc.'
            );
          }
        } else if (pendingSyncRef.current) {
          // Thử flush trực tiếp bằng snapshot hiện tại trong phòng thi
          void flushAnswersToServer('INDEXEDDB_RESYNC');
        }
      },
    });
    return unsubscribe;
  }, [room, flushAnswersToServer, navigateToResultPage]);

  // Vòng lặp định kỳ mỗi 15 giây đẩy các thay đổi chưa đồng bộ lên Server
  useEffect(() => {
    if (!room || isSuspended) return;
    const flushPending = () => {
      if (pendingSyncRef.current && !isSubmittingRef.current && !isSuspendedRef.current) {
        const online = typeof navigator === 'undefined' ? true : navigator.onLine;
        if (online) {
          void flushAnswersToServer('REALTIME');
        }
      }
    };
    // Phần đuôi UUIDv7 là ngẫu nhiên. Chia đều lần đầu từ 1 đến 13 giây,
    // giữ nhịp 15 giây và không thay đổi debounce khi học viên nhập câu trả lời.
    const slot = Number.parseInt(room.attemptId.slice(-4), 16);
    const delay = 1000 + Math.floor((Number.isFinite(slot) ? slot : 32768) * 12000 / 65536);
    let interval: number | undefined;
    const first = window.setTimeout(() => {
      flushPending();
      interval = window.setInterval(flushPending, PERIODIC_SAVE_INTERVAL_MS);
    }, delay);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [room, isSuspended, flushAnswersToServer]);

  // Hủy debounce timer khi unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Ghi nhận thay đổi đáp án hoặc cờ đánh dấu: Lưu IndexedDB tức thì (0ms UI) + Debounce Server
  const persistLocalAndScheduleSync = useCallback(
    (nextAnswers: Record<string, unknown>, nextFlags: string[]) => {
      if (!room || isSuspendedRef.current || isSubmittingRef.current) return;

      setPendingSync(true);
      const nowIso = new Date().toISOString();

      void saveExamAttemptBuffer({
        attemptId: room.attemptId,
        sessionId: effectiveSessionId,
        answers: nextAnswers,
        flaggedQuestionIds: nextFlags,
        pendingSync: true,
        updatedAt: nowIso,
      });

      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (!online) {
        setIsOnline(false);
        setSyncState('OFFLINE_BUFFERED');
        return;
      }

      setSyncState('SAVING');
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushAnswersToServer('REALTIME');
      }, REALTIME_SAVE_DEBOUNCE_MS);
    },
    [room, effectiveSessionId, flushAnswersToServer]
  );

  const handleAnswerChange = useCallback(
    (questionId: string, nextValue: unknown) => {
      if (!room || isSuspended || isSubmitting) return;
      const nextAnswers = {
        ...answersRef.current,
        [questionId]: nextValue,
      };
      answersRef.current = nextAnswers;
      setAnswers(nextAnswers);
      persistLocalAndScheduleSync(nextAnswers, flaggedRef.current);
    },
    [room, isSuspended, isSubmitting, persistLocalAndScheduleSync]
  );

  const handleToggleFlagQuestion = useCallback(
    (questionId: string) => {
      if (!room || isSuspended || isSubmitting) return;
      const exists = flaggedRef.current.includes(questionId);
      const nextFlags = exists
        ? flaggedRef.current.filter((id) => id !== questionId)
        : [...flaggedRef.current, questionId];
      flaggedRef.current = nextFlags;
      setFlaggedQuestionIds(nextFlags);
      persistLocalAndScheduleSync(answersRef.current, nextFlags);
    },
    [room, isSuspended, isSubmitting, persistLocalAndScheduleSync]
  );

  // Nộp bài thi chính thức (thủ công hoặc tự động khi đồng hồ Server chạm 00:00:00)
  const executeSubmitExam = useCallback(
    async (mode: 'MANUAL' | 'AUTO_EXPIRED') => {
      if (!room || isSubmittingRef.current || isSuspendedRef.current) return;

      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setSubmitModalOpen(false);

      const finalAnswers = { ...answersRef.current };
      const finalFlags = [...flaggedRef.current];
      const submitTimestamp = new Date().toISOString();

      try {
        // Đảm bảo đồng bộ lần cuối nếu còn dữ liệu pendingSync
        if (pendingSyncRef.current) {
          try {
            await apiClient.saveExamAnswers(room.attemptId, {
              answers: finalAnswers,
              flaggedQuestionIds: finalFlags,
              clientTimestamp: submitTimestamp,
              syncSource: 'REALTIME',
            });
          } catch {
            // Tiếp tục gọi submitExam kèm toàn bộ payload answers để Backend chốt trực tiếp
          }
        }

        const submitted = await apiClient.submitExam(room.attemptId, {
          answers: finalAnswers,
          flaggedQuestionIds: finalFlags,
          clientTimestamp: submitTimestamp,
        });

        await clearExamAttemptBuffer(room.attemptId);
        // POST đã trả kết quả của học viên. Trang kế tiếp có thể dùng ngay
        // nếu người dùng và vai trò vẫn giữ nguyên trong lúc chờ nộp.
        const current = useAuthStore.getState();
        if (userId && activeRole && current.user?.id === userId && current.activeRole === activeRole &&
            submitted.data.learnerId === userId && submitted.data.attemptId === room.attemptId) {
          queryClient.setQueryData(examResultKey(room.attemptId, userId, activeRole), submitted);
        }
        toast.success(
          mode === 'AUTO_EXPIRED'
            ? 'Hết giờ — Hệ thống đã tự động nộp bài thi'
            : 'Nộp bài thi thành công',
          'Đang chuyển sang trang Kết quả bài thi...'
        );
        router.replace(`/learner/exams/attempts/${encodeURIComponent(room.attemptId)}/result`);
      } catch (err) {
        if (isLmsApiError(err)) {
          // Xử lý mượt nếu worker trên Server đã autoSubmitted trước vài mili-giây
          if (
            err.code === 'EXAM_ATTEMPT_ALREADY_SUBMITTED' ||
            err.code === 'EXAM_TIME_EXPIRED' ||
            err.code === 'RESOURCE_CONFLICT'
          ) {
            await navigateToResultPage(
              room.attemptId,
              'Bài thi đã được hệ thống thu tự động',
              'Đang hiển thị kết quả lượt làm bài của bạn.'
            );
            return;
          }
          if (err.code === 'EXAM_ATTEMPT_SUSPENDED') {
            isSubmittingRef.current = false;
            setIsSubmitting(false);
            setIsSuspended(true);
            return;
          }
        }

        isSubmittingRef.current = false;
        setIsSubmitting(false);
        toast.error(
          'Chưa thể nộp bài lên máy chủ',
          isLmsApiError(err)
            ? err.message
            : 'Đáp án của bạn vẫn được giữ an toàn trên thiết bị. Vui lòng kiểm tra kết nối mạng và thử lại.'
        );
      }
    },
    [room, router, navigateToResultPage, userId, activeRole, queryClient]
  );

  const answeredCount = useMemo(() => {
    if (!room) return 0;
    return room.questions.filter((q) => isExamQuestionAnswered(q, answers[q.id])).length;
  }, [room, answers]);

  // ==================== CÁC TRẠNG THÁI TẢI & LỖI KHỞI TẠO ====================
  if (!queryEnrollmentId && learnerSessionsFallbackQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <Skeleton className="h-[460px]" />
          <Skeleton className="h-[460px]" />
        </div>
      </div>
    );
  }

  if (!effectiveEnrollmentId) {
    return (
      <div className="mx-auto max-w-2xl py-6">
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Chưa chọn ca thi cần làm bài"
          description="Vui lòng mở phòng thi từ Danh sách Ca thi trực tuyến để hệ thống xác thực thông tin ghi danh lớp học của bạn."
          action={
            <Link href="/learner/exams" className="vbs-btn vbs-btn-primary">
              <ArrowLeft className="h-4 w-4" />
              Mở Danh sách Ca thi của tôi
            </Link>
          }
        />
      </div>
    );
  }

  if (startQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4" aria-busy="true" aria-label="Đang tải đề thi">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
          <Skeleton className="h-[520px]" />
          <Skeleton className="h-[520px]" />
        </div>
      </div>
    );
  }

  if (startQuery.isError) {
    const apiErr = isLmsApiError(startQuery.error) ? startQuery.error : null;
    if (apiErr?.code === 'EXAM_ATTEMPT_SUSPENDED') {
      return (
        <ExamSuspendedLockScreen
          violationCount={DEFAULT_EXAM_MAX_VIOLATIONS}
          maxViolations={DEFAULT_EXAM_MAX_VIOLATIONS}
        />
      );
    }

    return (
      <div className="mx-auto max-w-2xl py-6">
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-danger" />}
          title="Không thể vào phòng thi"
          description={
            apiErr
              ? apiErr.message
              : 'Ca thi hiện chưa mở, đã hết lượt làm bài hoặc thông tin ghi danh không hợp lệ.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/learner/exams" className="vbs-btn vbs-btn-primary">
                <ArrowLeft className="h-4 w-4" />
                Về Danh sách Ca thi
              </Link>
              <button
                type="button"
                onClick={() => void startQuery.refetch()}
                className="vbs-btn vbs-btn-secondary"
              >
                <RefreshCw className="h-4 w-4" />
                Thử lại
              </button>
            </div>
          }
        />
      </div>
    );
  }

  if (!room) {
    return null;
  }

  // Nếu lượt thi bị đình chỉ (do chạm ngưỡng 3 lần Browser Guard hoặc giám thị khóa) -> Khóa toàn màn hình
  if (isSuspended) {
    return (
      <ExamSuspendedLockScreen
        sessionTitle={room.sessionTitle}
        violationCount={Math.max(violationCount, room.maxViolations)}
        maxViolations={room.maxViolations}
        lastViolationType={lastViolationType}
        attemptId={room.attemptId}
      />
    );
  }

  const totalQuestions = room.questions.length;
  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, totalQuestions - 1));
  const currentQuestion = room.questions[safeIndex] ?? null;
  const isCurrentFlagged = currentQuestion
    ? flaggedQuestionIds.includes(currentQuestion.id)
    : false;
  const usingMemoryFallback = isIndexedDbFallbackMode();

  return (
    <div className="space-y-4 pb-8">
      {/* ==================== THANH ĐIỀU KHIỂN PHÒNG THI CỐ ĐỊNH ==================== */}
      <header className="vbs-card sticky top-[68px] z-20 p-4 backdrop-blur">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          {/* Thông tin Ca thi & Trạng thái Auto-save kép */}
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-vbs-muted">
              <Link
                href="/learner/exams"
                className="font-semibold text-brand hover:underline"
              >
                Ca thi trực tuyến
              </Link>
              <span>›</span>
              <span className="truncate font-medium text-vbs-text">{room.courseTitle}</span>
              {room.classCode ? (
                <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">
                  Lớp {room.classCode}
                </span>
              ) : null}
              <span className="rounded bg-vbs-surface2 px-1.5 py-0.5 text-[11px] font-semibold text-vbs-muted">
                Lượt thi #{room.attemptNo}
              </span>
            </div>

            <h1 className="truncate text-[18px] font-bold text-vbs-text sm:text-[20px]">
              {room.sessionTitle}
            </h1>

            {/* Thanh trạng thái Đồng bộ kép (IndexedDB + Server) & Browser Guard */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {!isOnline || syncState === 'OFFLINE_BUFFERED' ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-warning/45 bg-warning-50 px-3 py-1 text-[12px] font-semibold text-[#8E5B0B]"
                >
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-accent" />
                  Mất mạng — Đã lưu an toàn trên thiết bị (
                  {usingMemoryFallback ? 'Bộ đệm cục bộ' : 'IndexedDB'}), sẽ tự đồng bộ khi có mạng
                </span>
              ) : syncState === 'ERROR_BUFFERED' ? (
                <button
                  type="button"
                  onClick={() => void flushAnswersToServer('INDEXEDDB_RESYNC')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-warning/45 bg-warning-50 px-3 py-1 text-[12px] font-semibold text-[#8E5B0B] hover:bg-warning/20"
                >
                  <Database className="h-3.5 w-3.5 shrink-0 text-accent" />
                  Đã lưu an toàn trên thiết bị (IndexedDB) — Nhấn để đồng bộ ngay
                </button>
              ) : syncState === 'SAVING' ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand/20 bg-brand-50 px-3 py-1 text-[12px] font-semibold text-brand"
                >
                  <CloudUpload className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                  Đang đồng bộ đáp án lên máy chủ...
                </span>
              ) : (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-50 px-3 py-1 text-[12px] font-semibold text-success"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Đã đồng bộ máy chủ {formatSyncClockVN(lastSyncedAt)}
                </span>
              )}

              <BrowserGuardMonitor
                attemptId={room.attemptId}
                proctoringMode={room.proctoringMode}
                initialViolationCount={violationCount}
                maxViolations={room.maxViolations}
                active={!isSubmitting && !isSuspended}
                isSuspended={isSuspended}
                onViolationUpdated={(next) => {
                  setViolationCount(next.violationCount);
                  if (next.lastViolationType) {
                    setLastViolationType(next.lastViolationType);
                  }
                  if (next.suspended) {
                    setIsSuspended(true);
                  }
                }}
                onRealtimeSuspended={(payload) => {
                  toast.error(
                    payload.suspendedBy === 'PROCTOR'
                      ? 'Giám thị đã đình chỉ bài thi của bạn'
                      : 'Bài thi đã bị đình chỉ tự động',
                    payload.reason
                  );
                }}
              />
            </div>
          </div>

          {/* Đồng hồ Server & Nút Nộp bài */}
          <div className="flex flex-wrap items-center justify-between gap-3 xl:justify-end">
            <ServerClockTimer
              expiresAt={room.expiresAt}
              clockOffsetMs={clockOffsetMs}
              paused={isSubmitting || isSuspended}
              onTimeExpired={() => {
                void executeSubmitExam('AUTO_EXPIRED');
              }}
            />

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setSubmitModalOpen(true)}
              className="vbs-btn vbs-btn-primary min-h-[52px] min-w-[136px] px-5 text-[14.5px]"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Nộp bài
            </button>
          </div>
        </div>
      </header>

      {/* ==================== BỐ CỤC 2 CỘT: BẢNG ĐIỀU HƯỚNG & TỜ ĐỀ THI ==================== */}
      {totalQuestions === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title="Đề thi chưa có câu hỏi"
          description="Vui lòng báo cho Cán bộ coi thi hoặc Giảng viên phụ trách ca thi này."
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* Cột Trái: Bảng điều hướng câu hỏi */}
          <QuestionPalette
            questions={room.questions}
            answers={answers}
            flaggedQuestionIds={flaggedQuestionIds}
            currentIndex={safeIndex}
            disabled={isSubmitting}
            onSelectIndex={(idx) => setCurrentIndex(idx)}
            onToggleFlagCurrent={() => {
              if (currentQuestion) {
                handleToggleFlagQuestion(currentQuestion.id);
              }
            }}
            onOpenReportCurrent={() => setReportModalOpen(true)}
          />

          {/* Cột Phải: Tờ đề bài của câu hỏi đang chọn */}
          {currentQuestion ? (
            <article className="vbs-card flex min-h-[540px] flex-col justify-between overflow-hidden">
              {/* Đầu tờ đề */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vbs-border bg-vbs-surface2 px-5 py-3.5 sm:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="vbs-tabular text-[16px] font-bold text-brand">
                      Câu {safeIndex + 1}/{totalQuestions}
                    </span>
                    <Badge variant="brand">
                      {EXAM_QUESTION_TYPE_LABELS_VN[currentQuestion.type]}
                    </Badge>
                    <Badge
                      variant={
                        currentQuestion.difficulty === 'HARD'
                          ? 'danger'
                          : currentQuestion.difficulty === 'MEDIUM'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {EXAM_DIFFICULTY_LABELS_VN[currentQuestion.difficulty]}
                    </Badge>
                    <span className="vbs-tabular rounded-full border border-vbs-border bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-vbs-text">
                      {formatNumberVN(currentQuestion.points, 2)} điểm
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleToggleFlagQuestion(currentQuestion.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors',
                        isCurrentFlagged
                          ? 'border-accent bg-accent-50 text-[#9A6310]'
                          : 'border-vbs-border bg-white text-vbs-muted hover:border-brand hover:text-brand'
                      )}
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      {isCurrentFlagged ? 'Đã gắn cờ xem lại' : 'Đánh dấu xem lại'}
                    </button>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setReportModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-danger/25 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger-50"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Báo lỗi câu hỏi
                    </button>
                  </div>
                </div>

                {/* Nội dung câu hỏi & khu vực trả lời theo 5 định dạng */}
                <div className="space-y-5 p-5 sm:p-7">
                  <div className="rounded-[11px] border border-brand/15 bg-gradient-to-r from-brand-50/65 to-white p-4 sm:p-5">
                    <div className="mb-1.5 text-[11.5px] font-bold uppercase tracking-wide text-brand">
                      Chuyên đề: {currentQuestion.topic}
                    </div>
                    <h2 className="whitespace-pre-line text-[15.5px] font-bold leading-relaxed text-vbs-text sm:text-[16.5px]">
                      {currentQuestion.stem}
                    </h2>
                  </div>

                  <ExamQuestionRenderer
                    question={currentQuestion}
                    value={answers[currentQuestion.id]}
                    disabled={isSubmitting}
                    onChange={(nextVal) => handleAnswerChange(currentQuestion.id, nextVal)}
                  />
                </div>
              </div>

              {/* Chân tờ đề: Điều hướng Câu trước / Câu tiếp theo */}
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-vbs-border bg-vbs-surface2 px-5 py-4 sm:px-6">
                <button
                  type="button"
                  disabled={safeIndex === 0 || isSubmitting}
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  className="vbs-btn vbs-btn-secondary min-w-[132px]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Câu trước
                </button>

                <div className="vbs-tabular text-[13px] font-semibold text-vbs-muted">
                  Đã trả lời <strong className="text-brand">{answeredCount}</strong> /{' '}
                  {totalQuestions} câu
                </div>

                {safeIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() =>
                      setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))
                    }
                    className="vbs-btn vbs-btn-primary min-w-[144px]"
                  >
                    Câu tiếp theo
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setSubmitModalOpen(true)}
                    className="vbs-btn vbs-btn-accent min-w-[144px]"
                  >
                    <Send className="h-4 w-4" />
                    Hoàn tất &amp; Nộp bài
                  </button>
                )}
              </footer>
            </article>
          ) : null}
        </div>
      )}

      {/* Modal Báo lỗi nội dung câu hỏi */}
      <ReportQuestionModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        attemptId={room.attemptId}
        question={currentQuestion}
        questionNumber={safeIndex + 1}
      />

      {/* Modal Xác nhận Nộp bài thi */}
      <SubmitExamConfirmModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onConfirmSubmit={() => {
          void executeSubmitExam('MANUAL');
        }}
        isSubmitting={isSubmitting}
        totalQuestions={totalQuestions}
        answeredCount={answeredCount}
        flaggedCount={flaggedQuestionIds.length}
        isOnline={isOnline}
      />
    </div>
  );
}

export default function LearnerExamRoomPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <ExamRoomContent />
    </PermissionGate>
  );
}
