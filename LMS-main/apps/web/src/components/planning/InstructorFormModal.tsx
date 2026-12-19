'use client';

import React, { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BookOpen,
  Building2,
  Calendar,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Save,
  Users,
} from 'lucide-react';
import {
  INSTRUCTOR_TYPES,
  UpsertInstructorProfileSchema,
  type InstructorProfileDto,
  type UpsertInstructorProfileDto,
  type UserDto,
} from '@lms/shared-types';
import { formatNumberVN, getInitialsVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import {
  INSTRUCTOR_TYPE_DISPLAY_LABELS_VN,
  InstructorTypeBadge,
  StarRatingDisplay,
  formatVndFull,
} from './planning-helpers';

const DEFAULT_SPECIALTIES = [
  'An toàn vệ sinh lao động & Kỹ thuật thông gió mỏ',
  'Kỹ thuật khai thác hầm lò & Cơ giới hóa',
  'Cơ điện mỏ & Phòng chống cháy nổ khí Mê-tan',
  'Quản trị sản xuất & Định mức kinh tế kỹ thuật TKV',
  'Kỹ năng lãnh đạo & Quản lý cấp trung',
  'Quản trị tài chính, Đấu thầu & Đầu tư',
  'Chuyển đổi số & Tự động hóa công nghiệp mỏ',
];

/* ============================================================================
 * 1. Modal Thêm / Cập nhật Hồ sơ Giảng viên (upsertInstructor)
 * ========================================================================== */

export interface InstructorFormModalProps {
  open: boolean;
  editingInstructor: InstructorProfileDto | null;
  existingInstructors: InstructorProfileDto[];
  candidateUsers: UserDto[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: UpsertInstructorProfileDto) => Promise<void> | void;
}

export function InstructorFormModal({
  open,
  editingInstructor,
  existingInstructors,
  candidateUsers,
  submitting = false,
  onClose,
  onSubmit,
}: InstructorFormModalProps) {
  const userOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const u of candidateUsers) {
      const codePart = u.employeeCode ? `${u.employeeCode} · ` : '';
      const orgPart = u.orgName ? ` (${u.orgName})` : '';
      map.set(u.id, {
        id: u.id,
        label: `${codePart}${u.fullName}${orgPart}`,
      });
    }
    for (const inst of existingInstructors) {
      if (!map.has(inst.userId)) {
        const codePart = inst.employeeCode ? `${inst.employeeCode} · ` : '';
        const orgPart = inst.orgName ? ` (${inst.orgName})` : '';
        map.set(inst.userId, {
          id: inst.userId,
          label: `${codePart}${inst.fullName}${orgPart}`,
        });
      }
    }
    return Array.from(map.values());
  }, [candidateUsers, existingInstructors]);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<UpsertInstructorProfileDto>({
    resolver: zodResolver(UpsertInstructorProfileSchema),
    defaultValues: {
      userId: '',
      instructorType: 'INTERNAL',
      specialty: DEFAULT_SPECIALTIES[0],
      hourlyRate: 450_000,
      bio: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingInstructor) {
      reset({
        userId: editingInstructor.userId,
        instructorType: editingInstructor.instructorType,
        specialty: editingInstructor.specialty,
        hourlyRate: editingInstructor.hourlyRate,
        bio: editingInstructor.bio ?? '',
      });
    } else {
      const existingIds = new Set(existingInstructors.map((i) => i.userId));
      const firstUnassigned =
        userOptions.find((u) => !existingIds.has(u.id)) ?? userOptions[0];
      reset({
        userId: firstUnassigned?.id ?? '',
        instructorType: 'INTERNAL',
        specialty: DEFAULT_SPECIALTIES[0],
        hourlyRate: 450_000,
        bio: '',
      });
    }
  }, [open, editingInstructor, existingInstructors, userOptions, reset]);

  const watchedRate = watch('hourlyRate');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={
        editingInstructor
          ? `Cập nhật hồ sơ giảng viên — ${editingInstructor.fullName}`
          : 'Thiết lập Hồ sơ Giảng viên Cơ hữu / Thỉnh giảng'
      }
      description="Quản lý phân loại đội ngũ giảng viên Trường VBS, chuyên môn phụ trách và định mức thù lao theo giờ giảng."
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
            form="upsert-instructor-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {editingInstructor ? 'Lưu cập nhật hồ sơ' : 'Lưu hồ sơ giảng viên'}
          </button>
        </>
      }
    >
      <form
        id="upsert-instructor-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            userId: vals.userId.trim(),
            instructorType: vals.instructorType ?? 'INTERNAL',
            specialty: vals.specialty.trim(),
            hourlyRate: Number(vals.hourlyRate) || 0,
            bio: vals.bio?.trim() ? vals.bio.trim() : null,
          })
        )}
        className="space-y-4"
      >
        <div>
          <label
            htmlFor="inst-user-id"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tài khoản giảng viên trên hệ thống <span className="text-danger">*</span>
          </label>
          {editingInstructor ? (
            <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2.5 text-[13.5px] font-semibold text-vbs-text">
              {editingInstructor.fullName}
              {editingInstructor.employeeCode ? ` (${editingInstructor.employeeCode})` : ''}
              {editingInstructor.orgName ? ` — ${editingInstructor.orgName}` : ''}
              <input type="hidden" {...register('userId')} />
            </div>
          ) : userOptions.length > 0 ? (
            <select id="inst-user-id" {...register('userId')} className="vbs-input">
              <option value="">-- Chọn tài khoản cán bộ / giảng viên --</option>
              {userOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="inst-user-id"
              type="text"
              placeholder="Nhập mã định danh tài khoản giảng viên (userId)..."
              {...register('userId')}
              className="vbs-input"
            />
          )}
          {errors.userId ? (
            <p className="mt-1 text-[12px] text-danger">{errors.userId.message}</p>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="inst-type"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Phân loại giảng viên <span className="text-danger">*</span>
            </label>
            <select id="inst-type" {...register('instructorType')} className="vbs-input">
              {INSTRUCTOR_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {INSTRUCTOR_TYPE_DISPLAY_LABELS_VN[tp]}
                </option>
              ))}
            </select>
            {errors.instructorType ? (
              <p className="mt-1 text-[12px] text-danger">{errors.instructorType.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="inst-rate"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Định mức thù lao / giờ (VNĐ) <span className="text-danger">*</span>
            </label>
            <input
              id="inst-rate"
              type="number"
              min={0}
              step={50_000}
              {...register('hourlyRate', { valueAsNumber: true })}
              className="vbs-input"
            />
            <p className="vbs-tabular mt-1 text-[11.5px] font-medium text-brand">
              {formatVndFull(Number(watchedRate) || 0)} / giờ chuẩn
            </p>
            {errors.hourlyRate ? (
              <p className="mt-1 text-[12px] text-danger">{errors.hourlyRate.message}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor="inst-specialty"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Lĩnh vực chuyên môn giảng dạy <span className="text-danger">*</span>
          </label>
          <input
            id="inst-specialty"
            type="text"
            list="vbs-instructor-specialties"
            placeholder="Nhập hoặc chọn lĩnh vực chuyên môn..."
            {...register('specialty')}
            className="vbs-input"
          />
          <datalist id="vbs-instructor-specialties">
            {DEFAULT_SPECIALTIES.map((sp) => (
              <option key={sp} value={sp} />
            ))}
          </datalist>
          {errors.specialty ? (
            <p className="mt-1 text-[12px] text-danger">{errors.specialty.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="inst-bio"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Học hàm, học vị &amp; Kinh nghiệm thực tiễn
          </label>
          <textarea
            id="inst-bio"
            rows={3}
            placeholder="Tóm tắt trình độ chuyên môn, chứng chỉ sư phạm / huấn luyện viên ATLĐ và thâm niên công tác tại các đơn vị TKV..."
            {...register('bio')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.bio ? (
            <p className="mt-1 text-[12px] text-danger">{errors.bio.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

/* ============================================================================
 * 2. Modal Xem Hồ sơ Chi tiết & Thống kê Giảng dạy Giảng viên
 * ========================================================================== */

export interface InstructorDetailModalProps {
  open: boolean;
  instructor: InstructorProfileDto | null;
  onClose: () => void;
  onEdit: (instructor: InstructorProfileDto) => void;
}

export function InstructorDetailModal({
  open,
  instructor,
  onClose,
  onEdit,
}: InstructorDetailModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={instructor ? `Hồ sơ Giảng viên — ${instructor.fullName}` : 'Hồ sơ Giảng viên'}
      description="Thông tin chuyên môn, kết quả khảo sát đánh giá học viên và khối lượng giảng dạy tại VBS."
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <button type="button" onClick={onClose} className="vbs-btn vbs-btn-secondary">
            Đóng
          </button>
          {instructor ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(instructor);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Pencil className="h-4 w-4" />
              Cập nhật hồ sơ
            </button>
          ) : null}
        </>
      }
    >
      {instructor ? (
        <div className="space-y-4">
          <div className="flex items-start gap-4 rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
            <div
              className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-[18px] font-bold text-white ${
                instructor.instructorType === 'INTERNAL' ? 'bg-brand' : 'bg-accent'
              }`}
            >
              {getInitialsVN(instructor.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-bold text-vbs-text">{instructor.fullName}</h3>
                <InstructorTypeBadge type={instructor.instructorType} />
              </div>
              <p className="mt-1 text-[13px] font-semibold text-brand">{instructor.specialty}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-vbs-muted">
                {instructor.orgName ? (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-vbs-faint" />
                    {instructor.orgName}
                  </span>
                ) : null}
                {instructor.email ? (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-vbs-faint" />
                    {instructor.email}
                  </span>
                ) : null}
                {instructor.phone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-vbs-faint" />
                    {instructor.phone}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-vbs-border bg-white p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11.5px] text-vbs-faint">
                <BookOpen className="h-3.5 w-3.5" />
                Tổng lớp dạy
              </div>
              <strong className="vbs-tabular mt-1 block text-[18px] font-bold text-vbs-text">
                {formatNumberVN(instructor.totalClassesTaught ?? 0, 0)}
              </strong>
            </div>
            <div className="rounded-lg border border-vbs-border bg-white p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11.5px] text-vbs-faint">
                <Calendar className="h-3.5 w-3.5" />
                Đang phụ trách
              </div>
              <strong className="vbs-tabular mt-1 block text-[18px] font-bold text-brand">
                {formatNumberVN(instructor.activeClassesCount ?? 0, 0)}
              </strong>
            </div>
            <div className="rounded-lg border border-vbs-border bg-white p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11.5px] text-vbs-faint">
                <Users className="h-3.5 w-3.5" />
                Lượt học viên
              </div>
              <strong className="vbs-tabular mt-1 block text-[18px] font-bold text-vbs-text">
                {formatNumberVN(instructor.totalLearnersTaught ?? 0, 0)}
              </strong>
            </div>
            <div className="rounded-lg border border-vbs-border bg-white p-3 text-center">
              <div className="text-[11.5px] text-vbs-faint">Đánh giá TB</div>
              <div className="mt-1 flex justify-center">
                <StarRatingDisplay rating={instructor.avgRating} />
              </div>
            </div>
          </div>

          <div className="rounded-vbs border border-vbs-border bg-white p-3.5 text-[13px]">
            <div className="flex items-center justify-between border-b border-vbs-border pb-2.5">
              <span className="text-vbs-muted">Định mức thù lao giảng dạy chuẩn:</span>
              <strong className="vbs-tabular text-brand">
                {formatVndFull(instructor.hourlyRate)} / giờ
              </strong>
            </div>
            <div className="pt-2.5">
              <div className="mb-1 text-[12px] font-semibold text-vbs-muted">
                Tiểu sử chuyên môn &amp; Kinh nghiệm giảng dạy:
              </div>
              <p className="leading-relaxed text-vbs-text">
                {instructor.bio || 'Chưa cập nhật thuyết minh tiểu sử chi tiết.'}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
