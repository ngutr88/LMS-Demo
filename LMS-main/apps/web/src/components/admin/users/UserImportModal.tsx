'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from 'lucide-react';
import type {
  AuthSource,
  ImportUserRowDto,
  ImportUsersRequestDto,
  ImportUsersResultDto,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { AdminModal, extractErrorMessage } from '../AdminUi';

interface UserImportModalProps {
  open: boolean;
  importing: boolean;
  onClose: () => void;
  onImport: (payload: ImportUsersRequestDto) => Promise<ImportUsersResultDto>;
}

const SAMPLE_CSV_CONTENT = [
  'employeeCode,username,fullName,email,phone,orgCode,positionCode,roles,authSource,password',
  'TKV-20901,hung.nv@halamcoal.com.vn,Nguyễn Văn Hùng,hung.nv@halamcoal.com.vn,0912345901,HL,KS_KT,HV,LOCAL,Vbs@2026#Safe',
  'EXT-20902,minh.pt@partner-safety.vn,Phạm Tuấn Minh,minh.pt@partner-safety.vn,0987654321,VBS,GV_TG,GV,LOCAL,Vbs@2026#Safe',
].join('\r\n');

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

function parseCsvToImportRows(rawText: string): ImportUserRowDto[] {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const colIndex = (candidates: string[]) =>
    headers.findIndex((h) => candidates.includes(h));

  const idxEmp = colIndex(['employeecode', 'employee_code', 'ma_nv', 'manv']);
  const idxUser = colIndex(['username', 'ten_dang_nhap', 'tai_khoan']);
  const idxName = colIndex(['fullname', 'full_name', 'ho_ten', 'hoten']);
  const idxEmail = colIndex(['email']);
  const idxPhone = colIndex(['phone', 'sdt', 'so_dien_thoai']);
  const idxOrg = colIndex(['orgcode', 'org_code', 'ma_don_vi', 'don_vi']);
  const idxPos = colIndex(['positioncode', 'position_code', 'ma_chuc_danh']);
  const idxRoles = colIndex(['roles', 'role', 'vai_tro']);
  const idxAuth = colIndex(['authsource', 'auth_source', 'nguon']);
  const idxPass = colIndex(['password', 'mat_khau']);

  const rows: ImportUserRowDto[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const getVal = (idx: number) => (idx >= 0 ? cols[idx] ?? '' : '');
    const authRaw = getVal(idxAuth).toUpperCase();
    const authSource: AuthSource | undefined =
      authRaw === 'AD_DOMAIN' || authRaw === 'LOCAL' ? authRaw : undefined;

    rows.push({
      employeeCode: getVal(idxEmp) || null,
      username: getVal(idxUser) || getVal(idxEmail),
      fullName: getVal(idxName),
      email: getVal(idxEmail) || null,
      phone: getVal(idxPhone) || null,
      orgCode: getVal(idxOrg) || undefined,
      positionCode: getVal(idxPos) || null,
      roles: getVal(idxRoles) || 'HV',
      authSource,
      password: getVal(idxPass) || undefined,
    });
  }
  return rows;
}

export function UserImportModal({
  open,
  importing,
  onClose,
  onImport,
}: UserImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [csvText, setCsvText] = useState<string>('');
  const [fileBase64, setFileBase64] = useState<string>('');
  const [previewRowsCount, setPreviewRowsCount] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ImportUsersResultDto | null>(null);

  const resetState = () => {
    setFileName('');
    setCsvText('');
    setFileBase64('');
    setPreviewRowsCount(0);
    setErrorMsg(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([`\uFEFF${SAMPLE_CSV_CONTENT}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mau-nhap-nguoi-dung-vbs-tkv.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    setFileName(file.name);

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
      const text = await file.text();
      setCsvText(text);
      setFileBase64('');
      const parsed = parseCsvToImportRows(text);
      setPreviewRowsCount(parsed.length);
    } else {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      setFileBase64(window.btoa(binary));
      setCsvText('');
      setPreviewRowsCount(0);
    }
  };

  const handleSubmitImport = async () => {
    setErrorMsg(null);
    if (!csvText.trim() && !fileBase64) {
      setErrorMsg('Vui lòng chọn tệp CSV / Excel hoặc dán dữ liệu CSV trước khi nhập.');
      return;
    }

    try {
      const parsedRows = csvText.trim() ? parseCsvToImportRows(csvText) : undefined;
      const payload: ImportUsersRequestDto = {
        fileName: fileName || 'import-users.csv',
        csvContent: csvText.trim() || undefined,
        rows: parsedRows && parsedRows.length > 0 ? parsedRows : undefined,
        fileBase64: fileBase64 || undefined,
      };
      const importRes = await onImport(payload);
      setResult(importRes);
    } catch (err) {
      const info = extractErrorMessage(err, 'Nhập danh sách người dùng thất bại.');
      setErrorMsg(info.message);
    }
  };

  return (
    <AdminModal
      open={open}
      title="Nhập người dùng hàng loạt từ Excel / CSV"
      subtitle="Hỗ trợ tệp .CSV (UTF-8) và .XLSX · Tự động kích hoạt MFA cho tài khoản cục bộ ngoài miền AD"
      maxWidthClass="max-w-xl"
      onClose={() => {
        if (!importing) {
          resetState();
          onClose();
        }
      }}
      footer={
        <>
          <button
            type="button"
            disabled={importing}
            onClick={() => {
              resetState();
              onClose();
            }}
            className="inline-flex h-10 items-center justify-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-4 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={importing || (!csvText.trim() && !fileBase64)}
            onClick={handleSubmitImport}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-4 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Kiểm tra &amp; Nhập dữ liệu
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Khu vực kéo thả / chọn tệp */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files?.[0];
            void handleFilePicked(dropped);
          }}
          className="rounded-vbs border-2 border-dashed border-vbs-borderStrong bg-vbs-surface2 p-5 text-center transition-colors hover:border-brand"
        >
          <FileSpreadsheet className="mx-auto mb-2.5 h-9 w-9 text-brand" />
          <p className="text-[13.5px] font-semibold text-vbs-text">
            {fileName
              ? `Đã chọn tệp: ${fileName}${
                  previewRowsCount > 0 ? ` (${formatNumberVN(previewRowsCount, 0)} dòng)` : ''
                }`
              : 'Kéo thả tệp CSV / Excel (.csv, .xlsx) vào đây hoặc chọn từ máy tính'}
          </p>
          <p className="mt-1 text-[12px] text-vbs-muted">
            Cột chuẩn: <code>employeeCode, username, fullName, email, phone, orgCode, positionCode, roles, authSource, password</code>
          </p>
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-brand bg-vbs-surface px-3.5 text-[12.5px] font-semibold text-brand transition-colors hover:bg-brand-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Chọn tệp từ máy
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[12.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
            >
              <Download className="h-3.5 w-3.5" />
              Tải file mẫu CSV chuẩn UTF-8
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.txt"
            hidden
            onChange={(e) => {
              void handleFilePicked(e.target.files?.[0]);
            }}
          />
        </div>

        {/* Khung xem trước / chỉnh sửa nhanh dữ liệu CSV */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
            <label htmlFor="csv-quick-paste" className="font-semibold text-vbs-text">
              Nội dung CSV (có thể dán trực tiếp hoặc nạp dữ liệu mẫu để kiểm thử)
            </label>
            <button
              type="button"
              onClick={() => {
                setFileName('mau-nhap-nguoi-dung-vbs-tkv.csv');
                setFileBase64('');
                setCsvText(SAMPLE_CSV_CONTENT);
                setPreviewRowsCount(parseCsvToImportRows(SAMPLE_CSV_CONTENT).length);
                setResult(null);
              }}
              className="font-semibold text-brand hover:underline"
            >
              Điền dữ liệu mẫu
            </button>
          </div>
          <textarea
            id="csv-quick-paste"
            rows={4}
            value={csvText}
            onChange={(e) => {
              const val = e.target.value;
              setCsvText(val);
              setPreviewRowsCount(parseCsvToImportRows(val).length);
            }}
            placeholder="employeeCode,username,fullName,email,phone,orgCode,positionCode,roles,authSource,password"
            className="w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface p-2.5 font-mono text-[12px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/35 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {/* Báo cáo kết quả nhập từng dòng */}
        {result ? (
          <div className="space-y-3 rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-vbs-text">
              <CheckCircle2 className="h-4 w-4 text-success" />
              Báo cáo kết quả xử lý tệp nhập
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface p-2.5 text-center">
                <span className="block text-[11.5px] text-vbs-muted">Tổng số dòng</span>
                <strong className="text-[18px] font-bold text-vbs-text tabular-nums">
                  {formatNumberVN(result.totalRows, 0)}
                </strong>
              </div>
              <div className="rounded-vbs-sm border border-success/30 bg-success-50 p-2.5 text-center">
                <span className="block text-[11.5px] text-success">Tạo mới</span>
                <strong className="text-[18px] font-bold text-success tabular-nums">
                  {formatNumberVN(result.createdCount, 0)}
                </strong>
              </div>
              <div className="rounded-vbs-sm border border-brand/25 bg-brand-50 p-2.5 text-center">
                <span className="block text-[11.5px] text-brand">Cập nhật</span>
                <strong className="text-[18px] font-bold text-brand tabular-nums">
                  {formatNumberVN(result.updatedCount, 0)}
                </strong>
              </div>
              <div className="rounded-vbs-sm border border-danger/30 bg-danger-50 p-2.5 text-center">
                <span className="block text-[11.5px] text-danger">Dòng lỗi</span>
                <strong className="text-[18px] font-bold text-danger tabular-nums">
                  {formatNumberVN(result.failedCount, 0)}
                </strong>
              </div>
            </div>

            {result.errors && result.errors.length > 0 ? (
              <div className="max-h-44 overflow-y-auto rounded-vbs-sm border border-danger/25 bg-vbs-surface">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead className="bg-danger-50 text-danger">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Dòng</th>
                      <th className="px-3 py-2 font-semibold">Tài khoản</th>
                      <th className="px-3 py-2 font-semibold">Chi tiết lỗi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((errItem, idx) => (
                      <tr key={idx} className="border-t border-vbs-border">
                        <td className="px-3 py-1.5 font-mono tabular-nums">#{errItem.row}</td>
                        <td className="px-3 py-1.5 font-medium">{errItem.username || '—'}</td>
                        <td className="px-3 py-1.5 text-danger">{errItem.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[12.5px] font-medium text-success">
                Toàn bộ dữ liệu hợp lệ và đã được ghi nhận vào hệ thống kèm Audit Log.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
