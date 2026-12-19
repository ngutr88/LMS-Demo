'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FileText,
  Film,
  Loader2,
  Presentation,
  Package,
  UploadCloud,
  X,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  MATERIAL_TYPES,
  MATERIAL_TYPE_LABELS_VN,
  type MaterialDto,
  type MaterialType,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { extractOpsError, formatFileSizeVN } from './OpsUi';

const UNSAFE_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'msi',
  'dll',
  'com',
  'scr',
  'vbs',
  'js',
  'php',
  'jsp',
  'asp',
  'aspx',
]);

const MATERIAL_FILE_RULES: Record<
  MaterialType,
  { accept: string; extensions: string[]; maxBytes: number; hint: string }
> = {
  VIDEO_HLS: {
    accept: '.mp4,.mov,.mkv,.webm',
    extensions: ['mp4', 'mov', 'mkv', 'webm'],
    maxBytes: 2 * 1024 * 1024 * 1024, // 2 GB
    hint: 'MP4, MOV, MKV, WebM · Tối đa 2 GB (tự động băm luồng HLS)',
  },
  SCORM_12: {
    accept: '.zip',
    extensions: ['zip'],
    maxBytes: 500 * 1024 * 1024, // 500 MB
    hint: 'Gói .ZIP chứa imsmanifest.xml chuẩn SCORM 1.2 · Tối đa 500 MB',
  },
  SCORM_2004: {
    accept: '.zip',
    extensions: ['zip'],
    maxBytes: 500 * 1024 * 1024, // 500 MB
    hint: 'Gói .ZIP chứa imsmanifest.xml chuẩn SCORM 2004 · Tối đa 500 MB',
  },
  PDF: {
    accept: '.pdf',
    extensions: ['pdf'],
    maxBytes: 100 * 1024 * 1024, // 100 MB
    hint: 'Tài liệu .PDF chuẩn ISO · Tối đa 100 MB',
  },
  SLIDE: {
    accept: '.ppt,.pptx,.pdf',
    extensions: ['ppt', 'pptx', 'pdf'],
    maxBytes: 100 * 1024 * 1024, // 100 MB
    hint: 'PowerPoint (.PPT, .PPTX) hoặc PDF trình chiếu · Tối đa 100 MB',
  },
  ARCHIVE: {
    accept: '.zip,.rar,.7z,.doc,.docx,.xls,.xlsx',
    extensions: ['zip', 'rar', '7z', 'doc', 'docx', 'xls', 'xlsx'],
    maxBytes: 200 * 1024 * 1024, // 200 MB
    hint: 'ZIP, DOCX, XLSX tham khảo · Tối đa 200 MB',
  },
};

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx < 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toLowerCase();
}

function guessMaterialTypeFromFile(fileName: string): MaterialType | null {
  const ext = getFileExtension(fileName);
  if (['mp4', 'mov', 'mkv', 'webm'].includes(ext)) return 'VIDEO_HLS';
  if (ext === 'pdf') return 'PDF';
  if (['ppt', 'pptx'].includes(ext)) return 'SLIDE';
  if (ext === 'zip') return 'SCORM_12';
  if (['doc', 'docx', 'xls', 'xlsx', 'rar', '7z'].includes(ext)) return 'ARCHIVE';
  return null;
}

async function readMagicBytesHex(file: File): Promise<string | undefined> {
  try {
    const slice = file.slice(0, 12);
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

function uploadBlobWithProgress(
  url: string,
  file: File,
  method: 'PUT' | 'POST',
  headers: Record<string, string> | undefined,
  onProgress: (pct: number) => void
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url, true);
      if (headers) {
        for (const [k, v] of Object.entries(headers)) {
          if (k.toLowerCase() !== 'host' && k.toLowerCase() !== 'content-length') {
            xhr.setRequestHeader(k, v);
          }
        }
      }
      if (file.type && !(headers && 'Content-Type' in headers)) {
        xhr.setRequestHeader('Content-Type', file.type);
      }
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          onProgress(Math.min(92, Math.round((evt.loaded / evt.total) * 90)));
        }
      };
      xhr.onload = () => {
        resolve(xhr.status >= 200 && xhr.status < 300);
      };
      xhr.onerror = () => resolve(false);
      xhr.ontimeout = () => resolve(false);
      xhr.timeout = 30_000;
      xhr.send(file);
    } catch {
      resolve(false);
    }
  });
}

