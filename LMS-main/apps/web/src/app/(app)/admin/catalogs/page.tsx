'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Briefcase,
  Building2,
  Coins,
  Factory,
  FolderTree,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  CATALOG_TYPES,
  CATALOG_TYPE_LABELS_VN,
  type CatalogItemDto,
  type CatalogType,
  type OrganizationTreeNodeDto,
  type SyncSource,
  type UpsertCatalogItemDto,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import {
  AdminBreadcrumb,
  AdminEmptyState,
  AdminErrorBanner,
  AdminKpiCard,
  AdminPageHeader,
  AdminTableSkeleton,
  AdminToastViewport,
  countOrganizationTreeNodes,
  useAdminToast,
} from '@/components/admin/AdminUi';
import { OrganizationTreeView } from '@/components/admin/catalogs/OrganizationTreeView';
import { CatalogFormModal } from '@/components/admin/catalogs/CatalogFormModal';

const TAB_CONFIG: Array<{
  type: CatalogType;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: 'organizations',
    label: 'Cây đơn vị tổ chức (TKV)',
    shortDesc: 'Tập đoàn → Trường VBS / 42+ Công ty thành viên → Phòng ban / Công trường',
    icon: FolderTree,
  },
  {
    type: 'positions',
    label: 'Danh mục Chức danh',
    shortDesc: 'Chức danh gắn với Khung năng lực & Lộ trình học tập',
    icon: Briefcase,
  },
  {
    type: 'topics',
    label: 'Chủ đề & Phân nhóm đào tạo',
    shortDesc: 'Phân nhóm chương trình sát hạch ATLĐ, quản trị & nâng bậc thợ',
    icon: BookOpen,
  },
  {
    type: 'cost-types',
    label: 'Khoản mục chi phí đào tạo',
    shortDesc: 'Định mức thù lao giảng viên, học liệu thiết bị & chi phí tổ chức lớp',
    icon: Coins,
  },
];

