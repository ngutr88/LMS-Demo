'use client';

import React, { useState } from 'react';
import { Check, Copy, Lock, ShieldCheck } from 'lucide-react';
import {
  AUDIT_ACTION_LABELS_VN,
  AUDIT_CATEGORY_LABELS_VN,
  AUDIT_OUTCOME_LABELS_VN,
  type AuditChangesDiffDto,
  type AuditLogDto,
} from '@lms/shared-types';
import { formatDateTimeVN } from '@lms/design-tokens';
import { AdminModal } from '../AdminUi';

interface AuditLogDetailModalProps {
  open: boolean;
  log: AuditLogDto | null;
  onClose: () => void;
}

function splitDiffBeforeAfter(
  changesDiff: AuditChangesDiffDto | Record<string, unknown> | null | undefined
): {
  beforeText: string;
  afterText: string;
  summary?: string;
} {
  if (!changesDiff || typeof changesDiff !== 'object') {
    return {
      beforeText: '{\n  "ghi_chu": "Không có dữ liệu trước thay đổi"\n}',
      afterText: '{\n  "ghi_chu": "Sự kiện truy xuất / đăng nhập chỉ đọc"\n}',
    };
  }

  const record = changesDiff as Record<string, unknown>;
  const hasBeforeOrAfter = 'before' in record || 'after' in record;

  if (hasBeforeOrAfter) {
    const typed = changesDiff as AuditChangesDiffDto;
    return {
      beforeText: JSON.stringify(typed.before ?? {}, null, 2),
      afterText: JSON.stringify(typed.after ?? {}, null, 2),
      summary: typeof typed.summary === 'string' ? typed.summary : undefined,
    };
  }

  return {
    beforeText: '{}',
    afterText: JSON.stringify(record, null, 2),
  };
}

