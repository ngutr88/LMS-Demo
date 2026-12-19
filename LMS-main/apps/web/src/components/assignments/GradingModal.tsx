'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Loader2,
  Paperclip,
  RotateCcw,
  User,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN,
  type AssignmentDto,
  type AssignmentSubmissionDto,
  type AssignmentSubmissionStatus,
  type AssignmentSummaryDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { extractOpsError, formatFileSizeVN } from '@/components/ops/OpsUi';
import { toast } from '@/stores/toast-store';
import { sanitizeRichHtml, stripHtmlToText } from './RichTextEditor';
import { cn } from '@/lib/cn';

export function getSubmissionStatusBadge(status: AssignmentSubmissionStatus | null | undefined): {
  label: string;
  variant: BadgeVariant;
} {
  switch (status) {
    case 'DRAFT':
      return { label: ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN.DRAFT, variant: 'warning' };
    case 'SUBMITTED':
      return { label: 'Đã nộp · Chờ chấm', variant: 'brand' };
    case 'GRADED':
      return { label: ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN.GRADED, variant: 'success' };
    case 'RETURNED':
      return { label: ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN.RETURNED, variant: 'danger' };
    default:
      return { label: 'Chưa nộp', variant: 'neutral' };
  }
}

export function AssignmentStatusBadge({
  status,
}: {
  status: AssignmentSubmissionStatus | null | undefined;
}) {
  const info = getSubmissionStatusBadge(status);
  return <Badge variant={info.variant}>{info.label}</Badge>;
}

export interface GradingModalProps {
  open: boolean;
  onClose: () => void;
  assignment: AssignmentSummaryDto | AssignmentDto | null;
  submission: AssignmentSubmissionDto | null;
  onGraded?: (updated: AssignmentSubmissionDto) => void;
}

