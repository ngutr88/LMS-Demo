'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FilterX,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ACCOUNT_STATUS_LABELS_VN,
  AUTH_SOURCE_LABELS_VN,
  ROLES,
  ROLE_LABELS_VN,
  type AccountStatus,
  type AuthSource,
  type CreateUserDto,
  type HrSyncResultDto,
  type ImportUsersRequestDto,
  type RoleCode,
  type UpdateUserDto,
  type UserDto,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
} from '@lms/design-tokens';
import {
  AdminBreadcrumb,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminErrorBanner,
  AdminKpiCard,
  AdminPageHeader,
  AdminPagination,
  AdminTableSkeleton,
  countOrganizationTreeNodes,
  extractErrorMessage,
  flattenOrganizationTree,
  getAvatarColor,
  useAdminToast,
} from '@/components/admin/AdminUi';
import { UserFormModal } from '@/components/admin/users/UserFormModal';
import { UserImportModal } from '@/components/admin/users/UserImportModal';
import { HrSyncModal } from '@/components/admin/users/HrSyncModal';

const ROLE_PILL_STYLES: Record<RoleCode, string> = {
  AD: 'bg-brand-50 text-brand',
  GV: 'bg-success-50 text-success',
  HV: 'bg-[#EEF0FF] text-[#4353B5]',
  CBQL: 'bg-warning-50 text-[#B4791A]',
  LD: 'bg-accent-50 text-[#9A6710]',
};

