'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { ExecutiveSafetyAlertUnitDto } from '@lms/shared-types';
import { formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';

const SEVERITY_META: Record<
  ExecutiveSafetyAlertUnitDto['severity'],
  { label: string; variant: BadgeVariant }
> = {
  CRITICAL: { label: 'Khẩn cấp', variant: 'danger' },
  WARNING: { label: 'Cần đôn đốc', variant: 'warning' },
  NORMAL: { label: 'Đạt chuẩn', variant: 'success' },
};

export function SafetyComplianceAlertTable({
  alerts,
  loading = false,
}: {
  alerts: ExecutiveSafetyAlertUnitDto[];
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-2.5">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (!alerts || alerts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-vbs-sm border border-vbs-border bg-success-50/45 px-6 py-8 text-center">
        <CheckCircle2 className="mb-2 h-7 w-7 text-success" />
        <p className="text-[14px] font-bold text-vbs-text">
          100% đơn vị trong phạm vi đạt tiến độ huấn luyện ATLĐ bắt buộc
        </p>
        <p className="mt-1 text-[12.5px] text-vbs-muted">
          Không có đơn vị nào quá hạn sát hạch hoặc tồn đọng chứng chỉ An toàn lao động sắp hết hiệu lực.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-vbs border border-vbs-border">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
            <th className="px-3.5 py-2.5">Đơn vị thành viên TKV</th>
            <th className="px-3 py-2.5 text-center">Mức cảnh báo</th>
            <th className="px-3 py-2.5 text-right">Hoàn thành / Giao</th>
            <th className="px-3 py-2.5 text-right">Quá hạn</th>
            <th className="px-3 py-2.5 text-right">CC sắp hết hạn</th>
            <th className="px-3.5 py-2.5">Tỷ lệ tuân thủ ATLĐ</th>
            <th className="px-3.5 py-2.5">Khuyến nghị điều hành</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-vbs-border bg-vbs-surface">
          {alerts.map((unit) => {
            const meta = SEVERITY_META[unit.severity] ?? SEVERITY_META.WARNING;
            const pct = Math.min(100, Math.max(0, unit.complianceRatePct || 0));

            return (
              <tr
                key={unit.orgId}
                className={cn(
                  'transition-colors hover:bg-brand-50/35',
                  unit.severity === 'CRITICAL' && 'bg-danger-50/25'
                )}
              >
                <td className="px-3.5 py-3">
                  <div className="font-bold text-vbs-text">{unit.orgName}</div>
                  <div className="font-mono text-[11.5px] text-brand">{unit.orgCode}</div>
                </td>

                <td className="px-3 py-3 text-center">
                  <Badge variant={meta.variant}>
                    {unit.severity === 'CRITICAL' ? (
                      <ShieldAlert className="h-3 w-3" />
                    ) : unit.severity === 'WARNING' ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : null}
                    {meta.label}
                  </Badge>
                </td>

                <td className="vbs-tabular px-3 py-3 text-right font-semibold text-vbs-text">
                  {formatNumberVN(unit.mandatoryCompletedCount, 0)} /{' '}
                  {formatNumberVN(unit.mandatoryAssignedCount, 0)}
                </td>

                <td className="vbs-tabular px-3 py-3 text-right">
                  <span
                    className={cn(
                      'font-bold',
                      unit.overdueCount > 0 ? 'text-danger' : 'text-vbs-muted'
                    )}
                  >
                    {formatNumberVN(unit.overdueCount, 0)}
                  </span>
                </td>

                <td className="vbs-tabular px-3 py-3 text-right">
                  <span
                    className={cn(
                      'font-bold',
                      unit.expiringCertificatesCount > 0
                        ? 'text-[#B4791A]'
                        : 'text-vbs-muted'
                    )}
                  >
                    {formatNumberVN(unit.expiringCertificatesCount, 0)}
                  </span>
                </td>

                <td className="px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-20 overflow-hidden rounded-full bg-[#EAEEF6]">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          unit.severity === 'CRITICAL'
                            ? 'bg-danger'
                            : unit.severity === 'WARNING'
                              ? 'bg-accent'
                              : 'bg-success'
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="vbs-tabular font-bold text-vbs-text">
                      {formatPercentVN(unit.complianceRatePct, 1)}
                    </span>
                  </div>
                </td>

                <td className="max-w-[290px] px-3.5 py-3 text-[12px] text-vbs-muted">
                  {unit.alertMessageVn}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
