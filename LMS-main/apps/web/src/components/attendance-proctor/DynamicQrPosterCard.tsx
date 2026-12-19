'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Maximize2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AttendanceSessionDto } from '@lms/shared-types';
import { formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { buildQrSvgPath, encodeQrMatrix } from '@/lib/qr-svg';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/cn';

export interface DynamicQrPosterCardProps {
  session: AttendanceSessionDto;
  classCode?: string | null;
  classNameTitle?: string | null;
  isRefreshingQr?: boolean;
  onRefreshQr: (qrTtlMinutes: number) => void;
}

const TTL_OPTIONS = [5, 10, 15, 30, 60] as const;

function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Thẻ hiển thị Mã QR Động SVG kích thước lớn (sử dụng bộ sinh ISO/IEC 18004 nội bộ `qr-svg.ts`, 0 CDN ngoài)
 * kèm đồng hồ đếm ngược thời gian thực, chọn chu kỳ hiệu lực và chế độ phóng to trình chiếu lớp học.
 */
export function DynamicQrPosterCard({
  session,
  classCode,
  classNameTitle,
  isRefreshingQr = false,
  onRefreshQr,
}: DynamicQrPosterCardProps) {
  const [selectedTtl, setSelectedTtl] = useState<number>(15);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedToken, setCopiedToken] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.id, session.qrExpiresAt]);

  const expiryStats = useMemo(() => {
    if (!session.qrPayload || !session.qrExpiresAt) {
      return {
        remainingSeconds: 0,
        isActive: false,
        progressPct: 0,
      };
    }
    const expiresMs = Date.parse(session.qrExpiresAt);
    if (Number.isNaN(expiresMs)) {
      return {
        remainingSeconds: 0,
        isActive: Boolean(session.isQrActive),
        progressPct: session.isQrActive ? 100 : 0,
      };
    }
    const remainingSeconds = Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
    const isActive = Boolean(session.isQrActive) && remainingSeconds > 0;
    const denominator = Math.max(60, selectedTtl * 60);
    const progressPct = isActive
      ? Math.min(100, Math.max(4, Math.round((remainingSeconds / denominator) * 100)))
      : 0;

    return {
      remainingSeconds,
      isActive,
      progressPct,
    };
  }, [session.qrPayload, session.qrExpiresAt, session.isQrActive, nowMs, selectedTtl]);

  const qrVector = useMemo(() => {
    const rawPayload = session.qrPayload?.trim() || `VBS-ATTENDANCE:${session.id}`;
    const matrix = encodeQrMatrix(rawPayload, 'M', 3);
    const pathInfo = buildQrSvgPath(matrix.modules, matrix.quietZone);
    return {
      payload: rawPayload,
      version: matrix.version,
      moduleCount: matrix.size,
      viewBoxSize: pathInfo.viewBoxSize,
      pathD: pathInfo.pathD,
    };
  }, [session.qrPayload, session.id]);

  const handleCopyPayload = async () => {
    if (!session.qrPayload || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(session.qrPayload);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard không HTTPS
    }
  };

  const renderQrSvg = (sizePx: number) => (
    <div
      className={cn(
        'relative inline-flex items-center justify-center rounded-[16px] border-2 bg-white p-3.5 shadow-sm transition-all',
        expiryStats.isActive
          ? 'border-brand/30 shadow-vbs'
          : 'border-dashed border-danger/40 opacity-80'
      )}
    >
      <svg
        viewBox={`0 0 ${qrVector.viewBoxSize} ${qrVector.viewBoxSize}`}
        width={sizePx}
        height={sizePx}
        role="img"
        aria-label={`Mã QR điểm danh động buổi học ${session.sessionTitle}`}
        shapeRendering="crispEdges"
        className="h-auto max-w-full select-none"
      >
        <title>{`Mã QR điểm danh động — ${session.sessionTitle}`}</title>
        <rect width={qrVector.viewBoxSize} height={qrVector.viewBoxSize} fill="#FFFFFF" rx="1.5" />
        <path
          d={qrVector.pathD}
          fill={expiryStats.isActive ? '#1A2233' : '#8A94A6'}
        />
      </svg>

      {!expiryStats.isActive ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[14px] bg-white/88 px-4 text-center backdrop-blur-[1.5px]">
          <Badge variant="danger">Mã QR đã hết hiệu lực</Badge>
          <p className="mt-1.5 text-[12px] font-medium text-vbs-text">
            Nhấn <strong>Làm mới mã QR động</strong> để cấp mã mới cho học viên quét
          </p>
        </div>
      ) : null}
    </div>
  );

  const isExpiringWarning = expiryStats.isActive && expiryStats.remainingSeconds <= 60;

  return (
    <>
      <section className="vbs-card flex flex-col justify-between overflow-hidden p-5">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-brand">
                <QrCode className="h-3.5 w-3.5" />
                Mã QR Điểm danh Động (ISO/IEC 18004)
              </div>
              <h2 className="mt-1 text-[16px] font-bold text-vbs-text">
                {session.sessionTitle}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                Ngày {formatDateVN(session.sessionDate)} · Khung giờ {session.startTime} –{' '}
                {session.endTime}
              </p>
            </div>

            <Badge
              variant={
                !expiryStats.isActive
                  ? 'danger'
                  : isExpiringWarning
                    ? 'warning'
                    : 'success'
              }
            >
              {expiryStats.isActive ? 'Đang mở quét QR' : 'Hết hạn quét'}
            </Badge>
          </div>

          {/* Khung QR SVG kích thước lớn */}
          <div className="my-4 flex flex-col items-center justify-center rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-5">
            {renderQrSvg(236)}

            {/* Đồng hồ đếm ngược hiệu lực QR */}
            <div className="mt-4 w-full max-w-[272px]">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-vbs-muted">
                  <Clock className="h-3.5 w-3.5 text-brand" />
                  Hiệu lực còn lại:
                </span>
                <strong
                  className={cn(
                    'vbs-tabular text-[16px] font-bold',
                    !expiryStats.isActive
                      ? 'text-danger'
                      : isExpiringWarning
                        ? 'text-[#B4791A]'
                        : 'text-brand'
                  )}
                >
                  {expiryStats.isActive
                    ? formatCountdownMMSS(expiryStats.remainingSeconds)
                    : '00:00'}
                </strong>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-vbs-border">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    !expiryStats.isActive
                      ? 'bg-danger'
                      : isExpiringWarning
                        ? 'bg-accent'
                        : 'bg-brand'
                  )}
                  style={{ width: `${expiryStats.progressPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-vbs-faint">
                <span>QR v{formatNumberVN(qrVector.version, 0)} ({qrVector.moduleCount}×{qrVector.moduleCount})</span>
                <span>Chống chụp ảnh điểm danh hộ</span>
              </div>
            </div>
          </div>
        </div>

        {/* Điều khiển TTL & Làm mới mã QR động */}
        <div className="space-y-3 border-t border-vbs-border pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="qr-ttl-select"
              className="text-[12.5px] font-medium text-vbs-muted"
            >
              Chu kỳ hiệu lực khi cấp mới:
            </label>
            <select
              id="qr-ttl-select"
              value={selectedTtl}
              onChange={(e) => setSelectedTtl(Number(e.target.value))}
              className="vbs-input h-8 w-28 py-1 text-[12.5px] font-semibold"
            >
              {TTL_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins} phút
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRefreshQr(selectedTtl)}
              disabled={isRefreshingQr}
              className="vbs-btn vbs-btn-primary flex-1 justify-center"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshingQr && 'animate-spin')} />
              Làm mới mã QR động
            </button>

            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="vbs-btn vbs-btn-secondary px-3"
              title="Phóng to mã QR lên màn chiếu lớp học"
              aria-label="Phóng to mã QR lên màn chiếu lớp học"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            {session.qrPayload ? (
              <button
                type="button"
                onClick={() => void handleCopyPayload()}
                className="vbs-btn vbs-btn-secondary px-3"
                title="Sao chép mã token QR"
                aria-label="Sao chép mã token QR"
              >
                {copiedToken ? (
                  <Check className="h-4 w-4 text-success" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            ) : null}
          </div>

          <div className="flex items-start gap-2 rounded-vbs-sm bg-brand-50/70 px-3 py-2 text-[11.5px] text-vbs-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            <span>
              Học viên mở ứng dụng <strong>LMS VBS Mobile</strong> tại phòng học để quét trực tiếp. Mã cũ tự động vô hiệu ngay khi làm mới.
            </span>
          </div>
        </div>
      </section>

      {/* Chế độ phóng to trình chiếu hội trường / lớp học mỏ */}
      <Modal
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        maxWidthClassName="max-w-2xl"
        title={`Trình chiếu Mã QR Điểm danh — ${classCode ? `${classCode} · ` : ''}${session.sessionTitle}`}
        description={`${classNameTitle ? `${classNameTitle} · ` : ''}Ngày ${formatDateVN(session.sessionDate)} (${session.startTime} – ${session.endTime})`}
        footer={
          <>
            <button
              type="button"
              onClick={() => onRefreshQr(selectedTtl)}
              disabled={isRefreshingQr}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshingQr && 'animate-spin')} />
              Làm mới mã QR ({selectedTtl} phút)
            </button>
            <button
              type="button"
              onClick={() => setFullscreenOpen(false)}
              className="vbs-btn vbs-btn-primary"
            >
              Thu nhỏ màn chiếu
            </button>
          </>
        }
      >
        <div className="flex flex-col items-center py-3 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-4 py-1.5 text-[13px] font-semibold text-brand">
            <Sparkles className="h-4 w-4" />
            Quét bằng ứng dụng E-Learning VBS Mobile để ghi nhận có mặt
          </div>

          {renderQrSvg(360)}

          <div className="mt-4 flex items-center gap-3 text-[15px]">
            <span className="text-vbs-muted">Thời hạn mã QR hiện tại:</span>
            <strong
              className={cn(
                'vbs-tabular text-[22px] font-bold',
                expiryStats.isActive ? 'text-brand' : 'text-danger'
              )}
            >
              {expiryStats.isActive
                ? formatCountdownMMSS(expiryStats.remainingSeconds)
                : '00:00 (Đã hết hạn)'}
            </strong>
          </div>
        </div>
      </Modal>
    </>
  );
}
