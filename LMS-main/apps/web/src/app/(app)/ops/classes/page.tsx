'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FilterX,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  CLASS_STATUSES,
  CLASS_STATUS_LABELS_VN,
  DELIVERY_MODES,
  DELIVERY_MODE_LABELS_VN,
  type ClassDto,
  type ClassStatus,
  type DeliveryMode,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN, getInitialsVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import { ClassEnrollmentsModal } from '@/components/ops/ClassEnrollmentsModal';
import {
  ClassStatusBadge,
  DeliveryModeBadge,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  OpsPagination,
} from '@/components/ops/OpsUi';

const PAGE_LIMIT = 15;

function ClassesManagementContent() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<DeliveryMode | ''>('');
  const [statusFilter, setStatusFilter] = useState<ClassStatus | ''>('');
  const [page, setPage] = useState(1);

  const [modalClass, setModalClass] = useState<ClassDto | null>(null);
  const [modalTab, setModalTab] = useState<'list' | 'import'>('list');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const classesQuery = useQuery({
    queryKey: [
      'ops-classes',
      {
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch,
        deliveryMode: modeFilter,
        status: statusFilter,
      },
    ],
    queryFn: () =>
      apiClient.listClasses({
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch || undefined,
        deliveryMode: modeFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  const rawClasses = classesQuery.data?.data ?? [];
  const meta = classesQuery.data?.meta;

  const classes = useMemo(() => {
    if (!searchInput.trim()) return rawClasses;
    return rawClasses.filter(
      (c) =>
        matchesSearchVN(c.code, searchInput) ||
        matchesSearchVN(c.name, searchInput) ||
        matchesSearchVN(c.courseTitle, searchInput) ||
        matchesSearchVN(c.instructorName, searchInput) ||
        matchesSearchVN(c.hostOrgName, searchInput)
    );
  }, [rawClasses, searchInput]);

  const stats = useMemo(() => {
    const total = meta?.totalItems ?? rawClasses.length;
    const inProgress = rawClasses.filter((c) => c.status === 'IN_PROGRESS').length;
    const openEnroll = rawClasses.filter((c) => c.status === 'OPEN_ENROLLMENT').length;
    const pendingTotal = rawClasses.reduce((sum, c) => sum + (c.pendingApprovalCount ?? 0), 0);
    return { total, inProgress, openEnroll, pendingTotal };
  }, [meta?.totalItems, rawClasses]);

  const openEnrollmentsModal = (cls: ClassDto, tab: 'list' | 'import') => {
    setModalClass(cls);
    setModalTab(tab);
  };

  const handleQuickHeaderImport = () => {
    if (classes.length === 0) {
      toast.warning(
        'Chưa có lớp học để nhập danh sách',
        'Vui lòng tạo lớp học mới trước khi nhập danh sách học viên Excel/CSV.'
      );
      return;
    }
    openEnrollmentsModal(classes[0], 'import');
  };

  const hasFilters = Boolean(searchInput || modeFilter || statusFilter);
  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setModeFilter('');
    setStatusFilter('');
    setPage(1);
  };

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Quản lý lớp học' }]} />

      <OpsPageHeader
        title="Quản lý Lớp học & Ghi danh"
        subtitle="Tổ chức lớp Online / Offline / Blended, kiểm soát sĩ số, danh sách chờ (Waitlist), duyệt đăng ký và nhập học viên hàng loạt."
        actions={
          <>
            <button
              type="button"
              onClick={() => void classesQuery.refetch()}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${classesQuery.isFetching ? 'animate-spin' : ''}`} />
              Làm mới
            </button>

            <PermissionGate permission="CLASS_ENROLL">
              <button
                type="button"
                onClick={handleQuickHeaderImport}
                className="vbs-btn vbs-btn-secondary"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Nhập Excel học viên
              </button>
            </PermissionGate>

            <Link href="/ops/classes/new" className="vbs-btn vbs-btn-primary">
              <Plus className="h-4 w-4" />
              Thêm lớp học
            </Link>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <OpsKpiCard
          label="Tổng số lớp học"
          value={stats.total}
          subtitle="Trong phạm vi quản lý / phân công"
          tone="brand"
          icon={<BookOpen className="h-5 w-5" />}
          loading={classesQuery.isLoading}
        />
        <OpsKpiCard
          label="Đang diễn ra"
          value={stats.inProgress}
          subtitle="Lớp đang tổ chức giảng dạy"
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
          loading={classesQuery.isLoading}
        />
        <OpsKpiCard
          label="Đang mở đăng ký"
          value={stats.openEnroll}
          subtitle="Cho phép học viên TKV ghi danh"
          tone="amber"
          icon={<CalendarDays className="h-5 w-5" />}
          loading={classesQuery.isLoading}
        />
        <OpsKpiCard
          label="Yêu cầu chờ phê duyệt"
          value={stats.pendingTotal}
          subtitle="Học viên chờ CBQL duyệt ghi danh"
          tone={stats.pendingTotal > 0 ? 'red' : 'brand'}
          icon={<ClipboardCheck className="h-5 w-5" />}
          loading={classesQuery.isLoading}
        />
      </div>

      {classesQuery.isError ? (
        <OpsErrorBanner error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />
      ) : null}

      {/* Toolbar tìm kiếm & lọc */}
      <div className="vbs-card mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo mã lớp, tên lớp, khóa học, giảng viên..."
              className="vbs-input pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Lọc theo hình thức đào tạo"
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value as DeliveryMode | '');
                setPage(1);
              }}
              className="vbs-input w-auto min-w-[185px]"
            >
              <option value="">Tất cả hình thức</option>
              {DELIVERY_MODES.map((m) => (
                <option key={m} value={m}>
                  {DELIVERY_MODE_LABELS_VN[m]}
                </option>
              ))}
            </select>

            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-semibold text-brand hover:bg-brand-50"
              >
                <FilterX className="h-4 w-4" />
                Xóa bộ lọc
              </button>
            ) : null}
          </div>
        </div>

        {/* Status Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-vbs-border pt-3">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('');
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
              statusFilter === ''
                ? 'border-brand bg-brand text-white'
                : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/50 hover:text-brand'
            }`}
          >
            Tất cả trạng thái
          </button>
          {CLASS_STATUSES.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(active ? '' : st);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/50 hover:text-brand'
                }`}
              >
                {CLASS_STATUS_LABELS_VN[st]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng danh sách lớp học */}
      <div className="vbs-card overflow-hidden">
        {classesQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-12 w-full" />
            ))}
          </div>
        ) : classes.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title={hasFilters ? 'Không tìm thấy lớp học phù hợp' : 'Chưa có lớp học nào được mở'}
              description={
                hasFilters
                  ? 'Thử điều chỉnh từ khóa tìm kiếm, hình thức hoặc trạng thái lớp.'
                  : 'Tạo lớp học mới từ danh mục Khóa học gốc và cấu hình tiêu chí hoàn thành.'
              }
              action={
                hasFilters ? (
                  <button type="button" onClick={resetFilters} className="vbs-btn vbs-btn-secondary">
                    Đặt lại bộ lọc
                  </button>
                ) : (
                  <Link href="/ops/classes/new" className="vbs-btn vbs-btn-primary">
                    <Plus className="h-4 w-4" />
                    Mở lớp học đầu tiên
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-3">Mã lớp</th>
                    <th className="px-4 py-3">Tên lớp / Khóa học gốc</th>
                    <th className="px-4 py-3">Giảng viên &amp; Đơn vị</th>
                    <th className="px-4 py-3">Hình thức</th>
                    <th className="px-4 py-3">Sĩ số / Ghi danh</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Quản lý học viên</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {classes.map((cls) => {
                    const enrolled = cls.enrolledCount ?? cls.activeCount ?? 0;
                    const pending = cls.pendingApprovalCount ?? 0;
                    const waitlisted = cls.waitlistedCount ?? 0;
                    const fillPct =
                      cls.maxLearners > 0
                        ? Math.min(100, Math.round((enrolled / cls.maxLearners) * 100))
                        : 0;

                    return (
                      <tr key={cls.id} className="hover:bg-brand-50/35">
                        <td className="px-4 py-3.5 align-top">
                          <span className="font-mono font-bold text-brand">{cls.code}</span>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-bold text-vbs-text">{cls.name}</div>
                          {cls.courseTitle ? (
                            <div className="mt-0.5 text-[12px] text-vbs-muted">
                              Khóa gốc: {cls.courseCode ? `${cls.courseCode} · ` : ''}
                              {cls.courseTitle}
                            </div>
                          ) : null}
                          <div className="vbs-tabular mt-1 text-[11.5px] text-vbs-faint">
                            {formatDateVN(cls.startDate)} – {formatDateVN(cls.endDate)}
                            {cls.roomLocation ? ` · ${cls.roomLocation}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-center gap-2">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">
                              {getInitialsVN(cls.instructorName || 'GV')}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-vbs-text">
                                {cls.instructorName || 'Chưa phân công'}
                              </div>
                              <div className="truncate text-[11.5px] text-vbs-faint">
                                {cls.hostOrgName || 'Trường VBS'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <DeliveryModeBadge mode={cls.deliveryMode} />
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="vbs-tabular font-semibold text-vbs-text">
                            {formatNumberVN(enrolled, 0)} / {formatNumberVN(cls.maxLearners, 0)}
                          </div>
                          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                            <div
                              className={`h-full rounded-full ${
                                fillPct >= 95 ? 'bg-accent' : 'bg-brand'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {pending > 0 ? (
                              <Badge variant="warning">{pending} chờ duyệt</Badge>
                            ) : null}
                            {waitlisted > 0 ? (
                              <Badge variant="accent">{waitlisted} waitlist</Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <ClassStatusBadge status={cls.status} />
                        </td>
                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEnrollmentsModal(cls, 'list')}
                              className="inline-flex items-center gap-1 rounded-lg border border-vbs-borderStrong bg-white px-2.5 py-1.5 text-[12px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
                            >
                              <Users className="h-3.5 w-3.5" />
                              Học viên
                            </button>

                            <PermissionGate permission="CLASS_ENROLL">
                              <button
                                type="button"
                                onClick={() => openEnrollmentsModal(cls, 'list')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                                  pending > 0
                                    ? 'bg-brand text-white hover:bg-brand-700'
                                    : 'border border-brand/30 bg-brand-50 text-brand hover:bg-brand hover:text-white'
                                }`}
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Duyệt đăng ký{pending > 0 ? ` (${pending})` : ''}
                              </button>
                            </PermissionGate>

                            <PermissionGate permission="CLASS_ENROLL">
                              <button
                                type="button"
                                onClick={() => openEnrollmentsModal(cls, 'import')}
                                className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1.5 text-[12px] font-semibold text-vbs-muted transition-colors hover:border-brand hover:text-brand"
                                title="Nhập danh sách học viên từ Excel/CSV"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                Nhập Excel
                              </button>
                            </PermissionGate>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {meta && meta.totalItems > PAGE_LIMIT ? (
              <OpsPagination
                page={meta.page ?? page}
                limit={meta.limit ?? PAGE_LIMIT}
                totalItems={meta.totalItems}
                totalPages={meta.totalPages}
                itemLabel="lớp học"
                onPageChange={setPage}
              />
            ) : null}
          </>
        )}
      </div>

      {/* Modal Quản lý Học viên — Duyệt Đăng ký & Nhập Excel/CSV */}
      <ClassEnrollmentsModal
        open={Boolean(modalClass)}
        classItem={modalClass}
        initialTab={modalTab}
        onClose={() => setModalClass(null)}
        onMutated={() => void classesQuery.refetch()}
      />
    </div>
  );
}

export default function OpsClassesPage() {
  return (
    <PermissionGate
      permission="CLASS_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền truy cập Quản lý lớp học"
          description="Chức năng Quản lý lớp học yêu cầu quyền CLASS_MANAGE."
        />
      }
    >
      <ClassesManagementContent />
    </PermissionGate>
  );
}
