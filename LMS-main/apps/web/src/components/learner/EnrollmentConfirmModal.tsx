'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  HelpCircle,
  Loader2,
  MapPin,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiClient, isLmsApiError, type LmsApiError } from '@lms/api-client';
import type { ClassDto, CourseDetailDto } from '@lms/shared-types';
import { formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import {
  extractMissingPrerequisites,
  getDeliveryModeLabel,
  type MissingPrereqItem,
} from './learner-helpers';

export interface EnrollmentConfirmModalProps {
  open: boolean;
  onClose: () => void;
  course: CourseDetailDto;
  selectedClass: ClassDto | null;
  onEnrolled?: () => void;
}

export function EnrollmentConfirmModal({
  open,
  onClose,
  course,
  selectedClass,
  onEnrolled,
}: EnrollmentConfirmModalProps) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [apiError, setApiError] = useState<LmsApiError | null>(null);
  const [waitlistPromptMessage, setWaitlistPromptMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote('');
      setApiError(null);
      setWaitlistPromptMessage(null);
    }
  }, [open, selectedClass?.id]);

  const enrollMutation = useMutation({
    mutationFn: async (params: { acceptWaitlist: boolean }) => {
      if (!selectedClass) {
        throw new Error('Chưa chọn lớp học để đăng ký.');
      }
      const trimmedNote = note.trim();
      return apiClient.enrollClass(selectedClass.id, {
        acceptWaitlist: params.acceptWaitlist,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
    },
    onSuccess: (res) => {
      const payload = res.data;
      const status = payload.enrollment?.status;
      setApiError(null);
      setWaitlistPromptMessage(null);

      if (payload.waitlisted || status === 'WAITLISTED') {
        toast.warning(
          'Đã vào Danh sách chờ (Waitlist)',
          payload.message ||
            `Bạn đã được xếp vào danh sách chờ của lớp ${selectedClass?.code ?? ''}. Hệ thống sẽ thông báo khi có chỗ trống.`
        );
      } else if (payload.pendingApproval || status === 'PENDING_APPROVAL') {
        toast.info(
          'Đã gửi yêu cầu chờ phê duyệt',
          payload.message ||
            `Yêu cầu đăng ký lớp ${selectedClass?.code ?? ''} đang chờ CBQL Đào tạo phê duyệt.`
        );
      } else {
        toast.success(
          'Đăng ký lớp học thành công',
          payload.message ||
            `Bạn đã ghi danh chính thức vào lớp ${selectedClass?.code ?? ''} — ${course.title}.`
        );
      }

      void queryClient.invalidateQueries({ queryKey: ['learner', 'courses'] });
      void queryClient.invalidateQueries({ queryKey: ['learner', 'course', course.id] });
      void queryClient.invalidateQueries({ queryKey: ['learner', 'course-classes', course.id] });
      onEnrolled?.();
      onClose();
    },
    onError: (err) => {
      if (isLmsApiError(err)) {
        setApiError(err);
        if (err.code === 'CLASS_CAPACITY_WAITLIST') {
          setWaitlistPromptMessage(
            err.message ||
              'Lớp học đã đạt sĩ số tối đa. Bạn có thể xác nhận đăng ký vào Danh sách chờ (Waitlist).'
          );
          return;
        }
        if (err.code === 'CLASS_PREREQ_NOT_MET') {
          setWaitlistPromptMessage(null);
          return;
        }
        toast.error('Không thể đăng ký lớp học', err.message);
      } else {
        toast.error(
          'Không thể đăng ký lớp học',
          err instanceof Error ? err.message : 'Đã xảy ra lỗi không xác định.'
        );
      }
    },
  });

  if (!selectedClass) return null;

  const enrolledCount = selectedClass.enrolledCount ?? selectedClass.activeCount ?? 0;
  const isClassFull = selectedClass.maxLearners > 0 && enrolledCount >= selectedClass.maxLearners;
  const isPrereqError = apiError?.code === 'CLASS_PREREQ_NOT_MET';
  const isWaitlistError = apiError?.code === 'CLASS_CAPACITY_WAITLIST';
  const missingPrereqs: MissingPrereqItem[] = isPrereqError
    ? extractMissingPrerequisites(apiError, course.prerequisites)
    : [];

  const handleConfirmSubmit = () => {
    setApiError(null);
    enrollMutation.mutate({ acceptWaitlist: false });
  };

  const handleConfirmWaitlist = () => {
    setApiError(null);
    enrollMutation.mutate({ acceptWaitlist: true });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!enrollMutation.isPending) onClose();
      }}
      title="Xác nhận đăng ký khóa học"
      description="Vui lòng kiểm tra kỹ thông tin đợt lớp và điều kiện tham gia trước khi xác nhận."
      maxWidthClassName="max-w-[540px]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={enrollMutation.isPending}
            className="vbs-btn vbs-btn-secondary min-w-[110px]"
          >
            Hủy
          </button>

          {isWaitlistError ? (
            <button
              type="button"
              onClick={handleConfirmWaitlist}
              disabled={enrollMutation.isPending}
              className="vbs-btn vbs-btn-accent min-w-[210px]"
            >
              {enrollMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              Xác nhận vào Danh sách chờ
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmSubmit}
              disabled={enrollMutation.isPending || isPrereqError}
              className="vbs-btn vbs-btn-primary min-w-[185px]"
            >
              {enrollMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Xác nhận đăng ký
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Biểu tượng & câu hỏi xác nhận (khớp KhoaHoc_ChiTietKhoaHoc_XacNhanDK.png) */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-brand bg-brand-50/50 text-brand">
            <HelpCircle className="h-7 w-7" />
          </div>
          <p className="mt-3 text-[14px] leading-relaxed text-vbs-muted">
            Bạn có chắc chắn muốn đăng ký tham gia khóa học
            <br />
            <strong className="text-[15px] font-bold text-brand">“{course.title}”</strong>?
          </p>
        </div>

        {/* Tóm tắt thông tin lớp học đã chọn */}
        <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-2">
            <div>
              <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11.5px] font-bold text-brand">
                {selectedClass.code}
              </span>
              <span className="ml-2 font-bold text-vbs-text">{selectedClass.name}</span>
            </div>
          </div>

          <dl className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2 text-vbs-muted">
              <Monitor className="h-4 w-4 shrink-0 text-brand" />
              <span>
                Hình thức:{' '}
                <strong className="text-vbs-text">
                  {getDeliveryModeLabel(selectedClass.deliveryMode)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2 text-vbs-muted">
              <Users className="h-4 w-4 shrink-0 text-brand" />
              <span>
                Sĩ số:{' '}
                <strong className="vbs-tabular text-vbs-text">
                  {formatNumberVN(enrolledCount, 0)} / {formatNumberVN(selectedClass.maxLearners, 0)}{' '}
                  HV
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2 text-vbs-muted sm:col-span-2">
              <Calendar className="h-4 w-4 shrink-0 text-brand" />
              <span>
                Thời gian học:{' '}
                <strong className="vbs-tabular text-vbs-text">
                  {formatDateVN(selectedClass.startDate)} – {formatDateVN(selectedClass.endDate)}
                </strong>
              </span>
            </div>

            {selectedClass.roomLocation ? (
              <div className="flex items-center gap-2 text-vbs-muted sm:col-span-2">
                <MapPin className="h-4 w-4 shrink-0 text-brand" />
                <span>
                  Địa điểm: <strong className="text-vbs-text">{selectedClass.roomLocation}</strong>
                </span>
              </div>
            ) : null}
          </dl>

          {selectedClass.enrollmentApprovalRequired ? (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-warning-50 px-3 py-2 text-[12px] text-[#9A6710]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Lớp học yêu cầu <strong>CBQL Đào tạo phê duyệt</strong>. Sau khi gửi đăng ký, trạng
                thái của bạn sẽ là <strong>Chờ phê duyệt</strong>.
              </span>
            </div>
          ) : null}

          {isClassFull && !isWaitlistError ? (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-accent-50 px-3 py-2 text-[12px] text-[#9A6710]">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Lớp hiện đã đủ sĩ số ({enrolledCount}/{selectedClass.maxLearners}).
                {selectedClass.allowWaitlist
                  ? ' Bạn có thể đăng ký vào Danh sách chờ (Waitlist) khi xác nhận.'
                  : ' Lớp học hiện không tiếp nhận thêm học viên.'}
              </span>
            </div>
          ) : null}
        </div>

        {/* Cảnh báo trước điều kiện tiên quyết (nếu khóa học có cấu hình tiên quyết) */}
        {course.prerequisites.length > 0 && !isPrereqError ? (
          <div className="rounded-[10px] border border-warning/35 bg-warning-50/70 p-3 text-[12.5px] text-[#8A5A0F]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
              Khóa học có điều kiện tiên quyết:
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              {course.prerequisites.map((p, idx) => (
                <li key={p.id ?? p.prereqCourseId ?? idx}>
                  {p.prereqCourseId ? (
                    <Link
                      href={`/learner/courses/${encodeURIComponent(p.prereqCourseId)}`}
                      onClick={onClose}
                      className="font-semibold text-brand underline hover:text-brand-700"
                    >
                      {p.prereqCourseCode ? `[${p.prereqCourseCode}] ` : ''}
                      {p.prereqCourseTitle ?? 'Xem khóa học tiên quyết'}
                    </Link>
                  ) : (
                    <span>
                      {p.prereqCompetencyName ?? 'Năng lực tiên quyết'}
                      {p.minCompetencyLevel ? ` (Mức tối thiểu: ${p.minCompetencyLevel})` : ''}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Lỗi 409 CLASS_PREREQ_NOT_MET: Hộp cảnh báo đỏ nêu rõ khóa học tiên quyết + link */}
        {isPrereqError ? (
          <div
            role="alert"
            className="rounded-[10px] border border-danger/35 bg-danger-50 p-3.5 text-[13px] text-danger"
          >
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">Chưa đáp ứng điều kiện tiên quyết</div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#9F2D2D]">
                  {apiError.message ||
                    'Bạn cần hoàn thành khóa học tiên quyết dưới đây trước khi đăng ký lớp này:'}
                </p>

                {missingPrereqs.length > 0 ? (
                  <ul className="mt-2.5 space-y-2">
                    {missingPrereqs.map((item, idx) => (
                      <li
                        key={`${item.courseId ?? item.courseTitle}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/20 bg-white px-3 py-2 text-[12.5px] text-vbs-text"
                      >
                        <div className="min-w-0">
                          {item.courseCode ? (
                            <span className="mr-1.5 rounded bg-danger-50 px-1.5 py-0.5 text-[11px] font-bold text-danger">
                              {item.courseCode}
                            </span>
                          ) : null}
                          <span className="font-semibold">{item.courseTitle}</span>
                          {item.minCompetencyLevel ? (
                            <span className="ml-1 text-vbs-muted">
                              (Mức năng lực ≥ {item.minCompetencyLevel})
                            </span>
                          ) : null}
                        </div>
                        {item.courseId ? (
                          <Link
                            href={`/learner/courses/${encodeURIComponent(item.courseId)}`}
                            onClick={onClose}
                            className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand hover:underline"
                          >
                            Học khóa tiên quyết
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Lỗi 409 CLASS_CAPACITY_WAITLIST: Thông báo lớp đủ sĩ số & xác nhận Danh sách chờ */}
        {isWaitlistError && waitlistPromptMessage ? (
          <div
            role="alert"
            className="rounded-[10px] border border-accent/40 bg-accent-50 p-3.5 text-[13px] text-[#8A5A0F]"
          >
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-[#7A4D09]">
                  Lớp học đã đạt sĩ số tối đa — Chuyển sang Danh sách chờ (Waitlist)
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed">{waitlistPromptMessage}</p>
                <p className="mt-1.5 text-[12px] text-[#8A5A0F]/90">
                  Nhấn <strong>“Xác nhận vào Danh sách chờ”</strong> bên dưới để giữ thứ tự ưu tiên
                  khi có học viên rút lớp hoặc lớp được bổ sung chỉ tiêu.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {/* Các lỗi nghiệp vụ khác (409 ALREADY_EXISTS, CLOSED, v.v.) */}
        {apiError && !isPrereqError && !isWaitlistError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-danger/30 bg-danger-50 p-3 text-[12.5px] text-danger"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{apiError.message}</span>
          </div>
        ) : null}

        {/* Ghi chú tùy chọn */}
        {!isPrereqError ? (
          <div>
            <label
              htmlFor="enrollNoteInput"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ghi chú gửi CBQL / Giảng viên <span className="font-normal text-vbs-faint">(tùy chọn)</span>
            </label>
            <textarea
              id="enrollNoteInput"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Đăng ký theo kế hoạch đào tạo Quý II của đơn vị..."
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text placeholder:text-vbs-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
