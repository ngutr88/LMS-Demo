'use client';

import React, { useEffect, useState } from 'react';
import { CalendarPlus, Loader2, QrCode } from 'lucide-react';
import {
  CreateAttendanceSessionSchema,
  type CreateAttendanceSessionDto,
} from '@lms/shared-types';
import { calendarDateKeyVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';

export interface CreateAttendanceSessionModalProps {
  open: boolean;
  onClose: () => void;
  classCode?: string | null;
  classNameTitle?: string | null;
  sessionNumberHint?: number;
  isSubmitting?: boolean;
  onSubmit: (payload: CreateAttendanceSessionDto) => void;
}

export function CreateAttendanceSessionModal({
  open,
  onClose,
  classCode,
  classNameTitle,
  sessionNumberHint = 1,
  isSubmitting = false,
  onSubmit,
}: CreateAttendanceSessionModalProps) {
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDate, setSessionDate] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:30');
  const [qrTtlMinutes, setQrTtlMinutes] = useState<number>(15);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const todayKey = calendarDateKeyVN(new Date()) || new Date().toISOString().slice(0, 10);
    setSessionTitle(
      `Buổi ${sessionNumberHint} — Học tập trung & Thực hành chuyên đề`
    );
    setSessionDate(todayKey);
    setStartTime('08:00');
    setEndTime('11:30');
    setQrTtlMinutes(15);
    setFormError(null);
  }, [open, sessionNumberHint]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (startTime && endTime && endTime <= startTime) {
      setFormError('Giờ kết thúc buổi học phải sau giờ bắt đầu.');
      return;
    }

    const parsed = CreateAttendanceSessionSchema.safeParse({
      sessionTitle,
      sessionDate,
      startTime,
      endTime,
      qrTtlMinutes,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? 'Thông tin tạo buổi điểm danh chưa hợp lệ.'
      );
      return;
    }

    onSubmit(parsed.data);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-lg"
      title="Tạo buổi điểm danh & Sinh mã QR động"
      description={
        classCode || classNameTitle
          ? `Áp dụng cho lớp ${classCode ?? ''} ${classNameTitle ? `— ${classNameTitle}` : ''}`
          : 'Tạo phiên điểm danh cho buổi học Tập trung (Offline) hoặc Kết hợp (Blended).'
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="create-attendance-session-form"
            disabled={isSubmitting}
            className="vbs-btn vbs-btn-primary"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
            Tạo buổi học &amp; Phát mã QR
          </button>
        </>
      }
    >
      <form
        id="create-attendance-session-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {formError ? (
          <div
            role="alert"
            className="rounded-vbs-sm border border-danger/35 bg-danger-50 px-3.5 py-2.5 text-[12.5px] font-medium text-danger"
          >
            {formError}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="att-session-title"
            className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tiêu đề buổi học <span className="text-danger">*</span>
          </label>
          <input
            id="att-session-title"
            type="text"
            required
            value={sessionTitle}
            onChange={(e) => setSessionTitle(e.target.value)}
            placeholder="Ví dụ: Buổi 3 — Quy trình an toàn điện & vận hành hầm lò"
            className="vbs-input"
          />
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="att-session-date"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ngày diễn ra <span className="text-danger">*</span>
            </label>
            <input
              id="att-session-date"
              type="date"
              required
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="vbs-input"
            />
          </div>

          <div>
            <label
              htmlFor="att-qr-ttl"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Thời hạn hiệu lực mã QR đầu tiên
            </label>
            <select
              id="att-qr-ttl"
              value={qrTtlMinutes}
              onChange={(e) => setQrTtlMinutes(Number(e.target.value))}
              className="vbs-input"
            >
              <option value={5}>5 phút (Khuyến nghị bảo mật cao)</option>
              <option value={10}>10 phút</option>
              <option value={15}>15 phút (Mặc định đầu giờ)</option>
              <option value={30}>30 phút</option>
              <option value={60}>60 phút</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="att-start-time"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Giờ bắt đầu (HH:mm) <span className="text-danger">*</span>
            </label>
            <input
              id="att-start-time"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="vbs-input"
            />
          </div>

          <div>
            <label
              htmlFor="att-end-time"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Giờ kết thúc (HH:mm) <span className="text-danger">*</span>
            </label>
            <input
              id="att-end-time"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="vbs-input"
            />
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12px] text-vbs-muted">
          <CalendarPlus className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>
            Sau khi tạo buổi học, hệ thống tự động khởi tạo danh sách học viên đang theo học và cấp mã QR động để chiếu tại hội trường. Giảng viên vẫn có thể chỉnh sửa thủ công trạng thái <strong>Có mặt / Đi muộn / Vắng không phép / Vắng có phép</strong> bất kỳ lúc nào.
          </span>
        </div>
      </form>
    </Modal>
  );
}
