'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, Save, Send, XCircle } from 'lucide-react';
import {
  ANNUAL_PLAN_ITEM_STATUSES,
  ANNUAL_PLAN_ITEM_STATUS_LABELS_VN,
  ApproveAnnualPlanSchema,
  CreateAnnualPlanSchema,
  PLAN_QUARTERS,
  PLAN_QUARTER_LABELS_VN,
  UpsertAnnualPlanItemSchema,
  type AnnualPlanDto,
  type AnnualPlanItemDto,
  type AnnualPlanItemStatus,
  type ApproveAnnualPlanDto,
  type CreateAnnualPlanDto,
  type ProgramDto,
  type UpsertAnnualPlanItemDto,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { formatVndFull, type FlatOrgOption } from './planning-helpers';

/* ============================================================================
 * 1. Modal Tạo Kế hoạch Đào tạo Năm mới (createAnnualPlan)
 * ========================================================================== */

export interface CreateAnnualPlanModalProps {
  open: boolean;
  existingYears?: number[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAnnualPlanDto) => Promise<void> | void;
}

export function CreateAnnualPlanModal({
  open,
  existingYears = [],
  submitting = false,
  onClose,
  onSubmit,
}: CreateAnnualPlanModalProps) {
  const suggestedYear = (() => {
    const current = new Date().getFullYear();
    if (!existingYears.includes(current)) return current;
    if (!existingYears.includes(current + 1)) return current + 1;
    return Math.max(...existingYears, current) + 1;
  })();

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateAnnualPlanDto>({
    resolver: zodResolver(CreateAnnualPlanSchema),
    defaultValues: {
      year: suggestedYear,
      title: `Kế hoạch đào tạo & bồi dưỡng nguồn nhân lực TKV năm ${suggestedYear}`,
      totalBudget: 5_000_000_000,
      status: 'DRAFT',
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      year: suggestedYear,
      title: `Kế hoạch đào tạo & bồi dưỡng nguồn nhân lực TKV năm ${suggestedYear}`,
      totalBudget: 5_000_000_000,
      status: 'DRAFT',
      note: '',
    });
  }, [open, suggestedYear, reset]);

  const watchedBudget = watch('totalBudget');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Khởi tạo Kế hoạch Đào tạo Năm mới"
      description="Thiết lập hạn mức ngân sách đào tạo năm của Trường QTKD Vinacomin (VBS) để phân bổ chỉ tiêu theo Quý Q1..Q4."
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
            form="create-annual-plan-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Tạo kế hoạch năm
          </button>
        </>
      }
    >
      <form
        id="create-annual-plan-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            ...vals,
            title: vals.title?.trim() ? vals.title.trim() : null,
            note: vals.note?.trim() ? vals.note.trim() : null,
          })
        )}
        className="space-y-4"
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="plan-year"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Năm kế hoạch <span className="text-danger">*</span>
            </label>
            <input
              id="plan-year"
              type="number"
              min={2020}
              max={2100}
              {...register('year', { valueAsNumber: true })}
              className="vbs-input"
            />
            {errors.year ? (
              <p className="mt-1 text-[12px] text-danger">{errors.year.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="plan-budget"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Tổng ngân sách năm (VNĐ) <span className="text-danger">*</span>
            </label>
            <input
              id="plan-budget"
              type="number"
              min={0}
              step={10_000_000}
              {...register('totalBudget', { valueAsNumber: true })}
              className="vbs-input"
            />
            <p className="vbs-tabular mt-1 text-[11.5px] font-medium text-brand">
              Định dạng: {formatVndFull(Number(watchedBudget) || 0)}
            </p>
            {errors.totalBudget ? (
              <p className="mt-1 text-[12px] text-danger">{errors.totalBudget.message}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor="plan-title"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tiêu đề kế hoạch đào tạo năm
          </label>
          <input
            id="plan-title"
            type="text"
            placeholder="Ví dụ: Kế hoạch đào tạo an toàn & quản trị TKV năm 2027"
            {...register('title')}
            className="vbs-input"
          />
          {errors.title ? (
            <p className="mt-1 text-[12px] text-danger">{errors.title.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="plan-note"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Căn cứ lập kế hoạch / Thuyết minh tóm tắt
          </label>
          <textarea
            id="plan-note"
            rows={3}
            placeholder="Căn cứ nghị quyết & định hướng phát triển nguồn nhân lực Tập đoàn TKV..."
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

/* ============================================================================
 * 2. Modal Thêm / Cập nhật Dòng Kế hoạch Quý & Ngân sách (addAnnualPlanItem)
 * ========================================================================== */

export interface AnnualPlanItemModalProps {
  open: boolean;
  plan: AnnualPlanDto | null;
  editingItem?: AnnualPlanItemDto | null;
  programs: ProgramDto[];
  orgOptions: FlatOrgOption[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (planId: string, payload: UpsertAnnualPlanItemDto) => Promise<void> | void;
}

export function AnnualPlanItemModal({
  open,
  plan,
  editingItem,
  programs,
  orgOptions,
  submitting = false,
  onClose,
  onSubmit,
}: AnnualPlanItemModalProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<UpsertAnnualPlanItemDto>({
    resolver: zodResolver(UpsertAnnualPlanItemSchema),
    defaultValues: {
      programId: '',
      orgId: '',
      quarter: 'Q1',
      plannedClasses: 4,
      plannedLearners: 120,
      allocatedBudget: 180_000_000,
      status: 'NOT_STARTED',
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      const knownStatus = ANNUAL_PLAN_ITEM_STATUSES.includes(
        editingItem.status as AnnualPlanItemStatus
      )
        ? (editingItem.status as AnnualPlanItemStatus)
        : 'NOT_STARTED';
      reset({
        id: editingItem.id,
        programId: editingItem.programId,
        orgId: editingItem.orgId ?? '',
        quarter: editingItem.quarter,
        plannedClasses: editingItem.plannedClasses,
        plannedLearners: editingItem.plannedLearners ?? 0,
        allocatedBudget: editingItem.allocatedBudget,
        status: knownStatus,
        note: editingItem.note ?? '',
      });
    } else {
      reset({
        programId: programs[0]?.id ?? '',
        orgId: '',
        quarter: 'Q1',
        plannedClasses: 4,
        plannedLearners: 120,
        allocatedBudget: 180_000_000,
        status: 'NOT_STARTED',
        note: '',
      });
    }
  }, [open, editingItem, programs, reset]);

  const watchedBudget = watch('allocatedBudget');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={
        editingItem
          ? `Cập nhật dòng kế hoạch — Năm ${plan?.year ?? ''}`
          : `Thêm dòng kế hoạch Quý / Ngân sách — Năm ${plan?.year ?? ''}`
      }
      description="Phân bổ chỉ tiêu số lớp, lượt học viên và dự toán kinh phí đào tạo theo từng Quý Q1..Q4."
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
            form="annual-plan-item-form"
            disabled={submitting || !plan}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editingItem ? 'Cập nhật dòng kế hoạch' : 'Thêm vào kế hoạch năm'}
          </button>
        </>
      }
    >
      <form
        id="annual-plan-item-form"
        onSubmit={handleSubmit((vals) => {
          if (!plan) return;
          return onSubmit(plan.id, {
            ...vals,
            id: editingItem?.id,
            orgId: vals.orgId && vals.orgId.trim() ? vals.orgId.trim() : null,
            plannedLearners:
              vals.plannedLearners !== null && vals.plannedLearners !== undefined
                ? Number(vals.plannedLearners)
                : null,
            note: vals.note?.trim() ? vals.note.trim() : null,
          });
        })}
        className="space-y-3.5"
      >
        <div>
          <label
            htmlFor="item-program"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Chương trình đào tạo <span className="text-danger">*</span>
          </label>
          <select id="item-program" {...register('programId')} className="vbs-input">
            <option value="">-- Chọn chương trình đào tạo --</option>
            {programs.map((prg) => (
              <option key={prg.id} value={prg.id}>
                [{prg.code}] {prg.name} ({prg.category})
              </option>
            ))}
          </select>
          {errors.programId ? (
            <p className="mt-1 text-[12px] text-danger">{errors.programId.message}</p>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="item-quarter"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Quý triển khai <span className="text-danger">*</span>
            </label>
            <select id="item-quarter" {...register('quarter')} className="vbs-input">
              {PLAN_QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {PLAN_QUARTER_LABELS_VN[q]} ({q})
                </option>
              ))}
            </select>
            {errors.quarter ? (
              <p className="mt-1 text-[12px] text-danger">{errors.quarter.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="item-status"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Trạng thái tiến độ
            </label>
            <select id="item-status" {...register('status')} className="vbs-input">
              {ANNUAL_PLAN_ITEM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ANNUAL_PLAN_ITEM_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="item-org"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Đơn vị thụ hưởng / phối hợp (tùy chọn)
          </label>
          <select id="item-org" {...register('orgId')} className="vbs-input">
            <option value="">Toàn Tập đoàn TKV (42+ đơn vị thành viên)</option>
            {orgOptions.map((org) => (
              <option key={org.id} value={org.id}>
                {org.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="item-classes"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Chỉ tiêu số lớp <span className="text-danger">*</span>
            </label>
            <input
              id="item-classes"
              type="number"
              min={1}
              max={2000}
              {...register('plannedClasses', { valueAsNumber: true })}
              className="vbs-input"
            />
            {errors.plannedClasses ? (
              <p className="mt-1 text-[12px] text-danger">{errors.plannedClasses.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="item-learners"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Dự kiến học viên
            </label>
            <input
              id="item-learners"
              type="number"
              min={0}
              max={200000}
              {...register('plannedLearners', { valueAsNumber: true })}
              className="vbs-input"
            />
            {errors.plannedLearners ? (
              <p className="mt-1 text-[12px] text-danger">{errors.plannedLearners.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="item-budget"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ngân sách (VNĐ) <span className="text-danger">*</span>
            </label>
            <input
              id="item-budget"
              type="number"
              min={0}
              step={5_000_000}
              {...register('allocatedBudget', { valueAsNumber: true })}
              className="vbs-input"
            />
            <p className="vbs-tabular mt-1 text-[11px] font-medium text-brand">
              {formatVndFull(Number(watchedBudget) || 0)}
            </p>
            {errors.allocatedBudget ? (
              <p className="mt-1 text-[12px] text-danger">{errors.allocatedBudget.message}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor="item-note"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Ghi chú triển khai
          </label>
          <textarea
            id="item-note"
            rows={2}
            placeholder="Ví dụ: Tổ chức huấn luyện kết hợp sát hạch thực hành tại khu vực Cẩm Phả – Hạ Long..."
            {...register('note')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </div>
      </form>
    </Modal>
  );
}

/* ============================================================================
 * 3. Modal Trình duyệt / Phê duyệt / Từ chối Kế hoạch Đào tạo Năm (approveAnnualPlan)
 * ========================================================================== */

export interface ApproveAnnualPlanModalProps {
  open: boolean;
  plan: AnnualPlanDto | null;
  defaultAction: 'SUBMIT' | 'APPROVE' | 'REJECT';
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (planId: string, payload: ApproveAnnualPlanDto) => Promise<void> | void;
}

export function ApproveAnnualPlanModal({
  open,
  plan,
  defaultAction,
  submitting = false,
  onClose,
  onSubmit,
}: ApproveAnnualPlanModalProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<ApproveAnnualPlanDto>({
    resolver: zodResolver(ApproveAnnualPlanSchema),
    defaultValues: {
      action: defaultAction,
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      action: defaultAction,
      note: '',
    });
  }, [open, defaultAction, reset]);

  const currentAction = watch('action') ?? defaultAction;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={
        currentAction === 'SUBMIT'
          ? `Trình phê duyệt Kế hoạch đào tạo năm ${plan?.year ?? ''}`
          : currentAction === 'REJECT'
            ? `Yêu cầu chỉnh sửa Kế hoạch đào tạo năm ${plan?.year ?? ''}`
            : `Phê duyệt chính thức Kế hoạch đào tạo năm ${plan?.year ?? ''}`
      }
      description="Quyết định trình duyệt / phê duyệt được ghi nhận vào Nhật ký hệ thống bất biến (Audit Log)."
      maxWidthClassName="max-w-lg"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="submit"
            form="approve-annual-plan-form"
            disabled={submitting || !plan}
            className={`vbs-btn ${
              currentAction === 'REJECT'
                ? 'bg-danger text-white hover:bg-danger/90'
                : 'vbs-btn-primary'
            }`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : currentAction === 'SUBMIT' ? (
              <Send className="h-4 w-4" />
            ) : currentAction === 'REJECT' ? (
              <XCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {currentAction === 'SUBMIT'
              ? 'Xác nhận trình duyệt'
              : currentAction === 'REJECT'
                ? 'Trả lại chỉnh sửa'
                : 'Xác nhận phê duyệt'}
          </button>
        </>
      }
    >
      <form
        id="approve-annual-plan-form"
        onSubmit={handleSubmit((vals) => {
          if (!plan) return;
          return onSubmit(plan.id, {
            action: vals.action ?? defaultAction,
            note: vals.note?.trim() ? vals.note.trim() : null,
          });
        })}
        className="space-y-4"
      >
        {plan ? (
          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
            <div className="font-bold text-vbs-text">
              {plan.title || `Kế hoạch đào tạo năm ${plan.year}`}
            </div>
            <div className="vbs-tabular mt-1 text-[12.5px] text-vbs-muted">
              Tổng ngân sách: <strong className="text-brand">{formatVndFull(plan.totalBudget)}</strong>{' '}
              · Đã phân bổ:{' '}
              <strong className="text-vbs-text">
                {formatVndFull(plan.allocatedBudgetTotal ?? 0)}
              </strong>{' '}
              · {plan.items.length} dòng kế hoạch
            </div>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="approve-plan-action"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Thao tác xử lý
          </label>
          <select id="approve-plan-action" {...register('action')} className="vbs-input">
            <option value="SUBMIT">Trình Lãnh đạo xem xét phê duyệt (SUBMIT)</option>
            <option value="APPROVE">Phê duyệt ban hành chính thức (APPROVE)</option>
            <option value="REJECT">Từ chối / Yêu cầu bổ sung chỉnh sửa (REJECT)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="approve-plan-note"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Ý kiến chỉ đạo / Ghi chú tờ trình
          </label>
          <textarea
            id="approve-plan-note"
            rows={3}
            placeholder="Nhập số hiệu tờ trình, quyết định hoặc nội dung yêu cầu điều chỉnh..."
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
