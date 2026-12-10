'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Building2,
  Check,
  GraduationCap,
  Lock,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Undo2,
  User,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  DATA_SCOPES,
  DATA_SCOPE_LABELS_VN,
  DATA_SCOPE_SHORT_LABELS_VN,
  DATA_SCOPE_SYMBOLS,
  PERMISSION_CODES,
  PERMISSION_DEFINITIONS,
  ROLES,
  ROLE_DESCRIPTIONS_VN,
  ROLE_LABELS_VN,
  cloneDefaultRbacMatrix,
  formatDataScopeSymbol,
  type DataScope,
  type PermissionCode,
  type RbacPermissionInfoDto,
  type RbacRoleInfoDto,
  type RbacRoleMatrixMap,
  type RoleCode,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import {
  AdminBreadcrumb,
  AdminConfirmDialog,
  AdminErrorBanner,
  AdminPageHeader,
  AdminToastViewport,
  extractErrorMessage,
  useAdminToast,
} from '@/components/admin/AdminUi';

const SCOPE_STYLES: Record<
  DataScope,
  { badge: string; select: string }
> = {
  A: {
    badge: 'bg-success-50 text-success border border-[#BDE5CC]',
    select: 'bg-success-50 text-success border-[#BDE5CC]',
  },
  T: {
    badge: 'bg-brand-50 text-brand border border-[#C5D7F2]',
    select: 'bg-brand-50 text-brand border-[#C5D7F2]',
  },
  O: {
    badge: 'bg-warning-50 text-[#B4791A] border border-[#EFD7A3]',
    select: 'bg-warning-50 text-[#B4791A] border-[#EFD7A3]',
  },
  S: {
    badge: 'bg-[#EEF0FF] text-[#4353B5] border border-[#CBD1FA]',
    select: 'bg-[#EEF0FF] text-[#4353B5] border-[#CBD1FA]',
  },
  NONE: {
    badge: 'bg-[#EEF1F6] text-vbs-muted border border-vbs-border',
    select: 'bg-[#F2F4F8] text-vbs-muted border-vbs-border',
  },
};

const ROLE_ICONS: Record<RoleCode, React.ComponentType<{ className?: string }>> = {
  AD: ShieldCheck,
  CBQL: Building2,
  GV: GraduationCap,
  HV: User,
  LD: BarChart3,
};

function cloneMatrix(source: RbacRoleMatrixMap): RbacRoleMatrixMap {
  const copy = {} as RbacRoleMatrixMap;
  for (const r of ROLES) {
    copy[r] = { ...(source[r] ?? cloneDefaultRbacMatrix()[r]) };
  }
  return copy;
}

interface ChangedCellItem {
  role: RoleCode;
  permission: PermissionCode;
  permissionName: string;
  from: DataScope;
  to: DataScope;
}

