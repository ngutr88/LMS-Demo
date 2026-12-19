'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  MapPin,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  UserCheck,
  Video,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN,
  AUTH_SOURCE_LABELS_VN,
  ROLE_LABELS_VN,
  SCHEDULE_EVENT_TYPE_LABELS_VN,
  type AssignmentSubmissionStatus,
  type ScheduleEventType,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  formatTimeVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge, DataScopeBadge, type BadgeVariant } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  DELIVERY_MODE_SHORT_VN,
  LearnerAccessDeniedFallback,
  resolveCourseCoverUrl,
} from '@/components/learner';
import { useAuthStore } from '@/stores/auth-store';

const ASSIGNMENT_STATUS_VARIANT: Record<AssignmentSubmissionStatus, BadgeVariant> = {
  DRAFT: 'warning',
  SUBMITTED: 'brand',
  GRADED: 'success',
  RETURNED: 'danger',
};

const EVENT_TYPE_VARIANT: Record<ScheduleEventType, BadgeVariant> = {
  ONLINE_LIVE: 'brand',
  OFFLINE_CLASS: 'success',
  EXAM_REMINDER: 'warning',
  ASSIGNMENT_DEADLINE: 'danger',
};

function LearnerDashboardContent() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'HV';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const dashboardQuery = useQuery({
    queryKey: ['learner', 'dashboard'],
    queryFn: () => apiClient.getLearnerDashboard(),
  });

  const learnScope = getPermissionScope('COURSE_LEARN');
  const orgName = user?.organization?.name ?? user?.orgName ?? 'Đơn vị thành viên TKV';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';
  const positionName = user?.position?.name ?? user?.positionName ?? 'Học viên Tập đoàn TKV';

  const dashboard = dashboardQuery.data?.data ?? null;
  const kpis = dashboard?.kpis;
  const recentCourses = dashboard?.recentCourses ?? [];
  const upcomingAssignments = dashboard?.upcomingAssignments ?? [];
  const upcomingSchedule = dashboard?.upcomingSchedule ?? [];

  const primaryCourse = recentCourses[0] ?? null;
  const primaryContinueHref = primaryCourse
    ? `/learner/courses/${encodeURIComponent(primaryCourse.courseId)}/learn?classId=${encodeURIComponent(primaryCourse.classId)}${
        primaryCourse.lastLessonId
          ? `&lessonId=${encodeURIComponent(primaryCourse.lastLessonId)}`
          : ''
      }`
    : '/learner/courses';

  const averageProgressPct = Math.min(100, Math.max(0, kpis?.averageProgressPct ?? 0));
  const ringCircumference = 2 * Math.PI * 50; // ~314.16
  const ringDashOffset = ringCircumference * (1 - averageProgressPct / 100);

  return (
    <div className="space-y-5">
      {/* Header chào mừng */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Không gian Học viên › Trang chủ</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Xin chào, {user?.fullName ?? 'Học viên VBS'}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {positionName} · <strong>{orgName}</strong>
            {typeof kpis?.mandatoryPendingCount === 'number' && kpis.mandatoryPendingCount > 0
              ? ` — Bạn còn ${kpis.mandatoryPendingCount} chuyên đề bắt buộc cần hoàn tất.`
              : ' — Theo dõi tiến độ đào tạo, bài tự luận và lịch học/thi trực tiếp.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/profile" className="vbs-btn vbs-btn-secondary">
            <UserCheck className="h-4 w-4" />
            Hồ sơ HR-TKV
          </Link>
          <Link href={primaryContinueHref} className="vbs-btn vbs-btn-primary">
            <PlayCircle className="h-4 w-4" />
            Tiếp tục học
          </Link>
        </div>
      </div>

      {/* Thanh trạng thái Phiên & Phạm vi dữ liệu */}
      <div className="vbs-card border-l-4 border-l-brand p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand">
              <ShieldCheck className="h-4 w-4" />
              Phiên học tập trực tuyến:
            </span>
            <Badge variant="brand">{ROLE_LABELS_VN[activeRole]}</Badge>
            <DataScopeBadge scope={learnScope} showLabel />
            <span className="inline-flex items-center gap-1 text-vbs-muted">
              <Building2 className="h-3.5 w-3.5 text-vbs-faint" />
              {orgName} (<code className="text-[11.5px] text-brand">{orgPath}</code>)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {user?.authSource ? (
              <Badge variant="neutral">{AUTH_SOURCE_LABELS_VN[user.authSource]}</Badge>
            ) : null}
            {user?.hrSynced ? <Badge variant="success">Đồng bộ HR-TKV</Badge> : null}
          </div>
        </div>
      </div>

      {/* Trạng thái lỗi API */}
      {dashboardQuery.isError ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-danger" />}
          title="Không thể tải dữ liệu Dashboard Học viên"
          description={
            isLmsApiError(dashboardQuery.error)
              ? dashboardQuery.error.message
              : 'Đã xảy ra lỗi khi kết nối máy chủ đào tạo VBS.'
          }
          action={
            <button
              type="button"
              onClick={() => void dashboardQuery.refetch()}
              className="vbs-btn vbs-btn-primary"
            >
              <RefreshCw className="h-4 w-4" />
              Thử tải lại
            </button>
          }
        />
      ) : null}

      {/* 4 Thẻ KPI Học tập sống từ API */}
      {dashboardQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[116px] w-full rounded-[12px]" />
          ))}
        </div>
      ) : kpis ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="vbs-card relative p-5">
            <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="text-[12.5px] font-medium text-vbs-muted">Khóa đang theo học</div>
            <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
              {formatNumberVN(kpis.inProgressCount, 0)}
            </div>
            <div className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
              {kpis.mandatoryPendingCount && kpis.mandatoryPendingCount > 0 ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5 text-accent" />
                  <span className="text-[#A87114]">
                    {kpis.mandatoryPendingCount} khóa bắt buộc đang học
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  <span className="text-success">Đang bám sát tiến độ</span>
                </>
              )}
            </div>
          </div>

          <div className="vbs-card relative p-5">
            <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="text-[12.5px] font-medium text-vbs-muted">Khóa đã hoàn thành</div>
            <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
              {formatNumberVN(kpis.completedCount, 0)}
            </div>
            <div className="mt-1.5 text-[12px] font-semibold text-success">
              Ghi nhận trên hồ sơ đào tạo VBS
            </div>
          </div>

          <div className="vbs-card relative p-5">
            <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
              <Clock className="h-5 w-5" />
            </div>
            <div className="text-[12.5px] font-medium text-vbs-muted">Giờ học tích lũy</div>
            <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
              {formatNumberVN(kpis.accumulatedHours, 1)}h
            </div>
            <div className="mt-1.5 text-[12px] font-semibold text-vbs-muted">
              Tính theo thời lượng thực học
            </div>
          </div>

          <div className="vbs-card relative p-5">
            <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
              <Target className="h-5 w-5" />
            </div>
            <div className="text-[12.5px] font-medium text-vbs-muted">Ca thi sắp tới</div>
            <div className="vbs-tabular mt-2 text-[28px] font-bold tracking-tight text-vbs-text">
              {formatNumberVN(kpis.upcomingExamsCount, 0)}
            </div>
            <Link href="/learner/schedule" className="mt-1.5 inline-block text-[12px] font-semibold text-brand hover:underline">
              Xem lịch học và thi
            </Link>
          </div>
        </div>
      ) : null}

      {/* Nội dung 2 cột: Khóa học gần nhất + Bài tự luận & Lịch học | Lộ trình năng lực */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Danh sách khóa học gần nhất */}
          <div id="tiep-tuc-hoc" className="vbs-card scroll-mt-20 p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-vbs-text">Tiếp tục học tập</h2>
              <Link
                href="/learner/courses"
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Xem tất cả khóa học →
              </Link>
            </div>

            {dashboardQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : recentCourses.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="Chưa có khóa học đang theo học"
                description="Khám phá danh mục khóa học đang mở đăng ký của Trường VBS để bắt đầu học ngay."
                action={
                  <Link href="/learner/courses" className="vbs-btn vbs-btn-primary">
                    Khám phá khóa học
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-vbs-border">
                {recentCourses.map((course) => {
                  const coverUrl = resolveCourseCoverUrl(
                    course.coverImageUrl,
                    `${course.courseCode} ${course.courseTitle}`
                  );
                  const learnHref = `/learner/courses/${encodeURIComponent(course.courseId)}/learn?classId=${encodeURIComponent(course.classId)}${
                    course.lastLessonId
                      ? `&lessonId=${encodeURIComponent(course.lastLessonId)}`
                      : ''
                  }`;
                  const pct = Math.min(100, Math.max(0, Math.round(course.progressPct)));

                  return (
                    <div
                      key={course.enrollmentId}
                      className="flex flex-col gap-3.5 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center"
                    >
                      <img
                        src={coverUrl}
                        alt={course.courseTitle}
                        className="h-16 w-24 shrink-0 rounded-[10px] border border-vbs-border object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={learnHref}
                            className="text-[14px] font-bold text-vbs-text hover:text-brand hover:underline"
                          >
                            {course.courseTitle}
                          </Link>
                          {course.isMandatory ? (
                            <Badge variant="danger">Bắt buộc ATLĐ</Badge>
                          ) : null}
                          {course.preventFastForward ? (
                            <Badge variant="warning">Chống tua 1.0x</Badge>
                          ) : null}
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-vbs-muted">
                          <span>
                            Lớp <strong className="text-vbs-text">{course.classCode}</strong>
                          </span>
                          <span>·</span>
                          <span>{DELIVERY_MODE_SHORT_VN[course.deliveryMode]}</span>
                          <span>·</span>
                          <span className="vbs-tabular">
                            {course.completedLessonsCount}/{course.totalLessonsCount} bài
                          </span>
                          {course.lastLessonTitle ? (
                            <>
                              <span>·</span>
                              <span className="truncate">Bài tiếp tục học: {course.lastLessonTitle}</span>
                            </>
                          ) : null}
                        </div>

                        <div className="mt-2 flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EAEEF6]">
                            <div
                              className="h-full rounded-full bg-brand transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="vbs-tabular text-[12px] font-bold text-brand">
                            {formatPercentVN(course.progressPct, 0)}
                          </span>
                        </div>
                      </div>

                      <Link
                        href={learnHref}
                        className="vbs-btn vbs-btn-primary shrink-0 px-3.5 py-2 text-[12.5px]"
                      >
                        <PlayCircle className="h-4 w-4" />
                        Tiếp tục học
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bài tự luận sắp hết hạn */}
          <div className="vbs-card p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-brand" />
                <h2 className="text-[16px] font-bold text-vbs-text">Bài tự luận sắp hết hạn</h2>
              </div>
              <Link
                href="/learner/assignments"
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Tất cả bài tự luận →
              </Link>
            </div>

            {dashboardQuery.isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : upcomingAssignments.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Không có bài tự luận sắp hết hạn"
                description="Bạn đã hoàn tất hoặc chưa có bài tự luận nào cần nộp trong thời gian tới."
              />
            ) : (
              <div className="divide-y divide-vbs-border">
                {upcomingAssignments.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2.5 py-3 first:pt-0.5 last:pb-0.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/learner/assignments/${encodeURIComponent(item.id)}`}
                          className="text-[13.5px] font-bold text-vbs-text hover:text-brand hover:underline"
                        >
                          {item.title}
                        </Link>
                        {item.submissionStatus ? (
                          <Badge variant={ASSIGNMENT_STATUS_VARIANT[item.submissionStatus]}>
                            {ASSIGNMENT_SUBMISSION_STATUS_LABELS_VN[item.submissionStatus]}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Chưa nộp</Badge>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-vbs-muted">
                        <span>{item.courseTitle}</span>
                        <span>·</span>
                        <span>Lớp {item.classCode}</span>
                        <span>·</span>
                        <span className="vbs-tabular font-medium text-vbs-text">
                          Hạn nộp: {formatDateVN(item.dueAt)} {formatTimeVN(item.dueAt)}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/learner/assignments/${encodeURIComponent(item.id)}`}
                      className="vbs-btn vbs-btn-secondary shrink-0 px-3 py-1.5 text-[12px]"
                    >
                      Làm bài
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lịch học & ca thi sắp tới */}
          <div className="vbs-card overflow-hidden p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-brand" />
                <h2 className="text-[16px] font-bold text-vbs-text">Lịch học &amp; ca thi sắp tới</h2>
              </div>
              <Link
                href="/learner/schedule"
                className="text-[12.5px] font-semibold text-brand hover:underline"
              >
                Mở lịch đầy đủ →
              </Link>
            </div>

            {dashboardQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : upcomingSchedule.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="Chưa có lịch học hoặc ca thi sắp tới"
                description="Các buổi học trực tuyến, học tập trung, ca thi và hạn nộp bài sẽ hiển thị tại đây."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-3.5 py-2.5">Nội dung</th>
                      <th className="px-3.5 py-2.5">Loại sự kiện</th>
                      <th className="px-3.5 py-2.5">Thời gian</th>
                      <th className="px-3.5 py-2.5">Địa điểm / Hình thức</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border">
                    {upcomingSchedule.slice(0, 6).map((ev) => (
                      <tr key={ev.id} className="hover:bg-brand-50/40">
                        <td className="px-3.5 py-3">
                          <Link
                            href="/learner/schedule"
                            className="font-semibold text-vbs-text hover:text-brand hover:underline"
                          >
                            {ev.title}
                          </Link>
                          {ev.classCode ? (
                            <div className="text-[11.5px] text-vbs-muted">Lớp {ev.classCode}</div>
                          ) : null}
                        </td>
                        <td className="px-3.5 py-3">
                          <Badge variant={EVENT_TYPE_VARIANT[ev.eventType]}>
                            {SCHEDULE_EVENT_TYPE_LABELS_VN[ev.eventType]}
                          </Badge>
                        </td>
                        <td className="vbs-tabular whitespace-nowrap px-3.5 py-3 text-vbs-text">
                          {formatDateVN(ev.startAt)} · {formatTimeVN(ev.startAt)}
                        </td>
                        <td className="px-3.5 py-3 text-vbs-muted">
                          {ev.roomLocation ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-vbs-faint" />
                              {ev.roomLocation}
                            </span>
                          ) : ev.meetingUrl ? (
                            <span className="inline-flex items-center gap-1 text-brand">
                              <Video className="h-3.5 w-3.5 shrink-0" />
                              Phòng học trực tuyến
                            </span>
                          ) : (
                            'Trực tuyến trên VBS'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Vòng tiến độ chuẩn năng lực & Lối tắt học tập */}
        <div className="space-y-5">
          <div className="vbs-card p-5">
            <h2 className="text-[16px] font-bold text-vbs-text">Tiến độ học tập trung bình</h2>
            <div className="my-4 flex flex-col items-center">
              <div className="relative flex h-32 w-32 items-center justify-center">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#EAEEF6"
                    strokeWidth="12"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#1c498c"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="vbs-tabular text-[24px] font-bold text-vbs-text">
                    {formatPercentVN(averageProgressPct, 0)}
                  </span>
                  <span className="text-[11px] text-vbs-muted">Hoàn thành</span>
                </div>
              </div>
              <div className="mt-1 text-center text-[13px] font-semibold text-brand">
                Các lớp đang học và đã hoàn thành
              </div>
            </div>

            <div className="divide-y divide-vbs-border text-[13px]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-muted">Khóa đã hoàn thành</span>
                <span className="vbs-tabular font-bold text-success">
                  {formatNumberVN(kpis?.completedCount ?? 0, 0)} khóa
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-muted">Khóa đang theo học</span>
                <span className="vbs-tabular font-bold text-brand">
                  {formatNumberVN(kpis?.inProgressCount ?? 0, 0)} khóa
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-muted">Bài tự luận sắp hạn</span>
                <span className="vbs-tabular font-bold text-vbs-text">
                  {formatNumberVN(
                    kpis?.upcomingAssignmentsCount ?? upcomingAssignments.length,
                    0
                  )}{' '}
                  bài
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-vbs-muted">Sự kiện lịch sắp tới</span>
                <span className="vbs-tabular font-bold text-vbs-text">
                  {formatNumberVN(kpis?.upcomingEventsCount ?? upcomingSchedule.length, 0)} sự kiện
                </span>
              </div>
            </div>
          </div>

          <div className="vbs-card bg-vbs-surface2 p-5">
            <div className="flex items-center gap-2 text-[14.5px] font-bold text-vbs-text">
              <Award className="h-4 w-4 text-accent" />
              Truy cập nhanh Học viên
            </div>
            <div className="mt-3 space-y-2 text-[13px]">
              <Link
                href="/learner/courses"
                className="flex items-center justify-between rounded-[9px] border border-vbs-border bg-vbs-surface px-3 py-2.5 font-medium text-vbs-text transition-colors hover:border-brand/40 hover:text-brand"
              >
                <span>Khóa học của tôi</span>
                <span className="text-vbs-faint">→</span>
              </Link>
              <Link
                href="/learner/assignments"
                className="flex items-center justify-between rounded-[9px] border border-vbs-border bg-vbs-surface px-3 py-2.5 font-medium text-vbs-text transition-colors hover:border-brand/40 hover:text-brand"
              >
                <span>Bài tập tự luận</span>
                <span className="text-vbs-faint">→</span>
              </Link>
              <Link
                href="/learner/schedule"
                className="flex items-center justify-between rounded-[9px] border border-vbs-border bg-vbs-surface px-3 py-2.5 font-medium text-vbs-text transition-colors hover:border-brand/40 hover:text-brand"
              >
                <span>Lịch học &amp; ca thi</span>
                <span className="text-vbs-faint">→</span>
              </Link>
              <Link
                href="/learner/certificates"
                className="flex items-center justify-between rounded-[9px] border border-vbs-border bg-vbs-surface px-3 py-2.5 font-medium text-vbs-text transition-colors hover:border-brand/40 hover:text-brand"
              >
                <span>Chứng chỉ điện tử VBS</span>
                <span className="text-vbs-faint">→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LearnerDashboardPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerDashboardContent />
    </PermissionGate>
  );
}
