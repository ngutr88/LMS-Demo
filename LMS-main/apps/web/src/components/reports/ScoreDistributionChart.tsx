'use client';

import React, { useMemo, useState } from 'react';
import type { ReportScoreDistributionBinDto } from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';

export interface ScoreDistributionChartProps {
  bins: ReportScoreDistributionBinDto[];
  loading?: boolean;
  className?: string;
}

const BIN_PALETTE = [
  '#D64545', // Yếu / Chưa đạt
  '#E07A1F', // Trung bình
  '#D99A2B', // Khá
  '#2563B0', // Giỏi
  '#1F9D57', // Xuất sắc
] as const;

function resolveBinColor(bin: ReportScoreDistributionBinDto, index: number, total: number): string {
  const text = `${bin.bucket} ${bin.label}`.toLocaleLowerCase('vi');
  if (text.includes('xuất sắc') || text.includes('9') || (bin.minScore ?? -1) >= 9) {
    return '#1F9D57';
  }
  if (text.includes('giỏi') || (bin.minScore ?? -1) >= 8) {
    return '#2563B0';
  }
  if (text.includes('khá') || (bin.minScore ?? -1) >= 6.5 || (bin.minScore ?? -1) >= 7) {
    return '#1c498c';
  }
  if (text.includes('đạt') && !text.includes('chưa')) {
    return '#D99A2B';
  }
  if (text.includes('chưa đạt') || text.includes('yếu') || text.includes('kém') || (bin.maxScore ?? 100) < 5) {
    return '#D64545';
  }
  if (total <= BIN_PALETTE.length) {
    return BIN_PALETTE[index % BIN_PALETTE.length] ?? '#1c498c';
  }
  return '#1c498c';
}

/**
 * Biểu đồ SVG Phổ điểm thi cuối khóa (Score Distribution Chart — 0 CDN ngoài)
 */
export function ScoreDistributionChart({
  bins,
  loading = false,
  className,
}: ScoreDistributionChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalSamples = useMemo(
    () => bins.reduce((acc, b) => acc + (b.count || 0), 0),
    [bins]
  );

  const maxCount = useMemo(() => {
    const peak = bins.reduce((acc, b) => Math.max(acc, b.count || 0), 0);
    return Math.max(5, peak);
  }, [bins]);

  if (loading) {
    return (
      <div className={cn('space-y-3', className)} aria-busy="true">
        <div className="h-5 w-44 animate-pulse rounded bg-vbs-border" />
        <div className="h-[235px] w-full animate-pulse rounded-vbs-sm bg-vbs-surface2" />
      </div>
    );
  }

  if (!bins || bins.length === 0) {
    return (
      <div
        className={cn(
          'flex h-[235px] flex-col items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted',
          className
        )}
      >
        Chưa có dữ liệu phổ điểm thi cuối khóa trong kỳ báo cáo hiện tại.
      </div>
    );
  }

  const svgWidth = 520;
  const svgHeight = 230;
  const padLeft = 42;
  const padRight = 14;
  const padTop = 24;
  const padBottom = 42;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const slotWidth = plotWidth / Math.max(1, bins.length);
  const barWidth = Math.min(44, Math.max(18, slotWidth * 0.56));

  const toY = (count: number) =>
    padTop + plotHeight - (Math.max(0, count) / Math.max(1, maxCount)) * plotHeight;

  const yTicks = [0, 0.5, 1].map((r) => Math.round(maxCount * r));
  const activeBin = hoveredIdx !== null ? bins[hoveredIdx] ?? null : null;

  return (
    <div className={cn('space-y-2.5', className)}>
      {/* Thanh thông tin tổng mẫu & Tooltip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="text-vbs-muted">
          Tổng bài thi thống kê:{' '}
          <strong className="font-bold text-vbs-text tabular-nums">
            {formatNumberVN(totalSamples, 0)} bài
          </strong>
        </span>

        {activeBin ? (
          <span className="rounded-vbs-sm border border-brand/20 bg-brand-50 px-2.5 py-0.5 font-medium text-brand">
            <strong>{activeBin.label}:</strong>{' '}
            <span className="tabular-nums">{formatNumberVN(activeBin.count, 0)} HV</span> (
            <span className="tabular-nums">{formatPercentVN(activeBin.percentage, 1)}</span>)
          </span>
        ) : null}
      </div>

      {/* SVG Bar Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label="Biểu đồ phổ điểm thi cuối khóa"
          className="h-[225px] w-full min-w-[360px] select-none"
        >
          {yTicks.map((tick, idx) => {
            const y = toY(tick);
            return (
              <g key={`score-ytick-${idx}`}>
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

          {bins.map((bin, idx) => {
            const centerX = padLeft + slotWidth * idx + slotWidth / 2;
            const barY = toY(bin.count || 0);
            const barH = Math.max(0, padTop + plotHeight - barY);
            const fill = resolveBinColor(bin, idx, bins.length);
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={bin.bucket || idx}
                tabIndex={0}
                role="button"
                aria-label={`${bin.label}: ${formatNumberVN(bin.count, 0)} học viên (${formatPercentVN(bin.percentage, 1)})`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={padLeft + slotWidth * idx + 3}
                  y={padTop - 6}
                  width={Math.max(10, slotWidth - 6)}
                  height={plotHeight + 6}
                  rx="6"
                  fill={isHovered ? 'rgba(28, 73, 140, 0.06)' : 'transparent'}
                />

                <rect
                  x={centerX - barWidth / 2}
                  y={barH > 0 ? barY : padTop + plotHeight - 2}
                  width={barWidth}
                  height={barH > 0 ? barH : 2}
                  rx="5"
                  fill={fill}
                  opacity={isHovered ? 1 : 0.88}
                />

                {/* Số lượng trực tiếp trên đỉnh cột */}
                <text
                  x={centerX}
                  y={Math.max(13, (barH > 0 ? barY : padTop + plotHeight) - 6)}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={isHovered ? '#1A2233' : '#5A6579'}
                  fontFamily="var(--font), sans-serif"
                >
                  {formatNumberVN(bin.count, 0)}
                </text>

                {/* Nhãn nhóm điểm trục hoành */}
                <text
                  x={centerX}
                  y={padTop + plotHeight + 17}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHovered ? '700' : '600'}
                  fill={isHovered ? '#1c498c' : '#364153'}
                  fontFamily="var(--font), sans-serif"
                >
                  {bin.label}
                </text>
                <text
                  x={centerX}
                  y={padTop + plotHeight + 31}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#8A94A6"
                  fontFamily="var(--font), sans-serif"
                >
                  {formatPercentVN(bin.percentage, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