export default function AdminRbacPage() {
  const queryClient = useQueryClient();
  const { toasts, pushToast, dismissToast } = useAdminToast();

  const [selectedRole, setSelectedRole] = useState<RoleCode>('AD');
  const [roleSearch, setRoleSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [activeView, setActiveView] = useState<'matrix' | 'role-detail'>('matrix');
  const [draftMatrix, setDraftMatrix] = useState<RbacRoleMatrixMap>(() =>
    cloneDefaultRbacMatrix()
  );
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const rbacQuery = useQuery({
    queryKey: ['admin', 'rbac', 'matrix'],
    queryFn: async () => {
      const res = await apiClient.admin.getRbacMatrix();
      return res.data;
    },
  });

  useEffect(() => {
    if (rbacQuery.data?.matrix) {
      setDraftMatrix(cloneMatrix(rbacQuery.data.matrix));
    }
  }, [rbacQuery.data]);

  const saveMatrixMutation = useMutation({
    mutationFn: (matrix: RbacRoleMatrixMap) =>
      apiClient.admin.updateRbacMatrix({ matrix }),
    onSuccess: async (res) => {
      setDraftMatrix(cloneMatrix(res.data.matrix));
      setConfirmSaveOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'matrix'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
      ]);
      pushToast(
        'success',
        'Đã lưu cấu hình phân quyền RBAC',
        'Ma trận 5 vai trò × 12 nhóm quyền đã có hiệu lực tức thời và ghi nhận vào Audit Log.'
      );
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      const info = extractErrorMessage(err, 'Không thể lưu ma trận phân quyền.');
      pushToast('error', 'Lưu phân quyền thất bại', info.message);
    },
  });

  const rolesList: RbacRoleInfoDto[] = useMemo(() => {
    if (rbacQuery.data?.roles && rbacQuery.data.roles.length > 0) {
      return rbacQuery.data.roles;
    }
    return ROLES.map((code) => ({
      code,
      name: ROLE_LABELS_VN[code],
      description: ROLE_DESCRIPTIONS_VN[code],
      isSystem: true,
    }));
  }, [rbacQuery.data?.roles]);

  const permissionsList: RbacPermissionInfoDto[] = useMemo(() => {
    if (rbacQuery.data?.permissions && rbacQuery.data.permissions.length > 0) {
      return rbacQuery.data.permissions;
    }
    return [...PERMISSION_DEFINITIONS];
  }, [rbacQuery.data?.permissions]);

  const permissionGroups = useMemo(() => {
    const groups = new Set<string>();
    for (const p of permissionsList) {
      if (p.group) groups.add(p.group);
    }
    return Array.from(groups);
  }, [permissionsList]);

  const filteredRoles = useMemo(() => {
    return rolesList.filter(
      (r) =>
        !roleSearch.trim() ||
        matchesSearchVN(`${r.name} ${r.code} ${r.description}`, roleSearch)
    );
  }, [rolesList, roleSearch]);

  const filteredPermissions = useMemo(() => {
    return groupFilter
      ? permissionsList.filter((p) => p.group === groupFilter)
      : permissionsList;
  }, [permissionsList, groupFilter]);

  const serverMatrix = useMemo(
    () => rbacQuery.data?.matrix ?? cloneDefaultRbacMatrix(),
    [rbacQuery.data?.matrix]
  );

  const changedCells = useMemo<ChangedCellItem[]>(() => {
    const diffs: ChangedCellItem[] = [];
    for (const r of ROLES) {
      for (const pCode of PERMISSION_CODES) {
        const before = serverMatrix[r]?.[pCode] ?? 'NONE';
        const after = draftMatrix[r]?.[pCode] ?? 'NONE';
        if (before !== after) {
          const pDef = permissionsList.find((item) => item.code === pCode);
          diffs.push({
            role: r,
            permission: pCode,
            permissionName: pDef?.name ?? pCode,
            from: before,
            to: after,
          });
        }
      }
    }
    return diffs;
  }, [serverMatrix, draftMatrix, permissionsList]);

  const isDirty = changedCells.length > 0;

  const handleScopeChange = (
    role: RoleCode,
    permCode: PermissionCode,
    nextScope: DataScope
  ) => {
    // Bất biến quản trị: không cho phép AD tự tước quyền RBAC_AUDIT_SYSTEM
    if (role === 'AD' && permCode === 'RBAC_AUDIT_SYSTEM' && nextScope !== 'A') {
      pushToast(
        'warning',
        'Quyền hệ thống bất biến',
        'Vai trò Quản trị Hệ thống (AD) bắt buộc giữ phạm vi Toàn hệ thống (A) trên nhóm quyền RBAC & Audit Log.'
      );
      return;
    }
    setDraftMatrix((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [permCode]: nextScope,
      },
    }));
  };

  const countGrantedForRole = (role: RoleCode) => {
    let count = 0;
    for (const code of PERMISSION_CODES) {
      if ((draftMatrix[role]?.[code] ?? 'NONE') !== 'NONE') count += 1;
    }
    return count;
  };

  return (
    <div className="mx-auto max-w-[1480px] min-w-0">
      <AdminBreadcrumb current="Phân quyền (RBAC)" />

      <AdminPageHeader
        title="Quản lý vai trò & Phân quyền RBAC"
        subtitle="Cấu hình ma trận 5 Vai trò hệ thống × 12 Nhóm chức năng × Phạm vi dữ liệu đa cấp (A / T / O / S / —) chống rò rỉ dữ liệu chéo giữa 42+ đơn vị TKV"
        actions={
          <>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
            >
              <RotateCcw className="h-4 w-4" />
              Khôi phục chuẩn VBS
            </button>
            {isDirty ? (
              <button
                type="button"
                onClick={() => setDraftMatrix(cloneMatrix(serverMatrix))}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[13.5px] font-semibold text-vbs-muted transition-colors hover:border-danger hover:text-danger"
              >
                <Undo2 className="h-4 w-4" />
                Hoàn tác ({changedCells.length})
              </button>
            ) : null}
            <button
              type="button"
              disabled={!isDirty || saveMatrixMutation.isPending}
              onClick={() => setConfirmSaveOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Lưu cấu hình phân quyền
            </button>
          </>
        }
      />

      {rbacQuery.isError ? (
        <AdminErrorBanner
          error={rbacQuery.error}
          title="Không thể tải ma trận phân quyền RBAC"
          onRetry={() => {
            void rbacQuery.refetch();
          }}
        />
      ) : null}

      {/* Bố cục 2 cột chuẩn VaiTro.png */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        {/* Cột trái: Danh sách 5 Vai trò hệ thống */}
        <aside
          aria-label="Danh sách 5 vai trò hệ thống"
          className="flex flex-col overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs"
        >
          <div className="p-4 pb-3">
            <h2 className="mb-3 text-[15.5px] font-bold text-vbs-text">
              Danh sách vai trò ({rolesList.length})
            </h2>
            <div className="flex h-9 items-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
              <Search className="h-4 w-4 shrink-0 text-vbs-muted" />
              <input
                type="search"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Tìm kiếm vai trò..."
                aria-label="Tìm kiếm vai trò"
                className="w-full min-w-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none"
              />
            </div>
          </div>

          <div
            role="listbox"
            aria-label="Chọn vai trò hệ thống"
            className="flex-1 space-y-1.5 px-3 pb-3"
          >
            {filteredRoles.map((role) => {
              const active = role.code === selectedRole;
              const RoleIcon = ROLE_ICONS[role.code] ?? Shield;
              const grantedCount = countGrantedForRole(role.code);

              return (
                <button
                  key={role.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => setSelectedRole(role.code)}
                  className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                    active ? 'bg-brand-50' : 'hover:bg-vbs-surface2'
                  }`}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-[9px] transition-colors ${
                      active
                        ? 'bg-[#D7E4F7] text-brand'
                        : 'bg-[#F2F5FA] text-vbs-muted'
                    }`}
                  >
                    <RoleIcon className="h-[18px] w-[18px]" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong
                        className={`truncate text-[13.5px] font-semibold ${
                          active ? 'text-brand' : 'text-vbs-text'
                        }`}
                      >
                        {role.name}
                      </strong>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                          active
                            ? 'bg-brand text-white'
                            : 'bg-brand/10 text-vbs-muted'
                        }`}
                      >
                        {role.code}
                      </span>
                    </div>
                    <small className="mt-0.5 block truncate text-[11.5px] text-vbs-muted tabular-nums">
                      {typeof role.userCount === 'number'
                        ? `${formatNumberVN(role.userCount, 0)} tài khoản · `
                        : ''}
                      {grantedCount}/12 nhóm quyền
                    </small>
                  </div>
                </button>
              );
            })}
          </div>

          <footer className="flex items-center justify-between border-t border-vbs-border bg-vbs-surface2 px-4 py-3 text-[12px] text-vbs-muted">
            <span>5 vai trò lõi VBS</span>
            <span className="font-semibold text-brand">ATTT Cấp độ 2</span>
          </footer>
        </aside>

        {/* Cột phải: Ma trận Phân quyền RBAC */}
        <section
          aria-label="Ma trận phân quyền và phạm vi dữ liệu"
          className="flex min-w-0 flex-col overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs"
        >
          {/* Đầu khung & Bộ lọc phân nhóm */}
          <div className="px-5 pt-4">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[16.5px] font-bold text-vbs-text">
                  Cấu hình phân quyền:{' '}
                  <span className="text-brand">
                    {ROLE_LABELS_VN[selectedRole]} ({selectedRole})
                  </span>
                </h2>
                <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                  {ROLE_DESCRIPTIONS_VN[selectedRole]}
                </p>
              </div>

              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                aria-label="Lọc theo phân nhóm chức năng"
                className="h-9 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-medium text-vbs-text outline-none focus:border-brand"
              >
                <option value="">Nhóm chức năng: Tất cả (12 nhóm)</option>
                {permissionGroups.map((grp) => (
                  <option key={grp} value={grp}>
                    {grp}
                  </option>
                ))}
              </select>
            </div>

            {/* 2 Tab chuyển chế độ xem */}
            <div className="flex gap-6 border-b border-vbs-border overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveView('matrix')}
                className={`shrink-0 border-b-2 pb-3 pt-1.5 text-[13.5px] font-semibold transition-colors ${
                  activeView === 'matrix'
                    ? 'border-brand text-brand'
                    : 'border-transparent text-vbs-muted hover:text-brand'
                }`}
              >
                Ma trận 5 Vai trò × 12 Nhóm chức năng
              </button>
              <button
                type="button"
                onClick={() => setActiveView('role-detail')}
                className={`shrink-0 border-b-2 pb-3 pt-1.5 text-[13.5px] font-semibold transition-colors ${
                  activeView === 'role-detail'
                    ? 'border-brand text-brand'
                    : 'border-transparent text-vbs-muted hover:text-brand'
                }`}
              >
                Chi tiết vai trò {selectedRole} &amp; Khóa bất biến Audit Log
              </button>
            </div>
          </div>

          {/* Thanh chú giải Phạm vi dữ liệu A / T / O / S / — */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-vbs-border bg-vbs-surface2 px-5 py-2.5 text-[12px] text-vbs-muted">
            <strong className="text-vbs-text">Phạm vi dữ liệu:</strong>
            {DATA_SCOPES.map((sc) => (
              <span key={sc} className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-grid h-6 min-w-[26px] place-items-center rounded-md px-1.5 text-[11.5px] font-bold ${SCOPE_STYLES[sc].badge}`}
                >
                  {DATA_SCOPE_SYMBOLS[sc]}
                </span>
                <span>{DATA_SCOPE_SHORT_LABELS_VN[sc]}</span>
              </span>
            ))}
          </div>

          {/* Cảnh báo khóa bất biến Nhật ký hệ thống */}
          <div className="mx-5 mt-4 flex items-start gap-2.5 rounded-vbs-sm border border-brand/25 bg-brand-50 px-3.5 py-2.5 text-[12.5px] text-brand-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <div>
              <strong>Khóa bất biến Nhật ký hệ thống (ATTT Cấp độ 2):</strong> Quyền{' '}
              <em>Sửa</em> và <em>Xóa</em> bản ghi Nhật ký kiểm toán (<code>audit_logs</code>) bị
              khóa cứng ở cả tầng CSDL PostgreSQL lẫn Backend API đối với mọi vai trò. Nhóm quyền{' '}
              <code>RBAC_AUDIT_SYSTEM</code> chỉ cấp quyền đọc và xuất báo cáo kiểm toán CSV.
            </div>
          </div>

          {/* Bảng Ma trận */}
          <div className="flex-1 overflow-x-auto p-5">
            {rbacQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-11 w-full animate-pulse rounded-vbs-sm bg-vbs-border/80"
                  />
                ))}
              </div>
            ) : activeView === 'matrix' ? (
              /* TAB 1: Ma trận tổng thể 5 Vai trò × 12 Nhóm chức năng */
              <table className="w-full min-w-[780px] border-collapse overflow-hidden rounded-[10px] border border-vbs-border text-[13px]">
                <thead>
                  <tr className="bg-[#F6F8FC] text-[12.5px] font-semibold text-vbs-text">
                    <th className="border-b border-r border-vbs-border px-3.5 py-3 text-left min-w-[260px]">
                      Nhóm chức năng nghiệp vụ (12 nhóm)
                    </th>
                    {ROLES.map((rCode) => {
                      const isColSelected = rCode === selectedRole;
                      return (
                        <th
                          key={rCode}
                          onClick={() => setSelectedRole(rCode)}
                          className={`cursor-pointer border-b border-r last:border-r-0 border-vbs-border px-2.5 py-2.5 text-center transition-colors ${
                            isColSelected ? 'bg-brand-50 text-brand' : 'hover:bg-vbs-surface2'
                          }`}
                        >
                          <span className="block font-bold">{ROLE_LABELS_VN[rCode]}</span>
                          <small className="font-mono text-[11px] text-vbs-muted">
                            ({rCode})
                          </small>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {filteredPermissions.map((perm) => {
                    const isAuditSystem = perm.code === 'RBAC_AUDIT_SYSTEM';
                    return (
                      <tr
                        key={perm.code}
                        className="border-b last:border-b-0 border-vbs-border transition-colors hover:bg-[#F9FBFF]"
                      >
                        <td className="border-r border-vbs-border px-3.5 py-3 text-left">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <strong className="block font-semibold text-vbs-text">
                                {perm.name}
                              </strong>
                              <small className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-vbs-faint">
                                <span>{perm.group}</span>
                                <span>·</span>
                                <code className="font-mono">{perm.code}</code>
                                {perm.cbqlOnlyInOps ? (
                                  <span className="rounded bg-warning-50 px-1.5 py-0.2 font-semibold text-[#B4791A]">
                                    Ẩn với GV thuần túy
                                  </span>
                                ) : null}
                                {isAuditSystem ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-brand-50 px-1.5 py-0.2 font-semibold text-brand">
                                    <Lock className="h-2.5 w-2.5" />
                                    Log bất biến (Chỉ đọc/xuất)
                                  </span>
                                ) : null}
                              </small>
                            </div>
                          </div>
                        </td>

                        {ROLES.map((rCode) => {
                          const currentScope =
                            draftMatrix[rCode]?.[perm.code] ?? 'NONE';
                          const lockedAdCell =
                            rCode === 'AD' && isAuditSystem;
                          const isColSelected = rCode === selectedRole;

                          return (
                            <td
                              key={`${perm.code}-${rCode}`}
                              className={`border-r last:border-r-0 border-vbs-border px-2 py-2.5 text-center ${
                                isColSelected ? 'bg-brand-50/35' : ''
                              }`}
                            >
                              {lockedAdCell ? (
                                <span
                                  title="Khóa bảo vệ Quản trị Hệ thống (AD) — Audit Log chỉ đọc, cấm sửa/xóa"
                                  className={`inline-flex h-8 min-w-[78px] items-center justify-center gap-1 rounded-[7px] px-2.5 text-[12px] font-bold ${SCOPE_STYLES.A.badge}`}
                                >
                                  <Lock className="h-3 w-3" />A
                                </span>
                              ) : (
                                <select
                                  value={currentScope}
                                  onChange={(e) =>
                                    handleScopeChange(
                                      rCode,
                                      perm.code,
                                      e.target.value as DataScope
                                    )
                                  }
                                  aria-label={`Phạm vi ${perm.name} cho vai trò ${rCode}`}
                                  className={`h-8 min-w-[78px] cursor-pointer rounded-[7px] border px-2 text-center text-[12px] font-bold outline-none transition-shadow focus:ring-2 focus:ring-brand/30 ${SCOPE_STYLES[currentScope].select}`}
                                >
                                  {DATA_SCOPES.map((sc) => (
                                    <option key={sc} value={sc}>
                                      {formatDataScopeSymbol(sc)} ({DATA_SCOPE_SHORT_LABELS_VN[sc]})
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              /* TAB 2: Chi tiết quyền hạn theo vai trò đang chọn (chuẩn VaiTro.png) */
              <table className="w-full min-w-[720px] border-collapse overflow-hidden rounded-[10px] border border-vbs-border text-[13px]">
                <thead>
                  <tr className="bg-[#F6F8FC] text-[12.5px] font-semibold text-vbs-text">
                    <th className="border-b border-r border-vbs-border px-4 py-3 text-left">
                      Nhóm chức năng &amp; Mô tả nghiệp vụ
                    </th>
                    <th className="w-24 border-b border-r border-vbs-border px-2.5 py-3 text-center">
                      Truy cập / Xem
                    </th>
                    <th className="w-28 border-b border-r border-vbs-border px-2.5 py-3 text-center">
                      Ghi / Thao tác
                    </th>
                    <th className="w-32 border-b border-r border-vbs-border px-2.5 py-3 text-center">
                      Sửa / Xóa Audit Log
                    </th>
                    <th className="w-60 border-b border-vbs-border px-3.5 py-3 text-left">
                      Phạm vi dữ liệu ({selectedRole})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPermissions.map((perm) => {
                    const scope =
                      draftMatrix[selectedRole]?.[perm.code] ?? 'NONE';
                    const hasAccess = scope !== 'NONE';
                    const isAuditSystem = perm.code === 'RBAC_AUDIT_SYSTEM';
                    const lockedAdCell =
                      selectedRole === 'AD' && isAuditSystem;

                    return (
                      <tr
                        key={perm.code}
                        className="border-b last:border-b-0 border-vbs-border hover:bg-[#F9FBFF]"
                      >
                        <td className="border-r border-vbs-border px-4 py-3">
                          <strong className="block font-semibold text-vbs-text">
                            {perm.name}
                          </strong>
                          <p className="mt-0.5 text-[12px] text-vbs-muted">
                            {perm.description}
                          </p>
                        </td>

                        <td className="border-r border-vbs-border px-2.5 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={hasAccess}
                            disabled={lockedAdCell}
                            onChange={(e) => {
                              const defaultOnScope: DataScope =
                                selectedRole === 'AD'
                                  ? 'A'
                                  : selectedRole === 'CBQL' || selectedRole === 'LD'
                                    ? 'T'
                                    : selectedRole === 'GV'
                                      ? 'O'
                                      : 'S';
                              handleScopeChange(
                                selectedRole,
                                perm.code,
                                e.target.checked ? defaultOnScope : 'NONE'
                              );
                            }}
                            aria-label={`Cấp quyền xem ${perm.name}`}
                            className="h-[18px] w-[18px] cursor-pointer rounded accent-brand disabled:opacity-50"
                          />
                        </td>

                        <td className="border-r border-vbs-border px-2.5 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={
                              hasAccess &&
                              !(selectedRole === 'LD' && perm.code === 'REPORT_VIEW')
                            }
                            readOnly
                            disabled
                            aria-label="Quyền thao tác theo vai trò"
                            className="h-[18px] w-[18px] rounded accent-brand opacity-60"
                          />
                        </td>

                        <td className="border-r border-vbs-border px-2.5 py-3 text-center">
                          {isAuditSystem ? (
                            <span
                              title="Khóa bất biến chuẩn ATTT Cấp độ 2: Cấm tuyệt đối sửa hoặc xóa bản ghi Nhật ký hệ thống"
                              className="inline-flex items-center gap-1 rounded-full bg-danger-50 px-2 py-0.5 text-[11px] font-semibold text-danger"
                            >
                              <Lock className="h-3 w-3" />
                              Khóa vĩnh viễn
                            </span>
                          ) : (
                            <span className="text-[12px] text-vbs-faint">—</span>
                          )}
                        </td>

                        <td className="px-3.5 py-3">
                          <select
                            value={scope}
                            disabled={lockedAdCell}
                            onChange={(e) =>
                              handleScopeChange(
                                selectedRole,
                                perm.code,
                                e.target.value as DataScope
                              )
                            }
                            aria-label={`Chọn phạm vi dữ liệu ${perm.name}`}
                            className={`h-9 w-full rounded-[7px] border px-2.5 text-[12px] font-bold outline-none disabled:cursor-not-allowed disabled:opacity-75 ${SCOPE_STYLES[scope].select}`}
                          >
                            {DATA_SCOPES.map((sc) => (
                              <option key={sc} value={sc}>
                                {DATA_SCOPE_LABELS_VN[sc]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Chân thẻ Ma trận */}
          <footer className="flex flex-col gap-3 border-t border-vbs-border bg-vbs-surface2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-vbs-muted">
              <span>
                Cập nhật gần nhất:{' '}
                <strong className="text-vbs-text">
                  {formatDateTimeVN(rbacQuery.data?.updatedAt, 'Chuẩn mặc định PRD §3.2')}
                </strong>
                {rbacQuery.data?.updatedBy ? ` (bởi ${rbacQuery.data.updatedBy})` : ''}
              </span>
              {isDirty ? (
                <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B4791A]">
                  Có {changedCells.length} thay đổi chưa lưu
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!isDirty || saveMatrixMutation.isPending}
                onClick={() => setConfirmSaveOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Lưu cấu hình phân quyền
              </button>
            </div>
          </footer>
        </section>
      </div>

      {/* Hộp thoại Xác nhận Lưu Ma trận Phân quyền */}
      <AdminConfirmDialog
        open={confirmSaveOpen}
        title="Xác nhận lưu cấu hình phân quyền RBAC"
        confirmLabel="Xác nhận lưu & áp dụng ngay"
        loading={saveMatrixMutation.isPending}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => saveMatrixMutation.mutate(draftMatrix)}
        description={
          <div className="space-y-2.5">
            <p>
              Bạn sắp cập nhật <strong className="text-vbs-text">{changedCells.length}</strong> ô
              phân quyền trên ma trận RBAC. Thay đổi sẽ áp dụng tức thời lên bộ kiểm soát{' '}
              <code>DataScopeGuard</code> của toàn hệ thống và ghi vào Nhật ký kiểm toán:
            </p>
            <ul className="max-h-44 space-y-1.5 overflow-y-auto rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-2.5 text-[12px]">
              {changedCells.map((item) => (
                <li key={`${item.role}-${item.permission}`} className="flex items-center justify-between gap-2">
                  <span className="font-medium text-vbs-text">
                    <strong>{item.role}</strong> · {item.permissionName}
                  </span>
                  <span className="shrink-0 font-mono font-bold">
                    {formatDataScopeSymbol(item.from)} →{' '}
                    <span className="text-brand">{formatDataScopeSymbol(item.to)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        }
      />

      {/* Hộp thoại Xác nhận Khôi phục mặc định PRD */}
      <AdminConfirmDialog
        open={confirmResetOpen}
        title="Khôi phục ma trận phân quyền chuẩn VBS (PRD §3.2)?"
        tone="warning"
        confirmLabel="Đặt về mặc định chuẩn"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setDraftMatrix(cloneDefaultRbacMatrix());
          setConfirmResetOpen(false);
          pushToast(
            'info',
            'Đã nạp ma trận chuẩn VBS vào bản nháp',
            'Nhấn "Lưu cấu hình phân quyền" để chính thức ghi xuống máy chủ.'
          );
        }}
        description="Bản nháp trên màn hình sẽ được đặt lại theo đúng ma trận phân quyền tiêu chuẩn 5 Vai trò × 12 Nhóm quyền của Trường QTKD Vinacomin (PRD Mục 3.2). Dữ liệu trên máy chủ chỉ thay đổi sau khi bạn bấm Lưu."
      />

      <AdminToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
