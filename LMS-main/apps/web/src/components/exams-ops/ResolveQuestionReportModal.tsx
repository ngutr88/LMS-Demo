'use client';

import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, FilePenLine, Loader2 } from 'lucide-react';
import type { ExamQuestionReportDto } from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { extractOpsError } from '@/components/ops/OpsUi';
import { QuestionReportStatusBadge } from './exam-ops-helpers';

export interface ResolveQuestionReportModalProps {
  open: boolean;
  onClose: () => void;
  report: ExamQuestionReportDto | null;
  onEditQuestion: (questionId: string) => void;
  onResolved: (updated: ExamQuestionReportDto) => void;
}

export function ResolveQuestionReportModal({
  open,
  onClose,
  report,
  onEditQuestion,
  onResolved,
}: ResolveQuestionReportModalProps) {
  const [resolutionNote, setResolutionNote] = useState('');

  useEffect(() => {
    if (!open || !report) return;
    setResolutionNote(
      report.resolutionNote ??
        'Đã rà soát và hiệu chỉnh nội dung/đáp án câu hỏi theo quy chuẩn khảo thí VBS–TKV.'
    );
  }, [open, report]);

  const resolveMutation = useMutation({
    mutationFn: async () => {
      if (!report) throw new Error('Không tìm thấy phiếu báo lỗi câu hỏi.');
      const res = await apiClient.resolveExamQuestionReport(report.id, {
        status: 'RESOLVED',
        resolutionNote: resolutionNote.trim() || null,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      toast.success('Đã xác nhận xử lý báo lỗi câu hỏi');
      onResolved(updated);
      onClose();
    },
    onError: (err) => {
      toast.error('Không thể xử lý báo lỗi câu hỏi', extractOpsError(err).message);
    },
  });

  if (!report) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-xl"
      title="Xử lý báo lỗi câu hỏi từ phòng thi"
      description="Kiểm tra phản ánh của thí sinh, mở sửa câu hỏi nếu cần thiết và ghi nhận kết quả xử lý."
      footer={
        <>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={() => {
              onClose();
              onEditQuestion(report.questionId);
            }}
            disabled={resolveMutation.isPending}
          >
            <FilePenLine className="h-4 w-4" />
            Mở sửa câu hỏi này
          </button>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={onClose}
            disabled={resolveMutation.isPending}
          >
            Đóng
          </button>
          {report.status !== 'RESOLVED' ? (
            <button
              type="button"
              className="vbs-btn vbs-btn-primary"
              onClick={() => resolveMutation.mutate()}
              disabled={resolveMutation.isPending}
            >
              {resolveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Xác nhận đã xử lý
            </button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <QuestionReportStatusBadge status={report.status} />
            <span className="vbs-tabular text-[12px] text-vbs-faint">
              Gửi lúc: {formatDateTimeVN(report.createdAt)}
            </span>
          </div>

          {report.questionTopic ? (
            <div className="mt-2 text-[12px] font-semibold text-brand">
              Chuyên đề: {report.questionTopic}
            </div>
          ) : null}

          <p className="mt-1 font-semibold text-vbs-text">
            {report.questionStem || `Mã câu hỏi: ${report.questionId}`}
          </p>

          <div className="mt-3 rounded-lg border border-warning/30 bg-warning-50/70 px-3 py-2.5">
            <div className="text-[12px] font-bold text-[#B4791A]">
              Lý do thí sinh phản ánh ({report.reportedByName || report.reportedBy}):
            </div>
            <p className="mt-0.5 text-[13px] font-medium text-vbs-text">{report.reason}</p>
            {report.details ? (
              <p className="mt-1 text-[12.5px] text-vbs-muted">{report.details}</p>
            ) : null}
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
            Ghi chú kết quả xử lý của Giảng viên / CBQL
          </span>
          <textarea
            rows={3}
            readOnly={report.status === 'RESOLVED'}
            className="vbs-input min-h-[88px] py-2.5 leading-relaxed"
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            placeholder="Nhập nội dung kết luận hoặc cập nhật đã thực hiện đối với câu hỏi..."
          />
        </label>
      </div>
    </Modal>
  );
}
