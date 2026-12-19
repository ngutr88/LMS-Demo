'use client';

import React, { useMemo, useState } from 'react';
import {
  DELIVERY_MODE_LABELS_VN,
  type DeliveryMode,
  type ReportDeliveryModeBreakdownDto,
} from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';

export interface DeliveryModeDonutChartProps {
  items: ReportDeliveryModeBreakdownDto[];
  loading?: boolean;
  className?: string;
}

const MODE_COLORS: Record<DeliveryMode, string> = {
  ONLINE: '#1c498c',
  BLENDED: '#D99A2B',
  OFFLINE: '#1F9D57',
};

/**
 * Biểu đồ SVG Donut Cơ cấu hình thức học Online / Offline / Blended (0 CDN ngoài)
 */
export function DeliveryModeDonutChart({
  items,
  loading = false,
  className,
}: DeliveryModeDonutChartProps) {
  const [hoveredMode, setHoveredMode] = useState<DeliveryMode | null>(null);

  const summary = useMemo(() => {
    const totalEnrollments = items.reduce((acc, i) => acc + (i.enrollmentCount || 0), 0);
    const totalClasses = items.reduce((acc, i) => acc + (i.classCount || 0), 0);
    // Ưu tiên tính tỷ trọng theo lượt học viên ghi danh; nếu chưa có ghi danh thì tính theo số lớp
    const metricTotal = totalEnrollments > 0 ? totalEnrollments : totalClasses;

    return {
      totalEnrollments,
      totalClasses,
      metricTotal,
    };
  }, [items]);

  if (loading) {
    return (
      <div className={cn('flex flex-col items-center gap-4 sm:flex-row', className)} aria-busy="true">
        <div className="h-44 w-44 animate-pulse rounded-full bg-vbs-surface2" />
        <div className="flex-1 space-y-2.5 w-full">
          <div className="h-10 animate-pulse rounded bg-vbs-surface2" />
          <div className="h-10 animate-pulse rounded bg-vbs-surface2" />
          <div className="h-10 animate-pulse rounded bg-vbs-surface2" />
        </div>
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div
        className={cn(
          'flex h-[225px] flex-col items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted',
          className
        )}
      >
        Chưa có dữ liệu cơ cấu hình thức đào tạo trong kỳ báo cáo.
      </div>
    );
  }

  const radius = 64;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;
  const segments = items.map((item) => {
    const rawValue =
      summary.totalEnrollments > 0 ? item.enrollmentCount || 0 : item.classCount || 0;
    const fraction =
      summary.metricTotal > 0
        ? rawValue / summary.metricTotal
        : (item.percentage || 0) / 100;
    const dashLength = Math.max(0, fraction * circumference);
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;

    return {
      item,
      color: MODE_COLORS[item.deliveryMode] ?? '#1c498c',
      label: item.label || DELIVERY_MODE_LABELS_VN[item.deliveryMode] || item.deliveryMode,
      dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
      dashOffset,
    };
  });

  const activeSegment = segments.find((s) => s.item.deliveryMode === hoveredMode) ?? null;

  return (
    <div className={cn('flex flex-col items-center gap-5 sm:flex-row', className)}>
      {/* Vòng Donut SVG */}
      <div className="relative flex h-[184px] w-[184px] shrink-0 items-center justify-center">
        <svg
          viewBox="0 0 180 180"
          role="img"
          aria-label="Biểu đồ cơ cấu hình thức đào tạo Online, Offline và Blended"
          className="h-full w-full -rotate-90 select-none"
        >
          {/* Vòng nền */}
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="#EEF2F8"
            strokeWidth={strokeWidth}
          />

          {segments.map(({ item, color, label, dashArray, dashOffset }) => {
            const isHovered = hoveredMode === item.deliveryMode;
            return (
              <circle
                key={item.deliveryMode}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
                tabIndex={0}
                role="button"
                aria-label={`${label}: ${formatNumberVN(item.classCount, 0)} lớp, ${formatNumberVN(item.enrollmentCount, 0)} học viên (${formatPercentVN(item.percentage, 1)})`}
                onMouseEnter={() => setHoveredMode(item.deliveryMode)}
                onMouseLeave={() => setHoveredMode(null)}
                onFocus={() => setHoveredMode(item.deliveryMode)}
                onBlur={() => setHoveredMode(null)}
                className="cursor-pointer transition-all duration-150 focus:outline-none"
              />
            );
          })}
        </svg>

        {/* Nhãn trung tâm Donut */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {activeSegment ? (
            <>
              <strong className="text-[19px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatPercentVN(activeSegment.item.percentage, 1)}
              </strong>
              <span className="mt-0.5 max-w-[100px] truncate text-[11px] font-semibold text-brand">
                {activeSegment.label}
              </span>
              <span className="text-[10.5px] text-vbs-muted tabular-nums">
                {formatNumberVN(activeSegment.item.enrollmentCount, 0)} lượt HV
              </span>
            </>
          ) : (
            <>
              <strong className="text-[20px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatNumberVN(summary.totalClasses, 0)}
              </strong>
              <span className="mt-0.5 text-[11px] font-medium text-vbs-muted">
                Tổng lớp mở
              </span>
              <span className="text-[10.5px] text-vbs-faint tabular-nums">
                {formatNumberVN(summary.totalEnrollments, 0)} lượt HV
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bảng chú giải tương tác chuẩn vi-VN */}
      <div className="w-full flex-1 space-y-2">
        {segments.map(({ item, color, label }) => {
          const isHovered = hoveredMode === item.deliveryMode;
          return (
            <div
              key={item.deliveryMode}
              onMouseEnter={() => setHoveredMode(item.deliveryMode)}
              onMouseLeave={() => setHoveredMode(null)}
              className={cn(
                'flex items-center justify-between gap-2 rounded-vbs-sm border px-3 py-2 text-[12.5px] transition-colors',
                isHovered
                  ? 'border-brand bg-brand-50/70'
                  : 'border-vbs-border bg-vbs-surface2 hover:border-brand/40'
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-vbs-text">{label}</div>
                  <div className="text-[11px] text-vbs-muted tabular-nums">
                    {formatNumberVN(item.classCount, 0)} lớp ·{' '}
                    {formatNumberVN(item.enrollmentCount, 0)} lượt HV
                  </div>
                </div>
              </div>

              <span className="shrink-0 rounded-md bg-white px-2 py-0.5 font-bold text-vbs-text shadow-sm tabular-nums">
                {formatPercentVN(item.percentage, 1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
