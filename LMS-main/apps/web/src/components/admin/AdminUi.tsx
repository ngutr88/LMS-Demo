'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
  SearchX,
  X,
  XCircle,
} from 'lucide-react';
import { formatNumberVN } from '@lms/design-tokens';
import { isLmsApiError } from '@lms/api-client';
import type { OrganizationTreeNodeDto } from '@lms/shared-types';

/* ============================================================================
 * Avatar & Organization Tree Helpers
 * ========================================================================== */

const AVATAR_PALETTE = [
  '#1c498c',
  '#2156A3',
  '#1F9D57',
  '#B4791A',
  '#2D65B5',
  '#0F766E',
  '#4353B5',
  '#9A6710',
] as const;

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export interface FlattenedOrgOption {
  id: string;
  code: string;
  name: string;
  level: number;
  materializedPath: string;
  parentId: string | null;
  indentLabel: string;
}

export function flattenOrganizationTree(
  nodes: OrganizationTreeNodeDto[] | undefined | null
): FlattenedOrgOption[] {
  if (!nodes || nodes.length === 0) return [];
  const result: FlattenedOrgOption[] = [];

  const walk = (items: OrganizationTreeNodeDto[], depth: number) => {
    for (const node of items) {
      const prefix = depth === 0 ? '' : `${'\u00A0\u00A0'.repeat(Math.max(0, depth - 1))}└ `;
      result.push({
        id: node.id,
        code: node.code,
        name: node.name,
        level: node.level,
        materializedPath: node.materializedPath,
        parentId: node.parentId,
        indentLabel: `${prefix}${node.name} (${node.code})`,
      });
      if (node.children && node.children.length > 0) {
        walk(node.children, depth + 1);
      }
    }
  };

  walk(nodes, 0);
  return result;
}

export function countOrganizationTreeNodes(
  nodes: OrganizationTreeNodeDto[] | undefined | null
): { total: number; level1: number; level2: number; level3Plus: number } {
  const flat = flattenOrganizationTree(nodes);
  let level1 = 0;
  let level2 = 0;
  let level3Plus = 0;
  for (const item of flat) {
    if (item.level <= 1) level1 += 1;
    else if (item.level === 2) level2 += 1;
    else level3Plus += 1;
  }
  return {
    total: flat.length,
    level1,
    level2,
    level3Plus,
  };
}

