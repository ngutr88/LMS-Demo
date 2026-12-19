'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  HardHat,
  Loader2,
  PackageCheck,
  Sparkles,
  Ticket,
  Utensils,
} from 'lucide-react';
import {
  API_ERROR_DEFAULT_MESSAGES_VN,
  RedeemRewardSchema,
  REWARD_CATEGORIES,
  REWARD_CATEGORY_LABELS_VN,
  type RedeemRewardResponseDto,
  type RewardCategory,
  type RewardItemDto,
  type RewardRedemptionDto,
} from '@lms/shared-types';
import { apiClient, isLmsApiError } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  extractPhase3Error,
  RedemptionStatusBadge,
  RewardCategoryBadge,
} from './phase3-helpers';

export interface RewardsRedemptionTabProps {
  rewards: RewardItemDto[];
  myRedemptions: RewardRedemptionDto[];
  availableXp: number;
  redeemedXp: number;
  loading: boolean;
  onRedeemedSuccess: (result: RedeemRewardResponseDto) => void;
  onRefreshRequested: () => void;
}

function renderRewardCategoryIcon(category: RewardCategory) {
  switch (category) {
    case 'LEARNING_MATERIAL':
      return <BookOpen className="h-5 w-5" />;
    case 'CANTEEN_VOUCHER':
      return <Utensils className="h-5 w-5" />;
    case 'SAFETY_GEAR_GIFT':
      return <HardHat className="h-5 w-5" />;
    case 'HONOR_TITLE':
    default:
      return <Award className="h-5 w-5" />;
  }
}

