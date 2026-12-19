'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  FileArchive,
  FileText,
  Film,
  FilterX,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Package,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  MATERIAL_TYPES,
  MATERIAL_TYPE_LABELS_VN,
  TRANSCODE_STATUSES,
  TRANSCODE_STATUS_LABELS_VN,
  type MaterialDto,
  type MaterialType,
  type TranscodeStatus,
} from '@lms/shared-types';
import { formatDateVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { MaterialUploadModal } from '@/components/ops/MaterialUploadModal';
import {
  MaterialTypeBadge,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  OpsPagination,
  extractOpsError,
  formatDurationVN,
  formatFileSizeVN,
  getTranscodeBadgeInfo,
} from '@/components/ops/OpsUi';

const PAGE_LIMIT = 12;

function getMaterialCoverStyle(type: MaterialType): { bg: string; icon: React.ReactNode } {
  switch (type) {
    case 'VIDEO_HLS':
      return {
        bg: 'from-[#2D65B5] to-[#1c498c]',
        icon: <Film className="h-6 w-6 text-white" />,
      };
    case 'SCORM_12':
    case 'SCORM_2004':
      return {
        bg: 'from-[#1F9D57] to-[#14743E]',
        icon: <Package className="h-6 w-6 text-white" />,
      };
    case 'PDF':
      return {
        bg: 'from-[#D64545] to-[#A73030]',
        icon: <FileText className="h-6 w-6 text-white" />,
      };
    case 'SLIDE':
      return {
        bg: 'from-[#D99A2B] to-[#B67A17]',
        icon: <Presentation className="h-6 w-6 text-white" />,
      };
    default:
      return {
        bg: 'from-[#5A6579] to-[#3B4454]',
        icon: <FileArchive className="h-6 w-6 text-white" />,
      };
  }
}

function MaterialsLibraryContent() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MaterialType | ''>('');
  const [statusFilter, setStatusFilter] = useState<TranscodeStatus | ''>('');
  const [sharedOnly, setSharedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<MaterialDto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editShared, setEditShared] = useState(false);
  const [deletingMaterial, setDeletingMaterial] = useState<MaterialDto | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const materialsQuery = useQuery({
    queryKey: [
      'ops-materials',
      {
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch,
        materialType: typeFilter,
        transcodeStatus: statusFilter,
        isShared: sharedOnly ? true : undefined,
      },
    ],
    queryFn: () =>
      apiClient.listMaterials({
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch || undefined,
        materialType: typeFilter || undefined,
        transcodeStatus: statusFilter || undefined,
        isShared: sharedOnly ? true : undefined,
      }),
    refetchInterval: (query) => {
      const items = query.state.data?.data ?? [];
      const hasInFlight = items.some(
        (m) => m.transcodeStatus === 'PENDING' || m.transcodeStatus === 'PROCESSING'
      );
      return hasInFlight ? 5000 : false;
    },
  });

  const rawItems = materialsQuery.data?.data ?? [];
  const meta = materialsQuery.data?.meta;

  // Client-side Vietnamese search fallback (hỗ trợ tìm có dấu & không dấu ngay lập tức)
  const items = useMemo(() => {
    if (!searchInput.trim()) return rawItems;
    return rawItems.filter(
      (m) =>
        matchesSearchVN(m.title, searchInput) ||
        matchesSearchVN(m.description, searchInput) ||
        matchesSearchVN(m.fileName, searchInput) ||
        (m.tags ?? []).some((tag) => matchesSearchVN(tag, searchInput))
    );
  }, [rawItems, searchInput]);

  const stats = useMemo(() => {
    const total = meta?.totalItems ?? rawItems.length;
    const ready = rawItems.filter((m) => m.transcodeStatus === 'READY').length;
    const processing = rawItems.filter(
      (m) => m.transcodeStatus === 'PROCESSING' || m.transcodeStatus === 'PENDING'
    ).length;
    const shared = rawItems.filter((m) => m.isShared).length;
    return { total, ready, processing, shared };
  }, [meta?.totalItems, rawItems]);

  const toggleShareMutation = useMutation({
    mutationFn: ({ id, isShared }: { id: string; isShared: boolean }) =>
      apiClient.updateMaterial(id, { isShared }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-materials'] });
      toast.success(
        res.data.isShared ? 'Đã bật chia sẻ học liệu' : 'Đã tắt chia sẻ học liệu',
        res.data.isShared
          ? `"${res.data.title}" hiện có thể dùng chung cho các đơn vị VBS–TKV.`
          : `"${res.data.title}" đã chuyển về phạm vi riêng của đơn vị.`
      );
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể cập nhật trạng thái chia sẻ.');
      toast.error('Cập nhật chia sẻ thất bại', info.message);
    },
  });

  const updateMaterialMutation = useMutation({
    mutationFn: ({
      id,
      title,
      description,
      isShared,
    }: {
      id: string;
      title: string;
      description: string | null;
      isShared: boolean;
    }) => apiClient.updateMaterial(id, { title, description, isShared }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-materials'] });
      toast.success('Đã cập nhật học liệu', `Thông tin "${res.data.title}" đã được lưu.`);
      setEditingMaterial(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể cập nhật thông tin học liệu.');
      toast.error('Cập nhật học liệu thất bại', info.message);
    },
  });

  const deleteMaterialMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteMaterial(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ops-materials'] });
      toast.success('Đã xóa học liệu', 'Học liệu đã được gỡ khỏi thư viện.');
      setDeletingMaterial(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể xóa học liệu.');
      toast.error('Xóa học liệu thất bại', info.message);
    },
  });

  const openEditModal = (m: MaterialDto) => {
    setEditingMaterial(m);
    setEditTitle(m.title);
    setEditDesc(m.description ?? '');
    setEditShared(m.isShared);
  };

  const hasFilters = Boolean(searchInput || typeFilter || statusFilter || sharedOnly);
  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('');
    setStatusFilter('');
    setSharedOnly(false);
    setPage(1);
  };

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Nội dung & học liệu' }]} />

      <OpsPageHeader
        title="Thư viện Nội dung & Học liệu số"
        subtitle="Kho lưu trữ học liệu chuẩn VBS–TKV: tự động băm Video HLS chống tua, kiểm định gói SCORM 1.2/2004 và chia sẻ liên đơn vị."
        actions={
          <>
            <button
              type="button"
              onClick={() => void materialsQuery.refetch()}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${materialsQuery.isFetching ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="vbs-btn vbs-btn-primary"
            >
              <UploadCloud className="h-4 w-4" />
              Tải lên học liệu
            </button>
          </>
        }
      />

      {/* KPI Summary */}
      <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <OpsKpiCard
          label="Tổng số học liệu"
          value={stats.total}
          subtitle="Trong phạm vi đơn vị & thư viện chung"
          tone="brand"
          icon={<Film className="h-5 w-5" />}
          loading={materialsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đã sẵn sàng giảng dạy"
          value={stats.ready}
          subtitle="Trên trang hiện tại · Sẵn sàng gắn bài học"
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
          loading={materialsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đang băm HLS / Kiểm định"
          value={stats.processing}
          subtitle="Tự động cập nhật tiến trình mỗi 5 giây"
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
          loading={materialsQuery.isLoading}
        />
        <OpsKpiCard
          label="Học liệu chia sẻ TKV"
          value={stats.shared}
          subtitle="Dùng chung cho các đơn vị thành viên"
          tone="brand"
          icon={<Share2 className="h-5 w-5" />}
          loading={materialsQuery.isLoading}
        />
      </div>

      {materialsQuery.isError ? (
        <OpsErrorBanner
          error={materialsQuery.error}
          onRetry={() => void materialsQuery.refetch()}
        />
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
              placeholder="Tìm theo tên học liệu, tên tệp, thẻ phân loại..."
              className="vbs-input pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Lọc theo trạng thái xử lý"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as TranscodeStatus | '');
                setPage(1);
              }}
              className="vbs-input w-auto min-w-[180px]"
            >
              <option value="">Tất cả trạng thái xử lý</option>
              {TRANSCODE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {TRANSCODE_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSharedOnly((v) => !v);
                setPage(1);
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-semibold transition-colors ${
                sharedOnly
                  ? 'border-brand bg-brand-50 text-brand'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-muted hover:border-brand hover:text-brand'
              }`}
            >
              <Globe className="h-4 w-4" />
              Được chia sẻ
            </button>

            <div className="inline-flex rounded-[10px] border border-vbs-borderStrong bg-vbs-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Hiển thị dạng lưới"
                className={`rounded-[8px] p-2 transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-brand text-white'
                    : 'text-vbs-muted hover:text-vbs-text'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Hiển thị dạng bảng"
                className={`rounded-[8px] p-2 transition-colors ${
                  viewMode === 'table'
                    ? 'bg-brand text-white'
                    : 'text-vbs-muted hover:text-vbs-text'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Chips theo MaterialType */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-vbs-border pt-3">
          <button
            type="button"
            onClick={() => {
              setTypeFilter('');
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
              typeFilter === ''
                ? 'border-brand bg-brand text-white'
                : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/50 hover:text-brand'
            }`}
          >
            Tất cả loại
          </button>
          {MATERIAL_TYPES.map((type) => {
            const active = typeFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setTypeFilter(active ? '' : type);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/50 hover:text-brand'
                }`}
              >
                {MATERIAL_TYPE_LABELS_VN[type]}
              </button>
            );
          })}

          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-brand hover:underline"
            >
              <FilterX className="h-3.5 w-3.5" />
              Xóa bộ lọc
            </button>
          ) : null}
        </div>
      </div>

      {/* Content */}
      {materialsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="vbs-card p-4">
              <Skeleton className="mb-3 h-20 w-full" />
              <Skeleton className="mb-2 h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<UploadCloud className="h-6 w-6" />}
          title={hasFilters ? 'Không tìm thấy học liệu phù hợp' : 'Thư viện học liệu chưa có nội dung'}
          description={
            hasFilters
              ? 'Thử thay đổi từ khóa tiếng Việt hoặc xóa bộ lọc loại học liệu / trạng thái xử lý.'
              : 'Bắt đầu tải lên Video bài giảng (HLS), gói SCORM 1.2/2004, tài liệu PDF hoặc Slide.'
          }
          action={
            hasFilters ? (
              <button type="button" onClick={resetFilters} className="vbs-btn vbs-btn-secondary">
                Đặt lại bộ lọc
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="vbs-btn vbs-btn-primary"
              >
                <UploadCloud className="h-4 w-4" />
                Tải lên học liệu đầu tiên
              </button>
            )
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((m) => {
              const cover = getMaterialCoverStyle(m.materialType);
              const statusInfo = getTranscodeBadgeInfo(m.transcodeStatus, m.materialType);
              const toggling =
                toggleShareMutation.isPending && toggleShareMutation.variables?.id === m.id;

              return (
                <article
                  key={m.id}
                  className="vbs-card flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-vbs-lg"
                >
                  <div className="p-4">
                    <div
                      className={`relative mb-3 flex h-[76px] items-center justify-center rounded-[10px] bg-gradient-to-br ${cover.bg}`}
                    >
                      {cover.icon}
                      <div className="absolute right-2 top-2">
                        <Badge variant={statusInfo.variant}>
                          {statusInfo.animate ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          {statusInfo.label}
                        </Badge>
                      </div>
                    </div>

                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <MaterialTypeBadge type={m.materialType} />
                      <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                        {formatFileSizeVN(m.fileSizeBytes)}
                      </span>
                    </div>

                    <h3
                      title={m.title}
                      className="line-clamp-2 text-[14px] font-bold leading-snug text-vbs-text"
                    >
                      {m.title}
                    </h3>

                    {m.description ? (
                      <p className="mt-1 line-clamp-2 text-[12px] text-vbs-muted">
                        {m.description}
                      </p>
                    ) : null}

                    {m.transcodeStatus === 'FAILED' && m.transcodeError ? (
                      <p className="mt-2 rounded-md bg-danger-50 px-2 py-1 text-[11.5px] text-danger">
                        {m.transcodeError}
                      </p>
                    ) : null}

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-vbs-faint">
                      {m.durationSeconds ? (
                        <span>Thời lượng: {formatDurationVN(m.durationSeconds)}</span>
                      ) : null}
                      {m.pageCount ? <span>{m.pageCount} trang</span> : null}
                      <span>Ngày tạo: {formatDateVN(m.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-vbs-border bg-vbs-surface2 px-3.5 py-2.5">
                    <button
                      type="button"
                      disabled={toggling}
                      onClick={() =>
                        toggleShareMutation.mutate({ id: m.id, isShared: !m.isShared })
                      }
                      title={
                        m.isShared
                          ? 'Đang chia sẻ dùng chung — nhấn để chuyển về nội bộ đơn vị'
                          : 'Nội bộ đơn vị — nhấn để bật chia sẻ thư viện VBS–TKV'
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        m.isShared
                          ? 'border-brand/25 bg-brand-50 text-brand hover:bg-brand hover:text-white'
                          : 'border-vbs-border bg-white text-vbs-muted hover:border-brand hover:text-brand'
                      }`}
                    >
                      {toggling ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : m.isShared ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      {m.isShared ? 'Đang chia sẻ' : 'Nội bộ'}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        aria-label={`Chỉnh sửa ${m.title}`}
                        className="rounded-lg p-1.5 text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingMaterial(m)}
                        aria-label={`Xóa ${m.title}`}
                        className="rounded-lg p-1.5 text-vbs-muted transition-colors hover:bg-danger-50 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {meta && meta.totalItems > PAGE_LIMIT ? (
            <div className="vbs-card overflow-hidden">
              <OpsPagination
                page={meta.page ?? page}
                limit={meta.limit ?? PAGE_LIMIT}
                totalItems={meta.totalItems}
                totalPages={meta.totalPages}
                itemLabel="học liệu"
                onPageChange={setPage}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="vbs-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-4 py-3">Tiêu đề học liệu</th>
                  <th className="px-4 py-3">Loại</th>
                  <th className="px-4 py-3">Dung lượng / Thời lượng</th>
                  <th className="px-4 py-3">Trạng thái xử lý</th>
                  <th className="px-4 py-3">Chia sẻ</th>
                  <th className="px-4 py-3">Ngày tải lên</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                {items.map((m) => {
                  const statusInfo = getTranscodeBadgeInfo(m.transcodeStatus, m.materialType);
                  return (
                    <tr key={m.id} className="hover:bg-brand-50/35">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-vbs-text">{m.title}</div>
                        <div className="text-[11.5px] text-vbs-faint">
                          {m.fileName || m.storageKey}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <MaterialTypeBadge type={m.materialType} />
                      </td>
                      <td className="vbs-tabular px-4 py-3 text-vbs-muted">
                        <div>{formatFileSizeVN(m.fileSizeBytes)}</div>
                        {m.durationSeconds ? (
                          <div className="text-[11.5px] text-vbs-faint">
                            {formatDurationVN(m.durationSeconds)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusInfo.variant}>
                          {statusInfo.animate ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          {statusInfo.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            toggleShareMutation.mutate({ id: m.id, isShared: !m.isShared })
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            m.isShared
                              ? 'border-brand/25 bg-brand-50 text-brand'
                              : 'border-vbs-border bg-white text-vbs-muted'
                          }`}
                        >
                          {m.isShared ? 'Đang chia sẻ' : 'Nội bộ'}
                        </button>
                      </td>
                      <td className="vbs-tabular px-4 py-3 text-vbs-muted">
                        {formatDateVN(m.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            className="rounded-lg p-1.5 text-vbs-muted hover:bg-brand-50 hover:text-brand"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingMaterial(m)}
                            className="rounded-lg p-1.5 text-vbs-muted hover:bg-danger-50 hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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
              itemLabel="học liệu"
              onPageChange={setPage}
            />
          ) : null}
        </div>
      )}

      {/* Modal Upload */}
      <MaterialUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={() => {
          void queryClient.invalidateQueries({ queryKey: ['ops-materials'] });
        }}
      />

      {/* Modal Sửa thông tin học liệu */}
      <Modal
        open={Boolean(editingMaterial)}
        onClose={() => setEditingMaterial(null)}
        title="Chỉnh sửa thông tin học liệu"
        description={editingMaterial?.fileName ?? undefined}
        maxWidthClassName="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingMaterial(null)}
              className="vbs-btn vbs-btn-secondary"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={updateMaterialMutation.isPending || editTitle.trim().length < 2}
              onClick={() => {
                if (!editingMaterial) return;
                updateMaterialMutation.mutate({
                  id: editingMaterial.id,
                  title: editTitle.trim(),
                  description: editDesc.trim() || null,
                  isShared: editShared,
                });
              }}
              className="vbs-btn vbs-btn-primary"
            >
              {updateMaterialMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Lưu thay đổi
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Tiêu đề học liệu <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="vbs-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">Mô tả</label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2.5">
            <input
              type="checkbox"
              checked={editShared}
              onChange={(e) => setEditShared(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            <span className="text-[13px] font-medium text-vbs-text">
              Chia sẻ dùng chung trong thư viện VBS–TKV
            </span>
          </label>
        </div>
      </Modal>

      {/* Modal Xác nhận xóa */}
      <Modal
        open={Boolean(deletingMaterial)}
        onClose={() => setDeletingMaterial(null)}
        title="Xác nhận xóa học liệu"
        maxWidthClassName="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeletingMaterial(null)}
              className="vbs-btn vbs-btn-secondary"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={deleteMaterialMutation.isPending}
              onClick={() => {
                if (deletingMaterial) deleteMaterialMutation.mutate(deletingMaterial.id);
              }}
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-[10px] bg-danger px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#b93737] disabled:opacity-60"
            >
              {deleteMaterialMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Xác nhận xóa
            </button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-vbs-muted">
          Bạn có chắc chắn muốn xóa học liệu{' '}
          <strong className="text-vbs-text">&ldquo;{deletingMaterial?.title}&rdquo;</strong> khỏi
          thư viện? Các bài học đang gắn học liệu này sẽ không thể phát nội dung.
        </p>
      </Modal>
    </div>
  );
}

export default function OpsMaterialsPage() {
  return (
    <PermissionGate
      permission="MATERIAL_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền quản lý Nội dung & Học liệu"
          description="Chức năng Thư viện học liệu yêu cầu quyền MATERIAL_MANAGE (dành cho Giảng viên, CBQL Đào tạo và Quản trị Hệ thống)."
        />
      }
    >
      <MaterialsLibraryContent />
    </PermissionGate>
  );
}
