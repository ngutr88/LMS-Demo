'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Lock,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Target,
  XCircle,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  EXAM_ATTEMPT_STATUS_LABELS_VN,
  EXAM_PROCTORING_MODE_LABELS_VN,
  EXAM_SESSION_STATUS_LABELS_VN,
  type LearnerExamSessionItemDto,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';

type ExamListTab = 'ALL' | 'OPEN' | 'SCHEDULED' | 'COMPLETED';

const EXAM_FILTER_TABS: Array<{ key: ExamListTab; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Đang mở thi' },
  { key: 'SCHEDULED', label: 'Sắp diễn ra' },
  { key: 'COMPLETED', label: 'Đã hoàn thành' },
];

function isSessionCompletedForLearner(item: LearnerExamSessionItemDto): boolean {
  if (item.latestResultSummary !== null) return true;
  if (item.status === 'CLOSED') return true;
  return item.attemptsUsed > 0 && !item.activeAttemptId && !item.canStart;
}

function getSessionStatusBadge(item: LearnerExamSessionItemDto): {
  label: string;
  variant: BadgeVariant;
} {
  if (item.activeAttemptId) {
    return { label: 'Đang làm bài dở', variant: 'accent' };
  }
  if (item.status === 'OPEN') {
    return { label: 'Đang mở thi', variant: 'success' };
  }
  if (item.status === 'SCHEDULED') {
    return { label: 'Sắp diễn ra', variant: 'brand' };
  }
  return {
    label: EXAM_SESSION_STATUS_LABELS_VN[item.status] ?? 'Đã đóng',
    variant: 'neutral',
  };
}

