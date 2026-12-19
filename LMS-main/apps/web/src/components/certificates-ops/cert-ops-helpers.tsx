'use client';

import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  CERT_EXPIRING_SOON_DAYS,
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  CERTIFICATE_STATUS_LABELS_VN,
  COMPLETION_DECISION_LABELS_VN,
  COMPLETION_PROPOSAL_LABELS_VN,
  type CertificateDto,
  type CertificateSignatureMode,
  type CertificateStatus,
  type CompletionDecision,
  type CompletionProposal,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

/**
 * Giải mã chuỗi Base64 PDF từ API downloadCertificatePdf và tải tệp .pdf thật về máy người dùng.
 */
export function downloadPdfFromBase64(pdfBase64: string, fileName: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = pdfBase64.includes(',') ? pdfBase64.split(',')[1] ?? '' : pdfBase64;
  const binary = window.atob(cleaned.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1500);
}

/**
 * Tính số ngày còn lại đến ngày hết hạn chứng chỉ (âm nếu đã quá hạn, null nếu vô thời hạn).
 */
export function getDaysUntilExpiry(expiresAt: string | null | undefined): number | null {
  if (!expiresAt) return null;
  const targetMs = Date.parse(expiresAt);
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Kiểm tra chứng chỉ còn hiệu lực nhưng sắp hết hạn trong vòng <= 60 ngày (cảnh báo tái sát hạch ATLĐ).
 */
export function isCertificateExpiringSoon(
  cert: Pick<CertificateDto, 'status' | 'expiresAt' | 'isExpiringSoon'>
): boolean {
  if (cert.status !== 'VALID') return false;
  if (typeof cert.isExpiringSoon === 'boolean') return cert.isExpiringSoon;
  const days = getDaysUntilExpiry(cert.expiresAt);
  return days !== null && days >= 0 && days <= CERT_EXPIRING_SOON_DAYS;
}

/**
 * Tạo đường dẫn nội bộ trang tra cứu công khai `/verify/[certCode]`.
 */
export function resolveVerifyPath(certCode: string): string {
  return `/verify/${encodeURIComponent(certCode.trim())}`;
}

/**
 * Chuẩn hóa nội dung nhúng vào mã QR xác thực nội bộ (không dùng bất kỳ tên miền CDN ngoài nào).
 */
export function resolveQrPayload(certCode: string, qrVerifyUrl?: string | null): string {
  const fallbackPath = resolveVerifyPath(certCode);
  const candidate = qrVerifyUrl?.trim();
  if (candidate) {
    if (candidate.startsWith('/') && typeof window !== 'undefined') {
      return `${window.location.origin}${candidate}`;
    }
    return candidate;
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${fallbackPath}`;
  }
  return fallbackPath;
}

/**
 * Huy hiệu Đề xuất tự động của hệ thống (PASS xanh / REVIEW vàng / FAIL đỏ) kèm Tooltip lý do đối chiếu.
 */
export function CompletionProposalBadge({
  proposal,
  reasons = [],
}: {
  proposal: CompletionProposal;
  reasons?: string[];
}) {
  const config: Record<
    CompletionProposal,
    { variant: BadgeVariant; icon: React.ReactNode; heading: string }
  > = {
    PASS: {
      variant: 'success',
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
      heading: 'Đủ điều kiện hoàn thành khóa học',
    },
    REVIEW: {
      variant: 'warning',
      icon: <HelpCircle className="h-3.5 w-3.5" />,
      heading: 'Cần CBQL xem xét thêm trước khi quyết định',
    },
    FAIL: {
      variant: 'danger',
      icon: <XCircle className="h-3.5 w-3.5" />,
      heading: 'Chưa đáp ứng ngưỡng tiêu chí bắt buộc',
    },
  };

  const current = config[proposal] ?? config.REVIEW;
  const tooltipText =
    reasons.length > 0 ? reasons.join(' • ') : current.heading;

  return (
    <div className="group relative inline-flex items-center">
      <Badge
        variant={current.variant}
        title={tooltipText}
        tabIndex={0}
        className="cursor-help focus-visible:ring-2 focus-visible:ring-brand/30"
      >
        {current.icon}
        <span>{COMPLETION_PROPOSAL_LABELS_VN[proposal]}</span>
        {reasons.length > 0 ? <Info className="h-3 w-3 opacity-75" /> : null}
      </Badge>

      {reasons.length > 0 ? (
        <div
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-[10px] border border-vbs-border bg-[#1A2233] p-2.5 text-left text-[11.5px] leading-relaxed text-white opacity-0 shadow-vbs-lg transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
        >
          <div className="mb-1 font-semibold text-[#F6C463]">{current.heading}:</div>
          <ul className="list-disc space-y-0.5 pl-4 text-white/90">
            {reasons.map((reason, idx) => (
              <li key={`${idx}-${reason}`}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Huy hiệu Quyết định phê duyệt chính thức của CBQL (PENDING / APPROVED_PASS / APPROVED_FAIL).
 */
export function CompletionDecisionBadge({ decision }: { decision: CompletionDecision }) {
  if (decision === 'APPROVED_PASS') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>{COMPLETION_DECISION_LABELS_VN.APPROVED_PASS}</span>
      </Badge>
    );
  }
  if (decision === 'APPROVED_FAIL') {
    return (
      <Badge variant="danger">
        <XCircle className="h-3.5 w-3.5" />
        <span>{COMPLETION_DECISION_LABELS_VN.APPROVED_FAIL}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <Clock className="h-3.5 w-3.5" />
      <span>{COMPLETION_DECISION_LABELS_VN.PENDING}</span>
    </Badge>
  );
}

/**
 * Huy hiệu Trạng thái chứng chỉ VBS-YYYY-XXXX kèm nhãn cảnh báo sắp hết hạn (<= 60 ngày).
 */
export function CertificateStatusBadge({
  status,
  expiresAt,
  isExpiringSoon,
  showExpiryCountdown = true,
}: {
  status: CertificateStatus;
  expiresAt?: string | null;
  isExpiringSoon?: boolean;
  showExpiryCountdown?: boolean;
}) {
  const days = getDaysUntilExpiry(expiresAt);
  const expiring =
    status === 'VALID' &&
    (isExpiringSoon === true ||
      (days !== null && days >= 0 && days <= CERT_EXPIRING_SOON_DAYS));

  if (status === 'REVOKED') {
    return (
      <Badge variant="danger">
        <AlertCircle className="h-3.5 w-3.5" />
        <span>{CERTIFICATE_STATUS_LABELS_VN.REVOKED}</span>
      </Badge>
    );
  }

  if (status === 'EXPIRED') {
    return (
      <Badge variant="warning">
        <Clock className="h-3.5 w-3.5" />
        <span>{CERTIFICATE_STATUS_LABELS_VN.EXPIRED}</span>
      </Badge>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>{CERTIFICATE_STATUS_LABELS_VN.VALID}</span>
      </Badge>
      {expiring && showExpiryCountdown ? (
        <Badge variant="warning">
          <AlertTriangle className="h-3 w-3" />
          <span>
            {days !== null
              ? `Còn ${formatNumberVN(Math.max(0, days), 0)} ngày`
              : 'Sắp hết hạn'}
          </span>
        </Badge>
      ) : null}
    </div>
  );
}

/**
 * Huy hiệu Chế độ ký số chứng chỉ (QR_SEAL / PKCS11_HSM).
 */
export function SignatureModeBadge({ mode }: { mode: CertificateSignatureMode }) {
  if (mode === 'PKCS11_HSM') {
    return (
      <Badge variant="brand">
        <Lock className="h-3 w-3" />
        <span>{CERTIFICATE_SIGNATURE_MODE_LABELS_VN.PKCS11_HSM}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="accent">
      <ShieldCheck className="h-3.5 w-3.5" />
      <span>{CERTIFICATE_SIGNATURE_MODE_LABELS_VN.QR_SEAL}</span>
    </Badge>
  );
}
