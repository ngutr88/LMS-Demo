'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  Check,
  Clock,
  Copy,
  FileCheck2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  type PublicCertificateVerificationDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN } from '@lms/design-tokens';
import { Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import { QrCodeSvg, resolveQrPayload } from '@/components/certificates-ops';

export default function PublicCertificateVerifyPage() {
  const params = useParams<{ certCode: string }>();
  const router = useRouter();

  const certCode = useMemo(() => {
    const raw = Array.isArray(params?.certCode) ? params.certCode[0] : params?.certCode;
    return decodeURIComponent(raw ?? '').trim().toUpperCase();
  }, [params?.certCode]);

  const [lookupInput, setLookupInput] = useState<string>('');
  const [copiedHash, setCopiedHash] = useState<boolean>(false);

  const verifyQuery = useQuery({
    queryKey: ['public-verify-certificate', certCode],
    enabled: Boolean(certCode),
    retry: false,
    queryFn: async (): Promise<PublicCertificateVerificationDto> => {
      try {
        const res = await apiClient.verifyCertificatePublic(certCode);
        return res.data;
      } catch (err) {
        if (
          isLmsApiError(err) &&
          (err.status === 404 || String(err.code) === 'CERTIFICATE_NOT_FOUND')
        ) {
          return {
            found: false,
            certCode,
            status: null,
            isValid: false,
            statusMessageVn:
              'Không tìm thấy hồ sơ chứng chỉ khớp mã định danh này trên Hệ thống Quản lý Đào tạo Trường Quản trị Kinh doanh — Vinacomin (VBS).',
            holderFullName: null,
            holderEmployeeCodeMasked: null,
            orgName: null,
            courseCode: null,
            courseTitle: null,
            classCode: null,
            issuedAt: null,
            expiresAt: null,
            signatureMode: null,
            signerName: null,
            signerTitle: null,
            verificationHash: null,
            revokedAt: null,
            revokedReason: null,
          };
        }
        throw err;
      }
    },
  });

  const record = verifyQuery.data ?? null;

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/verify/${encodeURIComponent(cleaned)}`);
  };

  const handleCopyHash = async (hash: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(hash);
        setCopiedHash(true);
        toast.success('Đã sao chép chữ ký băm SHA-256', hash);
        window.setTimeout(() => setCopiedHash(false), 2000);
      }
    } catch {
      toast.warning('Không thể sao chép tự động', 'Vui lòng bôi đen chuỗi SHA-256 để sao chép.');
    }
  };

  const renderStatusBanner = (data: PublicCertificateVerificationDto) => {
    if (!data.found || !data.status) {
      return (
        <div
          role="alert"
          className="rounded-vbs border-2 border-danger/45 bg-danger-50 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-danger text-white shadow-sm">
              <XCircle className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-danger">
                Kết quả đối soát sổ chứng chỉ gốc VBS — TKV
              </div>
              <h2 className="mt-0.5 text-[20px] font-extrabold tracking-tight text-danger sm:text-[22px]">
                KHÔNG TÌM THẤY CHỨNG CHỈ
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-vbs-text">
                {data.statusMessageVn ||
                  `Mã "${data.certCode}" không tồn tại trong sổ đăng bộ chứng chỉ điện tử của Trường Quản trị Kinh doanh — Vinacomin (VBS). Vui lòng kiểm tra lại ký tự mã chứng chỉ.`}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (data.status === 'REVOKED') {
      return (
        <div
          role="alert"
          className="rounded-vbs border-2 border-danger/50 bg-danger-50 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-danger text-white shadow-sm">
              <AlertOctagon className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-danger">
                Cảnh báo hiệu lực văn bằng · Chứng chỉ đã hủy bỏ hiệu lực
              </div>
              <h2 className="mt-0.5 text-[20px] font-extrabold tracking-tight text-danger sm:text-[22px]">
                ĐÃ BỊ THU HỒI
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-vbs-text">
                {data.statusMessageVn ||
                  'Chứng chỉ này đã bị thu hồi theo quyết định chính thức và không còn giá trị sử dụng.'}
              </p>

              <div className="mt-3.5 rounded-lg border border-danger/25 bg-white/90 p-3.5 text-[13px]">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <span className="text-[11.5px] font-semibold text-vbs-muted">
                      Thời điểm thu hồi:
                    </span>
                    <div className="mt-0.5 font-bold text-danger">
                      {formatDateTimeVN(data.revokedAt)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[11.5px] font-semibold text-vbs-muted">
                      Mã chứng chỉ bị thu hồi:
                    </span>
                    <div className="mt-0.5 font-mono font-bold text-vbs-text">
                      {data.certCode}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 border-t border-vbs-border pt-2">
                  <span className="text-[11.5px] font-semibold text-vbs-muted">
                    Lý do thu hồi ghi nhận trên hệ thống:
                  </span>
                  <div className="mt-0.5 font-semibold text-vbs-text">
                    {data.revokedReason ||
                      'Thu hồi theo quyết định quản lý đào tạo của Trường Quản trị Kinh doanh — Vinacomin.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (data.status === 'EXPIRED') {
      return (
        <div
          role="status"
          className="rounded-vbs border-2 border-warning/55 bg-warning-50 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#D97706] text-white shadow-sm">
              <Clock className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#9A5B08]">
                Kết quả đối soát sổ chứng chỉ gốc VBS — TKV
              </div>
              <h2 className="mt-0.5 text-[20px] font-extrabold tracking-tight text-[#B45309] sm:text-[22px]">
                ĐÃ HẾT HIỆU LỰC
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-vbs-text">
                {data.statusMessageVn ||
                  `Chứng chỉ do Trường VBS cấp hợp lệ nhưng đã quá thời hạn hiệu lực (${formatDateVN(
                    data.expiresAt
                  )}). Học viên cần tham gia khóa huấn luyện tái sát hạch định kỳ.`}
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        role="status"
        className="rounded-vbs border-2 border-success/45 bg-success-50 p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-success text-white shadow-sm">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <div className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-success">
              Xác thực thành công · Sổ đăng bộ điện tử chính thức VBS — TKV
            </div>
            <h2 className="mt-0.5 text-[20px] font-extrabold tracking-tight text-success sm:text-[22px]">
              HỢP LỆ — CÒN HIỆU LỰC
            </h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-vbs-text">
              {data.statusMessageVn ||
                'Chứng chỉ điện tử nguyên bản được cấp bởi Trường Quản trị Kinh doanh — Vinacomin (VBS), chữ ký băm toàn vẹn hợp lệ và đang trong thời hạn hiệu lực.'}
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#133262] via-[#1c498c] via-25% to-vbs-bg">
      {/* Thanh tiêu đề trang trọng VBS — TKV */}
      <header className="border-b border-white/15 bg-[#133262]/70 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo-school-round.png"
              alt="Trường Quản trị Kinh doanh — Vinacomin (VBS)"
              className="h-11 w-11 rounded-full border-2 border-accent bg-white object-contain p-0.5 shadow-sm"
            />
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/80">
                TẬP ĐOÀN CÔNG NGHIỆP THAN - KHOÁNG SẢN VIỆT NAM (TKV)
              </div>
              <div className="text-[14.5px] font-bold text-white sm:text-[16px]">
                TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)
              </div>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-white/20"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Đăng nhập E-Learning VBS</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-14 pt-7 sm:px-6">
        {/* Tiêu đề cổng tra cứu */}
        <div className="mb-6 text-center text-white">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/45 bg-white/10 px-3.5 py-1 text-[11.5px] font-semibold text-[#F8D07A]">
            <Award className="h-3.5 w-3.5" />
            <span>Cổng Tra cứu &amp; Xác thực Văn bằng Chứng chỉ Công khai</span>
          </div>
          <h1 className="mt-2.5 text-[24px] font-extrabold tracking-tight sm:text-[28px]">
            Xác thực Chứng chỉ Đào tạo Điện tử
          </h1>
          <p className="mx-auto mt-1 max-w-2xl text-[13.5px] text-white/85">
            Đối chiếu trực tiếp từ mã QR in trên phôi chứng chỉ với cơ sở dữ liệu gốc của Trường
            Quản trị Kinh doanh — Vinacomin (tiêu chuẩn ATTT Cấp độ 2).
          </p>
        </div>

        {/* Khung kết quả xác thực chính */}
        <div className="overflow-hidden rounded-[16px] border border-vbs-border bg-vbs-surface shadow-vbs-lg">
          {/* Dải màu vàng đồng nhận diện VBS */}
          <div className="h-1.5 w-full bg-gradient-to-r from-brand via-accent to-brand" />

          <div className="space-y-6 p-5 sm:p-7">
            {/* Hộp tra cứu nhanh mã chứng chỉ khác */}
            <form
              onSubmit={handleLookupSubmit}
              className="flex flex-col gap-2.5 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder={`Nhập mã chứng chỉ cần tra cứu (đang xem: ${certCode || 'VBS-YYYY-XXXX'})`}
                  className="vbs-input pl-9 font-mono uppercase"
                />
              </div>
              <button type="submit" className="vbs-btn vbs-btn-primary shrink-0">
                <Search className="h-4 w-4" />
                Tra cứu mã chứng chỉ
              </button>
            </form>

            {/* Trạng thái đang tải / Lỗi kết nối / Kết quả */}
            {verifyQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-28 w-full rounded-vbs" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              </div>
            ) : verifyQuery.isError ? (
              <div
                role="alert"
                className="flex flex-col items-center justify-between gap-4 rounded-vbs border border-danger/35 bg-danger-50 p-5 sm:flex-row"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-danger" />
                  <div>
                    <div className="font-bold text-danger">
                      Không thể kết nối tới máy chủ xác thực chứng chỉ VBS
                    </div>
                    <p className="mt-0.5 text-[13px] text-vbs-text">
                      {verifyQuery.error instanceof Error
                        ? verifyQuery.error.message
                        : 'Đã xảy ra sự cố kết nối tạm thời. Vui lòng thử lại sau giây lát.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void verifyQuery.refetch()}
                  className="vbs-btn vbs-btn-secondary shrink-0"
                >
                  <RefreshCw className="h-4 w-4" />
                  Thử lại
                </button>
              </div>
            ) : record ? (
              <>
                {renderStatusBanner(record)}

                {record.found ? (
                  <div className="grid gap-6 lg:grid-cols-12">
                    {/* Cột thông tin hồ sơ chứng chỉ (8 cột) */}
                    <div className="space-y-4 lg:col-span-8">
                      <div className="rounded-vbs border border-vbs-border bg-white p-4 sm:p-5">
                        <h3 className="mb-3.5 flex items-center gap-2 border-b border-vbs-border pb-2.5 text-[14.5px] font-bold text-brand">
                          <UserCheck className="h-4 w-4 text-accent" />
                          <span>Thông tin Học viên &amp; Chương trình Đào tạo</span>
                        </h3>

                        <dl className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Mã chứng chỉ định danh
                            </dt>
                            <dd className="mt-0.5 font-mono text-[16px] font-extrabold text-brand">
                              {record.certCode}
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Họ và tên học viên
                            </dt>
                            <dd className="mt-0.5 text-[15px] font-bold text-vbs-text">
                              {record.holderFullName || '—'}
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Mã nhân viên (đã che bảo mật)
                            </dt>
                            <dd className="mt-0.5 font-mono text-[13.5px] font-semibold text-vbs-text">
                              {record.holderEmployeeCodeMasked || '—'}
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Đơn vị công tác
                            </dt>
                            <dd className="mt-0.5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-vbs-text">
                              <Building2 className="h-4 w-4 shrink-0 text-brand" />
                              <span>{record.orgName || '—'}</span>
                            </dd>
                          </div>

                          <div className="sm:col-span-2">
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Khóa học / Chương trình sát hạch
                            </dt>
                            <dd className="mt-0.5 text-[14.5px] font-bold text-brand">
                              {record.courseTitle || '—'}
                            </dd>
                            {record.courseCode || record.classCode ? (
                              <div className="mt-0.5 text-[12px] text-vbs-muted">
                                {record.courseCode ? `Mã khóa: ${record.courseCode}` : ''}
                                {record.courseCode && record.classCode ? ' · ' : ''}
                                {record.classCode ? `Mã lớp: ${record.classCode}` : ''}
                              </div>
                            ) : null}
                          </div>

                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Ngày cấp chứng chỉ
                            </dt>
                            <dd className="mt-0.5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-vbs-text">
                              <Calendar className="h-4 w-4 text-brand" />
                              <span>{formatDateVN(record.issuedAt)}</span>
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Ngày hết hạn hiệu lực
                            </dt>
                            <dd className="mt-0.5 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-vbs-text">
                              {record.status === 'EXPIRED' ? (
                                <AlertTriangle className="h-4 w-4 text-warning" />
                              ) : (
                                <Clock className="h-4 w-4 text-brand" />
                              )}
                              <span>
                                {record.expiresAt
                                  ? formatDateVN(record.expiresAt)
                                  : 'Không thời hạn'}
                              </span>
                            </dd>
                          </div>

                          <div className="sm:col-span-2">
                            <dt className="text-[11.5px] font-medium text-vbs-muted">
                              Người ký cấp phát &amp; Thẩm quyền
                            </dt>
                            <dd className="mt-0.5 text-[13.5px] font-bold text-vbs-text">
                              {record.signerName || 'TS. Nguyễn Văn Minh'}
                              {record.signerTitle ? (
                                <span className="block text-[12.5px] font-normal text-vbs-muted">
                                  {record.signerTitle}
                                </span>
                              ) : null}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      {/* Chữ ký băm toàn vẹn SHA-256 */}
                      <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-vbs-text">
                            <FileCheck2 className="h-4 w-4 text-brand" />
                            <span>Chữ ký băm toàn vẹn tệp PDF (SHA-256)</span>
                          </div>

                          {record.verificationHash ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyHash(record.verificationHash as string)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-vbs-border bg-white px-2.5 py-1 text-[11.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
                            >
                              {copiedHash ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-success" />
                                  <span>Đã sao chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          ) : null}
                        </div>

                        <code className="mt-2 block break-all rounded-lg border border-vbs-border bg-white px-3 py-2 font-mono text-[12px] text-vbs-text">
                          {record.verificationHash || '—'}
                        </code>

                        {record.signatureMode ? (
                          <div className="mt-2 text-[11.5px] text-vbs-muted">
                            Phương thức xác thực:{' '}
                            <strong className="text-vbs-text">
                              {CERTIFICATE_SIGNATURE_MODE_LABELS_VN[record.signatureMode]}
                            </strong>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Cột phải: Mã QR SVG nội bộ & Dấu chứng thực VBS (4 cột) */}
                    <div className="lg:col-span-4">
                      <div className="flex h-full flex-col items-center justify-between rounded-vbs border-2 border-accent/55 bg-gradient-to-b from-[#FFFDF7] to-[#F5F8FE] p-5 text-center">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A6510]">
                            Mã QR Đối chiếu Trực tuyến
                          </div>
                          <div className="mx-auto mt-3 inline-block rounded-xl border border-vbs-border bg-white p-3 shadow-sm">
                            <QrCodeSvg
                              value={resolveQrPayload(record.certCode)}
                              size={152}
                              ariaLabel={`Mã QR xác thực công khai của chứng chỉ ${record.certCode}`}
                            />
                          </div>
                          <div className="mt-2.5 font-mono text-[14px] font-extrabold text-brand">
                            {record.certCode}
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-vbs-muted">
                            Quét mã QR bằng Camera điện thoại để mở trực tiếp bản ghi xác thực này.
                          </p>
                        </div>

                        <div className="mt-5 w-full border-t border-dashed border-accent/40 pt-4 text-[11.5px] text-vbs-muted">
                          <div className="font-bold text-brand">
                            Trường Quản trị Kinh doanh — Vinacomin
                          </div>
                          <div className="mt-0.5">
                            Hệ thống E-Learning VBS · Bảo mật ATTT Cấp độ 2
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {/* Chân trang xác thực */}
        <footer className="mt-6 text-center text-[12px] text-vbs-muted">
          © 2026 Trường Quản trị Kinh doanh — Vinacomin (VBS) · Tập đoàn Công nghiệp Than - Khoáng
          sản Việt Nam (TKV) · Hệ thống xác thực văn bằng chứng chỉ điện tử nội bộ.
        </footer>
      </main>
    </div>
  );
}