const PAGE_LIMIT = 10;

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAdminToast();
  const [exportingCsv, setExportingCsv] = useState(false);

  // Filter & Pagination state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [orgFilter, setOrgFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleCode | ''>('');
  const [authFilter, setAuthFilter] = useState<AuthSource | ''>('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
  const [page, setPage] = useState(1);

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<UserDto | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<HrSyncResultDto | null>(null);

  // Sensitive action confirmation state
  const [confirmState, setConfirmState] = useState<{
    type: 'toggle-lock' | 'reset-mfa';
    user: UserDto;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // 1. Load 42+ TKV Organizations Tree
  const orgTreeQuery = useQuery({
    queryKey: ['admin', 'organizations-tree'],
    queryFn: async () => {
      const res = await apiClient.admin.getOrganizationsTree();
      return res.data ?? [];
    },
  });

  // 2. Load Positions Catalog for User Form
  const positionsQuery = useQuery({
    queryKey: ['admin', 'catalogs', 'positions'],
    queryFn: async () => {
      const res = await apiClient.admin.listCatalogs('positions');
      return res.data ?? [];
    },
  });

  // 3. Load Filtered & Paginated Users List
  const usersQuery = useQuery({
    queryKey: [
      'admin',
      'users',
      'list',
      {
        page,
        limit: PAGE_LIMIT,
        orgId: orgFilter || undefined,
        role: roleFilter || undefined,
        authSource: authFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      },
    ],
    queryFn: () =>
      apiClient.admin.listUsers({
        page,
        limit: PAGE_LIMIT,
        orgId: orgFilter || undefined,
        role: roleFilter || undefined,
        authSource: authFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      }),
  });

  // 4. Load Overall KPI Counts across entire User base
  const kpiSummaryQuery = useQuery({
    queryKey: ['admin', 'users', 'kpi-summary'],
    queryFn: async () => {
      const [allRes, activeRes, adRes, lockedRes] = await Promise.all([
        apiClient.admin.listUsers({ page: 1, limit: 100 }),
        apiClient.admin.listUsers({ page: 1, limit: 1, status: 'ACTIVE' }),
        apiClient.admin.listUsers({ page: 1, limit: 1, authSource: 'AD_DOMAIN' }),
        apiClient.admin.listUsers({ page: 1, limit: 1, status: 'LOCKED' }),
      ]);
      const allData = allRes.data ?? [];
      const total = allRes.meta?.totalItems ?? allData.length;
      const active =
        activeRes.meta?.totalItems ??
        allData.filter((u) => u.status === 'ACTIVE').length;
      const adOrHr =
        adRes.meta?.totalItems ??
        allData.filter((u) => u.hrSynced || u.authSource === 'AD_DOMAIN').length;
      const locked =
        lockedRes.meta?.totalItems ??
        allData.filter((u) => u.status === 'LOCKED').length;

      return { total, active, adOrHr, locked };
    },
  });

  const flatOrgs = useMemo(
    () => flattenOrganizationTree(orgTreeQuery.data),
    [orgTreeQuery.data]
  );
  const orgCounts = useMemo(
    () => countOrganizationTreeNodes(orgTreeQuery.data),
    [orgTreeQuery.data]
  );
  const orgMapById = useMemo(() => {
    const map = new Map<string, { code: string; name: string; path: string }>();
    for (const o of flatOrgs) {
      map.set(o.id, { code: o.code, name: o.name, path: o.materializedPath });
    }
    return map;
  }, [flatOrgs]);

  const invalidateUsersAndKpis = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
    ]);
  };

  // Mutations
  const createUserMutation = useMutation({
    mutationFn: (payload: CreateUserDto) => apiClient.admin.createUser(payload),
    onSuccess: async (res) => {
      await invalidateUsersAndKpis();
      setFormModalOpen(false);
      pushToast(
        'success',
        'Đã tạo tài khoản người dùng mới',
        `Tài khoản ${res.data.fullName} (${res.data.username}) đã được kích hoạt.`
      );
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateUserDto }) =>
      apiClient.admin.updateUser(id, payload),
    onSuccess: async (res) => {
      await invalidateUsersAndKpis();
      setFormModalOpen(false);
      setConfirmState(null);
      pushToast(
        'success',
        'Đã cập nhật hồ sơ người dùng',
        `Thông tin tài khoản ${res.data.fullName} đã được lưu kèm Audit Log.`
      );
    },
    onError: (err) => {
      const info = extractErrorMessage(err, 'Cập nhật tài khoản thất bại.');
      pushToast('error', 'Không thể cập nhật người dùng', info.message);
    },
  });

  const importUsersMutation = useMutation({
    mutationFn: (payload: ImportUsersRequestDto) =>
      apiClient.admin.importUsers(payload),
    onSuccess: async (res) => {
      await invalidateUsersAndKpis();
      pushToast(
        res.data.failedCount > 0 ? 'warning' : 'success',
        'Hoàn tất nhập danh sách người dùng',
        `Tạo mới: ${res.data.createdCount} · Cập nhật: ${res.data.updatedCount} · Lỗi: ${res.data.failedCount}`
      );
    },
  });

  const hrSyncMutation = useMutation({
    mutationFn: () => apiClient.admin.triggerHrSync(),
    onSuccess: async (res) => {
      setLastSyncResult(res.data);
      await Promise.all([
        invalidateUsersAndKpis(),
        queryClient.invalidateQueries({ queryKey: ['admin', 'organizations-tree'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'catalogs'] }),
      ]);
      pushToast(
        'success',
        'Đồng bộ HR-TKV thành công',
        res.data.message ||
          `Đã đối soát ${formatNumberVN(res.data.organizationsSynced, 0)} đơn vị thành viên TKV.`
      );
    },
    onError: (err) => {
      const info = extractErrorMessage(err, 'Đồng bộ HR-TKV thất bại.');
      pushToast('error', 'Lỗi đồng bộ HR-TKV', info.message);
    },
  });

  const users = usersQuery.data?.data ?? [];
  const paginationMeta = usersQuery.data?.meta ?? {
    page,
    limit: PAGE_LIMIT,
    totalItems: users.length,
    totalPages: Math.max(1, Math.ceil(users.length / PAGE_LIMIT)),
  };

  const kpi = kpiSummaryQuery.data ?? {
    total: paginationMeta.totalItems,
    active: users.filter((u) => u.status === 'ACTIVE').length,
    adOrHr: users.filter((u) => u.hrSynced || u.authSource === 'AD_DOMAIN').length,
    locked: users.filter((u) => u.status === 'LOCKED').length,
  };

  const hasActiveFilters = Boolean(
    debouncedSearch || orgFilter || roleFilter || authFilter || statusFilter
  );

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setOrgFilter('');
    setRoleFilter('');
    setAuthFilter('');
    setStatusFilter('');
    setPage(1);
  };

  const handleExportAllFilteredCsv = async () => {
    setExportingCsv(true);
    try {
      const EXPORT_PAGE_SIZE = 200;
      const filterParams = {
        orgId: orgFilter || undefined,
        role: roleFilter || undefined,
        authSource: authFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      };

      const allMatchedUsers: UserDto[] = [];
      let currentPage = 1;
      let totalPages = 1;

      do {
        const res = await apiClient.admin.listUsers({
          ...filterParams,
          page: currentPage,
          limit: EXPORT_PAGE_SIZE,
        });
        const batch = res.data ?? [];
        allMatchedUsers.push(...batch);
        totalPages = res.meta?.totalPages ?? 1;
        if (batch.length === 0) break;
        currentPage += 1;
      } while (currentPage <= totalPages && currentPage <= 100);

      if (allMatchedUsers.length === 0) {
        pushToast('warning', 'Không có dữ liệu để xuất', 'Danh sách người dùng hiện đang trống.');
        return;
      }

      const headers = [
        'Mã NV',
        'Tên đăng nhập',
        'Họ và tên',
        'Email',
        'Số điện thoại',
        'Đơn vị',
        'Chức danh',
        'Vai trò',
        'Nguồn xác thực',
        'Đồng bộ HR-TKV',
        'Trạng thái',
        'Đăng nhập gần nhất',
      ];
      const escapeCell = (val: string | null | undefined) => {
        const s = (val ?? '').replace(/"/g, '""');
        return `"${s}"`;
      };
      const lines = allMatchedUsers.map((u) =>
        [
          escapeCell(u.employeeCode || '—'),
          escapeCell(u.username),
          escapeCell(u.fullName),
          escapeCell(u.email),
          escapeCell(u.phone),
          escapeCell(u.orgName || orgMapById.get(u.orgId)?.name || u.orgId),
          escapeCell(u.positionName || '—'),
          escapeCell(u.roles.join(', ')),
          escapeCell(AUTH_SOURCE_LABELS_VN[u.authSource]),
          escapeCell(u.hrSynced ? 'Có (HR-TKV)' : 'Không'),
          escapeCell(ACCOUNT_STATUS_LABELS_VN[u.status]),
          escapeCell(formatDateTimeVN(u.lastLoginAt, 'Chưa đăng nhập')),
        ].join(',')
      );
      const csv = `\uFEFF${headers.join(',')}\r\n${lines.join('\r\n')}`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
        2,
        '0'
      )}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(
        2,
        '0'
      )}${String(now.getMinutes()).padStart(2, '0')}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = `danh-sach-nguoi-dung-vbs-${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast(
        'success',
        'Đã xuất tệp CSV danh sách người dùng',
        `Tổng số ${formatNumberVN(allMatchedUsers.length, 0)} tài khoản khớp bộ lọc (chuẩn UTF-8 BOM).`
      );
    } catch (err) {
      const info = extractErrorMessage(err, 'Không thể xuất danh sách người dùng ra tệp CSV.');
      pushToast('error', 'Xuất CSV thất bại', info.message);
    } finally {
      setExportingCsv(false);
    }
  };

  const handleConfirmAction = () => {
    if (!confirmState) return;
    const { type, user } = confirmState;
    if (type === 'toggle-lock') {
      const nextStatus: AccountStatus =
        user.status === 'LOCKED' ? 'ACTIVE' : 'LOCKED';
      updateUserMutation.mutate({
        id: user.id,
        payload: {
          status: nextStatus,
          unlockAccount: nextStatus === 'ACTIVE' ? true : undefined,
        },
      });
    } else if (type === 'reset-mfa') {
      updateUserMutation.mutate({
        id: user.id,
        payload: {
          resetMfa: true,
          mfaEnabled: true,
        },
      });
    }
  };

  const activePct =
    kpi.total > 0 ? formatPercentVN((kpi.active / kpi.total) * 100, 1) : '0%';
  const syncedPct =
    kpi.total > 0 ? formatPercentVN((kpi.adOrHr / kpi.total) * 100, 1) : '0%';

  return (
    <div className="mx-auto max-w-[1480px] min-w-0">
      <AdminBreadcrumb current="Quản trị người dùng" />

      <AdminPageHeader
        title="Quản trị người dùng"
        subtitle={`Quản lý tài khoản thuộc Trường VBS & ${formatNumberVN(
          orgCounts.total || 42,
          0
        )} đơn vị trong cây tổ chức TKV${
          lastSyncResult
            ? ` · Đồng bộ HR-TKV gần nhất: ${formatDateTimeVN(lastSyncResult.syncedAt)}`
            : ''
        }`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-[#c8d8ef] bg-brand-50 px-3.5 text-[13.5px] font-semibold text-brand transition-colors hover:border-brand hover:bg-[#dce7f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
            >
              <RefreshCw
                className={`h-4 w-4 ${hrSyncMutation.isPending ? 'animate-spin' : ''}`}
              />
              Đồng bộ HR-TKV ngay
            </button>

            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
            >
              <Upload className="h-4 w-4" />
              Nhập Excel / CSV
            </button>

            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => {
                void handleExportAllFilteredCsv();
              }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 disabled:opacity-60"
            >
              {exportingCsv ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Xuất dữ liệu
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedUser(null);
                setFormMode('create');
                setFormModalOpen(true);
              }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              <Plus className="h-4 w-4" />
              Thêm người dùng
            </button>
          </>
        }
      />

      {/* 4 Thẻ KPI Tổng hợp (NguoiDung.png) */}
      <section
        aria-label="Thống kê tài khoản hệ thống"
        className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <AdminKpiCard
          label="Tổng tài khoản"
          value={kpi.total}
          subtitle={`Trường VBS & ${formatNumberVN(orgCounts.total || 42, 0)} đơn vị TKV`}
          tone="brand"
          loading={kpiSummaryQuery.isLoading && usersQuery.isLoading}
          icon={<Users className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Đang hoạt động"
          value={kpi.active}
          subtitle={`${activePct} tổng số · Sẵn sàng học & thi`}
          tone="green"
          loading={kpiSummaryQuery.isLoading && usersQuery.isLoading}
          icon={<UserCheck className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Đồng bộ AD / HR-TKV"
          value={kpi.adOrHr}
          subtitle={`${syncedPct} · Khóa bảo vệ trường gốc HR`}
          tone="amber"
          loading={kpiSummaryQuery.isLoading && usersQuery.isLoading}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Tạm khóa"
          value={kpi.locked}
          subtitle="Khóa bảo mật chuẩn ATTT Cấp độ 2"
          tone="red"
          loading={kpiSummaryQuery.isLoading && usersQuery.isLoading}
          icon={<UserX className="h-5 w-5" />}
        />
      </section>

      {usersQuery.isError ? (
        <AdminErrorBanner
          error={usersQuery.error}
          title="Không thể tải danh sách người dùng"
          onRetry={() => {
            void usersQuery.refetch();
          }}
        />
      ) : null}

      {/* Khung Bảng Người dùng & Bộ lọc */}
      <section
        aria-label="Danh sách người dùng"
        className="overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs"
      >
        <div className="grid grid-cols-1 gap-2.5 border-b border-vbs-border p-4 md:grid-cols-2 xl:grid-cols-[minmax(230px,1.5fr)_minmax(190px,1.2fr)_repeat(3,minmax(130px,0.9fr))_auto]">
          {/* Tìm kiếm tiếng Việt */}
          <div className="flex h-10 items-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
            <Search className="h-4 w-4 shrink-0 text-vbs-muted" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setDebouncedSearch(searchInput.trim());
                  setPage(1);
                }
              }}
              placeholder="Tìm họ tên, mã NV, email, SĐT..."
              aria-label="Tìm kiếm người dùng"
              className="w-full min-w-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none"
            />
          </div>

          {/* Lọc theo Đơn vị thành viên TKV (42+ đơn vị) */}
          <select
            value={orgFilter}
            onChange={(e) => {
              setOrgFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc theo đơn vị thành viên TKV"
            className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="">
              Đơn vị: Tất cả ({formatNumberVN(flatOrgs.length || 42, 0)} đơn vị)
            </option>
            {flatOrgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.indentLabel}
              </option>
            ))}
          </select>

          {/* Lọc theo Vai trò */}
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as RoleCode | '');
              setPage(1);
            }}
            aria-label="Lọc theo vai trò hệ thống"
            className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="">Vai trò: Tất cả</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS_VN[r]} ({r})
              </option>
            ))}
          </select>

          {/* Lọc theo Nguồn xác thực */}
          <select
            value={authFilter}
            onChange={(e) => {
              setAuthFilter(e.target.value as AuthSource | '');
              setPage(1);
            }}
            aria-label="Lọc theo nguồn xác thực"
            className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="">Nguồn: Tất cả</option>
            <option value="AD_DOMAIN">AD-Domain (SSO)</option>
            <option value="LOCAL">Cục bộ + MFA</option>
          </select>

          {/* Lọc theo Trạng thái */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as AccountStatus | '');
              setPage(1);
            }}
            aria-label="Lọc theo trạng thái tài khoản"
            className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="">Trạng thái: Tất cả</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="LOCKED">Bị khóa</option>
            <option value="INACTIVE">Ngừng hoạt động</option>
          </select>

          <button
            type="button"
            onClick={resetAllFilters}
            disabled={!hasActiveFilters}
            title="Đặt lại toàn bộ bộ lọc"
            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-vbs-sm border px-3.5 text-[13px] font-semibold transition-colors ${
              hasActiveFilters
                ? 'border-brand bg-brand-50 text-brand hover:bg-brand hover:text-white'
                : 'border-vbs-border bg-vbs-surface2 text-vbs-faint cursor-not-allowed'
            }`}
          >
            <FilterX className="h-4 w-4" />
            Đặt lại
          </button>
        </div>

        {/* Thanh tóm tắt bộ lọc đang bật */}
        {hasActiveFilters ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border bg-vbs-surface2 px-5 py-2.5 text-[12.5px] text-vbs-muted">
            <span>
              Đang lọc danh sách ({formatNumberVN(paginationMeta.totalItems, 0)} kết quả khớp điều kiện)
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="font-semibold text-brand hover:underline"
            >
              Xóa bộ lọc &amp; hiển thị tất cả
            </button>
          </div>
        ) : null}

        {/* Bảng dữ liệu người dùng */}
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-vbs-border bg-[#F6F8FC] text-[12px] font-semibold text-vbs-text">
                <th className="w-12 py-3 pl-4 pr-2">STT</th>
                <th className="px-3 py-3">Họ và tên</th>
                <th className="px-3 py-3">Liên hệ</th>
                <th className="px-3 py-3">Vai trò &amp; Phạm vi</th>
                <th className="px-3 py-3">Đơn vị &amp; Chức danh</th>
                <th className="px-3 py-3">Nguồn xác thực</th>
                <th className="px-3 py-3">Trạng thái</th>
                <th className="px-3 py-3">Đăng nhập cuối</th>
                <th className="w-28 py-3 pl-2 pr-4 text-center">Thao tác</th>
              </tr>
            </thead>

            {usersQuery.isLoading ? (
              <AdminTableSkeleton columns={9} rows={8} />
            ) : users.length > 0 ? (
              <tbody>
                {users.map((u, idx) => {
                  const stt = (paginationMeta.page - 1) * paginationMeta.limit + idx + 1;
                  const orgInfo = orgMapById.get(u.orgId);
                  const displayOrgName = u.orgName || orgInfo?.name || 'Đơn vị TKV';
                  const displayOrgPath = u.orgPath || orgInfo?.path || '';
                  const isLocked = u.status === 'LOCKED';
                  const isInactive = u.status === 'INACTIVE';

                  return (
                    <tr
                      key={u.id}
                      className="border-b border-vbs-border last:border-b-0 transition-colors hover:bg-[#F8FAFE]"
                    >
                      <td className="py-3 pl-4 pr-2 text-vbs-muted tabular-nums">
                        {formatNumberVN(stt, 0)}
                      </td>

                      {/* Họ và tên + Mã NV + Nhãn HR-TKV */}
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            style={{ backgroundColor: getAvatarColor(u.username || u.fullName) }}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11.5px] font-bold text-white shadow-inner"
                            aria-hidden="true"
                          >
                            {getInitialsVN(u.fullName)}
                          </span>
                          <div className="min-w-0">
                            <strong className="block font-semibold text-vbs-text leading-snug">
                              {u.fullName}
                            </strong>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-vbs-faint tabular-nums">
                              <span>{u.employeeCode || u.username}</span>
                              {u.hrSynced ? (
                                <span
                                  title="Đồng bộ từ HR-TKV — Khóa sửa trực tiếp trường gốc"
                                  className="inline-flex items-center gap-0.5 rounded bg-[#EEF2F9] px-1.5 py-0.2 text-[10px] font-semibold text-brand"
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  HR-TKV
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Email & SĐT */}
                      <td className="px-3 py-3 max-w-[190px]">
                        <span className="block break-all text-[12px] text-vbs-text">
                          {u.email || u.username}
                        </span>
                        <small className="block text-[11px] text-vbs-faint tabular-nums">
                          {u.phone || 'Chưa cập nhật SĐT'}
                        </small>
                      </td>

                      {/* Vai trò (đa vai trò + phạm vi đơn vị) */}
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(u.roleAssignments && u.roleAssignments.length > 0
                            ? u.roleAssignments
                            : u.roles.map((r) => ({ role: r, scopedOrgId: null }))
                          ).map((ra) => {
                            const scopedCode =
                              'scopedOrgCode' in ra && ra.scopedOrgCode
                                ? ra.scopedOrgCode
                                : ra.scopedOrgId
                                  ? orgMapById.get(ra.scopedOrgId)?.code
                                  : null;
                            return (
                              <span
                                key={`${ra.role}-${ra.scopedOrgId ?? 'default'}`}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${
                                  ROLE_PILL_STYLES[ra.role] ?? 'bg-brand-50 text-brand'
                                }`}
                              >
                                {ROLE_LABELS_VN[ra.role]}
                                {scopedCode ? (
                                  <span className="rounded bg-black/10 px-1 text-[10px]">
                                    {scopedCode}
                                  </span>
                                ) : null}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      {/* Đơn vị & Chức danh */}
                      <td className="px-3 py-3 max-w-[205px]">
                        <span className="block font-medium text-vbs-text leading-snug">
                          {displayOrgName}
                        </span>
                        <small className="block text-[11px] text-vbs-muted leading-snug">
                          {u.positionName || 'Chưa gán chức danh'}
                          {displayOrgPath ? ` · ${displayOrgPath}` : ''}
                        </small>
                      </td>

                      {/* Nguồn xác thực */}
                      <td className="px-3 py-3">
                        {u.authSource === 'AD_DOMAIN' ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#D7E2F2] bg-[#F0F4FA] px-2 py-0.5 text-[11px] font-semibold text-brand whitespace-nowrap">
                            AD-Domain
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#F0DCB4] bg-accent-50 px-2 py-0.5 text-[11px] font-semibold text-[#9A6710] whitespace-nowrap">
                            Cục bộ + MFA
                          </span>
                        )}
                      </td>

                      {/* Trạng thái */}
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap ${
                            isLocked
                              ? 'text-danger'
                              : isInactive
                                ? 'text-vbs-muted'
                                : 'text-success'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isLocked
                                ? 'bg-danger'
                                : isInactive
                                  ? 'bg-vbs-faint'
                                  : 'bg-success'
                            }`}
                          />
                          {isLocked
                            ? 'Bị khóa'
                            : isInactive
                              ? 'Ngừng hoạt động'
                              : 'Hoạt động'}
                        </span>
                      </td>

                      {/* Đăng nhập cuối */}
                      <td className="px-3 py-3 text-[12px] text-vbs-muted tabular-nums whitespace-nowrap">
                        {formatDateTimeVN(u.lastLoginAt, 'Chưa đăng nhập')}
                      </td>

                      {/* Thao tác */}
                      <td className="py-3 pl-2 pr-4">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUser(u);
                              setFormMode('edit');
                              setFormModalOpen(true);
                            }}
                            title="Chỉnh sửa hồ sơ & vai trò"
                            aria-label={`Chỉnh sửa ${u.fullName}`}
                            className="grid h-8 w-8 place-items-center rounded-[7px] text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmState({ type: 'toggle-lock', user: u })}
                            title={isLocked ? 'Mở khóa tài khoản' : 'Khóa tạm thời tài khoản'}
                            aria-label={`${isLocked ? 'Mở khóa' : 'Khóa'} ${u.fullName}`}
                            className={`grid h-8 w-8 place-items-center rounded-[7px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                              isLocked
                                ? 'bg-danger-50 text-danger hover:bg-danger hover:text-white'
                                : 'text-vbs-muted hover:bg-danger-50 hover:text-danger'
                            }`}
                          >
                            {isLocked ? (
                              <LockOpen className="h-4 w-4" />
                            ) : (
                              <Lock className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmState({ type: 'reset-mfa', user: u })}
                            title="Cấp lại / Reset xác thực 2 lớp MFA"
                            aria-label={`Reset MFA cho ${u.fullName}`}
                            className="grid h-8 w-8 place-items-center rounded-[7px] text-vbs-muted transition-colors hover:bg-accent-50 hover:text-[#9A6710] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ) : null}
          </table>
        </div>

        {/* Trạng thái rỗng (Empty State) */}
        {!usersQuery.isLoading && !usersQuery.isError && users.length === 0 ? (
          <AdminEmptyState
            title="Không tìm thấy tài khoản phù hợp"
            description="Không có người dùng nào khớp với điều kiện lọc hoặc từ khóa tìm kiếm hiện tại. Vui lòng thử từ khóa khác hoặc đặt lại bộ lọc."
            actionLabel={hasActiveFilters ? 'Đặt lại bộ lọc' : 'Thêm người dùng mới'}
            onAction={
              hasActiveFilters
                ? resetAllFilters
                : () => {
                    setSelectedUser(null);
                    setFormMode('create');
                    setFormModalOpen(true);
                  }
            }
          />
        ) : null}

        {/* Chân trang phân trang thực */}
        {!usersQuery.isLoading && users.length > 0 ? (
          <AdminPagination
            page={paginationMeta.page}
            limit={paginationMeta.limit}
            totalItems={paginationMeta.totalItems}
            totalPages={paginationMeta.totalPages}
            itemLabel="người dùng"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        ) : null}
      </section>

      {/* Modal Tạo mới / Chỉnh sửa Người dùng */}
      <UserFormModal
        open={formModalOpen}
        mode={formMode}
        user={selectedUser}
        orgTree={orgTreeQuery.data ?? []}
        positions={positionsQuery.data ?? []}
        submitting={createUserMutation.isPending || updateUserMutation.isPending}
        onClose={() => setFormModalOpen(false)}
        onCreate={async (payload) => {
          await createUserMutation.mutateAsync(payload);
        }}
        onUpdate={async (userId, payload) => {
          await updateUserMutation.mutateAsync({ id: userId, payload });
        }}
        onToggleLock={(u) => {
          setConfirmState({ type: 'toggle-lock', user: u });
        }}
        onResetMfa={(u) => {
          setConfirmState({ type: 'reset-mfa', user: u });
        }}
      />

      {/* Modal Nhập Người dùng từ Excel / CSV */}
      <UserImportModal
        open={importModalOpen}
        importing={importUsersMutation.isPending}
        onClose={() => setImportModalOpen(false)}
        onImport={async (payload) => {
          const res = await importUsersMutation.mutateAsync(payload);
          return res.data;
        }}
      />

      {/* Modal Đồng bộ HR-TKV */}
      <HrSyncModal
        open={syncModalOpen}
        syncing={hrSyncMutation.isPending}
        lastResult={lastSyncResult}
        totalOrgsCount={orgCounts.total}
        syncedUsersCount={kpi.adOrHr}
        onClose={() => setSyncModalOpen(false)}
        onTriggerSync={() => hrSyncMutation.mutate()}
      />

      {/* Hộp thoại Xác nhận Thao tác Nhạy cảm (Khóa/Mở khóa, Reset MFA) */}
      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'toggle-lock'
            ? confirmState.user.status === 'LOCKED'
              ? 'Xác nhận mở khóa tài khoản'
              : 'Xác nhận khóa tạm thời tài khoản'
            : 'Xác nhận đặt lại xác thực 2 lớp (MFA)'
        }
        tone={
          confirmState?.type === 'toggle-lock' && confirmState.user.status !== 'LOCKED'
            ? 'danger'
            : 'warning'
        }
        confirmLabel={
          confirmState?.type === 'toggle-lock'
            ? confirmState.user.status === 'LOCKED'
              ? 'Mở khóa ngay'
              : 'Khóa tài khoản'
            : 'Reset MFA'
        }
        loading={updateUserMutation.isPending}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
        description={
          confirmState?.type === 'toggle-lock' ? (
            confirmState.user.status === 'LOCKED' ? (
              <span>
                Bạn có chắc chắn muốn mở khóa cho tài khoản{' '}
                <strong className="text-vbs-text">{confirmState.user.fullName}</strong> (
                <code>{confirmState.user.username}</code>)? Bộ đếm đăng nhập sai sẽ được đặt về 0 và
                ghi nhận vào Nhật ký hệ thống.
              </span>
            ) : (
              <span>
                Tài khoản <strong className="text-vbs-text">{confirmState?.user.fullName}</strong> (
                <code>{confirmState?.user.username}</code>) sẽ bị thu hồi phiên hoạt động ngay lập
                tức và không thể đăng nhập cho đến khi Quản trị viên mở khóa. Thao tác này sẽ được
                ghi vết vào Audit Log.
              </span>
            )
          ) : (
            <span>
              Hệ thống sẽ khởi tạo lại khóa bí mật TOTP / OTP 2 lớp cho tài khoản{' '}
              <strong className="text-vbs-text">{confirmState?.user.fullName}</strong> (
              <code>{confirmState?.user.username}</code>) và ghi nhận sự kiện bảo mật vào Nhật ký
              kiểm toán.
            </span>
          )
        }
      />
    </div>
  );
}
