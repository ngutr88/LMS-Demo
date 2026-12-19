'use client';

import React, { useMemo, useState } from 'react';
import {
  PLAN_QUARTER_LABELS_VN,
  type ExecutiveQuarterComparisonItemDto,
} from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { formatCompactVnd } from './ExecutiveUi';

export interface QuarterlyPlanActualChartProps {
  items: ExecutiveQuarterComparisonItemDto[];
  loading?: boolean;
}

type MetricMode = 'CLASSES' | 'BUDGET';

/**
 * Biểu đồ SVG thuần nội bộ (0 CDN ngoài) đối sánh Kế hoạch vs Thực hiện Q1–Q4
 * Hỗ trợ chuyển đổi trực tiếp giữa góc nhìn Số lớp đào tạo và Giải ngân ngân sách (VNĐ).
 */
export function QuarterlyPlanActualChart({
  items,
  loading = false,
}: QuarterlyPlanActualChartProps) {
  const [mode, setMode] = useState<MetricMode>('CLASSES');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartModel = useMemo(() => {
    const rawMax = items.reduce((acc, item) => {
      const planned = mode === 'CLASSES' ? item.plannedClasses : item.allocatedBudgetVnd;
      const actual = mode === 'CLASSES' ? item.actualClasses : item.actualCostVnd;
      return Math.max(acc, planned || 0, actual || 0);
    }, 0);

    const safeMax = rawMax > 0 ? rawMax * 1.15 : mode === 'CLASSES' ? 20 : 1_000_000_000;
    return { safeMax };
  }, [items, mode]);

  if (loading) {
    return <Skeleton className="h-[275px] w-full" />;
  }

  if (!items || items.length === 0) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
        Chưa có dữ liệu kế hoạch đào tạo theo Quý trong năm đang chọn.
      </div>
    );
  }

  const plotTop = 24;
  const plotBottom = 184;
  const plotHeight = plotBottom - plotTop;
  const plotLeft = 66;
  const plotRight = 540;
  const groupSpan = (plotRight - plotLeft) / Math.max(1, items.length);

  const formatAxisTick = (val: number) => {
    if (mode === 'CLASSES') return formatNumberVN(Math.round(val), 0);
    return formatCompactVnd(val).replace(' ₫', '');
  };

  const activeItem = hoveredIdx !== null ? items[hoveredIdx] ?? null : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chọn chỉ tiêu đối sánh Kế hoạch và Thực hiện Q1 đến Q4"
          className="inline-flex rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-0.5"
        >
          <button
            type="button"
            onClick={() => setMode('CLASSES')}
            className={cn(
              'rounded-[7px] px-3 py-1 text-[12px] font-semibold transition-colors',
              mode === 'CLASSES'
                ? 'bg-white text-brand shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            )}
          >
            Số lớp (Kế hoạch vs Thực hiện)
          </button>
          <button
            type="button"
            onClick={() => setMode('BUDGET')}
            className={cn(
              'rounded-[7px] px-3 py-1 text-[12px] font-semibold transition-colors',
              mode === 'BUDGET'
                ? 'bg-white text-brand shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            )}
          >
            Ngân sách (Phân bổ vs Thực chi)
          </button>
        </div>

        <div className="flex items-center gap-4 text-[12px] text-vbs-muted">
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#CDD5E4]" />
            {mode === 'CLASSES' ? 'Chỉ tiêu kế hoạch' : 'Dự toán phân bổ'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i
              className={cn(
                'inline-block h-2.5 w-2.5 rounded-sm',
                mode === 'CLASSES' ? 'bg-brand' : 'bg-accent'
              )}
            />
            {mode === 'CLASSES' ? 'Lớp thực hiện' : 'Thực chi quyết toán'}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 560 220"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Biểu đồ đối sánh Kế hoạch và Thực hiện theo Quý Q1 đến Q4"
      >
        {/* Đường lưới ngang */}
        {[0, 0.5, 1].map((ratio) => {
          const y = plotBottom - ratio * plotHeight;
          const val = ratio * chartModel.safeMax;
          return (
            <g key={ratio}>
              <line
                x1={plotLeft}
                y1={y}
                x2={plotRight}
                y2={y}
                stroke="#EAEEF6"
                strokeDasharray={ratio === 0 ? undefined : '3 4'}
              />
              <text
                x={plotLeft - 8}
                y={y + 3.5}
                fontSize="10"
                fill="#8A94A6"
                textAnchor="end"
              >
                {formatAxisTick(val)}
              </text>
            </g>
          );
        })}

        <line x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} stroke="#EAEEF6" />

        {/* Cột nhóm Q1..Q4 */}
        {items.map((item, idx) => {
          const plannedVal =
            mode === 'CLASSES' ? item.plannedClasses : item.allocatedBudgetVnd;
          const actualVal =
            mode === 'CLASSES' ? item.actualClasses : item.actualCostVnd;

          const plannedH = Math.max(
            2,
            Math.round((Math.max(0, plannedVal) / chartModel.safeMax) * plotHeight)
          );
          const actualH = Math.max(
            2,
            Math.round((Math.max(0, actualVal) / chartModel.safeMax) * plotHeight)
          );

          const centerX = plotLeft + groupSpan * idx + groupSpan / 2;
          const barW = 24;
          const plannedX = centerX - barW - 3;
          const actualX = centerX + 3;
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={item.quarter}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {isHovered ? (
                <rect
                  x={centerX - groupSpan / 2 + 6}
                  y={plotTop - 6}
                  width={Math.max(40, groupSpan - 12)}
                  height={plotHeight + 10}
                  rx="8"
                  fill="#E9EFF8"
                  opacity="0.45"
                />
              ) : null}

              <rect
                x={plannedX}
                y={plotBottom - plannedH}
                width={barW}
                height={plannedH}
                rx="4"
                fill="#CDD5E4"
              />
              <rect
                x={actualX}
                y={plotBottom - actualH}
                width={barW}
                height={actualH}
                rx="4"
                fill={mode === 'CLASSES' ? '#1c498c' : '#D99A2B'}
              />

              {/* Tỷ lệ hoàn thành trên đỉnh cột thực hiện */}
              <text
                x={actualX + barW / 2}
                y={Math.max(14, plotBottom - actualH - 6)}
                fontSize="9.5"
                fontWeight="700"
                fill={mode === 'CLASSES' ? '#1c498c' : '#B4791A'}
                textAnchor="middle"
              >
                {formatPercentVN(item.executionRatePct, 0)}
              </text>

              <text
                x={centerX}
                y={plotBottom + 18}
                fontSize="11"
                fontWeight="600"
                fill="#1A2233"
                textAnchor="middle"
              >
                {item.label || PLAN_QUARTER_LABELS_VN[item.quarter] || item.quarter}
              </text>
              <text
                x={centerX}
                y={plotBottom + 31}
                fontSize="9.5"
                fill="#5A6579"
                textAnchor="middle"
              >
                {formatNumberVN(item.actualLearners, 0)} HV
              </text>
            </g>
          );
        })}
      </svg>

      {/* Dải tóm tắt chi tiết Quý đang trỏ chuột hoặc tổng kết 4 Quý */}
      <div className="grid grid-cols-2 gap-2.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12px] sm:grid-cols-4">
        {activeItem ? (
          <>
            <div>
              <span className="text-vbs-muted">Kỳ đang chọn:</span>{' '}
              <strong className="text-brand">
                {activeItem.label || PLAN_QUARTER_LABELS_VN[activeItem.quarter]}
              </strong>
            </div>
            <div>
              <span className="text-vbs-muted">Số lớp:</span>{' '}
              <strong className="vbs-tabular text-vbs-text">
                {formatNumberVN(activeItem.actualClasses, 0)} /{' '}
                {formatNumberVN(activeItem.plannedClasses, 0)} lớp
              </strong>
            </div>
            <div>
              <span className="text-vbs-muted">Ngân sách:</span>{' '}
              <strong className="vbs-tabular text-vbs-text">
                {formatCompactVnd(activeItem.actualCostVnd)} /{' '}
                {formatCompactVnd(activeItem.allocatedBudgetVnd)}
              </strong>
            </div>
            <div>
              <span className="text-vbs-muted">Tiến độ Quý:</span>{' '}
              <strong className="vbs-tabular text-success">
                {formatPercentVN(activeItem.executionRatePct, 1)}
              </strong>
            </div>
          </>
        ) : (
          items.map((q) => (
            <div key={q.quarter} className="flex items-center justify-between gap-2">
              <span className="font-semibold text-vbs-text">
                {PLAN_QUARTER_LABELS_VN[q.quarter] ?? q.quarter}:
              </span>
              <span className="vbs-tabular text-vbs-muted">
                {mode === 'CLASSES'
                  ? `${formatNumberVN(q.actualClasses, 0)}/${formatNumberVN(q.plannedClasses, 0)} lớp`
                  : formatCompactVnd(q.actualCostVnd)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
