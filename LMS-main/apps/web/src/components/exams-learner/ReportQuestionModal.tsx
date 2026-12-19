'use client';

import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Flag, Loader2, Send } from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import type { ExamRoomQuestionDto } from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const PRESET_REASONS_VN = [
  'Đề bài thiếu dữ kiện hoặc sai thuật ngữ kỹ thuật',
  'Các phương án trả lời bị trùng lặp hoặc chưa rõ nghĩa',
  'Câu hỏi không có phương án nào đúng theo quy chuẩn hiện hành',
  'Lỗi hiển thị ký hiệu, đơn vị đo hoặc cặp ghép đôi',
  'Lý do khác',
] as const;

export interface ReportQuestionModalProps {
  open: boolean;
  onClose: () => void;
  attemptId: string;
  question: ExamRoomQuestionDto | null;
  questionNumber: number;
}

export function ReportQuestionModal({
  open,
  onClose,
  attemptId,
  question,
  questionNumber,
}: ReportQuestionModalProps) {
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESET_REASONS_VN[0]);
  const [customReason, setCustomReason] = useState('');
  const [details, setDetails] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPreset(PRESET_REASONS_VN[0]);
      setCustomReason('');
      setDetails('');
      setValidationError(null);
    }
  }, [open, question?.id]);

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!question) throw new Error('Không xác định được câu hỏi cần báo lỗi.');
      const finalReason =
        selectedPreset === 'Lý do khác' ? customReason.trim() : selectedPreset.trim();
      if (finalReason.length < 3) {
        throw new Error('Nội dung lý do báo lỗi phải có ít nhất 3 ký tự.');
      }
      return apiClient.reportExamQuestion(attemptId, {
        questionId: question.id,
        reason: finalReason,
        details: details.trim() ? details.trim() : undefined,
      });
    },
    onSuccess: () => {
      toast.success(
        `Đã gửi báo lỗi Câu ${questionNumber}`,
        'Phản ánh của bạn đã được chuyển tới Hội đồng khảo thí VBS. Bạn có thể tiếp tục làm bài bình thường.'
      );
      onClose();
    },
    onError: (err) => {
      const msg = isLmsApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể gửi báo lỗi câu hỏi lúc này.';
      setValidationError(msg);
      toast.error('Gửi báo lỗi thất bại', msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const finalReason =
      selectedPreset === 'Lý do khác' ? customReason.trim() : selectedPreset.trim();
    if (finalReason.length < 3) {
      setValidationError('Vui lòng nhập lý do báo lỗi câu hỏi tối thiểu 3 ký tự.');
      return;
    }
    reportMutation.mutate();
  };

  return (
    <Modal
      open={open && Boolean(question)}
      onClose={() => {
        if (!reportMutation.isPending) onClose();
      }}
      title={`Báo lỗi nội dung Câu hỏi số ${questionNumber}`}
      description="Phản ánh sai sót đề thi trực tiếp tới Giảng viên & Hội đồng khảo thí (không làm gián đoạn đồng hồ làm bài)."
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={reportMutation.isPending}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="report-exam-question-form"
            disabled={reportMutation.isPending}
            className="vbs-btn vbs-btn-primary"
          >
            {reportMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Gửi báo lỗi câu hỏi
          </button>
        </>
      }
    >
      {question ? (
        <form id="report-exam-question-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
            <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wide text-brand">
              <Flag className="h-3.5 w-3.5 text-danger" />
              Chuyên đề: {question.topic}
            </div>
            <p className="mt-1.5 line-clamp-3 font-medium text-vbs-text">{question.stem}</p>
          </div>

          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-vbs-text">
              Nhóm vấn đề phát hiện <span className="text-danger">*</span>
            </label>
            <div className="space-y-2">
              {PRESET_REASONS_VN.map((preset) => {
                const checked = selectedPreset === preset;
                return (
                  <label
                    key={preset}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-[9px] border px-3 py-2 text-[13px] transition-colors',
                      checked
                        ? 'border-brand bg-brand-50/70 font-semibold text-brand'
                        : 'border-vbs-border bg-vbs-surface text-vbs-text hover:bg-vbs-surface2'
                    )}
                  >
                    <input
                      type="radio"
                      name="preset_reason"
                      checked={checked}
                      onChange={() => {
                        setSelectedPreset(preset);
                        setValidationError(null);
                      }}
                      className="accent-[var(--brand)]"
                    />
                    <span>{preset}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {selectedPreset === 'Lý do khác' ? (
            <div>
              <label
                htmlFor="custom-report-reason"
                className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
              >
                Nhập lý do báo lỗi cụ thể <span className="text-danger">*</span>
              </label>
              <input
                id="custom-report-reason"
                type="text"
                value={customReason}
                onChange={(e) => {
                  setCustomReason(e.target.value);
                  setValidationError(null);
                }}
                placeholder="Ví dụ: Số liệu áp suất không khớp với QCVN 01:2011/BCT..."
                className="vbs-input"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="report-question-details"
              className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
            >
              Mô tả chi tiết bổ sung (không bắt buộc)
            </label>
            <textarea
              id="report-question-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Ghi chú thêm chi tiết để Giảng viên đối chiếu..."
              className="vbs-input min-h-[84px] resize-y py-2.5"
            />
          </div>

          {validationError ? (
            <div className="rounded-[9px] border border-danger/30 bg-danger-50 px-3 py-2 text-[12.5px] font-medium text-danger">
              {validationError}
            </div>
          ) : null}
        </form>
      ) : null}
    </Modal>
  );
}
