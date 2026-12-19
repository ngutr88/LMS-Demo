'use client';

import React from 'react';
import { AlertTriangle, Ban, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { ExamSessionProctoringItemDto, ExamViolationType } from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { formatViolationTypeVN } from '@/components/exams-ops';
import { cn } from '@/lib/cn';

export interface LiveViolationLogEntry {
  id: string;
  attemptId: string;
  learnerFullName: string;
  learnerEmployeeCode?: string | null;
  learnerOrgName?: string | null;
  violationCount: number;
  maxViolations: number;
  violationType?: ExamViolationType | null;
  isSuspended: boolean;
  detectedAt: string;
}

export interface ViolationEventFeedProps {
  entries: LiveViolationLogEntry[];
  attemptsById: Map<string, ExamSessionProctoringItemDto>;
  onRequestSuspend: (item: ExamSessionProctoringItemDto) => void;
}

/**
 * Nhật ký sự kiện vi phạm quy chế phòng thi trực tuyến theo thời gian thực (Browser Guard)
 */
export function ViolationEventFeed({
  entries,
  attemptsById,
  onRequestSuspend,
}: ViolationEventFeedProps) {
  return (
    <aside className="vbs-card flex flex-col overflow-hidden p-4">
      <div className="flex items-center justify-between gap-2 border-b border-vbs-border pb-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-warning-50 text-[#B4791A]">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-[14.5px] font-bold text-vbs-text">
              Nhật ký sự kiện vi phạm
            </h2>
            <p className="text-[11.5px] text-vbs-muted">
              Cảnh báo chuyển tab, thoát toàn màn hình &amp; đình chỉ
            </p>
          </div>
        </div>
        <Badge variant={entries.length > 0 ? 'warning' : 'success'}>
          {formatNumberVN(entries.length, 0)} sự kiện
        </Badge>
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div className="mb-2.5 grid h-11 w-11 place-items-center rounded-full bg-success-50 text-success">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <p className="text-[13.5px] font-semibold text-vbs-text">
            Phòng thi tuân thủ tốt quy chế
          </p>
          <p className="mt-1 max-w-[240px] text-[12px] text-vbs-muted">
            Chưa phát hiện hành vi chuyển tab trình duyệt, rời cửa sổ hay sao chép nội dung đề thi.
          </p>
        </div>
      ) : (
        <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
          {entries.map((entry) => {
            const liveAttempt = attemptsById.get(entry.attemptId);
            const canSuspendNow = liveAttempt?.status === 'IN_PROGRESS';

            return (
              <div
                key={entry.id}
                className={cn(
                  'rounded-vbs-sm border p-3 text-[12.5px] transition-colors',
                  entry.isSuspended
                    ? 'border-danger/40 bg-danger-50/55'
                    : 'border-warning/40 bg-accent-50/45'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-vbs-text">
                      {entry.learnerFullName}
                    </div>
                    <div className="truncate text-[11px] text-vbs-muted">
                      {entry.learnerEmployeeCode ? `${entry.learnerEmployeeCode} · ` : ''}
                      {entry.learnerOrgName || 'Đơn vị TKV'}
                    </div>
                  </div>
                  <Badge variant={entry.isSuspended ? 'danger' : 'warning'}>
                    {entry.isSuspended
                      ? 'Đình chỉ'
                      : `${formatNumberVN(entry.violationCount, 0)}/${formatNumberVN(entry.maxViolations, 0)}`}
                  </Badge>
                </div>

                <div className="mt-2 flex items-center gap-1.5 font-medium text-vbs-text">
                  <AlertTriangle
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      entry.isSuspended ? 'text-danger' : 'text-[#B4791A]'
                    )}
                  />
                  <span>
                    {entry.isSuspended
                      ? 'Bài làm bị khóa do vi phạm quy chế phòng thi'
                      : formatViolationTypeVN(entry.violationType)}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-vbs-border/70 pt-2">
                  <span className="vbs-tabular text-[11px] text-vbs-faint">
                    {formatDateTimeVN(entry.detectedAt)}
                  </span>
                  {canSuspendNow && liveAttempt ? (
                    <button
                      type="button"
                      onClick={() => onRequestSuspend(liveAttempt)}
                      className="inline-flex items-center gap-1 rounded-[6px] bg-danger px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      <Ban className="h-3 w-3" />
                      Đình chỉ ngay
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
