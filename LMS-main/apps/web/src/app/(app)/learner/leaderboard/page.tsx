'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  Bot,
  Building2,
  Gift,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  LEADERBOARD_PERIOD_LABELS_VN,
  type LeaderboardPeriod,
  type LearnerLeaderboardOverviewDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatNumberVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import {
  AiSafetyTutorTab,
  BadgesAndXpLedgerTab,
  extractPhase3Error,
  LeaderboardRankingTab,
  RewardsRedemptionTab,
} from '@/components/phase3';
import { useAuthStore } from '@/stores/auth-store';
import { cn } from '@/lib/cn';

type LearnerPhase3TabKey = 'RANKING' | 'BADGES_LEDGER' | 'REWARDS' | 'AI_TUTOR';

export default function LearnerLeaderboardPage() {
  return (
    <PermissionGate allowedRoles={['HV']} permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerLeaderboardWorkspace />
    </PermissionGate>
  );
}

function LearnerLeaderboardWorkspace() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<LearnerPhase3TabKey>('RANKING');
  const [period, setPeriod] = useState<LeaderboardPeriod>('MONTH');
  const user = useAuthStore((s) => s.user);

  const leaderboardQuery = useQuery({
    queryKey: ['phase3', 'learner-leaderboard', user?.id, user?.orgId, period],
    queryFn: async () => {
      const res = await apiClient.gamification.getLearnerLeaderboard({
        period,
        scope: 'UNIT',
        limit: 100,
      });
      return res.data;
    },
  });

  const overview: LearnerLeaderboardOverviewDto | undefined = leaderboardQuery.data;

  const invalidateLeaderboard = () => {
    void queryClient.invalidateQueries({ queryKey: ['phase3', 'learner-leaderboard'] });
  };

  const remainingToMilestone =
    overview?.nextMilestoneXp && overview.nextMilestoneXp > overview.totalEarnedXp
      ? overview.nextMilestoneXp - overview.totalEarnedXp
      : null;

  const tabs: Array<{
    key: LearnerPhase3TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeText?: string;
  }> = [
    {
      key: 'RANKING',
      label: 'Bảng xếp hạng XP & Thi đua Đơn vị',
      icon: Trophy,
      badgeText: overview?.myRank ? `#${overview.myRank}` : undefined,
    },
    {
      key: 'BADGES_LEDGER',
      label: 'Huy hiệu & Sổ cái XP',
      icon: Award,
      badgeText: overview
        ? `${overview.earnedBadgesCount}/${overview.totalBadgesCount}`
        : undefined,
    },
    {
      key: 'REWARDS',
      label: 'Đổi điểm XP nhận quà thưởng',
      icon: Gift,
      badgeText: overview ? `${formatNumberVN(overview.availableXp, 0)} XP` : undefined,
    },
    {
      key: 'AI_TUTOR',
      label: 'Trợ giảng AI Quy chuẩn An toàn Mỏ',
      icon: Bot,
      badgeText: 'RAG Nội bộ',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Tiêu đề trang */}
      <div>
        <nav
          aria-label="Đường dẫn điều hướng"
          className="mb-2.5 flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
        >
          <Link href="/learner/dashboard" className="transition-colors hover:text-brand">
            Thành tích
          </Link>
          <span aria-hidden="true" className="text-vbs-faint">
            ›
          </span>
          <span className="font-semibold text-vbs-text">Xếp hạng & Điểm kinh nghiệm (XP)</span>
        </nav>

        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[23px] font-bold leading-tight tracking-tight text-vbs-text">
                Xếp hạng Thi đua, Điểm XP & Trợ giảng AI
              </h1>
              <Badge variant="brand">FR-LRN-07 · Phase 3</Badge>
            </div>
            <p className="mt-1 text-[13.5px] text-vbs-muted">
              Phong trào học tập suốt đời, mở khóa huy hiệu thành tích, đổi học liệu & tra cứu Quy chuẩn An toàn Lao động Mỏ VBS–TKV.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void leaderboardQuery.refetch()}
            disabled={leaderboardQuery.isFetching}
            className="vbs-btn vbs-btn-secondary self-start"
          >
            <RefreshCw
              className={cn('h-4 w-4', leaderboardQuery.isFetching ? 'animate-spin' : '')}
            />
            Đồng bộ điểm XP
          </button>
        </header>
      </div>

      {/* Khối Thẻ Tóm tắt Thành tích Cá nhân (Kế thừa tinh thần xep-hang.html) */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Thẻ nổi bật Điểm XP Cá nhân màu --brand (#1c498c) */}
        <div className="flex flex-col justify-between rounded-vbs bg-gradient-to-br from-brand to-[#0F2A52] p-5 text-white shadow-vbs lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12.5px] font-medium text-white/80">
                Điểm kinh nghiệm khả dụng của bạn
              </div>
              {leaderboardQuery.isLoading ? (
                <div className="mt-2 h-10 w-36 animate-pulse rounded-md bg-white/20" />
              ) : (
                <div className="vbs-tabular mt-1 flex items-baseline gap-2">
                  <span className="text-[36px] font-bold leading-none">
                    {formatNumberVN(overview?.availableXp ?? 0, 0)}
                  </span>
                  <span className="text-[14px] font-semibold text-accent">XP</span>
                </div>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold text-white">
              <Star className="h-3.5 w-3.5 text-accent" />
              {overview?.myRank
                ? `Hạng #${formatNumberVN(overview.myRank, 0)}`
                : 'Chưa xếp hạng'}
            </span>
          </div>

          <div className="vbs-tabular mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-[12px] text-white/85">
            <span>
              Kỳ {LEADERBOARD_PERIOD_LABELS_VN[period].toLocaleLowerCase('vi')}:{' '}
              <strong className="font-bold text-white">
                {formatNumberVN(overview?.myPeriodXp ?? 0, 0)} XP
              </strong>
            </span>
            <span>
              {remainingToMilestone !== null ? (
                <>
                  Còn <strong className="font-bold text-accent">{formatNumberVN(remainingToMilestone, 0)} XP</strong> tới mốc mới
                </>
              ) : (
                <>
                  Lũy kế: <strong className="font-bold text-white">{formatNumberVN(overview?.totalEarnedXp ?? 0, 0)} XP</strong>
                </>
              )}
            </span>
          </div>
        </div>

        {/* 3 Thẻ chỉ số phụ bên phải */}
        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
          <article className="vbs-card flex flex-col justify-between p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-vbs-muted">Thứ hạng Đơn vị</span>
              <span className="grid h-9 w-9 place-items-center rounded-[9px] bg-brand-50 text-brand">
                <Building2 className="h-4 w-4" />
              </span>
            </div>
            {leaderboardQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <div className="mt-2">
                <div className="vbs-tabular text-[22px] font-bold text-vbs-text">
                  {overview?.myUnitRank
                    ? `Hạng #${formatNumberVN(overview.myUnitRank, 0)}`
                    : 'Top TKV'}
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-vbs-muted">
                  {overview?.orgName || 'Đơn vị của bạn'}
                </div>
              </div>
            )}
          </article>

          <article className="vbs-card flex flex-col justify-between p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-vbs-muted">Huy hiệu VBS–TKV</span>
              <span className="grid h-9 w-9 place-items-center rounded-[9px] bg-accent-50 text-[#A87114]">
                <Award className="h-4 w-4" />
              </span>
            </div>
            {leaderboardQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <div className="mt-2">
                <div className="vbs-tabular text-[22px] font-bold text-vbs-text">
                  {formatNumberVN(overview?.earnedBadgesCount ?? 0, 0)} /{' '}
                  {formatNumberVN(overview?.totalBadgesCount ?? 5, 0)}
                </div>
                <div className="mt-0.5 text-[11.5px] text-vbs-muted">
                  Huy hiệu thành tích đã mở khóa
                </div>
              </div>
            )}
          </article>

          <article className="vbs-card flex flex-col justify-between p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-vbs-muted">Tổng XP Tích lũy</span>
              <span className="grid h-9 w-9 place-items-center rounded-[9px] bg-success-50 text-success">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            {leaderboardQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <div className="mt-2">
                <div className="vbs-tabular text-[22px] font-bold text-vbs-text">
                  {formatNumberVN(overview?.totalEarnedXp ?? 0, 0)} XP
                </div>
                <div className="vbs-tabular mt-0.5 text-[11.5px] text-vbs-muted">
                  Đã đổi quà: {formatNumberVN(overview?.redeemedXp ?? 0, 0)} XP
                </div>
              </div>
            )}
          </article>
        </div>
      </section>

      {/* Banner lỗi kết nối API nếu có (trừ Tab AI Tutor hoạt động độc lập) */}
      {leaderboardQuery.isError && activeTab !== 'AI_TUTOR' ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-vbs border border-danger/35 bg-danger-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="text-[13px]">
              <div className="font-bold text-danger">
                Không thể tải dữ liệu Bảng xếp hạng & Sổ cái XP
              </div>
              <div className="mt-0.5 text-vbs-text">
                {extractPhase3Error(leaderboardQuery.error).message}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void leaderboardQuery.refetch()}
            className="vbs-btn vbs-btn-secondary self-start sm:self-center"
          >
            <RefreshCw className="h-4 w-4" />
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Thanh điều hướng 4 Tab rõ ràng */}
      <div
        role="tablist"
        aria-label="Các phân mục Xếp hạng, Huy hiệu, Đổi quà & Trợ giảng AI"
        className="flex flex-wrap gap-1.5 rounded-vbs border border-vbs-border bg-vbs-surface p-1.5 shadow-vbs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.key}`}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-[9px] px-3.5 py-2 text-[13px] font-semibold transition-all sm:flex-initial',
                selected
                  ? 'bg-brand text-white shadow-[0_2px_8px_rgba(28,73,140,0.22)]'
                  : 'text-vbs-muted hover:bg-brand-50 hover:text-brand'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badgeText ? (
                <span
                  className={cn(
                    'vbs-tabular rounded-full px-2 py-0.5 text-[11px] font-bold leading-none',
                    selected
                      ? 'bg-white/20 text-white'
                      : tab.key === 'AI_TUTOR'
                        ? 'bg-accent-50 text-[#A87114]'
                        : 'bg-[#EEF1F6] text-vbs-muted'
                  )}
                >
                  {tab.badgeText}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Nội dung từng Tab */}
      <div
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
      >
        {activeTab === 'RANKING' ? (
          <LeaderboardRankingTab
            period={period}
            onPeriodChange={setPeriod}
            rankings={overview?.rankings ?? []}
            unitRankings={overview?.unitRankings ?? []}
            orgName={overview?.orgName ?? ''}
            loading={leaderboardQuery.isLoading}
          />
        ) : null}

        {activeTab === 'BADGES_LEDGER' ? (
          <BadgesAndXpLedgerTab
            badges={overview?.badges ?? []}
            earnedBadgesCount={overview?.earnedBadgesCount ?? 0}
            totalBadgesCount={overview?.totalBadgesCount ?? 5}
            recentTransactions={overview?.recentTransactions ?? []}
            totalEarnedXp={overview?.totalEarnedXp ?? 0}
            redeemedXp={overview?.redeemedXp ?? 0}
            availableXp={overview?.availableXp ?? 0}
            loading={leaderboardQuery.isLoading}
          />
        ) : null}

        {activeTab === 'REWARDS' ? (
          <RewardsRedemptionTab
            rewards={overview?.rewards ?? []}
            myRedemptions={overview?.myRedemptions ?? []}
            availableXp={overview?.availableXp ?? 0}
            redeemedXp={overview?.redeemedXp ?? 0}
            loading={leaderboardQuery.isLoading}
            onRedeemedSuccess={() => invalidateLeaderboard()}
            onRefreshRequested={() => invalidateLeaderboard()}
          />
        ) : null}

        {activeTab === 'AI_TUTOR' ? <AiSafetyTutorTab /> : null}
      </div>

      {/* Gợi ý nhanh chuyển sang Trợ giảng AI khi đang ở các tab Gamification */}
      {activeTab !== 'AI_TUTOR' ? (
        <div className="vbs-card flex flex-col items-start justify-between gap-3 border-brand/20 bg-brand-50/45 px-5 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-[13px] text-vbs-text">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" />
            <span>
              Cần ôn tập nhanh trước kỳ thi sát hạch để tích lũy thêm điểm XP? Tra cứu ngay{' '}
              <strong className="font-semibold text-brand">
                Trợ giảng AI Quy chuẩn An toàn Mỏ (RAG Nội bộ)
              </strong>
              .
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('AI_TUTOR')}
            className="vbs-btn vbs-btn-secondary min-h-[34px] px-3.5 py-1.5 text-[12.5px]"
          >
            <Bot className="h-4 w-4 text-brand" />
            Mở Trợ giảng AI
          </button>
        </div>
      ) : null}
    </div>
  );
}
