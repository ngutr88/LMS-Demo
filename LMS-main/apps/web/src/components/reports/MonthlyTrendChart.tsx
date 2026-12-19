'use client';

import React, { useMemo, useState } from 'react';
import type { ReportMonthlyTrendPointDto } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';

export interface MonthlyTrendChartProps {
  data: ReportMonthlyTrendPointDto[];
  loading?: boolean;
  className?: string;
}

type SeriesKey = 'enrolled' | 'completed' | 'certificates';

const SERIES_META: Record<
  SeriesKey,
  { label: string; color: string; bgSoft: string; kind: 'bar' | 'line' }
> = {
  enrolled: {
    label: 'Lượt ghi danh',
    color: '#1c498c',
    bgSoft: 'bg-brand-50 text-brand',
    kind: 'bar',
  },
  completed: {
    label: 'Đã hoàn thành',
    color: '#1F9D57',
    bgSoft: 'bg-success-50 text-success',
    kind: 'bar',
  },
  certificates: {
    label: 'Cấp chứng chỉ',
    color: '#D99A2B',
    bgSoft: 'bg-accent-50 text-[#A87114]',
    kind: 'line',
  },
};

function computeNiceMax(maxVal: number): number {
  if (maxVal <= 5) return 5;
  if (maxVal <= 10) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  if (normalized <= 1.5) return 1.5 * magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 3) return 3 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  if (normalized <= 8) return 8 * magnitude;
  return 10 * magnitude;
}

/**
 * Biểu đồ SVG kết hợp Cột & Đường (Bar/Line Trend Chart — 0 CDN ngoài):
 * Xu hướng Ghi danh — Hoàn thành — Cấp chứng chỉ theo tháng.
 */
