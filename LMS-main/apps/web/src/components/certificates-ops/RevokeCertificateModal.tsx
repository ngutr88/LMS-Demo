'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertOctagon, ShieldAlert } from 'lucide-react';
import {
  RevokeCertificateSchema,
  type CertificateDto,
  type RevokeCertificateDto,
} from '@lms/shared-types';
import { formatDateVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';

const QUICK_REVOKE_REASONS = [
  'Sai sót thông tin hồ sơ nhân sự gốc hoặc điểm thành phần khi phê duyệt cấp phát.',
  'Phát hiện vi phạm quy chế thi sát hạch qua công tác hậu kiểm biên bản coi thi.',
  'Thu hồi để cấp đổi chứng chỉ mới theo quyết định điều chỉnh của Trường VBS.',
] as const;

export interface RevokeCertificateModalProps {
  open: boolean;
  certificate: CertificateDto | null;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (certId: string, payload: RevokeCertificateDto) => Promise<void>;
}

export function RevokeCertificateModal({
  open,
  certificate,
  submitting = false,
  onClose,
  onConfirm,
}: RevokeCertificateModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RevokeCertificateDto>({
    resolver: zodResolver(RevokeCertificateSchema),
    defaultValues: {
      reason: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({ reason: '' });
    }
  }, [open, certificate?.id, reset]);

  if (!certificate) return null;

  const reasonValue = watch('reason') ?? '';

  const onSubmit = async (values: RevokeCertificateDto) => {
    await onConfirm(certificate.id, values);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Thu hồi chứng chỉ · ${certificate.certCode}`}
      description="Thao tác thu hồi có hiệu lực tức thời trên Cổng tra cứu QR công khai và được ghi nhận vào Nhật ký hệ thống (Audit Log) bất biến."
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="revoke-certificate-form"
            disabled={submitting}
            className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-[10px] bg-danger px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-[#B93535] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <AlertOctagon className="h-4 w-4" />
            {submitting ? 'Đang thu hồi…' : 'Xác nhận thu hồi chứng chỉ'}
          </button>
        </>
      }
    >
      <form id="revoke-certificate-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[14px] font-bold text-brand">
              {certificate.certCode}
            </span>
            <span className="text-[12px] text-vbs-muted">
              Ngày cấp: {formatDateVN(certificate.issuedAt)}
            </span>
          </div>
          <div className="mt-1 font-semibold text-vbs-text">
            {certificate.snapshot.holderFullName}
            {certificate.snapshot.holderEmployeeCode
              ? ` · ${certificate.snapshot.holderEmployeeCode}`
              : ''}
          </div>
          <div className="mt-0.5 text-[12.5px] text-vbs-muted">
            {certificate.snapshot.orgName} · {certificate.snapshot.courseTitle}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-vbs border border-warning/35 bg-warning-50 p-3 text-[12.5px] text-[#8F5E0E]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B4791A]" />
          <div>
            <strong>Lưu ý ATTT Cấp độ 2:</strong> Sau khi thu hồi, tệp PDF chứng chỉ sẽ bị khóa tải
            xuống, học viên nhận thông báo tự động và mọi lượt quét mã QR sẽ hiển thị cảnh báo đỏ{' '}
            <strong>ĐÃ BỊ THU HỒI</strong> kèm lý do bên dưới.
          </div>
        </div>

        <div>
          <label
            htmlFor="revoke-reason-input"
            className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
          >
            Lý do thu hồi chứng chỉ <span className="text-danger">*</span>{' '}
            <span className="font-normal text-vbs-muted">(tối thiểu 5 ký tự)</span>
          </label>
          <textarea
            id="revoke-reason-input"
            rows={4}
            placeholder="Nhập căn cứ quyết định hoặc lý do nghiệp vụ thu hồi chứng chỉ này..."
            {...register('reason')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface p-3 text-[13.5px] text-vbs-text transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            {errors.reason ? (
              <p className="text-[12px] font-medium text-danger">{errors.reason.message}</p>
            ) : (
              <span className="text-[11.5px] text-vbs-faint">
                Lý do này sẽ lưu vĩnh viễn trong Audit Log và hiển thị khi tra cứu QR.
              </span>
            )}
            <span className="vbs-tabular shrink-0 text-[11.5px] text-vbs-faint">
              {reasonValue.trim().length}/1000
            </span>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[12px] font-semibold text-vbs-muted">
            Gợi ý lý do chuẩn nghiệp vụ VBS:
          </span>
          <div className="flex flex-col gap-1.5">
            {QUICK_REVOKE_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setValue('reason', preset, { shouldValidate: true })}
                className="rounded-lg border border-vbs-border bg-vbs-surface2 px-3 py-2 text-left text-[12px] text-vbs-muted transition-colors hover:border-brand/40 hover:bg-brand-50 hover:text-brand"
              >
                + {preset}
              </button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
