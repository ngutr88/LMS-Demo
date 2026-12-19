'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  Bookmark,
  CheckCircle2,
  Clock,
  CloudOff,
  FileText,
  HelpCircle,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ASSIGNMENT_MAX_FILE_SIZE_MB,
  type AssignmentAttachmentDto,
  type AssignmentSubmissionDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import {
  AssignmentStatusBadge,
  countWordsAndChars,
  FileDropzone,
  RichTextEditor,
  sanitizeRichHtml,
  stripHtmlToText,
} from '@/components/assignments';
import { extractOpsError } from '@/components/ops/OpsUi';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const AUTOSAVE_DEBOUNCE_MS = 2500;
const AUTOSAVE_INTERVAL_MS = 15000;

function formatClockHHMMSS(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatRemainingCountdown(dueAt: string | null | undefined, nowMs: number): {
  label: string;
  tone: 'normal' | 'warning' | 'danger';
  isOverdue: boolean;
} {
  if (!dueAt) {
    return { label: 'Không giới hạn thời gian nộp', tone: 'normal', isOverdue: false };
  }
  const target = new Date(dueAt).getTime();
  if (!Number.isFinite(target)) {
    return { label: '—', tone: 'normal', isOverdue: false };
  }
  const diff = target - nowMs;
  if (diff <= 0) {
    return { label: 'Đã quá hạn nộp bài', tone: 'danger', isOverdue: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const label =
    days > 0
      ? `Còn ${days} ngày ${hours} giờ ${pad(minutes)} phút`
      : `Còn ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  if (diff <= 24 * 60 * 60 * 1000) {
    return { label, tone: 'warning', isOverdue: false };
  }
  return { label, tone: 'normal', isOverdue: false };
}

export default function LearnerAssignmentDetailPage() {
  const params = useParams<{ assignmentId: string }>();
  const assignmentId = typeof params?.assignmentId === 'string' ? params.assignmentId : '';
  return <AssignmentDetail key={assignmentId} assignmentId={assignmentId} />;
}

function AssignmentDetail({ assignmentId }: { assignmentId: string }) {
  const queryClient = useQueryClient();

  const assignmentQuery = useQuery({
    queryKey: ['learner-assignment', assignmentId],
    queryFn: () => apiClient.getAssignment(assignmentId),
    enabled: Boolean(assignmentId),
  });

  const assignment = assignmentQuery.data?.data ?? null;
  const submission: AssignmentSubmissionDto | null = assignment?.mySubmission ?? null;
  const questions = useMemo(() => assignment?.questions ?? [], [assignment?.questions]);
  const hasMultipleQuestions = questions.length > 0;

  // Trạng thái nội dung làm bài cục bộ
  const [answersHtml, setAnswersHtml] = useState<Record<string, string>>({});
  const [singleContentHtml, setSingleContentHtml] = useState<string>('');
  const [attachments, setAttachments] = useState<AssignmentAttachmentDto[]>([]);
  const [activeQuestionId, setActiveQuestionId] = useState<string>('');
  const [markedQuestionIds, setMarkedQuestionIds] = useState<Record<string, boolean>>({});
  const [hydratedId, setHydratedId] = useState<string | null>(null);

  // Trạng thái Auto-save & Nộp bài
  const [isDirty, setIsDirty] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedClock, setLastSavedClock] = useState<string | null>(null);
  const [saveErrorText, setSaveErrorText] = useState<string | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const editRevision = useRef(0);
  const saving = useRef(false);
  const submitting = useRef(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const isLocked = submission?.status === 'GRADED' || submission?.status === 'SUBMITTED';
  const isGraded = submission?.status === 'GRADED';
  const isReturned = submission?.status === 'RETURNED';

  // Đồng hồ cập nhật đếm ngược mỗi giây
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Nạp dữ liệu bài tập & bản nháp từ API vào state cục bộ (1 lần cho mỗi assignmentId)
  useEffect(() => {
    if (!assignment || hydratedId === assignment.id) return;

    const initialAnswers = { ...(assignment.mySubmission?.answersHtml ?? {}) };
    const initialSingle =
      assignment.mySubmission?.contentHtml ??
      initialAnswers.main ??
      Object.values(initialAnswers)[0] ??
      '';
    setAnswersHtml(initialAnswers);
    setSingleContentHtml(initialSingle);
    setAttachments(assignment.mySubmission?.attachments ?? []);
    if (assignment.questions.length > 0) {
      setActiveQuestionId(assignment.questions[0].id);
    }
    if (assignment.mySubmission?.lastAutosavedAt) {
      const savedDate = new Date(assignment.mySubmission.lastAutosavedAt);
      if (!Number.isNaN(savedDate.getTime())) {
        setLastSavedClock(formatClockHHMMSS(savedDate));
        setSaveState('saved');
      }
    }
    setIsDirty(false);
    setHydratedId(assignment.id);
  }, [assignment, hydratedId]);

  // Ref lưu snapshot mới nhất để Auto-save interval không bị stale closure
  const draftPayloadRef = useRef({
    answersHtml,
    singleContentHtml,
    attachments,
    isDirty,
    isLocked,
    hasMultipleQuestions,
  });

  useEffect(() => {
    draftPayloadRef.current = {
      answersHtml,
      singleContentHtml,
      attachments,
      isDirty,
      isLocked,
      hasMultipleQuestions,
    };
  }, [answersHtml, singleContentHtml, attachments, isDirty, isLocked, hasMultipleQuestions]);

  const buildPayload = useCallback(() => {
    const cur = draftPayloadRef.current;
    const normalizedAttachments = cur.attachments.map((att) => ({
      id: att.id,
      storageKey: att.storageKey,
      fileName: att.fileName,
      mimeType: att.mimeType,
      fileSizeBytes: att.fileSizeBytes,
    }));

    if (cur.hasMultipleQuestions) {
      const combinedHtml = Object.entries(cur.answersHtml)
        .filter(([, html]) => stripHtmlToText(html).length > 0)
        .map(([, html]) => html)
        .join('<hr>');
      return {
        enrollmentId: submission?.enrollmentId,
        answersHtml: cur.answersHtml,
        contentHtml: combinedHtml || null,
        attachments: normalizedAttachments,
      };
    }

    return {
      enrollmentId: submission?.enrollmentId,
      answersHtml: cur.singleContentHtml ? { main: cur.singleContentHtml } : {},
      contentHtml: cur.singleContentHtml || null,
      attachments: normalizedAttachments,
    };
  }, [submission?.enrollmentId]);

  const performSaveDraft = useCallback(
    async (manual = false) => {
      if (!assignmentId || saving.current || submitting.current || draftPayloadRef.current.isLocked) return;
      const revision = editRevision.current;
      saving.current = true;
      setSaveState('saving');
      setSaveErrorText(null);
      try {
        const res = await apiClient.saveAssignmentDraft(assignmentId, buildPayload());
        const savedAt = res.data.lastAutosavedAt ? new Date(res.data.lastAutosavedAt) : new Date();
        setLastSavedClock(formatClockHHMMSS(savedAt));
        if (editRevision.current === revision) {
          setSaveState('saved');
          setIsDirty(false);
        } else {
          setSaveState('idle');
        }
        if (manual) {
          toast.success('Đã lưu bản nháp bài tự luận', `Lúc ${formatClockHHMMSS(savedAt)}`);
        }
      } catch (err) {
        const parsed = extractOpsError(err, 'Không thể tự động lưu nháp. Vui lòng thử lại.');
        setSaveState('error');
        setSaveErrorText(parsed.message);
        if (manual) {
          toast.error('Lưu bản nháp thất bại', parsed.message);
        }
      } finally {
        saving.current = false;
      }
    },
    [assignmentId, buildPayload]
  );

  // Auto-save sau khi ngừng gõ (debounce 2.5s)
  useEffect(() => {
    if (!isDirty || isLocked || !assignmentId) return;
    const timer = window.setTimeout(() => {
      void performSaveDraft(false);
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [answersHtml, singleContentHtml, attachments, isDirty, isLocked, assignmentId, performSaveDraft]);

  // Auto-save định kỳ mỗi 15 giây khi có thay đổi chưa lưu
  useEffect(() => {
    if (!assignmentId || isLocked) return;
    const interval = window.setInterval(() => {
      if (draftPayloadRef.current.isDirty && !draftPayloadRef.current.isLocked) {
        void performSaveDraft(false);
      }
    }, AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [assignmentId, isLocked, performSaveDraft]);

  const handleQuestionAnswerChange = (questionId: string, html: string) => {
    if (isLocked) return;
    editRevision.current++;
    setAnswersHtml((prev) => ({ ...prev, [questionId]: html }));
    setIsDirty(true);
  };

  const handleSingleContentChange = (html: string) => {
    if (isLocked) return;
    editRevision.current++;
    setSingleContentHtml(html);
    setIsDirty(true);
  };

  const handleAttachmentsChange = (next: AssignmentAttachmentDto[]) => {
    if (isLocked) return;
    editRevision.current++;
    setAttachments(next);
    setIsDirty(true);
  };

  const handleConfirmSubmit = async () => {
    if (!assignmentId || isLocked || isUploading || submitting.current || saving.current) return;
    submitting.current = true;
    setIsSubmitting(true);
    try {
      const payload = buildPayload();
      await apiClient.submitAssignment(assignmentId, {
        ...payload,
        confirmSubmit: true,
      });
      setIsDirty(false);
      setConfirmModalOpen(false);
      toast.success(
        'Đã nộp bài tự luận chính thức!',
        'Bài làm của bạn đã được chuyển tới Giảng viên để chấm điểm.'
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['learner-assignment', assignmentId] }),
        queryClient.invalidateQueries({ queryKey: ['learner-assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['learner', 'dashboard'] }),
      ]);
    } catch (err) {
      const parsed = extractOpsError(err, 'Không thể nộp bài tự luận. Vui lòng thử lại.');
      toast.error('Nộp bài thất bại', parsed.message);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  // Thống kê bài làm hiện tại
  const summaryStats = useMemo(() => {
    if (hasMultipleQuestions) {
      let answeredCount = 0;
      let totalWords = 0;
      for (const q of questions) {
        const html = answersHtml[q.id] ?? '';
        const { words } = countWordsAndChars(html);
        if (words > 0) answeredCount += 1;
        totalWords += words;
      }
      return {
        answeredCount,
        totalQuestions: questions.length,
        totalWords,
      };
    }
    const { words } = countWordsAndChars(singleContentHtml);
    return {
      answeredCount: words > 0 ? 1 : 0,
      totalQuestions: 1,
      totalWords: words,
    };
  }, [hasMultipleQuestions, questions, answersHtml, singleContentHtml]);

  const activeQuestion = useMemo(
    () => questions.find((q) => q.id === activeQuestionId) ?? questions[0] ?? null,
    [questions, activeQuestionId]
  );

  const activeQuestionIndex = activeQuestion
    ? questions.findIndex((q) => q.id === activeQuestion.id)
    : -1;

  const countdown = useMemo(
    () => formatRemainingCountdown(assignment?.dueAt, nowMs),
    [assignment?.dueAt, nowMs]
  );

  if (assignmentQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (assignmentQuery.isError || !assignment) {
    const err = extractOpsError(assignmentQuery.error, 'Không tìm thấy bài tự luận yêu cầu.');
    return (
      <div className="vbs-card space-y-4 p-6 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-danger" />
        <div>
          <h1 className="text-[18px] font-bold text-vbs-text">Không thể mở bài tự luận</h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">{err.message}</p>
        </div>
        <div className="flex justify-center gap-2.5">
          <Link href="/learner/assignments" className="vbs-btn vbs-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Quay lại danh sách
          </Link>
          <button
            type="button"
            onClick={() => void assignmentQuery.refetch()}
            className="vbs-btn vbs-btn-primary"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const maxScore = assignment.maxScore || 100;
  const passScore = Math.round(maxScore * 0.5);
  const safeInstructions = sanitizeRichHtml(
    assignment.instructionsHtml ?? assignment.descriptionHtml
  );

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Quay lại */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-vbs-muted">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href="/learner/assignments" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Bài tự luận
          </Link>
          <span>›</span>
          {assignment.courseTitle ? (
            <>
              <span>{assignment.courseTitle}</span>
              <span>›</span>
            </>
          ) : null}
          <span className="font-semibold text-vbs-text">{assignment.title}</span>
        </div>

        {/* Trạng thái Auto-save */}
        {!isLocked ? (
          <div className="flex items-center gap-2 text-[12px]">
            {saveState === 'saving' ? (
              <span className="inline-flex items-center gap-1.5 text-brand">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang tự động lưu nháp...
              </span>
            ) : saveState === 'error' ? (
              <span className="inline-flex items-center gap-1.5 text-danger" title={saveErrorText ?? undefined}>
                <CloudOff className="h-3.5 w-3.5" />
                Lưu nháp lỗi
              </span>
            ) : lastSavedClock ? (
              <span className="inline-flex items-center gap-1.5 text-success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã tự động lưu lúc {lastSavedClock}
              </span>
            ) : (
              <span className="text-vbs-faint">Tự động lưu mỗi 15 giây</span>
            )}
          </div>
        ) : null}
      </div>

      {/* Tiêu đề & Thanh hành động chính */}
      <div className="vbs-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <AssignmentStatusBadge status={submission?.status} />
              {assignment.classCode ? (
                <Badge variant="neutral">Lớp {assignment.classCode}</Badge>
              ) : null}
              <Badge variant="accent">
                Điểm tối đa: {formatNumberVN(maxScore, 0)} · Điểm đạt: ≥ {formatNumberVN(passScore, 0)}
              </Badge>
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-vbs-text">
              {assignment.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-vbs-muted">
              {assignment.dueAt ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-brand" />
                  Hạn nộp: <strong className="text-vbs-text">{formatDateTimeVN(assignment.dueAt)}</strong>
                </span>
              ) : null}
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold',
                  countdown.tone === 'danger'
                    ? 'bg-danger-50 text-danger'
                    : countdown.tone === 'warning'
                      ? 'bg-warning-50 text-[#B4791A]'
                      : 'bg-brand-50 text-brand'
                )}
              >
                {countdown.tone !== 'normal' ? <AlertTriangle className="h-3.5 w-3.5" /> : null}
                {countdown.label}
              </span>
            </div>
          </div>

          {!isLocked ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void performSaveDraft(true)}
                disabled={saveState === 'saving' || isSubmitting}
                className="vbs-btn vbs-btn-secondary"
              >
                {saveState === 'saving' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Lưu nháp
              </button>
              <button
                type="button"
                onClick={() => setConfirmModalOpen(true)}
                disabled={isUploading || isSubmitting || saveState === 'saving'}
                className="vbs-btn vbs-btn-primary"
              >
                <Send className="h-4 w-4" />
                Nộp bài chính thức
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-vbs border border-vbs-border bg-vbs-surface2 px-3.5 py-2 text-[13px] font-semibold text-vbs-muted">
              <Lock className="h-4 w-4 text-brand" />
              {isGraded ? 'Đã chấm điểm · Khóa chỉnh sửa' : 'Đã nộp bài · Đang chờ chấm'}
            </div>
          )}
        </div>
      </div>

      {/* Hộp Điểm số & Nhận xét nổi bật khi ĐÃ CHẤM ĐIỂM (GRADED) */}
      {isGraded && submission ? (
        <div className="vbs-card border-2 border-success/40 bg-success-50/40 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-success text-white">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <div className="text-[12px] font-bold uppercase tracking-wider text-success">
                  Kết quả chấm điểm chính thức
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                  <span className="vbs-tabular text-[30px] font-extrabold text-vbs-text">
                    {formatNumberVN(submission.score ?? 0, 1)}
                    <span className="text-[16px] font-semibold text-vbs-muted">
                      {' '}
                      / {formatNumberVN(maxScore, 0)} điểm
                    </span>
                  </span>
                  <Badge variant={(submission.score ?? 0) >= passScore ? 'success' : 'danger'}>
                    {(submission.score ?? 0) >= passScore ? 'Đạt yêu cầu' : 'Chưa đạt'} (
                    {formatPercentVN(((submission.score ?? 0) / maxScore) * 100, 0)})
                  </Badge>
                </div>
                <div className="mt-1 text-[12.5px] text-vbs-muted">
                  Giảng viên chấm: <strong>{submission.gradedByName ?? 'Giảng viên phụ trách'}</strong>
                  {submission.gradedAt ? ` · Chấm lúc ${formatDateTimeVN(submission.gradedAt)}` : ''}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-vbs border border-success/25 bg-white p-4">
            <div className="text-[12.5px] font-bold text-vbs-text">Nhận xét của Giảng viên:</div>
            <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-vbs-text">
              {submission.teacherFeedback?.trim()
                ? submission.teacherFeedback
                : 'Giảng viên không để lại nhận xét bổ sung.'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Hộp thông báo Trả lại yêu cầu bổ sung (RETURNED) */}
      {isReturned && submission ? (
        <div className="vbs-card border-2 border-warning/40 bg-warning-50/50 p-4">
          <div className="flex items-start gap-3">
            <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-[#B4791A]" />
            <div className="space-y-1">
              <div className="text-[14px] font-bold text-[#9A630F]">
                Giảng viên đã trả lại bài và yêu cầu bổ sung
              </div>
              <p className="whitespace-pre-line text-[13px] leading-relaxed text-vbs-text">
                {submission.teacherFeedback?.trim()
                  ? submission.teacherFeedback
                  : 'Vui lòng rà soát lại nội dung bài làm và nộp lại trước hạn.'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Bố cục chính: Danh sách câu hỏi + Trình soạn thảo + Thông tin & Tệp đính kèm */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Cột trái: Danh sách câu hỏi (nếu bài tập có danh sách câu hỏi) */}
        {hasMultipleQuestions ? (
          <aside className="vbs-card h-fit space-y-3.5 p-4 lg:col-span-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-bold text-vbs-text">Danh sách câu hỏi</h2>
              <span className="vbs-tabular text-[12px] font-semibold text-brand">
                {summaryStats.answeredCount}/{summaryStats.totalQuestions}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] text-vbs-muted">
              <span className="inline-flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-full bg-success" />
                Đã trả lời
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-full bg-brand" />
                Đang chọn
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-full bg-accent" />
                Xem lại
              </span>
            </div>

            <div className="space-y-2">
              {questions.map((q) => {
                const isSelected = activeQuestion?.id === q.id;
                const isAnswered = stripHtmlToText(answersHtml[q.id]).length > 0;
                const isMarked = Boolean(markedQuestionIds[q.id]);

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveQuestionId(q.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left transition-colors',
                      isSelected
                        ? 'border-brand bg-brand-50 text-brand'
                        : isAnswered
                          ? 'border-success/30 bg-success-50/40 text-vbs-text hover:border-brand/40'
                          : 'border-vbs-border bg-white text-vbs-text hover:border-brand/40'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12.5px] font-bold',
                          isSelected
                            ? 'bg-brand text-white'
                            : isAnswered
                              ? 'bg-success text-white'
                              : 'bg-vbs-surface2 text-vbs-muted'
                        )}
                      >
                        {q.order}
                      </span>
                      <div>
                        <div className="text-[13px] font-bold">Câu {q.order}</div>
                        <div className="text-[11.5px] text-vbs-muted">
                          {formatNumberVN(q.maxPoints, 0)} điểm
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {isMarked ? <Bookmark className="h-3.5 w-3.5 fill-accent text-accent" /> : null}
                      {isAnswered ? <CheckCircle2 className="h-4 w-4 text-success" /> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}

        {/* Cột giữa: Đề bài & Trình soạn thảo RichTextEditor */}
        <section
          className={cn(
            'space-y-4',
            hasMultipleQuestions ? 'lg:col-span-6' : 'lg:col-span-8'
          )}
        >
          {/* Khối đề bài / Câu hỏi hiện tại */}
          <div className="vbs-card space-y-4 p-5">
            {activeQuestion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[15.5px] font-bold text-vbs-text">
                      Câu {activeQuestion.order} / {questions.length}
                    </span>
                    <Badge variant="brand">
                      {formatNumberVN(activeQuestion.maxPoints, 0)} điểm
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setMarkedQuestionIds((prev) => ({
                        ...prev,
                        [activeQuestion.id]: !prev[activeQuestion.id],
                      }))
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition-colors',
                      markedQuestionIds[activeQuestion.id]
                        ? 'border-accent bg-accent-50 text-[#A87114]'
                        : 'border-vbs-border bg-white text-vbs-muted hover:text-brand'
                    )}
                  >
                    <Bookmark
                      className={cn(
                        'h-3.5 w-3.5',
                        markedQuestionIds[activeQuestion.id] && 'fill-accent text-accent'
                      )}
                    />
                    {markedQuestionIds[activeQuestion.id] ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}
                  </button>
                </div>

                <div
                  className="rounded-vbs border border-brand/15 bg-brand-50/35 p-4 text-[14px] leading-relaxed text-vbs-text [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(activeQuestion.promptHtml) }}
                />

                {activeQuestion.rubricHint ? (
                  <div className="flex items-start gap-2 rounded-[10px] border border-accent/25 bg-accent-50/60 px-3.5 py-2.5 text-[12.5px] text-vbs-text">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <div>
                      <strong>Gợi ý tiêu chí chấm:</strong> {activeQuestion.rubricHint}
                    </div>
                  </div>
                ) : null}

                <RichTextEditor
                  key={activeQuestion.id}
                  value={answersHtml[activeQuestion.id] ?? ''}
                  onChange={(html) => handleQuestionAnswerChange(activeQuestion.id, html)}
                  disabled={isLocked || isSubmitting}
                  placeholder={`Nhập câu trả lời cho Câu ${activeQuestion.order}...`}
                  ariaLabel={`Trình soạn thảo câu ${activeQuestion.order}`}
                />

                {/* Điều hướng câu trước / câu sau */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={activeQuestionIndex <= 0}
                    onClick={() => {
                      if (activeQuestionIndex > 0) {
                        setActiveQuestionId(questions[activeQuestionIndex - 1].id);
                      }
                    }}
                    className="vbs-btn vbs-btn-secondary disabled:opacity-45"
                  >
                    ‹ Câu trước
                  </button>

                  {activeQuestionIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setActiveQuestionId(questions[activeQuestionIndex + 1].id)}
                      className="vbs-btn vbs-btn-primary"
                    >
                      Câu tiếp theo ›
                    </button>
                  ) : !isLocked ? (
                    <button
                      type="button"
                      onClick={() => setConfirmModalOpen(true)}
                      className="vbs-btn vbs-btn-primary"
                    >
                      <Send className="h-4 w-4" />
                      Nộp bài chính thức
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 border-b border-vbs-border pb-3">
                  <FileText className="h-4 w-4 text-brand" />
                  <h2 className="text-[15.5px] font-bold text-vbs-text">Nội dung bài làm tự luận</h2>
                </div>

                {safeInstructions ? (
                  <div
                    className="rounded-vbs border border-brand/15 bg-brand-50/35 p-4 text-[14px] leading-relaxed text-vbs-text [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: safeInstructions }}
                  />
                ) : null}

                <RichTextEditor
                  value={singleContentHtml}
                  onChange={handleSingleContentChange}
                  disabled={isLocked || isSubmitting}
                  minHeightClassName="min-h-[320px]"
                  placeholder="Nhập nội dung bài làm tự luận của bạn tại đây..."
                />
              </>
            )}
          </div>

          {/* Khối tải lên & đính kèm tệp <= 20MB */}
          <div className="vbs-card space-y-3 p-5">
            <div>
              <h2 className="text-[15px] font-bold text-vbs-text">Tệp đính kèm bài làm</h2>
              <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                Bạn có thể nộp bổ sung tài liệu phân tích, bảng tính, bản vẽ hoặc ảnh chụp bài làm (tối đa{' '}
                {assignment.maxFileSizeMb ?? ASSIGNMENT_MAX_FILE_SIZE_MB} MB/tệp).
              </p>
            </div>
            <FileDropzone
              assignmentId={assignment.id}
              attachments={attachments}
              onChange={handleAttachmentsChange}
              maxFileSizeMb={assignment.maxFileSizeMb ?? ASSIGNMENT_MAX_FILE_SIZE_MB}
              allowedExtensions={assignment.allowedExtensions}
              disabled={isLocked || isSubmitting}
              onUploadingChange={setIsUploading}
            />
          </div>
        </section>

        {/* Cột phải: Thông tin bài làm & Hướng dẫn */}
        <aside
          className={cn(
            'space-y-4',
            hasMultipleQuestions ? 'lg:col-span-3' : 'lg:col-span-4'
          )}
        >
          <div className="vbs-card space-y-3 p-4">
            <h2 className="text-[14.5px] font-bold text-vbs-text">Thông tin bài làm</h2>
            <dl className="divide-y divide-vbs-border text-[13px]">
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Trạng thái</dt>
                <dd>
                  <AssignmentStatusBadge status={submission?.status} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Câu đã trả lời</dt>
                <dd className="vbs-tabular font-bold text-vbs-text">
                  {summaryStats.answeredCount} / {summaryStats.totalQuestions}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Tổng số từ</dt>
                <dd className="vbs-tabular font-bold text-vbs-text">
                  {formatNumberVN(summaryStats.totalWords, 0)} từ
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Tệp đính kèm</dt>
                <dd className="vbs-tabular font-bold text-vbs-text">{attachments.length} tệp</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Điểm tối đa</dt>
                <dd className="vbs-tabular font-bold text-brand">{formatNumberVN(maxScore, 0)} điểm</dd>
              </div>
              {submission?.submittedAt ? (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-vbs-muted">Thời điểm nộp</dt>
                  <dd className="vbs-tabular text-right font-semibold text-vbs-text">
                    {formatDateTimeVN(submission.submittedAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="vbs-card space-y-2.5 p-4">
            <h2 className="text-[14.5px] font-bold text-vbs-text">Hướng dẫn làm bài</h2>
            {hasMultipleQuestions && safeInstructions ? (
              <div
                className="text-[12.5px] leading-relaxed text-vbs-muted [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-4"
                dangerouslySetInnerHTML={{ __html: safeInstructions }}
              />
            ) : null}
            <ul className="list-disc space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-vbs-muted">
              <li>Hệ thống tự động lưu bản nháp khi bạn ngừng gõ hoặc định kỳ mỗi 15 giây.</li>
              <li>Có thể nhập trực tiếp trên trình soạn thảo hoặc đính kèm tệp ≤ 20 MB.</li>
              <li>Kiểm tra kỹ toàn bộ câu trả lời và tệp đính kèm trước khi nhấn <strong>Nộp bài chính thức</strong>.</li>
              <li>Sau khi Giảng viên chấm điểm, bài làm sẽ được khóa chỉnh sửa và hiển thị điểm số kèm nhận xét.</li>
            </ul>
          </div>
        </aside>
      </div>

      {/* Modal xác nhận nộp bài chính thức */}
      <Modal
        open={confirmModalOpen}
        onClose={() => !isSubmitting && setConfirmModalOpen(false)}
        title="Xác nhận nộp bài tự luận chính thức"
        description="Vui lòng kiểm tra lại tổng hợp bài làm trước khi gửi tới Giảng viên."
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmModalOpen(false)}
              disabled={isSubmitting}
              className="vbs-btn vbs-btn-secondary"
            >
              Tiếp tục chỉnh sửa
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmSubmit()}
              disabled={isUploading || isSubmitting || saveState === 'saving'}
              className="vbs-btn vbs-btn-primary"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang nộp bài...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Xác nhận nộp bài
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-[13.5px]">
          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
            <div className="font-bold text-vbs-text">{assignment.title}</div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white p-2.5">
                <div className="text-[11.5px] text-vbs-muted">Câu đã trả lời</div>
                <div className="vbs-tabular mt-0.5 text-[16px] font-bold text-brand">
                  {summaryStats.answeredCount}/{summaryStats.totalQuestions}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2.5">
                <div className="text-[11.5px] text-vbs-muted">Tổng số từ</div>
                <div className="vbs-tabular mt-0.5 text-[16px] font-bold text-vbs-text">
                  {formatNumberVN(summaryStats.totalWords, 0)}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2.5">
                <div className="text-[11.5px] text-vbs-muted">Tệp đính kèm</div>
                <div className="vbs-tabular mt-0.5 text-[16px] font-bold text-vbs-text">
                  {attachments.length}
                </div>
              </div>
            </div>
          </div>

          {summaryStats.totalWords === 0 && attachments.length === 0 ? (
            <div className="flex items-start gap-2 rounded-[10px] border border-warning/35 bg-warning-50 p-3 text-[12.5px] text-[#9A630F]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Bạn chưa nhập nội dung câu trả lời và chưa đính kèm tệp nào. Bạn có chắc chắn muốn nộp bài trống không?
              </span>
            </div>
          ) : (
            <p className="text-[13px] leading-relaxed text-vbs-muted">
              Sau khi nộp chính thức, bạn sẽ không thể chỉnh sửa nội dung trừ khi Giảng viên trả lại bài để yêu cầu bổ sung.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
