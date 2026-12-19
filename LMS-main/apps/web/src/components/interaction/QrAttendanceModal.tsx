'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  API_ERROR_DEFAULT_MESSAGES_VN,
  ATTENDANCE_METHOD_LABELS_VN,
  ATTENDANCE_STATUS_LABELS_VN,
  QrCheckinSchema,
  type QrCheckinResponseDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN, formatPercentVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { extractQrTokenInput } from './interaction-helpers';

export interface QrAttendanceModalProps {
  open: boolean;
  activeClassLabel?: string | null;
  onClose: () => void;
  onCheckinSuccess?: (result: QrCheckinResponseDto) => void;
}

type QrErrorState = {
  kind: 'EXPIRED_410' | 'INVALID_400' | 'FORBIDDEN_403' | 'OTHER';
  code: string;
  title: string;
  message: string;
};

export function QrAttendanceModal({
  open,
  activeClassLabel,
  onClose,
  onCheckinSuccess,
}: QrAttendanceModalProps) {
  const [rawToken, setRawToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<QrErrorState | null>(null);
  const [checkinResult, setCheckinResult] = useState<QrCheckinResponseDto | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setValidationError(null);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  if (!open) return null;

  const handleResetForRetry = () => {
    setRawToken('');
    setValidationError(null);
    setApiError(null);
    setCheckinResult(null);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const extractedToken = extractQrTokenInput(rawToken);
    const parsed = QrCheckinSchema.safeParse({ qrToken: extractedToken });
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? 'Vui lòng quét hoặc nhập mã QR điểm danh hợp lệ.'
      );
      setApiError(null);
      return;
    }

    setValidationError(null);
    setApiError(null);
    setSubmitting(true);

    try {
      const response = await apiClient.qrCheckinAttendance({
        qrToken: parsed.data.qrToken,
      });
      const data = response.data;
      setCheckinResult(data);
      const statusLabel = ATTENDANCE_STATUS_LABELS_VN[data.status] ?? 'Có mặt';
      toast.success(
        `Điểm danh QR thành công (${statusLabel})`,
        data.sessionTitle
          ? `Đã ghi nhận chuyên cần cho buổi "${data.sessionTitle}".`
          : 'Hệ thống đã ghi nhận trạng thái chuyên cần của bạn.'
      );
      onCheckinSuccess?.(data);
    } catch (err) {
      if (isLmsApiError(err)) {
        if (err.status === 410 || err.code === 'ATTENDANCE_QR_EXPIRED') {
          const msg =
            err.message || API_ERROR_DEFAULT_MESSAGES_VN.ATTENDANCE_QR_EXPIRED;
          setApiError({
            kind: 'EXPIRED_410',
            code: 'ATTENDANCE_QR_EXPIRED',
            title: 'Mã QR điểm danh đã hết hiệu lực (410)',
            message: msg,
          });
          toast.warning('Mã QR đã hết hạn hiệu lực', msg);
        } else if (err.status === 400 || err.code === 'ATTENDANCE_QR_INVALID') {
          const msg =
            err.message || API_ERROR_DEFAULT_MESSAGES_VN.ATTENDANCE_QR_INVALID;
          setApiError({
            kind: 'INVALID_400',
            code: err.code || 'ATTENDANCE_QR_INVALID',
            title: 'Mã QR điểm danh không hợp lệ',
            message: msg,
          });
          toast.error('Không thể điểm danh QR', msg);
        } else if (err.status === 403 || err.code === 'ENROLLMENT_NOT_ACTIVE') {
          const msg =
            err.message || API_ERROR_DEFAULT_MESSAGES_VN.ENROLLMENT_NOT_ACTIVE;
          setApiError({
            kind: 'FORBIDDEN_403',
            code: err.code || 'ENROLLMENT_NOT_ACTIVE',
            title: 'Chưa thuộc danh sách ghi danh đang học của buổi điểm danh',
            message: msg,
          });
          toast.error('Từ chối điểm danh', msg);
        } else {
          setApiError({
            kind: 'OTHER',
            code: err.code,
            title: 'Điểm danh QR không thành công',
            message: err.message || 'Vui lòng kiểm tra lại mã QR và kết nối mạng.',
          });
          toast.error('Điểm danh thất bại', err.message);
        }
      } else {
        const fallbackMsg =
          err instanceof Error
            ? err.message
            : 'Không thể kết nối máy chủ điểm danh VBS. Vui lòng thử lại.';
        setApiError({
          kind: 'OTHER',
          code: 'NETWORK_ERROR',
          title: 'Lỗi kết nối khi gửi mã điểm danh',
          message: fallbackMsg,
        });
        toast.error('Lỗi kết nối mạng', fallbackMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1.5px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qrAttendanceModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="vbs-card w-full max-w-lg overflow-hidden shadow-vbs-lg">
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-vbs-border bg-brand-50/65 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-brand text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="qrAttendanceModalTitle"
                className="text-[16.5px] font-bold leading-snug text-vbs-text"
              >
                Điểm danh QR buổi học trực tiếp / kết hợp
              </h2>
              <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                {activeClassLabel
                  ? `Đang chọn: ${activeClassLabel}`
                  : 'Quét hoặc nhập mã QR động từ màn hình Giảng viên VBS'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại điểm danh QR"
            className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-vbs-sm text-vbs-muted transition-colors hover:bg-white hover:text-vbs-text"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Hướng dẫn bảo mật mã QR động */}
          <div className="flex items-start gap-2.5 rounded-[10px] border border-brand/20 bg-brand-50/45 px-3.5 py-2.5 text-[12.5px] text-vbs-text">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <div>
              <strong className="font-semibold text-brand">Cơ chế QR động chống điểm danh hộ:</strong>{' '}
              Mã QR buổi học có thời hạn hiệu lực ngắn và tự động đổi mới trên màn hình chiếu của
              Giảng viên. Bạn có thể dùng máy quét mã vạch/camera hoặc dán trực tiếp chuỗi mã{' '}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[11.5px] font-semibold text-brand">
                qrToken
              </code>{' '}
              vào ô bên dưới.
            </div>
          </div>

          {checkinResult ? (
            /* Khung kết quả điểm danh thành công */
            <div
              role="status"
              className="space-y-3.5 rounded-vbs border border-success/35 bg-success-50/75 p-4"
            >
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-bold text-success">
                      Đã ghi nhận điểm danh thành công!
                    </h3>
                    <Badge variant={checkinResult.status === 'LATE' ? 'warning' : 'success'}>
                      {ATTENDANCE_STATUS_LABELS_VN[checkinResult.status] ?? checkinResult.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-vbs-text">
                    Phương thức:{' '}
                    <strong>
                      {ATTENDANCE_METHOD_LABELS_VN[checkinResult.checkinMethod] ?? 'Quét mã QR'}
                    </strong>
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-2 rounded-[9px] border border-success/20 bg-white/90 p-3 text-[12.5px] sm:grid-cols-2">
                {checkinResult.classCode || checkinResult.className ? (
                  <div className="sm:col-span-2">
                    <dt className="text-vbs-muted">Lớp học:</dt>
                    <dd className="font-semibold text-vbs-text">
                      {checkinResult.classCode ? `${checkinResult.classCode} · ` : ''}
                      {checkinResult.className ?? 'Lớp đào tạo VBS'}
                    </dd>
                  </div>
                ) : null}
                {checkinResult.sessionTitle ? (
                  <div className="sm:col-span-2">
                    <dt className="text-vbs-muted">Buổi học:</dt>
                    <dd className="font-semibold text-vbs-text">{checkinResult.sessionTitle}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-vbs-muted">Ngày học:</dt>
                  <dd className="vbs-tabular font-semibold text-vbs-text">
                    {checkinResult.sessionDate
                      ? formatDateVN(checkinResult.sessionDate)
                      : formatDateVN(checkinResult.checkedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-vbs-muted">Thời điểm điểm danh:</dt>
                  <dd className="vbs-tabular font-semibold text-vbs-text">
                    {formatDateTimeVN(checkinResult.checkedAt)}
                  </dd>
                </div>
                {typeof checkinResult.attendancePct === 'number' ? (
                  <div className="sm:col-span-2">
                    <dt className="text-vbs-muted">Tỷ lệ chuyên cần tích lũy:</dt>
                    <dd className="vbs-tabular font-bold text-brand">
                      {formatPercentVN(checkinResult.attendancePct, 1)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResetForRetry}
                  className="vbs-btn vbs-btn-secondary text-[13px]"
                >
                  <QrCode className="h-4 w-4" />
                  Điểm danh buổi khác
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="vbs-btn vbs-btn-primary text-[13px]"
                >
                  Hoàn tất
                </button>
              </div>
            </div>
          ) : (
            /* Biểu mẫu nhập / quét mã QR */
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Cảnh báo lỗi chuyên biệt 410 ATTENDANCE_QR_EXPIRED hoặc lỗi API */}
              {apiError ? (
                <div
                  role="alert"
                  className={
                    apiError.kind === 'EXPIRED_410'
                      ? 'rounded-vbs border border-warning/50 bg-warning-50 p-3.5 text-[#7C4E05]'
                      : 'rounded-vbs border border-danger/35 bg-danger-50 p-3.5 text-danger'
                  }
                >
                  <div className="flex items-start gap-2.5">
                    {apiError.kind === 'EXPIRED_410' ? (
                      <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#C67D0A]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-[13.5px] font-bold">{apiError.title}</strong>
                        <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                          {apiError.code}
                        </span>
                      </div>
                      <p className="text-[12.5px] leading-relaxed">{apiError.message}</p>
                      {apiError.kind === 'EXPIRED_410' ? (
                        <div className="pt-1.5">
                          <button
                            type="button"
                            onClick={handleResetForRetry}
                            className="inline-flex items-center gap-1.5 rounded-vbs-sm border border-[#D99A2B]/45 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#9A6309] transition-colors hover:bg-accent hover:text-white"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Nhập lại mã QR mới từ màn hình Giảng viên
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="qrTokenInput"
                  className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
                >
                  Mã QR điểm danh buổi học (<code className="text-brand">qrToken</code>){' '}
                  <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <CalendarCheck2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    ref={inputRef}
                    id="qrTokenInput"
                    type="text"
                    value={rawToken}
                    onChange={(e) => {
                      setRawToken(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    disabled={submitting}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Quét mã bằng đầu đọc QR hoặc dán chuỗi mã VBS-QR-..."
                    className="vbs-input pl-9 font-mono text-[13px]"
                  />
                </div>
                {validationError ? (
                  <p className="mt-1.5 text-[12px] font-medium text-danger" role="alert">
                    {validationError}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11.5px] text-vbs-faint">
                    Hỗ trợ nhập trực tiếp mã token, nội dung JSON hoặc đường dẫn từ mã QR trên bảng
                    chiếu lớp học.
                  </p>
                )}
              </div>

              <footer className="flex items-center justify-end gap-2.5 border-t border-vbs-border pt-3.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="vbs-btn vbs-btn-secondary text-[13px]"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting || !rawToken.trim()}
                  className="vbs-btn vbs-btn-primary text-[13px]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang xác thực mã QR...
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" />
                      Xác nhận điểm danh
                    </>
                  )}
                </button>
              </footer>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