export function extractErrorMessage(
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

/* ============================================================================
 * Self-Contained Toast Hook & Viewport for Admin Screens
 * ========================================================================== */

export type AdminToastTone = 'success' | 'error' | 'warning' | 'info';

export interface AdminToastItem {
  id: number;
  tone: AdminToastTone;
  title: string;
  description?: string;
}

export function useAdminToast() {
  const [toasts, setToasts] = useState<AdminToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: AdminToastTone, title: string, description?: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  return {
    toasts,
    pushToast,
    dismissToast,
  };
}

export function AdminToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: AdminToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-[90] flex w-[min(420px,calc(100vw-24px))] flex-col gap-2.5 pointer-events-none"
      role="region"
      aria-label="Thông báo hệ thống"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const toneStyles: Record<
          AdminToastTone,
          { border: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
        > = {
          success: {
            border: 'border-success/30 bg-vbs-surface',
            iconColor: 'text-success',
            Icon: CheckCircle2,
          },
          error: {
            border: 'border-danger/35 bg-vbs-surface',
            iconColor: 'text-danger',
            Icon: XCircle,
          },
          warning: {
            border: 'border-warning/40 bg-vbs-surface',
            iconColor: 'text-warning',
            Icon: AlertTriangle,
          },
          info: {
            border: 'border-brand/30 bg-vbs-surface',
            iconColor: 'text-brand',
            Icon: Info,
          },
        };

        const cfg = toneStyles[toast.tone];
        const IconComp = cfg.Icon;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-vbs border px-4 py-3 shadow-vbs-lg transition-all duration-200 ${cfg.border}`}
          >
            <IconComp className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-vbs-text leading-snug">
                {toast.title}
              </p>
              {toast.description ? (
                <p className="mt-0.5 text-[12.5px] text-vbs-muted leading-relaxed">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-vbs-faint hover:bg-vbs-surface2 hover:text-vbs-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              aria-label="Đóng thông báo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * Breadcrumb & Page Header
 * ========================================================================== */

export function AdminBreadcrumb({ current }: { current: string }) {
  return (
    <nav
      aria-label="Đường dẫn điều hướng"
      className="mb-3 flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
    >
      <Link
        href="/admin/users"
        className="transition-colors hover:text-brand focus-visible:outline-none focus-visible:underline"
      >
        Trang chủ
      </Link>
      <span aria-hidden="true" className="text-vbs-faint">
        ›
      </span>
      <Link
        href="/admin/users"
        className="transition-colors hover:text-brand focus-visible:outline-none focus-visible:underline"
      >
        Quản trị hệ thống
      </Link>
      <span aria-hidden="true" className="text-vbs-faint">
        ›
      </span>
      <span className="font-semibold text-vbs-text">{current}</span>
    </nav>
  );
}

export function AdminPageHeader({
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
          <h1 className="text-[23px] font-bold tracking-tight text-vbs-text leading-tight">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle ? (
          <p className="mt-1 text-[13.5px] text-vbs-muted leading-relaxed">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      ) : null}
    </header>
  );
}

/* ============================================================================
 * KPI Summary Cards & Skeletons
 * ========================================================================== */

export type KpiTone = 'brand' | 'green' | 'amber' | 'red';

const KPI_TONE_CLASSES: Record<KpiTone, string> = {
  brand: 'bg-brand-50 text-brand',
  green: 'bg-success-50 text-success',
  amber: 'bg-accent-50 text-[#B4791A]',
  red: 'bg-danger-50 text-danger',
};

export function AdminKpiCard({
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
  tone?: KpiTone;
  icon: React.ReactNode;
  loading?: boolean;
}) {
  const formattedValue =
    typeof value === 'number' ? formatNumberVN(value, 0) : value;

  return (
    <article className="flex min-w-0 items-center justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface px-4 py-3.5 shadow-vbs">
      <div className="min-w-0">
        <span className="block truncate text-[12.5px] font-medium text-vbs-muted">
          {label}
        </span>
        {loading ? (
          <div className="mt-1.5 h-7 w-24 animate-pulse rounded-md bg-vbs-border" />
        ) : (
          <strong className="mt-0.5 block text-[22px] font-bold tracking-tight text-vbs-text tabular-nums">
            {formattedValue}
          </strong>
        )}
        <small className="mt-0.5 block truncate text-[11.5px] text-vbs-faint">
          {subtitle}
        </small>
      </div>
      <div
        className={`grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[10px] ${KPI_TONE_CLASSES[tone]}`}
        aria-hidden="true"
      >
        {icon}
      </div>
    </article>
  );
}

/* ============================================================================
 * Error Banner, Empty State & Table Skeleton
 * ========================================================================== */

export function AdminErrorBanner({
  error,
  onRetry,
  title = 'Không thể tải dữ liệu từ máy chủ',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const info = extractErrorMessage(error);

  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-3 rounded-vbs border border-danger/30 bg-danger-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3 min-w-0">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-danger">{title}</p>
          <p className="mt-0.5 text-[13px] text-vbs-text break-words">{info.message}</p>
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
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-vbs-sm border border-danger/30 bg-vbs-surface px-3.5 text-[13px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
        >
          <RefreshCw className="h-4 w-4" />
          Thử lại
        </button>
      ) : null}
    </div>
  );
}

export function AdminEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <div
        className="mx-auto mb-3.5 grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand"
        aria-hidden="true"
      >
        {icon ?? <SearchX className="h-6 w-6" />}
      </div>
      <h3 className="text-[15.5px] font-bold text-vbs-text">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-[13px] text-vbs-muted leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function AdminTableSkeleton({
  columns = 7,
  rows = 6,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <tbody aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx} className="border-b border-vbs-border last:border-b-0">
          {Array.from({ length: columns }).map((__, colIdx) => (
            <td key={colIdx} className="px-3.5 py-3.5">
              <div
                className={`h-4 animate-pulse rounded bg-vbs-border/80 ${
                  colIdx === 1 ? 'w-36' : colIdx === 0 ? 'w-8' : 'w-24'
                }`}
              />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

/* ============================================================================
 * Pagination Footer (matching NguoiDung.png & NhatKy.png)
 * ========================================================================== */

export function AdminPagination({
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

  const buildPages = (): Array<number | 'ellipsis'> => {
    if (safeTotalPages <= 7) {
      return Array.from({ length: safeTotalPages }, (_, i) => i + 1);
    }
    const items: Array<number | 'ellipsis'> = [1];
    if (page > 3) items.push('ellipsis');
    const start = Math.max(2, page - 1);
    const end = Math.min(safeTotalPages - 1, page + 1);
    for (let p = start; p <= end; p += 1) {
      items.push(p);
    }
    if (page < safeTotalPages - 2) items.push('ellipsis');
    items.push(safeTotalPages);
    return items;
  };

  const pageItems = buildPages();

  return (
    <footer className="flex flex-col items-center justify-between gap-3 border-t border-vbs-border px-5 py-3.5 sm:flex-row">
      <div className="text-[13px] text-vbs-muted tabular-nums">
        Hiển thị <strong className="font-semibold text-vbs-text">{formatNumberVN(startItem, 0)}</strong> –{' '}
        <strong className="font-semibold text-vbs-text">{formatNumberVN(endItem, 0)}</strong> trong tổng số{' '}
        <strong className="font-semibold text-vbs-text">{formatNumberVN(totalItems, 0)}</strong> {itemLabel}
      </div>

      <nav className="flex items-center gap-1.5" aria-label={`Phân trang ${itemLabel}`}>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
          className="inline-grid h-9 min-w-[36px] place-items-center rounded-[7px] border border-vbs-border bg-vbs-surface px-2 text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand disabled:cursor-not-allowed disabled:bg-vbs-surface2 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {pageItems.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`el-${idx}`}
              className="px-1.5 text-[13px] font-semibold text-vbs-faint"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? 'page' : undefined}
              className={`inline-grid h-9 min-w-[36px] place-items-center rounded-[7px] border px-2.5 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                item === page
                  ? 'border-brand bg-brand text-white'
                  : 'border-vbs-border bg-vbs-surface text-vbs-text hover:border-brand hover:bg-brand-50 hover:text-brand'
              }`}
            >
              {formatNumberVN(item, 0)}
            </button>
          )
        )}

        <button
          type="button"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang tiếp theo"
          className="inline-grid h-9 min-w-[36px] place-items-center rounded-[7px] border border-vbs-border bg-vbs-surface px-2 text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand disabled:cursor-not-allowed disabled:bg-vbs-surface2 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </nav>
    </footer>
  );
}

/* ============================================================================
 * Accessible Modal & Confirmation Dialog
 * ========================================================================== */

export function AdminModal({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0F1C33]/45 p-3 sm:p-5 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`flex max-h-[90vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-[14px] border border-vbs-border bg-vbs-surface shadow-vbs-lg`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-vbs-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-vbs-text leading-snug">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-[12.5px] text-vbs-muted">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-vbs-muted transition-colors hover:bg-vbs-surface2 hover:text-vbs-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-vbs-border bg-vbs-surface2 px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AdminConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận thực hiện',
  cancelLabel = 'Hủy bỏ',
  tone = 'brand',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'brand' | 'danger' | 'warning';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const btnTone =
    tone === 'danger'
      ? 'bg-danger hover:bg-[#b93737] focus-visible:ring-danger/40'
      : tone === 'warning'
        ? 'bg-accent hover:bg-[#c0851f] focus-visible:ring-accent/40'
        : 'bg-brand hover:bg-brand-700 focus-visible:ring-brand/40';

  return (
    <AdminModal
      open={open}
      title={title}
      maxWidthClass="max-w-md"
      onClose={() => {
        if (!loading) onCancel();
      }}
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="inline-flex h-10 items-center justify-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-4 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm px-4 text-[13.5px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60 ${btnTone}`}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-[13.5px] text-vbs-muted leading-relaxed">{description}</div>
    </AdminModal>
  );
}
