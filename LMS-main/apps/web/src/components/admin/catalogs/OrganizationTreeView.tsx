'use client';

import React, { useMemo, useState } from 'react';
import {
  Building,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Factory,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import type { CatalogItemDto, OrganizationTreeNodeDto, SyncSource } from '@lms/shared-types';
import { formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { AdminEmptyState } from '../AdminUi';

interface OrganizationTreeViewProps {
  tree: OrganizationTreeNodeDto[];
  loading: boolean;
  onAddChildOrg: (parentNode: OrganizationTreeNodeDto | null) => void;
  onEditOrg: (item: CatalogItemDto) => void;
}

function SyncSourceBadge({ source }: { source: SyncSource }) {
  if (source === 'HR_TKV') {
    return (
      <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand">
        HR-TKV
      </span>
    );
  }
  if (source === 'IMPORT') {
    return (
      <span className="inline-flex items-center rounded-full bg-info-50 px-2.5 py-0.5 text-[11px] font-semibold text-info">
        Nhập CSV
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#B4791A]">
      Nhập tay
    </span>
  );
}

function filterOrgTree(
  nodes: OrganizationTreeNodeDto[],
  query: string,
  sourceFilter: SyncSource | ''
): OrganizationTreeNodeDto[] {
  const result: OrganizationTreeNodeDto[] = [];
  for (const node of nodes) {
    const filteredChildren = filterOrgTree(node.children ?? [], query, sourceFilter);
    const matchesText =
      !query ||
      matchesSearchVN(`${node.code} ${node.name} ${node.materializedPath}`, query);
    const matchesSource = !sourceFilter || node.syncSource === sourceFilter;

    if ((matchesText && matchesSource) || filteredChildren.length > 0) {
      result.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return result;
}

function collectAllOrgIds(nodes: OrganizationTreeNodeDto[]): string[] {
  const ids: string[] = [];
  const walk = (list: OrganizationTreeNodeDto[]) => {
    for (const item of list) {
      ids.push(item.id);
      if (item.children?.length) walk(item.children);
    }
  };
  walk(nodes);
  return ids;
}

export function OrganizationTreeView({
  tree,
  loading,
  onAddChildOrg,
  onEditOrg,
}: OrganizationTreeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SyncSource | ''>('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const filteredTree = useMemo(
    () => filterOrgTree(tree, searchQuery, sourceFilter),
    [tree, searchQuery, sourceFilter]
  );

  const toggleNode = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setCollapsedIds(new Set());
  };

  const collapseLevel2Plus = () => {
    const toCollapse: string[] = [];
    const walk = (nodes: OrganizationTreeNodeDto[]) => {
      for (const n of nodes) {
        if (n.level >= 2 && n.children && n.children.length > 0) {
          toCollapse.push(n.id);
        }
        if (n.children?.length) walk(n.children);
      }
    };
    walk(tree);
    setCollapsedIds(new Set(toCollapse));
  };

  const allVisibleCount = useMemo(
    () => collectAllOrgIds(filteredTree).length,
    [filteredTree]
  );

  const renderTreeRows = (nodes: OrganizationTreeNodeDto[], depth = 0): React.ReactNode[] => {
    const rows: React.ReactNode[] = [];
    for (const node of nodes) {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded = Boolean(searchQuery.trim()) || !collapsedIds.has(node.id);
      const LevelIcon =
        node.level <= 1 ? Building2 : node.level === 2 ? Factory : Building;

      const levelLabel =
        node.level <= 1
          ? 'Cấp 1 · Tập đoàn'
          : node.level === 2
            ? 'Cấp 2 · Đơn vị / Trường'
            : `Cấp ${node.level} · Phòng / Công trường`;

      rows.push(
        <tr
          key={node.id}
          className="border-b border-vbs-border last:border-b-0 transition-colors hover:bg-[#F8FAFE]"
        >
          {/* Tên đơn vị phân cấp */}
          <td className="py-3 pl-4 pr-3">
            <div
              className="flex items-center gap-2"
              style={{ paddingLeft: `${depth * 24}px` }}
            >
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => toggleNode(node.id)}
                  aria-label={isExpanded ? `Thu gọn ${node.name}` : `Mở rộng ${node.name}`}
                  aria-expanded={isExpanded}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
              ) : (
                <span className="inline-block h-6 w-6 shrink-0 text-center text-vbs-faint">
                  └
                </span>
              )}

              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${
                  node.level <= 1
                    ? 'bg-brand text-white'
                    : node.level === 2
                      ? 'bg-brand-50 text-brand'
                      : 'bg-vbs-surface2 text-vbs-muted border border-vbs-border'
                }`}
                aria-hidden="true"
              >
                <LevelIcon className="h-3.5 w-3.5" />
              </span>

              <div className="min-w-0">
                <span
                  className={`block leading-snug ${
                    node.level <= 1
                      ? 'font-bold text-vbs-text text-[13.5px]'
                      : node.level === 2
                        ? 'font-semibold text-vbs-text text-[13px]'
                        : 'font-medium text-vbs-text text-[12.5px]'
                  }`}
                >
                  {node.name}
                </span>
                {typeof node.memberCount === 'number' ? (
                  <small className="inline-flex items-center gap-1 text-[11px] text-vbs-faint tabular-nums">
                    <Users className="h-3 w-3" />
                    {formatNumberVN(node.memberCount, 0)} nhân sự
                  </small>
                ) : null}
              </div>
            </div>
          </td>

          {/* Mã đơn vị */}
          <td className="px-3 py-3">
            <span className="inline-block rounded bg-vbs-surface2 px-2 py-0.5 font-mono text-[12px] font-bold text-brand border border-vbs-border">
              {node.code}
            </span>
          </td>

          {/* Đường dẫn cây materialized_path */}
          <td className="px-3 py-3">
            <code className="inline-block rounded bg-[#F1F5FB] px-2 py-0.5 font-mono text-[12px] text-brand-700">
              {node.materializedPath}
            </code>
          </td>

          {/* Cấp tổ chức */}
          <td className="px-3 py-3 text-[12px] text-vbs-muted whitespace-nowrap">
            {levelLabel}
          </td>

          {/* Nguồn dữ liệu */}
          <td className="px-3 py-3 whitespace-nowrap">
            <SyncSourceBadge source={node.syncSource} />
          </td>

          {/* Thao tác: Thêm đơn vị cấp dưới + Sửa */}
          <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onAddChildOrg(node)}
                title={`Thêm đơn vị trực thuộc ${node.name}`}
                className="inline-flex h-8 items-center gap-1 rounded-vbs-sm border border-brand/25 bg-brand-50 px-2.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm cấp dưới
              </button>
              <button
                type="button"
                onClick={() =>
                  onEditOrg({
                    id: node.id,
                    type: 'organizations',
                    code: node.code,
                    name: node.name,
                    parentId: node.parentId,
                    materializedPath: node.materializedPath,
                    level: node.level,
                    syncSource: node.syncSource,
                    status: 'ACTIVE',
                  })
                }
                title={`Chỉnh sửa ${node.name}`}
                aria-label={`Chỉnh sửa ${node.name}`}
                className="grid h-8 w-8 place-items-center rounded-[7px] text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          </td>
        </tr>
      );

      if (hasChildren && isExpanded) {
        rows.push(...renderTreeRows(node.children, depth + 1));
      }
    }
    return rows;
  };

  return (
    <div>
      {/* Thanh tìm kiếm & điều khiển cây tổ chức */}
      <div className="flex flex-col gap-2.5 border-b border-vbs-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="flex h-10 min-w-[240px] flex-1 max-w-md items-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
            <Search className="h-4 w-4 shrink-0 text-vbs-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đơn vị theo tên, mã (HL, NB...) hoặc đường dẫn (/TKV/HL/)..."
              aria-label="Tìm kiếm trong cây tổ chức TKV"
              className="w-full min-w-0 bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint outline-none"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SyncSource | '')}
            aria-label="Lọc theo nguồn đồng bộ"
            className="h-10 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] font-medium text-vbs-text outline-none focus:border-brand"
          >
            <option value="">Nguồn: Tất cả</option>
            <option value="HR_TKV">Đồng bộ HR-TKV</option>
            <option value="MANUAL">Nhập thủ công</option>
            <option value="IMPORT">Nhập Excel / CSV</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-vbs-muted tabular-nums">
            Hiển thị <strong className="text-vbs-text">{formatNumberVN(allVisibleCount, 0)}</strong> đơn vị
          </span>
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            Mở rộng hết
          </button>
          <button
            type="button"
            onClick={collapseLevel2Plus}
            className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            Thu gọn phòng ban
          </button>
        </div>
      </div>

      {/* Bảng cây đơn vị */}
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[880px] border-collapse text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-vbs-border bg-[#F6F8FC] text-[12px] font-semibold text-vbs-text">
              <th className="py-3 pl-4 pr-3">Cấu trúc cây đơn vị tổ chức</th>
              <th className="px-3 py-3">Mã đơn vị</th>
              <th className="px-3 py-3">Đường dẫn Data Scope (materialized_path)</th>
              <th className="px-3 py-3">Phân cấp</th>
              <th className="px-3 py-3">Nguồn dữ liệu</th>
              <th className="py-3 pl-2 pr-4 text-right">Thao tác</th>
            </tr>
          </thead>

          {loading ? (
            <tbody>
              {Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-b border-vbs-border">
                  <td className="py-3.5 pl-4 pr-3">
                    <div
                      className="h-4 animate-pulse rounded bg-vbs-border"
                      style={{ width: `${180 + (i % 3) * 40}px`, marginLeft: `${(i % 3) * 20}px` }}
                    />
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="h-4 w-14 animate-pulse rounded bg-vbs-border" />
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="h-4 w-28 animate-pulse rounded bg-vbs-border" />
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="h-4 w-24 animate-pulse rounded bg-vbs-border" />
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="h-4 w-16 animate-pulse rounded bg-vbs-border" />
                  </td>
                  <td className="py-3.5 pl-2 pr-4 text-right">
                    <div className="ml-auto h-4 w-24 animate-pulse rounded bg-vbs-border" />
                  </td>
                </tr>
              ))}
            </tbody>
          ) : filteredTree.length > 0 ? (
            <tbody>{renderTreeRows(filteredTree, 0)}</tbody>
          ) : null}
        </table>
      </div>

      {!loading && filteredTree.length === 0 ? (
        <AdminEmptyState
          title="Không tìm thấy đơn vị phù hợp"
          description="Không có đơn vị thành viên hay phòng ban/công trường nào khớp với từ khóa tìm kiếm."
          actionLabel="Đặt lại tìm kiếm"
          onAction={() => {
            setSearchQuery('');
            setSourceFilter('');
          }}
        />
      ) : null}
    </div>
  );
}
