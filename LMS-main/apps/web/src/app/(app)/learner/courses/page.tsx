'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FilterX,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DELIVERY_MODES,
  LEARNER_COURSE_FILTER_STATUSES,
  type CourseDto,
  type DeliveryMode,
  type LearnerCourseFilterStatus,
} from '@lms/shared-types';
import { formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import {
  CourseCard,
  DELIVERY_MODE_SHORT_VN,
  LearnerAccessDeniedFallback,
  getLearnerStatusLabel,
} from '@/components/learner';

type SortOption = 'newest' | 'title_asc' | 'progress_desc' | 'hours_desc';
const PAGE_SIZE_OPTIONS = [8, 16, 24] as const;
type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function LearnerCoursesContent() {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LearnerCourseFilterStatus | 'ALL'>('ALL');
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryMode | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(8);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const coursesQuery = useQuery({
    queryKey: [
      'learner',
      'courses',
      {
        learnerStatus: statusFilter === 'ALL' ? undefined : statusFilter,
        deliveryMode: deliveryFilter === 'ALL' ? undefined : deliveryFilter,
        search: debouncedSearch || undefined,
      },
    ],
    queryFn: () =>
      apiClient.listCourses({
        page: 1,
        limit: 200,
        status: 'PUBLISHED',
        ...(statusFilter !== 'ALL' ? { learnerStatus: statusFilter } : {}),
        ...(deliveryFilter !== 'ALL' ? { deliveryMode: deliveryFilter } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      }),
  });

  const rawCourses: CourseDto[] = coursesQuery.data?.data ?? [];

  // Lọc bổ trợ phía client bằng .toLocaleLowerCase('vi') + sắp xếp theo lựa chọn
  const filteredAndSortedCourses = useMemo(() => {
    const queryTerm = searchInput.trim().toLocaleLowerCase('vi');
    const filtered = rawCourses.filter((course) => {
      if (queryTerm) {
        const hay = `${course.title} ${course.code} ${course.programName ?? ''} ${course.programCategory ?? ''}`;
        if (
          !hay.toLocaleLowerCase('vi').includes(queryTerm) &&
          !matchesSearchVN(hay, queryTerm)
        ) {
          return false;
        }
      }
      if (deliveryFilter !== 'ALL' && course.defaultDeliveryMode !== deliveryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'MANDATORY') {
          if (!course.isMandatory && course.learnerStatus !== 'MANDATORY') return false;
        } else if (course.learnerStatus && course.learnerStatus !== statusFilter) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'title_asc':
          return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' });
        case 'progress_desc':
          return (b.learnerProgressPct ?? 0) - (a.learnerProgressPct ?? 0);
        case 'hours_desc':
          return (b.estimatedHours ?? 0) - (a.estimatedHours ?? 0);
        case 'newest':
        default: {
          const timeA = Date.parse(a.updatedAt ?? a.createdAt ?? '') || 0;
          const timeB = Date.parse(b.updatedAt ?? b.createdAt ?? '') || 0;
          return timeB - timeA;
        }
      }
    });
    return sorted;
  }, [rawCourses, searchInput, deliveryFilter, statusFilter, sortBy]);

  const totalItems = filteredAndSortedCourses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pagedCourses = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredAndSortedCourses.slice(startIdx, startIdx + pageSize);
  }, [filteredAndSortedCourses, safePage, pageSize]);

  const startRange = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRange = Math.min(safePage * pageSize, totalItems);
  const hasActiveFilters =
    searchInput.trim().length > 0 || statusFilter !== 'ALL' || deliveryFilter !== 'ALL';

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setDeliveryFilter('ALL');
    setSortBy('newest');
    setPage(1);
  };

  const handleFilterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setDebouncedSearch(searchInput.trim());
    setPage(1);
  };

  const pageNumbers = buildPageNumbers(safePage, totalPages);

  return (
    <section className="mx-auto max-w-[1540px] space-y-5" aria-labelledby="learnerCoursesTitle">
      {/* Header & Chuyển đổi Lưới / Danh sách (khớp khoa-hoc-cua-toi.html) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Học tập › Khóa học của tôi</div>
          <h1
            id="learnerCoursesTitle"
            className="mt-1 text-[25px] font-bold leading-tight tracking-tight text-vbs-text"
          >
            Danh sách khóa học
          </h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">
            Xem các khóa học được phân công bắt buộc, đang theo học hoặc mở đăng ký tại VBS – TKV.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-[9px] border border-vbs-border bg-vbs-surface p-1 shadow-vbs"
          role="group"
          aria-label="Chế độ hiển thị danh sách khóa học"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            title="Chế độ Lưới 4 cột"
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors',
              viewMode === 'grid'
                ? 'bg-brand-50 text-brand'
                : 'text-vbs-muted hover:bg-vbs-bg hover:text-vbs-text'
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            title="Chế độ Danh sách"
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors',
              viewMode === 'list'
                ? 'bg-brand-50 text-brand'
                : 'text-vbs-muted hover:bg-vbs-bg hover:text-vbs-text'
            )}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Thanh lọc 5 cột (khớp khoa-hoc-cua-toi.css) */}
      <form
        onSubmit={handleFilterSubmit}
        className="vbs-card grid grid-cols-1 items-end gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(230px,1.5fr)_repeat(3,minmax(145px,1fr))_auto] xl:p-5"
      >
        <div className="sm:col-span-2 lg:col-span-2 xl:col-span-1">
          <label
            htmlFor="learnerCourseSearch"
            className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tìm kiếm khóa học
          </label>
          <div className="flex h-[38px] items-center gap-2 rounded-full border border-vbs-border bg-vbs-surface px-3.5 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
            <Search className="h-4 w-4 shrink-0 text-vbs-faint" />
            <input
              id="learnerCourseSearch"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên, mã khóa học, chủ đề..."
              className="w-full min-w-0 border-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="learnerStatusFilter"
            className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
          >
            Trạng thái
          </label>
          <select
            id="learnerStatusFilter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as LearnerCourseFilterStatus | 'ALL');
              setPage(1);
            }}
            className="h-[38px] w-full rounded-[8px] border border-vbs-border bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          >
            <option value="ALL">Tất cả trạng thái</option>
            {LEARNER_COURSE_FILTER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {getLearnerStatusLabel(st)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="learnerDeliveryFilter"
            className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
          >
            Hình thức
          </label>
          <select
            id="learnerDeliveryFilter"
            value={deliveryFilter}
            onChange={(e) => {
              setDeliveryFilter(e.target.value as DeliveryMode | 'ALL');
              setPage(1);
            }}
            className="h-[38px] w-full rounded-[8px] border border-vbs-border bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          >
            <option value="ALL">Tất cả hình thức</option>
            {DELIVERY_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {DELIVERY_MODE_SHORT_VN[mode]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="learnerSortBy"
            className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
          >
            Sắp xếp
          </label>
          <select
            id="learnerSortBy"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortOption);
              setPage(1);
            }}
            className="h-[38px] w-full rounded-[8px] border border-vbs-border bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          >
            <option value="newest">Mới nhất</option>
            <option value="title_asc">Tên khóa học (A–Z)</option>
            <option value="progress_desc">Tiến độ học</option>
            <option value="hours_desc">Thời lượng đào tạo</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button type="submit" className="vbs-btn vbs-btn-primary h-[38px] min-h-0 flex-1 px-4 xl:flex-none">
            <Search className="h-4 w-4" />
            Tìm kiếm
          </button>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={handleResetFilters}
              title="Xóa toàn bộ bộ lọc"
              className="vbs-btn vbs-btn-secondary h-[38px] min-h-0 px-3"
            >
              <FilterX className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </form>

      {/* Thông báo lỗi tải API */}
      {coursesQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-vbs border border-danger/30 bg-danger-50 px-4 py-3.5 text-[13.5px] text-danger"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              {isLmsApiError(coursesQuery.error)
                ? coursesQuery.error.message
                : 'Không thể tải danh sách khóa học. Vui lòng thử lại.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void coursesQuery.refetch()}
            className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12.5px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Nội dung danh sách khóa học */}
      {coursesQuery.isLoading ? (
        <div
          className={cn(
            'grid gap-[18px]',
            viewMode === 'list'
              ? 'grid-cols-1'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          )}
        >
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-[11px] border border-vbs-border bg-vbs-surface shadow-vbs"
            >
              <Skeleton className="h-[152px] w-full rounded-none" />
              <div className="space-y-2.5 p-3.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-2 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : pagedCourses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Không tìm thấy khóa học phù hợp"
          description={
            hasActiveFilters
              ? 'Không có khóa học nào khớp với từ khóa hoặc bộ lọc hiện tại. Hãy thử thay đổi điều kiện tìm kiếm.'
              : 'Hiện chưa có khóa học nào được phát hành trong danh mục đào tạo của bạn.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="vbs-btn vbs-btn-secondary"
              >
                <FilterX className="h-4 w-4" />
                Xóa bộ lọc
              </button>
            ) : undefined
          }
        />
      ) : (
        <div
          className={cn(
            'grid',
            viewMode === 'list'
              ? 'grid-cols-1 gap-3'
              : 'grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
          )}
        >
          {pagedCourses.map((course) => (
            <CourseCard key={course.id} course={course} viewMode={viewMode} />
          ))}
        </div>
      )}

      {/* Phân trang 8 / 16 / 24 (khớp khoa-hoc-cua-toi.html) */}
      {totalItems > 0 ? (
        <footer className="grid grid-cols-1 items-center gap-3.5 pt-2 text-[12.5px] text-vbs-text md:grid-cols-[1fr_auto_1fr]">
          <div className="vbs-tabular text-center md:text-left">
            Hiển thị <strong>{formatNumberVN(startRange, 0)}</strong> –{' '}
            <strong>{formatNumberVN(endRange, 0)}</strong> trong{' '}
            <strong>{formatNumberVN(totalItems, 0)}</strong> khóa học
          </div>

          <nav
            aria-label="Phân trang danh sách khóa học"
            className="flex items-center justify-center gap-1.5"
          >
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-vbs-border bg-vbs-surface text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:bg-vbs-surface2 disabled:text-vbs-faint"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="inline-flex h-9 w-9 items-center justify-center text-vbs-faint"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  aria-current={item === safePage ? 'page' : undefined}
                  className={cn(
                    'vbs-tabular inline-flex h-9 min-w-[36px] items-center justify-center rounded-[6px] border px-2 font-semibold transition-colors',
                    item === safePage
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-border bg-vbs-surface text-vbs-text hover:border-brand hover:text-brand'
                  )}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Trang sau"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-vbs-border bg-vbs-surface text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:bg-vbs-surface2 disabled:text-vbs-faint"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </nav>

          <div className="flex justify-center md:justify-end">
            <label className="inline-flex items-center gap-2 rounded-[6px] border border-vbs-border bg-vbs-surface px-3 py-1.5 text-[12.5px]">
              <span className="text-vbs-muted">Hiển thị</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value) as PageSizeOption);
                  setPage(1);
                }}
                aria-label="Số khóa học mỗi trang"
                className="border-0 bg-transparent font-semibold text-vbs-text focus:outline-none"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} / trang
                  </option>
                ))}
              </select>
            </label>
          </div>
        </footer>
      ) : null}
    </section>
  );
}

export default function LearnerCoursesPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerCoursesContent />
    </PermissionGate>
  );
}