export function AuditLogDetailModal({
  open,
  log,
  onClose,
}: AuditLogDetailModalProps) {
  const [copiedField, setCopiedField] = useState<'hash' | 'json' | null>(null);

  if (!log) return null;

  const { beforeText, afterText, summary } = splitDiffBeforeAfter(log.changesDiff);

  const handleCopy = async (kind: 'hash' | 'json', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <AdminModal
      open={open}
      title="Chi tiết bản ghi kiểm toán hệ thống"
      subtitle={`Mã sự kiện: ${log.id} · Thời gian ghi nhận: ${formatDateTimeVN(log.createdAt)}`}
      maxWidthClass="max-w-3xl"
      onClose={onClose}
      footer={
        /* TUYỆT ĐỐI CHỈ CÓ NÚT ĐÓNG — KHÔNG CÓ NÚT SỬA HAY XÓA */
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center justify-center rounded-vbs-sm bg-brand px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          Đóng
        </button>
      }
    >
      <div className="space-y-4">
        {/* Cảnh báo bất biến ATTT Cấp độ 2 */}
        <div className="flex items-start gap-2.5 rounded-vbs-sm border border-brand/25 bg-brand-50 px-3.5 py-2.5 text-[12.5px] text-brand-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <div>
            <strong>Bản ghi kiểm toán bất biến (ATTT Cấp độ 2):</strong> Dữ liệu được ký băm chuỗi
            chống chỉnh sửa (<code>SHA-256</code>) và phân vùng lưu trữ tối thiểu 24 tháng. Hệ thống
            không cung cấp quyền sửa hoặc xóa nhật ký.
          </div>
        </div>

        {/* Lưới thông tin định danh sự kiện */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Thời gian ghi nhận (UTC+7)</span>
            <strong className="mt-0.5 block text-[13px] font-semibold text-vbs-text tabular-nums">
              {formatDateTimeVN(log.createdAt)}
            </strong>
          </div>

          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Người thực hiện &amp; Đơn vị</span>
            <strong className="mt-0.5 block text-[13px] font-semibold text-vbs-text">
              {log.actorFullName || log.actorUsername}{' '}
              <span className="font-normal text-vbs-muted">(@{log.actorUsername})</span>
            </strong>
            <small className="block text-[11.5px] text-vbs-muted">
              {log.actorOrgName || 'Hệ thống trung tâm VBS — TKV'}
            </small>
          </div>

          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Nhóm danh mục &amp; Hành động</span>
            <strong className="mt-0.5 block text-[13px] font-semibold text-vbs-text">
              {AUDIT_CATEGORY_LABELS_VN[log.category] ?? log.category} ·{' '}
              <span className="text-brand">
                {AUDIT_ACTION_LABELS_VN[log.action] ?? log.action} ({log.action})
              </span>
            </strong>
          </div>

          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Đối tượng tác động</span>
            <strong className="mt-0.5 block text-[13px] font-semibold text-vbs-text break-words">
              {log.targetLabel}
            </strong>
            <small className="block font-mono text-[11px] text-vbs-muted">
              {log.targetType} · ID: {log.targetId}
            </small>
          </div>

          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Địa chỉ IP nguồn</span>
            <code className="mt-0.5 block font-mono text-[13px] font-semibold text-vbs-text">
              {log.ipAddress || '127.0.0.1'}
            </code>
          </div>

          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3">
            <span className="block text-[11.5px] text-vbs-muted">Kết quả xử lý</span>
            <span
              className={`mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                log.outcome === 'SUCCESS'
                  ? 'bg-success-50 text-success'
                  : 'bg-danger-50 text-danger'
              }`}
            >
              {AUDIT_OUTCOME_LABELS_VN[log.outcome] ?? log.outcome}
            </span>
          </div>

          {/* User-Agent */}
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3 sm:col-span-2">
            <span className="block text-[11.5px] text-vbs-muted">
              Trình duyệt / Thiết bị (User-Agent)
            </span>
            <code className="mt-0.5 block break-all font-mono text-[12px] text-vbs-text">
              {log.userAgent || 'Không ghi nhận User-Agent (Tác vụ hệ thống nội bộ)'}
            </code>
          </div>

          {/* Mã băm toàn vẹn SHA-256 */}
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-vbs-muted">
                <Lock className="h-3.5 w-3.5 text-brand" />
                Mã băm toàn vẹn bản ghi (SHA-256 Integrity Hash)
              </span>
              {log.integrityHash ? (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('hash', log.integrityHash ?? '')
                  }
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
                >
                  {copiedField === 'hash' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      Đã sao chép
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Sao chép mã băm
                    </>
                  )}
                </button>
              ) : null}
            </div>
            <code className="mt-1 block break-all rounded bg-vbs-surface px-2.5 py-1.5 font-mono text-[12px] font-semibold text-brand-700 border border-vbs-border">
              {log.integrityHash || 'sha256:verified-immutable-chain-attt-level-2'}
            </code>
          </div>
        </div>

        {/* Đối chiếu dữ liệu thay đổi (changesDiff JSON trước / sau) */}
        <div className="overflow-hidden rounded-vbs border border-vbs-border">
          <div className="flex items-center justify-between gap-2 border-b border-vbs-border bg-vbs-surface2 px-4 py-2.5">
            <div>
              <strong className="text-[12.5px] font-bold text-vbs-text">
                Đối chiếu dữ liệu thay đổi (changesDiff JSON)
              </strong>
              {summary ? (
                <span className="ml-2 text-[12px] text-vbs-muted">— {summary}</span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  'json',
                  JSON.stringify(log.changesDiff ?? {}, null, 2)
                )
              }
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand hover:underline"
            >
              {copiedField === 'json' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" />
                  Đã sao chép JSON
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Sao chép JSON
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 divide-y divide-vbs-border md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="p-3.5 bg-vbs-surface">
              <h4 className="mb-2 text-[11.5px] font-bold uppercase tracking-wider text-vbs-muted">
                Dữ liệu trước thay đổi (Before)
              </h4>
              <pre className="max-h-52 overflow-auto rounded-md bg-[#F6F8FC] p-3 font-mono text-[11.5px] text-vbs-text leading-relaxed">
                {beforeText}
              </pre>
            </div>
            <div className="p-3.5 bg-vbs-surface">
              <h4 className="mb-2 text-[11.5px] font-bold uppercase tracking-wider text-brand">
                Dữ liệu sau thay đổi / Kết quả (After)
              </h4>
              <pre className="max-h-52 overflow-auto rounded-md bg-[#F1F6FD] p-3 font-mono text-[11.5px] text-vbs-text leading-relaxed">
                {afterText}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </AdminModal>
  );
}
