'use client';

import React from 'react';
import type { ExecutivePositionReadinessItemDto } from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';

/**
 * Biểu đồ thanh ngang tỷ lệ nhân sự đạt chuẩn Khung năng lực theo nhóm chức danh TKV
 */
export function PositionReadinessChart({
  items,
  loading = false,
}: {
  items?: ExecutivePositionReadinessItemDto[];
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
        Chưa có dữ liệu đánh giá mức độ sẵn sàng theo nhóm chức danh.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((pos) => {
        const pct = Math.min(100, Math.max(0, pos.readinessPct || 0));
        const barColor =
          pct >= 80 ? 'bg-success' : pct >= 65 ? 'bg-brand' : 'bg-accent';

        return (
          <div
            key={pos.positionId}
            className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2/70 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <div className="min-w-0">
                <span className="font-bold text-vbs-text">{pos.positionName}</span>
                <span className="ml-2 font-mono text-[11.5px] text-brand">
                  ({pos.positionCode})
                </span>
              </div>
              <div className="vbs-tabular text-[12.5px]">
                <strong className="font-bold text-vbs-text">
                  {formatNumberVN(pos.qualifiedStaff, 0)} /{' '}
                  {formatNumberVN(pos.totalStaff, 0)} nhân sự
                </strong>{' '}
                <span
                  className={cn(
                    'ml-1.5 rounded px-1.5 py-0.5 text-[11.5px] font-bold',
                    pct >= 80
                      ? 'bg-success-50 text-success'
                      : pct >= 65
                        ? 'bg-brand-50 text-brand'
                        : 'bg-accent-50 text-[#B4791A]'
                  )}
                >
                  {formatPercentVN(pos.readinessPct, 1)}
                </span>
              </div>
            </div>

            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EAEEF6]">
              <div
                className={cn('h-full rounded-full transition-all', barColor)}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
