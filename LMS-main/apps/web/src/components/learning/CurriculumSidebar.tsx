'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  ShieldAlert,
  Video,
} from 'lucide-react';
import {
  LESSON_PROGRESS_STATUS_LABELS_VN,
  type LearningChapterDto,
  type LearningLessonDto,
  type MaterialType,
} from '@lms/shared-types';
import { formatPercentVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

export interface CurriculumSidebarProps {
  chapters: LearningChapterDto[];
  activeLessonId: string | null;
  completedLessonsCount: number;
  totalLessonsCount: number;
  enrollmentProgressPct: number;
  unlockSequentially: boolean;
  onSelectLesson: (lesson: LearningLessonDto) => void;
  className?: string;
}

function getLessonMaterialIcon(type: MaterialType | null | undefined) {
  switch (type) {
    case 'VIDEO_HLS':
      return <Video className="h-3.5 w-3.5 shrink-0" />;
    case 'SCORM_12':
    case 'SCORM_2004':
      return <Layers className="h-3.5 w-3.5 shrink-0" />;
    case 'PDF':
      return <FileText className="h-3.5 w-3.5 shrink-0" />;
    case 'SLIDE':
      return <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />;
    case 'ARCHIVE':
      return <FileArchive className="h-3.5 w-3.5 shrink-0" />;
    default:
      return <PlayCircle className="h-3.5 w-3.5 shrink-0" />;
  }
}

function formatLessonDurationLabel(lesson: LearningLessonDto): string {
  if (lesson.durationMinutes && lesson.durationMinutes > 0) {
    return `${lesson.durationMinutes} phút`;
  }
  const primaryDuration = lesson.materials[0]?.durationSeconds;
  if (primaryDuration && primaryDuration > 0) {
    const mins = Math.max(1, Math.round(primaryDuration / 60));
    return `${mins} phút`;
  }
  return '';
}

export function CurriculumSidebar({
  chapters,
  activeLessonId,
  completedLessonsCount,
  totalLessonsCount,
  enrollmentProgressPct,
  unlockSequentially,
  onSelectLesson,
  className,
}: CurriculumSidebarProps) {
  const [expandedChapterIds, setExpandedChapterIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const ch of chapters) {
      initial[ch.id] = true;
    }
    return initial;
  });

  // Đảm bảo chương chứa bài học đang mở luôn được mở rộng
  useEffect(() => {
    if (!activeLessonId) return;
    const owner = chapters.find((ch) => ch.lessons.some((l) => l.id === activeLessonId));
    if (owner) {
      setExpandedChapterIds((prev) => (prev[owner.id] ? prev : { ...prev, [owner.id]: true }));
    }
  }, [activeLessonId, chapters]);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapterIds((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const handleLessonClick = (lesson: LearningLessonDto, chapter: LearningChapterDto) => {
    if (!lesson.isUnlocked || !chapter.isUnlocked) {
      toast.warning(
        'Bài học đang bị khóa theo lộ trình tuần tự',
        lesson.lockedReason ||
          'Vui lòng hoàn thành bài học liền trước (đạt tiến độ yêu cầu) để mở khóa bài học này.'
      );
      return;
    }
    onSelectLesson(lesson);
  };

  const safePct = Math.min(100, Math.max(0, Math.round(enrollmentProgressPct)));

  return (
    <aside
      aria-label="Mục lục chương và bài học"
      className={cn(
        'vbs-card flex flex-col overflow-hidden lg:sticky lg:top-[78px] lg:max-h-[calc(100vh-100px)]',
        className
      )}
    >
      {/* Header tiến độ tổng */}
      <div className="border-b border-vbs-border bg-vbs-surface2 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14.5px] font-bold text-vbs-text">Nội dung khóa học</h2>
          <span className="vbs-tabular text-[12px] font-bold text-brand">
            {completedLessonsCount}/{totalLessonsCount} bài
          </span>
        </div>

        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E4E9F2]">
            <div
              className="h-full rounded-full bg-success transition-all duration-300"
              style={{ width: `${safePct}%` }}
            />
          </div>
          <span className="vbs-tabular text-[12px] font-bold text-success">
            {formatPercentVN(enrollmentProgressPct, 0)}
          </span>
        </div>

        {unlockSequentially ? (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-[8px] border border-warning/30 bg-warning-50 px-2.5 py-1.5 text-[11.5px] font-medium text-[#9A6310]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Học tuần tự: hoàn thành bài trước để mở bài sau</span>
          </div>
        ) : null}
      </div>

      {/* Danh sách chương & bài học */}
      <div className="flex-1 divide-y divide-vbs-border overflow-y-auto">
        {chapters.length === 0 ? (
          <div className="p-5 text-center text-[13px] text-vbs-muted">
            Khóa học chưa có danh sách bài giảng.
          </div>
        ) : (
          chapters.map((chapter) => {
            const isExpanded = expandedChapterIds[chapter.id] ?? true;
            const chapterDone =
              chapter.totalLessonsCount > 0 &&
              chapter.completedLessonsCount >= chapter.totalLessonsCount;

            return (
              <div key={chapter.id}>
                <button
                  type="button"
                  onClick={() => toggleChapter(chapter.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-start justify-between gap-2 bg-vbs-surface px-4 py-3 text-left transition-colors hover:bg-vbs-surface2"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    {isExpanded ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-vbs-muted" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-vbs-muted" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold leading-snug text-vbs-text">
                        Chương {chapter.chapterOrder}: {chapter.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-vbs-muted">
                        <span className="vbs-tabular">
                          {chapter.completedLessonsCount}/{chapter.totalLessonsCount} hoàn thành
                        </span>
                        {!chapter.isUnlocked ? (
                          <span className="inline-flex items-center gap-1 text-[#B4791A]">
                            <Lock className="h-3 w-3" />
                            Đang khóa
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  {chapterDone ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  ) : null}
                </button>

                {isExpanded ? (
                  <ul className="divide-y divide-vbs-border/60 bg-[#FAFBFD]">
                    {chapter.lessons.map((lesson) => {
                      const isActive = lesson.id === activeLessonId;
                      const isLocked = !lesson.isUnlocked || !chapter.isUnlocked;
                      const status = lesson.progress?.status ?? 'NOT_STARTED';
                      const isCompleted = status === 'COMPLETED' || lesson.progress?.isCompleted;
                      const isInProgress = status === 'IN_PROGRESS' && !isCompleted;
                      const primaryType =
                        lesson.primaryMaterialType ?? lesson.materials[0]?.materialType ?? null;
                      const durationLabel = formatLessonDurationLabel(lesson);

                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            onClick={() => handleLessonClick(lesson, chapter)}
                            aria-current={isActive ? 'step' : undefined}
                            className={cn(
                              'flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors',
                              isActive
                                ? 'border-l-[3px] border-l-brand bg-brand-50/80 pl-[13px]'
                                : 'border-l-[3px] border-l-transparent hover:bg-vbs-surface',
                              isLocked && 'cursor-not-allowed opacity-65'
                            )}
                          >
                            {/* Biểu tượng trạng thái bài học */}
                            <span className="mt-0.5 shrink-0">
                              {isLocked ? (
                                <Lock className="h-4 w-4 text-vbs-faint" />
                              ) : isCompleted ? (
                                <CheckCircle2 className="h-4 w-4 text-success" />
                              ) : isInProgress ? (
                                <PlayCircle className="h-4 w-4 text-brand" />
                              ) : (
                                <span
                                  className={cn(
                                    'flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-bold',
                                    isActive
                                      ? 'border-brand bg-brand text-white'
                                      : 'border-vbs-borderStrong text-vbs-muted'
                                  )}
                                >
                                  {lesson.lessonOrder}
                                </span>
                              )}
                            </span>

                            {/* Thông tin bài học */}
                            <div className="min-w-0 flex-1">
                              <div
                                className={cn(
                                  'text-[12.5px] leading-snug',
                                  isActive
                                    ? 'font-bold text-brand'
                                    : isLocked
                                      ? 'font-medium text-vbs-muted'
                                      : 'font-medium text-vbs-text'
                                )}
                              >
                                Bài {lesson.lessonOrder}: {lesson.title}
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-vbs-muted">
                                <span className="inline-flex items-center gap-1">
                                  {getLessonMaterialIcon(primaryType)}
                                  {durationLabel || LESSON_PROGRESS_STATUS_LABELS_VN[status]}
                                </span>

                                {isCompleted ? (
                                  <Badge variant="success" className="px-1.5 py-0 text-[10px]">
                                    Hoàn thành
                                  </Badge>
                                ) : isInProgress ? (
                                  <span className="vbs-tabular font-semibold text-brand">
                                    {Math.round(lesson.progress?.progressPct ?? 0)}%
                                  </span>
                                ) : null}

                                {lesson.isMandatory && !isCompleted ? (
                                  <span
                                    title="Bài học bắt buộc"
                                    className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#B4791A]"
                                  >
                                    <ShieldAlert className="h-3 w-3" />
                                    Bắt buộc
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
