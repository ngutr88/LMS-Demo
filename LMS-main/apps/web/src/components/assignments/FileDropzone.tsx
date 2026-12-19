'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  File,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  ASSIGNMENT_DEFAULT_ALLOWED_EXTENSIONS,
  ASSIGNMENT_MAX_FILE_SIZE_MB,
  type AssignmentAttachmentDto,
} from '@lms/shared-types';
import { extractOpsError, formatFileSizeVN } from '@/components/ops/OpsUi';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

export const DEFAULT_SAFE_ASSIGNMENT_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.doc',
  '.xlsx',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
] as const;

export interface FileDropzoneProps {
  assignmentId: string;
  attachments: AssignmentAttachmentDto[];
  onChange: (next: AssignmentAttachmentDto[]) => void;
  maxFileSizeMb?: number;
  allowedExtensions?: readonly string[];
  maxFiles?: number;
  disabled?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  className?: string;
}

function normalizeExtension(ext: string): string {
  const cleaned = ext.trim().toLowerCase();
  if (!cleaned) return '';
  return cleaned.startsWith('.') ? cleaned : `.${cleaned}`;
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx).toLowerCase();
}

function guessMimeType(file: File, ext: string): string {
  if (file.type && file.type.trim().length > 0) return file.type;
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.doc':
      return 'application/msword';
    case '.xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case '.pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.zip':
      return 'application/zip';
    default:
      return 'application/octet-stream';
  }
}

function renderFileIcon(fileName: string) {
  const ext = getFileExtension(fileName);
  if (ext === '.pdf' || ext === '.doc' || ext === '.docx' || ext === '.pptx') {
    return <FileText className="h-4 w-4 text-brand" />;
  }
  if (ext === '.xlsx') {
    return <FileSpreadsheet className="h-4 w-4 text-success" />;
  }
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg') {
    return <FileImage className="h-4 w-4 text-accent" />;
  }
  if (ext === '.zip') {
    return <FileArchive className="h-4 w-4 text-[#B4791A]" />;
  }
  return <File className="h-4 w-4 text-vbs-muted" />;
}