export default function AdminCatalogsPage() {
  const queryClient = useQueryClient();
  const { toasts, pushToast, dismissToast } = useAdminToast();

  const [activeTab, setActiveTab] = useState<CatalogType>('organizations');
  const [itemSearch, setItemSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SyncSource | ''>('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItemDto | null>(null);
  const [defaultParentOrgId, setDefaultParentOrgId] = useState<string | null>(null);

  // Load Organization Tree (used on Tab 1 and as parent options)
  const orgTreeQuery = useQuery({
    queryKey: ['admin', 'organizations-tree'],
    queryFn: async () => {
      const res = await apiClient.admin.getOrganizationsTree();
      return res.data ?? [];
    },
  });

  // Load selected flat catalog for Tabs 2, 3, 4
  const flatCatalogQuery = useQuery({
    queryKey: ['admin', 'catalogs', activeTab],
    queryFn: async () => {
      const res = await apiClient.admin.listCatalogs(activeTab);
      return res.data ?? [];
    },
    enabled: activeTab !== 'organizations',
  });

  // Load counts for KPI cards across the 4 catalogs
  const positionsCountQuery = useQuery({
    queryKey: ['admin', 'catalogs', 'positions'],
    queryFn: async () => (await apiClient.admin.listCatalogs('positions')).data ?? [],
  });
  const topicsCountQuery = useQuery({
    queryKey: ['admin', 'catalogs', 'topics'],
    queryFn: async () => (await apiClient.admin.listCatalogs('topics')).data ?? [],
  });
  const costsCountQuery = useQuery({
    queryKey: ['admin', 'catalogs', 'cost-types'],
    queryFn: async () => (await apiClient.admin.listCatalogs('cost-types')).data ?? [],
  });

  const upsertMutation = useMutation({
    mutationFn: ({
      type,
      payload,
    }: {
      type: CatalogType;
      payload: UpsertCatalogItemDto;
    }) => apiClient.admin.upsertCatalog(type, payload),
    onSuccess: async (res, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'organizations-tree'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'catalogs', vars.type] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
      setModalOpen(false);
      setEditingItem(null);
      setDefaultParentOrgId(null);
      pushToast(
        'success',
        vars.payload.id ? 'Đã cập nhật danh mục' : 'Đã thêm mục danh mục mới',
        `${res.data.name} (${res.data.code}) đã được lưu vào ${CATALOG_TYPE_LABELS_VN[vars.type]}.`
      );
    },
  });

  const orgStats = useMemo(
    () => countOrganizationTreeNodes(orgTreeQuery.data),
    [orgTreeQuery.data]
  );

  const filteredCatalogItems = useMemo(() => {
    const list = flatCatalogQuery.data ?? [];
    return list.filter((item) => {
      const matchesSource = !sourceFilter || item.syncSource === sourceFilter;
      const matchesQuery =
        !itemSearch.trim() ||
        matchesSearchVN(
          `${item.code} ${item.name} ${item.category ?? ''} ${item.groupName ?? ''} ${item.description ?? ''}`,
          itemSearch
        );
      return matchesSource && matchesQuery;
    });
  }, [flatCatalogQuery.data, itemSearch, sourceFilter]);

  const openCreateModal = (parentOrg: OrganizationTreeNodeDto | null = null) => {
    setEditingItem(null);
    setDefaultParentOrgId(parentOrg ? parentOrg.id : null);
    setModalOpen(true);
  };

  const openEditModal = (item: CatalogItemDto) => {
    setEditingItem(item);
    setDefaultParentOrgId(item.parentId ?? null);
    setModalOpen(true);
  };

  const currentError =
    activeTab === 'organizations' ? orgTreeQuery.error : flatCatalogQuery.error;
  const isCurrentError =
    activeTab === 'organizations' ? orgTreeQuery.isError : flatCatalogQuery.isError;

  return (
    <div className="mx-auto max-w-[1480px] min-w-0">
      <AdminBreadcrumb current="Danh mục hệ thống" />

      <AdminPageHeader
        title="Danh mục dùng chung hệ thống"
        subtitle="Quản trị cây đơn vị tổ chức Tập đoàn TKV (42+ đơn vị), danh mục chức danh, chủ đề đào tạo và khoản mục chi phí"
        actions={
          <button
            type="button"
            onClick={() => openCreateModal(null)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <Plus className="h-4 w-4" />
            {activeTab === 'organizations'
              ? 'Thêm đơn vị tổ chức'
              : activeTab === 'positions'
                ? 'Thêm chức danh mới'
                : activeTab === 'topics'
                  ? 'Thêm chủ đề đào tạo'
                  : 'Thêm khoản mục chi phí'}
          </button>
        }
      />

      {/* 4 Thẻ KPI Tổng quan 4 Nhóm danh mục */}
      <section
        aria-label="Thống kê 4 nhóm danh mục dùng chung"
        className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <AdminKpiCard
          label="Đơn vị trong cây TKV"
          value={orgStats.total}
          subtitle={`${formatNumberVN(orgStats.level2, 0)} công ty/trường · ${formatNumberVN(
            orgStats.level3Plus,
            0
          )} phòng/công trường`}
          tone="brand"
          loading={orgTreeQuery.isLoading}
          icon={<Building2 className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Danh mục Chức danh"
          value={positionsCountQuery.data?.length ?? 0}
          subtitle="Ánh xạ Khung năng lực chức danh"
          tone="green"
          loading={positionsCountQuery.isLoading}
          icon={<Briefcase className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Chủ đề & Phân nhóm ĐT"
          value={topicsCountQuery.data?.length ?? 0}
          subtitle="Sát hạch ATLĐ, Quản trị & Kỹ thuật"
          tone="amber"
          loading={topicsCountQuery.isLoading}
          icon={<BookOpen className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Khoản mục Chi phí"
          value={costsCountQuery.data?.length ?? 0}
          subtitle="Chuẩn tổng hợp ngân sách & ROI"
          tone="brand"
          loading={costsCountQuery.isLoading}
          icon={<Factory className="h-5 w-5" />}
        />
      </section>

      {isCurrentError ? (
        <AdminErrorBanner
          error={currentError}
          title="Không thể tải dữ liệu danh mục hệ thống"
          onRetry={() => {
            if (activeTab === 'organizations') void orgTreeQuery.refetch();
            else void flatCatalogQuery.refetch();
          }}
        />
      ) : null}

      {/* Khung 4 Tab Danh mục */}
      <section className="overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs">
        <div
          role="tablist"
          aria-label="Chọn nhóm danh mục dùng chung"
          className="flex overflow-x-auto border-b border-vbs-border bg-vbs-surface2 px-3 pt-2.5 gap-1.5"
        >
          {TAB_CONFIG.map((tab) => {
            const IconComp = tab.icon;
            const selected = activeTab === tab.type;
            const countBadge =
              tab.type === 'organizations'
                ? orgStats.total
                : tab.type === 'positions'
                  ? positionsCountQuery.data?.length
                  : tab.type === 'topics'
                    ? topicsCountQuery.data?.length
                    : costsCountQuery.data?.length;

            return (
              <button
                key={tab.type}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setActiveTab(tab.type);
                  setItemSearch('');
                  setSourceFilter('');
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-t-[10px] border-x border-t px-4 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                  selected
                    ? 'border-vbs-border bg-vbs-surface text-brand -mb-px'
                    : 'border-transparent bg-transparent text-vbs-muted hover:bg-vbs-surface/60 hover:text-vbs-text'
                }`}
              >
                <IconComp className="h-4 w-4" />
                <span>{tab.label}</span>
                {typeof countBadge === 'number' ? (
                  <span
                    className={`rounded-full px-2 py-0.2 text-[11px] font-bold tabular-nums ${
                      selected
                        ? 'bg-brand-50 text-brand'
                        : 'bg-vbs-border/70 text-vbs-muted'
                    }`}
                  >
                    {formatNumberVN(countBadge, 0)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Nội dung Tab 1: Cây đơn vị tổ chức 42+ đơn vị TKV */}
        {activeTab === 'organizations' ? (
          <OrganizationTreeView
            tree={orgTreeQuery.data ?? []}
            loading={orgTreeQuery.isLoading}
            onAddChildOrg={(parentNode) => openCreateModal(parentNode)}
            onEditOrg={(item) => openEditModal(item)}
          />
        ) : (
          /* Nội dung Tab 2, 3, 4: Bảng danh mục Chức danh / Chủ đề / Khoản mục chi phí */
          <div>
            <div className="flex flex-col gap-2.5 border-b border-vbs-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2.5">
                <div className="flex h-10 min-w-[230px] flex-1 max-w-md items-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
                  <Search className="h-4 w-4 shrink-0 text-vbs-muted" />
                  <input
                    type="search"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder={`Tìm kiếm tiếng Việt trong ${CATALOG_TYPE_LABELS_VN[activeTab].toLocaleLowerCase('vi')}...`}
                    aria-label={`Tìm kiếm ${CATALOG_TYPE_LABELS_VN[activeTab]}`}
                    className="w-full min-w-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none"
                  />
                </div>

                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as SyncSource | '')}
                  aria-label="Lọc theo nguồn dữ liệu"
                  className="h-10 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand"
                >
                  <option value="">Nguồn dữ liệu: Tất cả</option>
                  <option value="HR_TKV">Đồng bộ HR-TKV</option>
                  <option value="MANUAL">Nhập thủ công (Nhập tay)</option>
                  <option value="IMPORT">Nhập Excel / CSV</option>
                </select>
              </div>

              <span className="text-[12.5px] text-vbs-muted tabular-nums">
                Tổng số:{' '}
                <strong className="text-vbs-text">
                  {formatNumberVN(filteredCatalogItems.length, 0)}
                </strong>{' '}
                mục
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[800px] border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-[#F6F8FC] text-[12px] font-semibold text-vbs-text">
                    <th className="w-14 py-3 pl-4 pr-2">STT</th>
                    <th className="px-3 py-3">Mã mục</th>
                    <th className="px-3 py-3">Tên {CATALOG_TYPE_LABELS_VN[activeTab]}</th>
                    <th className="px-3 py-3">
                      {activeTab === 'positions'
                        ? 'Nhóm chức danh'
                        : activeTab === 'topics'
                          ? 'Phân nhóm chương trình'
                          : 'Nhóm chi phí'}
                    </th>
                    <th className="px-3 py-3">Nguồn dữ liệu</th>
                    <th className="px-3 py-3">Trạng thái</th>
                    <th className="px-3 py-3">Cập nhật</th>
                    <th className="w-24 py-3 pl-2 pr-4 text-center">Thao tác</th>
                  </tr>
                </thead>

                {flatCatalogQuery.isLoading ? (
                  <AdminTableSkeleton columns={8} rows={6} />
                ) : filteredCatalogItems.length > 0 ? (
                  <tbody>
                    {filteredCatalogItems.map((item, idx) => (
                      <tr
                        key={item.id}
                        className="border-b border-vbs-border last:border-b-0 transition-colors hover:bg-[#F8FAFE]"
                      >
                        <td className="py-3 pl-4 pr-2 text-vbs-muted tabular-nums">
                          {formatNumberVN(idx + 1, 0)}
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-block rounded border border-vbs-border bg-vbs-surface2 px-2 py-0.5 font-mono text-[12px] font-bold text-brand">
                            {item.code}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <strong className="block font-semibold text-vbs-text">
                            {item.name}
                          </strong>
                          {item.description ? (
                            <small className="mt-0.5 block text-[11.5px] text-vbs-muted">
                              {item.description}
                            </small>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 text-vbs-muted">
                          {item.category || item.groupName || 'Chung VBS — TKV'}
                        </td>
                        <td className="px-3 py-3">
                          {item.syncSource === 'HR_TKV' ? (
                            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                              HR-TKV
                            </span>
                          ) : item.syncSource === 'IMPORT' ? (
                            <span className="inline-flex items-center rounded-full bg-info-50 px-2.5 py-0.5 text-[11px] font-semibold text-info">
                              Nhập CSV
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#B4791A]">
                              Nhập tay
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {item.status === 'ACTIVE' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                              <span className="h-2 w-2 rounded-full bg-success" />
                              Đang dùng
                            </span>
                          ) : item.status === 'DRAFT' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#B4791A]">
                              <span className="h-2 w-2 rounded-full bg-warning" />
                              Bản nháp
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-vbs-muted">
                              <span className="h-2 w-2 rounded-full bg-vbs-faint" />
                              Ngừng dùng
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-[12px] text-vbs-muted tabular-nums whitespace-nowrap">
                          {formatDateTimeVN(item.updatedAt, 'Mặc định hệ thống')}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-center">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title={`Chỉnh sửa ${item.name}`}
                            aria-label={`Chỉnh sửa ${item.name}`}
                            className="inline-grid h-8 w-8 place-items-center rounded-[7px] text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ) : null}
              </table>
            </div>

            {!flatCatalogQuery.isLoading &&
            !flatCatalogQuery.isError &&
            filteredCatalogItems.length === 0 ? (
              <AdminEmptyState
                title={`Không có dữ liệu trong ${CATALOG_TYPE_LABELS_VN[activeTab]}`}
                description="Không tìm thấy bản ghi danh mục nào khớp với từ khóa hoặc bộ lọc nguồn dữ liệu hiện tại."
                actionLabel={
                  itemSearch || sourceFilter ? 'Đặt lại bộ lọc' : 'Thêm mục mới'
                }
                onAction={
                  itemSearch || sourceFilter
                    ? () => {
                        setItemSearch('');
                        setSourceFilter('');
                      }
                    : () => openCreateModal(null)
                }
              />
            ) : null}
          </div>
        )}
      </section>

      {/* Modal Thêm mới / Cập nhật Danh mục */}
      <CatalogFormModal
        open={modalOpen}
        catalogType={activeTab && CATALOG_TYPES.includes(activeTab) ? activeTab : 'organizations'}
        editingItem={editingItem}
        defaultParentOrgId={defaultParentOrgId}
        orgTree={orgTreeQuery.data ?? []}
        submitting={upsertMutation.isPending}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
          setDefaultParentOrgId(null);
        }}
        onSubmit={async (type, payload) => {
          await upsertMutation.mutateAsync({ type, payload });
        }}
      />

      <AdminToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
