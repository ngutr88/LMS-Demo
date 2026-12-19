'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  FilterX,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTION_LABELS_VN,
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_LABELS_VN,
  AUDIT_OUTCOME_LABELS_VN,
  type AuditAction,
  type AuditCategory,
  type AuditLogDto,
  type AuditOutcome,
} from '@lms/shared-types';
import {
  formatDateTimeVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
} from '@lms/design-tokens';
import {
  AdminBreadcrumb,
  AdminEmptyState,
  AdminErrorBanner,
  AdminKpiCard,
  AdminPageHeader,
  AdminPagination,
  AdminTableSkeleton,
  extractErrorMessage,
  getAvatarColor,
  useAdminToast,
} from '@/components/admin/AdminUi';
import { AuditLogDetailModal } from '@/components/admin/audit/AuditLogDetailModal';

const ACTION_PILL_STYLES: Record<AuditAction, string> = {
  LOGIN: 'bg-success-50 text-success',
  LOGIN_FAILED: 'bg-danger-50 text-danger',
  LOGOUT: 'bg-[#EEF1F6] text-vbs-muted',
  CREATE: 'bg-success-50 text-success',
  UPDATE: 'bg-brand-50 text-brand',
  DELETE: 'bg-danger-50 text-danger',
  APPROVE: 'bg-success-50 text-success',
  REVOKE: 'bg-warning-50 text-[#B4791A]',
  EXPORT: 'bg-[#EEF0FF] text-[#4353B5]',
  IMPORT: 'bg-brand-50 text-brand',
  SYNC: 'bg-accent-50 text-[#9A6710]',
  ACCESS_DENIED: 'bg-danger-50 text-danger',
};

const PAGE_LIMIT = 12;

