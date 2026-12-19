'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FilePenLine,
  FileText,
  Paperclip,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import type {
  AssignmentSubmissionDto,
  AssignmentSubmissionStatus,
  AssignmentSummaryDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { AssignmentStatusBadge, GradingModal } from '@/components/assignments';
import { OpsAccessDenied, extractOpsError } from '@/components/ops/OpsUi';
import { cn } from '@/lib/cn';

type SubmissionFilter = 'ALL' | AssignmentSubmissionStatus;

const SUBMISSION_FILTERS: Array<{ key: SubmissionFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả bài nộp' },
  { key: 'SUBMITTED', label: 'Chờ chấm (SUBMITTED)' },
  { key: 'GRADED', label: 'Đã chấm (GRADED)' },
  { key: 'DRAFT', label: 'Đang lưu nháp (DRAFT)' },
  { key: 'RETURNED', label: 'Trả lại bổ sung' },
];

function OpsAssignmentsContent() {
  const searchParams = useSearchParams();
  const queryAssignmentId = searchParams.get('assignmentId');
  const queryClient = useQueryClient();

  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(queryAssignmentId ?? '');
  const [statusFilter, setStatusFilter] = useState<SubmissionFilter>('ALL');
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [gradingSubmission, setGradingSubmission] = useState<AssignmentSubmissionDto | null>(null);

  const assignmentsQuery = useQuery({
    queryKey: ['ops-assignments'],
    queryFn: () => apiClient.listAssignments({ limit: 100 }),
  });

  const assignments = useMemo(() => assignmentsQuery.data?.data ?? [], [assignmentsQuery.data?.data]);

  // Đồng bộ lựa chọn bài tự luận từ query param hoặc chọn mặc định bài đầu tiên
  useEffect(() => {
    if (queryAssignmentId && assignments.some((a) => a.id === queryAssignmentId)) {
      setSelectedAssignmentId(queryAssignmentId);
      return;
    }
    if (!selectedAssignmentId && assignments.length > 0) {
      setSelectedAssignmentId(assignments[0].id);
    }
  }, [assignments, queryAssignmentId, selectedAssignmentId]);

  const filteredAssignments = useMemo(() => {
    if (!assignmentSearch.trim()) return assignments;
    return assignments.filter(
      (a) =>
        matchesSearchVN(a.title, assignmentSearch) ||
        matchesSearchVN(a.classCode, assignmentSearch) ||
        matchesSearchVN(a.className, assignmentSearch) ||
        matchesSearchVN(a.courseTitle, assignmentSearch)
    );
  }, [assignments, assignmentSearch]);

  const selectedAssignment: AssignmentSummaryDto | null = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) ?? null,
    [assignments, selectedAssignmentId]
  );

  const submissionsQuery = useQuery({
    queryKey: [
      'ops-assignment-submissions',
      selectedAssignmentId,
      statusFilter === 'ALL' ? undefined : statusFilter,
    ],
    queryFn: () =>
      apiClient.listAssignmentSubmissions(selectedAssignmentId, {
        limit: 100,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
    enabled: Boolean(selectedAssignmentId),
  });

  const rawSubmissions = useMemo(
    () => submissionsQuery.data?.data ?? [],
    [submissionsQuery.data?.data]
  );

  const filteredSubmissions = useMemo(() => {
    if (!submissionSearch.trim()) return rawSubmissions;
    return rawSubmissions.filter(
      (s) =>
        matchesSearchVN(s.learnerFullName, submissionSearch) ||
        matchesSearchVN(s.learnerEmployeeCode, submissionSearch) ||
        matchesSearchVN(s.learnerOrgName, submissionSearch)
    );
  }, [rawSubmissions, submissionSearch]);

  const handleGraded = () => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['ops-assignments'] }),
      queryClient.invalidateQueries({
        queryKey: ['ops-assignment-submissions', selectedAssignmentId],
      }),
      queryClient.invalidateQueries({ queryKey: ['ops-dashboard'] }),
    ]);
  };

  const assignmentsError = assignmentsQuery.isError
    ? extractOpsError(assignmentsQuery.error, 'Không thể tải danh sách bài tự luận.')
    : null;
  const submissionsError = submissionsQuery.isError
    ? extractOpsError(submissionsQuery.error, 'Không thể tải danh sách bài nộp của học viên.')
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Nghiệp vụ Đào tạo › Chấm bài tự luận</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Chấm bài tự luận học viên
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Xem bài làm trực tuyến, kiểm tra tệp đính kèm, chấm điểm hoặc trả lại yêu cầu bổ sung trong phạm vi lớp phụ trách.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void assignmentsQuery.refetch();
            if (selectedAssignmentId) void submissionsQuery.refetch();
          }}
          disabled={assignmentsQuery.isFetching || submissionsQuery.isFetching}
          className="vbs-btn vbs-btn-secondary"
        >
          <RefreshCw
            className={cn(
              'h-4 w-4',
              (assignmentsQuery.isFetching || submissionsQuery.isFetching) && 'animate-spin'
            )}
          />
          Làm mới dữ liệu
        </button>
      </div>

      {assignmentsError ? (
        <div className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50/70 p-4 text-[13px] text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{assignmentsError.message}</span>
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

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Cột trái: Danh sách bài tự luận trong phạm vi DataScope */}
        <aside className="vbs-card flex flex-col p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-vbs-text">
              Danh sách bài tự luận ({assignments.length})
            </h2>
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={assignmentSearch}
              onChange={(e) => setAssignmentSearch(e.target.value)}
              placeholder="Tìm tên bài, mã lớp..."
              className="vbs-input w-full pl-9"
            />
          </div>

          {assignmentsQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : filteredAssignments.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Không có bài tự luận"
              description="Chưa có bài tự luận nào trong phạm vi dữ liệu của bạn."
              className="py-8"
            />
          ) : (
            <div className="max-h-[620px] space-y-2 overflow-y-auto pr-0.5">
              {filteredAssignments.map((item) => {
                const isSelected = item.id === selectedAssignmentId;
                const pendingCount = item.submissionStats?.pendingGradeCount ?? 0;
                const gradedCount = item.submissionStats?.gradedCount ?? 0;
                const submittedCount = item.submissionStats?.submittedCount ?? 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedAssignmentId(item.id)}
                    className={cn(
                      'w-full rounded-vbs border p-3.5 text-left transition-colors',
                      isSelected
                        ? 'border-brand bg-brand-50/70 shadow-sm'
                        : 'border-vbs-border bg-white hover:border-brand/40 hover:bg-vbs-surface2'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13.5px] font-bold leading-snug text-vbs-text">
                        {item.title}
                      </div>
                      {pendingCount > 0 ? (
                        <Badge variant="warning" className="shrink-0">
                          {pendingCount} chờ chấm
                        </Badge>
                      ) : null}
                    </div>

                    <div className="mt-1 text-[12px] text-vbs-muted">
                      {item.classCode ? (
                        <span className="font-semibold text-brand">{item.classCode}</span>
                      ) : null}
                      {item.classCode && item.courseTitle ? ' · ' : ''}
                      <span>{item.courseTitle ?? item.className ?? ''}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-vbs-faint">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        Hạn: {item.dueAt ? formatDateTimeVN(item.dueAt) : 'Không giới hạn'}
                      </span>
                      {item.submissionStats ? (
                        <span className="vbs-tabular text-vbs-muted">
                          Đã chấm {gradedCount}/{submittedCount}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Cột phải: Bảng bài nộp của bài tự luận đang chọn */}
        <section className="vbs-card space-y-4 p-5 lg:col-span-8">
          {!selectedAssignment ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" />}
              title="Chọn một bài tự luận để bắt đầu chấm điểm"
              description="Chọn bài tự luận ở danh sách bên trái để xem toàn bộ bài nộp của học viên."
            />
          ) : (
            <>
              {/* Thông tin bài tự luận đang chọn */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-vbs-border pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAssignment.classCode ? (
                      <Badge variant="brand">Lớp {selectedAssignment.classCode}</Badge>
                    ) : null}
                    <Badge variant="accent">
                      Thang điểm: {formatNumberVN(selectedAssignment.maxScore, 0)}
                    </Badge>
                  </div>
                  <h2 className="mt-1.5 text-[18px] font-bold text-vbs-text">
                    {selectedAssignment.title}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                    {selectedAssignment.courseTitle ?? selectedAssignment.className}
                    {selectedAssignment.dueAt
                      ? ` · Hạn nộp: ${formatDateTimeVN(selectedAssignment.dueAt)}`
                      : ''}
                  </p>
                </div>

                {selectedAssignment.submissionStats ? (
                  <div className="flex items-center gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 px-3.5 py-2 text-[12px]">
                    <div>
                      <div className="text-vbs-faint">Chờ chấm</div>
                      <div className="vbs-tabular text-[15px] font-bold text-[#B4791A]">
                        {formatNumberVN(selectedAssignment.submissionStats.pendingGradeCount, 0)}
                      </div>
                    </div>
                    <span className="h-7 w-px bg-vbs-border" />
                    <div>
                      <div className="text-vbs-faint">Đã chấm</div>
                      <div className="vbs-tabular text-[15px] font-bold text-success">
                        {formatNumberVN(selectedAssignment.submissionStats.gradedCount, 0)}
                      </div>
                    </div>
                    <span className="h-7 w-px bg-vbs-border" />
                    <div>
                      <div className="text-vbs-faint">Tổng nộp</div>
                      <div className="vbs-tabular text-[15px] font-bold text-vbs-text">
                        {formatNumberVN(selectedAssignment.submissionStats.submittedCount, 0)}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Bộ lọc trạng thái & Tìm học viên */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUBMISSION_FILTERS.map((f) => {
                    const active = statusFilter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setStatusFilter(f.key)}
                        className={cn(
                          'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                          active
                            ? 'border-brand bg-brand text-white'
                            : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40 hover:text-brand'
                        )}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    type="search"
                    value={submissionSearch}
                    onChange={(e) => setSubmissionSearch(e.target.value)}
                    placeholder="Tìm học viên, mã NV..."
                    className="vbs-input w-full pl-9"
                  />
                </div>
              </div>

              {submissionsError ? (
                <div className="flex items-center justify-between gap-2 rounded-vbs border border-danger/30 bg-danger-50 p-3.5 text-[13px] text-danger">
                  <span>{submissionsError.message}</span>
                  <button
                    type="button"
                    onClick={() => void submissionsQuery.refetch()}
                    className="vbs-btn vbs-btn-secondary text-[12px]"
                  >
                    Thử lại
                  </button>
                </div>
              ) : null}

              {/* Bảng danh sách bài nộp */}
              {submissionsQuery.isLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : filteredSubmissions.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  title="Không có bài nộp nào phù hợp"
                  description="Chưa có học viên nào ở trạng thái đã chọn cho bài tự luận này."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                        <th className="px-3.5 py-2.5">Học viên</th>
                        <th className="px-3.5 py-2.5">Trạng thái</th>
                        <th className="px-3.5 py-2.5">Thời gian nộp</th>
                        <th className="px-3.5 py-2.5">Đính kèm</th>
                        <th className="px-3.5 py-2.5">Điểm số</th>
                        <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vbs-border">
                      {filteredSubmissions.map((sub) => {
                        const attCount = sub.attachments?.length ?? 0;
                        const maxScore = sub.maxScore ?? selectedAssignment.maxScore ?? 100;
                        return (
                          <tr key={sub.id} className="hover:bg-brand-50/35">
                            <td className="px-3.5 py-3">
                              <div className="font-bold text-vbs-text">
                                {sub.learnerFullName ?? 'Học viên'}
                              </div>
                              <div className="text-[11.5px] text-vbs-faint">
                                {sub.learnerEmployeeCode ? `${sub.learnerEmployeeCode} · ` : ''}
                                {sub.learnerOrgName ?? 'Đơn vị TKV'}
                              </div>
                            </td>
                            <td className="px-3.5 py-3">
                              <AssignmentStatusBadge status={sub.status} />
                            </td>
                            <td className="vbs-tabular px-3.5 py-3 text-vbs-muted">
                              {sub.submittedAt
                                ? formatDateTimeVN(sub.submittedAt)
                                : sub.lastAutosavedAt
                                  ? `Nháp: ${formatDateTimeVN(sub.lastAutosavedAt)}`
                                  : '—'}
                            </td>
                            <td className="px-3.5 py-3">
                              {attCount > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand">
                                  <Paperclip className="h-3.5 w-3.5" />
                                  {attCount} tệp
                                </span>
                              ) : (
                                <span className="text-vbs-faint">0</span>
                              )}
                            </td>
                            <td className="vbs-tabular px-3.5 py-3 font-bold text-vbs-text">
                              {sub.score !== null && sub.score !== undefined ? (
                                <span className="text-success">
                                  {formatNumberVN(sub.score, 1)} / {formatNumberVN(maxScore, 0)}
                                </span>
                              ) : (
                                <span className="font-normal text-vbs-faint">Chưa chấm</span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setGradingSubmission(sub)}
                                className={cn(
                                  'vbs-btn px-3 py-1.5 text-[12px]',
                                  sub.status === 'SUBMITTED'
                                    ? 'vbs-btn-primary'
                                    : 'vbs-btn-secondary'
                                )}
                              >
                                <FilePenLine className="h-3.5 w-3.5" />
                                {sub.status === 'GRADED' ? 'Xem / Sửa điểm' : 'Chấm bài'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Modal chấm điểm bài nộp */}
      <GradingModal
        open={Boolean(gradingSubmission)}
        onClose={() => setGradingSubmission(null)}
        assignment={selectedAssignment}
        submission={gradingSubmission}
        onGraded={handleGraded}
      />
    </div>
  );
}

export default function OpsAssignmentsPage() {
  return (
    <PermissionGate
      permission="CLASS_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền truy cập trang Chấm bài tự luận"
          description="Chức năng này chỉ dành cho Giảng viên (GV), Cán bộ Quản lý Đào tạo (CBQL) và Quản trị hệ thống (AD) có quyền CLASS_MANAGE."
        />
      }
    >
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-96 w-full" />
          </div>
        }
      >
        <OpsAssignmentsContent />
      </Suspense>
    </PermissionGate>
  );
}
