'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  Ban,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
} from '@lms/shared-types';
import { formatDateVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { buildInternalVerifyPath, getCertificateExpiryInfo } from './cert-utils';
import { cn } from '@/lib/cn';

export interface LearnerCertificateCardProps {
  certificate: CertificateDto;
  selected?: boolean;
  downloading?: boolean;
  onSelect?: (cert: CertificateDto) => void;
  onPreview: (cert: CertificateDto) => void;
  onDownloadPdf: (cert: CertificateDto) => void;
}

export function LearnerCertificateCard({
  certificate,
  selected = false,
  downloading = false,
  onSelect,
  onPreview,
  onDownloadPdf,
}: LearnerCertificateCardProps) {
  const { snapshot } = certificate;
  const expiryInfo = getCertificateExpiryInfo(certificate);
  const isRevoked = certificate.status === 'REVOKED';
  const isExpired = certificate.status === 'EXPIRED';
  const verifyPath = buildInternalVerifyPath(certificate.certCode);

  return (
    <article
      onClick={() => onSelect?.(certificate)}
      className={cn(
        'group relative flex flex-col justify-between overflow-hidden rounded-vbs border bg-vbs-surface p-4 shadow-vbs transition-all duration-150 sm:p-5',
        onSelect ? 'cursor-pointer' : '',
        selected
          ? 'border-brand ring-2 ring-brand/15 bg-gradient-to-br from-white via-white to-brand-50/40'
          : 'border-vbs-border hover:border-brand/50',
        isRevoked ? 'bg-danger-50/20' : ''
      )}
    >
      {/* Dải màu nhấn đỉnh thẻ theo trạng thái hiệu lực */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 top-0 h-1',
          isRevoked || isExpired
            ? 'bg-danger'
            : expiryInfo.isExpiringSoon
              ? 'bg-accent'
              : 'bg-gradient-to-r from-brand via-brand-500 to-accent'
        )}
      />

      <div>
        {/* Hàng đầu: Phôi thu nhỏ + Mã VBS-YYYY-XXXX + Trạng thái */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-3">
            {/* Biểu tượng phôi chứng chỉ VBS thu nhỏ sang trọng */}
            <div
              aria-hidden="true"
              className={cn(
                'flex h-11 w-14 shrink-0 flex-col items-center justify-between rounded-[6px] border p-1.5 shadow-inner',
                isRevoked
                  ? 'border-danger/35 bg-danger-50/60'
                  : 'border-[#D9B468] bg-[#FFFDF8]'
              )}
            >
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  isRevoked ? 'bg-danger' : 'bg-brand'
                )}
              />
              <span
                className={cn(
                  'h-[2.5px] w-4/5 rounded-full',
                  isRevoked ? 'bg-danger/50' : 'bg-accent'
                )}
              />
              <span className="h-[2px] w-3/5 rounded-full bg-[#9DB2D4]" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#E2BE74]/70 bg-[#FBF3E3] px-2 py-0.5 font-mono text-[12px] font-bold tracking-tight text-[#8C5E0B]">
                  <Award className="h-3.5 w-3.5 text-accent" />
                  {certificate.certCode}
                </span>
                {snapshot?.programCategory ? (
                  <span className="rounded-md bg-vbs-bg px-2 py-0.5 text-[11px] font-medium text-vbs-muted">
                    {snapshot.programCategory}
                  </span>
                ) : null}
              </div>
              <div className="mt-1 text-[11.5px] text-vbs-faint">
                Lớp: <strong className="font-semibold text-vbs-muted">{snapshot?.classCode}</strong>
                {snapshot?.courseCode ? ` · Mã học phần: ${snapshot.courseCode}` : ''}
              </div>
            </div>
          </div>

          {/* Nhãn trạng thái VALID / EXPIRED / REVOKED */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={
                isRevoked || isExpired
                  ? 'danger'
                  : 'success'
              }
            >
              {CERTIFICATE_STATUS_LABELS_VN[certificate.status]}
            </Badge>
            {expiryInfo.isExpiringSoon ? (
              <Badge variant="warning">
                <Clock className="h-3 w-3" />
                Sắp hết hạn
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Tên khóa học */}
        <h3 className="mt-3 text-[15.5px] font-bold leading-snug text-vbs-text group-hover:text-brand">
          {snapshot?.courseTitle ?? 'Chứng chỉ Đào tạo Nghiệp vụ VBS — TKV'}
        </h3>

        {/* Thông tin thời gian cấp & hiệu lực */}
        <dl className="mt-3 grid grid-cols-1 gap-2 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12.5px] sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-brand" />
            <div>
              <dt className="text-[11px] text-vbs-faint">Ngày cấp chứng chỉ</dt>
              <dd className="font-semibold text-vbs-text tabular-nums">
                {formatDateVN(certificate.issuedAt)}
              </dd>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Clock
              className={cn(
                'h-4 w-4 shrink-0',
                isRevoked || isExpired
                  ? 'text-danger'
                  : expiryInfo.isExpiringSoon
                    ? 'text-[#B4791A]'
                    : 'text-success'
              )}
            />
            <div>
              <dt className="text-[11px] text-vbs-faint">Thời hạn hiệu lực</dt>
              <dd className="font-semibold text-vbs-text tabular-nums">
                {certificate.expiresAt
                  ? formatDateVN(certificate.expiresAt)
                  : 'Vô thời hạn'}
                {certificate.validityMonths ? (
                  <span className="ml-1 font-normal text-vbs-muted">
                    ({certificate.validityMonths} tháng)
                  </span>
                ) : null}
              </dd>
            </div>
          </div>
        </dl>

        {/* Cảnh báo nổi bật nếu còn <= 60 ngày với chứng chỉ ATLĐ / định kỳ */}
        {expiryInfo.isExpiringSoon ? (
          <div
            role="status"
            className="mt-3 flex items-start gap-2.5 rounded-vbs-sm border border-warning/40 bg-warning-50 px-3 py-2.5 text-[12px] text-[#8C5A08]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C67D0A]" />
            <div className="leading-relaxed">
              <strong className="font-bold">
                {expiryInfo.isSafetyPeriodicCert
                  ? 'Cảnh báo hạn tái sát hạch ATLĐ định kỳ: '
                  : 'Cảnh báo sắp hết hiệu lực: '}
              </strong>
              <span>
                {expiryInfo.daysRemaining !== null
                  ? `Còn ${expiryInfo.daysRemaining} ngày hiệu lực. `
                  : 'Chứng chỉ còn dưới 60 ngày hiệu lực. '}
                Vui lòng chủ động đăng ký lớp huấn luyện, tái sát hạch để duy trì điều kiện làm việc.
              </span>
            </div>
          </div>
        ) : null}

        {/* Thông tin thu hồi nếu REVOKED */}
        {isRevoked ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3 py-2.5 text-[12px] text-danger"
          >
            <Ban className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="leading-relaxed">
              <strong className="font-bold">Chứng chỉ đã bị thu hồi</strong>
              {certificate.revokedAt ? ` ngày ${formatDateVN(certificate.revokedAt)}` : ''}
              {certificate.revokedReason ? `: ${certificate.revokedReason}` : '.'}
            </div>
          </div>
        ) : null}
      </div>

      {/* Hàng chân thẻ: Xác thực số & Nút thao tác */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-vbs-border pt-3">
        <div className="flex items-center gap-1.5 text-[11.5px] text-vbs-muted">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" />
          <span className="truncate">
            {CERTIFICATE_SIGNATURE_MODE_LABELS_VN[certificate.signatureMode]}
          </span>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <Link
            href={verifyPath}
            title={`Mở cổng xác thực công khai ${verifyPath}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-2.5 text-[12px] font-semibold text-vbs-muted transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Tra cứu QR</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </Link>

          <button
            type="button"
            onClick={() => onPreview(certificate)}
            className="inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[12px] font-semibold text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Xem phôi</span>
          </button>

          {!isRevoked ? (
            <button
              type="button"
              disabled={downloading}
              onClick={() => onDownloadPdf(certificate)}
              className="inline-flex h-8 items-center gap-1.5 rounded-vbs-sm bg-brand px-3 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Tải PDF</span>
            </button>
          ) : (
            <span
              title="Chứng chỉ đã bị thu hồi nên chức năng tải bản PDF bị khóa"
              className="inline-flex h-8 cursor-not-allowed items-center gap-1.5 rounded-vbs-sm border border-danger/25 bg-danger-50 px-2.5 text-[11.5px] font-semibold text-danger/80"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Khóa tải PDF</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
