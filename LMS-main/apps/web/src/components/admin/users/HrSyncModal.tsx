'use client';

import React from 'react';
import {
  Building2,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { HrSyncResultDto } from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { AdminModal } from '../AdminUi';

interface HrSyncModalProps {
  open: boolean;
  syncing: boolean;
  lastResult: HrSyncResultDto | null;
  totalOrgsCount: number;
  syncedUsersCount: number;
  onClose: () => void;
  onTriggerSync: () => void;
}

export function HrSyncModal({
  open,
  syncing,
  lastResult,
  totalOrgsCount,
  syncedUsersCount,
  onClose,
  onTriggerSync,
}: HrSyncModalProps) {
  return (
    <AdminModal
      open={open}
      title="Đồng bộ hồ sơ nhân sự & tổ chức HR-TKV"
      subtitle="Kết nối trục tích hợp nhân sự Tập đoàn TKV & Active Directory Domain"
      maxWidthClass="max-w-lg"
      onClose={() => {
        if (!syncing) onClose();
      }}
      footer={
        <>
          <button
            type="button"
            disabled={syncing}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-4 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={onTriggerSync}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Đồng bộ HR-TKV ngay
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13.5px] text-vbs-muted leading-relaxed">
          Tác vụ đồng bộ sẽ đối soát danh mục <strong>42+ đơn vị thành viên TKV</strong>, chức danh
          và cập nhật các trường nhân sự gốc (<em>Mã nhân viên, Họ và tên, Đơn vị, Chức danh</em>)
          ở chế độ khóa chỉ xem <code>hrSynced = true</code>.
        </p>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3 text-center">
            <Building2 className="mx-auto mb-1 h-4 w-4 text-brand" />
            <strong className="block text-[18px] font-bold text-vbs-text tabular-nums">
              {formatNumberVN(totalOrgsCount || 42, 0)}
            </strong>
            <span className="text-[11.5px] text-vbs-muted">Đơn vị trong cây</span>
          </div>
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3 text-center">
            <Users className="mx-auto mb-1 h-4 w-4 text-success" />
            <strong className="block text-[18px] font-bold text-vbs-text tabular-nums">
              {formatNumberVN(syncedUsersCount, 0)}
            </strong>
            <span className="text-[11.5px] text-vbs-muted">Hồ sơ AD / HR-TKV</span>
          </div>
          <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3 text-center">
            <ShieldCheck className="mx-auto mb-1 h-4 w-4 text-accent" />
            <strong className="block text-[15px] font-bold text-vbs-text">ATTT Cấp 2</strong>
            <span className="text-[11.5px] text-vbs-muted">Khóa trường gốc</span>
          </div>
        </div>

        {syncing ? (
          <div className="rounded-vbs-sm border border-brand/25 bg-brand-50 px-4 py-3 text-[13px] text-brand">
            <div className="flex items-center gap-2 font-semibold">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang đồng bộ dữ liệu nhân sự từ trục HR-TKV...
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brand/15">
              <div className="h-full w-3/4 animate-pulse rounded-full bg-brand" />
            </div>
          </div>
        ) : null}

        {lastResult ? (
          <div className="rounded-vbs border border-success/30 bg-success-50 p-3.5 text-[13px] text-vbs-text">
            <div className="flex items-center gap-2 font-bold text-success">
              <CheckCircle2 className="h-4 w-4" />
              Đồng bộ hoàn tất lúc {formatDateTimeVN(lastResult.syncedAt)}
            </div>
            <p className="mt-1 text-[12.5px] text-vbs-text">{lastResult.message}</p>
            <div className="mt-2 flex flex-wrap gap-3 text-[12px] text-vbs-muted tabular-nums">
              <span>Driver: <strong className="text-vbs-text">{lastResult.driver}</strong></span>
              <span>Đơn vị đối soát: <strong className="text-vbs-text">{formatNumberVN(lastResult.organizationsSynced, 0)}</strong></span>
              <span>Hồ sơ mới: <strong className="text-success">+{formatNumberVN(lastResult.usersCreated, 0)}</strong></span>
              <span>Hồ sơ cập nhật: <strong className="text-brand">{formatNumberVN(lastResult.usersUpdated, 0)}</strong></span>
            </div>
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
