'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Eye, Save } from 'lucide-react';
import {
  CERTIFICATE_SIGNATURE_MODES,
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  CreateCertificateTemplateSchema,
  DEFAULT_CERTIFICATE_DYNAMIC_FIELDS,
  DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
  type CertificateSignatureMode,
  type CertificateTemplateDto,
  type CreateCertificateTemplateDto,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { VbsCertificatePreview } from './VbsCertificatePreview';

const ACCENT_PRESETS = [
  { hex: '#D99A2B', label: 'Vàng đồng VBS (Chuẩn)' },
  { hex: '#1c498c', label: 'Xanh hải quân VBS' },
  { hex: '#1F9D57', label: 'Xanh an toàn lao động' },
  { hex: '#8E3B46', label: 'Đỏ đô bồi dưỡng lãnh đạo' },
] as const;

const VALIDITY_PRESETS = [12, 24, 36, 60] as const;

export interface CertificateTemplateFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTemplate: CertificateTemplateDto | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateCertificateTemplateDto) => Promise<void>;
}

export function CertificateTemplateFormModal({
  open,
  mode,
  initialTemplate,
  submitting = false,
  onClose,
  onSubmit,
}: CertificateTemplateFormModalProps) {
  const [hasExpiry, setHasExpiry] = useState<boolean>(true);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CreateCertificateTemplateDto>({
    resolver: zodResolver(CreateCertificateTemplateSchema),
    defaultValues: {
      code: '',
      name: '',
      description: '',
      titleText: 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC',
      issuerName: 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)',
      signerName: 'TS. Nguyễn Văn Minh',
      signerTitle: 'Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin',
      accentColor: '#D99A2B',
      defaultValidityMonths: DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
      signatureMode: 'QR_SEAL',
      isDefault: false,
      isActive: true,
      dynamicFields: [...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS],
    },
  });

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialTemplate) {
      const expiryEnabled =
        initialTemplate.defaultValidityMonths !== null &&
        initialTemplate.defaultValidityMonths !== undefined;
      setHasExpiry(expiryEnabled);
      reset({
        code: initialTemplate.code,
        name: initialTemplate.name,
        description: initialTemplate.description ?? '',
        titleText: initialTemplate.titleText,
        issuerName: initialTemplate.issuerName,
        signerName: initialTemplate.signerName,
        signerTitle: initialTemplate.signerTitle,
        accentColor: initialTemplate.accentColor || '#D99A2B',
        defaultValidityMonths: expiryEnabled
          ? initialTemplate.defaultValidityMonths
          : null,
        signatureMode: initialTemplate.signatureMode,
        isDefault: initialTemplate.isDefault,
        isActive: initialTemplate.isActive,
        dynamicFields:
          initialTemplate.dynamicFields?.length > 0
            ? initialTemplate.dynamicFields
            : [...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS],
      });
    } else {
      setHasExpiry(true);
      reset({
        code: '',
        name: '',
        description: '',
        titleText: 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC',
        issuerName: 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)',
        signerName: 'TS. Nguyễn Văn Minh',
        signerTitle: 'Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin',
        accentColor: '#D99A2B',
        defaultValidityMonths: DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
        signatureMode: 'QR_SEAL',
        isDefault: false,
        isActive: true,
        dynamicFields: [...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS],
      });
    }
  }, [open, mode, initialTemplate, reset]);

  const watched = watch();

  const handleToggleExpiry = (nextHasExpiry: boolean) => {
    setHasExpiry(nextHasExpiry);
    if (nextHasExpiry) {
      setValue(
        'defaultValidityMonths',
        watched.defaultValidityMonths && watched.defaultValidityMonths > 0
          ? watched.defaultValidityMonths
          : DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
        { shouldValidate: true }
      );
    } else {
      setValue('defaultValidityMonths', null, { shouldValidate: true });
    }
  };

  const handleFormSubmit = async (values: CreateCertificateTemplateDto) => {
    const normalizedCode = values.code?.trim();
    const payload: CreateCertificateTemplateDto = {
      ...values,
      code: normalizedCode ? normalizedCode : undefined,
      description: values.description?.trim() ? values.description.trim() : null,
      defaultValidityMonths: hasExpiry
        ? values.defaultValidityMonths ?? DEFAULT_SAFETY_CERT_VALIDITY_MONTHS
        : null,
    };
    await onSubmit(payload);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'edit'
          ? `Cập nhật mẫu phôi chứng chỉ · ${initialTemplate?.name ?? ''}`
          : 'Tạo mẫu phôi chứng chỉ điện tử VBS mới'
      }
      description="Thiết lập tiêu đề, thời hạn hiệu lực (mặc định 24 tháng cho khóa ATLĐ hoặc không thời hạn), thông tin người ký và xem trước trực tiếp."
      maxWidthClassName="max-w-6xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="submit"
            form="certificate-template-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            <Save className="h-4 w-4" />
            {submitting
              ? 'Đang lưu mẫu…'
              : mode === 'edit'
                ? 'Lưu cập nhật mẫu phôi'
                : 'Tạo mẫu chứng chỉ'}
          </button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Cột trái: Biểu mẫu cấu hình mẫu chứng chỉ */}
        <form
          id="certificate-template-form"
          onSubmit={handleSubmit(handleFormSubmit)}
          className="space-y-4 lg:col-span-6"
        >
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Tên mẫu chứng chỉ <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                placeholder="VD: Mẫu Chứng chỉ An toàn Lao động Mỏ (24 tháng)"
                {...register('name')}
                className="vbs-input"
              />
              {errors.name ? (
                <p className="mt-1 text-[12px] text-danger">{errors.name.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Mã mẫu <span className="font-normal text-vbs-faint">(tùy chọn)</span>
              </label>
              <input
                type="text"
                placeholder="VD: TPL-ATLD-24M"
                {...register('code')}
                className="vbs-input font-mono"
              />
              {errors.code ? (
                <p className="mt-1 text-[12px] text-danger">{errors.code.message}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Tiêu đề in trên phôi chứng chỉ <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              placeholder="CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC"
              {...register('titleText')}
              className="vbs-input"
            />
            {errors.titleText ? (
              <p className="mt-1 text-[12px] text-danger">{errors.titleText.message}</p>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Đơn vị cấp phát <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              placeholder="TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)"
              {...register('issuerName')}
              className="vbs-input"
            />
            {errors.issuerName ? (
              <p className="mt-1 text-[12px] text-danger">{errors.issuerName.message}</p>
            ) : null}
          </div>

          {/* Cấu hình thời hạn hiệu lực */}
          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
            <div className="mb-2 text-[12.5px] font-semibold text-vbs-text">
              Quy tắc thời hạn hiệu lực mặc định
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleToggleExpiry(true)}
                className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  hasExpiry
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40'
                }`}
              >
                Có thời hạn (Chuẩn ATLĐ 24 tháng)
              </button>
              <button
                type="button"
                onClick={() => handleToggleExpiry(false)}
                className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  !hasExpiry
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40'
                }`}
              >
                Không thời hạn (Vô thời hạn)
              </button>
            </div>

            {hasExpiry ? (
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <div className="w-32">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={watched.defaultValidityMonths ?? DEFAULT_SAFETY_CERT_VALIDITY_MONTHS}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      setValue(
                        'defaultValidityMonths',
                        Number.isFinite(val) ? val : DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
                        { shouldValidate: true }
                      );
                    }}
                    className="vbs-input vbs-tabular"
                  />
                </div>
                <span className="text-[13px] font-medium text-vbs-muted">tháng</span>
                <div className="flex flex-wrap gap-1.5">
                  {VALIDITY_PRESETS.map((months) => (
                    <button
                      key={months}
                      type="button"
                      onClick={() =>
                        setValue('defaultValidityMonths', months, { shouldValidate: true })
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                        watched.defaultValidityMonths === months
                          ? 'border-accent bg-accent-50 text-[#8F5E0E]'
                          : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40'
                      }`}
                    >
                      {months} tháng{months === 24 ? ' (ATLĐ)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[12px] text-vbs-muted">
                Áp dụng cho các khóa bồi dưỡng quản trị, chuyển đổi số và kỹ năng lãnh đạo không yêu
                cầu sát hạch định kỳ.
              </p>
            )}
            {errors.defaultValidityMonths ? (
              <p className="mt-1 text-[12px] text-danger">
                {errors.defaultValidityMonths.message}
              </p>
            ) : null}
          </div>

          {/* Người ký & Chức danh */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Họ và tên người ký <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                placeholder="TS. Nguyễn Văn Minh"
                {...register('signerName')}
                className="vbs-input"
              />
              {errors.signerName ? (
                <p className="mt-1 text-[12px] text-danger">{errors.signerName.message}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Chức danh người ký <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                placeholder="Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin"
                {...register('signerTitle')}
                className="vbs-input"
              />
              {errors.signerTitle ? (
                <p className="mt-1 text-[12px] text-danger">{errors.signerTitle.message}</p>
              ) : null}
            </div>
          </div>

          {/* Chế độ ký số & Màu nhấn */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Chế độ chữ ký số &amp; xác thực
              </label>
              <select
                value={watched.signatureMode ?? 'QR_SEAL'}
                onChange={(e) =>
                  setValue('signatureMode', e.target.value as CertificateSignatureMode, {
                    shouldValidate: true,
                  })
                }
                className="vbs-input"
              >
                {CERTIFICATE_SIGNATURE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {CERTIFICATE_SIGNATURE_MODE_LABELS_VN[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                Màu khung nhấn phôi chứng chỉ
              </label>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((preset) => {
                  const selected =
                    (watched.accentColor ?? '#D99A2B').toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.label}
                      onClick={() =>
                        setValue('accentColor', preset.hex, { shouldValidate: true })
                      }
                      className={`grid h-8 w-8 place-items-center rounded-full border-2 transition-transform ${
                        selected ? 'scale-110 border-vbs-text' : 'border-white shadow-sm'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected ? <Check className="h-4 w-4 text-white" /> : null}
                    </button>
                  );
                })}
                <input
                  type="text"
                  {...register('accentColor')}
                  className="vbs-input ml-1 h-8 w-28 font-mono text-[12px]"
                />
              </div>
              {errors.accentColor ? (
                <p className="mt-1 text-[12px] text-danger">{errors.accentColor.message}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
              Ghi chú / Mô tả phạm vi áp dụng
            </label>
            <textarea
              rows={2}
              placeholder="Mô tả nhóm chương trình áp dụng mẫu chứng chỉ này..."
              {...register('description')}
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-vbs-text">
              <input
                type="checkbox"
                {...register('isDefault')}
                className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
              />
              <span>Đặt làm mẫu mặc định khi xét hoàn thành</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-vbs-text">
              <input
                type="checkbox"
                {...register('isActive')}
                className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
              />
              <span>Đang kích hoạt sử dụng</span>
            </label>
          </div>
        </form>

        {/* Cột phải: Xem trước phôi chứng chỉ trực tiếp (Live Preview) */}
        <div className="flex flex-col lg:col-span-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-brand">
              <Eye className="h-4 w-4" />
              Xem trước phôi chứng chỉ trực tiếp (Dữ liệu mẫu VBS–TKV)
            </span>
            <span className="text-[11.5px] text-vbs-faint">Tự động cập nhật theo biểu mẫu</span>
          </div>

          <VbsCertificatePreview
            compact
            data={{
              certCode: 'VBS-2026-0148',
              titleText: watched.titleText || 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC',
              issuerName:
                watched.issuerName || 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)',
              holderFullName: 'Nguyễn Văn An',
              holderEmployeeCode: 'TKV-QN-10284',
              orgName: 'Công ty Than Hà Lầm — Vinacomin',
              positionName: 'Kỹ sư An toàn Khai thác Mỏ',
              courseTitle: 'Huấn luyện An toàn vệ sinh lao động hầm lò định kỳ năm 2026',
              courseCode: 'ATLD-HL-2026',
              classCode: 'LỚP AT-2026-12',
              finalScore: 8.75,
              issuedAt: '2026-12-16',
              expiresAt: null,
              validityMonths: hasExpiry
                ? watched.defaultValidityMonths ?? DEFAULT_SAFETY_CERT_VALIDITY_MONTHS
                : null,
              signerName: watched.signerName || 'TS. Nguyễn Văn Minh',
              signerTitle:
                watched.signerTitle || 'Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin',
              signatureMode: watched.signatureMode ?? 'QR_SEAL',
              accentColor: watched.accentColor || '#D99A2B',
              status: 'VALID',
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
