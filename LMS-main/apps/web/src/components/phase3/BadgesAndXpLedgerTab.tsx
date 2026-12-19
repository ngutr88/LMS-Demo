'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BookOpenCheck,
  CalendarCheck,
  CheckCircle2,
  Flame,
  History,
  Lock,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  XP_REASON_CODE_LABELS_VN,
  XP_REASON_CODES,
  type BadgeCriteriaType,
  type BadgeDto,
  type XpReasonCode,
  type XpTransactionDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { BadgeCriteriaPill, XpReasonBadge } from './phase3-helpers';

export interface BadgesAndXpLedgerTabProps {
  badges: BadgeDto[];
  earnedBadgesCount: number;
  totalBadgesCount: number;
  recentTransactions: XpTransactionDto[];
  totalEarnedXp: number;
  redeemedXp: number;
  availableXp: number;
  loading: boolean;
}

function renderBadgeIcon(criteriaType: BadgeCriteriaType, isEarned: boolean) {
  const iconClass = cn('h-6 w-6', isEarned ? '' : 'opacity-65');
  switch (criteriaType) {
    case 'SAFETY_CHAMPION':
      return <ShieldCheck className={iconClass} />;
    case 'COURSES_COMPLETED':
      return <BookOpenCheck className={iconClass} />;
    case 'EXAM_EXCELLENCE':
      return <Target className={iconClass} />;
    case 'ATTENDANCE_COUNT':
      return <CalendarCheck className={iconClass} />;
    case 'UNIT_TOP_FIVE':
      return <Award className={iconClass} />;
    case 'FORUM_CONTRIBUTOR':
      return <MessageSquareHeart className={iconClass} />;
    case 'XP_MILESTONE':
    default:
      return <Flame className={iconClass} />;
  }
}