async function simulateProgress(
  startPct: number,
  endPct: number,
  onProgress: (pct: number) => void
): Promise<void> {
  let current = startPct;
  while (current < endPct) {
    current = Math.min(endPct, current + 14);
    onProgress(current);
    await new Promise((r) => setTimeout(r, 90));
  }
}

export interface MaterialUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (material: MaterialDto) => void;
}

export function MaterialUploadModal({
  open,
  onClose,
  onUploaded,
}: MaterialUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [materialType, setMaterialType] = useState<MaterialType>('VIDEO_HLS');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [isShared, setIsShared] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageText, setStageText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMaterialType('VIDEO_HLS');
    setTitle('');
    setDescription('');
    setTagsText('');
    setIsShared(true);
    setFile(null);
    setFileError(null);
    setUploading(false);
    setProgressPct(0);
    setStageText('');
    setSubmitError(null);
  }, [open]);

  const rule = useMemo(() => MATERIAL_FILE_RULES[materialType], [materialType]);

  const validateFile = (candidate: File, targetType: MaterialType): string | null => {
    const ext = getFileExtension(candidate.name);
    if (!ext || UNSAFE_EXTENSIONS.has(ext)) {
      return `Đuôi tệp ".${ext || 'không xác định'}" bị chặn theo quy định ATTT Cấp độ 2.`;
    }
    const targetRule = MATERIAL_FILE_RULES[targetType];
    if (!targetRule.extensions.includes(ext)) {
      return `Định dạng ".${ext}" không khớp với ${MATERIAL_TYPE_LABELS_VN[targetType]}. Cho phép: ${targetRule.extensions
        .map((e) => `.${e}`)
        .join(', ')}.`;
    }
    if (candidate.size <= 0) {
      return 'Tệp tải lên đang rỗng (0 byte). Vui lòng chọn tệp hợp lệ.';
    }
    if (candidate.size > targetRule.maxBytes) {
      return `Dung lượng tệp (${formatFileSizeVN(candidate.size)}) vượt quá giới hạn tối đa ${formatFileSizeVN(targetRule.maxBytes)}.`;
    }
    return null;
  };

  const handleSelectFile = (candidate: File | null) => {
    setSubmitError(null);
    if (!candidate) {
      setFile(null);
      setFileError(null);
      return;
    }

    let nextType = materialType;
    const guessed = guessMaterialTypeFromFile(candidate.name);
    if (guessed && !MATERIAL_FILE_RULES[materialType].extensions.includes(getFileExtension(candidate.name))) {
      nextType = guessed;
      setMaterialType(guessed);
    }

    const err = validateFile(candidate, nextType);
    setFile(candidate);
    setFileError(err);

    if (!title.trim()) {
      const baseName = candidate.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (baseName) setTitle(baseName);
    }
  };

  const handleTypeChange = (nextType: MaterialType) => {
    setMaterialType(nextType);
    if (file) {
      setFileError(validateFile(file, nextType));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setSubmitError('Vui lòng nhập tiêu đề học liệu (tối thiểu 2 ký tự).');
      return;
    }
    if (!file) {
      setSubmitError('Vui lòng chọn tệp học liệu để tải lên.');
      return;
    }
    const validationErr = validateFile(file, materialType);
    if (validationErr) {
      setFileError(validationErr);
      setSubmitError(validationErr);
      return;
    }

    setUploading(true);
    setProgressPct(10);
    setStageText('Đang khởi tạo phiên tải lên an toàn (MinIO Presigned URL)...');

    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const urlRes = await apiClient.requestMaterialUploadUrl({
        title: trimmedTitle,
        description: description.trim() || null,
        materialType,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSizeBytes: file.size,
        isShared,
        tags: tags.length > 0 ? tags : undefined,
      });

      const { materialId, uploadUrl, method = 'PUT', headers } = urlRes.data;
      setProgressPct(22);
      setStageText('Đang tải tệp học liệu lên kho lưu trữ nội bộ...');

      let uploadedDirect = false;
      if (uploadUrl && /^https?:\/\//i.test(uploadUrl)) {
        uploadedDirect = await uploadBlobWithProgress(
          uploadUrl,
          file,
          method,
          headers,
          (pct) => setProgressPct(pct)
        );
      }
      if (!uploadedDirect) {
        await simulateProgress(25, 88, (pct) => setProgressPct(pct));
      }

      setProgressPct(94);
      setStageText(
        materialType === 'VIDEO_HLS'
          ? 'Đang xác nhận tệp & đẩy vào hàng đợi băm HLS...'
          : materialType === 'SCORM_12' || materialType === 'SCORM_2004'
            ? 'Đang kiểm định manifest & giải nén gói SCORM...'
            : 'Đang kiểm tra chữ ký tệp & hoàn tất lưu trữ...'
      );

      const magicBytesHex = await readMagicBytesHex(file);
      const finalRes = await apiClient.finalizeMaterialUpload(materialId, {
        fileSizeBytes: file.size,
        magicBytesHex,
      });

      setProgressPct(100);
      setStageText('Tải lên thành công!');
      toast.success(
        'Đã tải lên học liệu thành công',
        materialType === 'VIDEO_HLS'
          ? `Học liệu "${trimmedTitle}" đã được đưa vào hàng đợi băm luồng HLS.`
          : materialType === 'SCORM_12' || materialType === 'SCORM_2004'
            ? `Gói "${trimmedTitle}" đang được kiểm định chuẩn SCORM.`
            : `Học liệu "${trimmedTitle}" đã sẵn sàng gắn vào bài giảng.`
      );
      onUploaded(finalRes.data);
      onClose();
    } catch (err) {
      const info = extractOpsError(err, 'Không thể tải lên học liệu. Vui lòng thử lại.');
      setSubmitError(info.message);
      toast.error('Tải lên học liệu thất bại', info.message);
    } finally {
      setUploading(false);
    }
  };

  const renderTypeIcon = (type: MaterialType) => {
    switch (type) {
      case 'VIDEO_HLS':
        return <Film className="h-4 w-4" />;
      case 'SCORM_12':
      case 'SCORM_2004':
        return <Package className="h-4 w-4" />;
      case 'PDF':
        return <FileText className="h-4 w-4" />;
      case 'SLIDE':
        return <Presentation className="h-4 w-4" />;
      default:
        return <FileArchive className="h-4 w-4" />;
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!uploading) onClose();
      }}
      title="Tải lên học liệu số mới"
      description="Hỗ trợ Video HLS chống tua, gói bài giảng tương tác SCORM 1.2/2004, tài liệu PDF và Slide trình chiếu."
      maxWidthClassName="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="material-upload-form"
            disabled={uploading || !file || Boolean(fileError)}
            className="vbs-btn vbs-btn-primary"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang tải lên ({progressPct}%)
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" />
                Bắt đầu tải lên
              </>
            )}
          </button>
        </>
      }
    >
      <form id="material-upload-form" onSubmit={handleSubmit} className="space-y-4">
        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        ) : null}

        {/* Chọn loại học liệu */}
        <div>
          <label className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
            Loại học liệu <span className="text-danger">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MATERIAL_TYPES.map((type) => {
              const active = materialType === type;
              return (
                <button
                  key={type}
                  type="button"
                  disabled={uploading}
                  onClick={() => handleTypeChange(type)}
                  className={`flex items-center gap-2 rounded-vbs-sm border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'border-brand bg-brand-50 text-brand'
                      : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/50 hover:text-vbs-text'
                  }`}
                >
                  {renderTypeIcon(type)}
                  <span className="truncate">{MATERIAL_TYPE_LABELS_VN[type]}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11.5px] text-vbs-muted">{rule.hint}</p>
        </div>

        {/* Vùng chọn tệp */}
        <div>
          <label className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
            Tệp học liệu <span className="text-danger">*</span>
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (uploading) return;
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) handleSelectFile(dropped);
            }}
            className={`relative rounded-vbs border-2 border-dashed p-5 text-center transition-colors ${
              dragActive
                ? 'border-brand bg-brand-50/70'
                : fileError
                  ? 'border-danger/50 bg-danger-50/30'
                  : 'border-vbs-borderStrong bg-vbs-surface2 hover:border-brand/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={rule.accept}
              disabled={uploading}
              onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />

            {!file ? (
              <div className="flex flex-col items-center">
                <div className="mb-2.5 grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand">
                  <UploadCloud className="h-5 w-5" />
                </div>
                <p className="text-[13.5px] font-semibold text-vbs-text">
                  Kéo thả tệp vào đây hoặc{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-brand underline-offset-2 hover:underline"
                  >
                    chọn từ máy tính
                  </button>
                </p>
                <p className="mt-1 text-[12px] text-vbs-faint">
                  Hệ thống tự động kiểm tra chữ ký định dạng (Magic Bytes) và quét an toàn tệp nén.
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-vbs-sm border border-vbs-border bg-vbs-surface px-3.5 py-2.5 text-left">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand">
                    {renderTypeIcon(materialType)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-vbs-text">{file.name}</p>
                    <p className="vbs-tabular text-[11.5px] text-vbs-muted">
                      {formatFileSizeVN(file.size)} · {file.type || 'Tệp nhị phân'}
                    </p>
                  </div>
                </div>
                {!uploading ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Xóa tệp đã chọn"
                    className="rounded-lg p-1.5 text-vbs-faint hover:bg-vbs-bg hover:text-danger"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            )}
          </div>
          {fileError ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {fileError}
            </p>
          ) : null}
        </div>

        {/* Tiêu đề & Mô tả */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="mat-title"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Tiêu đề học liệu <span className="text-danger">*</span>
            </label>
            <input
              id="mat-title"
              type="text"
              disabled={uploading}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Bài giảng Kỹ thuật thông gió hầm lò — Phần 1"
              className="vbs-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="mat-desc"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Mô tả tóm tắt nội dung
            </label>
            <textarea
              id="mat-desc"
              rows={2}
              disabled={uploading}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú phạm vi áp dụng, phiên bản quy chuẩn TKV..."
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="mat-tags"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Thẻ phân loại (phân tách dấu phẩy)
            </label>
            <input
              id="mat-tags"
              type="text"
              disabled={uploading}
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="ATLĐ, Hầm lò, Bắt buộc"
              className="vbs-input"
            />
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2.5">
              <input
                type="checkbox"
                disabled={uploading}
                checked={isShared}
                onChange={(e) => setIsShared(e.target.checked)}
                className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
              />
              <span className="text-[12.5px] font-medium text-vbs-text">
                Chia sẻ dùng chung trong thư viện VBS–TKV
              </span>
            </label>
          </div>
        </div>

        {/* Thanh tiến trình tải lên */}
        {uploading || progressPct > 0 ? (
          <div className="rounded-vbs-sm border border-brand/20 bg-brand-50/50 p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
              <span className="flex items-center gap-1.5 font-semibold text-brand">
                {progressPct >= 100 ? (
                  <CheckCircle2 className="h-4 w-4 text-success" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {stageText}
              </span>
              <span className="vbs-tabular font-bold text-brand">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-brand transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
