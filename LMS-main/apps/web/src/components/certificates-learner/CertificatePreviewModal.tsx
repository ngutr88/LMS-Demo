'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { CertificateDiplomaFrame } from './CertificateDiplomaFrame';
import { InternalQrCodeSvg } from './InternalQrCodeSvg';
import { buildInternalVerifyPath, getCertificateExpiryInfo } from './cert-utils';

export interface CertificatePreviewModalProps {
  certificate: CertificateDto | null;
  open: boolean;
  downloading?: boolean;
  onClose: () => void;
  onDownloadPdf: (cert: CertificateDto) => void;
}

export function CertificatePreviewModal({
  certificate,
  open,
  downloading = false,
  onClose,
  onDownloadPdf,
}: CertificatePreviewModalProps) {
  if (!certificate) return null;

  const isRevoked = certificate.status === 'REVOKED';
  const isExpired = certificate.status === 'EXPIRED';
  const expiryInfo = getCertificateExpiryInfo(certificate);
  const verifyPath = buildInternalVerifyPath(certificate.certCode);
  const qrPayload = certificate.qrVerifyUrl || verifyPath;

  const handleCopyVerifyLink = async () => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const fullUrl = `${origin}${verifyPath}`;
      await navigator.clipboard.writeText(fullUrl);
      toast.success(
        'Đã sao chép đường dẫn xác thực',
        `Liên kết tra cứu ${verifyPath} đã được lưu vào bộ nhớ tạm.`
      );
    } catch {
      toast.info('Đường dẫn tra cứu chứng chỉ', verifyPath);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Xem trước & Xác thực Chứng chỉ Điện tử VBS"
      description="Phê duyệt và đóng dấu xác thực số bởi Trường Quản trị Kinh doanh — Vinacomin (TKV)"
      maxWidthClassName="max-w-5xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary text-[13px]"
          >
            Đóng cửa sổ
          </button>

          {!isRevoked ? (
            <button
              type="button"
              disabled={downloading}
              onClick={() => onDownloadPdf(certificate)}
              className="vbs-btn vbs-btn-primary text-[13px]"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Tải chứng chỉ PDF</span>
            </button>
          ) : null}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Cột trái (8/12): Phôi Chứng chỉ Điện tử VBS cỡ lớn */}
        <div className="lg:col-span-8">
          <CertificateDiplomaFrame certificate={certificate} variant="full" />
        </div>

        {/* Cột phải (4/12): Khối Xác thực Mã QR Nội bộ & Hash SHA-256 */}
        <aside className="flex flex-col justify-between rounded-vbs border border-vbs-border bg-vbs-surface2 p-4 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="brand">
                <ShieldCheck className="h-3.5 w-3.5" />
                Xác thực QR nội bộ TKV
              </Badge>
              <Badge
                variant={
                  isRevoked || isExpired
                    ? 'danger'
                    : expiryInfo.isExpiringSoon
                      ? 'warning'
                      : 'success'
                }
              >
                {CERTIFICATE_STATUS_LABELS_VN[certificate.status]}
              </Badge>
            </div>

            {/* Khung QR SVG nội bộ */}
            <div className="flex flex-col items-center rounded-vbs border border-vbs-border bg-vbs-surface p-4 text-center shadow-sm">
              <InternalQrCodeSvg
                value={qrPayload}
                size={148}
                showCenterBadge
                ariaLabel={`Mã QR tra cứu công khai chứng chỉ ${certificate.certCode}`}
              />
              <div className="mt-2.5 font-mono text-[14px] font-bold text-vbs-text">
                {certificate.certCode}
              </div>
              <Link
                href={verifyPath}
                className="mt-1 inline-flex items-center gap-1 rounded bg-brand-50 px-2.5 py-1 font-mono text-[11.5px] font-semibold text-brand hover:underline"
              >
                <span>{verifyPath}</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              <p className="mt-2 text-[11.5px] leading-relaxed text-vbs-muted">
                Quét mã QR hoặc mở đường dẫn tra cứu công khai để kiểm chứng tức thời hiệu lực chứng chỉ đào tạo VBS — TKV.
              </p>
            </div>

            {/* Chi tiết chữ ký số & mã băm SHA-256 */}
            <dl className="space-y-2.5 rounded-vbs border border-vbs-border bg-vbs-surface p-3.5 text-[12px]">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-vbs-muted">Phương thức ký:</dt>
                <dd className="text-right font-semibold text-vbs-text">
                  {CERTIFICATE_SIGNATURE_MODE_LABELS_VN[certificate.signatureMode]}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-vbs-muted">Ngày cấp:</dt>
                <dd className="text-right font-semibold text-vbs-text tabular-nums">
                  {formatDateVN(certificate.issuedAt)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-vbs-muted">Hiệu lực đến:</dt>
                <dd className="text-right font-semibold text-vbs-text tabular-nums">
                  {certificate.expiresAt
                    ? formatDateVN(certificate.expiresAt)
                    : 'Không thời hạn'}
                </dd>
              </div>
              <div className="border-t border-vbs-border pt-2">
                <dt className="flex items-center gap-1 text-[11px] font-semibold text-vbs-muted">
                  <Fingerprint className="h-3.5 w-3.5 text-brand" />
                  Mã băm toàn vẹn (SHA-256):
                </dt>
                <dd className="mt-1 break-all rounded bg-vbs-surface2 px-2 py-1 font-mono text-[10.5px] text-vbs-muted">
                  {certificate.verificationHash}
                </dd>
              </div>
            </dl>

            {/* Cảnh báo sắp hết hạn hoặc bị thu hồi */}
            {expiryInfo.isExpiringSoon ? (
              <div className="flex items-start gap-2 rounded-vbs-sm border border-warning/40 bg-warning-50 p-3 text-[12px] text-[#8C5A08]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C67D0A]" />
                <div>
                  <strong>{expiryInfo.expiryDetailText}.</strong> Vui lòng liên hệ CBQL Đào tạo đơn vị để đăng ký kỳ tái sát hạch định kỳ.
                </div>
              </div>
            ) : null}

            {isRevoked ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-vbs-sm border border-danger/35 bg-danger-50 p-3 text-[12px] text-danger"
              >
                <Ban className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div className="font-bold">Chứng chỉ đã bị thu hồi — Khóa tải tệp PDF</div>
                  {certificate.revokedAt ? (
                    <div className="mt-0.5 text-[11.5px]">
                      Thời điểm thu hồi: {formatDateTimeVN(certificate.revokedAt)}
                    </div>
                  ) : null}
                  {certificate.revokedReason ? (
                    <div className="mt-0.5 text-[11.5px]">
                      Lý do: {certificate.revokedReason}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-vbs-sm border border-success/25 bg-success-50 px-3 py-2 text-[11.5px] font-medium text-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Hồ sơ snapshot bất biến đã được xác thực toàn vẹn.</span>
              </div>
            )}
          </div>

          {/* Nhóm nút thao tác nhanh bên dưới QR */}
          <div className="mt-4 grid gap-2">
            <button
              type="button"
              onClick={() => void handleCopyVerifyLink()}
              className="vbs-btn vbs-btn-secondary w-full text-[12.5px]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Sao chép liên kết xác thực</span>
            </button>

            <Link
              href={verifyPath}
              className="vbs-btn vbs-btn-secondary w-full text-[12.5px]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Mở trang tra cứu công khai</span>
            </Link>

            {!isRevoked ? (
              <button
                type="button"
                disabled={downloading}
                onClick={() => onDownloadPdf(certificate)}
                className="vbs-btn vbs-btn-primary w-full text-[13px]"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Tải chứng chỉ PDF</span>
              </button>
            ) : null}
          </div>
        </aside>
      </div>
    </Modal>
  );
}
