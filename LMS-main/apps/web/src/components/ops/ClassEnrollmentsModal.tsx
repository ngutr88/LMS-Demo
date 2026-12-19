'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ENROLLMENT_STATUSES,
  ENROLLMENT_STATUS_LABELS_VN,
  type ClassDto,
  type EnrollmentStatus,
  type ImportEnrollmentRowDto,
  type ImportEnrollmentsResponseDto,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  EnrollmentSourceLabel,
  EnrollmentStatusBadge,
  extractOpsError,
} from './OpsUi';

export interface ClassEnrollmentsModalProps {
  open: boolean;
  classItem: ClassDto | null;
  initialTab?: 'list' | 'import';
  onClose: () => void;
  onMutated?: () => void;
}

const CSV_TEMPLATE =
  'employeeCode,username,email,isMandatory,note\nTKV-HL-001,hv.an,an.nv@tkv.vn,true,Phân công đợt 1\nTKV-NB-012,hv.binh,binh.lt@tkv.vn,false,Tự nguyện';

function parsePastedIdentifiers(text: string): ImportEnrollmentRowDto[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: ImportEnrollmentRowDto[] = [];
  for (const line of lines) {
    // Skip header line if user pasted CSV header
    const lower = line.toLowerCase();
    if (lower.startsWith('employeecode') || lower.startsWith('username') || lower.startsWith('mã nhân viên')) {
      continue;
    }
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    if (parts.length >= 2) {
      const [col0, col1, col2, col3, col4] = parts;
      const row: ImportEnrollmentRowDto = {};
      if (col0) {
        if (col0.includes('@')) row.email = col0;
        else row.employeeCode = col0;
      }
      if (col1) {
        if (col1.includes('@')) row.email = col1;
        else row.username = col1;
      }
      if (col2 && col2.includes('@')) row.email = col2;
      if (col3) row.isMandatory = ['true', '1', 'có', 'yes', 'x'].includes(col3.toLowerCase());
      if (col4) row.note = col4;
      if (row.employeeCode || row.username || row.email) rows.push(row);
    } else {
      const token = parts[0];
      if (!token) continue;
      if (token.includes('@')) rows.push({ email: token });
      else if (/^tkv|^nv|^cb/i.test(token) || /\d{3,}/.test(token)) rows.push({ employeeCode: token });
      else rows.push({ username: token });
    }
  }
  return rows;
}

