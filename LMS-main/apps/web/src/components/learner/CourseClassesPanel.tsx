'use client';

import React from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Monitor,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ClassDto } from '@lms/shared-types';
import { formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import {
  CLASS_STATUS_BADGE_VARIANT,
  DELIVERY_MODE_SHORT_VN,
  ENROLLMENT_STATUS_BADGE_VARIANT,
  getClassStatusLabel,
  getEnrollmentStatusLabel,
} from './learner-helpers';

export interface CourseClassesPanelProps {
  classes: ClassDto[];
  selectedClassId: string | null;
  onSelectClass: (classId: string) => void;
  onOpenEnrollModal: (cls: ClassDto) => void;
  isLoading?: boolean;
}

export function CourseClassesPanel({
  classes,
  selectedClassId,
  onSelectClass,
  onOpenEnrollModal,
  isLoading = false,
}: CourseClassesPanelProps) {
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? classes[0] ?? null;

  if (isLoading) {
    return (
      <section className="vbs-card p-5">
        <div className="mb-3 h-5 w-44 animate-pulse rounded bg-[#E6ECF5]" />
        <div className="space-y-2.5">
          <div className="h-28 animate-pulse rounded-[10px] bg-[#E6ECF5]" />
          <div className="h-28 animate-pulse rounded-[10px] bg-[#E6ECF5]" />
        </div>
      </section>
    );
  }

  return (
    <section className="vbs-card p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <h2 className="text-[16px] font-bold text-vbs-text">Lớp học đang mở đăng ký</h2>
        <span className="vbs-tabular rounded-full bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-brand">
          {classes.length} lớp
        </span>
      </div>

      {classes.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="Chưa có lớp học mở đăng ký"
          description="Hiện chưa có đợt lớp nào mở cổng đăng ký cho khóa học này. Vui lòng quay lại sau hoặc liên hệ Phòng Đào tạo VBS."
          className="px-4 py-7"
        />
      ) : (
        <>
          <div className="space-y-2.5" role="radiogroup" aria-label="Chọn lớp học để đăng ký">
            {classes.map((cls) => {
              const isSelected = selectedClass?.id === cls.id;
              const enrolledCount = cls.enrolledCount ?? cls.activeCount ?? 0;
              const isFull = cls.maxLearners > 0 && enrolledCount >= cls.maxLearners;
              const capacityPct =
                cls.maxLearners > 0 ? Math.min(100, Math.round((enrolledCount / cls.maxLearners) * 100)) : 0;
              const myStatus = cls.myEnrollmentStatus ?? null;

              return (
                <button
                  key={cls.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onSelectClass(cls.id)}
                  className={cn(
                    'w-full rounded-[10px] border p-3.5 text-left transition-all',
                    isSelected
                      ? 'border-brand bg-brand-50/45 ring-2 ring-brand/15'
                      : 'border-vbs-border bg-vbs-surface hover:border-vbs-borderStrong hover:bg-vbs-surface2'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-brand ring-1 ring-brand/20">
                          {cls.code}
                        </span>
                        <Badge
                          variant={CLASS_STATUS_BADGE_VARIANT[cls.status]}
                          className="px-2 py-0 text-[10.5px]"
                        >
                          {getClassStatusLabel(cls.status)}
                        </Badge>
                      </div>
                      <div className="mt-1.5 text-[13.5px] font-bold leading-snug text-vbs-text">
                        {cls.name}
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                        isSelected ? 'border-brand bg-brand' : 'border-vbs-borderStrong bg-white'
                      )}
                    >
                      {isSelected ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5 text-[12px] text-vbs-muted">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Monitor className="h-3.5 w-3.5 text-brand" />
                        <span className="font-medium text-vbs-text">
                          {DELIVERY_MODE_SHORT_VN[cls.deliveryMode]}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-vbs-faint" />
                        <span className="vbs-tabular">
                          {formatDateVN(cls.startDate)} – {formatDateVN(cls.endDate)}
                        </span>
                      </span>
                    </div>

                    {cls.instructorName ? (
                      <div className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-vbs-faint" />
                        <span>GV: {cls.instructorName}</span>
                      </div>
                    ) : null}

                    {cls.hostOrgName ? (
                      <div className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-vbs-faint" />
                        <span className="truncate">{cls.hostOrgName}</span>
                      </div>
                    ) : null}

                    {cls.roomLocation ? (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-vbs-faint" />
                        <span className="truncate">{cls.roomLocation}</span>
                      </div>
                    ) : null}

                    {cls.registrationDeadline ? (
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-accent" />
                        <span>
                          Hạn đăng ký:{' '}
                          <strong className="vbs-tabular text-vbs-text">
                            {formatDateVN(cls.registrationDeadline)}
                          </strong>
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {/* Sĩ số lớp học */}
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[11.5px]">
                      <span className="inline-flex items-center gap-1 text-vbs-muted">
                        <Users className="h-3.5 w-3.5 text-vbs-faint" />
                        Sĩ số lớp
                      </span>
                      <span
                        className={cn(
                          'vbs-tabular font-semibold',
                          isFull ? 'text-[#B4791A]' : 'text-vbs-text'
                        )}
                      >
                        {formatNumberVN(enrolledCount, 0)} / {formatNumberVN(cls.maxLearners, 0)} HV
                        {isFull ? ' (Đã đủ)' : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EAF0]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isFull ? 'bg-accent' : 'bg-brand'
                        )}
                        style={{ width: `${capacityPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Nhãn chính sách ghi danh & trạng thái cá nhân */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {cls.enrollmentApprovalRequired ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-warning-50 px-2 py-0.5 text-[11px] font-medium text-[#B4791A]">
                        <ShieldCheck className="h-3 w-3" />
                        Cần CBQL phê duyệt
                      </span>
                    ) : null}
                    {isFull && cls.allowWaitlist ? (
                      <span className="rounded-md bg-accent-50 px-2 py-0.5 text-[11px] font-medium text-[#A87114]">
                        Hỗ trợ danh sách chờ
                      </span>
                    ) : null}
                    {myStatus ? (
                      <Badge
                        variant={ENROLLMENT_STATUS_BADGE_VARIANT[myStatus]}
                        className="px-2 py-0 text-[10.5px]"
                      >
                        Bạn: {getEnrollmentStatusLabel(myStatus)}
                      </Badge>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedClass ? (
            <div className="mt-4 border-t border-vbs-border pt-4">
              {selectedClass.myEnrollmentStatus &&
              ['ACTIVE', 'PENDING_APPROVAL', 'WAITLISTED', 'COMPLETED'].includes(
                selectedClass.myEnrollmentStatus
              ) ? (
                <div className="flex items-center justify-center gap-2 rounded-[10px] border border-success/25 bg-success-50 px-4 py-2.5 text-[13px] font-semibold text-success">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Đã ghi danh ({getEnrollmentStatusLabel(selectedClass.myEnrollmentStatus)})
                  </span>
                </div>
              ) : selectedClass.status !== 'OPEN_ENROLLMENT' ? (
                <button
                  type="button"
                  disabled
                  className="vbs-btn vbs-btn-secondary w-full cursor-not-allowed opacity-70"
                >
                  Lớp học chưa mở hoặc đã đóng đăng ký
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenEnrollModal(selectedClass)}
                  className="vbs-btn vbs-btn-primary w-full py-2.5 text-[14px]"
                >
                  <UserPlus className="h-4 w-4" />
                  {(selectedClass.enrolledCount ?? selectedClass.activeCount ?? 0) >=
                    selectedClass.maxLearners && selectedClass.allowWaitlist
                    ? 'Đăng ký Danh sách chờ'
                    : 'Đăng ký ngay'}
                </button>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
