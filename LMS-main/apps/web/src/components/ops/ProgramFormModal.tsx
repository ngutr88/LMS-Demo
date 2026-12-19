'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Save } from 'lucide-react';
import {
  CreateProgramSchema,
  PROGRAM_STATUSES,
  PROGRAM_STATUS_LABELS_VN,
  type CreateProgramDto,
  type ProgramDto,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';

const DEFAULT_CATEGORIES = [
  'An toàn & kỹ thuật mỏ',
  'Quản trị & kinh doanh',
  'Kỹ năng mềm & Lãnh đạo',
  'Chính trị & văn hóa DN',
  'Chuyển đổi số & CNTT',
];

const DEFAULT_PROGRAM_TYPES = [
  'Sát hạch định kỳ',
  'Bồi dưỡng nghiệp vụ',
  'Nâng bậc thợ',
  'Đào tạo chức danh',
  'Hội nhập nhân sự mới',
];

export interface ProgramFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialProgram?: ProgramDto | null;
  defaultCategory?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: CreateProgramDto) => Promise<void> | void;
}

export function ProgramFormModal({
  open,
  mode,
  initialProgram,
  defaultCategory,
  submitting = false,
  onClose,
  onSubmit,
}: ProgramFormModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateProgramDto>({
    resolver: zodResolver(CreateProgramSchema),
    defaultValues: {
      code: '',
      name: '',
      category: defaultCategory || DEFAULT_CATEGORIES[0],
      programType: 'Bồi dưỡng nghiệp vụ',
      description: '',
      status: 'ACTIVE',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialProgram) {
      reset({
        code: initialProgram.code,
        name: initialProgram.name,
        category: initialProgram.category,
        programType: initialProgram.programType || 'Bồi dưỡng nghiệp vụ',
        description: initialProgram.description ?? '',
        status: initialProgram.status,
      });
    } else {
      reset({
        code: '',
        name: '',
        category: defaultCategory || DEFAULT_CATEGORIES[0],
        programType: 'Bồi dưỡng nghiệp vụ',
        description: '',
        status: 'ACTIVE',
      });
    }
  }, [open, mode, initialProgram, defaultCategory, reset]);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={mode === 'create' ? 'Thêm chương trình đào tạo mới' : 'Chỉnh sửa chương trình đào tạo'}
      description="Chương trình đào tạo thuộc phân nhóm Chủ đề chuẩn của Trường QTKD Vinacomin (VBS)."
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
            form="program-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {mode === 'create' ? 'Tạo chương trình' : 'Lưu thay đổi'}
          </button>
        </>
      }
    >
      <form
        id="program-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            ...vals,
            description: vals.description?.trim() ? vals.description.trim() : null,
          })
        )}
        className="space-y-3.5"
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="prg-code" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Mã chương trình <span className="text-danger">*</span>
            </label>
            <input
              id="prg-code"
              type="text"
              placeholder="Ví dụ: PRG-ATLD-01"
              {...register('code')}
              className="vbs-input"
            />
            {errors.code ? (
              <p className="mt-1 text-[12px] text-danger">{errors.code.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="prg-status" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Trạng thái
            </label>
            <select id="prg-status" {...register('status')} className="vbs-input">
              {PROGRAM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PROGRAM_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="prg-name" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
            Tên chương trình đào tạo <span className="text-danger">*</span>
          </label>
          <input
            id="prg-name"
            type="text"
            placeholder="Ví dụ: An toàn lao động hầm lò & Sát hạch định kỳ"
            {...register('name')}
            className="vbs-input"
          />
          {errors.name ? (
            <p className="mt-1 text-[12px] text-danger">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="prg-category"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Phân nhóm chủ đề <span className="text-danger">*</span>
            </label>
            <input
              id="prg-category"
              type="text"
              list="vbs-program-categories"
              placeholder="Nhập hoặc chọn chủ đề..."
              {...register('category')}
              className="vbs-input"
            />
            <datalist id="vbs-program-categories">
              {DEFAULT_CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            {errors.category ? (
              <p className="mt-1 text-[12px] text-danger">{errors.category.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="prg-type" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Loại hình đào tạo
            </label>
            <input
              id="prg-type"
              type="text"
              list="vbs-program-types"
              placeholder="Bồi dưỡng nghiệp vụ"
              {...register('programType')}
              className="vbs-input"
            />
            <datalist id="vbs-program-types">
              {DEFAULT_PROGRAM_TYPES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            {errors.programType ? (
              <p className="mt-1 text-[12px] text-danger">{errors.programType.message}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label htmlFor="prg-desc" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
            Mô tả mục tiêu &amp; đối tượng áp dụng
          </label>
          <textarea
            id="prg-desc"
            rows={3}
            placeholder="Mô tả phạm vi áp dụng cho cán bộ, kỹ sư, công nhân mỏ thuộc các đơn vị thành viên TKV..."
            {...register('description')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.description ? (
            <p className="mt-1 text-[12px] text-danger">{errors.description.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