export default function AdminAuditLogsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useAdminToast();

  // Multi-criteria filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actorInput, setActorInput] = useState('');
  const [debouncedActor, setDebouncedActor] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AuditCategory | ''>('');
  const [actionFilter, setActionFilter] = useState<AuditAction | ''>('');
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcome | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Detail modal & CSV Export state (READ-ONLY: ZERO EDIT/DELETE STATE)
  const [selectedLog, setSelectedLog] = useState<AuditLogDto | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setDebouncedActor(actorInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, actorInput]);

  const queryFilterParams = {
    category: categoryFilter || undefined,
    action: actionFilter || undefined,
    outcome: outcomeFilter || undefined,
    actor: debouncedActor || undefined,
    from: dateFrom ? `${dateFrom}T00:00:00.000+07:00` : undefined,
    to: dateTo ? `${dateTo}T23:59:59.999+07:00` : undefined,
    search: debouncedSearch || undefined,
  };

  // Main Paginated Audit Logs Query
  const auditLogsQuery = useQuery({
    queryKey: [
      'admin',
      'audit-logs',
      'list',
      {
        page,
        limit: PAGE_LIMIT,
        ...queryFilterParams,
      },
    ],
    queryFn: () =>
      apiClient.admin.listAuditLogs({
        page,
        limit: PAGE_LIMIT,
        ...queryFilterParams,
      }),
  });

  // KPI Summary Query across Audit Logs
  const auditKpiQuery = useQuery({
    queryKey: ['admin', 'audit-logs', 'kpi-summary'],
    queryFn: async () => {
      const [allRes, okRes, failRes] = await Promise.all([
        apiClient.admin.listAuditLogs({ page: 1, limit: 100 }),
        apiClient.admin.listAuditLogs({ page: 1, limit: 1, outcome: 'SUCCESS' }),
        apiClient.admin.listAuditLogs({ page: 1, limit: 1, outcome: 'FAILURE' }),
      ]);
      const allData = allRes.data ?? [];
      const total = allRes.meta?.totalItems ?? allData.length;
      const success =
        okRes.meta?.totalItems ??
        allData.filter((l) => l.outcome === 'SUCCESS').length;
      const failure =
        failRes.meta?.totalItems ??
        allData.filter((l) => l.outcome === 'FAILURE').length;
      return { total, success, failure };
    },
  });

  const logs = auditLogsQuery.data?.data ?? [];
  const meta = auditLogsQuery.data?.meta ?? {
    page,
    limit: PAGE_LIMIT,
    totalItems: logs.length,
    totalPages: Math.max(1, Math.ceil(logs.length / PAGE_LIMIT)),
  };

  const kpi = auditKpiQuery.data ?? {
    total: meta.totalItems,
    success: logs.filter((l) => l.outcome === 'SUCCESS').length,
    failure: logs.filter((l) => l.outcome === 'FAILURE').length,
  };

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      debouncedActor ||
      categoryFilter ||
      actionFilter ||
      outcomeFilter ||
      dateFrom ||
      dateTo
  );

  const resetAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActorInput('');
    setDebouncedActor('');
    setCategoryFilter('');
    setActionFilter('');
    setOutcomeFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const handleExportAuditCsv = async () => {
    setExportingCsv(true);
    try {
      const csvRaw = await apiClient.admin.exportAuditLogs(queryFilterParams);
      const withBom = csvRaw.startsWith('\uFEFF') ? csvRaw : `\uFEFF${csvRaw}`;
      const blob = new Blob([withBom], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
        2,
        '0'
      )}${String(now.getDate()).padStart(2, '0')}-${String(
        now.getHours()
      ).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = `nhat-ky-kiem-toan-vbs-${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Làm mới danh sách nhật ký ngay lập tức để hiển thị bản ghi EXPORT vừa được Backend tự động ghi nhận!
      await queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
      pushToast(
        'success',
        'Đã xuất báo cáo kiểm toán CSV',
        'Tệp CSV chuẩn UTF-8 đã tải xuống và hành động EXPORT đã được ghi nhận vào Nhật ký hệ thống.'
      );
    } catch (err) {
      const info = extractErrorMessage(err, 'Không thể xuất báo cáo kiểm toán CSV.');
      pushToast('error', 'Xuất báo cáo thất bại', info.message);
    } finally {
      setExportingCsv(false);
    }
  };

  const successRate =
    kpi.total > 0 ? formatPercentVN((kpi.success / kpi.total) * 100, 1) : '100%';

  return (
    <div className="mx-auto max-w-[1480px] min-w-0">
      <AdminBreadcrumb current="Nhật ký hệ thống" />

      <AdminPageHeader
        title="Nhật ký hệ thống (Audit Log)"
        badge={
          <span
            title="Nhật ký bất biến chuẩn ATTT Cấp độ 2 — Không cho phép sửa hoặc xóa bản ghi"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C8D8EF] bg-brand-50 px-3 py-1 text-[11.5px] font-semibold text-brand"
          >
            <Lock className="h-3.5 w-3.5" />
            Bất biến ATTT Cấp độ 2 (Chỉ đọc)
          </span>
        }
        subtitle="Ghi vết toàn bộ sự kiện đăng nhập, phân quyền RBAC, quản trị người dùng, khảo thí & chứng chỉ (REVOKE UPDATE/DELETE · Lưu trữ 24 tháng)"
        actions={
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => {
              void handleExportAuditCsv();
            }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            {exportingCsv ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Xuất báo cáo kiểm toán CSV
          </button>
        }
      />

      {/* 4 Thẻ KPI Kiểm toán (NhatKy.png) */}
      <section
        aria-label="Thống kê bản ghi kiểm toán hệ thống"
        className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <AdminKpiCard
          label="Tổng bản ghi kiểm toán"
          value={kpi.total}
          subtitle="Toàn vẹn chuỗi băm SHA-256"
          tone="brand"
          loading={auditKpiQuery.isLoading && auditLogsQuery.isLoading}
          icon={<FileText className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Thao tác thành công"
          value={kpi.success}
          subtitle={`${successRate} · Hợp lệ phạm vi RBAC`}
          tone="green"
          loading={auditKpiQuery.isLoading && auditLogsQuery.isLoading}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Thất bại / Bị từ chối"
          value={kpi.failure}
          subtitle="Sai mật khẩu/MFA · Chặn IDOR chéo đơn vị"
          tone="red"
          loading={auditKpiQuery.isLoading && auditLogsQuery.isLoading}
          icon={<ShieldAlert className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Chế độ bảo toàn dữ liệu"
          value="24 tháng"
          subtitle="Partition theo tháng · Cấm Sửa / Xóa"
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
        />
      </section>

      {auditLogsQuery.isError ? (
        <AdminErrorBanner
          error={auditLogsQuery.error}
          title="Không thể tải nhật ký kiểm toán hệ thống"
          onRetry={() => {
            void auditLogsQuery.refetch();
          }}
        />
      ) : null}

      {/* Khung Bảng Nhật ký Bất biến (CHỈ ĐỌC - KHÔNG CÓ NÚT SỬA/XÓA) */}
      <section
        aria-label="Bảng nhật ký kiểm toán bất biến"
        className="overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs"
      >
        {/* Thanh lọc đa tiêu chí */}
        <div className="space-y-2.5 border-b border-vbs-border p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_minmax(150px,0.9fr)_repeat(3,minmax(145px,0.95fr))_auto]">
            <div className="flex h-10 items-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
              <Search className="h-4 w-4 shrink-0 text-vbs-muted" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm đối tượng, nội dung, IP..."
                aria-label="Tìm kiếm nhật ký kiểm toán"
                className="w-full min-w-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none"
              />
            </div>

            <input
              type="text"
              value={actorInput}
              onChange={(e) => setActorInput(e.target.value)}
              placeholder="Người thực hiện..."
              aria-label="Lọc theo tài khoản thực hiện"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as AuditCategory | '');
                setPage(1);
              }}
              aria-label="Lọc theo danh mục kiểm toán"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand"
            >
              <option value="">Danh mục: Tất cả</option>
              {AUDIT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {AUDIT_CATEGORY_LABELS_VN[cat]}
                </option>
              ))}
            </select>

            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value as AuditAction | '');
                setPage(1);
              }}
              aria-label="Lọc theo hành động"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand"
            >
              <option value="">Hành động: Tất cả</option>
              {AUDIT_ACTIONS.map((act) => (
                <option key={act} value={act}>
                  {AUDIT_ACTION_LABELS_VN[act]} ({act})
                </option>
              ))}
            </select>

            <select
              value={outcomeFilter}
              onChange={(e) => {
                setOutcomeFilter(e.target.value as AuditOutcome | '');
                setPage(1);
              }}
              aria-label="Lọc theo kết quả"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand"
            >
              <option value="">Kết quả: Tất cả</option>
              <option value="SUCCESS">Thành công</option>
              <option value="FAILURE">Thất bại</option>
            </select>

            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={resetAllFilters}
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

          {/* Khoảng thời gian từ ngày -> đến ngày */}
          <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-vbs-muted">
            <span className="font-semibold text-vbs-text">Khoảng thời gian:</span>
            <label className="inline-flex items-center gap-1.5">
              <span>Từ ngày</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-vbs-borderStrong bg-vbs-surface px-2.5 text-[12.5px] text-vbs-text outline-none focus:border-brand"
              />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Đến ngày</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-8 rounded-md border border-vbs-borderStrong bg-vbs-surface px-2.5 text-[12.5px] text-vbs-text outline-none focus:border-brand"
              />
            </label>
            {hasActiveFilters ? (
              <span className="ml-auto text-[12px] text-brand font-semibold tabular-nums">
                Khớp {formatNumberVN(meta.totalItems, 0)} bản ghi kiểm toán
              </span>
            ) : null}
          </div>
        </div>

        {/* Bảng dữ liệu Nhật ký Kiểm toán (Chỉ đọc) */}
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-vbs-border bg-[#F6F8FC] text-[12px] font-semibold text-vbs-text">
                <th className="py-3 pl-4 pr-2">Thời gian</th>
                <th className="px-3 py-3">Người thực hiện</th>
                <th className="px-3 py-3">Đơn vị</th>
                <th className="px-3 py-3">Danh mục</th>
                <th className="px-3 py-3">Hành động</th>
                <th className="px-3 py-3">Đối tượng tác động</th>
                <th className="px-3 py-3">Địa chỉ IP</th>
                <th className="px-3 py-3">Kết quả</th>
                <th className="w-20 py-3 pl-2 pr-4 text-center">Chi tiết</th>
              </tr>
            </thead>

            {auditLogsQuery.isLoading ? (
              <AdminTableSkeleton columns={9} rows={8} />
            ) : logs.length > 0 ? (
              <tbody>
                {logs.map((log) => {
                  const displayName = log.actorFullName || log.actorUsername || 'Hệ thống';
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer border-b border-vbs-border last:border-b-0 transition-colors hover:bg-[#F8FAFE]"
                    >
                      {/* Thời gian DD/MM/YYYY HH:mm:ss */}
                      <td className="py-3 pl-4 pr-2 font-medium text-vbs-text tabular-nums whitespace-nowrap text-[12px]">
                        {formatDateTimeVN(log.createdAt)}
                      </td>

                      {/* Người thực hiện */}
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            style={{ backgroundColor: getAvatarColor(log.actorUsername || displayName) }}
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                            aria-hidden="true"
                          >
                            {getInitialsVN(displayName)}
                          </span>
                          <div className="min-w-0">
                            <strong className="block truncate font-semibold text-vbs-text leading-snug max-w-[160px]">
                              {displayName}
                            </strong>
                            <small className="block truncate text-[11px] text-vbs-muted">
                              @{log.actorUsername}
                            </small>
                          </div>
                        </div>
                      </td>

                      {/* Đơn vị */}
                      <td className="px-3 py-3 text-[12px] text-vbs-text max-w-[170px]">
                        <span className="line-clamp-2">
                          {log.actorOrgName || 'Hệ thống VBS'}
                        </span>
                      </td>

                      {/* Danh mục */}
                      <td className="px-3 py-3 text-[12px] font-medium text-vbs-muted whitespace-nowrap">
                        {AUDIT_CATEGORY_LABELS_VN[log.category] ?? log.category}
                      </td>

                      {/* Hành động */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            ACTION_PILL_STYLES[log.action] ?? 'bg-brand-50 text-brand'
                          }`}
                        >
                          {AUDIT_ACTION_LABELS_VN[log.action] ?? log.action}
                        </span>
                      </td>

                      {/* Đối tượng */}
                      <td className="px-3 py-3 max-w-[230px]">
                        <strong className="block font-medium text-vbs-text leading-snug">
                          {log.targetLabel}
                        </strong>
                        <small className="block font-mono text-[11px] text-vbs-faint truncate">
                          {log.targetType} · {log.targetId}
                        </small>
                      </td>

                      {/* Địa chỉ IP */}
                      <td className="px-3 py-3 font-mono text-[12px] text-vbs-text whitespace-nowrap">
                        {log.ipAddress || '127.0.0.1'}
                      </td>

                      {/* Kết quả */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            log.outcome === 'SUCCESS'
                              ? 'bg-success-50 text-success'
                              : 'bg-danger-50 text-danger'
                          }`}
                        >
                          {AUDIT_OUTCOME_LABELS_VN[log.outcome] ?? log.outcome}
                        </span>
                      </td>

                      {/* Chi tiết (CHỈ XEM — TUYỆT ĐỐI KHÔNG CÓ NÚT SỬA / XÓA) */}
                      <td
                        className="py-3 pl-2 pr-4 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          title="Xem chi tiết JSON Diff & Mã băm SHA-256"
                          aria-label={`Xem chi tiết nhật ký ${log.targetLabel}`}
                          className="inline-grid h-8 w-8 place-items-center rounded-[7px] text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ) : null}
          </table>
        </div>

        {/* Trạng thái rỗng */}
        {!auditLogsQuery.isLoading && !auditLogsQuery.isError && logs.length === 0 ? (
          <AdminEmptyState
            title="Không có bản ghi nhật ký kiểm toán phù hợp"
            description="Không tìm thấy sự kiện nào khớp với bộ lọc hiện tại. Vui lòng điều chỉnh khoảng thời gian hoặc tiêu chí lọc."
            actionLabel={hasActiveFilters ? 'Đặt lại bộ lọc' : undefined}
            onAction={hasActiveFilters ? resetAllFilters : undefined}
          />
        ) : null}

        {/* Phân trang */}
        {!auditLogsQuery.isLoading && logs.length > 0 ? (
          <AdminPagination
            page={meta.page}
            limit={meta.limit}
            totalItems={meta.totalItems}
            totalPages={meta.totalPages}
            itemLabel="bản ghi kiểm toán"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        ) : null}
      </section>

      {/* Modal Chi tiết Bản ghi Kiểm toán (Chỉ đọc) */}
      <AuditLogDetailModal
        open={Boolean(selectedLog)}
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
}
