import {
  CERT_EXPIRING_SOON_DAYS,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
  type CertificateStatus,
} from '@lms/shared-types';
import type { BadgeVariant } from '@/components/ui/badge';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CertificateExpiryInfo {
  hasExpiry: boolean;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  isSafetyPeriodicCert: boolean;
  statusBadgeVariant: BadgeVariant;
  statusLabel: string;
  expiryDetailText: string;
}

/**
 * Tính toán thông tin thời hạn hiệu lực & cảnh báo tái sát hạch (<= 60 ngày với chứng chỉ ATLĐ 24 tháng)
 */
export function getCertificateExpiryInfo(
  cert: Pick<
    CertificateDto,
    'status' | 'expiresAt' | 'validityMonths' | 'isExpiringSoon' | 'snapshot'
  >,
  nowMs = Date.now()
): CertificateExpiryInfo {
  const hasExpiry = Boolean(cert.expiresAt);
  let daysRemaining: number | null = null;

  if (cert.expiresAt) {
    const expiryMs = Date.parse(cert.expiresAt);
    if (!Number.isNaN(expiryMs)) {
      daysRemaining = Math.ceil((expiryMs - nowMs) / MS_PER_DAY);
    }
  }

  const computedExpiringSoon =
    cert.status === 'VALID' &&
    (Boolean(cert.isExpiringSoon) ||
      (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= CERT_EXPIRING_SOON_DAYS));

  const categoryLower = (cert.snapshot?.programCategory ?? '').toLocaleLowerCase('vi');
  const titleLower = (cert.snapshot?.courseTitle ?? '').toLocaleLowerCase('vi');
  const isSafetyPeriodicCert =
    cert.validityMonths === 24 ||
    categoryLower.includes('an toàn') ||
    titleLower.includes('an toàn') ||
    titleLower.includes('atlđ') ||
    titleLower.includes('hầm lò');

  if (cert.status === 'REVOKED') {
    return {
      hasExpiry,
      daysRemaining,
      isExpiringSoon: false,
      isSafetyPeriodicCert,
      statusBadgeVariant: 'danger',
      statusLabel: CERTIFICATE_STATUS_LABELS_VN.REVOKED,
      expiryDetailText: 'Đã bị thu hồi hiệu lực',
    };
  }

  if (cert.status === 'EXPIRED' || (daysRemaining !== null && daysRemaining < 0)) {
    return {
      hasExpiry,
      daysRemaining,
      isExpiringSoon: false,
      isSafetyPeriodicCert,
      statusBadgeVariant: 'danger',
      statusLabel: CERTIFICATE_STATUS_LABELS_VN.EXPIRED,
      expiryDetailText:
        daysRemaining !== null && daysRemaining < 0
          ? `Quá hạn ${Math.abs(daysRemaining)} ngày`
          : 'Đã hết thời hạn hiệu lực',
    };
  }

  if (computedExpiringSoon) {
    return {
      hasExpiry,
      daysRemaining,
      isExpiringSoon: true,
      isSafetyPeriodicCert,
      statusBadgeVariant: 'warning',
      statusLabel: 'Sắp hết hạn',
      expiryDetailText:
        daysRemaining !== null
          ? daysRemaining === 0
            ? 'Hết hạn hôm nay — Cần tái sát hạch ngay'
            : `Còn ${daysRemaining} ngày — Cần tái sát hạch`
          : `Sắp hết hạn (<= ${CERT_EXPIRING_SOON_DAYS} ngày)`,
    };
  }

  return {
    hasExpiry,
    daysRemaining,
    isExpiringSoon: false,
    isSafetyPeriodicCert,
    statusBadgeVariant: 'success',
    statusLabel: CERTIFICATE_STATUS_LABELS_VN[cert.status as CertificateStatus] ?? 'Còn hiệu lực',
    expiryDetailText: !hasExpiry
      ? 'Hiệu lực vô thời hạn'
      : daysRemaining !== null
        ? `Còn ${daysRemaining} ngày hiệu lực`
        : cert.validityMonths
          ? `Thời hạn ${cert.validityMonths} tháng`
          : 'Đang còn hiệu lực',
  };
}

/**
 * Chuẩn hóa đường dẫn xác thực nội bộ /verify/[certCode]
 */
export function buildInternalVerifyPath(certCode: string): string {
  return `/verify/${encodeURIComponent(certCode.trim())}`;
}

/**
 * Giải mã chuỗi Base64 thành Blob và kích hoạt tải tệp trực tiếp trên trình duyệt (0 CDN ngoài)
 */
export function triggerBase64FileDownload(
  base64Content: string,
  fileName: string,
  mimeType = 'application/pdf'
): void {
  if (typeof window === 'undefined') return;
  const raw = base64Content.includes(',')
    ? (base64Content.split(',')[1] ?? '')
    : base64Content;
  const normalized = raw.replace(/\s+/g, '');
  const binary = window.atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const blob = new Blob([bytes], { type: mimeType });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1500);
}
