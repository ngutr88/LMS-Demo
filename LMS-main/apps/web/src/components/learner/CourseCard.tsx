'use client';

import React from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Monitor,
  PlayCircle,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { CourseDto, LearnerCourseFilterStatus } from '@lms/shared-types';
import { formatDateVN, formatNumberVN, formatPercentVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';
import {
  DELIVERY_MODE_SHORT_VN,
  LEARNER_STATUS_PILL_STYLE,
  resolveCourseCoverUrl,
} from './learner-helpers';

export interface CourseCardProps {
  course: CourseDto;
  viewMode: 'grid' | 'list';
}

function resolveEffectiveLearnerStatus(course: CourseDto): LearnerCourseFilterStatus {
  if (course.learnerStatus) return course.learnerStatus;
  if (course.isMandatory) return 'MANDATORY';
  if ((course.openClassCount ?? 0) > 0) return 'OPEN_ENROLLMENT';
  return 'NOT_ENROLLED';
}

export function CourseCard({ course, viewMode }: CourseCardProps) {
  const status = resolveEffectiveLearnerStatus(course);
  const statusStyle = LEARNER_STATUS_PILL_STYLE[status];
  const coverUrl = resolveCourseCoverUrl(course.coverImageUrl, `${course.code} ${course.title}`);
  const progressPct = Math.max(0, Math.min(100, course.learnerProgressPct ?? 0));
  const isLearning = status === 'IN_PROGRESS' || status === 'OVERDUE';
  const isCompleted = status === 'COMPLETED';
  const showProgress = isLearning || isCompleted || progressPct > 0;
  const detailHref = `/learner/courses/${encodeURIComponent(course.id)}`;
  const continueHref = `/learner/courses/${encodeURIComponent(course.id)}#noi-dung`;

  const progressBarColor =
    status === 'OVERDUE'
      ? 'bg-danger'
      : isCompleted
        ? 'bg-success'
        : progressPct < 50 && isLearning
          ? 'bg-[#F3A117]'
          : 'bg-success';

  if (viewMode === 'list') {
    return (
      <article className="group overflow-hidden rounded-[11px] border border-vbs-border bg-vbs-surface shadow-vbs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-vbs-lg">
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]">
          <Link
            href={detailHref}
            className="relative block h-[160px] overflow-hidden bg-brand-50 md:h-full"
          >
            <img
              src={coverUrl}
              alt={course.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#091833]/25" />
            <span
              className={cn(
                'absolute left-3 top-3 z-10 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.02em] shadow-sm',
                statusStyle.coverBadgeClass
              )}
            >
              {statusStyle.label}
            </span>
            {course.preventFastForward ? (
              <span
                title="Khóa học ATLĐ áp dụng chế độ chống tua nhanh video"
                className="absolute bottom-2.5 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#1A2233]/85 px-2 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-[2px]"
              >
                <ShieldAlert className="h-3 w-3 text-accent" />
                Chống tua ATLĐ
              </span>
            ) : null}
          </Link>

          <div className="grid grid-cols-1 items-center gap-4 p-4 lg:grid-cols-[minmax(220px,1.4fr)_minmax(220px,1.2fr)_minmax(200px,0.9fr)]">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-vbs-muted">
                <span className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-brand">
                  {course.code}
                </span>
                {course.programCategory ? (
                  <span className="truncate text-vbs-faint">· {course.programCategory}</span>
                ) : null}
                {course.isMandatory && status !== 'MANDATORY' ? (
                  <span className="rounded-full bg-danger-50 px-2 py-0.5 text-[10.5px] font-semibold text-danger">
                    Bắt buộc
                  </span>
                ) : null}
              </div>
              <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-vbs-text">
                <Link href={detailHref} className="hover:text-brand hover:underline">
                  {course.title}
                </Link>
              </h2>
              {course.description ? (
                <p className="mt-1 line-clamp-1 text-[12.5px] text-vbs-muted">
                  {course.description}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 text-[12.5px] text-vbs-text">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-vbs-muted">
                  <Monitor className="h-3.5 w-3.5 text-brand" />
                  <span className="font-medium text-vbs-text">
                    {DELIVERY_MODE_SHORT_VN[course.defaultDeliveryMode]}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-vbs-muted">
                  <Clock className="h-3.5 w-3.5 text-vbs-faint" />
                  <span className="vbs-tabular">{formatNumberVN(course.estimatedHours, 1)} giờ</span>
                </span>
                {course.hasCertificate ? (
                  <span className="inline-flex items-center gap-1 text-accent">
                    <Award className="h-3.5 w-3.5" />
                    <span className="font-medium">Cấp chứng chỉ</span>
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-vbs-muted">
                {typeof course.lessonCount === 'number' && course.lessonCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-vbs-faint" />
                    {course.lessonCount} bài học
                  </span>
                ) : null}
                {typeof course.openClassCount === 'number' && course.openClassCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-brand">
                    <Users className="h-3.5 w-3.5" />
                    {course.openClassCount} lớp mở ĐK
                  </span>
                ) : course.updatedAt ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-vbs-faint" />
                    Cập nhật {formatDateVN(course.updatedAt)}
                  </span>
                ) : null}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11.5px]">
                  <span className="text-vbs-muted">Tiến độ học</span>
                  <span className="vbs-tabular font-semibold text-vbs-text">
                    {showProgress ? formatPercentVN(progressPct, 0) : 'Chưa bắt đầu'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EAF0]">
                  {showProgress ? (
                    <div
                      className={cn('h-full rounded-full transition-all', progressBarColor)}
                      style={{ width: `${progressPct}%` }}
                    />
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {isLearning ? (
                <>
                  <Link
                    href={detailHref}
                    className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12.5px]"
                  >
                    Chi tiết
                  </Link>
                  <Link
                    href={continueHref}
                    className="vbs-btn vbs-btn-primary min-h-[34px] px-3.5 py-1.5 text-[12.5px]"
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    Tiếp tục học
                  </Link>
                </>
              ) : isCompleted ? (
                <>
                  <Link
                    href={detailHref}
                    className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12.5px]"
                  >
                    Xem chi tiết
                  </Link>
                  <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] bg-[#EDF0F4] px-3 py-1.5 text-[12.5px] font-semibold text-vbs-faint">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    Đã hoàn thành
                  </span>
                </>
              ) : (
                <Link
                  href={detailHref}
                  className="vbs-btn vbs-btn-primary min-h-[34px] w-full px-3.5 py-1.5 text-[12.5px] lg:w-auto"
                >
                  Xem chi tiết &amp; Đăng ký
                </Link>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[11px] border border-vbs-border bg-vbs-surface shadow-vbs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-vbs-lg">
      <Link href={detailHref} className="relative block h-[152px] overflow-hidden bg-brand-50">
        <img
          src={coverUrl}
          alt={course.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#091833]/30" />

        <span
          className={cn(
            'absolute left-3 top-3 z-10 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.02em] shadow-sm',
            statusStyle.coverBadgeClass
          )}
        >
          {statusStyle.label}
        </span>

        {course.isMandatory && status !== 'MANDATORY' ? (
          <span className="absolute right-3 top-3 z-10 rounded-full bg-danger/95 px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow-sm">
            Bắt buộc
          </span>
        ) : null}

        {course.preventFastForward ? (
          <span
            title="Khóa học ATLĐ áp dụng chế độ chống tua nhanh video"
            className="absolute bottom-2.5 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#1A2233]/85 px-2.5 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-[2px]"
          >
            <ShieldAlert className="h-3 w-3 text-accent" />
            Chống tua ATLĐ
          </span>
        ) : null}

        <span className="absolute bottom-2.5 right-3 z-10 rounded-md bg-white/90 px-2 py-0.5 text-[10.5px] font-semibold text-brand shadow-sm backdrop-blur-[2px]">
          {DELIVERY_MODE_SHORT_VN[course.defaultDeliveryMode]}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-vbs-muted">
          <span className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-brand">
            {course.code}
          </span>
          {course.hasCertificate ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#A87114]">
              <Award className="h-3 w-3 text-accent" />
              Chứng chỉ
            </span>
          ) : null}
        </div>

        <h2 className="mb-2.5 line-clamp-2 min-h-[38px] text-[14px] font-bold leading-[1.35] text-vbs-text">
          <Link href={detailHref} className="hover:text-brand hover:underline">
            {course.title}
          </Link>
        </h2>

        <div className="mb-3.5 space-y-1.5 text-[12px] text-vbs-text">
          <div className="flex items-center gap-2 text-vbs-muted">
            <Layers className="h-3.5 w-3.5 shrink-0 text-vbs-faint" />
            <span className="truncate">
              {course.programName ?? course.programCategory ?? 'Chương trình đào tạo VBS'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-vbs-muted">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-vbs-faint" />
              <span className="vbs-tabular">{formatNumberVN(course.estimatedHours, 1)} giờ</span>
            </span>
            {typeof course.openClassCount === 'number' && course.openClassCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-brand">
                <Users className="h-3.5 w-3.5" />
                {course.openClassCount} lớp mở ĐK
              </span>
            ) : typeof course.lessonCount === 'number' && course.lessonCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5 text-vbs-faint" />
                {course.lessonCount} bài học
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-auto">
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-vbs-muted">
              <span>Tiến độ</span>
              <span className="vbs-tabular font-semibold text-vbs-text">
                {showProgress ? formatPercentVN(progressPct, 0) : '—'}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6EAF0]">
              {showProgress ? (
                <div
                  className={cn('h-full rounded-full transition-all', progressBarColor)}
                  style={{ width: `${progressPct}%` }}
                />
              ) : null}
            </div>
          </div>

          {isLearning ? (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href={detailHref}
                className="vbs-btn vbs-btn-secondary min-h-[34px] px-2 py-1.5 text-[12px]"
              >
                Xem chi tiết
              </Link>
              <Link
                href={continueHref}
                className="vbs-btn vbs-btn-primary min-h-[34px] px-2 py-1.5 text-[12px]"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Tiếp tục học
              </Link>
            </div>
          ) : isCompleted ? (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href={detailHref}
                className="vbs-btn vbs-btn-secondary min-h-[34px] px-2 py-1.5 text-[12px]"
              >
                Xem chi tiết
              </Link>
              <button
                type="button"
                disabled
                className="inline-flex min-h-[34px] cursor-not-allowed items-center justify-center gap-1 rounded-[10px] bg-[#EDF0F4] px-2 py-1.5 text-[12px] font-semibold text-vbs-faint"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                Hoàn thành
              </button>
            </div>
          ) : (
            <Link
              href={detailHref}
              className="vbs-btn vbs-btn-primary min-h-[34px] w-full px-3 py-1.5 text-[12.5px]"
            >
              Xem chi tiết &amp; Đăng ký
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
