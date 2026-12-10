import React from 'react';
import { DATA_SCOPE_SHORT_LABELS_VN, DataScope, formatDataScopeSymbol } from '@lms/shared-types';
import { cn } from '@/lib/cn';

export type BadgeVariant = 'brand' | 'success' | 'warning' | 'danger' | 'accent' | 'neutral';

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  brand: 'bg-brand-50 text-brand border-brand/15',
  success: 'bg-success-50 text-success border-success/20',
  warning: 'bg-warning-50 text-[#B4791A] border-warning/25',
  danger: 'bg-danger-50 text-danger border-danger/20',
  accent: 'bg-accent-50 text-[#A87114] border-accent/25',
  neutral: 'bg-[#EEF1F6] text-vbs-muted border-vbs-border',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold leading-tight',
        BADGE_VARIANTS[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

const SCOPE_STYLES: Record<DataScope, string> = {
  A: 'bg-[#E7F6ED] text-[#1F9D57] border-[#B8E6CB]',
  T: 'bg-[#E9EFF8] text-[#1c498c] border-[#C5D8F5]',
  O: 'bg-[#FBF1DD] text-[#B4791A] border-[#F0DCB4]',
  S: 'bg-[#FCE9DF] text-[#C2410C] border-[#F5C9B0]',
  NONE: 'bg-[#F0F2F6] text-[#98A2B3] border-[#E4E9F2]',
};

export function DataScopeBadge({
  scope,
  showLabel = false,
  className,
}: {
  scope: DataScope;
  showLabel?: boolean;
  className?: string;
}) {
  const symbol = formatDataScopeSymbol(scope);
  return (
    <span
      title={`Phạm vi ${symbol}: ${DATA_SCOPE_SHORT_LABELS_VN[scope]}`}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-[7px] border px-2 py-0.5 text-[12px] font-bold',
        SCOPE_STYLES[scope],
        className
      )}
    >
      <span>{symbol}</span>
      {showLabel ? (
        <span className="font-medium">{DATA_SCOPE_SHORT_LABELS_VN[scope]}</span>
      ) : null}
    </span>
  );
}
