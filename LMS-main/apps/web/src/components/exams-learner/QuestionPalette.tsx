'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, BookmarkCheck, Flag } from 'lucide-react';
import type { ExamRoomQuestionDto } from '@lms/shared-types';
import { cn } from '@/lib/cn';
import { isExamQuestionAnswered, isMatchingPartiallyAnswered } from './exam-learner-utils';

type PaletteFilter = 'ALL' | 'UNANSWERED' | 'FLAGGED';

export interface QuestionPaletteProps {
  questions: ExamRoomQuestionDto[];
  answers: Record<string, unknown>;
  flaggedQuestionIds: string[];
  currentIndex: number;
  disabled?: boolean;
  onSelectIndex: (index: number) => void;
  onToggleFlagCurrent: () => void;
  onOpenReportCurrent: () => void;
}

export function QuestionPalette({
  questions,
  answers,
  flaggedQuestionIds,
  currentIndex,
  disabled = false,
  onSelectIndex,
  onToggleFlagCurrent,
  onOpenReportCurrent,
}: QuestionPaletteProps) {
  const [filter, setFilter] = useState<PaletteFilter>('ALL');

  const flaggedSet = useMemo(() => new Set(flaggedQuestionIds), [flaggedQuestionIds]);

  const stats = useMemo(() => {
    let answered = 0;
    for (const q of questions) {
      if (isExamQuestionAnswered(q, answers[q.id])) {
        answered += 1;
      }
    }
    return {
      total: questions.length,
      answered,
      unanswered: Math.max(0, questions.length - answered),
      flagged: questions.filter((q) => flaggedSet.has(q.id)).length,
    };
  }, [questions, answers, flaggedSet]);

  const currentQuestion = questions[currentIndex];
  const isCurrentFlagged = currentQuestion ? flaggedSet.has(currentQuestion.id) : false;

  return (
    <aside
      aria-label="Bảng điều hướng câu hỏi bài thi"
      className="vbs-card flex flex-col justify-between p-4 sm:p-5"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-vbs-text">Bảng điều hướng câu hỏi</h2>
          <span className="vbs-tabular rounded-full bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-bold text-brand">
            {stats.answered}/{stats.total} đã làm
          </span>
        </div>

        {/* Thanh tiến độ nhanh */}
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-vbs-bg">
          <div
            className="h-full rounded-full bg-success transition-all duration-200"
            style={{
              width: `${stats.total > 0 ? Math.round((stats.answered / stats.total) * 100) : 0}%`,
            }}
          />
        </div>

        {/* Chú giải 4 trạng thái màu sắc khớp prototype lam-bai-thi.html */}
        <div className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3 text-[12px] text-vbs-muted">
          <span className="inline-flex items-center gap-2">
            <i className="h-3.5 w-3.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
            Đã trả lời ({stats.answered})
          </span>
          <span className="inline-flex items-center gap-2">
            <i
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-vbs-borderStrong bg-white"
              aria-hidden="true"
            />
            Chưa trả lời ({stats.unanswered})
          </span>
          <span className="inline-flex items-center gap-2">
            <i
              className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-brand bg-brand-50"
              aria-hidden="true"
            />
            Đang xem
          </span>
          <span className="inline-flex items-center gap-2">
            <i className="h-3.5 w-3.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            Đã gắn cờ ({stats.flagged})
          </span>
        </div>

        {/* Bộ lọc nhanh danh sách ô số */}
        <div className="mt-3 flex items-center gap-1.5" role="tablist" aria-label="Lọc nhanh câu hỏi">
          {(
            [
              { key: 'ALL', label: `Tất cả (${stats.total})` },
              { key: 'UNANSWERED', label: `Chưa làm (${stats.unanswered})` },
              { key: 'FLAGGED', label: `Xem lại (${stats.flagged})` },
            ] as const
          ).map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(item.key)}
                className={cn(
                  'flex-1 rounded-[8px] border px-2 py-1 text-[11.5px] font-semibold transition-colors',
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

        {/* Lưới 5 cột các câu hỏi */}
        <div
          className="mt-4 grid grid-cols-5 gap-2.5 sm:grid-cols-6 lg:grid-cols-5"
          role="navigation"
          aria-label={`Danh sách ${questions.length} câu hỏi`}
        >
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = isExamQuestionAnswered(q, answers[q.id]);
            const isPartialMatch = isMatchingPartiallyAnswered(q, answers[q.id]);
            const isFlagged = flaggedSet.has(q.id);

            const hiddenByFilter =
              (filter === 'UNANSWERED' && isAnswered) || (filter === 'FLAGGED' && !isFlagged);

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Câu ${idx + 1}${isAnswered ? ', đã trả lời' : ', chưa trả lời'}${
                  isFlagged ? ', đã gắn cờ xem lại' : ''
                }`}
                className={cn(
                  'vbs-tabular relative flex h-10 min-w-[40px] items-center justify-center rounded-[9px] border text-[13.5px] font-bold transition-all',
                  isFlagged
                    ? 'border-accent bg-accent-50 text-[#9A6310]'
                    : isAnswered
                      ? 'border-success bg-success text-white shadow-sm'
                      : isPartialMatch
                        ? 'border-warning/60 bg-warning-50 text-[#9A6310]'
                        : 'border-vbs-borderStrong bg-vbs-surface2 text-vbs-text hover:border-brand hover:text-brand',
                  isCurrent &&
                    'ring-2 ring-brand ring-offset-2 border-brand font-extrabold',
                  hiddenByFilter && 'opacity-25'
                )}
              >
                <span>{idx + 1}</span>
                {isFlagged ? (
                  <span
                    aria-hidden="true"
                    title="Đã gắn cờ xem lại"
                    className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-accent text-[8px] text-white"
                  >
                    ★
                  </span>
                ) : null}
                {isFlagged && isAnswered ? (
                  <span
                    aria-hidden="true"
                    title="Đã trả lời và đang gắn cờ xem lại"
                    className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full border border-white bg-success"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Công cụ thao tác nhanh cho câu đang xem */}
      <div className="mt-5 space-y-2 border-t border-vbs-border pt-4">
        <button
          type="button"
          disabled={disabled || !currentQuestion}
          onClick={onToggleFlagCurrent}
          className={cn(
            'flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border px-3 py-2 text-[13px] font-semibold transition-colors',
            isCurrentFlagged
              ? 'border-accent bg-accent-50 text-[#9A6310] hover:bg-accent/20'
              : 'border-vbs-borderStrong bg-vbs-surface2 text-vbs-text hover:border-brand hover:text-brand',
            disabled && 'cursor-not-allowed opacity-60'
          )}
        >
          <BookmarkCheck className="h-4 w-4 shrink-0" />
          {isCurrentFlagged
            ? `Bỏ đánh dấu xem lại (Câu ${currentIndex + 1})`
            : `Đánh dấu xem lại (Câu ${currentIndex + 1})`}
        </button>

        <button
          type="button"
          disabled={disabled || !currentQuestion}
          onClick={onOpenReportCurrent}
          className={cn(
            'flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[10px] border border-danger/25 bg-danger-50/55 px-3 py-2 text-[12.5px] font-semibold text-danger transition-colors hover:bg-danger-50',
            disabled && 'cursor-not-allowed opacity-60'
          )}
        >
          <Flag className="h-3.5 w-3.5 shrink-0" />
          Báo lỗi câu hỏi số {currentIndex + 1}
        </button>

        {stats.flagged > 0 ? (
          <p className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11.5px] text-[#9A6310]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Bạn đang đánh dấu {stats.flagged} câu để rà soát trước khi nộp.
          </p>
        ) : null}
      </div>
    </aside>
  );
}
