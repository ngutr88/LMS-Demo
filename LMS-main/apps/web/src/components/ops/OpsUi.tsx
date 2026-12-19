'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  CLASS_STATUS_LABELS_VN,
  COURSE_STATUS_LABELS_VN,
  DELIVERY_MODE_LABELS_VN,
  ENROLLMENT_SOURCE_LABELS_VN,
  ENROLLMENT_STATUS_LABELS_VN,
  MATERIAL_TYPE_LABELS_VN,
  PROGRAM_STATUS_LABELS_VN,
  TRANSCODE_STATUS_LABELS_VN,
  type ClassStatus,
  type CourseStatus,
  type DeliveryMode,
  type EnrollmentSource,
  type EnrollmentStatus,
  type MaterialType,
  type ProgramStatus,
  type TranscodeStatus,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { isLmsApiError } from '@lms/api-client';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

/* ============================================================================
 * Error & Formatting Helpers
 * ========================================================================== */

export function extractOpsError(
  error: unknown,
  fallback = 'Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại.'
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

export function formatFileSizeVN(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${formatNumberVN(bytes, 0)} B`;
  if (bytes < 1024 * 1024) return `${formatNumberVN(bytes / 1024, 1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${formatNumberVN(bytes / (1024 * 1024), 1)} MB`;
  return `${formatNumberVN(bytes / (1024 * 1024 * 1024), 2)} GB`;
}

export function formatDurationVN(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

/* ============================================================================
 * Status Badge Helpers (100% Tiếng Việt chuẩn VBS–TKV)
 * ========================================================================== */

export function getTranscodeBadgeInfo(
  status: TranscodeStatus,
  materialType?: MaterialType
): { label: string; variant: BadgeVariant; animate?: boolean } {
  switch (status) {
    case 'READY':
      return { label: 'Sẵn sàng', variant: 'success' };
    case 'PROCESSING':
      if (materialType === 'VIDEO_HLS') {
        return { label: 'Đang băm HLS', variant: 'warning', animate: true };
      }
      if (materialType === 'SCORM_12' || materialType === 'SCORM_2004') {
        return { label: 'Đang kiểm định SCORM', variant: 'warning', animate: true };
      }
      return { label: 'Đang xử lý', variant: 'warning', animate: true };
    case 'PENDING':
      if (materialType === 'VIDEO_HLS') {
        return { label: 'Chờ băm HLS', variant: 'neutral' };
      }
      if (materialType === 'SCORM_12' || materialType === 'SCORM_2004') {
        return { label: 'Chờ kiểm định SCORM', variant: 'neutral' };
      }
      return { label: TRANSCODE_STATUS_LABELS_VN.PENDING, variant: 'neutral' };
    case 'FAILED':
      return { label: 'Lỗi', variant: 'danger' };
    default:
      return { label: TRANSCODE_STATUS_LABELS_VN[status] ?? status, variant: 'neutral' };
  }
}

export function getMaterialTypeBadgeVariant(type: MaterialType): BadgeVariant {
  switch (type) {
    case 'VIDEO_HLS':
      return 'brand';
    case 'SCORM_12':
    case 'SCORM_2004':
      return 'success';
    case 'PDF':
      return 'danger';
    case 'SLIDE':
      return 'accent';
    case 'ARCHIVE':
    default:
      return 'neutral';
  }
}

export function MaterialTypeBadge({ type }: { type: MaterialType }) {
  return <Badge variant={getMaterialTypeBadgeVariant(type)}>{MATERIAL_TYPE_LABELS_VN[type]}</Badge>;
}

export function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  const variant: BadgeVariant =
    status === 'ACTIVE' ? 'success' : status === 'DRAFT' ? 'warning' : 'neutral';
  return <Badge variant={variant}>{PROGRAM_STATUS_LABELS_VN[status]}</Badge>;
}

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const variant: BadgeVariant =
    status === 'PUBLISHED' ? 'success' : status === 'DRAFT' ? 'warning' : 'neutral';
  return <Badge variant={variant}>{COURSE_STATUS_LABELS_VN[status]}</Badge>;
}

export function DeliveryModeBadge({ mode }: { mode: DeliveryMode }) {
  const variant: BadgeVariant =
    mode === 'ONLINE' ? 'brand' : mode === 'BLENDED' ? 'accent' : 'neutral';
  return <Badge variant={variant}>{DELIVERY_MODE_LABELS_VN[mode]}</Badge>;
}

export function ClassStatusBadge({ status }: { status: ClassStatus }) {
  const variant: BadgeVariant =
    status === 'IN_PROGRESS'
      ? 'brand'
      : status === 'OPEN_ENROLLMENT'
        ? 'warning'
        : status === 'COMPLETED'
          ? 'success'
          : status === 'CANCELLED'
            ? 'danger'
            : 'neutral';
  return <Badge variant={variant}>{CLASS_STATUS_LABELS_VN[status]}</Badge>;
}

export function EnrollmentStatusBadge({ status }: { status: EnrollmentStatus }) {
  const variant: BadgeVariant =
    status === 'ACTIVE'
      ? 'brand'
      : status === 'COMPLETED'
        ? 'success'
        : status === 'PENDING_APPROVAL'
          ? 'warning'
          : status === 'WAITLISTED'
            ? 'accent'
            : status === 'REJECTED' || status === 'DROPPED'
              ? 'danger'
              : 'neutral';
  return <Badge variant={variant}>{ENROLLMENT_STATUS_LABELS_VN[status]}</Badge>;
}

export function EnrollmentSourceLabel({ source }: { source: EnrollmentSource }) {
  return <span className="text-[12px] text-vbs-muted">{ENROLLMENT_SOURCE_LABELS_VN[source]}</span>;
}

/* ============================================================================
 * Breadcrumb, Page Header, KPI Card, Error Banner, Pagination, Access Denied
 * ========================================================================== */

export function OpsBreadcrumb({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav
      aria-label="Đường dẫn điều hướng"
      className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
    >
      <Link href="/ops/dashboard" className="transition-colors hover:text-brand">
        Nghiệp vụ đào tạo
      </Link>
      {items.map((item, idx) => (
        <React.Fragment key={`${item.label}-${idx}`}>
          <span aria-hidden="true" className="text-vbs-faint">
            ›
          </span>
          {item.href ? (
            <Link href={item.href} className="transition-colors hover:text-brand">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-vbs-text">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function OpsPageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[23px] font-bold leading-tight tracking-tight text-vbs-text">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle ? (
          <p className="mt-1 text-[13.5px] leading-relaxed text-vbs-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  );
}

export type OpsKpiTone = 'brand' | 'green' | 'amber' | 'red';

const OPS_KPI_TONE_CLASSES: Record<OpsKpiTone, string> = {
  brand: 'bg-brand-50 text-brand',
  green: 'bg-success-50 text-success',
  amber: 'bg-accent-50 text-[#B4791A]',
  red: 'bg-danger-50 text-danger',
};

export function OpsKpiCard({
  label,
  value,
  subtitle,
  tone = 'brand',
  icon,
  loading = false,
}: {
  label: string;
  value: number | string;
  subtitle: string;
  tone?: OpsKpiTone;
  icon: React.ReactNode;
  loading?: boolean;
}) {
  const formattedValue = typeof value === 'number' ? formatNumberVN(value, 0) : value;
  return (
    <article className="flex min-w-0 items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface px-4 py-3.5 shadow-vbs">
      <div className="min-w-0">
        <span className="block truncate text-[12.5px] font-medium text-vbs-muted">{label}</span>
        {loading ? (
          <div className="mt-1.5 h-7 w-20 animate-pulse rounded-md bg-vbs-border" />
        ) : (
          <strong className="vbs-tabular mt-0.5 block text-[22px] font-bold tracking-tight text-vbs-text">
            {formattedValue}
          </strong>
        )}
        <small className="mt-0.5 block truncate text-[11.5px] text-vbs-faint">{subtitle}</small>
      </div>
      <div
        className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[10px] ${OPS_KPI_TONE_CLASSES[tone]}`}
        aria-hidden="true"
      >
        {icon}
      </div>
    </article>
  );
}

export function OpsErrorBanner({
  error,
  onRetry,
  title = 'Không thể tải dữ liệu từ máy chủ',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const info = extractOpsError(error);
  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-3 rounded-vbs border border-danger/30 bg-danger-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-danger">{title}</p>
          <p className="mt-0.5 break-words text-[13px] text-vbs-text">{info.message}</p>
          {info.code || info.traceId ? (
            <p className="mt-1 font-mono text-[11.5px] text-vbs-muted">
              {info.code ? `Mã lỗi: ${info.code}` : ''}
              {info.code && info.traceId ? ' · ' : ''}
              {info.traceId ? `Trace ID: ${info.traceId}` : ''}
            </p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-vbs-sm border border-danger/30 bg-vbs-surface px-3.5 text-[13px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
        >
          <RefreshCw className="h-4 w-4" />
          Thử lại
        </button>
      ) : null}
    </div>
  );
}

export function OpsPagination({
  page,
  limit,
  totalItems,
  totalPages,
  itemLabel = 'bản ghi',
  onPageChange,
}: {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalItems <= 0) return null;
  const safeTotalPages = Math.max(1, totalPages || Math.ceil(totalItems / limit));
  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(totalItems, page * limit);

  return (
    <footer className="flex flex-col items-center justify-between gap-3 border-t border-vbs-border px-5 py-3.5 sm:flex-row">
      <div className="vbs-tabular text-[13px] text-vbs-muted">
        Hiển thị <strong className="font-semibold text-vbs-text">{formatNumberVN(startItem, 0)}</strong>{' '}
        – <strong className="font-semibold text-vbs-text">{formatNumberVN(endItem, 0)}</strong> trong
        tổng số <strong className="font-semibold text-vbs-text">{formatNumberVN(totalItems, 0)}</strong>{' '}
        {itemLabel}
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
          className="inline-grid h-9 min-w-[36px] place-items-center rounded-[7px] border border-vbs-border bg-vbs-surface px-2 text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="vbs-tabular px-2.5 text-[13px] font-semibold text-vbs-text">
          Trang {formatNumberVN(page, 0)} / {formatNumberVN(safeTotalPages, 0)}
        </span>
        <button
          type="button"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang tiếp theo"
          className="inline-grid h-9 min-w-[36px] place-items-center rounded-[7px] border border-vbs-border bg-vbs-surface px-2 text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </footer>
  );
}

export function OpsAccessDenied({
  title = 'Không đủ quyền truy cập phân hệ này',
  description = 'Vai trò hiện tại không được cấp quyền truy cập chức năng này theo ma trận phân quyền RBAC của VBS–TKV.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="vbs-card mx-auto my-8 max-w-xl p-8 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-danger-50 text-danger">
        <Lock className="h-6 w-6" />
      </div>
      <h2 className="text-[18px] font-bold text-vbs-text">{title}</h2>
      <p className="mt-2 text-[13.5px] leading-relaxed text-vbs-muted">{description}</p>
      <div className="mt-5 flex justify-center">
        <Link href="/ops/dashboard" className="vbs-btn vbs-btn-primary">
          Quay về Tổng quan đào tạo
        </Link>
      </div>
    </div>
  );
}
