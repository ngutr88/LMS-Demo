'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Send, WifiOff } from 'lucide-react';
import { Modal } from '@/components/ui/modal';

export interface SubmitExamConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmSubmit: () => void;
  isSubmitting: boolean;
  totalQuestions: number;
  answeredCount: number;
  flaggedCount: number;
  isOnline: boolean;
}

export function SubmitExamConfirmModal({
  open,
  onClose,
  onConfirmSubmit,
  isSubmitting,
  totalQuestions,
  answeredCount,
  flaggedCount,
  isOnline,
}: SubmitExamConfirmModalProps) {
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="Xác nhận nộp bài thi chính thức"
      description="Vui lòng kiểm tra kỹ thống kê bài làm dưới đây trước khi kết thúc lượt thi."
      maxWidthClassName="max-w-md"
      footer={
        <>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Quay lại rà soát
          </button>
          <button
            type="button"
            disabled={isSubmitting || !isOnline}
            onClick={onConfirmSubmit}
            className="vbs-btn vbs-btn-primary"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Nộp bài ngay
          </button>
        </>
      }
    >
      <div className="space-y-3.5 text-[13.5px]">
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3">
            <div className="vbs-tabular text-[20px] font-bold text-success">{answeredCount}</div>
            <div className="mt-0.5 text-[11.5px] text-vbs-muted">Đã trả lời</div>
          </div>
          <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3">
            <div className="vbs-tabular text-[20px] font-bold text-danger">{unansweredCount}</div>
            <div className="mt-0.5 text-[11.5px] text-vbs-muted">Chưa trả lời</div>
          </div>
          <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3">
            <div className="vbs-tabular text-[20px] font-bold text-accent">{flaggedCount}</div>
            <div className="mt-0.5 text-[11.5px] text-vbs-muted">Đánh dấu xem lại</div>
          </div>
        </div>

        {!isOnline ? (
          <div className="flex items-start gap-2.5 rounded-[10px] border border-danger/35 bg-danger-50 p-3 text-[12.5px] text-danger">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Thiết bị đang mất kết nối mạng.</strong> Toàn bộ đáp án đã được lưu an toàn
              trong bộ nhớ cục bộ (IndexedDB). Vui lòng kết nối lại mạng nội bộ/Internet để hoàn tất
              nộp bài lên máy chủ.
            </div>
          </div>
        ) : unansweredCount > 0 ? (
          <div className="flex items-start gap-2.5 rounded-[10px] border border-warning/40 bg-warning-50 p-3 text-[12.5px] text-[#8E5B0B]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div>
              Bạn vẫn còn <strong>{unansweredCount} câu hỏi chưa trả lời</strong>
              {flaggedCount > 0 ? ` và ${flaggedCount} câu đang gắn cờ xem lại` : ''}. Sau khi nhấn
              nộp bài, bạn sẽ không thể chỉnh sửa thêm đáp án.
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-[10px] border border-success/30 bg-success-50 p-3 text-[12.5px] text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Bạn đã hoàn thành đủ <strong>{totalQuestions}/{totalQuestions} câu hỏi</strong>. Sẵn
              sàng nộp bài lên hệ thống khảo thí VBS.
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
