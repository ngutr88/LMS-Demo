'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Calendar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  PLAN_QUARTER_LABELS_VN,
  PLAN_QUARTERS,
  ROLE_LABELS_VN,
  type DataScope,
  type PlanQuarter,
  type RoleCode,
} from '@lms/shared-types';
import {
  formatCurrencyVN,
  formatDateTimeVN,
  formatNumberVN,
} from '@lms/design-tokens';
import { isLmsApiError } from '@lms/api-client';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

/**
 * Định dạng tiền tệ VNĐ rút gọn dễ đọc trên thẻ KPI Lãnh đạo (ví dụ: 4,20 tỷ ₫ · 720,5 tr ₫)
 */
export function formatCompactVnd(
  amount: number | null | undefined,
  fallback = '0 ₫'
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return fallback;
  }
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${formatNumberVN(abs / 1_000_000_000, 2)} tỷ ₫`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${formatNumberVN(abs / 1_000_000, 1)} tr ₫`;
  }
  return formatCurrencyVN(amount, fallback);
}

export function extractExecutiveError(
  error: unknown,
  fallback = 'Không thể kết nối máy chủ báo cáo điều hành. Vui lòng thử lại.'
): { message: string; code?: string; traceId?: string } {
  if (isLmsApiError(error)) {
    return {
      message: error.message || fallback,
      code: String(error.code),
      traceId: error.traceId,
    };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message };
  }
  return { message: fallback };
}

export function ExecutiveAccessDenied() {
  return (
    <div className="vbs-card mx-auto my-8 max-w-xl p-8 text-center">
      <div className="mx-auto mb-3.5 grid h-13 w-13 place-items-center rounded-full bg-danger-50 text-danger">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-[18px] font-bold text-vbs-text">
        Không có quyền truy cập Không gian Báo cáo Lãnh đạo
      </h1>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-vbs-muted">
        Phân hệ điều hành chiến lược, phân tích KPI/ROI và đối sánh 42+ đơn vị thành viên TKV yêu cầu quyền Xem báo cáo (<strong>REPORT_VIEW</strong>).
      </p>
      <div className="mt-5 flex justify-center">
        <Link href="/learner/dashboard" className="vbs-btn vbs-btn-primary">
          Quay về Trang chủ
        </Link>
      </div>
    </div>
  );
}

export function ExecutiveErrorBanner({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const info = extractExecutiveError(error);
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-vbs border border-danger/35 bg-danger-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div>
          <p className="text-[13.5px] font-bold text-danger">
            Không thể tải số liệu báo cáo Lãnh đạo
          </p>
          <p className="mt-0.5 text-[13px] text-vbs-text">{info.message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="vbs-btn vbs-btn-secondary shrink-0 border-danger/35 text-danger"
        >
          <RefreshCw className="h-4 w-4" />
          Thử tải lại
        </button>
      ) : null}
    </div>
  );
}

export function ExecutiveSessionStrip({
  activeRole,
  reportScope,
  orgName,
  orgPath,
  generatedAt,
}: {
  activeRole: RoleCode;
  reportScope: DataScope;
  orgName: string;
  orgPath: string;
  generatedAt?: string | null;
}) {
  return (
    <div className="vbs-card border-l-4 border-l-accent p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-vbs-text">
            <ShieldCheck className="h-4 w-4 text-brand" />
            Phiên điều hành:
          </span>
          <Badge variant="brand">{ROLE_LABELS_VN[activeRole]}</Badge>
          <DataScopeBadge scope={reportScope} showLabel />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-vbs-muted">
          <span>
            Đơn vị quan sát: <strong>{orgName}</strong> (
            <code className="font-bold text-brand">{orgPath}</code>)
          </span>
          {generatedAt ? (
            <span className="vbs-tabular text-[12px] text-vbs-faint">
              · Tổng hợp lúc {formatDateTimeVN(generatedAt)}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface ExecutiveUnitOption {
  orgId: string;
  label: string;
}

export function ExecutiveFilterToolbar({
  year,
  onYearChange,
  quarter,
  onQuarterChange,
  orgId,
  onOrgIdChange,
  unitOptions,
  isRefreshing = false,
  onRefresh,
  rightSlot,
}: {
  year: number;
  onYearChange: (year: number) => void;
  quarter: '' | PlanQuarter;
  onQuarterChange: (quarter: '' | PlanQuarter) => void;
  orgId: string;
  onOrgIdChange: (orgId: string) => void;
  unitOptions: ExecutiveUnitOption[];
  isRefreshing?: boolean;
  onRefresh: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="vbs-card p-3.5 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chọn Năm kế hoạch */}
          <div className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-brand" />
            <label htmlFor="exec-year-select" className="text-[12.5px] font-semibold text-vbs-muted">
              Năm:
            </label>
            <select
              id="exec-year-select"
              value={year}
              onChange={(e) => onYearChange(Number(e.target.value))}
              className="vbs-input h-9 w-28 py-1 text-[13px] font-semibold"
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
          </div>

          {/* Chọn Quý */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="exec-quarter-select" className="text-[12.5px] font-semibold text-vbs-muted">
              Kỳ:
            </label>
            <select
              id="exec-quarter-select"
              value={quarter}
              onChange={(e) => onQuarterChange(e.target.value as '' | PlanQuarter)}
              className="vbs-input h-9 w-36 py-1 text-[13px] font-semibold"
            >
              <option value="">Cả năm {year}</option>
              {PLAN_QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {PLAN_QUARTER_LABELS_VN[q]} / {year}
                </option>
              ))}
            </select>
          </div>

          {/* Lọc theo Đơn vị thành viên trong phạm vi Data Scope */}
          <div className="flex items-center gap-1.5">
            <Building2 className="h-4 w-4 text-vbs-muted" />
            <label htmlFor="exec-org-select" className="text-[12.5px] font-semibold text-vbs-muted">
              Đơn vị:
            </label>
            <select
              id="exec-org-select"
              value={orgId}
              onChange={(e) => onOrgIdChange(e.target.value)}
              className="vbs-input h-9 min-w-[210px] max-w-[300px] py-1 text-[13px]"
            >
              <option value="">Toàn phạm vi quản lý</option>
              {unitOptions.map((u) => (
                <option key={u.orgId} value={u.orgId}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 text-[12.5px]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            Cập nhật số liệu
          </button>
          {rightSlot}
        </div>
      </div>
    </div>
  );
}
