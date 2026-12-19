'use client';

import React, { useMemo, useState } from 'react';
import type { ExecutiveMonthlyKpiPointDto } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { formatCompactVnd } from './ExecutiveUi';

type TrendMetric = 'HOURS' | 'LEARNERS';

/**
 * Biểu đồ SVG đường xu hướng KPI đào tạo theo tháng (0 CDN ngoài)
 */
export function MonthlyKpiTrendSvgChart({
  points,
  loading = false,
}: {
  points: ExecutiveMonthlyKpiPointDto[];
  loading?: boolean;
}) {
  const [metric, setMetric] = useState<TrendMetric>('HOURS');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const model = useMemo(() => {
    if (!points || points.length === 0) {
      return { maxVal: 100, coords: [] as Array<{ x: number; y: number; val: number }> };
    }
    const vals = points.map((p) =>
      metric === 'HOURS' ? p.trainingHours : p.completedLearners
    );
    const rawMax = Math.max(...vals, 1);
    const maxVal = rawMax * 1.18;

    const left = 54;
    const right = 532;
    const top = 22;
    const bottom = 172;
    const width = right - left;
    const height = bottom - top;

    const coords = points.map((p, idx) => {
      const val = metric === 'HOURS' ? p.trainingHours : p.completedLearners;
      const x =
        points.length === 1
          ? left + width / 2
          : left + (idx / (points.length - 1)) * width;
      const y = bottom - (Math.max(0, val) / maxVal) * height;
      return { x, y, val };
    });

    return { maxVal, coords };
  }, [points, metric]);

  if (loading) {
    return <Skeleton className="h-[260px] w-full" />;
  }

  if (!points || points.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
        Chưa có chuỗi dữ liệu xu hướng KPI theo tháng trong năm báo cáo.
      </div>
    );
  }

  const polylinePoints = model.coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPoints = [
    `${model.coords[0].x},172`,
    ...model.coords.map((c) => `${c.x},${c.y}`),
    `${model.coords[model.coords.length - 1].x},172`,
  ].join(' ');

  const activePoint =
    hoveredIdx !== null
      ? points[hoveredIdx] ?? null
      : points[points.length - 1] ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chọn chỉ số xu hướng KPI theo tháng"
          className="inline-flex rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-0.5"
        >
          <button
            type="button"
            onClick={() => setMetric('HOURS')}
            className={cn(
              'rounded-[7px] px-3 py-1 text-[12px] font-semibold transition-colors',
              metric === 'HOURS'
                ? 'bg-white text-brand shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            )}
          >
            Tổng giờ đào tạo / tháng
          </button>
          <button
            type="button"
            onClick={() => setMetric('LEARNERS')}
            className={cn(
              'rounded-[7px] px-3 py-1 text-[12px] font-semibold transition-colors',
              metric === 'LEARNERS'
                ? 'bg-white text-brand shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            )}
          >
            Học viên hoàn thành / tháng
          </button>
        </div>

        <span className="text-[12px] text-vbs-muted">
          Đơn vị: <strong>{metric === 'HOURS' ? 'Giờ học tích lũy' : 'Lượt học viên đạt'}</strong>
        </span>
      </div>

      <svg
        viewBox="0 0 560 205"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Biểu đồ xu hướng chỉ số KPI đào tạo theo tháng"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = 172 - ratio * 150;
          const val = ratio * model.maxVal;
          return (
            <g key={ratio}>
              <line
                x1="54"
                y1={y}
                x2="536"
                y2={y}
                stroke="#EAEEF6"
                strokeDasharray={ratio === 0 ? undefined : '3 4'}
              />
              <text
                x="46"
                y={y + 3.5}
                fontSize="10"
                fill="#8A94A6"
                textAnchor="end"
              >
                {formatNumberVN(Math.round(val), 0)}
              </text>
            </g>
          );
        })}

        {/* Vùng tô mờ dưới đường xu hướng */}
        <polygon points={areaPoints} fill="#1c498c" opacity="0.08" />

        {/* Đường xu hướng chính */}
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#1c498c"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {model.coords.map((coord, idx) => {
          const pt = points[idx];
          const isLast = idx === points.length - 1;
          const isActive = hoveredIdx === idx || (hoveredIdx === null && isLast);
          return (
            <g
              key={pt.period}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={coord.x}
                cy={coord.y}
                r={isActive ? 5.5 : 3.8}
                fill={isActive ? '#D99A2B' : '#1c498c'}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <text
                x={coord.x}
                y="191"
                fontSize="10"
                fill={isActive ? '#1c498c' : '#5A6579'}
                fontWeight={isActive ? '700' : '500'}
                textAnchor="middle"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {activePoint ? (
        <div className="grid grid-cols-2 gap-2.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12px] sm:grid-cols-5">
          <div>
            <span className="text-vbs-muted">Kỳ:</span>{' '}
            <strong className="text-brand">{activePoint.label}</strong>
          </div>
          <div>
            <span className="text-vbs-muted">Giờ học:</span>{' '}
            <strong className="vbs-tabular text-vbs-text">
              {formatNumberVN(activePoint.trainingHours, 1)}h
            </strong>
          </div>
          <div>
            <span className="text-vbs-muted">HV hoàn thành:</span>{' '}
            <strong className="vbs-tabular text-vbs-text">
              {formatNumberVN(activePoint.completedLearners, 0)}
            </strong>
          </div>
          <div>
            <span className="text-vbs-muted">Chứng chỉ:</span>{' '}
            <strong className="vbs-tabular text-success">
              {formatNumberVN(activePoint.certificatesIssued, 0)}
            </strong>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <span className="text-vbs-muted">Thực chi:</span>{' '}
            <strong className="vbs-tabular text-vbs-text">
              {formatCompactVnd(activePoint.actualCostVnd)}
            </strong>
          </div>
        </div>
      ) : null}
    </div>
  );
}
