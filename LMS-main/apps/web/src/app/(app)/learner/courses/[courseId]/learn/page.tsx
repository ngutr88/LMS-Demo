'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldAlert,
  StickyNote,
  User,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN,
  MATERIAL_TYPE_LABELS_VN,
  type AssignmentSubmissionStatus,
  type LearningLessonDto,
  type LearningLessonMaterialDto,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  formatTimeVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  CurriculumSidebar,
  HlsAntiSkipPlayer,
  LessonNotesPanel,
  ScormCmiBridge,
} from '@/components/learning';
import {
  DELIVERY_MODE_SHORT_VN,
  LearnerAccessDeniedFallback,
  formatFileSizeVN,
} from '@/components/learner';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type PlayerTab = 'overview' | 'materials' | 'notes' | 'assignments';

const ASSIGNMENT_BADGE_VARIANT: Record<AssignmentSubmissionStatus, BadgeVariant> = {
  DRAFT: 'warning',
  SUBMITTED: 'brand',
  GRADED: 'success',
  RETURNED: 'danger',
};

function CoursePlayerInner() {
  const params = useParams<{ courseId: string }>();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const rawCourseId = params?.courseId;
  const courseId = Array.isArray(rawCourseId) ? rawCourseId[0] : (rawCourseId ?? '');
  const queryClassId = searchParams.get('classId');
  const queryLessonId = searchParams.get('lessonId');

  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PlayerTab>('overview');
  const [wideMode, setWideMode] = useState<boolean>(false);
  const [currentVideoSeconds, setCurrentVideoSeconds] = useState<number>(0);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(null);

  // Nếu URL chưa truyền classId, tự tìm lớp đang học của khóa từ getCourse / listClasses
  const fallbackCourseQuery = useQuery({
    queryKey: ['learner', 'course-resolve-class', courseId],
    queryFn: async () => {
      const [courseRes, classesRes] = await Promise.all([
        apiClient.getCourse(courseId),
        apiClient.listClasses({ courseId, limit: 50 }),
      ]);
      const allClasses = [
        ...(courseRes.data.openClasses ?? []),
        ...(classesRes.data ?? []),
      ];
      const activeEnrolled = allClasses.find(
        (c) => c.myEnrollmentStatus === 'ACTIVE' || c.myEnrollmentStatus === 'COMPLETED'
      );
      if (activeEnrolled) return activeEnrolled.id;
      const inProgress = allClasses.find((c) => c.status === 'IN_PROGRESS');
      return inProgress?.id ?? allClasses[0]?.id ?? null;
    },
    enabled: Boolean(courseId) && !queryClassId,
  });

  const resolvedClassId = queryClassId || fallbackCourseQuery.data || null;

  const learningStateQuery = useQuery({
    queryKey: ['learner', 'course-learning-state', resolvedClassId],
    queryFn: () => apiClient.getCourseLearningState(resolvedClassId!),
    enabled: Boolean(resolvedClassId),
  });

  const state = learningStateQuery.data?.data ?? null;

  const orderedLessons = useMemo<LearningLessonDto[]>(() => {
    if (!state) return [];
    const list: LearningLessonDto[] = [];
    for (const ch of state.chapters) {
      for (const lesson of ch.lessons) {
        list.push(lesson);
      }
    }
    return list;
  }, [state]);

  // Chọn bài học mặc định hợp lệ
  useEffect(() => {
    if (orderedLessons.length === 0) return;

    setActiveLessonId((prev) => {
      if (prev && orderedLessons.some((l) => l.id === prev && l.isUnlocked)) {
        return prev;
      }
      if (queryLessonId) {
        const fromQuery = orderedLessons.find((l) => l.id === queryLessonId && l.isUnlocked);
        if (fromQuery) return fromQuery.id;
      }
      if (state?.currentLessonId) {
        const fromState = orderedLessons.find(
          (l) => l.id === state.currentLessonId && l.isUnlocked
        );
        if (fromState) return fromState.id;
      }
      const firstUnlocked = orderedLessons.find((l) => l.isUnlocked);
      return firstUnlocked?.id ?? orderedLessons[0].id;
    });
  }, [orderedLessons, queryLessonId, state?.currentLessonId]);

  const activeLesson = useMemo(
    () => orderedLessons.find((l) => l.id === activeLessonId) ?? orderedLessons[0] ?? null,
    [orderedLessons, activeLessonId]
  );

  // Reset material khi đổi bài học
  useEffect(() => {
    setSelectedMaterialId(activeLesson?.materials[0]?.materialId ?? null);
    setCurrentVideoSeconds(activeLesson?.progress?.lastPositionSec ?? 0);
  }, [activeLesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeMaterial: LearningLessonMaterialDto | null = useMemo(() => {
    if (!activeLesson) return null;
    if (selectedMaterialId) {
      const found = activeLesson.materials.find((m) => m.materialId === selectedMaterialId);
      if (found) return found;
    }
    return activeLesson.materials[0] ?? null;
  }, [activeLesson, selectedMaterialId]);

  const activeLessonIndex = useMemo(
    () => (activeLesson ? orderedLessons.findIndex((l) => l.id === activeLesson.id) : -1),
    [orderedLessons, activeLesson]
  );
  const prevLesson = activeLessonIndex > 0 ? orderedLessons[activeLessonIndex - 1] : null;
  const nextLesson =
    activeLessonIndex >= 0 && activeLessonIndex < orderedLessons.length - 1
      ? orderedLessons[activeLessonIndex + 1]
      : null;

  const refreshLearningState = useCallback(() => {
    if (resolvedClassId) {
      void queryClient.invalidateQueries({
        queryKey: ['learner', 'course-learning-state', resolvedClassId],
      });
    }
    void queryClient.invalidateQueries({ queryKey: ['learner', 'dashboard'] });
  }, [queryClient, resolvedClassId]);

  const markCompleteMutation = useMutation({
    mutationFn: () =>
      apiClient.markLessonCompleted(resolvedClassId!, activeLesson!.id, {
        enrollmentId: state!.enrollment.id,
        materialId: activeMaterial?.materialId ?? null,
      }),
    onSuccess: (res) => {
      refreshLearningState();
      if (res.data.unlockedNextLessonId) {
        toast.success(
          'Đã hoàn thành bài học & Mở khóa bài kế tiếp!',
          `Tiến độ khóa học: ${formatPercentVN(res.data.enrollmentProgressPercent, 0)}`
        );
      } else {
        toast.success('Đã ghi nhận hoàn thành bài học');
      }
    },
    onError: (err) => {
      toast.error(
        'Chưa thể đánh dấu hoàn thành bài học',
        isLmsApiError(err) ? err.message : 'Vui lòng hoàn thành thời lượng học liệu yêu cầu.'
      );
    },
  });

  const handleSelectLesson = (lesson: LearningLessonDto) => {
    setActiveLessonId(lesson.id);
  };

  const handleGoNext = () => {
    if (!nextLesson) return;
    if (!nextLesson.isUnlocked) {
      toast.warning(
        'Bài tiếp theo đang bị khóa',
        nextLesson.lockedReason ||
          'Bạn cần hoàn thành bài học hiện tại trước khi chuyển sang bài kế tiếp.'
      );
      return;
    }
    setActiveLessonId(nextLesson.id);
  };

  const handleJumpToTimestamp = (seconds: number) => {
    setSeekRequest({ seconds, nonce: Date.now() });
  };

  const isLoading =
    (!queryClassId && fallbackCourseQuery.isLoading) ||
    (Boolean(resolvedClassId) && learningStateQuery.isLoading);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-4">
        <Skeleton className="h-6 w-80" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <Skeleton className="aspect-video w-full rounded-[12px]" />
            <Skeleton className="h-56 w-full rounded-[12px]" />
          </div>
          <Skeleton className="h-[520px] w-full rounded-[12px]" />
        </div>
      </div>
    );
  }

  if (!resolvedClassId) {
    return (
      <div className="mx-auto max-w-[820px] py-8">
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-warning" />}
          title="Chưa xác định được lớp học để vào học"
          description="Bạn chưa ghi danh vào lớp học nào thuộc khóa học này hoặc đường dẫn thiếu mã lớp (classId). Vui lòng quay lại trang chi tiết khóa học để đăng ký lớp."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link
                href={`/learner/courses/${encodeURIComponent(courseId)}`}
                className="vbs-btn vbs-btn-primary"
              >
                Xem chi tiết &amp; đăng ký lớp
              </Link>
              <Link href="/learner/courses" className="vbs-btn vbs-btn-secondary">
                Danh sách khóa học
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (learningStateQuery.isError || !state) {
    const errMsg = isLmsApiError(learningStateQuery.error)
      ? learningStateQuery.error.message
      : 'Không thể tải dữ liệu bài giảng. Vui lòng kiểm tra trạng thái ghi danh lớp học.';

    return (
      <div className="mx-auto max-w-[820px] py-8">
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-danger" />}
          title="Không thể mở trình học bài giảng"
          description={errMsg}
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void learningStateQuery.refetch()}
                className="vbs-btn vbs-btn-primary"
              >
                <RefreshCw className="h-4 w-4" />
                Thử tải lại
              </button>
              <Link
                href={`/learner/courses/${encodeURIComponent(courseId)}`}
                className="vbs-btn vbs-btn-secondary"
              >
                Quay lại chi tiết khóa học
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const effectiveMaterialType =
    activeMaterial?.materialType ?? activeLesson?.primaryMaterialType ?? null;
  const isVideoLesson =
    effectiveMaterialType === 'VIDEO_HLS' ||
    (!effectiveMaterialType && Boolean(activeLesson?.hlsManifestUrl));
  const isScormLesson =
    effectiveMaterialType === 'SCORM_12' || effectiveMaterialType === 'SCORM_2004';
  const isActiveLessonCompleted = Boolean(
    activeLesson?.progress?.isCompleted || activeLesson?.progress?.status === 'COMPLETED'
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Thanh Breadcrumb & Badge quy chế khóa học */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Đường dẫn bài giảng" className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-vbs-faint">
          <Link href="/learner/dashboard" className="hover:text-brand hover:underline">
            Trang chủ
          </Link>
          <span>›</span>
          <Link href="/learner/courses" className="hover:text-brand hover:underline">
            Khóa học của tôi
          </Link>
          <span>›</span>
          <Link
            href={`/learner/courses/${encodeURIComponent(state.course.id)}`}
            className="hover:text-brand hover:underline"
          >
            {state.course.title}
          </Link>
          {activeLesson ? (
            <>
              <span>›</span>
              <span className="font-semibold text-vbs-text">
                Bài {activeLesson.lessonOrder}: {activeLesson.title}
              </span>
            </>
          ) : null}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">Lớp {state.classCode}</Badge>
          {state.course.isMandatory ? <Badge variant="danger">Bắt buộc ATLĐ</Badge> : null}
          {state.preventFastForward ? (
            <Badge variant="warning">
              <ShieldAlert className="h-3.5 w-3.5" />
              Chống tua {state.mandatoryMaxPlaybackRate.toFixed(1)}x
            </Badge>
          ) : null}
          <button
            type="button"
            onClick={() => setWideMode((prev) => !prev)}
            title={wideMode ? 'Hiện mục lục bài học' : 'Mở rộng khung bài giảng'}
            className="vbs-btn vbs-btn-secondary hidden px-2.5 py-1 text-[12px] lg:inline-flex"
          >
            {wideMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {wideMode ? 'Hiện mục lục' : 'Chế độ rộng'}
          </button>
        </div>
      </div>

      {/* Bố cục 2 cột: Trình phát + Tabs (trái) & Mục lục chương bài (phải) */}
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-5',
          wideMode ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(0,1fr)_350px]'
        )}
      >
        {/* CỘT TRÁI: TRÌNH PHÁT & THÔNG TIN BÀI HỌC */}
        <div className="min-w-0 space-y-4">
          {!activeLesson ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title="Khóa học chưa có bài học khả dụng"
              description="Vui lòng liên hệ Giảng viên hoặc Phòng Đào tạo VBS để cập nhật đề cương."
            />
          ) : (
            <>
              {/* Tiêu đề bài học hiện tại */}
              <div className="vbs-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border bg-vbs-surface2 px-4 py-3">
                  <div className="min-w-0">
                    <h1 className="text-[17px] font-bold leading-snug text-vbs-text sm:text-[18.5px]">
                      Bài {activeLesson.lessonOrder}: {activeLesson.title}
                    </h1>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-vbs-muted">
                      <span>
                        {effectiveMaterialType
                          ? MATERIAL_TYPE_LABELS_VN[effectiveMaterialType]
                          : 'Bài học trực tuyến'}
                      </span>
                      {activeLesson.durationMinutes ? (
                        <>
                          <span>·</span>
                          <span>{activeLesson.durationMinutes} phút</span>
                        </>
                      ) : null}
                      {state.instructorName ? (
                        <>
                          <span>·</span>
                          <span>GV: {state.instructorName}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {isActiveLessonCompleted ? (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã hoàn thành
                    </Badge>
                  ) : (
                    <Badge variant="brand">
                      Tiến độ: {formatPercentVN(activeLesson.progress?.progressPct ?? 0, 0)}
                    </Badge>
                  )}
                </div>

                {/* Vùng trình phát theo loại học liệu */}
                <div className="p-4">
                  {isVideoLesson ? (
                    <HlsAntiSkipPlayer
                      key={`${state.enrollment.id}:${activeLesson.id}:${activeMaterial?.materialId ?? ''}`}
                      enrollmentId={state.enrollment.id}
                      lesson={activeLesson}
                      material={activeMaterial}
                      preventFastForward={state.preventFastForward}
                      mandatoryVideoMinPct={state.mandatoryVideoMinPct}
                      mandatoryMaxPlaybackRate={state.mandatoryMaxPlaybackRate}
                      seekRequest={seekRequest}
                      onCurrentTimeChange={setCurrentVideoSeconds}
                      onProgressUpdated={refreshLearningState}
                    />
                  ) : isScormLesson && activeMaterial ? (
                    <ScormCmiBridge
                      key={`${state.enrollment.id}:${activeLesson.id}:${activeMaterial.materialId}`}
                      enrollmentId={state.enrollment.id}
                      lesson={activeLesson}
                      material={activeMaterial}
                      onProgressUpdated={refreshLearningState}
                    />
                  ) : (
                    /* Học liệu PDF / Slide / Văn bản đọc hiểu */
                    <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                            <FileText className="h-5 w-5" />
                          </span>
                          <div>
                            <h2 className="text-[15.5px] font-bold text-vbs-text">
                              {activeMaterial?.title ?? activeLesson.title}
                            </h2>
                            <p className="mt-1 text-[13px] text-vbs-muted">
                              {activeMaterial
                                ? `${MATERIAL_TYPE_LABELS_VN[activeMaterial.materialType]} · ${formatFileSizeVN(activeMaterial.fileSizeBytes)}${
                                    activeMaterial.pageCount
                                      ? ` · ${activeMaterial.pageCount} trang`
                                      : ''
                                  }`
                                : 'Nội dung tài liệu đọc hiểu bài học theo đề cương VBS.'}
                            </p>
                          </div>
                        </div>

                        {activeMaterial?.downloadUrl ? (
                          <a
                            href={activeMaterial.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="vbs-btn vbs-btn-secondary px-3 py-1.5 text-[12.5px]"
                          >
                            <Download className="h-4 w-4" />
                            Mở / Tải tài liệu
                          </a>
                        ) : null}
                      </div>

                      {activeLesson.summaryHtml ? (
                        <div
                          className="prose prose-sm mt-4 max-w-none rounded-[9px] border border-vbs-border bg-vbs-surface p-4 text-[13.5px] leading-relaxed text-vbs-text"
                          dangerouslySetInnerHTML={{ __html: activeLesson.summaryHtml }}
                        />
                      ) : (
                        <p className="mt-4 rounded-[9px] border border-vbs-border bg-vbs-surface p-4 text-[13.5px] leading-relaxed text-vbs-muted">
                          Học viên đọc kỹ tài liệu chuyên đề được giảng viên đính kèm, sau đó nhấn{' '}
                          <strong>Đánh dấu hoàn thành bài học</strong> để mở khóa nội dung tiếp theo.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Thanh điều hướng Bài trước / Đánh dấu hoàn thành / Bài tiếp theo */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-vbs-border bg-vbs-surface2 px-4 py-3">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
                    className="vbs-btn vbs-btn-secondary px-3.5 py-1.5 text-[12.5px] disabled:opacity-45"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Bài trước
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isActiveLessonCompleted && !isScormLesson && (!isVideoLesson || !state.preventFastForward) ? (
                      <button
                        type="button"
                        disabled={markCompleteMutation.isPending}
                        onClick={() => markCompleteMutation.mutate()}
                        className="vbs-btn vbs-btn-secondary border-success/40 text-success hover:bg-success-50 px-3.5 py-1.5 text-[12.5px]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {markCompleteMutation.isPending
                          ? 'Đang ghi nhận...'
                          : 'Đánh dấu hoàn thành'}
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={!nextLesson}
                    onClick={handleGoNext}
                    className="vbs-btn vbs-btn-primary px-3.5 py-1.5 text-[12.5px] disabled:opacity-45"
                  >
                    Bài tiếp theo
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 4 Tab chi tiết dưới bài giảng */}
              <section className="vbs-card overflow-hidden">
                <nav
                  role="tablist"
                  aria-label="Thông tin và công cụ học tập"
                  className="flex gap-5 overflow-x-auto border-b border-vbs-border px-5"
                >
                  {(
                    [
                      { id: 'overview', label: 'Nội dung bài học', count: null },
                      {
                        id: 'materials',
                        label: 'Tài liệu bài học',
                        count: activeLesson.materials.length,
                      },
                      { id: 'notes', label: 'Ghi chú cá nhân', count: null },
                      {
                        id: 'assignments',
                        label: 'Bài tự luận của khóa',
                        count: state.assignments.length,
                      },
                    ] as const
                  ).map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1.5 border-b-2 py-3.5 text-[13.5px] font-semibold transition-colors',
                          isActive
                            ? 'border-brand text-brand'
                            : 'border-transparent text-vbs-muted hover:text-vbs-text'
                        )}
                      >
                        {tab.id === 'notes' ? <StickyNote className="h-3.5 w-3.5" /> : null}
                        {tab.id === 'assignments' ? <ClipboardList className="h-3.5 w-3.5" /> : null}
                        <span>{tab.label}</span>
                        {tab.count !== null ? (
                          <span className="vbs-tabular rounded-full bg-vbs-bg px-2 py-0.5 text-[11px] font-bold text-vbs-muted">
                            {tab.count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </nav>

                <div className="p-5">
                  {/* Tab 1: Nội dung bài học */}
                  {activeTab === 'overview' ? (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-[15.5px] font-bold text-vbs-text">
                          Tóm tắt nội dung bài học
                        </h2>
                        {activeLesson.summaryHtml ? (
                          <div
                            className="mt-2 text-[13.5px] leading-relaxed text-vbs-muted"
                            dangerouslySetInnerHTML={{ __html: activeLesson.summaryHtml }}
                          />
                        ) : (
                          <p className="mt-2 text-[13.5px] leading-relaxed text-vbs-muted">
                            {state.course.description ||
                              'Nội dung đào tạo chuẩn hóa theo chương trình Trường Quản trị Kinh doanh Vinacomin (VBS — TKV).'}
                          </p>
                        )}
                      </div>

                      <div className="grid gap-3 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-4 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
                        <div className="flex items-center gap-2 text-vbs-muted">
                          <User className="h-4 w-4 shrink-0 text-brand" />
                          <span>
                            GV: <strong className="text-vbs-text">{state.instructorName ?? 'VBS'}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-vbs-muted">
                          <Clock className="h-4 w-4 shrink-0 text-brand" />
                          <span>
                            Hình thức:{' '}
                            <strong className="text-vbs-text">
                              {DELIVERY_MODE_SHORT_VN[state.deliveryMode]}
                            </strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-vbs-muted">
                          <Calendar className="h-4 w-4 shrink-0 text-brand" />
                          <span className="vbs-tabular">
                            Hạn lớp:{' '}
                            <strong className="text-vbs-text">{formatDateVN(state.endDate)}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-vbs-muted">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                          <span className="vbs-tabular">
                            Tiến độ lớp:{' '}
                            <strong className="text-success">
                              {formatPercentVN(state.enrollment.progressPct, 0)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Tab 2: Tài liệu đính kèm bài học */}
                  {activeTab === 'materials' ? (
                    <div className="space-y-3">
                      {activeLesson.materials.length === 0 ? (
                        <EmptyState
                          icon={<FileText className="h-5 w-5" />}
                          title="Chưa có học liệu đính kèm cho bài học này"
                          description="Các video, gói SCORM, slide và tài liệu PDF của bài giảng sẽ hiển thị tại đây."
                        />
                      ) : (
                        activeLesson.materials.map((mat) => {
                          const isSelected = activeMaterial?.materialId === mat.materialId;
                          return (
                            <div
                              key={mat.id}
                              className={cn(
                                'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border p-3.5 transition-colors',
                                isSelected
                                  ? 'border-brand/50 bg-brand-50/40'
                                  : 'border-vbs-border bg-vbs-surface2'
                              )}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13.5px] font-bold text-vbs-text">
                                    {mat.title}
                                  </span>
                                  <Badge variant="brand">
                                    {MATERIAL_TYPE_LABELS_VN[mat.materialType]}
                                  </Badge>
                                  {mat.isRequired ? (
                                    <Badge variant="warning">Bắt buộc</Badge>
                                  ) : null}
                                </div>
                                <div className="mt-1 text-[12px] text-vbs-muted">
                                  Dung lượng: {formatFileSizeVN(mat.fileSizeBytes)}
                                  {mat.durationSeconds
                                    ? ` · Thời lượng: ${Math.max(1, Math.round(mat.durationSeconds / 60))} phút`
                                    : ''}
                                  {mat.pageCount ? ` · ${mat.pageCount} trang` : ''}
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {!isSelected ? (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedMaterialId(mat.materialId)}
                                    className="vbs-btn vbs-btn-secondary px-3 py-1.5 text-[12px]"
                                  >
                                    Mở trình phát
                                  </button>
                                ) : (
                                  <Badge variant="success">Đang mở</Badge>
                                )}
                                {mat.downloadUrl ? (
                                  <a
                                    href={mat.downloadUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="vbs-btn vbs-btn-secondary px-2.5 py-1.5 text-[12px]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    Tải về
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : null}

                  {/* Tab 3: Ghi chú cá nhân gắn mốc giây */}
                  {activeTab === 'notes' ? (
                    <LessonNotesPanel
                      classId={state.classId}
                      enrollmentId={state.enrollment.id}
                      lessonId={activeLesson.id}
                      currentVideoSeconds={currentVideoSeconds}
                      hasVideo={isVideoLesson}
                      onJumpToTimestamp={handleJumpToTimestamp}
                    />
                  ) : null}

                  {/* Tab 4: Bài tự luận của khóa */}
                  {activeTab === 'assignments' ? (
                    <div className="space-y-3">
                      {state.assignments.length === 0 ? (
                        <EmptyState
                          icon={<ClipboardList className="h-5 w-5" />}
                          title="Khóa học chưa có bài tự luận"
                          description="Khi Giảng viên giao bài tự luận hoặc báo cáo thu hoạch cho lớp, danh sách sẽ xuất hiện tại đây."
                        />
                      ) : (
                        state.assignments.map((asg) => {
                          const subStatus = asg.mySubmission?.status ?? null;
                          return (
                            <div
                              key={asg.id}
                              className="flex flex-col gap-3 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    href={`/learner/assignments/${encodeURIComponent(asg.id)}`}
                                    className="text-[14px] font-bold text-vbs-text hover:text-brand hover:underline"
                                  >
                                    {asg.title}
                                  </Link>
                                  {subStatus ? (
                                    <Badge variant={ASSIGNMENT_BADGE_VARIANT[subStatus]}>
                                      {ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN[subStatus]}
                                    </Badge>
                                  ) : (
                                    <Badge variant="neutral">Chưa nộp</Badge>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-vbs-muted">
                                  {asg.dueAt ? (
                                    <span className="vbs-tabular">
                                      Hạn nộp: {formatDateVN(asg.dueAt)} {formatTimeVN(asg.dueAt)}
                                    </span>
                                  ) : null}
                                  <span className="vbs-tabular">
                                    Điểm tối đa: {formatNumberVN(asg.maxScore, 0)}
                                  </span>
                                  {asg.mySubmission?.score !== null &&
                                  asg.mySubmission?.score !== undefined ? (
                                    <span className="vbs-tabular font-bold text-success">
                                      Điểm đạt: {formatNumberVN(asg.mySubmission.score, 1)}/
                                      {formatNumberVN(asg.maxScore, 0)}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <Link
                                href={`/learner/assignments/${encodeURIComponent(asg.id)}`}
                                className="vbs-btn vbs-btn-primary shrink-0 px-3.5 py-1.5 text-[12.5px]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {subStatus === 'GRADED' ? 'Xem kết quả' : 'Mở bài tự luận'}
                              </Link>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>
              </section>
            </>
          )}
        </div>

        {/* CỘT PHẢI: MỤC LỤC CHƯƠNG & BÀI HỌC */}
        {!wideMode ? (
          <CurriculumSidebar
            chapters={state.chapters}
            activeLessonId={activeLesson?.id ?? null}
            completedLessonsCount={state.completedLessonsCount}
            totalLessonsCount={state.totalLessonsCount}
            enrollmentProgressPct={state.enrollment.progressPct}
            unlockSequentially={state.unlockSequentially}
            onSelectLesson={handleSelectLesson}
          />
        ) : null}
      </div>
    </div>
  );
}

export default function LearnerCourseLearnPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1440px] space-y-4">
            <Skeleton className="h-6 w-80" />
            <Skeleton className="aspect-video w-full rounded-[12px]" />
          </div>
        }
      >
        <CoursePlayerInner />
      </Suspense>
    </PermissionGate>
  );
}
