'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  FileText,
  HelpCircle,
  Lock,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DEFAULT_EXAM_MAX_VIOLATIONS,
  DEFAULT_EXAM_PASSING_SCORE_PCT,
  EXAM_ATTEMPT_STATUS_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  type ExamAttemptResultDetailDto,
  type ExamAttemptStatus,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  formatExamAnswerForReview,
  resolveExamGradeRank,
} from '@/components/exams-learner';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/auth-store';
import { examResultKey } from '@/lib/exam-result-query';

type ResultDetailFilter = 'ALL' | 'OBJECTIVE' | 'ESSAY';

function formatDurationMinutesSecondsVN(durationSeconds?: number): string | null {
  if (!durationSeconds || durationSeconds <= 0) return null;
  const mins = Math.floor(durationSeconds / 60);
  const secs = Math.floor(durationSeconds % 60);
  if (mins === 0) return `${secs} giây`;
  return secs > 0 ? `${mins} phút ${secs} giây` : `${mins} phút`;
}

function isEssayQuestionDetail(detail: ExamAttemptResultDetailDto): boolean {
  return detail.type === 'ESSAY' || (detail.type === undefined && detail.correct === null);
}

function ExamResultContent() {
  const userId = useAuthStore((s) => s.user?.id);
  const activeRole = useAuthStore((s) => s.activeRole);
  const params = useParams<{ attemptId: string }>();
  const attemptId = Array.isArray(params?.attemptId)
    ? params.attemptId[0]
    : (params?.attemptId ?? '');

  const [detailFilter, setDetailFilter] = useState<ResultDetailFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Hỗ trợ trường hợp học viên nhấn mục "Kết quả bài thi" trên Sidebar với slug mẫu (vd: `kq-01`),
  // tự động tra cứu lượt thi đã nộp gần nhất nếu `attemptId` là slug tĩnh.
  const isUuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(attemptId);
  const fallbackSessionsQuery = useQuery({
    queryKey: ['learner-exam-sessions', 'resolve-latest-result', attemptId],
    queryFn: () => apiClient.listLearnerExamSessions(),
    enabled: Boolean(attemptId && !isUuidLike),
  });

  const effectiveAttemptId = useMemo(() => {
    if (isUuidLike) return attemptId;
    const list = fallbackSessionsQuery.data?.data ?? [];
    for (const item of list) {
      if (item.latestResultSummary?.attemptId) {
        return item.latestResultSummary.attemptId;
      }
      if (item.latestAttemptId) {
        return item.latestAttemptId;
      }
    }
    return attemptId;
  }, [attemptId, isUuidLike, fallbackSessionsQuery.data]);

  const resultQuery = useQuery({
    queryKey: examResultKey(effectiveAttemptId, userId, activeRole),
    queryFn: () => apiClient.getExamResult(effectiveAttemptId),
    enabled: Boolean(effectiveAttemptId && (isUuidLike || !fallbackSessionsQuery.isLoading)),
    retry: false,
  });

  const result = resultQuery.data?.data;

  const breakdown = useMemo(() => {
    const details = result?.details ?? [];
    let objectiveCorrect = 0;
    let objectivePartialOrWrong = 0;
    let essayCount = 0;

    for (const item of details) {
      if (isEssayQuestionDetail(item)) {
        essayCount += 1;
      } else if (item.correct === true) {
        objectiveCorrect += 1;
      } else {
        objectivePartialOrWrong += 1;
      }
    }

    return {
      total: details.length,
      objectiveTotal: objectiveCorrect + objectivePartialOrWrong,
      objectiveCorrect,
      objectivePartialOrWrong,
      essayCount,
    };
  }, [result?.details]);

  const filteredDetails = useMemo(() => {
    const details = result?.details ?? [];
    return details
      .map((detail, index) => ({ detail, number: index + 1 }))
      .filter(({ detail }) => {
        if (detailFilter === 'OBJECTIVE') return !isEssayQuestionDetail(detail);
        if (detailFilter === 'ESSAY') return isEssayQuestionDetail(detail);
        return true;
      });
  }, [result?.details, detailFilter]);

  const toggleExpand = (questionId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  if (resultQuery.isLoading || (!isUuidLike && fallbackSessionsQuery.isLoading)) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Skeleton className="h-[460px]" />
          <Skeleton className="h-[460px]" />
        </div>
      </div>
    );
  }

  if (resultQuery.isError || !result) {
    const err = resultQuery.error;
    return (
      <div className="mx-auto max-w-2xl py-6">
        <EmptyState
          icon={<XCircle className="h-6 w-6 text-danger" />}
          title="Chưa có kết quả bài thi"
          description={
            isLmsApiError(err)
              ? err.message
              : 'Bài thi này chưa được nộp, chưa tồn tại hoặc bạn chưa hoàn thành lượt thi nào.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/learner/exams" className="vbs-btn vbs-btn-primary">
                <ArrowLeft className="h-4 w-4" />
                Về Danh sách Ca thi
              </Link>
              <button
                type="button"
                onClick={() => void resultQuery.refetch()}
                className="vbs-btn vbs-btn-secondary"
              >
                <RefreshCw className="h-4 w-4" />
                Tải lại
              </button>
            </div>
          }
        />
      </div>
    );
  }

  const gradeRank = resolveExamGradeRank(result);
  const isSuspendedAttempt = result.status === 'SUSPENDED';
  const passingPct = result.passingScorePct ?? DEFAULT_EXAM_PASSING_SCORE_PCT;
  const maxViolations = result.maxViolations ?? DEFAULT_EXAM_MAX_VIOLATIONS;
  const attemptStatusLabel =
    EXAM_ATTEMPT_STATUS_LABELS_VN[result.status as ExamAttemptStatus] ?? String(result.status);
  const durationLabel = formatDurationMinutesSecondsVN(result.durationSeconds);

  // Vòng tròn conic-gradient hiển thị tỷ lệ phần trăm điểm đạt được
  const clampedPct = Math.min(100, Math.max(0, result.percentage));
  const ringColor = isSuspendedAttempt
    ? '#D64545'
    : result.requiresManualGrading
      ? '#D99A2B'
      : result.passed
        ? '#1F9D57'
        : '#D64545';

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Tiêu đề khớp prototype ket-qua-thi.html */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian Học viên ›{' '}
            <Link href="/learner/exams" className="font-medium text-brand hover:underline">
              Ca thi trực tuyến
            </Link>{' '}
            › <strong className="text-vbs-text">Kết quả bài thi</strong>
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            {result.sessionTitle ?? 'Kết quả bài thi sát hạch'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted">
            {result.courseTitle ? (
              <span className="inline-flex items-center gap-1 font-medium text-vbs-text">
                <BookOpen className="h-3.5 w-3.5 text-brand" />
                {result.courseTitle}
              </span>
            ) : null}
            {result.classCode ? (
              <span className="rounded bg-brand-50 px-2 py-0.5 text-[11.5px] font-bold text-brand">
                Lớp {result.classCode}
              </span>
            ) : null}
            {result.attemptNo ? (
              <span className="rounded bg-vbs-surface2 px-2 py-0.5 text-[11.5px] font-semibold text-vbs-muted">
                Lượt thi #{result.attemptNo}
              </span>
            ) : null}
          </div>
        </div>

        <Link href="/learner/exams" className="vbs-btn vbs-btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Quay về Danh sách Ca thi
        </Link>
      </div>

      {/* Thông báo nổi bật khi bài thi đang chờ Giảng viên chấm phần Tự luận */}
      {result.requiresManualGrading ? (
        <div
          role="status"
          className="vbs-card flex flex-wrap items-start gap-3.5 border-warning/45 bg-warning-50/85 p-4 text-[13.5px] text-[#8A5A0B]"
        >
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="flex-1 space-y-1">
            <div className="font-bold">Đang chờ Giảng viên chấm phần Tự luận</div>
            <p className="text-[13px] leading-relaxed">
              Hệ thống đã tự động chấm xong phần câu hỏi trắc nghiệm khách quan
              {typeof result.objectiveScore === 'number'
                ? ` (${formatNumberVN(result.objectiveScore, 2)} điểm)`
                : ''}
              . Tổng điểm chính thức và kết quả xét <strong>Đạt / Chưa đạt</strong> sẽ được cập nhật
              ngay sau khi Giảng viên hoàn tất chấm điểm câu hỏi tự luận.
            </p>
          </div>
        </div>
      ) : null}

      {/* Thông báo nếu lượt thi bị đình chỉ */}
      {isSuspendedAttempt ? (
        <div
          role="alert"
          className="vbs-card flex items-start gap-3.5 border-danger/40 bg-danger-50/85 p-4 text-[13.5px] text-danger"
        >
          <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <div className="font-bold">Lượt thi bị đình chỉ do vi phạm quy chế phòng thi</div>
            <p className="text-[13px]">
              Hệ thống giám sát Browser Guard hoặc Cán bộ coi thi đã ghi nhận{' '}
              <strong>
                {result.violationCount}/{maxViolations} lần vi phạm
              </strong>{' '}
              và đình chỉ kết quả lượt làm bài này.
            </p>
          </div>
        </div>
      ) : null}

      {/* ==================== BỐ CỤC 2 CỘT: TÓM TẮT KẾT QUẢ & CHI TIẾT ĐÁP ÁN ==================== */}
      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Cột Trái: Tóm tắt kết quả & Score Ring */}
        <aside className="vbs-card space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[16.5px] font-bold text-vbs-text">Tóm tắt kết quả</h2>
            <Badge
              variant={
                isSuspendedAttempt
                  ? 'danger'
                  : result.requiresManualGrading
                    ? 'warning'
                    : result.passed
                      ? 'success'
                      : 'danger'
              }
            >
              {isSuspendedAttempt
                ? 'Bị đình chỉ'
                : result.requiresManualGrading
                  ? 'Chờ chấm tự luận'
                  : result.passed
                    ? 'Đạt yêu cầu'
                    : 'Chưa đạt'}
            </Badge>
          </div>

          {/* Biểu đồ vòng điểm số (Score Ring) */}
          <div className="flex flex-col items-center py-2">
            <div
              className="relative grid h-44 w-44 place-items-center rounded-full"
              style={{
                background: `conic-gradient(${ringColor} 0% ${clampedPct}%, #E6ECF5 ${clampedPct}% 100%)`,
              }}
            >
              <div className="absolute inset-[16px] rounded-full bg-vbs-surface shadow-inner" />
              <div className="relative z-10 text-center leading-tight">
                <div className="vbs-tabular text-[30px] font-extrabold text-vbs-text">
                  {formatPercentVN(result.percentage, 1)}
                </div>
                <div className="vbs-tabular mt-1 text-[13px] font-bold text-brand">
                  {formatNumberVN(result.score, 2)} / {formatNumberVN(result.maxScore, 2)} điểm
                </div>
                <div className="mt-1 text-[11px] text-vbs-muted">
                  {result.requiresManualGrading ? 'Điểm tạm tính' : 'Tổng điểm bài thi'}
                </div>
              </div>
            </div>
          </div>

          {/* Chú giải số lượng câu Trắc nghiệm / Tự luận */}
          {result.allowReviewAnswers && breakdown.total > 0 ? (
            <div className="space-y-2 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-vbs-muted">
                  <i className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
                  Trắc nghiệm đúng trọn vẹn
                </span>
                <strong className="vbs-tabular text-vbs-text">
                  {breakdown.objectiveCorrect} câu
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-vbs-muted">
                  <i className="h-2.5 w-2.5 rounded-full bg-danger" aria-hidden="true" />
                  Trắc nghiệm sai / thiếu ý
                </span>
                <strong className="vbs-tabular text-vbs-text">
                  {breakdown.objectivePartialOrWrong} câu
                </strong>
              </div>
              {breakdown.essayCount > 0 ? (
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-vbs-muted">
                    <i className="h-2.5 w-2.5 rounded-full bg-brand" aria-hidden="true" />
                    Câu hỏi Tự luận
                  </span>
                  <strong className="vbs-tabular text-vbs-text">{breakdown.essayCount} câu</strong>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Bảng thông số chi tiết */}
          <dl className="space-y-3 border-t border-vbs-border pt-4 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-vbs-muted">Xếp loại khảo thí</dt>
              <dd className="inline-flex items-center gap-1.5 font-bold text-brand">
                <Award className="h-4 w-4 text-accent" />
                {gradeRank.label}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-vbs-muted">Ngưỡng điểm đạt tối thiểu</dt>
              <dd className="vbs-tabular font-semibold text-vbs-text">
                {formatPercentVN(passingPct, 0)}
              </dd>
            </div>

            {typeof result.objectiveScore === 'number' ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Điểm phần khách quan</dt>
                <dd className="vbs-tabular font-semibold text-vbs-text">
                  {formatNumberVN(result.objectiveScore, 2)} điểm
                </dd>
              </div>
            ) : null}

            {result.essayScore !== undefined && result.essayScore !== null ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Điểm phần tự luận</dt>
                <dd className="vbs-tabular font-semibold text-vbs-text">
                  {formatNumberVN(result.essayScore, 2)} điểm
                </dd>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <dt className="text-vbs-muted">Trạng thái nộp bài</dt>
              <dd className="font-semibold text-vbs-text">{attemptStatusLabel}</dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-vbs-muted">Cảnh báo vi phạm quy chế</dt>
              <dd
                className={cn(
                  'vbs-tabular inline-flex items-center gap-1 font-bold',
                  result.violationCount > 0 ? 'text-danger' : 'text-success'
                )}
              >
                {result.violationCount > 0 ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                {result.violationCount} / {maxViolations} lần
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-vbs-muted">Thời điểm nộp bài</dt>
              <dd className="vbs-tabular font-semibold text-vbs-text">
                {formatDateTimeVN(result.submittedAt)}
              </dd>
            </div>

            {durationLabel ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Thời gian làm bài</dt>
                <dd className="vbs-tabular font-semibold text-vbs-text">{durationLabel}</dd>
              </div>
            ) : null}

            {result.gradedAt ? (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Thời điểm chấm tự luận</dt>
                <dd className="vbs-tabular font-semibold text-vbs-text">
                  {formatDateTimeVN(result.gradedAt)}
                </dd>
              </div>
            ) : null}
          </dl>
        </aside>

        {/* Cột Phải: Chi tiết từng câu hỏi hoặc Thông báo khóa xem lại đáp án */}
        <section className="vbs-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-bold text-vbs-text">Chi tiết bài làm &amp; Đáp án</h2>
            {result.allowReviewAnswers ? (
              <Badge variant="brand">Cho phép đối chiếu đáp án</Badge>
            ) : (
              <Badge variant="neutral">
                <Lock className="h-3 w-3" />
                Bảo mật ngân hàng đề VBS
              </Badge>
            )}
          </div>

          {!result.allowReviewAnswers ? (
            /* Khi allowReviewAnswers === false: Không hiển thị đáp án/giải thích theo quy chế khảo thí */
            <div className="mt-5 rounded-[12px] border border-brand/20 bg-brand-50/55 p-6 text-center sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-brand shadow-sm">
                <EyeOff className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-[16px] font-bold text-vbs-text">
                Ca thi không mở xem lại chi tiết đáp án
              </h3>
              <p className="mx-auto mt-2 max-w-xl text-[13.5px] leading-relaxed text-vbs-muted">
                Theo <strong>Quy chế Khảo thí &amp; Bảo mật Ngân hàng Đề thi</strong> của Trường
                Quản trị Kinh doanh Vinacomin (VBS — TKV), ca thi này chỉ công bố tổng điểm, tỷ lệ
                phần trăm đạt được và xếp loại kết quả; không hiển thị nội dung đáp án đúng và lời
                giải chi tiết của từng câu hỏi.
              </p>

              <div className="mx-auto mt-5 inline-flex flex-wrap items-center justify-center gap-3 rounded-[10px] border border-vbs-border bg-white px-4 py-2.5 text-[12.5px] text-vbs-muted">
                <span>
                  Tổng số câu trong đề:{' '}
                  <strong className="vbs-tabular text-vbs-text">
                    {formatNumberVN(breakdown.total, 0)} câu
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Điểm ghi nhận:{' '}
                  <strong className="vbs-tabular text-brand">
                    {formatNumberVN(result.score, 2)}/{formatNumberVN(result.maxScore, 2)} điểm
                  </strong>
                </span>
              </div>
            </div>
          ) : breakdown.total === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={<HelpCircle className="h-6 w-6" />}
                title="Chưa có dữ liệu chi tiết câu trả lời"
                description="Không tìm thấy danh sách câu hỏi chi tiết cho lượt thi này."
              />
            </div>
          ) : (
            /* Khi allowReviewAnswers === true: Hiển thị chi tiết từng câu, điểm đạt được & giải thích */
            <div className="mt-4 space-y-4">
              {/* Tabs lọc Tất cả / Trắc nghiệm / Tự luận khớp ket-qua-thi.html */}
              <div
                role="tablist"
                aria-label="Lọc nhóm câu hỏi trong kết quả bài thi"
                className="flex flex-wrap items-center gap-2 border-b border-vbs-border pb-3"
              >
                {(
                  [
                    { key: 'ALL', label: `Tất cả câu hỏi (${breakdown.total})` },
                    {
                      key: 'OBJECTIVE',
                      label: `Trắc nghiệm khách quan (${breakdown.objectiveTotal})`,
                    },
                    ...(breakdown.essayCount > 0
                      ? [{ key: 'ESSAY' as const, label: `Tự luận (${breakdown.essayCount})` }]
                      : []),
                  ] as const
                ).map((tab) => {
                  const active = detailFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDetailFilter(tab.key)}
                      className={cn(
                        'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                        active
                          ? 'border-brand bg-brand text-white'
                          : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/40 hover:text-brand'
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                {filteredDetails.map(({ detail, number }) => {
                  const isEssay = isEssayQuestionDetail(detail);
                  const isPendingEssay =
                    isEssay && (detail.correct === null || result.requiresManualGrading);
                  const isFullCorrect = detail.correct === true;
                  const isPartial =
                    !isFullCorrect &&
                    detail.correct !== null &&
                    detail.earnedPoints > 0 &&
                    detail.earnedPoints < detail.points;
                  const isExpanded = expandedIds[detail.questionId] ?? true;

                  return (
                    <article
                      key={detail.questionId}
                      className={cn(
                        'overflow-hidden rounded-[11px] border transition-colors',
                        isPendingEssay
                          ? 'border-warning/35 bg-warning-50/20'
                          : isFullCorrect
                            ? 'border-success/30 bg-success-50/15'
                            : isPartial
                              ? 'border-warning/40 bg-warning-50/20'
                              : 'border-danger/25 bg-danger-50/15'
                      )}
                    >
                      {/* Dòng tóm tắt câu hỏi */}
                      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span
                            className={cn(
                              'vbs-tabular mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold text-white',
                              isPendingEssay
                                ? 'bg-accent'
                                : isFullCorrect
                                  ? 'bg-success'
                                  : isPartial
                                    ? 'bg-accent'
                                    : 'bg-danger'
                            )}
                          >
                            {number}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {detail.type ? (
                                <span className="rounded bg-vbs-surface2 px-2 py-0.5 text-[11px] font-bold text-brand">
                                  {EXAM_QUESTION_TYPE_LABELS_VN[detail.type]}
                                </span>
                              ) : null}
                              {detail.topic ? (
                                <span className="text-[11.5px] font-medium text-vbs-muted">
                                  {detail.topic}
                                </span>
                              ) : null}
                            </div>

                            <h3 className="mt-1 text-[14px] font-bold leading-relaxed text-vbs-text">
                              {detail.stem ?? `Câu hỏi số ${number}`}
                            </h3>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="vbs-tabular text-[13.5px] font-bold text-vbs-text">
                            {formatNumberVN(detail.earnedPoints, 2)} /{' '}
                            {formatNumberVN(detail.points, 2)} đ
                          </span>

                          <Badge
                            variant={
                              isPendingEssay
                                ? 'warning'
                                : isFullCorrect
                                  ? 'success'
                                  : isPartial
                                    ? 'accent'
                                    : 'danger'
                            }
                          >
                            {isPendingEssay ? (
                              <>
                                <Clock className="h-3 w-3" />
                                Chờ chấm
                              </>
                            ) : isFullCorrect ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Đúng
                              </>
                            ) : isPartial ? (
                              <>
                                <AlertTriangle className="h-3 w-3" />
                                Đúng một phần
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" />
                                Chưa đúng
                              </>
                            )}
                          </Badge>

                          <button
                            type="button"
                            onClick={() => toggleExpand(detail.questionId)}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Thu gọn chi tiết câu' : 'Mở chi tiết câu'}
                            className="rounded-lg border border-vbs-border bg-white p-1.5 text-vbs-muted hover:border-brand hover:text-brand"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Chi tiết bài làm của học viên, đáp án đúng, nhận xét GV & lời giải thích */}
                      {isExpanded ? (
                        <div className="space-y-2.5 border-t border-vbs-border/80 bg-white/85 px-4 py-3.5 text-[13px] sm:px-5">
                          {detail.learnerAnswer !== undefined ? (
                            <div className="rounded-[9px] border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5">
                              <div className="text-[11.5px] font-bold uppercase tracking-wide text-vbs-muted">
                                {isEssay ? 'Bài làm tự luận của bạn' : 'Đáp án bạn đã chọn'}
                              </div>
                              <div className="mt-1 whitespace-pre-line font-medium text-vbs-text">
                                {formatExamAnswerForReview(detail, detail.learnerAnswer)}
                              </div>
                            </div>
                          ) : null}

                          {!isEssay && detail.correctAnswer !== undefined ? (
                            <div className="rounded-[9px] border border-success/25 bg-success-50/55 px-3.5 py-2.5">
                              <div className="text-[11.5px] font-bold uppercase tracking-wide text-success">
                                Đáp án đúng chuẩn
                              </div>
                              <div className="mt-1 font-semibold text-vbs-text">
                                {formatExamAnswerForReview(detail, detail.correctAnswer)}
                              </div>
                            </div>
                          ) : null}

                          {detail.feedback ? (
                            <div className="flex items-start gap-2.5 rounded-[9px] border border-accent/35 bg-accent-50/70 px-3.5 py-2.5 text-[#7E520A]">
                              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                              <div>
                                <div className="text-[11.5px] font-bold uppercase tracking-wide">
                                  Nhận xét của Giảng viên chấm thi
                                </div>
                                <p className="mt-1 whitespace-pre-line leading-relaxed">
                                  {detail.feedback}
                                </p>
                              </div>
                            </div>
                          ) : null}

                          {detail.explanation ? (
                            <div className="flex items-start gap-2.5 rounded-[9px] border border-brand/20 bg-brand-50/60 px-3.5 py-2.5 text-vbs-text">
                              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                              <div>
                                <div className="text-[11.5px] font-bold uppercase tracking-wide text-brand">
                                  Giải thích &amp; Căn cứ quy chuẩn
                                </div>
                                <p className="mt-1 whitespace-pre-line leading-relaxed text-vbs-muted">
                                  {detail.explanation}
                                </p>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function LearnerExamResultPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <ExamResultContent />
    </PermissionGate>
  );
}