export function RewardsRedemptionTab({
  rewards,
  myRedemptions,
  availableXp,
  redeemedXp,
  loading,
  onRedeemedSuccess,
  onRefreshRequested,
}: RewardsRedemptionTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | RewardCategory>('ALL');
  const [selectedReward, setSelectedReward] = useState<RewardItemDto | null>(null);
  const [redeemNote, setRedeemNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<{
    code?: string;
    title: string;
    message: string;
  } | null>(null);
  const [lastIssuedRedemption, setLastIssuedRedemption] = useState<RewardRedemptionDto | null>(
    null
  );
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);

  const filteredRewards = useMemo(() => {
    if (categoryFilter === 'ALL') return rewards;
    return rewards.filter((r) => r.category === categoryFilter);
  }, [rewards, categoryFilter]);

  const openConfirmModal = (reward: RewardItemDto) => {
    setSelectedReward(reward);
    setRedeemNote('');
    setModalError(null);
  };

  const closeConfirmModal = () => {
    if (submitting) return;
    setSelectedReward(null);
    setRedeemNote('');
    setModalError(null);
  };

  const handleCopyVoucher = async (redemption: RewardRedemptionDto) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(redemption.voucherCode);
      }
      setCopiedVoucherId(redemption.id);
      toast.success('Đã sao chép mã voucher', `Mã: ${redemption.voucherCode}`);
      window.setTimeout(() => {
        setCopiedVoucherId((prev) => (prev === redemption.id ? null : prev));
      }, 2200);
    } catch {
      toast.info('Mã voucher của bạn', redemption.voucherCode);
    }
  };

  const handleConfirmRedeem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedReward || submitting) return;

    const parsed = RedeemRewardSchema.safeParse({
      note: redeemNote.trim() ? redeemNote.trim() : undefined,
    });
    if (!parsed.success) {
      setModalError({
        title: 'Ghi chú đổi quà chưa hợp lệ',
        message: parsed.error.issues[0]?.message ?? 'Vui lòng kiểm tra lại ghi chú (tối đa 500 ký tự).',
      });
      return;
    }

    setSubmitting(true);
    setModalError(null);

    try {
      const response = await apiClient.gamification.redeemReward(selectedReward.id, parsed.data);
      const data = response.data;
      setLastIssuedRedemption(data.redemption);
      setSelectedReward(null);
      setRedeemNote('');
      toast.success(
        'Đổi quà thưởng thành công',
        `Đã cấp mã voucher ${data.redemption.voucherCode} (${selectedReward.name}).`
      );
      onRedeemedSuccess(data);
    } catch (err) {
      if (isLmsApiError(err) && err.code === 'REWARD_INSUFFICIENT_XP') {
        const msg =
          err.message || API_ERROR_DEFAULT_MESSAGES_VN.REWARD_INSUFFICIENT_XP;
        setModalError({
          code: 'REWARD_INSUFFICIENT_XP',
          title: 'Không đủ điểm kinh nghiệm khả dụng (409)',
          message: `${msg} Bạn cần thêm ${formatNumberVN(
            Math.max(0, selectedReward.xpCost - availableXp),
            0
          )} XP để đổi phần thưởng này.`,
        });
        toast.warning('Chưa đủ điểm XP khả dụng', msg);
        onRefreshRequested();
      } else if (isLmsApiError(err) && err.code === 'REWARD_OUT_OF_STOCK') {
        const msg =
          err.message || API_ERROR_DEFAULT_MESSAGES_VN.REWARD_OUT_OF_STOCK;
        setModalError({
          code: 'REWARD_OUT_OF_STOCK',
          title: 'Phần thưởng đã hết tồn kho (409)',
          message: `${msg} Hệ thống đã đồng bộ lại số lượng tồn kho mới nhất.`,
        });
        toast.error('Phần thưởng đã hết số lượng', msg);
        onRefreshRequested();
      } else {
        const extracted = extractPhase3Error(err, 'Không thể đổi phần thưởng lúc này.');
        setModalError({
          code: extracted.code,
          title: 'Đổi phần thưởng không thành công',
          message: extracted.message,
        });
        toast.error('Không thể đổi phần thưởng', extracted.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Thanh tóm tắt số dư XP khả dụng & Thông báo mã Voucher vừa phát hành */}
      <div className="vbs-card flex flex-col gap-4 bg-gradient-to-r from-brand to-[#143568] p-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[12.5px] font-medium text-white/80">
            Số dư điểm kinh nghiệm khả dụng để đổi học liệu & quà thưởng
          </div>
          <div className="vbs-tabular mt-1 flex items-baseline gap-2">
            <span className="text-[30px] font-bold leading-none">
              {formatNumberVN(availableXp, 0)}
            </span>
            <span className="text-[14px] font-semibold text-accent">XP khả dụng</span>
          </div>
          <div className="vbs-tabular mt-1.5 text-[12px] text-white/80">
            Đã quy đổi lũy kế: <strong className="font-semibold text-white">{formatNumberVN(redeemedXp, 0)} XP</strong> ·
            Voucher đã nhận: <strong className="font-semibold text-white">{formatNumberVN(myRedemptions.length, 0)}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-[10px] border border-white/15 bg-white/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-white/90">
            <div className="font-semibold text-white">Quy chế đổi thưởng VBS–TKV</div>
            <div>Điểm XP xếp hạng thi đua vẫn giữ nguyên lũy kế thành tích học tập của bạn.</div>
          </div>
        </div>
      </div>

      {/* Banner hiển thị ngay mã Voucher vừa đổi thành công */}
      {lastIssuedRedemption ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-vbs border border-success/35 bg-success-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            <div>
              <div className="text-[14px] font-bold text-vbs-text">
                Đổi quà thành công: {lastIssuedRedemption.rewardName}
              </div>
              <div className="mt-0.5 text-[13px] text-vbs-muted">
                Xuất trình mã voucher điện tử dưới đây tại Phòng Đào tạo VBS / Công đoàn đơn vị để nhận học liệu hoặc quà thưởng:
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <code className="rounded-lg border border-success/30 bg-white px-3.5 py-2 font-mono text-[14px] font-bold tracking-wider text-brand">
              {lastIssuedRedemption.voucherCode}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyVoucher(lastIssuedRedemption)}
              className="vbs-btn vbs-btn-secondary min-h-[38px] px-3 py-1.5 text-[12.5px]"
            >
              {copiedVoucherId === lastIssuedRedemption.id ? (
                <>
                  <Check className="h-4 w-4 text-success" />
                  Đã chép
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Sao chép
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}

      {/* Danh mục Học liệu & Quà thưởng */}
      <section className="vbs-card p-5">
        <div className="flex flex-col gap-3 border-b border-vbs-border pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <Gift className="h-5 w-5 text-accent" />
              Danh mục Học liệu & Quà thưởng Đổi điểm XP
            </h2>
            <p className="mt-0.5 text-[12.5px] text-vbs-muted">
              Chọn phần thưởng phù hợp với số dư XP khả dụng để nhận mã voucher điện tử tức thời.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={cn(
                'rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors',
                categoryFilter === 'ALL'
                  ? 'bg-brand text-white'
                  : 'border border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand hover:text-brand'
              )}
            >
              Tất cả ({rewards.length})
            </button>
            {REWARD_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  categoryFilter === cat
                    ? 'bg-brand text-white'
                    : 'border border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand hover:text-brand'
                )}
              >
                {REWARD_CATEGORY_LABELS_VN[cat]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : filteredRewards.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Gift className="h-6 w-6" />}
              title="Chưa có phần thưởng trong danh mục này"
              description="Vui lòng chọn danh mục quà thưởng khác hoặc quay lại sau đợt cập nhật học liệu mới."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredRewards.map((item) => {
              const outOfStock = !item.isActive || item.stockQuantity <= 0;
              const insufficientXp = availableXp < item.xpCost;
              return (
                <article
                  key={item.id}
                  className={cn(
                    'flex flex-col justify-between rounded-vbs border p-4 transition-colors',
                    outOfStock
                      ? 'border-vbs-border bg-vbs-surface2 opacity-75'
                      : 'border-vbs-border bg-vbs-surface hover:border-brand/45'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand">
                        {renderRewardCategoryIcon(item.category)}
                      </div>
                      <RewardCategoryBadge category={item.category} />
                    </div>

                    <div className="mt-3">
                      <div className="font-mono text-[11px] font-semibold text-vbs-faint">
                        {item.code}
                      </div>
                      <h3 className="mt-0.5 text-[15px] font-bold leading-snug text-vbs-text">
                        {item.name}
                      </h3>
                      {item.description ? (
                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-vbs-muted">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-vbs-border pt-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="vbs-tabular text-[17px] font-bold text-brand">
                          {formatNumberVN(item.xpCost, 0)} XP
                        </div>
                        <div className="vbs-tabular text-[11.5px] text-vbs-muted">
                          {outOfStock ? (
                            <span className="font-semibold text-danger">Hết tồn kho</span>
                          ) : (
                            <>
                              Còn lại:{' '}
                              <strong className="font-semibold text-vbs-text">
                                {formatNumberVN(item.stockQuantity, 0)}
                              </strong>{' '}
                              suất
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openConfirmModal(item)}
                        disabled={!item.isActive}
                        className={cn(
                          'vbs-btn min-h-[38px] px-4 py-2 text-[13px]',
                          outOfStock || insufficientXp
                            ? 'vbs-btn-secondary'
                            : 'vbs-btn-primary'
                        )}
                      >
                        <Sparkles className="h-4 w-4" />
                        {outOfStock
                          ? 'Hết quà'
                          : insufficientXp
                            ? `Thiếu ${formatNumberVN(item.xpCost - availableXp, 0)} XP`
                            : 'Đổi ngay'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Danh sách Mã Voucher đã đổi (myRedemptions) */}
      <section className="vbs-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <Ticket className="h-5 w-5 text-brand" />
              Mã Voucher & Lịch sử Đổi thưởng của tôi
            </h2>
            <p className="mt-0.5 text-[12.5px] text-vbs-muted">
              Lưu trữ toàn bộ mã voucher học liệu, phiếu ăn ca và quà tặng ATLĐ bạn đã quy đổi
            </p>
          </div>
          <Badge variant="brand">{formatNumberVN(myRedemptions.length, 0)} voucher</Badge>
        </div>

        {loading ? (
          <div className="space-y-2.5 p-5">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : myRedemptions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<PackageCheck className="h-6 w-6" />}
              title="Bạn chưa đổi phần thưởng nào"
              description="Chọn một phần thưởng ở danh mục phía trên và nhấn 'Đổi ngay' để nhận mã voucher điện tử."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[12px] font-semibold uppercase tracking-wide text-vbs-muted">
                  <th className="px-5 py-3">Mã Voucher</th>
                  <th className="px-4 py-3">Phần thưởng</th>
                  <th className="px-4 py-3">Danh mục</th>
                  <th className="px-4 py-3 text-right">Điểm đã đổi</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3">Thời gian đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border text-[13.5px]">
                {myRedemptions.map((red) => (
                  <tr key={red.id} className="transition-colors hover:bg-vbs-surface2">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <code className="rounded-md border border-brand/20 bg-brand-50 px-2.5 py-1 font-mono text-[12.5px] font-bold text-brand">
                          {red.voucherCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyVoucher(red)}
                          aria-label={`Sao chép mã voucher ${red.voucherCode}`}
                          title="Sao chép mã voucher"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-vbs-border bg-white text-vbs-muted transition-colors hover:border-brand hover:text-brand"
                        >
                          {copiedVoucherId === red.id ? (
                            <Check className="h-3.5 w-3.5 text-success" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-vbs-text">{red.rewardName}</div>
                      <div className="text-[11.5px] text-vbs-muted">
                        Mã quà: <span className="font-mono">{red.rewardCode}</span>
                        {red.note ? ` · Ghi chú: ${red.note}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RewardCategoryBadge category={red.category} />
                    </td>
                    <td className="vbs-tabular whitespace-nowrap px-4 py-3 text-right font-bold text-danger">
                      -{formatNumberVN(red.xpSpent, 0)} XP
                    </td>
                    <td className="px-4 py-3">
                      <RedemptionStatusBadge status={red.status} />
                    </td>
                    <td className="vbs-tabular whitespace-nowrap px-5 py-3 text-[12.5px] text-vbs-muted">
                      {formatDateTimeVN(red.redeemedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Xác nhận Đổi điểm XP nhận học liệu / quà thưởng */}
      <Modal
        open={Boolean(selectedReward)}
        onClose={closeConfirmModal}
        title="Xác nhận đổi điểm XP nhận phần thưởng"
        description="Hệ thống sẽ khấu trừ điểm XP khả dụng và phát hành mã voucher điện tử định danh cho tài khoản của bạn."
        maxWidthClassName="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={closeConfirmModal}
              disabled={submitting}
              className="vbs-btn vbs-btn-secondary"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              form="redeem-reward-confirm-form"
              disabled={submitting}
              className="vbs-btn vbs-btn-primary"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang xử lý đổi quà...
                </>
              ) : (
                <>
                  <Gift className="h-4 w-4" />
                  Xác nhận đổi ngay
                </>
              )}
            </button>
          </>
        }
      >
        {selectedReward ? (
          <form id="redeem-reward-confirm-form" onSubmit={(e) => void handleConfirmRedeem(e)} className="space-y-4">
            {modalError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/35 bg-danger-50 p-3.5 text-[13px]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <div className="min-w-0">
                  <div className="font-bold text-danger">{modalError.title}</div>
                  <div className="mt-0.5 text-vbs-text">{modalError.message}</div>
                  {modalError.code ? (
                    <div className="mt-1 font-mono text-[11px] text-vbs-muted">
                      Mã phản hồi: {modalError.code}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] font-semibold text-vbs-faint">
                    {selectedReward.code}
                  </div>
                  <h3 className="mt-0.5 text-[15.5px] font-bold text-vbs-text">
                    {selectedReward.name}
                  </h3>
                </div>
                <RewardCategoryBadge category={selectedReward.category} />
              </div>
              {selectedReward.description ? (
                <p className="mt-2 text-[12.5px] leading-relaxed text-vbs-muted">
                  {selectedReward.description}
                </p>
              ) : null}
              <div className="mt-2.5 text-[12px] text-vbs-muted">
                Tồn kho hiện tại:{' '}
                <strong
                  className={cn(
                    'vbs-tabular font-semibold',
                    selectedReward.stockQuantity > 0 ? 'text-vbs-text' : 'text-danger'
                  )}
                >
                  {formatNumberVN(selectedReward.stockQuantity, 0)} suất
                </strong>
              </div>
            </div>

            <div className="vbs-tabular space-y-2 rounded-vbs border border-vbs-border px-4 py-3 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-vbs-muted">Điểm XP khả dụng hiện tại</span>
                <strong className="font-semibold text-vbs-text">
                  {formatNumberVN(availableXp, 0)} XP
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-vbs-muted">Mức điểm quy đổi phần thưởng</span>
                <strong className="font-semibold text-danger">
                  -{formatNumberVN(selectedReward.xpCost, 0)} XP
                </strong>
              </div>
              <div className="flex items-center justify-between border-t border-vbs-border pt-2">
                <span className="font-semibold text-vbs-text">Số dư XP khả dụng còn lại (dự kiến)</span>
                <strong
                  className={cn(
                    'text-[14.5px] font-bold',
                    availableXp >= selectedReward.xpCost ? 'text-brand' : 'text-danger'
                  )}
                >
                  {formatNumberVN(availableXp - selectedReward.xpCost, 0)} XP
                </strong>
              </div>
            </div>

            <div>
              <label
                htmlFor="redeem-note-input"
                className="mb-1.5 block text-[13px] font-medium text-vbs-muted"
              >
                Ghi chú nhận học liệu / quà thưởng (tùy chọn)
              </label>
              <textarea
                id="redeem-note-input"
                rows={2}
                maxLength={500}
                value={redeemNote}
                onChange={(e) => setRedeemNote(e.target.value)}
                placeholder="Ví dụ: Nhận tại Phân xưởng Khai thác 3 hoặc Phòng Đào tạo VBS..."
                className="vbs-input h-auto py-2.5 text-[13px]"
              />
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