export function BadgesAndXpLedgerTab({
  badges,
  earnedBadgesCount,
  totalBadgesCount,
  recentTransactions,
  totalEarnedXp,
  redeemedXp,
  availableXp,
  loading,
}: BadgesAndXpLedgerTabProps) {
  const [badgeFilter, setBadgeFilter] = useState<'ALL' | 'EARNED' | 'LOCKED'>('ALL');
  const [reasonFilter, setReasonFilter] = useState<'ALL' | XpReasonCode>('ALL');

  const filteredBadges = useMemo(() => {
    if (badgeFilter === 'EARNED') return badges.filter((b) => b.isEarned);
    if (badgeFilter === 'LOCKED') return badges.filter((b) => !b.isEarned);
    return badges;
  }, [badges, badgeFilter]);

  const filteredTransactions = useMemo(() => {
    if (reasonFilter === 'ALL') return recentTransactions;
    return recentTransactions.filter((tx) => tx.reasonCode === reasonFilter);
  }, [recentTransactions, reasonFilter]);

  return (
    <div className="space-y-6">
      {/* Phần 1: Tiến độ mở khóa huy hiệu thành tích VBS–TKV */}
      <section className="vbs-card p-5">
        <div className="flex flex-col gap-3 border-b border-vbs-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
                <Award className="h-5 w-5 text-accent" />
                Bộ Huy hiệu Thành tích Đào tạo VBS–TKV
              </h2>
              <Badge variant="accent">
                Đã mở khóa {formatNumberVN(earnedBadgesCount, 0)} /{' '}
                {formatNumberVN(totalBadgesCount || badges.length, 0)}
              </Badge>
            </div>
            <p className="mt-1 text-[12.5px] text-vbs-muted">
              Đạt đủ ngưỡng tiêu chí học tập, sát hạch xuất sắc hoặc an toàn lao động để tự động nhận thưởng điểm XP cộng thêm.
            </p>
          </div>

          <div className="flex items-center gap-1 self-start rounded-[10px] border border-vbs-border bg-vbs-surface2 p-1 text-[12px] sm:self-auto">
            {(
              [
                { key: 'ALL', label: `Tất cả (${badges.length})` },
                { key: 'EARNED', label: `Đã đạt (${badges.filter((b) => b.isEarned).length})` },
                {
                  key: 'LOCKED',
                  label: `Đang chinh phục (${badges.filter((b) => !b.isEarned).length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setBadgeFilter(tab.key)}
                className={cn(
                  'rounded-[7px] px-2.5 py-1.5 font-semibold transition-colors',
                  badgeFilter === tab.key
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-vbs-muted hover:text-brand'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : filteredBadges.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Award className="h-6 w-6" />}
              title="Không có huy hiệu trong nhóm lọc này"
              description="Chọn 'Tất cả' để xem đầy đủ huy hiệu thành tích của Trường VBS–TKV."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBadges.map((badge) => {
              const pct = Math.min(100, Math.max(0, Math.round(badge.progressPct)));
              return (
                <article
                  key={badge.id}
                  className={cn(
                    'flex flex-col justify-between rounded-vbs border p-4 transition-colors',
                    badge.isEarned
                      ? 'border-accent/40 bg-gradient-to-br from-[#FFFDF9] to-accent-50/45'
                      : 'border-vbs-border bg-vbs-surface'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={cn(
                          'grid h-12 w-12 shrink-0 place-items-center rounded-[12px]',
                          badge.isEarned
                            ? 'bg-accent text-white shadow-[0_4px_12px_rgba(217,154,43,0.28)]'
                            : 'bg-[#EEF1F6] text-vbs-muted'
                        )}
                      >
                        {renderBadgeIcon(badge.criteriaType, badge.isEarned)}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Badge variant={badge.isEarned ? 'success' : 'neutral'}>
                          {badge.isEarned ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Đã mở khóa
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" />
                              Chưa mở khóa
                            </>
                          )}
                        </Badge>
                        {badge.bonusXp > 0 ? (
                          <Badge variant="accent">
                            <Sparkles className="h-3 w-3" />+{formatNumberVN(badge.bonusXp, 0)} XP
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-bold text-vbs-text">{badge.name}</h3>
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-vbs-muted">
                        {badge.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-vbs-border/80 pt-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px]">
                      <BadgeCriteriaPill criteriaType={badge.criteriaType} />
                      <span className="vbs-tabular font-semibold text-vbs-text">
                        {typeof badge.progressCurrent === 'number'
                          ? `${formatNumberVN(badge.progressCurrent, 0)} / ${formatNumberVN(badge.criteriaThreshold, 0)}`
                          : `${formatNumberVN(pct, 0)}%`}
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-200',
                          badge.isEarned ? 'bg-success' : 'bg-brand'
                        )}
                        style={{ width: `${badge.isEarned ? 100 : pct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11.5px] text-vbs-faint">
                      <span>Mã: {badge.code}</span>
                      <span>
                        {badge.isEarned && badge.awardedAt
                          ? `Đạt ngày ${formatDateVN(badge.awardedAt)}`
                          : `Tiến độ ${formatNumberVN(pct, 0)}%`}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Phần 2: Sổ cái Lịch sử Cộng / Trừ Điểm Kinh nghiệm (XP Ledger) */}
      <section className="vbs-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <History className="h-5 w-5 text-brand" />
              Sổ cái Điểm kinh nghiệm (XP Ledger)
            </h2>
            <p className="mt-0.5 text-[12.5px] text-vbs-muted">
              Tổng tích lũy:{' '}
              <strong className="vbs-tabular font-semibold text-success">
                +{formatNumberVN(totalEarnedXp, 0)} XP
              </strong>{' '}
              · Đã quy đổi quà:{' '}
              <strong className="vbs-tabular font-semibold text-danger">
                -{formatNumberVN(redeemedXp, 0)} XP
              </strong>{' '}
              · Số dư khả dụng:{' '}
              <strong className="vbs-tabular font-semibold text-brand">
                {formatNumberVN(availableXp, 0)} XP
              </strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="xp-reason-filter" className="text-[12.5px] font-medium text-vbs-muted">
              Loại giao dịch:
            </label>
            <select
              id="xp-reason-filter"
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value as 'ALL' | XpReasonCode)}
              className="vbs-input h-9 w-auto min-w-[215px] py-0 text-[13px]"
            >
              <option value="ALL">Tất cả nghiệp vụ ({recentTransactions.length})</option>
              {XP_REASON_CODES.map((code) => (
                <option key={code} value={code}>
                  {XP_REASON_CODE_LABELS_VN[code]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2.5 p-5">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<History className="h-6 w-6" />}
              title="Chưa phát sinh giao dịch điểm XP"
              description="Mọi sự kiện hoàn thành bài học, thi đạt, cấp chứng chỉ, đạt huy hiệu và đổi quà đều được ghi sổ tự động tại đây."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[12px] font-semibold uppercase tracking-wide text-vbs-muted">
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Nghiệp vụ</th>
                  <th className="px-4 py-3">Diễn giải chi tiết</th>
                  <th className="px-4 py-3 text-right">Biến động XP</th>
                  <th className="px-5 py-3 text-right">Số dư sau GD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border text-[13.5px]">
                {filteredTransactions.map((tx) => {
                  const isPositive = tx.amount >= 0;
                  return (
                    <tr key={tx.id} className="transition-colors hover:bg-vbs-surface2">
                      <td className="vbs-tabular whitespace-nowrap px-5 py-3 text-[12.5px] text-vbs-muted">
                        {formatDateTimeVN(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <XpReasonBadge reasonCode={tx.reasonCode} label={tx.reasonLabel} />
                      </td>
                      <td className="px-4 py-3 text-vbs-text">
                        <div className="font-medium">{tx.description}</div>
                        {tx.refType && tx.refId ? (
                          <div className="mt-0.5 font-mono text-[11px] text-vbs-faint">
                            Tham chiếu: {tx.refType} · {tx.refId}
                          </div>
                        ) : null}
                      </td>
                      <td className="vbs-tabular whitespace-nowrap px-4 py-3 text-right font-bold">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1',
                            isPositive ? 'text-success' : 'text-danger'
                          )}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownRight className="h-4 w-4" />
                          )}
                          {isPositive ? '+' : ''}
                          {formatNumberVN(tx.amount, 0)} XP
                        </span>
                      </td>
                      <td className="vbs-tabular whitespace-nowrap px-5 py-3 text-right font-semibold text-vbs-text">
                        {typeof tx.balanceAfter === 'number'
                          ? `${formatNumberVN(tx.balanceAfter, 0)} XP`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
