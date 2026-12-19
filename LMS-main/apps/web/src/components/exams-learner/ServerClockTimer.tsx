'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Clock3 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { computeRemainingSeconds, formatCountdownHMS } from './exam-learner-utils';

export interface ServerClockTimerProps {
  /** Thời điểm hết hạn lượt làm bài theo ISO 8601 từ Server */
  expiresAt: string;
  /** Độ lệch giờ máy chủ `Date.parse(serverNow) - Date.now()` (mili-giây) */
  clockOffsetMs: number;
  /** Ngừng đếm ngược khi bài thi đã nộp hoặc bị đình chỉ */
  paused?: boolean;
  /** Gọi tự động đúng 1 lần ngay khi đồng hồ chạm 00:00:00 */
  onTimeExpired: () => void;
}

export function ServerClockTimer({
  expiresAt,
  clockOffsetMs,
  paused = false,
  onTimeExpired,
}: ServerClockTimerProps) {
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    computeRemainingSeconds(expiresAt, clockOffsetMs)
  );
  const expiredTriggeredRef = useRef(false);
  const onTimeExpiredRef = useRef(onTimeExpired);
  onTimeExpiredRef.current = onTimeExpired;

  // Reset cờ hết giờ nếu đổi sang lượt thi / hạn giờ mới còn thời gian
  useEffect(() => {
    const next = computeRemainingSeconds(expiresAt, clockOffsetMs);
    setRemainingSec(next);
    if (next > 0) {
      expiredTriggeredRef.current = false;
    }
  }, [expiresAt, clockOffsetMs]);

  useEffect(() => {
    if (paused) return;

    const tick = () => {
      const next = computeRemainingSeconds(expiresAt, clockOffsetMs);
      setRemainingSec(next);
      if (next <= 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onTimeExpiredRef.current();
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [expiresAt, clockOffsetMs, paused]);

  const isCritical = remainingSec <= 60;
  const isWarning = !isCritical && remainingSec <= 300;

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={`Thời gian làm bài còn lại ${formatCountdownHMS(remainingSec)}`}
      className={cn(
        'flex min-w-[215px] items-center gap-3 rounded-[12px] border px-3.5 py-2 shadow-vbs transition-colors',
        isCritical
          ? 'border-danger/45 bg-danger-50 text-danger'
          : isWarning
            ? 'border-warning/45 bg-warning-50 text-[#9A6310]'
            : 'border-vbs-border bg-vbs-surface text-vbs-text'
      )}
    >
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
          isCritical
            ? 'bg-danger text-white animate-pulse'
            : isWarning
              ? 'bg-accent text-white'
              : 'bg-brand-50 text-brand'
        )}
      >
        {isCritical ? <AlertTriangle className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
      </div>

      <div className="leading-tight">
        <div className="text-[11px] font-medium text-vbs-muted">
          {isCritical
            ? 'Sắp thu bài tự động!'
            : isWarning
              ? 'Còn dưới 5 phút'
              : 'Thời gian còn lại'}
        </div>
        <div
          className={cn(
            'vbs-tabular mt-0.5 text-[18px] font-bold tracking-wider',
            isCritical ? 'text-danger' : isWarning ? 'text-[#A8680B]' : 'text-brand'
          )}
        >
          {formatCountdownHMS(remainingSec)}
        </div>
      </div>
    </div>
  );
}