function LearnerExamSessionsContent() {
  const [activeTab, setActiveTab] = useState<ExamListTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const sessionsQuery = useQuery({
    queryKey: ['learner-exam-sessions'],
    queryFn: () => apiClient.listLearnerExamSessions(),
  });

  const sessions = sessionsQuery.data?.data ?? [];

  const counts = useMemo(() => {
    let openCount = 0;
    let scheduledCount = 0;
    let completedCount = 0;
    let inProgressCount = 0;

    for (const item of sessions) {
      if (item.activeAttemptId) inProgressCount += 1;
      if (item.status === 'OPEN') openCount += 1;
      if (item.status === 'SCHEDULED') scheduledCount += 1;
      if (isSessionCompletedForLearner(item)) completedCount += 1;
    }

    return {
      ALL: sessions.length,
      OPEN: openCount,
      SCHEDULED: scheduledCount,
      COMPLETED: completedCount,
      IN_PROGRESS: inProgressCount,
    };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((item) => {
      if (activeTab === 'OPEN' && item.status !== 'OPEN' && !item.activeAttemptId) {
        return false;
      }
      if (activeTab === 'SCHEDULED' && item.status !== 'SCHEDULED') {
        return false;
      }
      if (activeTab === 'COMPLETED' && !isSessionCompletedForLearner(item)) {
        return false;
      }

      if (searchQuery.trim()) {
        const matched =
          matchesSearchVN(item.title, searchQuery) ||
          matchesSearchVN(item.courseTitle, searchQuery) ||
          matchesSearchVN(item.courseCode ?? '', searchQuery) ||
          matchesSearchVN(item.className, searchQuery) ||
          matchesSearchVN(item.classCode, searchQuery) ||
          matchesSearchVN(item.paperCode ?? '', searchQuery);
        if (!matched) return false;
      }

      return true;
    });
  }, [sessions, activeTab, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Tiêu đề trang */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Không gian Học viên › Khảo thí trực tuyến</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Danh sách Ca thi trực tuyến
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Phòng thi tự động lưu đáp án chống rớt mạng (IndexedDB), đồng bộ đồng hồ máy chủ và giám
            sát quy chế Browser Guard chuẩn ATTT Cấp độ 2.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void sessionsQuery.refetch()}
          disabled={sessionsQuery.isFetching}
          className="vbs-btn vbs-btn-secondary"
        >
          <RefreshCw className={cn('h-4 w-4', sessionsQuery.isFetching && 'animate-spin')} />
          Làm mới
        </button>
      </div>

      {/* 4 Thẻ thống kê nhanh */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <ClipboardCheck className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tổng số ca thi</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.ALL, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Thuộc các lớp đang ghi danh</div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-success-50 text-success">
            <PlayCircle className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Đang mở thi</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.OPEN, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-success">
            {counts.IN_PROGRESS > 0
              ? `${counts.IN_PROGRESS} bài đang làm dở`
              : 'Sẵn sàng vào phòng thi'}
          </div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-accent-50 text-[#A87114]">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Sắp diễn ra</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.SCHEDULED, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Ca thi đã lập lịch mở đề</div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <Award className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Đã hoàn thành / Đóng</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.COMPLETED, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Đã nộp bài hoặc kết thúc ca thi</div>
        </div>
      </div>

      {/* Thanh Lọc Tab & Tìm kiếm tiếng Việt */}
      <div className="vbs-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Lọc danh sách ca thi học viên"
          >
            {EXAM_FILTER_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              const tabCount = counts[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                    isActive
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40 hover:text-brand'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'vbs-tabular rounded-full px-1.5 py-0.5 text-[11px]',
                      isActive ? 'bg-white/20 text-white' : 'bg-vbs-surface2 text-vbs-muted'
                    )}
                  >
                    {tabCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên ca thi, khóa học, mã lớp..."
              aria-label="Tìm kiếm ca thi bằng tiếng Việt"
              className="vbs-input w-full pl-9"
            />
          </div>
        </div>
      </div>

      {/* Xử lý lỗi kết nối */}
      {sessionsQuery.isError ? (
        <div className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50/70 p-4 text-[13px] text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {isLmsApiError(sessionsQuery.error)
                ? sessionsQuery.error.message
                : 'Không thể tải danh sách ca thi của học viên.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void sessionsQuery.refetch()}
            className="vbs-btn vbs-btn-secondary text-[12px]"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Nội dung danh sách ca thi */}
      {sessionsQuery.isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="vbs-card space-y-3.5 p-5">
              <div className="flex justify-between gap-2">
                <Skeleton className="h-6 w-28" />
                <Skeleton className="h-6 w-36" />
              </div>
              <Skeleton className="h-6 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      ) : filteredSessions.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="Không có ca thi nào phù hợp"
          description={
            searchQuery.trim() || activeTab !== 'ALL'
              ? 'Hãy thử chuyển sang tab khác hoặc xóa từ khóa tìm kiếm.'
              : 'Hiện tại bạn chưa được phân bổ ca thi nào trong các lớp học đang ghi danh.'
          }
          action={
            searchQuery.trim() || activeTab !== 'ALL' ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('ALL');
                  setSearchQuery('');
                }}
                className="vbs-btn vbs-btn-secondary"
              >
                Xóa bộ lọc
              </button>
            ) : (
              <Link href="/learner/schedule" className="vbs-btn vbs-btn-secondary">
                Xem Lịch học &amp; thi
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredSessions.map((item) => {
            const sessionId = item.sessionId || item.id || '';
            const statusBadge = getSessionStatusBadge(item);
            const resultSummary = item.latestResultSummary;
            const resultAttemptId = resultSummary?.attemptId ?? item.latestAttemptId ?? null;
            const roomHref = `/learner/exams/${encodeURIComponent(sessionId)}/room?enrollmentId=${encodeURIComponent(
              item.enrollmentId
            )}`;

            return (
              <article
                key={sessionId}
                className="vbs-card flex flex-col justify-between gap-4 p-5 transition-colors hover:border-brand/45"
              >
                <div className="space-y-3.5">
                  {/* Dòng Huy hiệu trạng thái & Quy chế giám sát */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                      {item.proctoringMode === 'BROWSER_GUARD' ? (
                        <Badge
                          variant="brand"
                          title={EXAM_PROCTORING_MODE_LABELS_VN[item.proctoringMode]}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Browser Guard ({item.maxViolations} lần)
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Không giám sát trình duyệt</Badge>
                      )}
                    </div>

                    <span className="vbs-tabular rounded-full border border-vbs-border bg-vbs-surface2 px-2.5 py-0.5 text-[11.5px] font-bold text-vbs-muted">
                      Đã thi {item.attemptsUsed}/{item.maxAttempts} lượt
                    </span>
                  </div>

                  {/* Tên ca thi & Khóa/Lớp */}
                  <div>
                    <h2 className="text-[16.5px] font-bold leading-snug text-vbs-text">
                      {item.title}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-vbs-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-vbs-text">
                        <BookOpen className="h-3.5 w-3.5 text-brand" />
                        {item.courseTitle}
                      </span>
                      <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11.5px] font-bold text-brand">
                        Lớp {item.classCode}
                      </span>
                      {item.paperCode ? (
                        <span className="rounded bg-vbs-surface2 px-1.5 py-0.5 text-[11.5px] font-semibold text-vbs-muted">
                          Đề {item.paperCode}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Khung thông số kỹ thuật của Ca thi */}
                  <div className="grid gap-2 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3 text-[12.5px] text-vbs-muted sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-brand" />
                      <span>
                        Thời lượng:{' '}
                        <strong className="vbs-tabular text-vbs-text">
                          {formatNumberVN(item.durationMinutes, 0)} phút
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Target className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>
                        Điểm đạt tối thiểu:{' '}
                        <strong className="vbs-tabular text-vbs-text">
                          {formatPercentVN(item.passingScorePct, 0)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-start gap-2 sm:col-span-2">
                      <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                      <span className="vbs-tabular">
                        Khung giờ mở đề:{' '}
                        <strong className="text-vbs-text">{formatDateTimeVN(item.startsAt)}</strong>
                        {' → '}
                        <strong className="text-vbs-text">{formatDateTimeVN(item.endsAt)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Tóm tắt kết quả lượt thi gần nhất nếu có */}
                  {resultSummary ? (
                    <div
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2.5 text-[12.5px]',
                        resultSummary.status === 'SUSPENDED'
                          ? 'border-danger/30 bg-danger-50/70 text-danger'
                          : resultSummary.requiresManualGrading
                            ? 'border-warning/35 bg-warning-50/75 text-[#8E5B0B]'
                            : resultSummary.passed
                              ? 'border-success/30 bg-success-50/75 text-success'
                              : 'border-danger/30 bg-danger-50/70 text-danger'
                      )}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        {resultSummary.status === 'SUSPENDED' ? (
                          <XCircle className="h-4 w-4 shrink-0" />
                        ) : resultSummary.requiresManualGrading ? (
                          <Clock className="h-4 w-4 shrink-0" />
                        ) : resultSummary.passed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0" />
                        )}
                        <span>
                          {resultSummary.status === 'SUSPENDED'
                            ? EXAM_ATTEMPT_STATUS_LABELS_VN.SUSPENDED
                            : resultSummary.requiresManualGrading
                              ? 'Đang chờ Giảng viên chấm phần Tự luận'
                              : resultSummary.passed
                                ? 'Kết quả gần nhất: ĐẠT'
                                : 'Kết quả gần nhất: CHƯA ĐẠT'}
                        </span>
                      </div>

                      <div className="vbs-tabular font-bold">
                        {formatNumberVN(resultSummary.score, 2)}/
                        {formatNumberVN(resultSummary.maxScore, 2)} điểm (
                        {formatPercentVN(resultSummary.percentage, 2)})
                      </div>
                    </div>
                  ) : null}

                  {/* Lý do chưa mở hoặc hết lượt */}
                  {!item.activeAttemptId && !item.canStart && item.lockedReason ? (
                    <div className="flex items-center gap-2 rounded-[9px] border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12px] text-vbs-muted">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-vbs-faint" />
                      <span>{item.lockedReason}</span>
                    </div>
                  ) : null}
                </div>

                {/* Chân thẻ: Chế độ xem lại đáp án & Nút hành động */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-vbs-border pt-3.5">
                  <span className="text-[11.5px] text-vbs-faint">
                    {item.allowReviewAnswers
                      ? 'Cho phép xem lại chi tiết đáp án sau khi nộp'
                      : 'Bảo mật đề thi (không mở xem chi tiết đáp án)'}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {resultAttemptId ? (
                      <Link
                        href={`/learner/exams/attempts/${encodeURIComponent(resultAttemptId)}/result`}
                        className={cn(
                          'vbs-btn text-[13px]',
                          item.activeAttemptId || item.canStart
                            ? 'vbs-btn-secondary'
                            : 'vbs-btn-primary'
                        )}
                      >
                        <Eye className="h-4 w-4" />
                        Xem kết quả
                      </Link>
                    ) : null}

                    {item.activeAttemptId ? (
                      <Link href={roomHref} className="vbs-btn vbs-btn-accent text-[13px]">
                        <PlayCircle className="h-4 w-4" />
                        Tiếp tục bài đang làm
                      </Link>
                    ) : item.canStart ? (
                      <Link href={roomHref} className="vbs-btn vbs-btn-primary text-[13px]">
                        {item.attemptsUsed > 0 ? (
                          <>
                            <RotateCcw className="h-4 w-4" />
                            Thi lại (Lượt {item.attemptsUsed + 1})
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-4 w-4" />
                            Vào phòng thi
                          </>
                        )}
                      </Link>
                    ) : !resultAttemptId ? (
                      <button
                        type="button"
                        disabled
                        className="vbs-btn vbs-btn-secondary text-[12.5px]"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {item.status === 'SCHEDULED' ? 'Chưa tới giờ mở đề' : 'Ca thi đã khóa'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function LearnerExamsListPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerExamSessionsContent />
    </PermissionGate>
  );
}
