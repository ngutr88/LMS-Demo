'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  ShieldAlert,
} from 'lucide-react';
import { type CertificateDto } from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import {
  CertificateStatusBadge,
  SignatureModeBadge,
  resolveVerifyPath,
} from './cert-ops-helpers';
import { VbsCertificatePreview } from './VbsCertificatePreview';

export interface CertificateDetailModalProps {
  open: boolean;
  certificate: CertificateDto | null;
  accentColor?: string;
  downloading?: boolean;
  onClose: () => void;
  onDownloadPdf: (cert: CertificateDto) => void;
  onRequestRevoke?: (cert: CertificateDto) => void;
}

export function CertificateDetailModal({
  open,
  certificate,
  accentColor,
  downloading = false,
  onClose,
  onDownloadPdf,
  onRequestRevoke,
}: CertificateDetailModalProps) {
  const [copiedHash, setCopiedHash] = useState(false);

  if (!certificate) return null;

  const snap = certificate.snapshot;
  const verifyPath = resolveVerifyPath(certificate.certCode);
  const isRevoked = certificate.status === 'REVOKED';

  const handleCopyHash = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(certificate.verificationHash);
        setCopiedHash(true);
        toast.success('Đã sao chép mã băm SHA-256', certificate.verificationHash);
        window.setTimeout(() => setCopiedHash(false), 2000);
      }
    } catch {
      toast.warning('Không thể sao chép tự động', 'Vui lòng bôi đen chuỗi SHA-256 để sao chép.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Chi tiết chứng chỉ điện tử · ${certificate.certCode}`}
      description="Phôi chứng chỉ đóng băng snapshot bất biến tại thời điểm cấp kèm mã QR xác thực và chữ ký băm toàn vẹn SHA-256."
      maxWidthClassName="max-w-4xl"
      footer={
        <>
          <Link
            href={verifyPath}
            target="_blank"
            rel="noopener noreferrer"
            className="vbs-btn vbs-btn-secondary"
          >
            <ExternalLink className="h-4 w-4" />
            Mở trang xác thực QR công khai
          </Link>

          {onRequestRevoke && !isRevoked ? (
            <button
              type="button"
              onClick={() => onRequestRevoke(certificate)}
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-[10px] border border-danger/35 bg-danger-50 px-4 py-2 text-[13.5px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
            >
              <AlertOctagon className="h-4 w-4" />
              Thu hồi chứng chỉ
            </button>
          ) : null}

          <button
            type="button"
            disabled={isRevoked || downloading}
            onClick={() => onDownloadPdf(certificate)}
            title={
              isRevoked
                ? 'Chứng chỉ đã thu hồi bị khóa tải PDF theo quy định ATTT Cấp độ 2'
                : 'Tải tệp PDF chứng chỉ chuẩn in ấn A4'
            }
            className="vbs-btn vbs-btn-primary"
          >
            <Download className="h-4 w-4" />
            {downloading
              ? 'Đang kết xuất PDF…'
              : isRevoked
                ? 'Đã khóa tải PDF (Thu hồi)'
                : 'Tải PDF chứng chỉ'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Cảnh báo thu hồi nếu REVOKED */}
        {isRevoked ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-vbs border border-danger/35 bg-danger-50 p-4"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="min-w-0 text-[13px]">
              <div className="font-bold text-danger">
                Chứng chỉ này đã bị thu hồi và không còn giá trị pháp lý / sử dụng
              </div>
              <div className="mt-1 text-vbs-text">
                Lý do thu hồi:{' '}
                <strong>{certificate.revokedReason || 'Theo quyết định của Phòng Đào tạo VBS'}</strong>
              </div>
              <div className="mt-0.5 text-[12px] text-vbs-muted">
                Thời điểm thu hồi: {formatDateTimeVN(certificate.revokedAt)}
                {certificate.revokedByName ? ` · Người thực hiện: ${certificate.revokedByName}` : ''}
              </div>
            </div>
          </div>
        ) : null}

        {/* Bản xem trước Phôi chứng chỉ VBS */}
        <VbsCertificatePreview
          data={{
            certCode: certificate.certCode,
            titleText: snap.titleText,
            issuerName: snap.issuerName,
            holderFullName: snap.holderFullName,
            holderEmployeeCode: snap.holderEmployeeCode,
            orgName: snap.orgName,
            positionName: snap.positionName,
            courseTitle: snap.courseTitle,
            courseCode: snap.courseCode,
            classCode: snap.classCode,
            finalScore: snap.finalWeightedScore ?? snap.finalExamScore,
            issuedAt: certificate.issuedAt,
            expiresAt: certificate.expiresAt,
            validityMonths: certificate.validityMonths,
            signerName: snap.signerName,
            signerTitle: snap.signerTitle,
            signatureMode: certificate.signatureMode,
            accentColor,
            verificationHash: certificate.verificationHash,
            qrVerifyUrl: certificate.qrVerifyUrl,
            status: certificate.status,
          }}
        />

        {/* Bảng thông tin kỹ thuật & đối soát toàn vẹn */}
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-vbs-text">
              <FileCheck2 className="h-4 w-4 text-brand" />
              <span>Hồ sơ định danh &amp; Đối soát chữ ký số toàn vẹn</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CertificateStatusBadge
                status={certificate.status}
                expiresAt={certificate.expiresAt}
                isExpiringSoon={certificate.isExpiringSoon}
              />
              <SignatureModeBadge mode={certificate.signatureMode} />
            </div>
          </div>

          <dl className="grid gap-3 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Mã chứng chỉ định danh</dt>
              <dd className="mt-0.5 font-mono font-bold text-brand">{certificate.certCode}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Học viên được cấp</dt>
              <dd className="mt-0.5 font-semibold text-vbs-text">
                {snap.holderFullName}
                {snap.holderEmployeeCode ? ` (${snap.holderEmployeeCode})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Đơn vị công tác</dt>
              <dd className="mt-0.5 font-medium text-vbs-text">{snap.orgName}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Khóa học &amp; Lớp học</dt>
              <dd className="mt-0.5 font-medium text-vbs-text">
                {snap.courseTitle} ({snap.classCode})
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Ngày cấp — Thời hạn hiệu lực</dt>
              <dd className="mt-0.5 font-medium text-vbs-text">
                {formatDateVN(certificate.issuedAt)} →{' '}
                {certificate.expiresAt
                  ? `${formatDateVN(certificate.expiresAt)}${
                      certificate.validityMonths
                        ? ` (${formatNumberVN(certificate.validityMonths, 0)} tháng)`
                        : ''
                    }`
                  : 'Không thời hạn'}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] text-vbs-muted">Mẫu phôi áp dụng</dt>
              <dd className="mt-0.5 font-medium text-vbs-text">{snap.templateName}</dd>
            </div>
          </dl>

          <div className="mt-3.5 border-t border-vbs-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-vbs-muted">
                Mã băm kiểm chứng toàn vẹn tệp PDF (SHA-256):
              </span>
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="inline-flex items-center gap-1.5 rounded-md border border-vbs-border bg-white px-2.5 py-1 text-[11.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
              >
                {copiedHash ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép SHA-256</span>
                  </>
                )}
              </button>
            </div>
            <code className="mt-1.5 block break-all rounded-lg border border-vbs-border bg-white px-3 py-2 font-mono text-[12px] text-vbs-text">
              {certificate.verificationHash}
            </code>
          </div>
        </div>
      </div>
    </Modal>
  );
}
