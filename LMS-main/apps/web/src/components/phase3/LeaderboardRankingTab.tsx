'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  BookOpenCheck,
  Crown,
  Medal,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  LEADERBOARD_PERIOD_LABELS_VN,
  LEADERBOARD_PERIODS,
  type LeaderboardPeriod,
  type LeaderboardRankEntryDto,
  type LeaderboardUnitRankEntryDto,
} from '@lms/shared-types';
import { formatNumberVN, getInitialsVN, matchesSearchVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';

export interface LeaderboardRankingTabProps {
  period: LeaderboardPeriod;
  onPeriodChange: (period: LeaderboardPeriod) => void;
  rankings: LeaderboardRankEntryDto[];
  unitRankings: LeaderboardUnitRankEntryDto[];
  orgName: string;
  loading: boolean;
}

type SubRankingView = 'BOTH' | 'INDIVIDUAL' | 'UNITS';

export function LeaderboardRankingTab({
  period,
  onPeriodChange,
  rankings,
  unitRankings,
  orgName,
  loading,
}: LeaderboardRankingTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [subView, setSubView] = useState<SubRankingView>('BOTH');

  const topThree = useMemo(() => {
    const sorted = [...rankings].sort((a, b) => a.rank - b.rank);
    return {
      first: sorted.find((r) => r.rank === 1) ?? sorted[0] ?? null,
      second: sorted.find((r) => r.rank === 2) ?? sorted[1] ?? null,
      third: sorted.find((r) => r.rank === 3) ?? sorted[2] ?? null,
    };
  }, [rankings]);

  const filteredRankings = useMemo(() => {
    if (!searchQuery.trim()) return rankings;
    return rankings.filter(
      (entry) =>
        matchesSearchVN(entry.fullName, searchQuery) ||
        matchesSearchVN(entry.employeeCode ?? '', searchQuery) ||
        matchesSearchVN(entry.orgName, searchQuery) ||
        matchesSearchVN(entry.positionName ?? '', searchQuery)
    );
  }, [rankings, searchQuery]);

  const filteredUnitRankings = useMemo(() => {
    if (!searchQuery.trim()) return unitRankings;
    return unitRankings.filter(
      (unit) =>
        matchesSearchVN(unit.orgName, searchQuery) ||
        matchesSearchVN(unit.orgCode, searchQuery)
    );
  }, [unitRankings, searchQuery]);

  const maxUnitXp = useMemo(() => {
    if (unitRankings.length === 0) return 1;
    return Math.max(1, ...unitRankings.map((u) => u.totalXp));
  }, [unitRankings]);

  return (
    <div className="space-y-5">
      {/* Thanh công cụ Lọc Kỳ thi đua, Phạm vi Đơn vị / Toàn Tập đoàn TKV & Tìm kiếm */}
      <div className="vbs-card p-4">
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {/* Bộ chọn Kỳ: Tháng / Quý / Năm / Toàn thời gian */}
            <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-1">
              {LEADERBOARD_PERIODS.map((p) => {
                const active = p === period;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPeriodChange(p)}
                    aria-pressed={active}
                    className={cn(
                      'rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                      active
                        ? 'bg-brand text-white shadow-sm'
                        : 'text-vbs-muted hover:bg-brand-50 hover:text-brand'
                    )}
                  >
                    {LEADERBOARD_PERIOD_LABELS_VN[p]}
                  </button>
                );
              })}
            </div>

          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Chế độ hiển thị bảng */}
            <div className="flex items-center gap-1 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-1 text-[12px]">
              <button
                type="button"
                onClick={() => setSubView('BOTH')}
                className={cn(
                  'rounded-[7px] px-2.5 py-1 font-semibold transition-colors',
                  subView === 'BOTH' ? 'bg-white text-brand shadow-sm' : 'text-vbs-muted hover:text-vbs-text'
                )}
              >
                Tổng hợp
              </button>
              <button
                type="button"
                onClick={() => setSubView('INDIVIDUAL')}
                className={cn(
                  'rounded-[7px] px-2.5 py-1 font-semibold transition-colors',
                  subView === 'INDIVIDUAL'
                    ? 'bg-white text-brand shadow-sm'
                    : 'text-vbs-muted hover:text-vbs-text'
                )}
              >
                Cá nhân ({formatNumberVN(rankings.length, 0)})
              </button>
              <button
                type="button"
                onClick={() => setSubView('UNITS')}
                className={cn(
                  'rounded-[7px] px-2.5 py-1 font-semibold transition-colors',
                  subView === 'UNITS'
                    ? 'bg-white text-brand shadow-sm'
                    : 'text-vbs-muted hover:text-vbs-text'
                )}
              >
                42+ Đơn vị ({formatNumberVN(unitRankings.length, 0)})
              </button>
            </div>

            {/* Ô tìm kiếm Học viên / Đơn vị */}
            <div className="relative min-w-[230px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm học viên, đơn vị..."
                aria-label="Tìm học viên hoặc đơn vị trong bảng xếp hạng"
                className="vbs-input h-9 pl-9 text-[13px]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bục vinh danh Top 3 Cá nhân xuất sắc (Podium chuẩn xep-hang.html) */}
      {subView !== 'UNITS' ? (
        <section className="vbs-card overflow-hidden p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-3.5">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
                <Trophy className="h-5 w-5 text-accent" />
                Bục vinh danh Top 3 Học viên dẫn đầu
              </h2>
              <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                Phạm vi:{' '}
                <strong className="font-semibold text-vbs-text">
                  {orgName || 'Đơn vị hiện tại'}
                </strong>{' '}
                · Chu kỳ: {LEADERBOARD_PERIOD_LABELS_VN[period]}
              </p>
            </div>
            <Badge variant="accent">
              <Sparkles className="h-3.5 w-3.5" />
              Phong trào thi đua học tập TKV
            </Badge>
          </div>

          {loading ? (
            <div className="grid gap-4 pt-5 sm:grid-cols-3">
              <Skeleton className="h-44" />
              <Skeleton className="h-52" />
              <Skeleton className="h-44" />
            </div>
          ) : rankings.length === 0 ? (
            <div className="pt-4">
              <EmptyState
                icon={<Trophy className="h-6 w-6" />}
                title="Chưa có dữ liệu điểm XP trong kỳ này"
                description="Hoàn thành bài giảng, vượt qua kỳ thi sát hạch hoặc đóng góp thảo luận chuyên môn để ghi tên lên bục vinh danh."
              />
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center justify-center gap-4 sm:flex-row sm:items-end sm:gap-6">
              {/* Hạng 2 */}
              {topThree.second ? (
                <PodiumCard entry={topThree.second} place={2} />
              ) : (
                <div className="hidden w-52 sm:block" />
              )}

              {/* Hạng 1 (Trung tâm cao nhất — Vàng --accent #D99A2B) */}
              {topThree.first ? <PodiumCard entry={topThree.first} place={1} /> : null}

              {/* Hạng 3 */}
              {topThree.third ? (
                <PodiumCard entry={topThree.third} place={3} />
              ) : (
                <div className="hidden w-52 sm:block" />
              )}
            </div>
          )}
        </section>
      ) : null}

      {/* Lưới Bảng xếp hạng Cá nhân & Bảng xếp hạng Thi đua 42+ Đơn vị Thành viên */}
      <div
        className={cn(
          'grid gap-5',
          subView === 'BOTH' ? 'xl:grid-cols-12' : 'grid-cols-1'
        )}
      >
        {/* Khối 1: Bảng xếp hạng Cá nhân */}
        {subView !== 'UNITS' ? (
          <section
            className={cn(
              'vbs-card flex flex-col overflow-hidden',
              subView === 'BOTH' ? 'xl:col-span-7' : ''
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border px-5 py-4">
              <div>
                <h2 className="text-[15.5px] font-bold text-vbs-text">
                  Xếp hạng cá nhân trong đơn vị
                </h2>
                <p className="mt-0.5 text-[12px] text-vbs-muted">
                  Xếp hạng theo tổng điểm kinh nghiệm (XP) tích lũy trong kỳ {LEADERBOARD_PERIOD_LABELS_VN[period].toLocaleLowerCase('vi')}
                </p>
              </div>
              <Badge variant="brand">
                {formatNumberVN(filteredRankings.length, 0)} học viên
              </Badge>
            </div>

            {loading ? (
              <div className="space-y-2.5 p-5">
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
            ) : filteredRankings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title="Không tìm thấy học viên phù hợp"
                  description="Thử xóa từ khóa hoặc chọn kỳ thi đua khác."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[12px] font-semibold uppercase tracking-wide text-vbs-muted">
                      <th className="w-16 px-4 py-3 text-center">Hạng</th>
                      <th className="px-4 py-3">Học viên & Đơn vị</th>
                      <th className="px-3 py-3 text-center">Khóa đạt</th>
                      <th className="px-3 py-3 text-center">Huy hiệu</th>
                      <th className="px-4 py-3 text-right">Điểm XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border text-[13.5px]">
                    {filteredRankings.map((entry) => {
                      const isMe = Boolean(entry.isCurrentUser);
                      return (
                        <tr
                          key={entry.userId}
                          className={cn(
                            'transition-colors',
                            isMe
                              ? 'bg-brand-50/85 hover:bg-brand-50'
                              : 'hover:bg-vbs-surface2'
                          )}
                        >
                          <td className="px-4 py-3 text-center">
                            <RankNumberPill rank={entry.rank} highlight={isMe} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span
                                className={cn(
                                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white',
                                  entry.rank === 1
                                    ? 'bg-accent'
                                    : isMe
                                      ? 'bg-brand'
                                      : 'bg-[#335C9E]'
                                )}
                              >
                                {getInitialsVN(entry.fullName)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'truncate font-semibold',
                                      isMe ? 'text-brand' : 'text-vbs-text'
                                    )}
                                  >
                                    {entry.fullName}
                                  </span>
                                  {isMe ? (
                                    <Badge variant="brand" className="px-2 py-0 text-[10.5px]">
                                      Bạn
                                    </Badge>
                                  ) : null}
                                  {entry.employeeCode ? (
                                    <span className="font-mono text-[11.5px] text-vbs-faint">
                                      ({entry.employeeCode})
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 truncate text-[12px] text-vbs-muted">
                                  {entry.orgName}
                                  {entry.positionName ? ` · ${entry.positionName}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="vbs-tabular px-3 py-3 text-center font-medium text-vbs-text">
                            <span className="inline-flex items-center gap-1 text-[13px]">
                              <BookOpenCheck className="h-3.5 w-3.5 text-success" />
                              {formatNumberVN(entry.completedCoursesCount ?? 0, 0)}
                            </span>
                          </td>
                          <td className="vbs-tabular px-3 py-3 text-center font-medium text-vbs-text">
                            <span className="inline-flex items-center gap-1 text-[13px]">
                              <Award className="h-3.5 w-3.5 text-accent" />
                              {formatNumberVN(entry.badgesCount, 0)}
                            </span>
                          </td>
                          <td className="vbs-tabular px-4 py-3 text-right">
                            <div
                              className={cn(
                                'text-[14.5px] font-bold',
                                isMe ? 'text-brand' : 'text-vbs-text'
                              )}
                            >
                              {formatNumberVN(entry.xp, 0)} XP
                            </div>
                            {typeof entry.totalXp === 'number' && entry.totalXp !== entry.xp ? (
                              <div className="text-[11px] text-vbs-faint">
                                Lũy kế: {formatNumberVN(entry.totalXp, 0)} XP
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : null}

        {/* Khối 2: Bảng xếp hạng Thi đua 42+ Đơn vị thành viên TKV */}
        {subView !== 'INDIVIDUAL' ? (
          <section
            className={cn(
              'vbs-card flex flex-col overflow-hidden',
              subView === 'BOTH' ? 'xl:col-span-5' : ''
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
                  <Building2 className="h-4 w-4 text-brand" />
                  Thi đua 42+ Đơn vị thành viên TKV
                </h2>
                <p className="mt-0.5 text-[12px] text-vbs-muted">
                  Đối sánh phong trào tự học & sát hạch ATLĐ giữa các công ty thành viên
                </p>
              </div>
              <Badge variant="accent">
                {formatNumberVN(filteredUnitRankings.length, 0)} đơn vị
              </Badge>
            </div>

            {loading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : filteredUnitRankings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<Building2 className="h-6 w-6" />}
                  title="Chưa có dữ liệu xếp hạng đơn vị"
                  description="Không tìm thấy đơn vị thành viên khớp từ khóa tìm kiếm hiện tại."
                />
              </div>
            ) : (
              <div className="divide-y divide-vbs-border">
                {filteredUnitRankings.map((unit) => {
                  const pct = Math.min(100, Math.max(6, Math.round((unit.totalXp / maxUnitXp) * 100)));
                  const isMyUnit = Boolean(unit.isCurrentUserUnit);
                  return (
                    <div
                      key={unit.orgId}
                      className={cn(
                        'px-5 py-3.5 transition-colors',
                        isMyUnit ? 'bg-brand-50/75' : 'hover:bg-vbs-surface2'
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <RankNumberPill rank={unit.rank} highlight={isMyUnit} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  'font-semibold leading-snug',
                                  isMyUnit ? 'text-brand' : 'text-vbs-text'
                                )}
                              >
                                {unit.orgName}
                              </span>
                              <span className="rounded bg-[#EEF1F6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-vbs-muted">
                                {unit.orgCode}
                              </span>
                              {isMyUnit ? (
                                <Badge variant="brand" className="px-2 py-0 text-[10.5px]">
                                  Đơn vị của bạn
                                </Badge>
                              ) : null}
                            </div>
                            <div className="vbs-tabular mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-vbs-muted">
                              <span>
                                HV tích cực:{' '}
                                <strong className="font-semibold text-vbs-text">
                                  {formatNumberVN(unit.activeLearnersCount, 0)}
                                </strong>
                              </span>
                              <span>
                                Bình quân:{' '}
                                <strong className="font-semibold text-vbs-text">
                                  {formatNumberVN(unit.avgXpPerLearner, 0)} XP/HV
                                </strong>
                              </span>
                              {typeof unit.badgesEarnedCount === 'number' ? (
                                <span>
                                  Huy hiệu:{' '}
                                  <strong className="font-semibold text-vbs-text">
                                    {formatNumberVN(unit.badgesEarnedCount, 0)}
                                  </strong>
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="vbs-tabular shrink-0 text-right">
                          <div
                            className={cn(
                              'text-[14px] font-bold',
                              isMyUnit ? 'text-brand' : 'text-vbs-text'
                            )}
                          >
                            {formatNumberVN(unit.totalXp, 0)} XP
                          </div>
                        </div>
                      </div>

                      {/* Thanh tiến độ thi đua đơn vị */}
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6ECF5]">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-200',
                            unit.rank === 1
                              ? 'bg-accent'
                              : isMyUnit
                                ? 'bg-brand'
                                : 'bg-[#6A89BE]'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}

/* ============================================================================
 * Subcomponents: PodiumCard & RankNumberPill
 * ========================================================================== */

function PodiumCard({
  entry,
  place,
}: {
  entry: LeaderboardRankEntryDto;
  place: 1 | 2 | 3;
}) {
  const isFirst = place === 1;
  const isSecond = place === 2;
  const isMe = Boolean(entry.isCurrentUser);

  const pedestalClass = isFirst
    ? 'h-[82px] bg-accent text-white shadow-[0_6px_18px_rgba(217,154,43,0.32)]'
    : isSecond
      ? 'h-[62px] bg-[#E3E9F4] text-brand'
      : 'h-[50px] bg-[#F3E6D3] text-[#9A631A]';

  const avatarClass = isFirst
    ? 'h-[68px] w-[68px] bg-accent text-[20px] ring-4 ring-accent-50'
    : isSecond
      ? 'h-[56px] w-[56px] bg-brand text-[17px] ring-4 ring-brand-50'
      : 'h-[54px] w-[54px] bg-[#B07A2A] text-[16px] ring-4 ring-[#FBF3E3]';

  return (
    <div
      className={cn(
        'flex w-full max-w-[235px] flex-col items-center text-center',
        isFirst ? 'order-first sm:order-none' : ''
      )}
    >
      <div className="mb-1.5 flex h-6 items-center justify-center">
        {isFirst ? (
          <Crown className="h-5 w-5 text-accent" aria-label="Quán quân hạng 1" />
        ) : (
          <Medal
            className={cn('h-4 w-4', isSecond ? 'text-brand' : 'text-[#B07A2A]')}
            aria-label={`Hạng ${place}`}
          />
        )}
      </div>

      <div
        className={cn(
          'flex items-center justify-center rounded-full font-bold text-white transition-transform',
          avatarClass
        )}
      >
        {getInitialsVN(entry.fullName)}
      </div>

      <div className="mt-2.5 max-w-full px-1">
        <div className="flex items-center justify-center gap-1">
          <span
            className={cn(
              'truncate font-bold',
              isFirst ? 'text-[14.5px] text-vbs-text' : 'text-[13.5px] text-vbs-text'
            )}
          >
            {entry.fullName}
          </span>
          {isMe ? (
            <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand">
              Bạn
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 truncate text-[11.5px] text-vbs-muted" title={entry.orgName}>
          {entry.orgName}
        </div>
        <div className="vbs-tabular mt-1 text-[13.5px] font-bold text-brand">
          {formatNumberVN(entry.xp, 0)} XP
        </div>
      </div>

      <div
        className={cn(
          'mt-3 flex w-full items-center justify-center rounded-t-[12px] border-x border-t border-vbs-border/60',
          pedestalClass
        )}
      >
        <div className="text-center">
          <div className="vbs-tabular text-[21px] font-bold leading-none">#{place}</div>
          <div className="mt-1 text-[11px] font-medium opacity-90">
            {formatNumberVN(entry.completedCoursesCount ?? 0, 0)} khóa ·{' '}
            {formatNumberVN(entry.badgesCount, 0)} huy hiệu
          </div>
        </div>
      </div>
    </div>
  );
}

function RankNumberPill({ rank, highlight }: { rank: number; highlight?: boolean }) {
  if (rank === 1) {
    return (
      <span className="vbs-tabular inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent text-[12.5px] font-bold text-white">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="vbs-tabular inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand-50 text-[12.5px] font-bold text-brand">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="vbs-tabular inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#FBF3E3] text-[12.5px] font-bold text-[#A87114]">
        3
      </span>
    );
  }
  return (
    <span
      className={cn(
        'vbs-tabular inline-flex h-7 min-w-[28px] items-center justify-center rounded-full px-1.5 text-[12.5px] font-bold',
        highlight ? 'bg-brand text-white' : 'text-vbs-muted'
      )}
    >
      {formatNumberVN(rank, 0)}
    </span>
  );
}
