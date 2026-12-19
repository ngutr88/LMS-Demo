'use client';

import React from 'react';
import { Award, ShieldCheck } from 'lucide-react';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  type CertificateSignatureMode,
  type CertificateStatus,
} from '@lms/shared-types';
import { formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { cn } from '@/lib/cn';
import { QrCodeSvg } from './QrCodeSvg';
import { resolveQrPayload, resolveVerifyPath } from './cert-ops-helpers';

export interface VbsCertificatePreviewData {
  certCode: string;
  titleText: string;
  issuerName: string;
  holderFullName: string;
  holderEmployeeCode?: string | null;
  orgName: string;
  positionName?: string | null;
  courseTitle: string;
  courseCode?: string | null;
  classCode?: string | null;
  finalScore?: number | null;
  issuedAt: string;
  expiresAt?: string | null;
  validityMonths?: number | null;
  signerName: string;
  signerTitle: string;
  signatureMode?: CertificateSignatureMode;
  accentColor?: string;
  verificationHash?: string | null;
  qrVerifyUrl?: string | null;
  status?: CertificateStatus;
}

/**
 * Phôi Chứng chỉ Điện tử chuẩn Trường Quản trị Kinh doanh — Vinacomin (VBS — TKV).
 * Dùng chung cho cả Xem chi tiết chứng chỉ đã cấp (Tab 1) và Xem trước trực tiếp khi thiết kế mẫu phôi (Tab 2).
 */
export function VbsCertificatePreview({
  data,
  compact = false,
  className,
}: {
  data: VbsCertificatePreviewData;
  compact?: boolean;
  className?: string;
}) {
  const accent = /^#[0-9A-Fa-f]{6}$/.test(data.accentColor ?? '')
    ? (data.accentColor as string)
    : '#D99A2B';
  const status = data.status ?? 'VALID';
  const qrValue = resolveQrPayload(data.certCode, data.qrVerifyUrl);
  const verifyPath = resolveVerifyPath(data.certCode);
  const shortHash = data.verificationHash
    ? `${data.verificationHash.slice(0, 14)}…${data.verificationHash.slice(-10)}`
    : 'sha256:9f86d081884c…7a2b5e4c10';

  const expiryDisplay = data.expiresAt
    ? formatDateVN(data.expiresAt)
    : data.validityMonths && data.validityMonths > 0
      ? `${formatNumberVN(data.validityMonths, 0)} tháng kể từ ngày cấp`
      : 'Không thời hạn';

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[14px] border-2 bg-gradient-to-br from-[#FFFDF8] via-[#FFFFFF] to-[#F3F7FD] p-3 shadow-vbs',
        className
      )}
      style={{ borderColor: accent }}
    >
      {/* Viền hoa văn kép bên trong */}
      <div
        className={cn(
          'relative rounded-[10px] border border-brand/25 bg-white/85',
          compact ? 'px-4 py-4' : 'px-6 py-6 sm:px-8 sm:py-7'
        )}
      >
        {/* 4 Góc trang trí màu nhấn vàng đồng VBS */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2"
          style={{ borderColor: accent }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2"
          style={{ borderColor: accent }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2"
          style={{ borderColor: accent }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2"
          style={{ borderColor: accent }}
        />

        {/* Dấu đóng chéo khi ĐÃ THU HỒI hoặc HẾT HIỆU LỰC */}
        {status === 'REVOKED' ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <div className="-rotate-12 rounded-xl border-4 border-danger/70 bg-white/85 px-6 py-2 text-center text-[22px] font-extrabold uppercase tracking-[0.18em] text-danger shadow-sm sm:text-[28px]">
              ĐÃ BỊ THU HỒI
            </div>
          </div>
        ) : status === 'EXPIRED' ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <div className="-rotate-12 rounded-xl border-4 border-warning/80 bg-white/85 px-6 py-2 text-center text-[20px] font-extrabold uppercase tracking-[0.16em] text-[#B4791A] shadow-sm sm:text-[26px]">
              ĐÃ HẾT HIỆU LỰC
            </div>
          </div>
        ) : null}

        {/* Quốc hiệu & Đầu trang Trường VBS — TKV */}
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-2.5">
            <img
              src="/logo-school-round.png"
              alt="Biểu trưng Trường VBS"
              className={cn(
                'rounded-full border border-vbs-border bg-white object-contain p-0.5',
                compact ? 'h-10 w-10' : 'h-12 w-12'
              )}
            />
            <div className="text-left">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-vbs-muted sm:text-[11px]">
                TẬP ĐOÀN CÔNG NGHIỆP THAN - KHOÁNG SẢN VIỆT NAM (TKV)
              </div>
              <div
                className={cn(
                  'font-bold uppercase tracking-wide text-brand',
                  compact ? 'text-[11.5px]' : 'text-[13px] sm:text-[14px]'
                )}
              >
                {data.issuerName || 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)'}
              </div>
            </div>
          </div>

          <div
            className="my-3 h-[2px] w-28 rounded-full"
            style={{ backgroundColor: accent }}
          />

          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-vbs-muted">
            <Award className="h-3.5 w-3.5" style={{ color: accent }} />
            <span>Văn bằng · Chứng chỉ đào tạo điện tử</span>
          </div>

          <h3
            className={cn(
              'mt-1.5 font-bold uppercase tracking-wide text-brand',
              compact ? 'text-[16px]' : 'text-[19px] sm:text-[22px]'
            )}
          >
            {data.titleText || 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC'}
          </h3>

          <p className="mt-2 text-[12px] text-vbs-muted">Trân trọng chứng nhận học viên:</p>

          <div
            className={cn(
              'mt-1 font-bold text-vbs-text',
              compact ? 'text-[18px]' : 'text-[21px] sm:text-[24px]'
            )}
          >
            {data.holderFullName}
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12.5px] text-vbs-muted">
            {data.holderEmployeeCode ? (
              <span>
                Mã nhân viên: <strong className="text-vbs-text">{data.holderEmployeeCode}</strong>
              </span>
            ) : null}
            <span>
              Đơn vị: <strong className="text-vbs-text">{data.orgName}</strong>
            </span>
            {data.positionName ? (
              <span>
                Chức danh: <strong className="text-vbs-text">{data.positionName}</strong>
              </span>
            ) : null}
          </div>

          <p className="mt-3 text-[12px] text-vbs-muted">
            Đã hoàn thành chương trình đào tạo và đạt yêu cầu sát hạch khóa học:
          </p>

          <div
            className={cn(
              'mt-1 max-w-xl font-bold text-brand',
              compact ? 'text-[14.5px]' : 'text-[16px] sm:text-[17.5px]'
            )}
          >
            {data.courseTitle}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[12px] text-vbs-muted">
            {data.courseCode ? <span>Mã khóa: {data.courseCode}</span> : null}
            {data.classCode ? <span>Lớp: {data.classCode}</span> : null}
            {typeof data.finalScore === 'number' ? (
              <span>
                Điểm tổng kết:{' '}
                <strong className="vbs-tabular text-vbs-text">
                  {formatNumberVN(data.finalScore, 2)}/10
                </strong>
              </span>
            ) : null}
          </div>
        </div>

        {/* Chân phôi: QR Xác thực nội bộ + Con dấu số & Chữ ký */}
        <div
          className={cn(
            'mt-5 grid gap-4 border-t border-dashed border-vbs-border pt-4',
            compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-12'
          )}
        >
          <div
            className={cn(
              'flex items-center gap-3',
              compact ? '' : 'sm:col-span-7'
            )}
          >
            <div className="rounded-lg border border-vbs-border bg-white p-1.5 shadow-sm">
              <QrCodeSvg
                value={qrValue}
                size={compact ? 74 : 88}
                ariaLabel={`Mã QR xác thực chứng chỉ ${data.certCode}`}
              />
            </div>
            <div className="min-w-0 text-left text-[11.5px] leading-relaxed">
              <div className="font-mono text-[13px] font-bold text-brand">{data.certCode}</div>
              <div className="text-vbs-muted">
                Ngày cấp: <strong className="text-vbs-text">{formatDateVN(data.issuedAt)}</strong>
              </div>
              <div className="text-vbs-muted">
                Hiệu lực đến: <strong className="text-vbs-text">{expiryDisplay}</strong>
              </div>
              <div className="truncate font-mono text-[10.5px] text-vbs-faint" title={verifyPath}>
                Tra cứu QR: {verifyPath}
              </div>
              <div
                className="truncate font-mono text-[10px] text-vbs-faint"
                title={data.verificationHash ?? shortHash}
              >
                SHA-256: {shortHash}
              </div>
            </div>
          </div>

          <div
            className={cn(
              'flex flex-col items-center justify-between text-center sm:items-end sm:text-right',
              compact ? '' : 'sm:col-span-5'
            )}
          >
            <div className="text-[11.5px] font-semibold text-vbs-muted">
              {data.signerTitle || 'Hiệu trưởng Trường Quản trị Kinh doanh — Vinacomin'}
            </div>

            <div
              className="my-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold"
              style={{
                borderColor: `${accent}66`,
                backgroundColor: '#FBF3E3',
                color: '#8F5E0E',
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>
                {CERTIFICATE_SIGNATURE_MODE_LABELS_VN[data.signatureMode ?? 'QR_SEAL']}
              </span>
            </div>

            <div className="text-[13.5px] font-bold text-vbs-text">
              {data.signerName || 'TS. Nguyễn Văn Minh'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
