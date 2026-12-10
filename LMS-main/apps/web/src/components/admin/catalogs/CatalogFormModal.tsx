'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, FolderTree, Loader2 } from 'lucide-react';
import {
  CATALOG_TYPE_LABELS_VN,
  normalizeMaterializedPath,
  type CatalogItemDto,
  type CatalogType,
  type OrganizationTreeNodeDto,
  type SyncSource,
  type UpsertCatalogItemDto,
} from '@lms/shared-types';
import {
  AdminModal,
  extractErrorMessage,
  flattenOrganizationTree,
} from '../AdminUi';

interface CatalogFormModalProps {
  open: boolean;
  catalogType: CatalogType;
  editingItem: CatalogItemDto | null;
  defaultParentOrgId?: string | null;
  orgTree: OrganizationTreeNodeDto[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (type: CatalogType, payload: UpsertCatalogItemDto) => Promise<void>;
}

const TOPIC_CATEGORIES = [
  'An toàn & kỹ thuật mỏ',
  'Quản trị & kinh doanh',
  'Kỹ năng mềm & lãnh đạo',
  'Chính trị & văn hóa doanh nghiệp TKV',
  'Chuyển đổi số & CNTT',
];

const POSITION_GROUPS = [
  'Kỹ thuật & Sản xuất mỏ',
  'Cán bộ Quản lý & Điều hành',
  'Đào tạo & Chuyên môn nghiệp vụ',
  'Cơ điện - Vận tải - An toàn',
];

const COST_CATEGORIES = [
  'Chi phí giảng viên (INSTRUCTOR)',
  'Học liệu & thiết bị thực hành (MATERIAL_EQUIP)',
  'Địa điểm, lưu trú & chi phí khác (VENUE_OTHER)',
];

export function CatalogFormModal({
  open,
  catalogType,
  editingItem,
  defaultParentOrgId,
  orgTree,
  submitting,
  onClose,
  onSubmit,
}: CatalogFormModalProps) {
  const flatOrgs = useMemo(() => flattenOrganizationTree(orgTree), [orgTree]);
  const isEdit = Boolean(editingItem?.id);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [categoryOrGroup, setCategoryOrGroup] = useState('');
  const [description, setDescription] = useState('');
  const [syncSource, setSyncSource] = useState<SyncSource>('MANUAL');
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT' | 'INACTIVE'>('ACTIVE');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (editingItem) {
      setCode(editingItem.code ?? '');
      setName(editingItem.name ?? '');
      setParentId(editingItem.parentId ?? '');
      setCategoryOrGroup(editingItem.category ?? editingItem.groupName ?? '');
      setDescription(editingItem.description ?? '');
      setSyncSource(editingItem.syncSource ?? 'MANUAL');
      setStatus(editingItem.status ?? 'ACTIVE');
    } else {
      setCode('');
      setName('');
      const fallbackParent =
        defaultParentOrgId ??
        flatOrgs.find((o) => o.code === 'TKV')?.id ??
        flatOrgs[0]?.id ??
        '';
      setParentId(catalogType === 'organizations' ? fallbackParent : '');
      setCategoryOrGroup(
        catalogType === 'topics'
          ? TOPIC_CATEGORIES[0]
          : catalogType === 'positions'
            ? POSITION_GROUPS[0]
            : catalogType === 'cost-types'
              ? COST_CATEGORIES[0]
              : ''
      );
      setDescription('');
      setSyncSource('MANUAL');
      setStatus('ACTIVE');
    }
  }, [open, editingItem, defaultParentOrgId, catalogType, flatOrgs]);

  const previewMaterializedPath = useMemo(() => {
    if (catalogType !== 'organizations') return '';
    const cleanCode = (code.trim() || 'MA_MOI').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!parentId) {
      return normalizeMaterializedPath(`/${cleanCode}/`);
    }
    const parentOrg = flatOrgs.find((o) => o.id === parentId);
    const base = parentOrg ? normalizeMaterializedPath(parentOrg.materializedPath) : '/';
    return normalizeMaterializedPath(`${base}${cleanCode}/`);
  }, [catalogType, code, parentId, flatOrgs]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();

    if (!trimmedCode) {
      setFormError('Vui lòng nhập mã danh mục.');
      return;
    }
    if (trimmedName.length < 2) {
      setFormError('Tên danh mục phải có ít nhất 2 ký tự.');
      return;
    }

    const payload: UpsertCatalogItemDto = {
      id: editingItem?.id,
      code: trimmedCode,
      name: trimmedName,
      parentId:
        catalogType === 'organizations' ? (parentId ? parentId : null) : undefined,
      category:
        catalogType === 'topics' || catalogType === 'cost-types'
          ? categoryOrGroup.trim() || null
          : undefined,
      groupName:
        catalogType === 'positions' ? categoryOrGroup.trim() || null : undefined,
      description: description.trim() || null,
      syncSource,
      status,
    };

    try {
      await onSubmit(catalogType, payload);
    } catch (err) {
      const info = extractErrorMessage(err, 'Không thể lưu mục danh mục.');
      setFormError(info.message);
    }
  };

  return (
    <AdminModal
      open={open}
      title={
        isEdit
          ? `Cập nhật: ${CATALOG_TYPE_LABELS_VN[catalogType]}`
          : `Thêm mới: ${CATALOG_TYPE_LABELS_VN[catalogType]}`
      }
      subtitle="Dữ liệu danh mục dùng chung trên toàn hệ thống E-Learning VBS (TKV)"
      maxWidthClass="max-w-lg"
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-4 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            form="vbs-catalog-form"
            disabled={submitting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {isEdit ? 'Lưu cập nhật' : 'Thêm vào danh mục'}
          </button>
        </>
      }
    >
      <form id="vbs-catalog-form" onSubmit={handleFormSubmit} className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/35 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}

        {catalogType === 'organizations' ? (
          <div>
            <label
              htmlFor="cat-parent-org"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Đơn vị cấp trên trực tiếp
            </label>
            <select
              id="cat-parent-org"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            >
              <option value="">-- Cấp 1 (Đơn vị gốc Tập đoàn) --</option>
              {flatOrgs
                .filter((o) => o.id !== editingItem?.id)
                .map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.indentLabel} [{org.materializedPath}]
                  </option>
                ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="cat-code"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Mã định danh <span className="text-danger">*</span>
            </label>
            <input
              id="cat-code"
              type="text"
              required
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={
                catalogType === 'organizations'
                  ? 'VD: KT2'
                  : catalogType === 'positions'
                    ? 'VD: KS_ATLD'
                    : catalogType === 'topics'
                      ? 'VD: ATLD_HL'
                      : 'VD: CP_GV_NB'
              }
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 font-mono text-[13px] text-vbs-text uppercase outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="cat-name"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Tên hiển thị tiếng Việt <span className="text-danger">*</span>
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                catalogType === 'organizations'
                  ? 'Ví dụ: Công trường Khai thác 2 — Than Hà Lầm'
                  : catalogType === 'positions'
                    ? 'Ví dụ: Kỹ sư An toàn & Thông gió mỏ'
                    : catalogType === 'topics'
                      ? 'Ví dụ: Huấn luyện An toàn lao động hầm lò Nhóm 2'
                      : 'Ví dụ: Thù lao giảng viên thỉnh giảng thực địa'
              }
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
        </div>

        {catalogType === 'organizations' ? (
          <div className="flex items-center gap-2.5 rounded-vbs-sm border border-brand/20 bg-brand-50 px-3.5 py-2.5 text-[12.5px] text-brand-700">
            <FolderTree className="h-4 w-4 shrink-0 text-brand" />
            <div className="min-w-0">
              <span>Đường dẫn cây phân quyền (<code>materialized_path</code>): </span>
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] font-bold text-brand">
                {previewMaterializedPath}
              </code>
            </div>
          </div>
        ) : (
          <div>
            <label
              htmlFor="cat-group"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              {catalogType === 'positions'
                ? 'Nhóm chức danh chuyên môn'
                : catalogType === 'topics'
                  ? 'Phân nhóm chương trình đào tạo'
                  : 'Nhóm khoản mục chi phí'}
            </label>
            <input
              id="cat-group"
              list={`datalist-${catalogType}`}
              value={categoryOrGroup}
              onChange={(e) => setCategoryOrGroup(e.target.value)}
              placeholder="Chọn hoặc nhập tên phân nhóm"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <datalist id={`datalist-${catalogType}`}>
              {(catalogType === 'positions'
                ? POSITION_GROUPS
                : catalogType === 'topics'
                  ? TOPIC_CATEGORIES
                  : COST_CATEGORIES
              ).map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="cat-source"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Nguồn dữ liệu
            </label>
            <select
              id="cat-source"
              value={syncSource}
              onChange={(e) => setSyncSource(e.target.value as SyncSource)}
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            >
              <option value="MANUAL">Nhập thủ công (Nhập tay)</option>
              <option value="HR_TKV">Đồng bộ HR-TKV</option>
              <option value="IMPORT">Nhập Excel / CSV</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cat-status"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Trạng thái sử dụng
            </label>
            <select
              id="cat-status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'ACTIVE' | 'DRAFT' | 'INACTIVE')
              }
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            >
              <option value="ACTIVE">Đang sử dụng</option>
              <option value="DRAFT">Bản nháp</option>
              <option value="INACTIVE">Ngừng sử dụng</option>
            </select>
          </div>
        </div>

        {catalogType !== 'organizations' ? (
          <div>
            <label
              htmlFor="cat-desc"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Mô tả / Ghi chú nghiệp vụ
            </label>
            <textarea
              id="cat-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú phạm vi áp dụng trong đào tạo & sát hạch VBS..."
              className="w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface p-2.5 text-[13px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>
        ) : null}
      </form>
    </AdminModal>
  );
}
