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
  Clock,
  FileEdit,
  FileText,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import type { AssignmentSummaryDto } from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { AssignmentStatusBadge } from '@/components/assignments';
import { extractOpsError } from '@/components/ops/OpsUi';
import { cn } from '@/lib/cn';

type FilterTab = 'ALL' | 'NOT_SUBMITTED' | 'DRAFT' | 'SUBMITTED' | 'GRADED' | 'RETURNED';

const FILTER_TABS: Array<{ key: FilterTab; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'NOT_SUBMITTED', label: 'Chưa nộp' },
  { key: 'DRAFT', label: 'Đang lưu nháp' },
  { key: 'SUBMITTED', label: 'Đã nộp chờ chấm' },
  { key: 'GRADED', label: 'Đã chấm điểm' },
  { key: 'RETURNED', label: 'Cần bổ sung' },
];

function isOverdueDate(dueAt: string | null | undefined, status: string | null | undefined): boolean {
  if (!dueAt) return false;
  if (status === 'SUBMITTED' || status === 'GRADED') return false;
  const time = new Date(dueAt).getTime();
  return Number.isFinite(time) && time < Date.now();
}

function isDueSoonDate(dueAt: string | null | undefined, status: string | null | undefined): boolean {
  if (!dueAt) return false;
  if (status === 'SUBMITTED' || status === 'GRADED') return false;
  const diff = new Date(dueAt).getTime() - Date.now();
  return Number.isFinite(diff) && diff > 0 && diff <= 48 * 60 * 60 * 1000;
}

function getActionLabel(item: AssignmentSummaryDto): string {
  const status = item.mySubmission?.status;
  if (status === 'GRADED') return 'Xem điểm & nhận xét';
  if (status === 'SUBMITTED') return 'Xem bài đã nộp';
  if (status === 'RETURNED') return 'Chỉnh sửa & nộp lại';
  if (status === 'DRAFT') return 'Tiếp tục làm bài';
  return 'Làm bài ngay';
}

