'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Lock,
  Package,
  PlaySquare,
} from 'lucide-react';
import type { CourseChapterDto, MaterialType } from '@lms/shared-types';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import {
  formatDurationSecondsVN,
  formatFileSizeVN,
  getMaterialTypeLabel,
} from './learner-helpers';

export interface CourseCurriculumAccordionProps {
  chapters: CourseChapterDto[];
}

function renderMaterialIcon(type: MaterialType | undefined) {
  switch (type) {
    case 'VIDEO_HLS':
      return <PlaySquare className="h-4 w-4 shrink-0 text-brand" />;
    case 'SCORM_12':
    case 'SCORM_2004':
      return <Package className="h-4 w-4 shrink-0 text-[#7C3AED]" />;
    case 'PDF':
      return <FileText className="h-4 w-4 shrink-0 text-danger" />;
    case 'SLIDE':
      return <FileSpreadsheet className="h-4 w-4 shrink-0 text-accent" />;
    case 'ARCHIVE':
    default:
      return <Archive className="h-4 w-4 shrink-0 text-vbs-muted" />;
  }
}

export function CourseCurriculumAccordion({ chapters }: CourseCurriculumAccordionProps) {
  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.chapterOrder - b.chapterOrder),
    [chapters]
  );

  const [openKeys, setOpenKeys] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (sortedChapters[0]) {
      const firstKey = sortedChapters[0].id ?? `chapter-${sortedChapters[0].chapterOrder}`;
      initial[firstKey] = true;
    }
    return initial;
  });

  if (sortedChapters.length === 0) {
    return (
      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        title="Đề cương khóa học đang được cập nhật"
        description="Giảng viên chưa xuất bản danh sách chương và bài học chi tiết cho khóa học này."
      />
    );
  }

  const chapterKeys = sortedChapters.map((c, idx) => c.id ?? `chapter-${c.chapterOrder}-${idx}`);
  const allOpen = chapterKeys.every((key) => Boolean(openKeys[key]));

  const toggleChapter = (key: string) => {
    setOpenKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAll = () => {
    const nextState: Record<string, boolean> = {};
    for (const key of chapterKeys) {
      nextState[key] = !allOpen;
    }
    setOpenKeys(nextState);
  };

  return (
    <div className="space-y-2.5">
      {sortedChapters.map((chapter, idx) => {
        const key = chapter.id ?? `chapter-${chapter.chapterOrder}-${idx}`;
        const isOpen = Boolean(openKeys[key]);
        const sortedLessons = [...(chapter.lessons ?? [])].sort(
          (a, b) => a.lessonOrder - b.lessonOrder
        );

        return (
          <div
            key={key}
            className={cn(
              'overflow-hidden rounded-[10px] border bg-vbs-surface transition-colors',
              isOpen ? 'border-vbs-borderStrong' : 'border-vbs-border'
            )}
          >
            <button
              type="button"
              onClick={() => toggleChapter(key)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-vbs-surface2"
            >
              {isOpen ? (
                <FolderOpen className="h-4 w-4 shrink-0 text-brand" />
              ) : (
                <Folder className="h-4 w-4 shrink-0 text-brand" />
              )}
              <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-vbs-text">
                Chương {chapter.chapterOrder}: {chapter.title}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {chapter.unlockSequentially ? (
                  <span
                    title="Yêu cầu hoàn thành tuần tự từng bài học"
                    className="hidden items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand sm:inline-flex"
                  >
                    <Lock className="h-3 w-3" />
                    Học tuần tự
                  </span>
                ) : null}
                <span className="vbs-tabular text-[12px] text-vbs-muted">
                  {sortedLessons.length} bài
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-vbs-muted transition-transform duration-200',
                    isOpen && 'rotate-180'
                  )}
                />
              </div>
            </button>

            {isOpen ? (
              <div className="border-t border-vbs-border bg-vbs-surface2/60 px-4 py-3">
                {sortedLessons.length === 0 ? (
                  <p className="py-1 text-[13px] text-vbs-muted">
                    Chưa có bài học nào trong chương này.
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {sortedLessons.map((lesson, lIdx) => {
                      const lessonKey = lesson.id ?? `${key}-lesson-${lesson.lessonOrder}-${lIdx}`;
                      const sortedMaterials = [...(lesson.materials ?? [])].sort(
                        (a, b) => a.sortOrder - b.sortOrder
                      );

                      return (
                        <li
                          key={lessonKey}
                          className="rounded-[9px] border border-vbs-border bg-vbs-surface p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="vbs-tabular inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-50 px-1.5 text-[11px] font-bold text-brand">
                                  {lesson.lessonOrder}
                                </span>
                                <span className="text-[13.5px] font-semibold text-vbs-text">
                                  {lesson.title}
                                </span>
                                {lesson.isMandatory ? (
                                  <Badge variant="danger" className="px-2 py-0 text-[10.5px]">
                                    Bắt buộc
                                  </Badge>
                                ) : (
                                  <Badge variant="neutral" className="px-2 py-0 text-[10.5px]">
                                    Tham khảo
                                  </Badge>
                                )}
                              </div>
                              {lesson.summaryHtml ? (
                                <p className="mt-1.5 text-[12.5px] leading-relaxed text-vbs-muted">
                                  {lesson.summaryHtml.replace(/<[^>]+>/g, '')}
                                </p>
                              ) : null}
                            </div>

                            {typeof lesson.durationMinutes === 'number' &&
                            lesson.durationMinutes > 0 ? (
                              <span className="vbs-tabular inline-flex shrink-0 items-center gap-1 text-[12px] text-vbs-muted">
                                <Clock className="h-3.5 w-3.5 text-vbs-faint" />
                                {lesson.durationMinutes} phút
                              </span>
                            ) : null}
                          </div>

                          {sortedMaterials.length > 0 ? (
                            <ul className="mt-2.5 space-y-1.5 border-t border-dashed border-vbs-border pt-2.5">
                              {sortedMaterials.map((lm, mIdx) => {
                                const mat = lm.material;
                                const matKey = lm.id ?? `${lessonKey}-mat-${lm.materialId}-${mIdx}`;
                                const durationText = formatDurationSecondsVN(mat?.durationSeconds);
                                const sizeText = mat?.fileSizeBytes
                                  ? formatFileSizeVN(mat.fileSizeBytes)
                                  : '';

                                return (
                                  <li
                                    key={matKey}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-vbs-surface2 px-2.5 py-1.5 text-[12.5px]"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      {renderMaterialIcon(mat?.materialType)}
                                      <span className="truncate font-medium text-vbs-text">
                                        {mat?.title ?? `Học liệu #${lm.materialId.slice(0, 8)}`}
                                      </span>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2 text-[11.5px] text-vbs-muted">
                                      {mat?.materialType ? (
                                        <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-vbs-muted ring-1 ring-vbs-border">
                                          {getMaterialTypeLabel(mat.materialType)}
                                        </span>
                                      ) : null}
                                      {durationText ? (
                                        <span className="vbs-tabular">{durationText}</span>
                                      ) : sizeText ? (
                                        <span className="vbs-tabular">{sizeText}</span>
                                      ) : null}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ) : null}
          </div>
        );
      })}

      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline"
        >
          {allOpen ? (
            <>
              Thu gọn chương trình học
              <ChevronUp className="h-4 w-4" />
            </>
          ) : (
            <>
              Xem chi tiết toàn bộ chương trình học
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