export function ClassEnrollmentsModal({
  open,
  classItem,
  initialTab = 'list',
  onClose,
  onMutated,
}: ClassEnrollmentsModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'list' | 'import'>(initialTab);
  const [statusFilter, setStatusFilter] = useState<EnrollmentStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejectReason, setRejectReason] = useState('');

  // Import state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [isMandatory, setIsMandatory] = useState(true);
  const [autoApprove, setAutoApprove] = useState(true);
  const [importResult, setImportResult] = useState<ImportEnrollmentsResponseDto | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setStatusFilter('');
    setSearchInput('');
    setSelectedIds([]);
    setRejectReason('');
    setSelectedFile(null);
    setPastedText('');
    setImportResult(null);
  }, [open, initialTab, classItem?.id]);

  const enrollmentsQuery = useQuery({
    queryKey: ['ops-class-enrollments', classItem?.id, statusFilter],
    queryFn: () =>
      apiClient.listClassEnrollments(classItem!.id, {
        page: 1,
        limit: 200,
        status: statusFilter || undefined,
      }),
    enabled: open && Boolean(classItem?.id),
  });

  const enrollments = useMemo(
    () => enrollmentsQuery.data?.data ?? [],
    [enrollmentsQuery.data?.data]
  );

  const filteredEnrollments = useMemo(() => {
    if (!searchInput.trim()) return enrollments;
    return enrollments.filter(
      (e) =>
        matchesSearchVN(e.learnerFullName, searchInput) ||
        matchesSearchVN(e.learnerEmployeeCode, searchInput) ||
        matchesSearchVN(e.learnerUsername, searchInput) ||
        matchesSearchVN(e.learnerEmail, searchInput) ||
        matchesSearchVN(e.learnerOrgName, searchInput)
    );
  }, [enrollments, searchInput]);

  const pendingEnrollments = useMemo(
    () => filteredEnrollments.filter((e) => e.status === 'PENDING_APPROVAL'),
    [filteredEnrollments]
  );

  const allPendingSelected =
    pendingEnrollments.length > 0 &&
    pendingEnrollments.every((e) => selectedIds.includes(e.id));

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingEnrollments.map((e) => e.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const approveMutation = useMutation({
    mutationFn: ({
      enrollmentIds,
      decision,
      reason,
    }: {
      enrollmentIds: string[];
      decision: 'APPROVE' | 'REJECT';
      reason?: string;
    }) =>
      apiClient.approveClassEnrollments(classItem!.id, {
        enrollmentIds,
        decision,
        reason: reason?.trim() || null,
      }),
    onSuccess: (res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-class-enrollments', classItem?.id] });
      void queryClient.invalidateQueries({ queryKey: ['ops-classes'] });
      setSelectedIds([]);
      setRejectReason('');
      onMutated?.();
      toast.success(
        vars.decision === 'APPROVE' ? 'Đã phê duyệt ghi danh' : 'Đã từ chối đăng ký',
        vars.decision === 'APPROVE'
          ? `Đã duyệt ${res.data.approvedCount} học viên${
              res.data.waitlistedCount ? ` (${res.data.waitlistedCount} vào danh sách chờ)` : ''
            }.`
          : `Đã từ chối ${res.data.rejectedCount} yêu cầu đăng ký.`
      );
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể xử lý phê duyệt đăng ký.');
      toast.error('Xử lý đăng ký thất bại', info.message);
    },
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!classItem) throw new Error('Chưa chọn lớp học.');
      if (selectedFile) {
        const text = await selectedFile.text();
        return apiClient.importClassEnrollments(classItem.id, {
          csvContent: text,
          fileName: selectedFile.name,
          isMandatory,
          autoApprove,
        });
      }
      const rows = parsePastedIdentifiers(pastedText);
      if (rows.length === 0) {
        throw new Error('Vui lòng chọn tệp CSV/Excel hoặc nhập danh sách mã nhân viên / email.');
      }
      return apiClient.importClassEnrollments(classItem.id, {
        rows,
        isMandatory,
        autoApprove,
      });
    },
    onSuccess: (res) => {
      setImportResult(res.data);
      void queryClient.invalidateQueries({ queryKey: ['ops-class-enrollments', classItem?.id] });
      void queryClient.invalidateQueries({ queryKey: ['ops-classes'] });
      onMutated?.();
      toast.success(
        'Hoàn tất nhập danh sách học viên',
        `Ghi danh: ${res.data.enrolledCount} · Chờ: ${res.data.waitlistedCount} · Lỗi: ${res.data.failedCount}`
      );
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể nhập danh sách học viên.');
      toast.error('Nhập danh sách thất bại', info.message);
    },
  });

  const downloadCsvTemplate = () => {
    const blob = new Blob([`\uFEFF${CSV_TEMPLATE}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mau-nhap-hoc-vien-${classItem?.code || 'lop-hoc'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!classItem) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Quản lý Học viên — ${classItem.code}`}
      description={`${classItem.name} · Sĩ số ${classItem.enrolledCount ?? 0}/${classItem.maxLearners}`}
      maxWidthClassName="max-w-4xl"
      footer={
        <button type="button" onClick={onClose} className="vbs-btn vbs-btn-secondary">
          Đóng
        </button>
      }
    >
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'list'
                  ? 'border-brand text-brand'
                  : 'border-transparent text-vbs-muted hover:text-vbs-text'
              }`}
            >
              <Users className="h-4 w-4" />
              Danh sách &amp; Duyệt đăng ký
              <Badge variant="neutral">{enrollments.length}</Badge>
            </button>

            <PermissionGate permission="CLASS_ENROLL">
              <button
                type="button"
                onClick={() => setActiveTab('import')}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                  activeTab === 'import'
                    ? 'border-brand text-brand'
                    : 'border-transparent text-vbs-muted hover:text-vbs-text'
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Nhập Excel / CSV học viên
              </button>
            </PermissionGate>
          </div>

          <div className="flex items-center gap-2 pb-1.5 text-[12px] text-vbs-muted">
            {classItem.pendingApprovalCount ? (
              <Badge variant="warning">{classItem.pendingApprovalCount} chờ duyệt</Badge>
            ) : null}
            {classItem.waitlistedCount ? (
              <Badge variant="accent">{classItem.waitlistedCount} danh sách chờ</Badge>
            ) : null}
          </div>
        </div>

        {activeTab === 'list' ? (
          <div className="space-y-3.5">
            {/* Filter bar */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm mã NV, họ tên, đơn vị..."
                  className="vbs-input h-9 pl-9 text-[13px]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as EnrollmentStatus | '');
                  setSelectedIds([]);
                }}
                className="vbs-input h-9 w-auto min-w-[180px] text-[13px]"
              >
                <option value="">Tất cả trạng thái ghi danh</option>
                {ENROLLMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {ENROLLMENT_STATUS_LABELS_VN[st]}
                  </option>
                ))}
              </select>
            </div>

            {/* Bulk Approval Bar — BẮT BUỘC bọc trong PermissionGate CLASS_ENROLL */}
            <PermissionGate permission="CLASS_ENROLL">
              {selectedIds.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-vbs-sm border border-brand/25 bg-brand-50/70 px-3.5 py-2.5">
                  <span className="text-[13px] font-semibold text-brand">
                    Đã chọn {formatNumberVN(selectedIds.length, 0)} yêu cầu chờ duyệt
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Lý do (nếu từ chối)..."
                      className="h-8 w-44 rounded-lg border border-vbs-borderStrong bg-white px-2.5 text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={approveMutation.isPending}
                      onClick={() =>
                        approveMutation.mutate({
                          enrollmentIds: selectedIds,
                          decision: 'APPROVE',
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success px-3 text-[12.5px] font-semibold text-white hover:brightness-95 disabled:opacity-60"
                    >
                      {approveMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Duyệt đăng ký ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      disabled={approveMutation.isPending}
                      onClick={() =>
                        approveMutation.mutate({
                          enrollmentIds: selectedIds,
                          decision: 'REJECT',
                          reason: rejectReason,
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-danger px-3 text-[12.5px] font-semibold text-white hover:brightness-95 disabled:opacity-60"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Từ chối
                    </button>
                  </div>
                </div>
              ) : null}
            </PermissionGate>

            {/* Table */}
            {enrollmentsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : filteredEnrollments.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="Chưa có học viên trong danh sách"
                description="Học viên tự đăng ký hoặc được CBQL nhập danh sách từ Excel/CSV sẽ hiển thị tại đây."
              />
            ) : (
              <div className="overflow-x-auto rounded-vbs-sm border border-vbs-border">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <PermissionGate permission="CLASS_ENROLL">
                        <th className="w-10 px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={allPendingSelected}
                            disabled={pendingEnrollments.length === 0}
                            onChange={toggleSelectAllPending}
                            aria-label="Chọn tất cả yêu cầu chờ duyệt"
                            className="h-3.5 w-3.5 accent-brand"
                          />
                        </th>
                      </PermissionGate>
                      <th className="px-3 py-2.5">Học viên</th>
                      <th className="px-3 py-2.5">Đơn vị / Chức danh</th>
                      <th className="px-3 py-2.5">Nguồn ghi danh</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5">Ngày ĐK</th>
                      <PermissionGate permission="CLASS_ENROLL">
                        <th className="px-3 py-2.5 text-right">Duyệt nhanh</th>
                      </PermissionGate>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border">
                    {filteredEnrollments.map((item) => {
                      const isPending = item.status === 'PENDING_APPROVAL';
                      const checked = selectedIds.includes(item.id);
                      return (
                        <tr key={item.id} className="hover:bg-brand-50/30">
                          <PermissionGate permission="CLASS_ENROLL">
                            <td className="px-3 py-2.5 text-center">
                              {isPending ? (
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelectRow(item.id)}
                                  className="h-3.5 w-3.5 accent-brand"
                                />
                              ) : null}
                            </td>
                          </PermissionGate>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-vbs-text">
                              {item.learnerFullName || item.learnerUsername || item.learnerId}
                            </div>
                            <div className="font-mono text-[11px] text-vbs-faint">
                              {item.learnerEmployeeCode || item.learnerEmail || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="text-vbs-text">{item.learnerOrgName || '—'}</div>
                            <div className="text-[11px] text-vbs-faint">
                              {item.learnerPositionName || ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <EnrollmentSourceLabel source={item.source} />
                            {item.isMandatory ? (
                              <span className="ml-1.5 rounded bg-danger-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-danger">
                                Bắt buộc
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5">
                            <EnrollmentStatusBadge status={item.status} />
                          </td>
                          <td className="vbs-tabular px-3 py-2.5 text-vbs-muted">
                            {formatDateVN(item.enrolledAt)}
                          </td>
                          <PermissionGate permission="CLASS_ENROLL">
                            <td className="px-3 py-2.5 text-right">
                              {isPending ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={approveMutation.isPending}
                                    onClick={() =>
                                      approveMutation.mutate({
                                        enrollmentIds: [item.id],
                                        decision: 'APPROVE',
                                      })
                                    }
                                    className="rounded-md bg-success-50 px-2 py-1 text-[11.5px] font-semibold text-success hover:bg-success hover:text-white"
                                  >
                                    Duyệt
                                  </button>
                                  <button
                                    type="button"
                                    disabled={approveMutation.isPending}
                                    onClick={() =>
                                      approveMutation.mutate({
                                        enrollmentIds: [item.id],
                                        decision: 'REJECT',
                                      })
                                    }
                                    className="rounded-md bg-danger-50 px-2 py-1 text-[11.5px] font-semibold text-danger hover:bg-danger hover:text-white"
                                  >
                                    Từ chối
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11.5px] text-vbs-faint">—</span>
                              )}
                            </td>
                          </PermissionGate>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <PermissionGate permission="CLASS_ENROLL">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-vbs-sm border border-brand/20 bg-brand-50/40 px-4 py-3 text-[12.5px]">
                <div className="text-vbs-text">
                  Tải tệp mẫu CSV (UTF-8) hoặc dán trực tiếp danh sách{' '}
                  <strong>Mã nhân viên / Tên đăng nhập / Email</strong> (mỗi dòng 1 học viên).
                </div>
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-brand hover:bg-brand hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải tệp mẫu CSV
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                    Cách 1: Chọn tệp CSV / Excel (.csv)
                  </label>
                  <div className="rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 p-4 text-center">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.txt"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                    <FileSpreadsheet className="mx-auto mb-2 h-6 w-6 text-brand" />
                    {selectedFile ? (
                      <div className="text-[13px] font-semibold text-vbs-text">
                        {selectedFile.name}{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="ml-1 text-[12px] text-danger hover:underline"
                        >
                          (Xóa)
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[13px] font-semibold text-brand hover:underline"
                      >
                        Chọn tệp CSV từ máy tính
                      </button>
                    )}
                    <p className="mt-1 text-[11.5px] text-vbs-faint">
                      Cột chuẩn: employeeCode, username, email, isMandatory, note
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                    Cách 2: Dán danh sách học viên trực tiếp
                  </label>
                  <textarea
                    rows={4}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={'TKV-HL-001\nhv.binh\ncanbo@tkv.vn'}
                    className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 font-mono text-[12.5px] text-vbs-text focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-vbs-text">
                    <input
                      type="checkbox"
                      checked={isMandatory}
                      onChange={(e) => setIsMandatory(e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    Gán nhãn học viên bắt buộc
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-vbs-text">
                    <input
                      type="checkbox"
                      checked={autoApprove}
                      onChange={(e) => setAutoApprove(e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    Tự động phê duyệt ghi danh
                  </label>
                </div>

                <button
                  type="button"
                  disabled={importMutation.isPending || (!selectedFile && !pastedText.trim())}
                  onClick={() => importMutation.mutate()}
                  className="vbs-btn vbs-btn-primary"
                >
                  {importMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Thực hiện nhập học viên
                </button>
              </div>

              {importResult ? (
                <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-vbs-text">
                    <CheckCircle2 className="h-4 w-4 text-success" />
                    Kết quả xử lý ({importResult.totalRows} dòng):
                    <Badge variant="success">Ghi danh: {importResult.enrolledCount}</Badge>
                    <Badge variant="accent">Waitlist: {importResult.waitlistedCount}</Badge>
                    <Badge variant="neutral">Bỏ qua: {importResult.skippedCount}</Badge>
                    <Badge variant="danger">Lỗi: {importResult.failedCount}</Badge>
                  </div>
                  {importResult.errors.length > 0 ? (
                    <div className="max-h-36 overflow-y-auto rounded-lg border border-danger/25 bg-danger-50/60 p-2.5 text-[12px] text-danger">
                      {importResult.errors.map((errItem, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 py-0.5">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Dòng {errItem.row}
                            {errItem.identifier ? ` (${errItem.identifier})` : ''}: {errItem.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </PermissionGate>
        )}
      </div>
    </Modal>
  );
}
