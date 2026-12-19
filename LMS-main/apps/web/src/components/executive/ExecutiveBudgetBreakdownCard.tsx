'use client';

import React from 'react';
import { Banknote, Wallet } from 'lucide-react';
import {
  COST_CATEGORY_LABELS_VN,
  type CostCategory,
  type ExecutiveBudgetBreakdownDto,
} from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { formatCompactVnd } from './ExecutiveUi';

const CATEGORY_COLORS: Record<CostCategory, string> = {
  INSTRUCTOR: '#1c498c',
  MATERIAL_EQUIP: '#D99A2B',
  VENUE_OTHER: '#1F9D57',
};

export function ExecutiveBudgetBreakdownCard({
  budget,
  loading = false,
}: {
  budget?: ExecutiveBudgetBreakdownDto | null;
  loading?: boolean;
}) {
  if (loading) {
    return <Skeleton className="h-[290px] w-full" />;
  }

  if (!budget) {
    return (
      <div className="flex h-[240px] items-center justify-center rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 text-center text-[13px] text-vbs-muted">
        Chưa có số liệu phân bổ &amp; quyết toán ngân sách đào tạo năm.
      </div>
    );
  }

  const disbursementWidth = Math.min(100, Math.max(0, budget.disbursementRatePct || 0));

  return (
    <div className="space-y-4">
      {/* Tổng quan Dự toán - Phân bổ - Thực chi - Còn lại */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-vbs-muted">
            <Wallet className="h-3.5 w-3.5 text-brand" />
            Ngân sách năm / Phân bổ
          </div>
          <div className="vbs-tabular mt-1 text-[16px] font-bold text-vbs-text">
            {formatCompactVnd(budget.allocatedBudgetVnd || budget.totalAnnualBudgetVnd)}
          </div>
          <div className="vbs-tabular text-[11px] text-vbs-faint">
            Trần kế hoạch: {formatCompactVnd(budget.totalAnnualBudgetVnd)}
          </div>
        </div>

        <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-vbs-muted">
            <Banknote className="h-3.5 w-3.5 text-accent" />
            Thực chi quyết toán
          </div>
          <div className="vbs-tabular mt-1 text-[16px] font-bold text-brand">
            {formatCompactVnd(budget.actualCostVnd)}
          </div>
          <div className="vbs-tabular text-[11px] text-vbs-faint">
            Còn dư: {formatCompactVnd(budget.remainingBudgetVnd)}
          </div>
        </div>
      </div>

      {/* Thanh tiến độ tỷ lệ giải ngân */}
      <div>
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="font-medium text-vbs-muted">Tỷ lệ giải ngân thực tế</span>
          <strong className="vbs-tabular font-bold text-vbs-text">
            {formatPercentVN(budget.disbursementRatePct, 1)}
          </strong>
        </div>
        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EAEEF6]">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${disbursementWidth}%` }}
          />
        </div>
      </div>

      {/* Cơ cấu theo 3 khoản mục chi phí chuẩn VBS */}
      <div className="space-y-2.5 border-t border-vbs-border pt-3">
        <div className="text-[12px] font-bold uppercase tracking-wider text-vbs-muted">
          Cơ cấu chi phí theo khoản mục
        </div>
        {(budget.byCategory ?? []).length === 0 ? (
          <p className="text-[12.5px] text-vbs-faint">
            Chưa phát sinh chứng từ chi phí theo lớp học trong kỳ.
          </p>
        ) : (
          budget.byCategory.map((cat) => {
            const color = CATEGORY_COLORS[cat.costCategory] ?? '#1c498c';
            const label =
              cat.label ||
              COST_CATEGORY_LABELS_VN[cat.costCategory] ||
              cat.costCategory;
            return (
              <div key={cat.costCategory} className="space-y-1">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="inline-flex items-center gap-2 font-medium text-vbs-text">
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: color }}
                    />
                    {label} ({formatNumberVN(cat.itemCount, 0)} khoản)
                  </span>
                  <span className="vbs-tabular font-semibold text-vbs-text">
                    {formatCompactVnd(cat.amount)} ({formatPercentVN(cat.percentage, 1)})
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAEEF6]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(2, cat.percentage || 0))}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