export function GradingModal({
  open,
  onClose,
  assignment,
  submission,
  onGraded,
}: GradingModalProps) {
  const maxScore = submission?.maxScore ?? assignment?.maxScore ?? 100;

  const [scoreInput, setScoreInput] = useState<string>('');
  const [outcome, setOutcome] = useState<'GRADED' | 'RETURNED'>('GRADED');
  const [feedback, setFeedback] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !submission) return;
    setScoreInput(
      submission.score !== null && submission.score !== undefined ? String(submission.score) : ''
    );
    setOutcome(submission.status === 'RETURNED' ? 'RETURNED' : 'GRADED');
    setFeedback(submission.teacherFeedback ?? '');
    setFormError(null);
  }, [open, submission]);

  const answerEntries = useMemo(() => {
    if (!submission) return [];
    const entries: Array<{ key: string; label: string; html: string }> = [];
    const answers = submission.answersHtml ?? {};
    const keys = Object.keys(answers);
    const questions =
      assignment && 'questions' in assignment && Array.isArray(assignment.questions)
        ? assignment.questions
        : [];

    if (keys.length > 0) {
      keys.forEach((key, idx) => {
        const html = sanitizeRichHtml(answers[key]);
        if (!stripHtmlToText(html)) return;
        const matchedQuestion = questions.find((q) => q.id === key);
        const label = matchedQuestion
          ? `Câu ${matchedQuestion.order} (${formatNumberVN(matchedQuestion.maxPoints, 1)} điểm)`
          : keys.length === 1
            ? 'Nội dung bài làm tự luận'
            : `Phần trả lời #${idx + 1}`;
        entries.push({ key, label, html });
      });
    }

    if (entries.length === 0 && submission.contentHtml) {
      const html = sanitizeRichHtml(submission.contentHtml);
      if (stripHtmlToText(html)) {
        entries.push({ key: 'contentHtml', label: 'Nội dung bài làm tự luận', html });
      }
    }

    return entries;
  }, [assignment, submission]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submission) return;
    setFormError(null);

    const parsedScore = Number(scoreInput.replace(',', '.'));
    if (scoreInput.trim() === '' || !Number.isFinite(parsedScore)) {
      setFormError(`Vui lòng nhập điểm số hợp lệ (từ 0 đến ${formatNumberVN(maxScore, 1)}).`);
      return;
    }
    if (parsedScore < 0 || parsedScore > maxScore) {
      setFormError(`Điểm chấm phải nằm trong khoảng từ 0 đến ${formatNumberVN(maxScore, 1)}.`);
      return;
    }
    if (outcome === 'RETURNED' && feedback.trim().length === 0) {
      setFormError('Khi trả lại yêu cầu bổ sung, vui lòng nhập nhận xét hướng dẫn học viên chỉnh sửa.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.gradeAssignmentSubmission(submission.id, {
        score: parsedScore,
        teacherFeedback: feedback.trim() || null,
        returnForRevision: outcome === 'RETURNED',
      });

      toast.success(
        outcome === 'RETURNED'
          ? 'Đã trả lại bài yêu cầu bổ sung'
          : 'Đã lưu kết quả chấm bài tự luận',
        `${submission.learnerFullName ?? 'Học viên'} · Điểm: ${formatNumberVN(parsedScore, 1)}/${formatNumberVN(maxScore, 1)}`
      );
      onGraded?.(res.data);
      onClose();
    } catch (err) {
      const parsed = extractOpsError(err, 'Không thể lưu kết quả chấm bài. Vui lòng thử lại.');
      setFormError(parsed.message);
      toast.error('Chấm bài thất bại', parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chấm bài tự luận học viên"
      description={assignment ? `${assignment.title}${assignment.classCode ? ` · Lớp ${assignment.classCode}` : ''}` : undefined}
      maxWidthClassName="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="vbs-btn vbs-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="submit"
            form="grading-submission-form"
            disabled={submitting || !submission}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang lưu điểm...
              </>
            ) : outcome === 'RETURNED' ? (
              <>
                <RotateCcw className="h-4 w-4" />
                Trả lại yêu cầu bổ sung
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Xác nhận chấm điểm
              </>
            )}
          </button>
        </>
      }
    >
      {!submission ? (
        <div className="py-8 text-center text-[13.5px] text-vbs-muted">
          Không tìm thấy thông tin bài nộp.
        </div>
      ) : (
        <form id="grading-submission-form" onSubmit={handleSubmit} className="space-y-5">
          {/* Thông tin học viên & thời gian nộp */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand">
                <User className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-bold text-vbs-text">
                  {submission.learnerFullName ?? 'Học viên'}
                  {submission.learnerEmployeeCode ? (
                    <span className="ml-2 text-[12px] font-medium text-vbs-muted">
                      ({submission.learnerEmployeeCode})
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-vbs-muted">
                  {submission.learnerOrgName ? <span>{submission.learnerOrgName}</span> : null}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Nộp lúc: {formatDateTimeVN(submission.submittedAt ?? submission.updatedAt)}
                  </span>
                </div>
              </div>
            </div>
            <AssignmentStatusBadge status={submission.status} />
          </div>

          {/* Nội dung bài làm HTML của học viên */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-vbs-text">
              <FileText className="h-4 w-4 text-brand" />
              <span>Nội dung bài làm của học viên</span>
            </div>

            {answerEntries.length === 0 ? (
              <div className="rounded-vbs border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-5 text-center text-[13px] text-vbs-muted">
                Học viên không nhập nội dung trực tiếp (vui lòng kiểm tra tệp đính kèm bên dưới).
              </div>
            ) : (
              <div className="space-y-3">
                {answerEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-vbs border border-vbs-border bg-white p-4"
                  >
                    <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-brand">
                      {entry.label}
                    </div>
                    <div
                      className="max-h-[260px] overflow-y-auto text-[13.5px] leading-relaxed text-vbs-text [&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-brand/40 [&_blockquote]:bg-brand-50/40 [&_blockquote]:px-3 [&_blockquote]:py-1.5 [&_h2]:mb-1.5 [&_h2]:text-[16px] [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:text-[14.5px] [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
                      dangerouslySetInnerHTML={{ __html: entry.html }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tệp đính kèm của học viên */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-vbs-text">
              <Paperclip className="h-4 w-4 text-brand" />
              <span>Tệp đính kèm ({submission.attachments?.length ?? 0})</span>
            </div>
            {!submission.attachments || submission.attachments.length === 0 ? (
              <div className="text-[12.5px] italic text-vbs-faint">Không có tệp đính kèm.</div>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {submission.attachments.map((file) => (
                  <li
                    key={file.storageKey}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-vbs-text" title={file.fileName}>
                        {file.fileName}
                      </div>
                      <div className="text-[11px] text-vbs-faint">
                        {formatFileSizeVN(file.fileSizeBytes)}
                      </div>
                    </div>
                    {file.downloadUrl ? (
                      <a
                        href={file.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-brand-50 px-2.5 py-1 text-[11.5px] font-semibold text-brand hover:bg-brand/15"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Tải về
                      </a>
                    ) : (
                      <span className="shrink-0 text-[11px] text-vbs-faint">Đã lưu</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Khối nhập điểm & kết quả chấm */}
          <div className="space-y-4 rounded-vbs border border-brand/20 bg-brand-50/25 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="grade-score-input"
                  className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
                >
                  Điểm số (thang 0 – {formatNumberVN(maxScore, 1)}) <span className="text-danger">*</span>
                </label>
                <input
                  id="grade-score-input"
                  type="number"
                  min={0}
                  max={maxScore}
                  step="0.5"
                  value={scoreInput}
                  onChange={(e) => setScoreInput(e.target.value)}
                  placeholder={`Nhập điểm từ 0 đến ${maxScore}`}
                  className="vbs-input w-full"
                  required
                />
              </div>

              <div>
                <span className="mb-1.5 block text-[13px] font-semibold text-vbs-text">
                  Kết quả xử lý bài nộp
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOutcome('GRADED')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2 text-[12.5px] font-semibold transition-colors',
                      outcome === 'GRADED'
                        ? 'border-success bg-success-50 text-success'
                        : 'border-vbs-border bg-white text-vbs-muted hover:bg-vbs-surface2'
                    )}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Đã chấm điểm
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutcome('RETURNED')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2 text-[12.5px] font-semibold transition-colors',
                      outcome === 'RETURNED'
                        ? 'border-warning bg-warning-50 text-[#B4791A]'
                        : 'border-vbs-border bg-white text-vbs-muted hover:bg-vbs-surface2'
                    )}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Trả lại bổ sung
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="grade-feedback-input"
                className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
              >
                Nhận xét chi tiết của Giảng viên
                {outcome === 'RETURNED' ? <span className="text-danger"> *</span> : null}
              </label>
              <textarea
                id="grade-feedback-input"
                rows={4}
                maxLength={5000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder={
                  outcome === 'RETURNED'
                    ? 'Nêu rõ các nội dung học viên cần bổ sung hoặc chỉnh sửa trước khi nộp lại...'
                    : 'Nhập nhận xét về ưu điểm, điểm cần cải thiện cho bài làm của học viên...'
                }
                className="vbs-input w-full resize-y"
              />
              <div className="mt-1 text-right text-[11.5px] text-vbs-faint">
                {formatNumberVN(feedback.length, 0)} / 5.000 ký tự
              </div>
            </div>

            {formError ? (
              <div className="flex items-start gap-2 rounded-[10px] border border-danger/25 bg-danger-50 px-3.5 py-2.5 text-[12.5px] text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}
          </div>
        </form>
      )}
    </Modal>
  );
}
