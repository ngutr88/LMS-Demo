'use client';

import React from 'react';
import type { ReportUnitSummaryItemDto } from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { formatCompactVnd } from './ExecutiveUi';

export type UnitChartMetric = 'COMPLETION_RATE' | 'LEARNERS' | 'CERTIFICATES' | 'COST';

/**
 * Biểu đồ SVG thanh ngang đối sánh Top Đơn vị thành viên TKV (0 CDN ngoài, chuẩn prototype ld/bao-cao-don-vi.html)
 */
export function UnitComparisonHorizontalChart({
  units,
  metric,
  loading = false,
}: {
  units: ReportUnitSummaryItemDto[];
  metric: UnitChartMetric;
  loading?: boolean;
}) {
  if (loading) {
    return <Skeleton className="h-[260px] w-full" />;
  }

  const topUnits = units.slice(0, 8);
  if (topUnits.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
        Không có đơn vị thành viên khớp điều kiện lọc để vẽ biểu đồ đối sánh.
      </div>
    );
  }

  const getValue = (u: ReportUnitSummaryItemDto): number => {
    if (metric === 'COMPLETION_RATE') return u.completionRatePct || 0;
    if (metric === 'CERTIFICATES') return u.certificatesIssued || 0;
    if (metric === 'COST') return u.estimatedCostVnd || 0;
    return u.totalEnrollments || u.totalLearners || 0;
  };

  const formatValue = (u: ReportUnitSummaryItemDto): string => {
    if (metric === 'COMPLETION_RATE') return formatPercentVN(u.completionRatePct, 1);
    if (metric === 'CERTIFICATES') return `${formatNumberVN(u.certificatesIssued, 0)} CC`;
    if (metric === 'COST') return formatCompactVnd(u.estimatedCostVnd ?? 0);
    return `${formatNumberVN(u.totalEnrollments || u.totalLearners, 0)} HV`;
  };

  const maxValue = Math.max(
    metric === 'COMPLETION_RATE' ? 100 : 1,
    ...topUnits.map((u) => getValue(u))
  );

  const rowHeight = 32;
  const topPad = 16;
  const svgHeight = topPad + topUnits.length * rowHeight + 12;
  const labelRightX = 188;
  const barStartX = 196;
  const maxBarWidth = 310;

  return (
    <svg
      viewBox={`0 0 600 ${svgHeight}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label="Biểu đồ thanh ngang đối sánh kết quả đào tạo giữa các đơn vị thành viên TKV"
    >
      <line
        x1={barStartX}
        y1={topPad - 6}
        x2={barStartX}
        y2={svgHeight - 8}
        stroke="#E4E9F2"
      />

      {topUnits.map((unit, idx) => {
        const y = topPad + idx * rowHeight;
        const val = getValue(unit);
        const width = Math.max(4, Math.round((Math.max(0, val) / maxValue) * maxBarWidth));
        const shortName =
          unit.orgName.length > 28 ? `${unit.orgName.slice(0, 27)}…` : unit.orgName;
        const fill =
          idx === 0
            ? '#1c498c'
            : idx < 3
              ? '#2563B0'
              : unit.completionRatePct < 65
                ? '#D99A2B'
                : '#2D65B5';

        return (
          <g key={unit.orgId}>
            <text
              x={labelRightX}
              y={y + 13}
              fontSize="11"
              fontWeight={idx < 3 ? '700' : '500'}
              fill="#1A2233"
              textAnchor="end"
            >
              {shortName}
            </text>
            <rect
              x={barStartX}
              y={y}
              width={width}
              height="18"
              rx="4"
              fill={fill}
            />
            <text
              x={barStartX + width + 8}
              y={y + 13}
              fontSize="11"
              fontWeight="700"
              fill="#1A2233"
            >
              {formatValue(unit)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
