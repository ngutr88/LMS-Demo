'use client';

import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  FilePenLine,
  MonitorCheck,
  ShieldAlert,
} from 'lucide-react';
import type { ExamSessionProctoringItemDto } from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
} from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import {
  AttemptStatusBadge,
  formatViolationTypeVN,
} from '@/components/exams-ops';
import { cn } from '@/lib/cn';

export interface CandidateProctorGridProps {
  attempts: ExamSessionProctoringItemDto[];
  defaultMaxViolations?: number;
  onRequestSuspend: (item: ExamSessionProctoringItemDto) => void;
  onRequestEssayGrade?: (attemptId: string) => void;
}

const AVATAR_PALETTE = [
  '#1c498c',
  '#2563B0',
  '#D99A2B',
  '#1F9D57',
  '#2D65B5',
  '#8C4A1C',
] as const;

function pickAvatarBg(seed: string): string {
  let acc = 0;
  for (let i = 0; i < seed.length; i += 1) {
    acc = (acc * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[acc % AVATAR_PALETTE.length] ?? '#1c498c';
}

/**
 * Lưới thẻ thí sinh trực quan phục vụ Giám sát Thi Trực tuyến thời gian thực (FR-EXM-04)
 * Hiển thị vạch cảnh báo `violationCount / maxViolations`, tiến độ câu làm và nút Đình chỉ tức thời.
 */
export function CandidateProctorGrid({
  attempts,
  defaultMaxViolations = 3,
  onRequestSuspend,
  onRequestEssayGrade,
}: CandidateProctorGridProps) {
  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {attempts.map((item) => {
        const maxV = Math.max(1, item.maxViolations ?? defaultMaxViolations ?? 3);
        const vCount = Math.max(0, item.violationCount ?? 0);
        const isSuspended = item.status === 'SUSPENDED';
        const isInProgress = item.status === 'IN_PROGRESS';
        const hasViolation = vCount > 0;
        const progressPct =
          item.totalQuestions > 0
            ? Math.min(100, Math.round((item.answeredCount / item.totalQuestions) * 100))
            : 0;

        // Số nấc cảnh báo trực quan (tối đa vẽ 6 vạch để gọn đẹp, nếu maxV > 6 dùng thanh liền)
        const segmentCount = maxV <= 6 ? maxV : 0;

        return (
          <article
            key={item.attemptId}
            className={cn(
              'flex flex-col justify-between overflow-hidden rounded-vbs border bg-vbs-surface transition-all',
              isSuspended
                ? 'border-danger/60 bg-danger-50/35 shadow-sm'
                : hasViolation && isInProgress
                  ? 'border-warning/70 shadow-vbs ring-1 ring-warning/25'
                  : isInProgress
                    ? 'border-vbs-border shadow-vbs hover:border-brand/45'
                    : 'border-vbs-border bg-vbs-surface2/60'
            )}
          >
            {/* Header mô phỏng màn hình phiên thi trực tuyến */}
            <div
              className={cn(
                'flex items-center justify-between gap-2 px-3.5 py-2.5 text-white',
                isSuspended
                  ? 'bg-[#4A1D1F]'
                  : hasViolation && isInProgress
                    ? 'bg-[#3B2E1A]'
                    : isInProgress
                      ? 'bg-[#1D2B44]'
                      : 'bg-[#2B374B]'
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11.5px] font-bold text-white shadow-sm"
                  style={{
                    backgroundColor: isSuspended
                      ? '#D64545'
                      : pickAvatarBg(item.learnerId || item.attemptId),
                  }}
                >
                  {getInitialsVN(item.learnerFullName)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-bold leading-snug text-white">
                    {item.learnerFullName || item.learnerId}
                  </div>
                  <div className="truncate text-[11px] text-white/70">
                    {item.learnerEmployeeCode ? `MS: ${item.learnerEmployeeCode} · ` : ''}
                    Lượt #{formatNumberVN(item.attemptNo, 0)}
                  </div>
                </div>
              </div>

              {isSuspended ? (
                <Badge variant="danger">Đã đình chỉ</Badge>
              ) : hasViolation ? (
                <Badge variant="warning">
                  {formatNumberVN(vCount, 0)}/{formatNumberVN(maxV, 0)} lần
                </Badge>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/20 px-2 py-0.5 text-[11px] font-semibold text-[#7CE5A6]">
                  <MonitorCheck className="h-3 w-3" />
                  An toàn
                </span>
              )}
            </div>

            {/* Thân thẻ: đơn vị, tiến độ câu, vạch cảnh báo vi phạm */}
            <div className="flex-1 space-y-3 p-3.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="truncate font-medium text-vbs-muted">
                  {item.learnerOrgName || 'Đơn vị thành viên TKV'}
                </span>
                <AttemptStatusBadge status={item.status} />
              </div>

              {/* Tiến độ trả lời câu hỏi */}
              <div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-vbs-muted">Tiến độ làm bài</span>
                  <strong className="vbs-tabular font-bold text-vbs-text">
                    {formatNumberVN(item.answeredCount, 0)} /{' '}
                    {formatNumberVN(item.totalQuestions, 0)} câu ({progressPct}%)
                  </strong>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-vbs-border">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      isSuspended
                        ? 'bg-danger'
                        : item.status === 'SUBMITTED' || item.status === 'AUTO_SUBMITTED'
                          ? 'bg-success'
                          : 'bg-brand'
                    )}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Vạch cảnh báo vi phạm quy chế Browser Guard: violationCount / maxViolations */}
              <div
                className={cn(
                  'rounded-vbs-sm border px-2.5 py-2',
                  isSuspended
                    ? 'border-danger/35 bg-danger-50/70'
                    : hasViolation
                      ? 'border-warning/40 bg-accent-50/60'
                      : 'border-vbs-border bg-vbs-surface2'
                )}
              >
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-vbs-text">
                    <ShieldAlert
                      className={cn(
                        'h-3.5 w-3.5',
                        isSuspended
                          ? 'text-danger'
                          : hasViolation
                            ? 'text-[#B4791A]'
                            : 'text-success'
                      )}
                    />
                    Ngưỡng vi phạm:
                  </span>
                  <strong
                    className={cn(
                      'vbs-tabular font-bold',
                      isSuspended
                        ? 'text-danger'
                        : hasViolation
                          ? 'text-[#B4791A]'
                          : 'text-success'
                    )}
                  >
                    {formatNumberVN(vCount, 0)} / {formatNumberVN(maxV, 0)}
                  </strong>
                </div>

                {segmentCount > 0 ? (
                  <div
                    className="mt-1.5 grid gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))`,
                    }}
                    aria-label={`Mức cảnh báo vi phạm ${vCount} trên ${maxV}`}
                  >
                    {Array.from({ length: segmentCount }, (_, idx) => {
                      const active = idx < vCount;
                      const barColor = !active
                        ? 'bg-vbs-border'
                        : isSuspended || vCount >= maxV
                          ? 'bg-danger'
                          : vCount === maxV - 1
                            ? 'bg-warning'
                            : 'bg-accent';
                      return (
                        <span
                          key={idx}
                          className={cn('h-2 rounded-full transition-colors', barColor)}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-vbs-border">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        isSuspended || vCount >= maxV ? 'bg-danger' : 'bg-accent'
                      )}
                      style={{
                        width: `${Math.min(100, Math.round((vCount / maxV) * 100))}%`,
                      }}
                    />
                  </div>
                )}

                <div className="mt-1.5 truncate text-[11px] text-vbs-muted">
                  {isSuspended ? (
                    <span className="font-semibold text-danger">
                      Đã khóa bài thi (vượt ngưỡng / giám thị đình chỉ)
                    </span>
                  ) : item.lastViolationType ? (
                    <span className="font-medium text-[#B4791A]">
                      Gần nhất: {formatViolationTypeVN(item.lastViolationType)}
                    </span>
                  ) : (
                    <span>Chưa phát hiện chuyển tab / rời cửa sổ</span>
                  )}
                </div>
              </div>

              {/* Điểm số nếu đã nộp */}
              {item.score !== null && item.score !== undefined ? (
                <div className="flex items-center justify-between rounded-vbs-sm bg-vbs-surface2 px-2.5 py-1.5 text-[12px]">
                  <span className="text-vbs-muted">Kết quả chấm:</span>
                  <span className="vbs-tabular inline-flex items-center gap-1.5 font-bold text-vbs-text">
                    {formatNumberVN(item.score, 2)}/{formatNumberVN(item.maxScore ?? 10, 2)} (
                    {formatPercentVN(item.percentage ?? 0, 1)})
                    {item.passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-danger" />
                    )}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Chân thẻ: thời gian & nút Đình chỉ thi tức thời */}
            <div className="flex items-center justify-between gap-2 border-t border-vbs-border bg-vbs-surface2/75 px-3.5 py-2.5">
              <span className="vbs-tabular truncate text-[11px] text-vbs-faint">
                {item.submittedAt
                  ? `Nộp: ${formatDateTimeVN(item.submittedAt)}`
                  : `Vào: ${formatDateTimeVN(item.startedAt)}`}
              </span>

              {isInProgress ? (
                <button
                  type="button"
                  onClick={() => onRequestSuspend(item)}
                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-[7px] border border-danger/40 bg-danger-50 px-2.5 py-1 text-[11.5px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Đình chỉ thi
                </button>
              ) : item.requiresManualGrading && onRequestEssayGrade ? (
                <button
                  type="button"
                  onClick={() => onRequestEssayGrade(item.attemptId)}
                  className="vbs-btn vbs-btn-primary min-h-[30px] shrink-0 px-2.5 py-1 text-[11.5px]"
                >
                  <FilePenLine className="h-3.5 w-3.5" />
                  Chấm tự luận
                </button>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