export function MonthlyTrendChart({
  data,
  loading = false,
  className,
}: MonthlyTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    enrolled: true,
    completed: true,
    certificates: true,
  });

  const totals = useMemo(() => {
    return data.reduce(
      (acc, pt) => ({
        enrolled: acc.enrolled + (pt.enrolledCount || 0),
        completed: acc.completed + (pt.completedCount || 0),
        inProgress: acc.inProgress + (pt.inProgressCount || 0),
        certificates: acc.certificates + (pt.certificatesIssuedCount || 0),
      }),
      { enrolled: 0, completed: 0, inProgress: 0, certificates: 0 }
    );
  }, [data]);

  const maxValue = useMemo(() => {
    let peak = 0;
    for (const pt of data) {
      if (visibleSeries.enrolled) peak = Math.max(peak, pt.enrolledCount || 0);
      if (visibleSeries.completed) peak = Math.max(peak, pt.completedCount || 0);
      if (visibleSeries.certificates) peak = Math.max(peak, pt.certificatesIssuedCount || 0);
    }
    return computeNiceMax(peak);
  }, [data, visibleSeries]);

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.enrolled && !next.completed && !next.certificates) {
        return prev;
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className={cn('space-y-3', className)} aria-busy="true">
        <div className="h-5 w-56 animate-pulse rounded bg-vbs-border" />
        <div className="h-[250px] w-full animate-pulse rounded-vbs-sm bg-vbs-surface2" />
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div
        className={cn(
          'flex h-[250px] flex-col items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted',
          className
        )}
      >
        Chưa có dữ liệu xu hướng đào tạo theo tháng trong khoảng thời gian đã chọn.
      </div>
    );
  }

  const svgWidth = 680;
  const svgHeight = 250;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 38;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const stepX = plotWidth / Math.max(1, data.length);
  const barGroupWidth = Math.min(34, stepX * 0.62);
  const singleBarWidth = Math.max(6, (barGroupWidth - 4) / 2);

  const toY = (val: number) =>
    padTop + plotHeight - (Math.max(0, val) / Math.max(1, maxValue)) * plotHeight;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxValue * ratio));

  const certPoints = data.map((pt, idx) => ({
    x: padLeft + stepX * idx + stepX / 2,
    y: toY(pt.certificatesIssuedCount || 0),
    value: pt.certificatesIssuedCount || 0,
  }));

  const linePath = certPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] ?? null : null;

  return (
    <div className={cn('space-y-3', className)}>
      {/* Legend tương tác chuẩn vi-VN */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(SERIES_META) as SeriesKey[]).map((key) => {
            const meta = SERIES_META[key];
            const active = visibleSeries[key];
            const sumVal =
              key === 'enrolled'
                ? totals.enrolled
                : key === 'completed'
                  ? totals.completed
                  : totals.certificates;
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleSeries(key)}
                aria-pressed={active}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-opacity',
                  active
                    ? 'border-vbs-border bg-vbs-surface text-vbs-text shadow-sm'
                    : 'border-vbs-border bg-vbs-surface2 text-vbs-faint opacity-55'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'inline-block',
                    meta.kind === 'line' ? 'h-1 w-3.5 rounded-full' : 'h-2.5 w-2.5 rounded-[3px]'
                  )}
                  style={{ backgroundColor: meta.color }}
                />
                <span>{meta.label}:</span>
                <strong className="tabular-nums">{formatNumberVN(sumVal, 0)}</strong>
              </button>
            );
          })}
        </div>

        {/* Tooltip động hiển thị ngay góc trên biểu đồ khi hover/focus */}
        {activePoint ? (
          <div className="rounded-vbs-sm border border-brand/20 bg-brand-50/75 px-3 py-1 text-[11.5px] text-vbs-text">
            <strong className="font-bold text-brand">{activePoint.label}:</strong>{' '}
            <span>
              Ghi danh <b className="tabular-nums">{formatNumberVN(activePoint.enrolledCount, 0)}</b>
            </span>{' '}
            ·{' '}
            <span>
              Hoàn thành{' '}
              <b className="text-success tabular-nums">
                {formatNumberVN(activePoint.completedCount, 0)}
              </b>
            </span>{' '}
            ·{' '}
            <span>
              Chứng chỉ{' '}
              <b className="text-[#A87114] tabular-nums">
                {formatNumberVN(activePoint.certificatesIssuedCount, 0)}
              </b>
            </span>
          </div>
        ) : (
          <span className="text-[11.5px] text-vbs-faint">
            Di chuột hoặc nhấn vào từng tháng để xem chi tiết
          </span>
        )}
      </div>

      {/* Vùng SVG tương tác */}
      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label="Biểu đồ xu hướng ghi danh, hoàn thành và cấp chứng chỉ theo tháng"
          className="h-[250px] w-full min-w-[460px] select-none"
        >
          {/* Lưới ngang & nhãn trục Y */}
          {yTicks.map((tick, idx) => {
            const y = toY(tick);
            return (
              <g key={`ytick-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={idx === 0 ? '#CDD5E4' : '#E8EDF5'}
                  strokeDasharray={idx === 0 ? undefined : '4 3'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10.5"
                  fill="#8A94A6"
                  fontFamily="var(--font), sans-serif"
                >
                  {formatNumberVN(tick, 0)}
                </text>
              </g>
            );
          })}

          {/* Các cột Ghi danh & Hoàn thành theo từng tháng */}
          {data.map((pt, idx) => {
            const centerX = padLeft + stepX * idx + stepX / 2;
            const isHovered = hoveredIdx === idx;
            const enrolledY = toY(pt.enrolledCount || 0);
            const enrolledH = Math.max(0, padTop + plotHeight - enrolledY);
            const completedY = toY(pt.completedCount || 0);
            const completedH = Math.max(0, padTop + plotHeight - completedY);

            const bothBars = visibleSeries.enrolled && visibleSeries.completed;
            const enrolledX = bothBars
              ? centerX - singleBarWidth - 1.5
              : centerX - singleBarWidth / 2;
            const completedX = bothBars ? centerX + 1.5 : centerX - singleBarWidth / 2;

            return (
              <g
                key={pt.period || idx}
                tabIndex={0}
                role="button"
                aria-label={`${pt.label}: Ghi danh ${formatNumberVN(pt.enrolledCount, 0)}, Hoàn thành ${formatNumberVN(pt.completedCount, 0)}, Cấp chứng chỉ ${formatNumberVN(pt.certificatesIssuedCount, 0)}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer focus:outline-none"
              >
                {/* Vùng highlight cột tháng khi hover */}
                <rect
                  x={padLeft + stepX * idx + 2}
                  y={padTop}
                  width={Math.max(8, stepX - 4)}
                  height={plotHeight}
                  rx="6"
                  fill={isHovered ? 'rgba(28, 73, 140, 0.06)' : 'transparent'}
                />

                {visibleSeries.enrolled && enrolledH > 0 ? (
                  <rect
                    x={enrolledX}
                    y={enrolledY}
                    width={singleBarWidth}
                    height={enrolledH}
                    rx="3"
                    fill="#1c498c"
                    opacity={isHovered ? 1 : 0.88}
                  />
                ) : null}

                {visibleSeries.completed && completedH > 0 ? (
                  <rect
                    x={completedX}
                    y={completedY}
                    width={singleBarWidth}
                    height={completedH}
                    rx="3"
                    fill="#1F9D57"
                    opacity={isHovered ? 1 : 0.88}
                  />
                ) : null}

                {/* Nhãn tháng trục hoành */}
                <text
                  x={centerX}
                  y={padTop + plotHeight + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isHovered ? '700' : '500'}
                  fill={isHovered ? '#1c498c' : '#5A6579'}
                  fontFamily="var(--font), sans-serif"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}

          {/* Đường xu hướng Cấp chứng chỉ (--accent #D99A2B) */}
          {visibleSeries.certificates && certPoints.length > 0 ? (
            <g className="pointer-events-none">
              {certPoints.length > 1 ? (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#D99A2B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              {certPoints.map((pt, idx) => (
                <g key={`cert-dot-${idx}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredIdx === idx ? 5.5 : 4}
                    fill="#FFFFFF"
                    stroke="#D99A2B"
                    strokeWidth="2.5"
                  />
                  {hoveredIdx === idx ? (
                    <text
                      x={pt.x}
                      y={Math.max(12, pt.y - 9)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#9A6309"
                      fontFamily="var(--font), sans-serif"
                    >
                      {formatNumberVN(pt.value, 0)}
                    </text>
                  ) : null}
                </g>
              ))}
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}
