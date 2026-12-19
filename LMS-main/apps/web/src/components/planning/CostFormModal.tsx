'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Save } from 'lucide-react';
import {
  COST_CATEGORIES,
  CreateClassCostSchema,
  type ClassDto,
  type CostCategory,
  type CostCategoryBreakdownDto,
  type CreateClassCostDto,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { COST_CATEGORY_DISPLAY_LABELS_VN, formatVndCompact, formatVndFull } from './planning-helpers';

/* ============================================================================
 * 1. Biểu đồ Donut SVG Nội bộ (0 CDN ngoài) Cơ cấu Chi phí Đào tạo
 *    Kế thừa trực tiếp màu nhận diện từ webapp/html/gv/chi-phi-dao-tao.html
 * ========================================================================== */

const CATEGORY_COLORS: Record<CostCategory, string> = {
  INSTRUCTOR: '#1c498c',
  MATERIAL_EQUIP: '#D99A2B',
  VENUE_OTHER: '#1F9D57',
};

export function CostBreakdownDonut({
  breakdown,
  totalActualCost,
}: {
  breakdown: CostCategoryBreakdownDto[];
  totalActualCost: number;
}) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;

  const normalizedItems = COST_CATEGORIES.map((cat) => {
    const found = breakdown.find((b) => b.costCategory === cat);
    const amount = found?.amount ?? 0;
    const pct =
      found?.percentage ??
      (totalActualCost > 0 ? Math.round((amount / totalActualCost) * 1000) / 10 : 0);
    return {
      costCategory: cat,
      label: COST_CATEGORY_DISPLAY_LABELS_VN[cat],
      amount,
      percentage: pct,
      itemCount: found?.itemCount ?? 0,
      color: CATEGORY_COLORS[cat],
    };
  });

  let cumulativeLength = 0;

  return (
    <div>
      <div className="relative mx-auto my-2 grid h-[168px] w-[168px] place-items-center">
        <svg
          viewBox="0 0 120 120"
          width="164"
          height="164"
          className="-rotate-90"
          role="img"
          aria-label="Biểu đồ cơ cấu chi phí đào tạo theo 3 nhóm khoản mục"
        >
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#EEF2F8"
            strokeWidth="18"
          />
          {totalActualCost > 0
            ? normalizedItems.map((seg) => {
                const segLength = (seg.amount / totalActualCost) * circumference;
                const dashArray = `${Math.max(0, segLength)} ${circumference}`;
                const dashOffset = -cumulativeLength;
                cumulativeLength += segLength;
                if (seg.amount <= 0) return null;
                return (
                  <circle
                    key={seg.costCategory}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                  />
                );
              })
            : null}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[10.5px] font-medium text-vbs-faint">Tổng thực chi</span>
          <strong className="vbs-tabular text-[13.5px] font-bold text-vbs-text">
            {formatVndCompact(totalActualCost)}
          </strong>
        </div>
      </div>

      <div className="mt-3 divide-y divide-vbs-border">
        {normalizedItems.map((item) => (
          <div
            key={item.costCategory}
            className="flex items-center justify-between gap-2 py-2.5 text-[12.5px]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-[3px]"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="truncate font-semibold text-vbs-text">{item.label}</div>
                <div className="vbs-tabular text-[11px] text-vbs-faint">
                  {formatNumberVN(item.itemCount, 0)} chứng từ · {formatVndFull(item.amount)}
                </div>
              </div>
            </div>
            <strong className="vbs-tabular shrink-0 text-[13px] font-bold text-vbs-text">
              {formatNumberVN(item.percentage, 1)}%
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. Modal Ghi nhận Khoản chi Đào tạo theo Lớp học (createTrainingCost)
 * ========================================================================== */

export interface CostFormModalProps {
  open: boolean;
  classes: ClassDto[];
  defaultClassId?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateClassCostDto) => Promise<void> | void;
}

export function CostFormModal({
  open,
  classes,
  defaultClassId = '',
  submitting = false,
  onClose,
  onSubmit,
}: CostFormModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateClassCostDto>({
    resolver: zodResolver(CreateClassCostSchema),
    defaultValues: {
      classId: defaultClassId,
      costCategory: 'INSTRUCTOR',
      amount: 15_000_000,
      recordedAt: todayIso,
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      classId: defaultClassId || classes[0]?.id || '',
      costCategory: 'INSTRUCTOR',
      amount: 15_000_000,
      recordedAt: todayIso,
      note: '',
    });
  }, [open, defaultClassId, classes, todayIso, reset]);

  const watchedAmount = watch('amount');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Ghi nhận Chi phí Đào tạo theo Lớp học"
      description="Hạch toán chi phí thù lao giảng viên, học liệu/thiết bị hoặc hội trường tổ chức lớp đào tạo."
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="create-training-cost-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu khoản chi
          </button>
        </>
      }
    >
      <form
        id="create-training-cost-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            classId: vals.classId.trim(),
            costCategory: vals.costCategory,
            amount: Number(vals.amount),
            recordedAt: vals.recordedAt?.trim() ? vals.recordedAt.trim() : undefined,
            note: vals.note?.trim() ? vals.note.trim() : null,
          })
        )}
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="cost-class-id"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Lớp học phát sinh chi phí <span className="text-danger">*</span>
          </label>
          {classes.length > 0 ? (
            <select id="cost-class-id" {...register('classId')} className="vbs-input">
              <option value="">-- Chọn lớp học đào tạo --</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  [{cls.code}] {cls.name}
                  {cls.hostOrgName ? ` (${cls.hostOrgName})` : ''}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="cost-class-id"
              type="text"
              placeholder="Nhập mã định danh lớp học (classId)..."
              {...register('classId')}
              className="vbs-input"
            />
          )}
          {errors.classId ? (
            <p className="mt-1 text-[12px] text-danger">{errors.classId.message}</p>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="cost-category"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Nhóm khoản mục chi phí <span className="text-danger">*</span>
            </label>
            <select id="cost-category" {...register('costCategory')} className="vbs-input">
              {COST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {COST_CATEGORY_DISPLAY_LABELS_VN[cat]}
                </option>
              ))}
            </select>
            {errors.costCategory ? (
              <p className="mt-1 text-[12px] text-danger">{errors.costCategory.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="cost-date"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ngày chứng từ / Ghi nhận
            </label>
            <input
              id="cost-date"
              type="date"
              {...register('recordedAt')}
              className="vbs-input"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="cost-amount"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Số tiền quyết toán / thực chi (VNĐ) <span className="text-danger">*</span>
          </label>
          <input
            id="cost-amount"
            type="number"
            min={1000}
            step={500_000}
            {...register('amount', { valueAsNumber: true })}
            className="vbs-input"
          />
          <p className="vbs-tabular mt-1 text-[12px] font-semibold text-brand">
            Số tiền bằng số chuẩn VN: {formatVndFull(Number(watchedAmount) || 0)}
          </p>
          {errors.amount ? (
            <p className="mt-1 text-[12px] text-danger">{errors.amount.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="cost-note"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Diễn giải chứng từ &amp; Nội dung chi
          </label>
          <textarea
            id="cost-note"
            rows={3}
            placeholder="Ví dụ: Thanh toán thù lao giảng dạy lý thuyết & hướng dẫn thực hành lò chợ (24 tiết × định mức VBS)..."
            {...register('note')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.note ? (
            <p className="mt-1 text-[12px] text-danger">{errors.note.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
