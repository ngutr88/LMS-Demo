'use client';

import React from 'react';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  type CertificateDto,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { InternalQrCodeSvg } from './InternalQrCodeSvg';
import { buildInternalVerifyPath } from './cert-utils';
import { cn } from '@/lib/cn';

export interface CertificateDiplomaFrameProps {
  certificate: CertificateDto;
  /** Chế độ thu gọn cho cột xem trước bên phải hoặc mở rộng cho Modal */
  variant?: 'compact' | 'full';
  className?: string;
}

/**
 * Phôi Chứng chỉ Điện tử chuẩn Trường Quản trị Kinh doanh — Vinacomin (VBS — TKV)
 * Tái hiện quốc hiệu, tiêu ngữ, viền hoa văn vàng kim (#D99A2B), dấu xác nhận số và QR SVG nội bộ.
 */
export function CertificateDiplomaFrame({
  certificate,
  variant = 'full',
  className,
}: CertificateDiplomaFrameProps) {
  const { snapshot } = certificate;
  const isCompact = variant === 'compact';
  const isRevoked = certificate.status === 'REVOKED';
  const isExpired = certificate.status === 'EXPIRED';
  const verifyPath = buildInternalVerifyPath(certificate.certCode);
  const qrPayload = certificate.qrVerifyUrl || verifyPath;

  const issuerTitle =
    snapshot?.issuerName || 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)';
  const certHeadingTitle = snapshot?.titleText || 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC';
  const signerTitle =
    snapshot?.signerTitle || 'Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin';
  const signerName = snapshot?.signerName || 'TS. Nguyễn Văn Minh';

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[10px] border-2 border-[#D4A64A] bg-gradient-to-b from-[#FFFDF8] via-[#FEFAF0] to-[#FDF6E4] shadow-[0_6px_22px_rgba(140,102,25,0.12)]',
        isCompact ? 'p-2' : 'p-3 sm:p-4',
        className
      )}
    >
      {/* Khung viền kép bên trong */}
      <div
        className={cn(
          'relative border border-[#E2BE74] text-center text-[#232E42]',
          isCompact ? 'px-3.5 py-4' : 'px-5 py-6 sm:px-8 sm:py-7'
        )}
      >
        {/* 4 góc trang trí vàng kim chuẩn phôi bằng VBS */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1.5 top-1.5 h-4 w-4 border-l-2 border-t-2 border-[#C89738]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1.5 top-1.5 h-4 w-4 border-r-2 border-t-2 border-[#C89738]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 left-1.5 h-4 w-4 border-b-2 border-l-2 border-[#C89738]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 right-1.5 h-4 w-4 border-b-2 border-r-2 border-[#C89738]"
        />

        {/* Dấu chéo cảnh báo nếu chứng chỉ đã thu hồi hoặc hết hiệu lực */}
        {isRevoked ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="-rotate-12 rounded-lg border-4 border-danger/60 bg-white/80 px-5 py-2 text-[18px] font-bold uppercase tracking-[0.16em] text-danger sm:text-[24px]">
              ĐÃ THU HỒI HIỆU LỰC
            </span>
          </div>
        ) : isExpired ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="-rotate-12 rounded-lg border-2 border-warning/60 bg-white/75 px-4 py-1.5 text-[15px] font-bold uppercase tracking-[0.14em] text-[#B4791A] sm:text-[19px]">
              HẾT THỜI HẠN HIỆU LỰC
            </span>
          </div>
        ) : null}

        {/* Quốc hiệu & Tiêu ngữ */}
        <div
          className={cn(
            'font-bold uppercase tracking-[0.05em] text-[#364153]',
            isCompact ? 'text-[9.5px]' : 'text-[11px] sm:text-[12px]'
          )}
        >
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div
          className={cn(
            'font-semibold text-vbs-muted',
            isCompact ? 'text-[9px]' : 'text-[10.5px] sm:text-[11.5px]'
          )}
        >
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div className="mx-auto mb-2.5 mt-1 h-[1px] w-24 bg-[#D4A64A]/70" />

        {/* Đơn vị phát hành Trường VBS — TKV */}
        <div className="mb-2.5 inline-flex items-center justify-center gap-2">
          <img
            src="/logo-school-round.png"
            alt="Logo Trường Quản trị Kinh doanh Vinacomin"
            className={cn(
              'rounded-full object-contain',
              isCompact ? 'h-5 w-5' : 'h-7 w-7'
            )}
          />
          <span
            className={cn(
              'font-bold uppercase tracking-[0.03em] text-brand',
              isCompact ? 'text-[9.5px]' : 'text-[11.5px] sm:text-[12.5px]'
            )}
          >
            {issuerTitle}
          </span>
        </div>

        {/* Danh hiệu Chứng chỉ */}
        <div
          className={cn(
            'font-bold uppercase tracking-[0.08em] text-[#B7811E]',
            isCompact ? 'text-[18px]' : 'mt-1 text-[22px] sm:text-[26px]'
          )}
        >
          CHỨNG CHỈ
        </div>
        <div
          className={cn(
            'font-semibold uppercase tracking-[0.04em] text-[#8C6214]',
            isCompact ? 'mb-1 text-[9px]' : 'mb-1.5 text-[10.5px]'
          )}
        >
          {certHeadingTitle}
        </div>

        {/* Tên khóa học */}
        <div
          className={cn(
            'mx-auto max-w-xl font-bold uppercase leading-snug text-brand',
            isCompact ? 'mb-2 text-[12px]' : 'mb-3 text-[14.5px] sm:text-[16.5px]'
          )}
        >
          {snapshot?.courseTitle ?? 'Chương trình Đào tạo Nghiệp vụ TKV'}
        </div>

        {/* Học viên được cấp */}
        <div className={cn('text-vbs-muted', isCompact ? 'text-[10px]' : 'text-[11.5px]')}>
          Chứng nhận học viên
        </div>
        <div
          className={cn(
            'font-bold tracking-tight text-[#141E30]',
            isCompact ? 'my-0.5 text-[16.5px]' : 'my-1 text-[20px] sm:text-[23px]'
          )}
        >
          {snapshot?.holderFullName ?? 'Học viên VBS'}
        </div>
        <div
          className={cn(
            'font-medium text-[#4A5568]',
            isCompact ? 'mb-2 text-[10px]' : 'mb-2.5 text-[12px]'
          )}
        >
          {snapshot?.holderEmployeeCode ? `Mã NV: ${snapshot.holderEmployeeCode} · ` : ''}
          {snapshot?.positionName ? `${snapshot.positionName} · ` : ''}
          {snapshot?.orgName ?? 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam'}
        </div>

        {/* Mô tả công nhận hoàn thành */}
        <p
          className={cn(
            'mx-auto max-w-lg leading-relaxed text-vbs-muted',
            isCompact ? 'mb-2 text-[9.5px]' : 'mb-3 text-[11.5px] sm:text-[12px]'
          )}
        >
          Đã hoàn thành chương trình đào tạo lớp{' '}
          <strong className="font-semibold text-[#232E42]">
            {snapshot?.classCode ?? 'VBS'}
          </strong>
          {snapshot?.estimatedHours
            ? ` (${formatNumberVN(snapshot.estimatedHours, 0)} giờ chuẩn)`
            : ''}
          {snapshot?.finalWeightedScore !== null && snapshot?.finalWeightedScore !== undefined
            ? `, đạt điểm tổng kết ${formatNumberVN(snapshot.finalWeightedScore, 2)}`
            : ''}{' '}
          và đạt yêu cầu sát hạch theo quy định của Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam.
        </p>

        {/* Mã định danh chứng chỉ */}
        <div
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border border-[#E2BE74] bg-white/85 px-3 py-0.5 font-mono font-bold text-[#232E42]',
            isCompact ? 'mb-2.5 text-[10px]' : 'mb-4 text-[12px]'
          )}
        >
          <span>Số hiệu:</span>
          <span className="text-brand">{certificate.certCode}</span>
        </div>

        {/* Chân phôi: Ngày cấp, Hiệu lực, QR SVG & Con dấu xác nhận số */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-dashed border-[#E2CE9F] pt-3 text-left">
          <div className={cn('space-y-1 text-[#4A5568]', isCompact ? 'text-[9.5px]' : 'text-[11.5px]')}>
            <div>
              Ngày cấp:{' '}
              <strong className="font-semibold text-[#1A2233]">
                {formatDateVN(certificate.issuedAt)}
              </strong>
            </div>
            <div>
              Thời hạn hiệu lực:{' '}
              <strong className="font-semibold text-[#1A2233]">
                {certificate.expiresAt
                  ? formatDateVN(certificate.expiresAt)
                  : 'Không thời hạn'}
              </strong>
              {certificate.validityMonths ? ` (${certificate.validityMonths} tháng)` : ''}
            </div>
            <div className="pt-1 flex items-center gap-2">
              <InternalQrCodeSvg
                value={qrPayload}
                size={isCompact ? 34 : 48}
                ariaLabel={`Mã QR tra cứu chứng chỉ ${certificate.certCode}`}
              />
              <div className="leading-tight">
                <div className="font-semibold text-brand">
                  {isCompact ? 'QR Xác thực VBS' : 'Xác thực điện tử VBS'}
                </div>
                <div className="font-mono text-[9.5px] text-vbs-muted">{verifyPath}</div>
              </div>
            </div>
          </div>

          {/* Khối Ký số & Con dấu đỏ VBS · TKV */}
          <div className="ml-auto text-center">
            <div
              className={cn(
                'max-w-[190px] font-bold uppercase leading-tight text-[#364153]',
                isCompact ? 'text-[8.5px]' : 'text-[10px]'
              )}
            >
              {signerTitle}
            </div>

            <div
              className={cn(
                'mx-auto my-1.5 grid -rotate-12 place-items-center rounded-full border-2 border-dashed font-bold uppercase leading-tight',
                isRevoked
                  ? 'border-vbs-faint text-vbs-faint'
                  : 'border-[#D03030]/80 bg-[#D03030]/[0.05] text-[#C82828]',
                isCompact ? 'h-11 w-11 text-[7px]' : 'h-14 w-14 text-[8px]'
              )}
              title={CERTIFICATE_SIGNATURE_MODE_LABELS_VN[certificate.signatureMode]}
            >
              <span>
                VBS · TKV
                <br />
                {isRevoked ? 'THU HỒI' : 'ĐÃ KÝ SỐ'}
              </span>
            </div>

            <div
              className={cn(
                'font-bold text-brand',
                isCompact ? 'text-[10px]' : 'text-[12px]'
              )}
            >
              {signerName}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
