'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  CERT_EXPIRING_SOON_DAYS,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  buildInternalVerifyPath,
  CertificateDiplomaFrame,
  CertificatePreviewModal,
  getCertificateExpiryInfo,
  LearnerCertificateCard,
  triggerBase64FileDownload,
} from '@/components/certificates-learner';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type CertificateFilterKey = 'ALL' | 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'REVOKED';

export default function LearnerCertificatesPage() {
  return (
    <PermissionGate
      permission="COURSE_LEARN"
      fallback={
        <div className="vbs-card mx-auto max-w-xl p-8 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-danger-50 text-danger">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-[17px] font-bold text-vbs-text">
            Không có quyền truy cập phân hệ Chứng chỉ Học viên
          </h1>
          <p className="mt-1.5 text-[13.5px] text-vbs-muted">
            Tài khoản hoặc vai trò hiện tại không có quyền xem hồ sơ học tập và chứng chỉ cá nhân (COURSE_LEARN).
          </p>
        </div>
      }
    >
      <LearnerCertificatesWorkspace />
    </PermissionGate>
  );
}

function LearnerCertificatesWorkspace() {
  const [statusFilter, setStatusFilter] = useState<CertificateFilterKey>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [selectedCertId, setSelectedCertId] = useState<string | null>(null);
  const [modalCertId, setModalCertId] = useState<string | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);

  const certificatesQuery = useQuery({
    queryKey: ['learner', 'certificates'],
    queryFn: async () => {
      const res = await apiClient.listCertificates({ limit: 200 });
      return res.data ?? [];
    },
  });

  const certificates = certificatesQuery.data ?? [];

  // Thống kê 4 thẻ KPI chuẩn VBS — TKV
  const kpiStats = useMemo(() => {
    let validCount = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;
    let revokedCount = 0;

    for (const cert of certificates) {
      const expiryInfo = getCertificateExpiryInfo(cert);
      if (cert.status === 'VALID') {
        validCount += 1;
        if (expiryInfo.isExpiringSoon) {
          expiringSoonCount += 1;
        }
      } else if (cert.status === 'EXPIRED') {
        expiredCount += 1;
      } else if (cert.status === 'REVOKED') {
        revokedCount += 1;
      }
    }

    const total = certificates.length;
    const validPct = total > 0 ? (validCount / total) * 100 : 0;

    return {
      total,
      validCount,
      validPct,
      expiringSoonCount,
      expiredCount,
      revokedCount,
      inactiveCount: expiredCount + revokedCount,
    };
  }, [certificates]);

  // Lọc & tìm kiếm tiếng Việt + sắp xếp ngày cấp
  const filteredCertificates = useMemo(() => {
    const matched = certificates.filter((cert) => {
      const expiryInfo = getCertificateExpiryInfo(cert);

      if (statusFilter === 'VALID' && cert.status !== 'VALID') return false;
      if (statusFilter === 'EXPIRING_SOON' && !expiryInfo.isExpiringSoon) return false;
      if (statusFilter === 'EXPIRED' && cert.status !== 'EXPIRED') return false;
      if (statusFilter === 'REVOKED' && cert.status !== 'REVOKED') return false;

      if (searchQuery.trim()) {
        const hit =
          matchesSearchVN(cert.certCode, searchQuery) ||
          matchesSearchVN(cert.snapshot?.courseTitle, searchQuery) ||
          matchesSearchVN(cert.snapshot?.courseCode, searchQuery) ||
          matchesSearchVN(cert.snapshot?.classCode, searchQuery) ||
          matchesSearchVN(cert.snapshot?.className, searchQuery) ||
          matchesSearchVN(cert.snapshot?.programCategory, searchQuery) ||
          matchesSearchVN(cert.snapshot?.orgName, searchQuery) ||
          matchesSearchVN(cert.snapshot?.signerName, searchQuery);
        if (!hit) return false;
      }

      return true;
    });

    return [...matched].sort((a, b) => {
      const ta = Date.parse(a.issuedAt) || 0;
      const tb = Date.parse(b.issuedAt) || 0;
      return sortDesc ? tb - ta : ta - tb;
    });
  }, [certificates, statusFilter, searchQuery, sortDesc]);

  // Đặt lại trang về 1 khi đổi bộ lọc
  useEffect(() => {
    setPage(1);
  }, [statusFilter, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredCertificates.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedCertificates = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCertificates.slice(start, start + pageSize);
  }, [filteredCertificates, safePage, pageSize]);

  // Tự động chọn chứng chỉ đầu tiên trong danh sách để hiển thị trên khung Xem trước cột phải
  useEffect(() => {
    if (filteredCertificates.length === 0) {
      setSelectedCertId(null);
      return;
    }
    if (!selectedCertId || !filteredCertificates.some((c) => c.id === selectedCertId)) {
      setSelectedCertId(filteredCertificates[0]?.id ?? null);
    }
  }, [filteredCertificates, selectedCertId]);

  const activePreviewCert = useMemo(
    () =>
      filteredCertificates.find((c) => c.id === selectedCertId) ??
      filteredCertificates[0] ??
      null,
    [filteredCertificates, selectedCertId]
  );

  const modalCert = useMemo(
    () => certificates.find((c) => c.id === modalCertId) ?? null,
    [certificates, modalCertId]
  );

  const handleDownloadPdf = async (cert: CertificateDto) => {
    if (cert.status === 'REVOKED') {
      toast.error(
        'Chứng chỉ đã bị thu hồi',
        'Không thể tải bản PDF của chứng chỉ đã bị thu hồi hiệu lực.'
      );
      return;
    }
    if (downloadingCertId) return;

    setDownloadingCertId(cert.id);
    try {
      const res = await apiClient.downloadCertificatePdf(cert.id);
      const payload = res.data;
      if (!payload?.pdfBase64) {
        throw new Error('Máy chủ không trả về nội dung tệp PDF hợp lệ.');
      }
      const fileName = payload.fileName || `${cert.certCode}.pdf`;
      triggerBase64FileDownload(
        payload.pdfBase64,
        fileName,
        payload.mimeType || 'application/pdf'
      );
      toast.success(
        `Đã tải chứng chỉ ${cert.certCode}`,
        `Tệp ${fileName} đã được tải xuống thiết bị của bạn.`
      );
    } catch (err) {
      if (isLmsApiError(err) && err.code === 'CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED') {
        toast.error(
          'Từ chối tải chứng chỉ đã thu hồi',
          err.message || 'Chứng chỉ này đã bị thu hồi nên không được phép tải xuống.'
        );
      } else {
        toast.error(
          'Không thể tải chứng chỉ PDF',
          err instanceof Error ? err.message : 'Vui lòng kiểm tra kết nối mạng và thử lại.'
        );
      }
    } finally {
      setDownloadingCertId(null);
    }
  };

  const filterTabs: Array<{ key: CertificateFilterKey; label: string; count: number }> = [
    { key: 'ALL', label: 'Tất cả', count: kpiStats.total },
    { key: 'VALID', label: 'Còn hiệu lực', count: kpiStats.validCount },
    { key: 'EXPIRING_SOON', label: 'Sắp hết hạn', count: kpiStats.expiringSoonCount },
    { key: 'EXPIRED', label: 'Hết hiệu lực', count: kpiStats.expiredCount },
    { key: 'REVOKED', label: 'Đã thu hồi', count: kpiStats.revokedCount },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Đường dẫn Breadcrumb khớp chung-chi-hoc-vien.html */}
      <nav
        aria-label="Đường dẫn trang"
        className="flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
      >
        <Link href="/learner/dashboard" className="transition-colors hover:text-brand">
          Học tập
        </Link>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <span>Tiến độ &amp; kết quả học tập</span>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <strong className="font-semibold text-vbs-text">Chứng chỉ của tôi</strong>
      </nav>

      {/* Tiêu đề trang */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-vbs-text sm:text-[26px]">
            Chứng chỉ Đào tạo &amp; Sát hạch
          </h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">
            Quản lý, xác thực mã QR nội bộ và tải bản PDF chứng chỉ điện tử{' '}
            <code className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-brand">
              VBS-YYYY-XXXX
            </code>{' '}
            cấp bởi Trường Quản trị Kinh doanh — Vinacomin.
          </p>
        </div>

        <button
          type="button"
          disabled={certificatesQuery.isFetching}
          onClick={() => void certificatesQuery.refetch()}
          className="vbs-btn vbs-btn-secondary text-[13px]"
        >
          <RefreshCw
            className={cn('h-4 w-4', certificatesQuery.isFetching ? 'animate-spin' : '')}
          />
          <span>Làm mới hồ sơ</span>
        </button>
      </header>

      {/* Cảnh báo nổi bật đầu trang nếu học viên có chứng chỉ ATLĐ sắp hết hạn <= 60 ngày */}
      {kpiStats.expiringSoonCount > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-2.5 rounded-vbs border border-warning/45 bg-warning-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C67D0A]" />
            <div className="text-[13px] text-[#7C4E05]">
              <strong className="font-bold">
                Nhắc hạn tái sát hạch An toàn lao động ({kpiStats.expiringSoonCount} chứng chỉ):{' '}
              </strong>
              <span>
                Bạn có chứng chỉ định kỳ còn từ {CERT_EXPIRING_SOON_DAYS} ngày hiệu lực trở xuống.
                Vui lòng đăng ký lớp huấn luyện định kỳ để không gián đoạn chứng nhận ATLĐ.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('EXPIRING_SOON')}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-vbs-sm border border-[#D99A2B]/40 bg-white px-3.5 text-[12.5px] font-semibold text-[#9A6309] transition-colors hover:bg-accent hover:text-white"
          >
            Xem chứng chỉ sắp hết hạn
          </button>
        </div>
      ) : null}

      {/* 4 Thẻ KPI Tổng quan khớp yêu cầu nghiệp vụ & mockup ChungChi */}
      <section
        aria-label="Chỉ số tổng hợp chứng chỉ"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <article className="vbs-card flex items-center gap-4 px-5 py-4">
          <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[14px] bg-brand-50 text-brand">
            <Award className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12.5px] font-medium text-vbs-muted">
              Tổng chứng chỉ
            </span>
            {certificatesQuery.isLoading ? (
              <Skeleton className="mt-1.5 h-7 w-16" />
            ) : (
              <strong className="mt-0.5 block text-[25px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatNumberVN(kpiStats.total, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              Hồ sơ chứng chỉ điện tử VBS — TKV
            </small>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-4 px-5 py-4">
          <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[14px] bg-success-50 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12.5px] font-medium text-vbs-muted">
              Còn hiệu lực
            </span>
            {certificatesQuery.isLoading ? (
              <Skeleton className="mt-1.5 h-7 w-16" />
            ) : (
              <strong className="mt-0.5 block text-[25px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatNumberVN(kpiStats.validCount, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] font-medium text-success">
              {kpiStats.total > 0
                ? `${formatPercentVN(kpiStats.validPct, 1)} tổng số chứng chỉ`
                : 'Đủ giá trị pháp lý nội bộ'}
            </small>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-4 px-5 py-4">
          <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[14px] bg-accent-50 text-[#C67D0A]">
            <Clock className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12.5px] font-medium text-vbs-muted">
              Sắp hết hạn tái sát hạch ATLĐ
            </span>
            {certificatesQuery.isLoading ? (
              <Skeleton className="mt-1.5 h-7 w-16" />
            ) : (
              <strong className="mt-0.5 block text-[25px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatNumberVN(kpiStats.expiringSoonCount, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              Còn &le; {CERT_EXPIRING_SOON_DAYS} ngày hiệu lực (chu kỳ 24 tháng)
            </small>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-4 px-5 py-4">
          <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[14px] bg-danger-50 text-danger">
            <Ban className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12.5px] font-medium text-vbs-muted">
              Đã hết hạn / Thu hồi
            </span>
            {certificatesQuery.isLoading ? (
              <Skeleton className="mt-1.5 h-7 w-16" />
            ) : (
              <strong className="mt-0.5 block text-[25px] font-bold leading-tight text-vbs-text tabular-nums">
                {formatNumberVN(kpiStats.inactiveCount, 0)}
              </strong>
            )}
            <small className="block truncate text-[11.5px] text-vbs-faint">
              {formatNumberVN(kpiStats.expiredCount, 0)} hết hạn ·{' '}
              {formatNumberVN(kpiStats.revokedCount, 0)} thu hồi
            </small>
          </div>
        </article>
      </section>

      {/* Thanh Lọc trạng thái + Tìm kiếm tiếng Việt + Sắp xếp */}
      <section className="vbs-card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Lọc chứng chỉ theo trạng thái hiệu lực"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                    active
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand hover:text-brand'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 text-[11px] tabular-nums',
                      active ? 'bg-white/20 text-white' : 'bg-white text-vbs-muted'
                    )}
                  >
                    {formatNumberVN(tab.count, 0)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã VBS-YYYY-XXXX, khóa học, lớp..."
                aria-label="Tìm kiếm chứng chỉ tiếng Việt"
                className="vbs-input h-9 pl-9 text-[13px]"
              />
            </div>

            <label className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-medium text-vbs-muted">
              <Filter className="h-3.5 w-3.5 text-vbs-faint" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as CertificateFilterKey)}
                aria-label="Chọn trạng thái chứng chỉ"
                className="bg-transparent font-semibold text-vbs-text focus:outline-none"
              >
                <option value="ALL">Bộ lọc: Tất cả</option>
                <option value="VALID">Còn hiệu lực</option>
                <option value="EXPIRING_SOON">Sắp hết hạn (&le; 60 ngày)</option>
                <option value="EXPIRED">Đã hết hạn</option>
                <option value="REVOKED">Đã thu hồi</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setSortDesc((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>Ngày cấp: {sortDesc ? 'Mới nhất' : 'Cũ nhất'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Thông báo lỗi nếu tải thất bại */}
      {certificatesQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-vbs border border-danger/30 bg-danger-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div>
              <div className="text-[13.5px] font-bold text-danger">
                Không thể tải danh sách chứng chỉ của bạn
              </div>
              <div className="mt-0.5 text-[12.5px] text-vbs-text">
                {certificatesQuery.error instanceof Error
                  ? certificatesQuery.error.message
                  : 'Đã xảy ra lỗi kết nối máy chủ. Vui lòng thử lại.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void certificatesQuery.refetch()}
            className="vbs-btn vbs-btn-secondary shrink-0 text-[12.5px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : null}

      {/* Nội dung chính 2 cột: Danh sách thẻ chứng chỉ + Khung Xem trước trực quan */}
      {certificatesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-8">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="vbs-card space-y-3 p-5">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
          <div className="xl:col-span-4">
            <div className="vbs-card space-y-4 p-5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-72 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </div>
      ) : filteredCertificates.length === 0 ? (
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title={
            certificates.length === 0
              ? 'Bạn chưa có chứng chỉ nào được phát hành'
              : 'Không tìm thấy chứng chỉ phù hợp bộ lọc'
          }
          description={
            certificates.length === 0
              ? 'Sau khi hoàn thành khóa học và được Cán bộ Quản lý Đào tạo (CBQL) phê duyệt xét hoàn thành, chứng chỉ điện tử VBS-YYYY-XXXX sẽ tự động hiển thị tại đây.'
              : 'Không có chứng chỉ nào khớp với từ khóa hoặc trạng thái hiệu lực bạn đang chọn.'
          }
          action={
            certificates.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setSearchQuery('');
                }}
                className="vbs-btn vbs-btn-secondary text-[13px]"
              >
                Đặt lại bộ lọc
              </button>
            ) : (
              <Link href="/learner/courses" className="vbs-btn vbs-btn-primary text-[13px]">
                Xem khóa học của tôi
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          {/* Cột trái (8/12): Lưới thẻ chứng chỉ sang trọng + Phân trang */}
          <div className="space-y-4 xl:col-span-8">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {paginatedCertificates.map((cert) => (
                <LearnerCertificateCard
                  key={cert.id}
                  certificate={cert}
                  selected={activePreviewCert?.id === cert.id}
                  downloading={downloadingCertId === cert.id}
                  onSelect={(c) => setSelectedCertId(c.id)}
                  onPreview={(c) => {
                    setSelectedCertId(c.id);
                    setModalCertId(c.id);
                  }}
                  onDownloadPdf={(c) => void handleDownloadPdf(c)}
                />
              ))}
            </div>

            {/* Chân trang phân trang */}
            <footer className="vbs-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[12.5px] text-vbs-muted">
              <div className="tabular-nums">
                Hiển thị{' '}
                <strong className="font-semibold text-vbs-text">
                  {formatNumberVN((safePage - 1) * pageSize + 1, 0)}
                </strong>{' '}
                đến{' '}
                <strong className="font-semibold text-vbs-text">
                  {formatNumberVN(
                    Math.min(filteredCertificates.length, safePage * pageSize),
                    0
                  )}
                </strong>{' '}
                trong tổng số{' '}
                <strong className="font-semibold text-vbs-text">
                  {formatNumberVN(filteredCertificates.length, 0)}
                </strong>{' '}
                chứng chỉ
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Trang trước"
                  className="inline-grid h-8 w-8 place-items-center rounded-vbs-sm border border-vbs-border bg-vbs-surface text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-semibold text-vbs-text tabular-nums">
                  Trang {formatNumberVN(safePage, 0)} / {formatNumberVN(totalPages, 0)}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Trang sau"
                  className="inline-grid h-8 w-8 place-items-center rounded-vbs-sm border border-vbs-border bg-vbs-surface text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Số chứng chỉ mỗi trang"
                  className="ml-1 h-8 rounded-vbs-sm border border-vbs-border bg-vbs-surface px-2 text-[12px] font-semibold text-vbs-text"
                >
                  <option value={6}>6 / trang</option>
                  <option value={12}>12 / trang</option>
                </select>
              </div>
            </footer>
          </div>

          {/* Cột phải (4/12): Khung Xem trước Chứng chỉ VBS trực quan khớp chung-chi-hoc-vien.html */}
          {activePreviewCert ? (
            <aside
              aria-label="Xem trước chứng chỉ đang chọn"
              className="vbs-card sticky top-[82px] space-y-4 p-4 xl:col-span-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15.5px] font-bold text-vbs-text">Xem trước phôi chứng chỉ</h2>
                <Badge
                  variant={
                    activePreviewCert.status === 'REVOKED' ||
                    activePreviewCert.status === 'EXPIRED'
                      ? 'danger'
                      : 'success'
                  }
                >
                  {CERTIFICATE_STATUS_LABELS_VN[activePreviewCert.status]}
                </Badge>
              </div>

              <CertificateDiplomaFrame
                certificate={activePreviewCert}
                variant="compact"
              />

              {/* Thông tin tóm tắt dưới phôi chứng chỉ */}
              <dl className="space-y-2 border-t border-vbs-border pt-3 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-vbs-muted">Mã định danh:</dt>
                  <dd className="font-mono font-bold text-brand">
                    {activePreviewCert.certCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-vbs-muted">Ngày cấp:</dt>
                  <dd className="font-semibold text-vbs-text tabular-nums">
                    {formatDateVN(activePreviewCert.issuedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-vbs-muted">Tình trạng hạn:</dt>
                  <dd className="text-right font-semibold text-vbs-text">
                    {getCertificateExpiryInfo(activePreviewCert).expiryDetailText}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-vbs-muted">Cổng xác thực:</dt>
                  <dd className="truncate font-mono text-[11.5px] text-brand">
                    <Link
                      href={buildInternalVerifyPath(activePreviewCert.certCode)}
                      className="hover:underline"
                    >
                      {buildInternalVerifyPath(activePreviewCert.certCode)}
                    </Link>
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setModalCertId(activePreviewCert.id)}
                  className="vbs-btn vbs-btn-secondary text-[12.5px]"
                >
                  <Eye className="h-4 w-4" />
                  <span>Xem chi tiết</span>
                </button>

                {activePreviewCert.status !== 'REVOKED' ? (
                  <button
                    type="button"
                    disabled={downloadingCertId === activePreviewCert.id}
                    onClick={() => void handleDownloadPdf(activePreviewCert)}
                    className="vbs-btn vbs-btn-primary text-[12.5px]"
                  >
                    {downloadingCertId === activePreviewCert.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>Tải PDF</span>
                  </button>
                ) : (
                  <span className="inline-flex min-h-[38px] cursor-not-allowed items-center justify-center gap-1.5 rounded-[10px] border border-danger/25 bg-danger-50 px-3 text-[12px] font-semibold text-danger">
                    <Ban className="h-4 w-4" />
                    <span>Đã khóa tải</span>
                  </span>
                )}
              </div>
            </aside>
          ) : null}
        </div>
      )}

      {/* Modal Xem trước Chứng chỉ Điện tử cỡ lớn + Mã QR SVG nội bộ */}
      <CertificatePreviewModal
        certificate={modalCert}
        open={Boolean(modalCert)}
        downloading={Boolean(modalCert && downloadingCertId === modalCert.id)}
        onClose={() => setModalCertId(null)}
        onDownloadPdf={(cert) => void handleDownloadPdf(cert)}
      />
    </div>
  );
}
