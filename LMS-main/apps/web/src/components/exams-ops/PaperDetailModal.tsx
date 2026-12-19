'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileText, Loader2, Shuffle } from 'lucide-react';
import {
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  type ExamPaperDto,
  type ExamQuestionDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { OpsErrorBanner } from '@/components/ops/OpsUi';
import { DifficultyBadge, QuestionTypeBadge } from './exam-ops-helpers';

export interface PaperDetailModalProps {
  open: boolean;
  onClose: () => void;
  paper: ExamPaperDto | null;
  fallbackQuestionMap?: Map<string, ExamQuestionDto>;
}

function isChoiceMarkedCorrect(question: ExamQuestionDto, choiceId: string): boolean {
  if (question.type === 'SINGLE' || question.type === 'TRUE_FALSE') {
    if (typeof question.correctAnswer === 'boolean') {
      return String(question.correctAnswer) === choiceId;
    }
    return String(question.correctAnswer ?? '') === choiceId;
  }
  if (question.type === 'MULTIPLE' && Array.isArray(question.correctAnswer)) {
    return question.correctAnswer.map(String).includes(choiceId);
  }
  return false;
}

export function PaperDetailModal({
  open,
  onClose,
  paper,
  fallbackQuestionMap,
}: PaperDetailModalProps) {
  const detailQuery = useQuery({
    queryKey: ['ops-exam-paper-detail', paper?.id],
    queryFn: () => apiClient.getExamPaper(paper!.id),
    enabled: open && Boolean(paper?.id),
  });

  const resolvedPaper = detailQuery.data?.data ?? paper;

  const resolvedQuestions: ExamQuestionDto[] = React.useMemo(() => {
    if (!resolvedPaper) return [];
    if (resolvedPaper.questions && resolvedPaper.questions.length > 0) {
      return resolvedPaper.questions;
    }
    if (!fallbackQuestionMap) return [];
    return (resolvedPaper.questionIds ?? [])
      .map((qId) => fallbackQuestionMap.get(qId))
      .filter((item): item is ExamQuestionDto => Boolean(item));
  }, [resolvedPaper, fallbackQuestionMap]);

  const totalPoints = React.useMemo(() => {
    if (resolvedPaper?.totalPoints && resolvedPaper.totalPoints > 0) {
      return resolvedPaper.totalPoints;
    }
    return resolvedQuestions.reduce((sum, q) => sum + (q.points ?? 0), 0);
  }, [resolvedPaper?.totalPoints, resolvedQuestions]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      title={
        resolvedPaper
          ? `Chi tiết Mã đề ${resolvedPaper.code}`
          : 'Chi tiết Mã đề khảo thí'
      }
      description={
        resolvedPaper?.title
          ? `${resolvedPaper.title} · Ngày tạo: ${formatDateTimeVN(resolvedPaper.createdAt)}`
          : resolvedPaper
            ? `Ngày tạo: ${formatDateTimeVN(resolvedPaper.createdAt)}`
            : undefined
      }
      footer={
        <button type="button" className="vbs-btn vbs-btn-primary" onClick={onClose}>
          Đóng
        </button>
      }
    >
      {detailQuery.isLoading && resolvedQuestions.length === 0 ? (
        <div className="flex items-center justify-center gap-2.5 py-12 text-[13.5px] text-vbs-muted">
          <Loader2 className="h-5 w-5 animate-spin text-brand" />
          Đang tải danh sách câu hỏi của mã đề...
        </div>
      ) : detailQuery.isError && !resolvedPaper ? (
        <OpsErrorBanner
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : !resolvedPaper ? null : (
        <div className="space-y-4">
          {/* Thông tin tổng quan mã đề */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">Mã đề: {resolvedPaper.code}</Badge>
              <Badge variant="accent">
                {formatNumberVN(
                  resolvedPaper.questionIds?.length || resolvedQuestions.length,
                  0
                )}{' '}
                câu hỏi
              </Badge>
              <Badge variant="success">
                Tổng điểm: {formatNumberVN(totalPoints, 2)} điểm
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px] text-vbs-muted">
              <span className="inline-flex items-center gap-1">
                <Shuffle className="h-3.5 w-3.5 text-brand" />
                {resolvedPaper.shuffleQuestions !== false
                  ? 'Có đảo câu hỏi'
                  : 'Giữ nguyên thứ tự câu'}
              </span>
              <span>·</span>
              <span>
                {resolvedPaper.shuffleChoices !== false
                  ? 'Có đảo phương án'
                  : 'Giữ nguyên phương án'}
              </span>
            </div>
          </div>

          {/* Ma trận đã dùng khi sinh đề */}
          {resolvedPaper.rules && resolvedPaper.rules.length > 0 ? (
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface p-3.5">
              <div className="mb-2 text-[12.5px] font-bold text-vbs-text">
                Cấu trúc Ma trận sinh đề ({formatNumberVN(resolvedPaper.rules.length, 0)} quy tắc)
              </div>
              <div className="flex flex-wrap gap-2">
                {resolvedPaper.rules.map((r, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1 text-[12px] text-vbs-text"
                  >
                    <strong className="text-brand">{formatNumberVN(r.count, 0)} câu</strong>
                    <span>·</span>
                    <span>{r.topic || 'Mọi chuyên đề'}</span>
                    {r.difficulty ? (
                      <>
                        <span>·</span>
                        <span>{EXAM_DIFFICULTY_LABELS_VN[r.difficulty]}</span>
                      </>
                    ) : null}
                    {r.type ? (
                      <>
                        <span>·</span>
                        <span>{EXAM_QUESTION_TYPE_LABELS_VN[r.type]}</span>
                      </>
                    ) : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {/* Danh sách câu hỏi chi tiết trong đề */}
          {resolvedQuestions.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Đề thi gồm danh sách định danh câu hỏi"
              description={`Mã đề lưu ${formatNumberVN(resolvedPaper.questionIds?.length ?? 0, 0)} câu hỏi (${(resolvedPaper.questionIds ?? []).join(', ')}).`}
            />
          ) : (
            <div className="space-y-3">
              {resolvedQuestions.map((question, idx) => (
                <article
                  key={question.id}
                  className="rounded-vbs border border-vbs-border bg-vbs-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[12px] font-bold text-brand">
                        Câu {idx + 1}
                      </span>
                      <QuestionTypeBadge type={question.type} />
                      <DifficultyBadge difficulty={question.difficulty} />
                      <span className="text-[12px] text-vbs-muted">{question.topic}</span>
                    </div>
                    <span className="vbs-tabular text-[12.5px] font-bold text-vbs-text">
                      {formatNumberVN(question.points, 2)} điểm
                    </span>
                  </div>

                  <p className="mt-2.5 text-[14px] font-semibold leading-relaxed text-vbs-text">
                    {question.stem}
                  </p>

                  {question.choices && question.choices.length > 0 ? (
                    <ul className="mt-2.5 space-y-1.5">
                      {question.choices.map((ch) => {
                        const correct = isChoiceMarkedCorrect(question, ch.id);
                        return (
                          <li
                            key={ch.id}
                            className={`flex items-start gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] ${
                              correct
                                ? 'border-success/35 bg-success-50/70 font-semibold text-success'
                                : 'border-vbs-border bg-vbs-surface2 text-vbs-text'
                            }`}
                          >
                            <span className="font-bold uppercase">{ch.id}.</span>
                            <span className="flex-1">{ch.text}</span>
                            {correct ? (
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  {question.type === 'MATCHING' &&
                  question.matchingPairs &&
                  question.matchingPairs.length > 0 ? (
                    <div className="mt-2.5 space-y-1.5">
                      {question.matchingPairs.map((pair) => (
                        <div
                          key={pair.id}
                          className="grid gap-2 rounded-lg border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12.5px] sm:grid-cols-2"
                        >
                          <div className="font-semibold text-vbs-text">{pair.left}</div>
                          <div className="text-vbs-muted">↔ {pair.right}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {question.explanation ? (
                    <div className="mt-2.5 rounded-lg border border-brand/15 bg-brand-50/45 px-3 py-2 text-[12px] text-vbs-muted">
                      <strong className="text-brand">
                        {question.type === 'ESSAY' ? 'Hướng dẫn chấm:' : 'Giải thích:'}
                      </strong>{' '}
                      {question.explanation}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