export function FileDropzone({
  assignmentId,
  attachments,
  onChange,
  maxFileSizeMb = ASSIGNMENT_MAX_FILE_SIZE_MB,
  allowedExtensions,
  maxFiles = 10,
  disabled = false,
  onUploadingChange,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const batchInProgress = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<string[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const effectiveMaxMb = Math.min(
    Math.max(1, maxFileSizeMb || ASSIGNMENT_MAX_FILE_SIZE_MB),
    ASSIGNMENT_MAX_FILE_SIZE_MB
  );
  const maxBytes = effectiveMaxMb * 1024 * 1024;

  const effectiveExtensions = useMemo(() => {
    const safeSet = new Set<string>(DEFAULT_SAFE_ASSIGNMENT_EXTENSIONS);
    if (allowedExtensions) {
      const normalized = allowedExtensions
        .map(normalizeExtension)
        .filter((ext) => ext.length > 1 && safeSet.has(ext));
      return Array.from(new Set(normalized));
    }
    return [...ASSIGNMENT_DEFAULT_ALLOWED_EXTENSIONS];
  }, [allowedExtensions]);

  const acceptAttr = useMemo(() => effectiveExtensions.join(','), [effectiveExtensions]);

  const handleFiles = async (fileList: FileList | File[]) => {
    if (disabled || batchInProgress.current) return;
    setErrorText(null);

    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remainingSlots = maxFiles - attachments.length;
    if (remainingSlots <= 0) {
      const msg = `Chỉ được đính kèm tối đa ${maxFiles} tệp cho mỗi bài nộp.`;
      setErrorText(msg);
      toast.warning('Đã đạt giới hạn tệp đính kèm', msg);
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    const nextAttachments = [...attachments];
    batchInProgress.current = true;
    onUploadingChange?.(true);

    for (const file of filesToProcess) {
      const ext = getFileExtension(file.name);
      if (!ext || !effectiveExtensions.includes(ext)) {
        const msg = `Tệp "${file.name}" không đúng định dạng cho phép (${effectiveExtensions.join(', ')}).`;
        setErrorText(msg);
        toast.error('Định dạng tệp không hợp lệ', msg);
        continue;
      }

      if (file.size <= 0) {
        const msg = `Tệp "${file.name}" rỗng (0 byte) nên không thể tải lên.`;
        setErrorText(msg);
        toast.error('Tệp không hợp lệ', msg);
        continue;
      }

      if (file.size > maxBytes) {
        const msg = `Tệp "${file.name}" (${formatFileSizeVN(file.size)}) vượt quá giới hạn tối đa ${effectiveMaxMb} MB.`;
        setErrorText(msg);
        toast.error('Tệp vượt quá dung lượng cho phép', msg);
        continue;
      }

      setUploadingFiles((prev) => [...prev, file.name]);
      try {
        const mimeType = guessMimeType(file, ext);
        const uploadRes = await apiClient.requestAssignmentAttachmentUploadUrl(assignmentId, {
          fileName: file.name,
          mimeType,
          fileSizeBytes: file.size,
        });

        const uploadInfo = uploadRes.data;

        const response = await fetch(uploadInfo.uploadUrl, {
          method: uploadInfo.method,
          headers: uploadInfo.headers,
          body: file,
        });
        if (!response.ok) {
          throw new Error(`Kho tệp từ chối tải lên "${file.name}" (HTTP ${response.status}).`);
        }

        const newAttachment: AssignmentAttachmentDto = {
          storageKey: uploadInfo.storageKey,
          fileName: uploadInfo.fileName || file.name,
          mimeType: uploadInfo.mimeType || mimeType,
          fileSizeBytes: uploadInfo.fileSizeBytes || file.size,
          uploadedAt: new Date().toISOString(),
        };

        nextAttachments.push(newAttachment);
        onChange([...nextAttachments]);
        toast.success('Đã đính kèm tệp thành công', `${file.name} (${formatFileSizeVN(file.size)})`);
      } catch (err) {
        const parsed = extractOpsError(err, `Không thể tải tệp "${file.name}" lên kho lưu trữ.`);
        setErrorText(parsed.message);
        toast.error('Tải tệp đính kèm thất bại', parsed.message);
      } finally {
        setUploadingFiles((prev) => prev.filter((name) => name !== file.name));
      }
    }
    batchInProgress.current = false;
    onUploadingChange?.(false);
  };

  const handleRemove = (storageKey: string) => {
    if (disabled || batchInProgress.current) return;
    onChange(attachments.filter((item) => item.storageKey !== storageKey));
  };

  return (
    <div className={cn('space-y-3', className)}>
      {/* Khu vực kéo thả / chọn tệp */}
      <div
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (disabled) return;
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void handleFiles(e.dataTransfer.files);
          }
        }}
        className={cn(
          'rounded-vbs border-2 border-dashed p-5 text-center transition-colors',
          disabled
            ? 'cursor-not-allowed border-vbs-border bg-vbs-surface2/70 opacity-70'
            : isDragging
              ? 'border-brand bg-brand-50/70'
              : 'border-vbs-borderStrong bg-vbs-surface2 hover:border-brand/60 hover:bg-brand-50/30'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={acceptAttr}
          disabled={disabled || uploadingFiles.length > 0}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void handleFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand">
          <UploadCloud className="h-5 w-5" />
        </div>
        <div className="mt-2.5 text-[13.5px] font-semibold text-vbs-text">
          Kéo thả tệp bài làm vào đây hoặc{' '}
          <button
            type="button"
            disabled={disabled || uploadingFiles.length > 0}
            onClick={() => inputRef.current?.click()}
            className="text-brand underline underline-offset-2 hover:text-brand-700 disabled:cursor-not-allowed disabled:no-underline"
          >
            chọn từ máy tính
          </button>
        </div>
        <p className="mt-1 text-[12px] text-vbs-muted">
          Hỗ trợ: <strong className="font-semibold">{effectiveExtensions.join(', ')}</strong> · Tối đa{' '}
          <strong className="font-semibold">{effectiveMaxMb} MB/tệp</strong> (tối đa {maxFiles} tệp)
        </p>
      </div>

      {/* Trạng thái đang tải lên */}
      {uploadingFiles.length > 0 ? (
        <div className="flex items-center gap-2 rounded-[10px] border border-brand/20 bg-brand-50/60 px-3.5 py-2 text-[12.5px] text-brand">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>Đang tải lên: {uploadingFiles.join(', ')}...</span>
        </div>
      ) : null}

      {/* Thông báo lỗi kiểm tra tệp */}
      {errorText ? (
        <div className="flex items-start gap-2 rounded-[10px] border border-danger/25 bg-danger-50 px-3.5 py-2.5 text-[12.5px] text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      ) : null}

      {/* Danh sách tệp đã đính kèm */}
      {attachments.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-vbs-muted">
            <Paperclip className="h-3.5 w-3.5" />
            <span>Tệp đã đính kèm ({attachments.length}/{maxFiles})</span>
          </div>
          <ul className="space-y-1.5">
            {attachments.map((file) => (
              <li
                key={file.storageKey}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-vbs-border bg-white px-3 py-2 text-[13px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-vbs-surface2">
                    {renderFileIcon(file.fileName)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-vbs-text" title={file.fileName}>
                      {file.fileName}
                    </div>
                    <div className="text-[11.5px] text-vbs-faint">
                      {formatFileSizeVN(file.fileSizeBytes)}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {file.downloadUrl ? (
                    <a
                      href={file.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Tải xuống tệp"
                      className="rounded-lg p-1.5 text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  ) : null}
                  {!disabled ? (
                    <button
                      disabled={uploadingFiles.length > 0}
                      type="button"
                      onClick={() => handleRemove(file.storageKey)}
                      title="Gỡ tệp đính kèm"
                      aria-label={`Gỡ tệp ${file.fileName}`}
                      className="rounded-lg p-1.5 text-vbs-faint transition-colors hover:bg-danger-50 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