export default function LearnerAssignmentsPage() {
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const assignmentsQuery = useQuery({
    queryKey: ['learner-assignments'],
    queryFn: () => apiClient.listAssignments({ limit: 100 }),
  });

  const assignments = assignmentsQuery.data?.data ?? [];

  const counts = useMemo(() => {
    let notSubmitted = 0;
    let draft = 0;
    let submitted = 0;
    let graded = 0;
    let returned = 0;

    for (const item of assignments) {
      const status = item.mySubmission?.status;
      if (!status) notSubmitted += 1;
      else if (status === 'DRAFT') draft += 1;
      else if (status === 'SUBMITTED') submitted += 1;
      else if (status === 'GRADED') graded += 1;
      else if (status === 'RETURNED') returned += 1;
    }

    return {
      ALL: assignments.length,
      NOT_SUBMITTED: notSubmitted,
      DRAFT: draft,
      SUBMITTED: submitted,
      GRADED: graded,
      RETURNED: returned,
    };
  }, [assignments]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((item) => {
      const status = item.mySubmission?.status ?? null;
      if (filterTab === 'NOT_SUBMITTED' && status !== null) return false;
      if (filterTab === 'DRAFT' && status !== 'DRAFT') return false;
      if (filterTab === 'SUBMITTED' && status !== 'SUBMITTED') return false;
      if (filterTab === 'GRADED' && status !== 'GRADED') return false;
      if (filterTab === 'RETURNED' && status !== 'RETURNED') return false;

      if (searchQuery.trim()) {
        return (
          matchesSearchVN(item.title, searchQuery) ||
          matchesSearchVN(item.courseTitle, searchQuery) ||
          matchesSearchVN(item.className, searchQuery) ||
          matchesSearchVN(item.classCode, searchQuery)
        );
      }
      return true;
    });
  }, [assignments, filterTab, searchQuery]);

  const errorInfo = assignmentsQuery.isError
    ? extractOpsError(assignmentsQuery.error, 'Không thể tải danh sách bài tự luận.')
    : null;

  return (
    <div className="space-y-5">
      {/* Tiêu đề trang */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Học tập › Bài tự luận</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Danh sách Bài tự luận của tôi
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Soạn thảo trực tuyến tự động lưu nháp, đính kèm tệp ≤ 20 MB và theo dõi kết quả chấm điểm từ Giảng viên.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void assignmentsQuery.refetch()}
          disabled={assignmentsQuery.isFetching}
          className="vbs-btn vbs-btn-secondary"
        >
          <RefreshCw className={cn('h-4 w-4', assignmentsQuery.isFetching && 'animate-spin')} />
          Làm mới
        </button>
      </div>

      {/* 4 Thẻ thống kê nhanh */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <FileText className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tổng bài tự luận</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.ALL, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Trong các lớp đang ghi danh</div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-warning-50 text-[#B4791A]">
            <FileEdit className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Chưa nộp / Đang làm</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.NOT_SUBMITTED + counts.DRAFT + counts.RETURNED, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-[#B4791A]">
            {counts.DRAFT} bản nháp · {counts.RETURNED} cần bổ sung
          </div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <Send className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Đã nộp chờ chấm</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.SUBMITTED, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-vbs-faint">Đang chờ Giảng viên phản hồi</div>
        </div>

        <div className="vbs-card relative p-4">
          <div className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-[10px] bg-success-50 text-success">
            <Award className="h-4 w-4" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Đã chấm điểm</div>
          <div className="vbs-tabular mt-1.5 text-[24px] font-bold text-vbs-text">
            {formatNumberVN(counts.GRADED, 0)}
          </div>
          <div className="mt-1 text-[11.5px] text-success">Đã có điểm số và nhận xét</div>
        </div>
      </div>

      {/* Bộ lọc trạng thái & Tìm kiếm */}
      <div className="vbs-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lọc theo trạng thái bài tự luận">
            {FILTER_TABS.map((tab) => {
              const isActive = filterTab === tab.key;
              const tabCount = counts[tab.key];
              if (tab.key === 'RETURNED' && tabCount === 0 && !isActive) {
                return null;
              }
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilterTab(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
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

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên bài tự luận, lớp học..."
              className="vbs-input w-full pl-9"
            />
          </div>
        </div>
      </div>

      {/* Thông báo lỗi nếu gọi API thất bại */}
      {errorInfo ? (
        <div className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50/70 p-4 text-[13px] text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorInfo.message}</span>
          </div>
          <button
            type="button"
            onClick={() => void assignmentsQuery.refetch()}
            className="vbs-btn vbs-btn-secondary text-[12px]"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Danh sách bài tự luận */}
      {assignmentsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="vbs-card space-y-3 p-5">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-6 w-32" />
              </div>
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      ) : filteredAssignments.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Không có bài tự luận nào phù hợp"
          description={
            searchQuery.trim() || filterTab !== 'ALL'
              ? 'Hãy thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.'
              : 'Hiện tại bạn chưa có bài tự luận nào được giao trong các lớp đang học.'
          }
          action={
            searchQuery.trim() || filterTab !== 'ALL' ? (
              <button
                type="button"
                onClick={() => {
                  setFilterTab('ALL');
                  setSearchQuery('');
                }}
                className="vbs-btn vbs-btn-secondary"
              >
                Xóa bộ lọc
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredAssignments.map((item) => {
            const submission = item.mySubmission;
            const status = submission?.status ?? null;
            const overdue = isOverdueDate(item.dueAt, status);
            const dueSoon = isDueSoonDate(item.dueAt, status);
            const hasScore =
              status === 'GRADED' &&
              submission?.score !== null &&
              submission?.score !== undefined;

            return (
              <article
                key={item.id}
                className="vbs-card flex flex-col justify-between gap-4 p-5 transition-colors hover:border-brand/40"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AssignmentStatusBadge status={status} />
                      {overdue ? (
                        <Badge variant="danger">
                          <AlertTriangle className="h-3 w-3" />
                          Quá hạn nộp
                        </Badge>
                      ) : dueSoon ? (
                        <Badge variant="warning">
                          <Clock className="h-3 w-3" />
                          Sắp hết hạn
                        </Badge>
                      ) : null}
                    </div>

                    {hasScore ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-50 px-3 py-1 text-[12.5px] font-bold text-success">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span className="vbs-tabular">
                          {formatNumberVN(submission.score, 1)} / {formatNumberVN(item.maxScore, 0)} điểm
                        </span>
                      </div>
                    ) : (
                      <span className="vbs-tabular text-[12px] font-semibold text-vbs-muted">
                        Tối đa {formatNumberVN(item.maxScore, 0)} điểm
                      </span>
                    )}
                  </div>

                  <div>
                    <Link
                      href={`/learner/assignments/${item.id}`}
                      className="text-[16px] font-bold leading-snug text-vbs-text transition-colors hover:text-brand"
                    >
                      {item.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-vbs-muted">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-brand" />
                        {item.courseTitle ?? item.className ?? 'Khóa đào tạo VBS'}
                      </span>
                      {item.classCode ? (
                        <span className="rounded bg-vbs-surface2 px-1.5 py-0.5 text-[11.5px] font-semibold text-vbs-muted">
                          {item.classCode}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12px] text-vbs-muted">
                    <span className={cn('inline-flex items-center gap-1.5', overdue && 'font-semibold text-danger')}>
                      <CalendarClock className="h-3.5 w-3.5" />
                      Hạn nộp: {item.dueAt ? formatDateTimeVN(item.dueAt) : 'Không giới hạn'}
                    </span>
                    {item.questionCount ? (
                      <span>{item.questionCount} câu hỏi</span>
                    ) : null}
                    {submission?.submittedAt ? (
                      <span>Đã nộp: {formatDateTimeVN(submission.submittedAt)}</span>
                    ) : submission?.lastAutosavedAt ? (
                      <span>Lưu nháp: {formatDateTimeVN(submission.lastAutosavedAt)}</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-vbs-border pt-3.5">
                  <span className="text-[12px] text-vbs-faint">
                    Tệp đính kèm tối đa {item.maxFileSizeMb ?? 20} MB
                  </span>
                  <Link
                    href={`/learner/assignments/${item.id}`}
                    className={cn(
                      'vbs-btn text-[13px]',
                      status === 'GRADED' || status === 'SUBMITTED'
                        ? 'vbs-btn-secondary'
                        : 'vbs-btn-primary'
                    )}
                  >
                    {getActionLabel(item)} →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
