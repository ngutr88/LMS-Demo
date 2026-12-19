'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  MessageSquareQuote,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  API_ERROR_DEFAULT_MESSAGES_VN,
  DELIVERY_MODE_LABELS_VN,
  FEEDBACK_RELEVANCE_LEVEL_LABELS_VN,
  FEEDBACK_RELEVANCE_LEVELS,
  SubmitFeedbackSurveySchema,
  type ClassDto,
  type FeedbackRelevanceLevel,
  type FeedbackSurveySummaryDto,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
} from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  COURSE_STAR_LABELS_VN,
  getEnrollmentBadgeLabelVN,
  INSTRUCTOR_STAR_LABELS_VN,
  RELEVANCE_LEVEL_OPTIONS_VN,
  resolveTargetClassFromParam,
  selectLearnerParticipatingClasses,
} from './interaction-helpers';

const QUICK_FEEDBACK_SUGGESTIONS_VN = [
  'Nội dung bài giảng bám sát quy chuẩn an toàn và thực tế sản xuất tại đơn vị.',
  'Giảng viên truyền đạt dễ hiểu, giải đáp rõ các tình huống thực tiễn tại mỏ.',
  'Tài liệu học liệu trực quan, hệ thống E-Learning VBS vận hành ổn định.',
  'Đề xuất tăng thêm thời lượng thảo luận tình huống thực tế giữa các đơn vị TKV.',
] as const;

const SATISFACTION_FACES_VN: ReadonlyArray<{
  stars: number;
  shortLabel: string;
  toneClass: string;
}> = [
  { stars: 1, shortLabel: 'Rất không hài lòng', toneClass: 'text-danger' },
  { stars: 2, shortLabel: 'Chưa hài lòng', toneClass: 'text-[#D97706]' },
  { stars: 3, shortLabel: 'Bình thường', toneClass: 'text-[#B4791A]' },
  { stars: 4, shortLabel: 'Hài lòng', toneClass: 'text-brand' },
  { stars: 5, shortLabel: 'Rất hài lòng', toneClass: 'text-success' },
];

export interface PostTrainingSurveyWorkspaceProps {
  /** Tham số `[surveyId]` từ URL (ví dụ `'ks-2026'` hoặc UUID / mã lớp) */
  surveyIdParam?: string;
}

