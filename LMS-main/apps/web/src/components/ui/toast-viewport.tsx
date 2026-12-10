'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastVariant, useToastStore } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    container: 'border-[#B8E6CB] bg-white text-vbs-text',
    iconColor: 'text-success',
    Icon: CheckCircle2,
  },
  error: {
    container: 'border-[#F2B8B8] bg-white text-vbs-text',
    iconColor: 'text-danger',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-[#F0DCB4] bg-white text-vbs-text',
    iconColor: 'text-warning',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-[#C5D8F5] bg-white text-vbs-text',
    iconColor: 'text-brand',
    Icon: Info,
  },
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const removeToast = useToastStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Thông báo hệ thống"
      className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        const Icon = style.Icon;
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-vbs border p-3.5 shadow-vbs-lg transition-all duration-200',
              style.container
            )}
          >
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconColor)} />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold leading-snug">{item.title}</div>
              {item.description ? (
                <div className="mt-0.5 text-[12.5px] leading-relaxed text-vbs-muted">
                  {item.description}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => removeToast(item.id)}
              aria-label="Đóng thông báo"
              className="rounded-md p-1 text-vbs-faint transition-colors hover:bg-vbs-bg hover:text-vbs-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
