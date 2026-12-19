'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  FilePenLine,
  Loader2,
} from 'lucide-react';
import type {
  EssayQuestionGradeItemDto,
  ExamAttemptResultDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import { extractOpsError, OpsErrorBanner } from '@/components/ops/OpsUi';
import { AttemptStatusBadge, formatLearnerEssayAnswer } from './exam-ops-helpers';

export interface EssayGradingModalProps {
  open: boolean;
  onClose: () => void;
  attemptId: string | null;
  onGraded: (result: ExamAttemptResultDto) => void;
}

interface QuestionDraftGrade {
  earnedPoints: string;
  feedback: string;
}

export function EssayGradingModal({
  open,
  onClose,
  attemptId,
  onGraded,
}: EssayGradingModalProps) {
  const gradingQuery = useQuery({
    queryKey: ['ops-exam-attempt-grading', attemptId],
    queryFn: () => apiClient.getExamAttemptForGrading(attemptId!),
    enabled: open && Boolean(attemptId),
  });

  const detail = gradingQuery.data?.data ?? null;
  const [drafts, setDrafts] = useState<Record<string, QuestionDraftGrade>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !detail) return;
    setValidationError(null);
    const nextDrafts: Record<string, QuestionDraftGrade> = {};
    for (const q of detail.essayQuestions) {
      nextDrafts[q.questionId] = {
        earnedPoints:
          q.earnedPoints !== null && q.earnedPoints !== undefined
            ? String(q.earnedPoints)
            : String(q.points),
        feedback: q.feedback ?? '',
      };
    }
    setDrafts(nextDrafts);
  }, [open, detail]);

  const draftEssayTotal = useMemo(() => {
    if (!detail) return 0;
    return detail.essayQuestions.reduce((sum, q) => {
      const val = Number(drafts[q.questionId]?.earnedPoints ?? 0);
      return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
    }, 0);
  }, [detail, drafts]);

  const projectedTotalScore = useMemo(() => {
    if (!detail) return 0;
    return Math.round((detail.objectiveScore + draftEssayTotal) * 100) / 100;
  }, [detail, draftEssayTotal]);

  const projectedPct = useMemo(() => {
    if (!detail || detail.maxScore <= 0) return 0;
    return Math.round((projectedTotalScore / detail.maxScore) * 10000) / 100;
  }, [detail, projectedTotalScore]);

  const gradeMutation = useMutation({
    mutationFn: async () => {
      if (!detail || !attemptId) {
        throw new Error('Không tìm thấy thông tin bài thi cần chấm.');
      }
      const grades: EssayQuestionGradeItemDto[] = [];
      for (let i = 0; i < detail.essayQuestions.length; i += 1) {
        const q = detail.essayQuestions[i];
        const draft = drafts[q.questionId];
        const rawPoints = draft?.earnedPoints?.trim() ?? '';
        const num = Number(rawPoints);
        if (rawPoints === '' || !Number.isFinite(num) || num < 0 || num > q.points) {
          setValidationError(
            `Câu tự luận #${i + 1}: Điểm chấm phải nằm trong khoảng từ 0 đến ${formatNumberVN(q.points, 2)} điểm.`
          );
          throw new Error('__CLIENT_VALIDATION__');
        }
        grades.push({
          questionId: q.questionId,
          earnedPoints: Math.round(num * 100) / 100,
          feedback: draft?.feedback?.trim() ? draft.feedback.trim() : null,
        });
      }

      const res = await apiClient.gradeExamEssay(attemptId, { grades });
      return res.data;
    },
    onSuccess: (result) => {
      toast.success(
        'Đã hoàn tất chấm điểm phần tự luận',
        `Tổng điểm: ${formatNumberVN(result.score, 2)} / ${formatNumberVN(result.maxScore, 2)} (${formatPercentVN(result.percentage, 1)})`
      );
      onGraded(result);
      onClose();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === '__CLIENT_VALIDATION__') return;
      toast.error('Không thể lưu điểm chấm tự luận', extractOpsError(err).message);
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      title="Chấm điểm câu hỏi tự luận trong bài thi"
      description={
        detail
          ? `Thí sinh: ${detail.learnerFullName ?? detail.learnerId}${detail.learnerEmployeeCode ? ` (${detail.learnerEmployeeCode})` : ''} · ${detail.sessionTitle ?? 'Ca thi khảo thí'}`
          : 'Đang tải thông tin bài làm tự luận của thí sinh...'
      }
      footer={
        <>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={onClose}
            disabled={gradeMutation.isPending}
          >
            Đóng
          </button>
          {detail && detail.essayQuestions.length > 0 ? (
            <button
              type="button"
              className="vbs-btn vbs-btn-primary"
              onClick={() => gradeMutation.mutate()}
              disabled={gradeMutation.isPending}
            >
              {gradeMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Lưu điểm tự luận &amp; Chốt kết quả
            </button>
          ) : null}
        </>
      }
    >
      {gradingQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2.5 py-12 text-[13.5px] text-vbs-muted">
          <Loader2 className="h-5 w-5 animate-spin text-brand" />
          Đang tải bài làm tự luận và hướng dẫn chấm...
        </div>
      ) : gradingQuery.isError ? (
        <OpsErrorBanner
          error={gradingQuery.error}
          onRetry={() => void gradingQuery.refetch()}
        />
      ) : !detail ? null : (
        <div className="space-y-4">
          {validationError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          ) : null}

          {/* Thanh tóm tắt điểm trắc nghiệm + điểm tự luận dự kiến */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <AttemptStatusBadge status={detail.status} />
              {detail.requiresManualGrading ? (
                <Badge variant="warning">Đang chờ chấm tự luận</Badge>
              ) : (
                <Badge variant="success">Đã chấm hoàn tất</Badge>
              )}
              {detail.submittedAt ? (
                <span className="vbs-tabular text-[12px] text-vbs-faint">
                  Nộp lúc: {formatDateTimeVN(detail.submittedAt)}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
              <div>
                <span className="text-vbs-muted">Trắc nghiệm: </span>
                <strong className="vbs-tabular text-vbs-text">
                  {formatNumberVN(detail.objectiveScore, 2)} đ
                </strong>
              </div>
              <span className="text-vbs-faint">+</span>
              <div>
                <span className="text-vbs-muted">Tự luận: </span>
                <strong className="vbs-tabular text-brand">
                  {formatNumberVN(draftEssayTotal, 2)} đ
                </strong>
              </div>
              <span className="text-vbs-faint">=</span>
              <div className="rounded-lg bg-brand-50 px-2.5 py-1 font-bold text-brand">
                Tổng dự kiến: {formatNumberVN(projectedTotalScore, 2)} /{' '}
                {formatNumberVN(detail.maxScore, 2)} ({formatPercentVN(projectedPct, 1)})
              </div>
            </div>
          </div>

          {/* Danh sách từng câu hỏi tự luận */}
          {detail.essayQuestions.length === 0 ? (
            <EmptyState
              icon={<FilePenLine className="h-5 w-5" />}
              title="Bài thi này không có câu hỏi tự luận"
              description="Toàn bộ các câu hỏi trong mã đề đã được hệ thống chấm tự động."
            />
          ) : (
            <div className="space-y-4">
              {detail.essayQuestions.map((question, idx) => {
                const answerText = formatLearnerEssayAnswer(question.learnerAnswer);
                const draft = drafts[question.questionId] ?? {
                  earnedPoints: '',
                  feedback: '',
                };

                return (
                  <article
                    key={question.questionId}
                    className="rounded-vbs border border-vbs-border bg-vbs-surface p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="brand">Câu tự luận #{idx + 1}</Badge>
                        <span className="text-[12px] font-medium text-vbs-muted">
                          {question.topic}
                        </span>
                      </div>
                      <Badge variant="accent">
                        Thang điểm tối đa: {formatNumberVN(question.points, 2)} điểm
                      </Badge>
                    </div>

                    <p className="text-[14px] font-bold leading-relaxed text-vbs-text">
                      {question.stem}
                    </p>

                    {/* Bài làm của thí sinh */}
                    <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5">
                      <div className="mb-1.5 text-[12px] font-bold text-vbs-muted">
                        Bài làm của thí sinh:
                      </div>
                      {answerText ? (
                        <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-vbs-text">
                          {answerText}
                        </div>
                      ) : (
                        <div className="italic text-[13px] text-vbs-faint">
                          Thí sinh bỏ trống không trả lời câu hỏi này.
                        </div>
                      )}
                    </div>

                    {/* Hướng dẫn chấm / Đáp án mẫu của ngân hàng đề */}
                    {question.explanation ? (
                      <div className="rounded-[10px] border border-brand/20 bg-brand-50/50 p-3 text-[12.5px] leading-relaxed text-vbs-text">
                        <strong className="text-brand">
                          Đáp án mẫu &amp; Hướng dẫn chấm điểm:
                        </strong>{' '}
                        {question.explanation}
                      </div>
                    ) : null}

                    {/* Ô nhập điểm và nhận xét */}
                    <div className="grid gap-3 pt-1 sm:grid-cols-12">
                      <label className="block sm:col-span-4">
                        <span className="mb-1 block text-[12px] font-semibold text-vbs-text">
                          Điểm chấm (0 – {formatNumberVN(question.points, 2)}){' '}
                          <span className="text-danger">*</span>
                        </span>
                        <input
                          type="number"
                          min="0"
                          max={question.points}
                          step="0.25"
                          className="vbs-input vbs-tabular font-bold"
                          value={draft.earnedPoints}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDrafts((prev) => ({
                              ...prev,
                              [question.questionId]: {
                                ...draft,
                                earnedPoints: val,
                              },
                            }));
                            setValidationError(null);
                          }}
                        />
                      </label>

                      <label className="block sm:col-span-8">
                        <span className="mb-1 block text-[12px] font-semibold text-vbs-text">
                          Nhận xét của Giảng viên chấm thi
                        </span>
                        <input
                          className="vbs-input"
                          value={draft.feedback}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDrafts((prev) => ({
                              ...prev,
                              [question.questionId]: {
                                ...draft,
                                feedback: val,
                              },
                            }));
                          }}
                          placeholder="VD: Trình bày đúng 4 bước kiểm tra đầu ca và quy tắc thoát hiểm..."
                        />
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