export function PostTrainingSurveyWorkspace({
  surveyIdParam,
}: PostTrainingSurveyWorkspaceProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeRole = useAuthStore((s) => s.activeRole);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [ratingStars, setRatingStars] = useState<number>(0);
  const [hoverCourseStars, setHoverCourseStars] = useState<number>(0);
  const [instructorRating, setInstructorRating] = useState<number>(0);
  const [hoverInstructorStars, setHoverInstructorStars] = useState<number>(0);
  const [relevanceLevel, setRelevanceLevel] = useState<FeedbackRelevanceLevel | null>(null);
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [duplicateConflictBanner, setDuplicateConflictBanner] = useState<string | null>(null);
  const [locallySubmittedClassIds, setLocallySubmittedClassIds] = useState<Record<string, boolean>>(
    {}
  );
  const [previewStatsWhenPending, setPreviewStatsWhenPending] = useState<boolean>(false);

  // 1. Tải danh sách lớp học đang tham gia
  const classesQuery = useQuery({
    queryKey: ['learner', 'interaction', 'classes', activeRole],
    queryFn: async () => {
      const res = await apiClient.listClasses({ page: 1, limit: 200 });
      return res.data ?? [];
    },
  });

  const participatingClasses = useMemo(
    () => selectLearnerParticipatingClasses(classesQuery.data ?? [], activeRole),
    [classesQuery.data, activeRole]
  );

  // Tự động chọn lớp học khớp surveyIdParam; nếu là 'ks-2026' hoặc không khớp UUID thì chọn lớp đầu tiên
  useEffect(() => {
    if (participatingClasses.length === 0) {
      setSelectedClassId('');
      return;
    }

    setSelectedClassId((current) => {
      if (current && participatingClasses.some((c) => c.id === current)) {
        return current;
      }
      const resolved = resolveTargetClassFromParam(participatingClasses, surveyIdParam);
      return resolved?.id ?? participatingClasses[0]!.id;
    });
  }, [participatingClasses, surveyIdParam]);

  const activeClass: ClassDto | null = useMemo(
    () =>
      participatingClasses.find((c) => c.id === selectedClassId) ??
      participatingClasses[0] ??
      null,
    [participatingClasses, selectedClassId]
  );

  // 2. Tải thông tin tổng hợp khảo sát của lớp đang chọn
  const summaryQuery = useQuery({
    queryKey: ['learner', 'feedback-survey', activeClass?.id],
    enabled: Boolean(activeClass?.id),
    queryFn: async () => {
      const res = await apiClient.getClassFeedbackSummary(activeClass!.id);
      return res.data;
    },
  });

  const summary: FeedbackSurveySummaryDto | null = summaryQuery.data ?? null;
  const hasSubmitted = Boolean(
    summary?.hasCurrentUserSubmitted ||
      (activeClass?.id && locallySubmittedClassIds[activeClass.id])
  );

  const handleSelectClass = (nextClassId: string) => {
    if (!nextClassId || nextClassId === selectedClassId) return;
    setSelectedClassId(nextClassId);
    setValidationError(null);
    setDuplicateConflictBanner(null);
    setPreviewStatsWhenPending(false);
    // Đồng bộ đường dẫn nhẹ nhàng để học viên chia sẻ / tải lại trang giữ đúng lớp đang chọn
    if (surveyIdParam !== undefined) {
      router.replace(`/learner/surveys/${encodeURIComponent(nextClassId)}`, {
        scroll: false,
      });
    }
  };

  const handleResetForm = () => {
    setRatingStars(0);
    setHoverCourseStars(0);
    setInstructorRating(0);
    setHoverInstructorStars(0);
    setRelevanceLevel(null);
    setComment('');
    setValidationError(null);
  };

  const handleAppendSuggestion = (sentence: string) => {
    setComment((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return sentence;
      if (trimmed.includes(sentence)) return prev;
      const joined = `${trimmed} ${sentence}`;
      return joined.slice(0, 3000);
    });
  };

  const handleSubmitSurvey = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeClass || submitting || hasSubmitted) return;

    if (!ratingStars || !instructorRating || !relevanceLevel) {
      const missing: string[] = [];
      if (!ratingStars) missing.push('Mức chấm sao tổng thể khóa học (1–5 sao)');
      if (!instructorRating) missing.push('Đánh giá Giảng viên phụ trách (1–5 sao)');
      if (!relevanceLevel) missing.push('Mức độ sát thực tế công việc tại mỏ/đơn vị');
      setValidationError(`Vui lòng hoàn thành đầy đủ: ${missing.join('; ')}.`);
      return;
    }

    const parsed = SubmitFeedbackSurveySchema.safeParse({
      ratingStars,
      instructorRating,
      relevanceLevel,
      comment: comment.trim() ? comment.trim() : null,
    });

    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ??
          'Dữ liệu phiếu khảo sát chưa hợp lệ. Vui lòng kiểm tra lại.'
      );
      return;
    }

    setValidationError(null);
    setDuplicateConflictBanner(null);
    setSubmitting(true);

    try {
      const res = await apiClient.submitClassFeedbackSurvey(activeClass.id, parsed.data);
      setLocallySubmittedClassIds((prev) => ({ ...prev, [activeClass.id]: true }));
      queryClient.setQueryData(['learner', 'feedback-survey', activeClass.id], res.data);
      toast.success(
        'Đã gửi khảo sát ẩn danh thành công!',
        `Ý kiến đánh giá lớp ${activeClass.code} đã được băm một chiều SHA-256 và ghi nhận an toàn.`
      );
    } catch (err) {
      if (
        isLmsApiError(err) &&
        (err.status === 409 || err.code === 'SURVEY_ALREADY_SUBMITTED')
      ) {
        const conflictMsg =
          err.message || API_ERROR_DEFAULT_MESSAGES_VN.SURVEY_ALREADY_SUBMITTED;
        setLocallySubmittedClassIds((prev) => ({ ...prev, [activeClass.id]: true }));
        setDuplicateConflictBanner(conflictMsg);
        toast.warning('Phiếu khảo sát lớp này đã được gửi trước đó', conflictMsg);
        void summaryQuery.refetch();
      } else {
        const msg = isLmsApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Không thể gửi phiếu khảo sát. Vui lòng thử lại.';
        setValidationError(msg);
        toast.error('Gửi khảo sát không thành công', msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5">
      {/* Breadcrumb chuẩn VBS */}
      <nav
        aria-label="Đường dẫn trang"
        className="flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
      >
        <Link href="/learner/dashboard" className="transition-colors hover:text-brand">
          Trang chủ
        </Link>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <span>Tương tác học viên</span>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <strong className="font-semibold text-vbs-text">Khảo sát ẩn danh sau đào tạo</strong>
      </nav>

      {/* Header + Bộ chọn chuyển lớp học */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-vbs-text sm:text-[26px]">
            Khảo sát Đánh giá Ẩn danh Sau Đào tạo
          </h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">
            Đánh giá chất lượng chuyên đề, Giảng viên phụ trách và mức độ ứng dụng thực tế tại các
            đơn vị thành viên TKV (FR-LRN-06).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {participatingClasses.length > 0 ? (
            <div className="flex items-center gap-2 rounded-[10px] border border-vbs-borderStrong bg-white px-3 py-1.5 shadow-sm">
              <BookOpen className="h-4 w-4 shrink-0 text-brand" />
              <label
                htmlFor="surveyClassSelect"
                className="whitespace-nowrap text-[12.5px] font-medium text-vbs-muted"
              >
                Lớp đánh giá:
              </label>
              <select
                id="surveyClassSelect"
                value={activeClass?.id ?? ''}
                onChange={(e) => handleSelectClass(e.target.value)}
                className="max-w-[280px] truncate bg-transparent text-[13px] font-bold text-vbs-text focus:outline-none sm:max-w-[340px]"
              >
                {participatingClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.code} · {cls.courseTitle ?? cls.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              void classesQuery.refetch();
              if (activeClass?.id) {
                void summaryQuery.refetch();
              }
            }}
            disabled={classesQuery.isFetching || summaryQuery.isFetching}
            className="vbs-btn vbs-btn-secondary text-[13px]"
          >
            <RefreshCw
              className={cn(
                'h-4 w-4',
                (classesQuery.isFetching || summaryQuery.isFetching) && 'animate-spin'
              )}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* Cam kết Bảo mật Ẩn danh một chiều SHA-256 chuẩn VBS – TKV (ATTT Cấp độ 2) */}
      <section
        aria-label="Cam kết bảo mật ẩn danh một chiều SHA-256"
        className="rounded-vbs border border-brand/25 bg-gradient-to-r from-brand-50/90 via-white to-accent-50/55 p-4 shadow-vbs"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-brand text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14.5px] font-bold text-brand">
                  Cam kết Bảo mật Ẩn danh Một chiều chuẩn VBS – TKV
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand">
                  <Lock className="h-3 w-3" />
                  SHA-256 enrollment_hash
                </span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-vbs-text">
                Hệ thống sử dụng thuật toán băm mật mã một chiều{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-brand">
                  SHA-256(enrollment_hash)
                </code>{' '}
                chỉ nhằm mục đích kiểm soát mỗi học viên gửi đúng <strong>01 phiếu/lớp</strong>. Bản
                ghi phản hồi <strong>tuyệt đối không lưu định danh cá nhân</strong> (họ tên, mã nhân
                viên, mã ghi danh); Giảng viên và CBQL chỉ tiếp cận số liệu thống kê tổng hợp.
              </p>
            </div>
          </div>

          <Badge variant="brand" className="self-start sm:self-center">
            ATTT Cấp độ 2 · Ẩn danh 100%
          </Badge>
        </div>
      </section>

      {/* Trạng thái đang tải danh sách lớp */}
      {classesQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
          <div className="vbs-card space-y-4 p-6">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      ) : classesQuery.isError ? (
        <div
          role="alert"
          className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50 p-4 text-[13px] text-danger"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              {isLmsApiError(classesQuery.error)
                ? classesQuery.error.message
                : 'Không thể tải danh sách lớp học để thực hiện khảo sát.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void classesQuery.refetch()}
            className="vbs-btn vbs-btn-secondary text-[12.5px]"
          >
            Thử lại
          </button>
        </div>
      ) : participatingClasses.length === 0 || !activeClass ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="Chưa có lớp học nào để thực hiện khảo sát sau đào tạo"
          description="Khi bạn tham gia hoặc hoàn thành lớp học tại Trường Quản trị Kinh doanh — Vinacomin, phiếu khảo sát đánh giá ẩn danh của lớp sẽ mở tại đây."
          action={
            <Link href="/learner/courses" className="vbs-btn vbs-btn-primary text-[13px]">
              Khám phá danh sách khóa học
            </Link>
          }
        />
      ) : (
        <>
          {/* Thanh thẻ chọn nhanh các lớp đang tham gia (khớp sv-selector-list trong khao-sat.html) */}
          {participatingClasses.length > 1 ? (
            <section
              aria-label="Chọn lớp học cần khảo sát"
              className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
              {participatingClasses.slice(0, 6).map((cls) => {
                const isSelected = cls.id === activeClass.id;
                const isKnownDone =
                  Boolean(locallySubmittedClassIds[cls.id]) ||
                  (isSelected && Boolean(summary?.hasCurrentUserSubmitted));
                const enrollBadge = getEnrollmentBadgeLabelVN(cls.myEnrollmentStatus);

                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => handleSelectClass(cls.id)}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-vbs border p-3.5 text-left transition-all',
                      isSelected
                        ? 'border-brand bg-white shadow-vbs ring-1 ring-brand/30'
                        : 'border-vbs-border bg-vbs-surface/80 hover:border-brand/45 hover:bg-white'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-brand-50 px-2 py-0.5 font-mono text-[11.5px] font-bold text-brand">
                          {cls.code}
                        </span>
                        {enrollBadge ? (
                          <span className="text-[11px] font-medium text-vbs-faint">
                            · {enrollBadge}
                          </span>
                        ) : null}
                      </div>
                      <div className="line-clamp-1 text-[13.5px] font-bold text-vbs-text">
                        {cls.courseTitle ?? cls.name}
                      </div>
                      <div className="truncate text-[12px] text-vbs-muted">
                        GV: {cls.instructorName ?? 'Giảng viên VBS'} ·{' '}
                        {formatDateVN(cls.startDate)} – {formatDateVN(cls.endDate)}
                      </div>
                    </div>

                    {isKnownDone ? (
                      <Badge variant="success" className="shrink-0">
                        Đã gửi
                      </Badge>
                    ) : isSelected ? (
                      <Badge variant="brand" className="shrink-0">
                        Đang chọn
                      </Badge>
                    ) : null}
                  </button>
                );
              })}
            </section>
          ) : null}

          {/* Banner Thông tin Lớp / Khóa học đang đánh giá (khớp KhaoSat.png) */}
          <section
            aria-labelledby="activeSurveyCourseTitle"
            className="vbs-card flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center"
          >
            <div className="flex items-start gap-4">
              {/* Minh họa SVG nội bộ 0 CDN khớp khao-sat.html */}
              <div
                aria-hidden="true"
                className="hidden h-16 w-20 shrink-0 items-center justify-center rounded-[12px] bg-brand-50 sm:flex"
              >
                <svg width="64" height="52" viewBox="0 0 84 68" fill="none">
                  <rect x="12" y="8" width="40" height="52" rx="5" fill="#1c498c" />
                  <rect x="16" y="13" width="32" height="43" rx="3" fill="#FFFFFF" />
                  <rect x="25" y="5" width="14" height="6" rx="2.5" fill="#5D7FB9" />
                  <rect x="20" y="20" width="6" height="6" rx="1.2" fill="#2563B0" />
                  <rect x="29" y="21.5" width="14" height="2.2" rx="1" fill="#CBD5E1" />
                  <rect x="20" y="31" width="6" height="6" rx="1.2" fill="#1F9D57" />
                  <rect x="29" y="32.5" width="14" height="2.2" rx="1" fill="#CBD5E1" />
                  <rect x="20" y="42" width="6" height="6" rx="1.2" fill="#D99A2B" />
                  <rect x="29" y="43.5" width="12" height="2.2" rx="1" fill="#CBD5E1" />
                  <circle cx="65" cy="24" r="9" fill="#FBF3E3" stroke="#D99A2B" strokeWidth="1.8" />
                  <path
                    d="m65 18.5 1.7 3.5 3.8.55-2.75 2.68.65 3.77L65 27.2l-3.4 1.8.65-3.77-2.75-2.68 3.8-.55Z"
                    fill="#D99A2B"
                  />
                  <circle cx="65" cy="47" r="9" fill="#E7F6ED" stroke="#1F9D57" strokeWidth="1.8" />
                  <path
                    d="M61.5 47.2l2.4 2.4 4.8-5"
                    stroke="#1F9D57"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="brand">Mã lớp: {activeClass.code}</Badge>
                  <Badge variant="neutral">
                    {DELIVERY_MODE_LABELS_VN[activeClass.deliveryMode] ??
                      activeClass.deliveryMode}
                  </Badge>
                  {hasSubmitted ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã hoàn thành khảo sát
                    </Badge>
                  ) : (
                    <Badge variant="accent">Chờ gửi đánh giá</Badge>
                  )}
                </div>

                <h2
                  id="activeSurveyCourseTitle"
                  className="text-[18px] font-bold leading-snug text-vbs-text"
                >
                  {activeClass.courseTitle
                    ? `${activeClass.courseTitle} — ${activeClass.name}`
                    : activeClass.name}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-vbs-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-brand" />
                    Giảng viên:{' '}
                    <strong className="font-semibold text-vbs-text">
                      {activeClass.instructorName ?? 'Đội ngũ Giảng viên VBS'}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-brand" />
                    Thời gian học:{' '}
                    <span className="vbs-tabular font-medium text-vbs-text">
                      {formatDateVN(activeClass.startDate)} – {formatDateVN(activeClass.endDate)}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {!hasSubmitted && summary && summary.totalResponses > 0 ? (
              <button
                type="button"
                onClick={() => setPreviewStatsWhenPending((prev) => !prev)}
                className="vbs-btn vbs-btn-secondary shrink-0 text-[12.5px]"
              >
                <BarChart3 className="h-4 w-4" />
                <span>
                  {previewStatsWhenPending
                    ? 'Quay lại biểu mẫu đánh giá'
                    : `Xem thống kê lớp (${formatNumberVN(summary.totalResponses, 0)} phiếu)`}
                </span>
              </button>
            ) : null}
          </section>

          {/* Cảnh báo 409 SURVEY_ALREADY_SUBMITTED nếu xảy ra khi bấm gửi */}
          {duplicateConflictBanner ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-vbs border border-warning/45 bg-warning-50 px-4 py-3.5 text-[13px] text-[#7C4E05]"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C67D0A]" />
              <div>
                <strong className="font-bold">
                  Đã ghi nhận phiếu khảo sát trước đó (409 — SURVEY_ALREADY_SUBMITTED):{' '}
                </strong>
                <span>{duplicateConflictBanner}</span>
              </div>
            </div>
          ) : null}

          {/* Nội dung chính: Loading / Form khảo sát / Thống kê tổng hợp sau khi gửi */}
          {summaryQuery.isLoading ? (
            <div className="vbs-card space-y-4 p-6">
              <Skeleton className="h-6 w-64" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : hasSubmitted || previewStatsWhenPending ? (
            <FeedbackSurveySummarySection
              activeClass={activeClass}
              summary={summary}
              hasCurrentUserSubmitted={hasSubmitted}
              onBackToForm={
                !hasSubmitted
                  ? () => setPreviewStatsWhenPending(false)
                  : undefined
              }
            />
          ) : (
            /* Biểu mẫu đánh giá trực quan */
            <form
              onSubmit={handleSubmitSurvey}
              className="vbs-card space-y-6 p-5 sm:p-6"
              noValidate
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-vbs-border pb-4">
                <div>
                  <h3 className="text-[17px] font-bold text-vbs-text">
                    Phiếu khảo sát chất lượng đào tạo
                  </h3>
                  <p className="mt-0.5 text-[13px] text-vbs-muted">
                    Vui lòng hoàn thành các tiêu chí đánh giá bắt buộc có dấu{' '}
                    <span className="font-bold text-danger">*</span> trước khi gửi phiếu ẩn danh.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetForm}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-vbs-muted transition-colors hover:text-brand"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đặt lại lựa chọn
                </button>
              </div>

              {validationError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 px-4 py-3 text-[13px] text-danger"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="font-medium">{validationError}</span>
                </div>
              ) : null}

              {/* Tiêu chí 1: Chấm sao tổng thể 1..5 sao (ratingStars) */}
              <div className="space-y-3 rounded-vbs border border-vbs-border bg-vbs-surface2/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[14.5px] font-bold text-vbs-text">
                    1. Đánh giá mức độ hài lòng tổng thể đối với khóa học / lớp học{' '}
                    <span className="text-danger">*</span>
                  </label>
                  <span className="text-[12.5px] font-semibold text-brand">
                    {COURSE_STAR_LABELS_VN[hoverCourseStars || ratingStars]}
                  </span>
                </div>

                {/* Dãy 5 sao tương tác + 5 thẻ mức độ trực quan */}
                <div
                  role="radiogroup"
                  aria-label="Chấm sao tổng thể khóa học từ 1 đến 5 sao"
                  className="flex flex-wrap items-center gap-2"
                >
                  {[1, 2, 3, 4, 5].map((starValue) => {
                    const active = (hoverCourseStars || ratingStars) >= starValue;
                    return (
                      <button
                        key={starValue}
                        type="button"
                        role="radio"
                        aria-checked={ratingStars === starValue}
                        aria-label={`Tổng thể ${starValue} sao`}
                        onMouseEnter={() => setHoverCourseStars(starValue)}
                        onMouseLeave={() => setHoverCourseStars(0)}
                        onClick={() => {
                          setRatingStars(starValue);
                          if (validationError) setValidationError(null);
                        }}
                        className={cn(
                          'inline-flex h-11 w-11 items-center justify-center rounded-[10px] border transition-all',
                          active
                            ? 'border-accent bg-accent-50 text-accent shadow-sm'
                            : 'border-vbs-border bg-white text-vbs-faint hover:border-accent/50'
                        )}
                      >
                        <Star
                          className={cn('h-6 w-6', active ? 'fill-accent text-accent' : '')}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-5">
                  {SATISFACTION_FACES_VN.map((item) => {
                    const selected = ratingStars === item.stars;
                    return (
                      <button
                        key={item.stars}
                        type="button"
                        onClick={() => {
                          setRatingStars(item.stars);
                          if (validationError) setValidationError(null);
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center gap-1 rounded-[10px] border px-2.5 py-2.5 text-center transition-all',
                          selected
                            ? 'border-brand bg-brand-50 font-bold text-brand ring-1 ring-brand/30'
                            : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40'
                        )}
                      >
                        <span className={cn('vbs-tabular text-[13px] font-bold', item.toneClass)}>
                          {item.stars} ★
                        </span>
                        <span className="text-[11.5px] leading-tight">{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tiêu chí 2: Đánh giá Giảng viên 1..5 sao (instructorRating) */}
              <div className="space-y-3 rounded-vbs border border-vbs-border bg-vbs-surface2/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-[14.5px] font-bold text-vbs-text">
                      2. Đánh giá chất lượng giảng dạy của Giảng viên phụ trách{' '}
                      <span className="text-danger">*</span>
                    </label>
                    <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                      Phương pháp sư phạm, chuyên môn sâu và khả năng liên hệ thực tế sản xuất tại
                      TKV ({activeClass.instructorName ?? 'Giảng viên phụ trách lớp'}).
                    </p>
                  </div>
                  <span className="text-[12.5px] font-semibold text-brand">
                    {INSTRUCTOR_STAR_LABELS_VN[hoverInstructorStars || instructorRating]}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Đánh giá Giảng viên từ 1 đến 5 sao"
                  className="flex flex-wrap items-center gap-2"
                >
                  {[1, 2, 3, 4, 5].map((starValue) => {
                    const active = (hoverInstructorStars || instructorRating) >= starValue;
                    return (
                      <button
                        key={starValue}
                        type="button"
                        role="radio"
                        aria-checked={instructorRating === starValue}
                        aria-label={`Giảng viên ${starValue} sao`}
                        onMouseEnter={() => setHoverInstructorStars(starValue)}
                        onMouseLeave={() => setHoverInstructorStars(0)}
                        onClick={() => {
                          setInstructorRating(starValue);
                          if (validationError) setValidationError(null);
                        }}
                        className={cn(
                          'inline-flex h-11 items-center gap-1.5 rounded-[10px] border px-3.5 text-[13px] font-semibold transition-all',
                          active
                            ? 'border-accent bg-accent-50 text-[#9A6309] shadow-sm'
                            : 'border-vbs-border bg-white text-vbs-muted hover:border-accent/50'
                        )}
                      >
                        <Star
                          className={cn(
                            'h-5 w-5',
                            active ? 'fill-accent text-accent' : 'text-vbs-faint'
                          )}
                        />
                        <span className="vbs-tabular">{starValue}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tiêu chí 3: Mức độ sát thực tế công việc tại mỏ/đơn vị (HIGH / MEDIUM / LOW) */}
              <div className="space-y-3 rounded-vbs border border-vbs-border bg-vbs-surface2/60 p-4">
                <div>
                  <label className="block text-[14.5px] font-bold text-vbs-text">
                    3. Mức độ sát thực tế công việc tại mỏ / đơn vị thành viên{' '}
                    <span className="text-danger">*</span>
                  </label>
                  <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                    Khả năng vận dụng kiến thức, kỹ năng đã học vào công việc chuyên môn và an toàn
                    lao động hằng ngày.
                  </p>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Mức độ sát thực tế công việc tại mỏ hoặc đơn vị"
                  className="grid grid-cols-1 gap-3 md:grid-cols-3"
                >
                  {RELEVANCE_LEVEL_OPTIONS_VN.map((opt) => {
                    const selected = relevanceLevel === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setRelevanceLevel(opt.value);
                          if (validationError) setValidationError(null);
                        }}
                        className={cn(
                          'flex flex-col justify-between rounded-[11px] border p-3.5 text-left transition-all',
                          selected
                            ? 'border-brand bg-brand-50/80 ring-1 ring-brand/35'
                            : 'border-vbs-border bg-white hover:border-brand/45'
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[13.5px] font-bold text-vbs-text">
                              {opt.label}
                            </strong>
                            <span
                              className={cn(
                                'grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                                selected
                                  ? 'border-brand bg-brand'
                                  : 'border-vbs-borderStrong bg-white'
                              )}
                            >
                              {selected ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              ) : null}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[12px] leading-relaxed text-vbs-muted">
                            {opt.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tiêu chí 4: Ý kiến đóng góp (comment) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="surveyCommentTextarea"
                    className="text-[14.5px] font-bold text-vbs-text"
                  >
                    4. Ý kiến đóng góp giúp Trường VBS nâng cao chất lượng khóa học (tùy chọn)
                  </label>
                  <span className="vbs-tabular text-[12px] text-vbs-faint">
                    {formatNumberVN(comment.length, 0)}/3.000
                  </span>
                </div>

                <textarea
                  id="surveyCommentTextarea"
                  rows={4}
                  maxLength={3000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={submitting}
                  placeholder="Chia sẻ cụ thể về nội dung chuyên đề, học liệu số, thời lượng thực hành hoặc công tác tổ chức lớp học..."
                  className="w-full rounded-[10px] border border-vbs-borderStrong bg-white p-3.5 text-[13.5px] leading-relaxed text-vbs-text transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] text-vbs-faint">Chèn nhanh gợi ý:</span>
                  {QUICK_FEEDBACK_SUGGESTIONS_VN.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => handleAppendSuggestion(suggestion)}
                      disabled={submitting}
                      className="rounded-full border border-vbs-border bg-vbs-surface2 px-2.5 py-1 text-[11.5px] text-vbs-muted transition-colors hover:border-brand/40 hover:bg-brand-50 hover:text-brand"
                    >
                      + {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              {/* Chân biểu mẫu */}
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-vbs-border pt-4">
                <div className="flex items-center gap-2 text-[12px] text-vbs-muted">
                  <Lock className="h-3.5 w-3.5 text-brand" />
                  <span>Gửi ẩn danh một chiều qua SHA-256 · Không lưu danh tính học viên</span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Link
                    href="/learner/discussions"
                    className="vbs-btn vbs-btn-secondary text-[13px]"
                  >
                    Qua diễn đàn thảo luận
                  </Link>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="vbs-btn vbs-btn-primary px-5 text-[13.5px]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Đang mã hóa &amp; gửi khảo sát...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Gửi phiếu khảo sát ẩn danh
                      </>
                    )}
                  </button>
                </div>
              </footer>
            </form>
          )}
        </>
      )}
    </div>
  );
}

interface FeedbackSurveySummarySectionProps {
  activeClass: ClassDto;
  summary: FeedbackSurveySummaryDto | null;
  hasCurrentUserSubmitted: boolean;
  onBackToForm?: () => void;
}

function FeedbackSurveySummarySection({
  activeClass,
  summary,
  hasCurrentUserSubmitted,
  onBackToForm,
}: FeedbackSurveySummarySectionProps) {
  const starRows = useMemo(() => {
    const map = new Map<number, { count: number; percentage: number }>();
    for (const row of summary?.starDistribution ?? []) {
      map.set(row.stars, { count: row.count, percentage: row.percentage });
    }
    const total = summary?.totalResponses ?? 0;
    return [5, 4, 3, 2, 1].map((stars) => {
      const found = map.get(stars);
      const count = found?.count ?? 0;
      const percentage =
        typeof found?.percentage === 'number'
          ? found.percentage
          : total > 0
            ? (count / total) * 100
            : 0;
      return { stars, count, percentage };
    });
  }, [summary]);

  const relevanceRows = useMemo(() => {
    const breakdown = summary?.relevanceBreakdown ?? { HIGH: 0, MEDIUM: 0, LOW: 0 };
    const total = Math.max(
      1,
      summary?.totalResponses ||
        (breakdown.HIGH ?? 0) + (breakdown.MEDIUM ?? 0) + (breakdown.LOW ?? 0)
    );
    return FEEDBACK_RELEVANCE_LEVELS.map((level) => {
      const count = breakdown[level] ?? 0;
      const pct = summary && summary.totalResponses > 0 ? (count / total) * 100 : 0;
      return {
        level,
        label: FEEDBACK_RELEVANCE_LEVEL_LABELS_VN[level],
        count,
        pct,
      };
    });
  }, [summary]);

  const highRelevancePct =
    relevanceRows.find((r) => r.level === 'HIGH')?.pct ?? 0;

  return (
    <section
      aria-label="Thống kê tổng hợp khảo sát ẩn danh lớp học"
      className="space-y-5"
    >
      {/* Banner xác nhận đã hoàn tất gửi khảo sát */}
      {hasCurrentUserSubmitted ? (
        <div
          role="status"
          className="flex flex-col justify-between gap-3 rounded-vbs border border-success/35 bg-success-50/85 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-success">
                Phiếu khảo sát ẩn danh lớp {activeClass.code} đã được ghi nhận!
              </h3>
              <p className="mt-0.5 text-[12.5px] text-vbs-text">
                Cảm ơn ý kiến đóng góp quý báu của bạn. Dưới đây là kết quả thống kê tổng hợp ẩn
                danh từ tất cả học viên của lớp học.
              </p>
            </div>
          </div>

          <Link href="/learner/discussions" className="vbs-btn vbs-btn-secondary shrink-0 text-[12.5px]">
            Thảo luận lớp học
          </Link>
        </div>
      ) : onBackToForm ? (
        <div className="flex items-center justify-between rounded-vbs border border-brand/25 bg-brand-50/60 px-4 py-3 text-[13px]">
          <span className="font-medium text-vbs-text">
            Bạn đang xem trước thống kê tổng hợp của lớp <strong>{activeClass.code}</strong> (bạn
            chưa gửi phiếu đánh giá).
          </span>
          <button
            type="button"
            onClick={onBackToForm}
            className="vbs-btn vbs-btn-primary min-h-[34px] px-3.5 py-1.5 text-[12.5px]"
          >
            Điền phiếu khảo sát ngay
          </button>
        </div>
      ) : null}

      {/* 4 Chỉ số KPI tổng hợp của lớp */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="vbs-card p-4">
          <div className="text-[12.5px] font-medium text-vbs-muted">Điểm chất lượng khóa học</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <strong className="vbs-tabular text-[26px] font-bold text-vbs-text">
              {formatNumberVN(summary?.avgRatingStars ?? 0, 2)}
            </strong>
            <span className="text-[13px] font-semibold text-accent">/ 5,0 ★</span>
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Trung bình đánh giá tổng thể</div>
        </article>

        <article className="vbs-card p-4">
          <div className="text-[12.5px] font-medium text-vbs-muted">Điểm đánh giá Giảng viên</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <strong className="vbs-tabular text-[26px] font-bold text-brand">
              {formatNumberVN(summary?.avgInstructorRating ?? 0, 2)}
            </strong>
            <span className="text-[13px] font-semibold text-accent">/ 5,0 ★</span>
          </div>
          <div className="mt-1 truncate text-[11.5px] text-vbs-faint">
            {activeClass.instructorName ?? 'Giảng viên phụ trách lớp'}
          </div>
        </article>

        <article className="vbs-card p-4">
          <div className="text-[12.5px] font-medium text-vbs-muted">Số phiếu phản hồi ẩn danh</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <strong className="vbs-tabular text-[26px] font-bold text-vbs-text">
              {formatNumberVN(summary?.totalResponses ?? 0, 0)}
            </strong>
            {typeof summary?.totalEligibleLearners === 'number' ? (
              <span className="vbs-tabular text-[13px] text-vbs-muted">
                / {formatNumberVN(summary.totalEligibleLearners, 0)} HV
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-[11.5px] text-success">
            {typeof summary?.responseRatePct === 'number'
              ? `Tỷ lệ tham gia: ${formatPercentVN(summary.responseRatePct, 1)}`
              : 'Mã hóa một chiều SHA-256'}
          </div>
        </article>

        <article className="vbs-card p-4">
          <div className="text-[12.5px] font-medium text-vbs-muted">Rất sát thực tế công việc</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <strong className="vbs-tabular text-[26px] font-bold text-success">
              {formatPercentVN(highRelevancePct, 1)}
            </strong>
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">
            Ứng dụng trực tiếp tại mỏ / đơn vị
          </div>
        </article>
      </div>

      {/* Phân bố sao & Mức độ sát thực tế */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Phân bố 1..5 sao */}
        <div className="vbs-card space-y-3.5 p-5">
          <h3 className="text-[15px] font-bold text-vbs-text">
            Phân bố mức sao hài lòng khóa học
          </h3>
          <div className="space-y-2.5">
            {starRows.map((row) => (
              <div key={row.stars} className="flex items-center gap-3 text-[12.5px]">
                <span className="vbs-tabular flex w-14 shrink-0 items-center gap-1 font-semibold text-vbs-text">
                  {row.stars} <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-vbs-bg">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, row.percentage))}%` }}
                  />
                </div>
                <span className="vbs-tabular w-24 shrink-0 text-right text-vbs-muted">
                  <strong className="text-vbs-text">{formatNumberVN(row.count, 0)}</strong> (
                  {formatPercentVN(row.percentage, 0)})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Phân bố mức độ sát thực tế công việc */}
        <div className="vbs-card space-y-3.5 p-5">
          <h3 className="text-[15px] font-bold text-vbs-text">
            Đánh giá mức độ sát thực tế công việc tại đơn vị
          </h3>
          <div className="space-y-3">
            {relevanceRows.map((item) => (
              <div key={item.level} className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-semibold text-vbs-text">{item.label}</span>
                  <span className="vbs-tabular text-vbs-muted">
                    <strong className="text-vbs-text">{formatNumberVN(item.count, 0)}</strong> phiếu
                    ({formatPercentVN(item.pct, 1)})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-vbs-bg">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      item.level === 'HIGH'
                        ? 'bg-success'
                        : item.level === 'MEDIUM'
                          ? 'bg-brand'
                          : 'bg-vbs-faint'
                    )}
                    style={{ width: `${Math.min(100, Math.max(0, item.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ý kiến đóng góp ẩn danh */}
      <div className="vbs-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareQuote className="h-5 w-5 text-brand" />
            <h3 className="text-[15.5px] font-bold text-vbs-text">
              Ý kiến đóng góp ẩn danh từ học viên ({formatNumberVN(summary?.anonymousComments?.length ?? 0, 0)})
            </h3>
          </div>
          <span className="font-mono text-[11.5px] text-vbs-faint">
            Đã lược bỏ 100% thông tin định danh cá nhân
          </span>
        </div>

        {!summary?.anonymousComments || summary.anonymousComments.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-6 text-center text-[13px] text-vbs-muted">
            Chưa có nhận xét văn bản nào được gửi kèm trong các phiếu khảo sát của lớp học này.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {summary.anonymousComments.map((item) => (
              <article
                key={item.id}
                className="rounded-[11px] border border-vbs-border bg-vbs-surface2/75 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-bold text-brand">
                      <Lock className="h-3 w-3" />
                      Học viên ẩn danh
                    </span>
                    <Badge
                      variant={
                        item.relevanceLevel === 'HIGH'
                          ? 'success'
                          : item.relevanceLevel === 'MEDIUM'
                            ? 'brand'
                            : 'neutral'
                      }
                    >
                      {FEEDBACK_RELEVANCE_LEVEL_LABELS_VN[item.relevanceLevel]}
                    </Badge>
                  </div>

                  <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                    {formatDateTimeVN(item.createdAt)}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-vbs-muted">
                  <span>
                    Khóa học: <strong className="text-accent">{item.ratingStars}/5 ★</strong>
                  </span>
                  <span>
                    Giảng viên: <strong className="text-brand">{item.instructorRating}/5 ★</strong>
                  </span>
                </div>

                <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-vbs-text">
                  {item.comment}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
