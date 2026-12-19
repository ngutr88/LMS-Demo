'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  CERT_EXPIRING_SOON_DAYS,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
  type CertificateStatus,
  type CertificateTemplateDto,
  type CreateCertificateTemplateDto,
  type RevokeCertificateDto,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  getInitialsVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  OpsPagination,
  extractOpsError,
} from '@/components/ops/OpsUi';
import {
  CertificateDetailModal,
  CertificateStatusBadge,
  CertificateTemplateFormModal,
  RevokeCertificateModal,
  SignatureModeBadge,
  VbsCertificatePreview,
  downloadPdfFromBase64,
  isCertificateExpiringSoon,
  resolveVerifyPath,
} from '@/components/certificates-ops';

type CertificatesOpsTab = 'REGISTRY' | 'TEMPLATES';
type StatusFilterOption = 'ALL' | CertificateStatus | 'EXPIRING_SOON';

const PAGE_SIZE = 12;

function OpsCertificatesContent() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<CertificatesOpsTab>('REGISTRY');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('ALL');
  const [courseFilter, setCourseFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // Chi tiết chứng chỉ, tải PDF & thu hồi
  const [detailCert, setDetailCert] = useState<CertificateDto | null>(null);
  const [revokeCert, setRevokeCert] = useState<CertificateDto | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);

  // Quản lý mẫu phôi chứng chỉ (Tab 2)
  const [previewTemplateId, setPreviewTemplateId] = useState<string>('');
  const [templateModalOpen, setTemplateModalOpen] = useState<boolean>(false);
  const [templateModalMode, setTemplateModalMode] = useState<'create' | 'edit'>('create');
  const [editingTemplate, setEditingTemplate] = useState<CertificateTemplateDto | null>(null);

  // Đọc tham số ?search= trên URL nếu chuyển sang từ màn Xét hoàn thành
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const initialSearch = params.get('search');
    if (initialSearch) {
      setSearchQuery(initialSearch);
    }
    const tabParam = params.get('tab');
    if (tabParam === 'templates') {
      setActiveTab('TEMPLATES');
    }
  }, []);

  // 1. Tải toàn bộ chứng chỉ trong phạm vi Data Scope (CBQL: T, AD: A)
  const certificatesQuery = useQuery({
    queryKey: ['ops-certificates'],
    queryFn: () => apiClient.listCertificates({ limit: 200 }),
  });

  // 2. Tải danh sách mẫu phôi chứng chỉ
  const templatesQuery = useQuery({
    queryKey: ['ops-certificate-templates'],
    queryFn: () => apiClient.listCertificateTemplates(),
  });

  // 3. Tải danh sách khóa học phục vụ bộ lọc
  const coursesQuery = useQuery({
    queryKey: ['ops-cert-courses'],
    queryFn: () => apiClient.listCourses({ page: 1, limit: 200 }),
  });

  const certificates = useMemo(
    () => certificatesQuery.data?.data ?? [],
    [certificatesQuery.data?.data]
  );
  const templates = useMemo(
    () => templatesQuery.data?.data ?? [],
    [templatesQuery.data?.data]
  );
  const courses = useMemo(() => coursesQuery.data?.data ?? [], [coursesQuery.data?.data]);

  const templateMap = useMemo(() => {
    const map = new Map<string, CertificateTemplateDto>();
    for (const tpl of templates) {
      map.set(tpl.id, tpl);
    }
    return map;
  }, [templates]);

  useEffect(() => {
    if (!previewTemplateId && templates.length > 0) {
      const def = templates.find((t) => t.isDefault) ?? templates[0];
      if (def) setPreviewTemplateId(def.id);
    }
  }, [templates, previewTemplateId]);

  // Tính KPI chứng chỉ
  const certKpis = useMemo(() => {
    let validCount = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;
    let revokedCount = 0;

    for (const cert of certificates) {
      if (cert.status === 'VALID') {
        validCount += 1;
        if (isCertificateExpiringSoon(cert)) {
          expiringSoonCount += 1;
        }
      } else if (cert.status === 'EXPIRED') {
        expiredCount += 1;
      } else if (cert.status === 'REVOKED') {
        revokedCount += 1;
      }
    }

    return {
      total: certificates.length,
      validCount,
      expiringSoonCount,
      expiredCount,
      revokedCount,
    };
  }, [certificates]);

  // Danh sách khóa học lọc (kết hợp từ courses API + snapshot chứng chỉ đã cấp)
  const filterCourseOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const c of courses) {
      map.set(c.id, { id: c.id, label: `[${c.code}] ${c.title}` });
    }
    for (const cert of certificates) {
      if (!map.has(cert.courseId)) {
        map.set(cert.courseId, {
          id: cert.courseId,
          label: `[${cert.snapshot.courseCode}] ${cert.snapshot.courseTitle}`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [courses, certificates]);

  // Lọc & tìm kiếm tiếng Việt trên Tab 1
  const filteredCertificates = useMemo(() => {
    return certificates.filter((cert) => {
      if (statusFilter === 'EXPIRING_SOON') {
        if (!isCertificateExpiringSoon(cert)) return false;
      } else if (statusFilter !== 'ALL') {
        if (cert.status !== statusFilter) return false;
      }

      if (courseFilter && cert.courseId !== courseFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const snap = cert.snapshot;
        return (
          matchesSearchVN(cert.certCode, searchQuery) ||
          matchesSearchVN(snap.holderFullName, searchQuery) ||
          matchesSearchVN(snap.holderEmployeeCode, searchQuery) ||
          matchesSearchVN(snap.orgName, searchQuery) ||
          matchesSearchVN(snap.courseTitle, searchQuery) ||
          matchesSearchVN(snap.classCode, searchQuery)
        );
      }

      return true;
    });
  }, [certificates, statusFilter, courseFilter, searchQuery]);

  // Đặt lại trang về 1 khi đổi bộ lọc
  useEffect(() => {
    setPage(1);
  }, [statusFilter, courseFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCertificates.length / PAGE_SIZE));
  const pagedCertificates = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredCertificates.slice(start, start + PAGE_SIZE);
  }, [filteredCertificates, page]);

  // Xử lý tải tệp PDF thật từ chuỗi Base64
  const handleDownloadPdf = async (cert: CertificateDto) => {
    if (cert.status === 'REVOKED') {
      toast.error(
        'Chứng chỉ đã bị thu hồi',
        'Theo quy định ATTT Cấp độ 2, chứng chỉ đã thu hồi bị khóa tải xuống tệp PDF.'
      );
      return;
    }
    try {
      setDownloadingCertId(cert.id);
      const res = await apiClient.downloadCertificatePdf(cert.id);
      downloadPdfFromBase64(
        res.data.pdfBase64,
        res.data.fileName || `${cert.certCode}.pdf`
      );
      toast.success(
        'Đã tải PDF chứng chỉ',
        `${res.data.fileName || `${cert.certCode}.pdf`} (SHA-256: ${res.data.verificationHash.slice(0, 12)}…)`
      );
    } catch (err) {
      const info = extractOpsError(err, 'Không thể tải tệp PDF chứng chỉ.');
      toast.error('Tải PDF thất bại', info.message);
    } finally {
      setDownloadingCertId(null);
    }
  };

  // Mutation: Thu hồi chứng chỉ
  const revokeMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RevokeCertificateDto }) =>
      apiClient.revokeCertificate(id, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-certificates'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-class-completion'] });
      toast.success(
        'Đã thu hồi chứng chỉ',
        `Mã ${res.data.certCode} đã chuyển sang trạng thái Đã thu hồi và cập nhật Cổng tra cứu QR.`
      );
      setRevokeCert(null);
      if (detailCert?.id === res.data.id) {
        setDetailCert(res.data);
      }
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể thu hồi chứng chỉ.');
      toast.error('Thu hồi chứng chỉ thất bại', info.message);
    },
  });

  // Mutation: Tạo mẫu chứng chỉ
  const createTemplateMutation = useMutation({
    mutationFn: (payload: CreateCertificateTemplateDto) =>
      apiClient.createCertificateTemplate(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-certificate-templates'] });
      toast.success('Đã tạo mẫu chứng chỉ mới', `"${res.data.name}" (${res.data.code}).`);
      setPreviewTemplateId(res.data.id);
      setTemplateModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể tạo mẫu chứng chỉ.');
      toast.error('Tạo mẫu thất bại', info.message);
    },
  });

  // Mutation: Cập nhật mẫu chứng chỉ
  const updateTemplateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateCertificateTemplateDto }) =>
      apiClient.updateCertificateTemplate(id, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-certificate-templates'] });
      toast.success('Đã cập nhật mẫu phôi chứng chỉ', `"${res.data.name}" đã được lưu.`);
      setPreviewTemplateId(res.data.id);
      setTemplateModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể cập nhật mẫu chứng chỉ.');
      toast.error('Cập nhật mẫu thất bại', info.message);
    },
  });

  const handleTemplateFormSubmit = async (values: CreateCertificateTemplateDto) => {
    if (templateModalMode === 'edit' && editingTemplate) {
      await updateTemplateMutation.mutateAsync({
        id: editingTemplate.id,
        payload: values,
      });
    } else {
      await createTemplateMutation.mutateAsync(values);
    }
  };

  const selectedPreviewTemplate = useMemo(
    () =>
      templates.find((t) => t.id === previewTemplateId) ??
      templates.find((t) => t.isDefault) ??
      templates[0] ??
      null,
    [templates, previewTemplateId]
  );

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Quản lý chứng chỉ' }]} />

      <OpsPageHeader
        title="Quản lý chứng chỉ điện tử & Mẫu phôi VBS"
        subtitle="Theo dõi sổ chứng chỉ VBS-YYYY-XXXX đã phát hành, kiểm soát hạn tái sát hạch ATLĐ 24 tháng, thu hồi và quản lý mẫu phôi chứng chỉ."
        badge={<Badge variant="brand">Chỉ dành cho CBQL &amp; AD</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void certificatesQuery.refetch();
                void templatesQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  certificatesQuery.isFetching || templatesQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('TEMPLATES');
                setTemplateModalMode('create');
                setEditingTemplate(null);
                setTemplateModalOpen(true);
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <Plus className="h-4 w-4" />
              Tạo mẫu phôi mới
            </button>

            <Link href="/ops/completion-reviews" className="vbs-btn vbs-btn-primary">
              <CheckCheck className="h-4 w-4" />
              Xét hoàn thành &amp; Cấp hàng loạt
            </Link>
          </>
        }
      />

      {certificatesQuery.isError ? (
        <OpsErrorBanner
          error={certificatesQuery.error}
          onRetry={() => void certificatesQuery.refetch()}
          title="Không thể tải sổ quản lý chứng chỉ"
        />
      ) : null}

      {templatesQuery.isError ? (
        <OpsErrorBanner
          error={templatesQuery.error}
          onRetry={() => void templatesQuery.refetch()}
          title="Không thể tải danh sách mẫu phôi chứng chỉ"
        />
      ) : null}

      {/* Thanh chuyển đổi 2 Tab rõ ràng */}
      <div
        role="tablist"
        aria-label="Chuyển đổi phân mục quản lý chứng chỉ"
        className="mb-5 inline-flex flex-wrap gap-1.5 rounded-[12px] border border-vbs-border bg-vbs-surface p-1.5 shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'REGISTRY'}
          onClick={() => setActiveTab('REGISTRY')}
          className={`inline-flex items-center gap-2 rounded-[9px] px-4 py-2 text-[13.5px] font-semibold transition-colors ${
            activeTab === 'REGISTRY'
              ? 'bg-brand text-white shadow-sm'
              : 'text-vbs-muted hover:bg-vbs-bg hover:text-vbs-text'
          }`}
        >
          <Award className="h-4 w-4" />
          <span>Sổ quản lý chứng chỉ đã cấp</span>
          <span
            className={`vbs-tabular rounded-full px-2 py-0.5 text-[11px] font-bold ${
              activeTab === 'REGISTRY'
                ? 'bg-white/20 text-white'
                : 'bg-brand-50 text-brand'
            }`}
          >
            {formatNumberVN(certificates.length, 0)}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'TEMPLATES'}
          onClick={() => setActiveTab('TEMPLATES')}
          className={`inline-flex items-center gap-2 rounded-[9px] px-4 py-2 text-[13.5px] font-semibold transition-colors ${
            activeTab === 'TEMPLATES'
              ? 'bg-brand text-white shadow-sm'
              : 'text-vbs-muted hover:bg-vbs-bg hover:text-vbs-text'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Quản lý mẫu phôi chứng chỉ</span>
          <span
            className={`vbs-tabular rounded-full px-2 py-0.5 text-[11px] font-bold ${
              activeTab === 'TEMPLATES'
                ? 'bg-white/20 text-white'
                : 'bg-brand-50 text-brand'
            }`}
          >
            {formatNumberVN(templates.length, 0)}
          </span>
        </button>
      </div>

      {/* ======================================================================
          TAB 1: SỔ QUẢN LÝ CHỨNG CHỈ ĐÃ CẤP
         ====================================================================== */}
      {activeTab === 'REGISTRY' ? (
        <div>
          {/* 4 Thẻ KPI Sổ chứng chỉ */}
          <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <OpsKpiCard
              label="Tổng chứng chỉ đã cấp"
              value={certKpis.total}
              subtitle={`${formatNumberVN(certKpis.expiredCount, 0)} chứng chỉ đã hết hiệu lực`}
              tone="brand"
              icon={<Award className="h-5 w-5" />}
              loading={certificatesQuery.isLoading}
            />
            <OpsKpiCard
              label="Còn hiệu lực"
              value={certKpis.validCount}
              subtitle="Xác thực hợp lệ trên cổng QR công khai"
              tone="green"
              icon={<CheckCircle2 className="h-5 w-5" />}
              loading={certificatesQuery.isLoading}
            />
            <OpsKpiCard
              label={`Sắp hết hạn (≤ ${CERT_EXPIRING_SOON_DAYS} ngày)`}
              value={certKpis.expiringSoonCount}
              subtitle="Cần lên kế hoạch tái sát hạch ATLĐ"
              tone="amber"
              icon={<AlertTriangle className="h-5 w-5" />}
              loading={certificatesQuery.isLoading}
            />
            <OpsKpiCard
              label="Đã thu hồi"
              value={certKpis.revokedCount}
              subtitle="Đã khóa tải PDF & cảnh báo trên cổng QR"
              tone="red"
              icon={<AlertOctagon className="h-5 w-5" />}
              loading={certificatesQuery.isLoading}
            />
          </section>

          {/* Khung lọc & Bảng danh sách chứng chỉ */}
          <section className="vbs-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-vbs-border p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2.5">
                <div className="relative min-w-[260px] flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm mã VBS-YYYY-XXXX, họ tên, mã NV, đơn vị..."
                    className="vbs-input pl-9"
                  />
                </div>

                <select
                  aria-label="Lọc trạng thái chứng chỉ"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilterOption)}
                  className="vbs-input w-auto min-w-[185px]"
                >
                  <option value="ALL">Mọi trạng thái hiệu lực</option>
                  <option value="VALID">{CERTIFICATE_STATUS_LABELS_VN.VALID}</option>
                  <option value="EXPIRING_SOON">
                    Sắp hết hạn (≤ {CERT_EXPIRING_SOON_DAYS} ngày)
                  </option>
                  <option value="EXPIRED">{CERTIFICATE_STATUS_LABELS_VN.EXPIRED}</option>
                  <option value="REVOKED">{CERTIFICATE_STATUS_LABELS_VN.REVOKED}</option>
                </select>

                <select
                  aria-label="Lọc theo khóa học"
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="vbs-input w-auto min-w-[210px] max-w-xs"
                >
                  <option value="">Tất cả khóa học</option>
                  {filterCourseOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {statusFilter !== 'ALL' || courseFilter || searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setCourseFilter('');
                    setSearchQuery('');
                  }}
                  className="text-[12.5px] font-semibold text-brand hover:underline"
                >
                  Xóa bộ lọc
                </button>
              ) : null}
            </div>

            {certificatesQuery.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : filteredCertificates.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Award className="h-6 w-6" />}
                  title={
                    certificates.length === 0
                      ? 'Chưa có chứng chỉ nào được phát hành'
                      : 'Không tìm thấy chứng chỉ khớp điều kiện lọc'
                  }
                  description={
                    certificates.length === 0
                      ? 'Chứng chỉ VBS-YYYY-XXXX sẽ được tự động sinh sau khi CBQL phê duyệt kết quả Đạt tại màn Xét hoàn thành khóa học.'
                      : 'Vui lòng thử từ khóa khác hoặc đặt lại bộ lọc trạng thái / khóa học.'
                  }
                  action={
                    certificates.length === 0 ? (
                      <Link href="/ops/completion-reviews" className="vbs-btn vbs-btn-primary">
                        Đi tới Xét hoàn thành khóa học
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter('ALL');
                          setCourseFilter('');
                          setSearchQuery('');
                        }}
                        className="vbs-btn vbs-btn-secondary"
                      >
                        Đặt lại bộ lọc
                      </button>
                    )
                  }
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-bold uppercase tracking-wide text-vbs-muted">
                        <th className="px-4 py-3">Mã chứng chỉ</th>
                        <th className="px-3 py-3">Học viên &amp; Mã NV</th>
                        <th className="px-3 py-3">Đơn vị công tác</th>
                        <th className="px-3 py-3">Khóa học &amp; Lớp</th>
                        <th className="px-3 py-3">Ngày cấp / Hiệu lực</th>
                        <th className="px-3 py-3">Trạng thái</th>
                        <th className="px-4 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vbs-border">
                      {pagedCertificates.map((cert) => {
                        const snap = cert.snapshot;
                        const isRevoked = cert.status === 'REVOKED';
                        const isDownloading = downloadingCertId === cert.id;

                        return (
                          <tr
                            key={cert.id}
                            className="transition-colors hover:bg-vbs-surface2"
                          >
                            <td className="whitespace-nowrap px-4 py-3.5 align-middle">
                              <button
                                type="button"
                                onClick={() => setDetailCert(cert)}
                                className="inline-flex items-center gap-1.5 font-mono text-[13.5px] font-bold text-brand hover:underline"
                              >
                                <QrCode className="h-4 w-4 text-accent" />
                                <span>{cert.certCode}</span>
                              </button>
                              <div className="mt-0.5 text-[11px] text-vbs-faint">
                                {snap.templateName}
                              </div>
                            </td>

                            <td className="px-3 py-3.5 align-middle">
                              <div className="flex items-center gap-2.5">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-[11.5px] font-bold text-brand">
                                  {getInitialsVN(snap.holderFullName)}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-semibold text-vbs-text">
                                    {snap.holderFullName}
                                  </div>
                                  <div className="font-mono text-[11.5px] text-vbs-muted">
                                    {snap.holderEmployeeCode || '—'}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="max-w-[210px] px-3 py-3.5 align-middle">
                              <div
                                className="truncate font-medium text-vbs-text"
                                title={snap.orgName}
                              >
                                {snap.orgName}
                              </div>
                              {snap.positionName ? (
                                <div className="truncate text-[11.5px] text-vbs-muted">
                                  {snap.positionName}
                                </div>
                              ) : null}
                            </td>

                            <td className="max-w-[240px] px-3 py-3.5 align-middle">
                              <div
                                className="truncate font-semibold text-vbs-text"
                                title={snap.courseTitle}
                              >
                                {snap.courseTitle}
                              </div>
                              <div className="text-[11.5px] text-vbs-muted">
                                Lớp: {snap.classCode}
                                {typeof snap.finalWeightedScore === 'number'
                                  ? ` · Điểm: ${formatNumberVN(snap.finalWeightedScore, 2)}`
                                  : ''}
                              </div>
                            </td>

                            <td className="vbs-tabular whitespace-nowrap px-3 py-3.5 align-middle">
                              <div className="font-medium text-vbs-text">
                                Cấp: {formatDateVN(cert.issuedAt)}
                              </div>
                              <div className="text-[11.5px] text-vbs-muted">
                                Hạn:{' '}
                                {cert.expiresAt ? (
                                  <strong>{formatDateVN(cert.expiresAt)}</strong>
                                ) : (
                                  'Không thời hạn'
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3.5 align-middle">
                              <CertificateStatusBadge
                                status={cert.status}
                                expiresAt={cert.expiresAt}
                                isExpiringSoon={cert.isExpiringSoon}
                              />
                              {isRevoked && cert.revokedReason ? (
                                <div
                                  className="mt-1 max-w-[190px] truncate text-[11px] text-danger"
                                  title={cert.revokedReason}
                                >
                                  Lý do: {cert.revokedReason}
                                </div>
                              ) : null}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5 text-right align-middle">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailCert(cert)}
                                  title="Xem phôi chứng chỉ, mã QR SVG & SHA-256"
                                  className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-white px-2.5 py-1.5 text-[12px] font-semibold text-vbs-text transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Chi tiết</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isRevoked || isDownloading}
                                  onClick={() => void handleDownloadPdf(cert)}
                                  title={
                                    isRevoked
                                      ? 'Chứng chỉ đã thu hồi bị khóa tải PDF'
                                      : 'Tải PDF chứng chỉ về máy'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-brand/30 bg-brand-50 px-2.5 py-1.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{isDownloading ? 'Đang tải…' : 'PDF'}</span>
                                </button>

                                <Link
                                  href={resolveVerifyPath(cert.certCode)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Mở cổng xác thực QR công khai"
                                  className="inline-grid h-8 w-8 place-items-center rounded-lg border border-vbs-border bg-white text-vbs-muted transition-colors hover:border-brand hover:text-brand"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Link>

                                {!isRevoked ? (
                                  <button
                                    type="button"
                                    onClick={() => setRevokeCert(cert)}
                                    title="Thu hồi chứng chỉ"
                                    className="inline-flex items-center gap-1 rounded-lg border border-danger/30 bg-danger-50 px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger hover:text-white"
                                  >
                                    <AlertOctagon className="h-3.5 w-3.5" />
                                    <span>Thu hồi</span>
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <OpsPagination
                  page={page}
                  limit={PAGE_SIZE}
                  totalItems={filteredCertificates.length}
                  totalPages={totalPages}
                  itemLabel="chứng chỉ"
                  onPageChange={setPage}
                />
              </>
            )}
          </section>
        </div>
      ) : (
        /* ======================================================================
           TAB 2: QUẢN LÝ MẪU PHÔI CHỨNG CHỈ
           ====================================================================== */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Cột trái: Danh sách các mẫu chứng chỉ */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15.5px] font-bold text-vbs-text">
                Danh sách mẫu phôi chứng chỉ ({formatNumberVN(templates.length, 0)})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setTemplateModalMode('create');
                  setEditingTemplate(null);
                  setTemplateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm mẫu mới
              </button>
            </div>

            {templatesQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : templates.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="Chưa có mẫu phôi chứng chỉ nào"
                description="Tạo mẫu phôi chuẩn VBS–TKV (24 tháng cho An toàn lao động hoặc không thời hạn cho Bồi dưỡng quản trị) để cấp phát tự động."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateModalMode('create');
                      setEditingTemplate(null);
                      setTemplateModalOpen(true);
                    }}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Tạo mẫu chứng chỉ đầu tiên
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                {templates.map((tpl) => {
                  const isPreviewed = selectedPreviewTemplate?.id === tpl.id;
                  return (
                    <article
                      key={tpl.id}
                      onClick={() => setPreviewTemplateId(tpl.id)}
                      className={`cursor-pointer rounded-vbs border p-4 transition-all ${
                        isPreviewed
                          ? 'border-brand bg-brand-50/45 shadow-vbs'
                          : 'border-vbs-border bg-vbs-surface hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11.5px] font-semibold text-vbs-muted">
                              {tpl.code}
                            </span>
                            {tpl.isDefault ? (
                              <Badge variant="accent">
                                <Star className="h-3 w-3" />
                                Mặc định
                              </Badge>
                            ) : null}
                            {!tpl.isActive ? (
                              <Badge variant="neutral">Ngừng kích hoạt</Badge>
                            ) : (
                              <Badge variant="success">Đang áp dụng</Badge>
                            )}
                          </div>
                          <h3 className="mt-1 text-[14.5px] font-bold text-vbs-text">
                            {tpl.name}
                          </h3>
                        </div>

                        <span
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 shrink-0 rounded-full border border-white shadow-sm"
                          style={{ backgroundColor: tpl.accentColor || '#D99A2B' }}
                        />
                      </div>

                      {tpl.description ? (
                        <p className="mt-1.5 line-clamp-2 text-[12.5px] text-vbs-muted">
                          {tpl.description}
                        </p>
                      ) : null}

                      <div className="mt-3 grid gap-1.5 border-t border-vbs-border pt-2.5 text-[12px] text-vbs-muted">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-brand" />
                            Hiệu lực mặc định:
                          </span>
                          <strong className="text-vbs-text">
                            {tpl.defaultValidityMonths
                              ? `${formatNumberVN(tpl.defaultValidityMonths, 0)} tháng${
                                  tpl.defaultValidityMonths === 24 ? ' (Chuẩn ATLĐ)' : ''
                                }`
                              : 'Không thời hạn'}
                          </strong>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span>Người ký phôi:</span>
                          <strong className="truncate text-vbs-text">{tpl.signerName}</strong>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span>Chức danh:</span>
                          <span className="truncate text-right text-vbs-text">
                            {tpl.signerTitle}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <SignatureModeBadge mode={tpl.signatureMode} />

                        <div className="flex items-center gap-1.5">
                          {typeof tpl.issuedCount === 'number' ? (
                            <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                              Đã cấp: {formatNumberVN(tpl.issuedCount, 0)}
                            </span>
                          ) : null}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTemplateModalMode('edit');
                              setEditingTemplate(tpl);
                              setTemplateModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-brand/30 bg-white px-2.5 py-1 text-[12px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Chỉnh sửa
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cột phải: Khung xem trước trực tiếp mẫu đang chọn */}
          <div className="lg:col-span-7">
            <div className="vbs-card sticky top-20 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[14.5px] font-bold text-vbs-text">
                    <Eye className="h-4 w-4 text-brand" />
                    <span>
                      Xem trước phôi chứng chỉ:{' '}
                      {selectedPreviewTemplate ? selectedPreviewTemplate.name : 'Mẫu chuẩn VBS'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-vbs-muted">
                    Bản xem trước hiển thị bố cục quốc hiệu, trường động, mã QR SVG nội bộ và chữ ký
                    người có thẩm quyền.
                  </p>
                </div>

                {selectedPreviewTemplate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateModalMode('edit');
                      setEditingTemplate(selectedPreviewTemplate);
                      setTemplateModalOpen(true);
                    }}
                    className="vbs-btn vbs-btn-secondary"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Tùy chỉnh mẫu này
                  </button>
                ) : null}
              </div>

              {selectedPreviewTemplate ? (
                <>
                  <VbsCertificatePreview
                    data={{
                      certCode: 'VBS-2026-0148',
                      titleText: selectedPreviewTemplate.titleText,
                      issuerName: selectedPreviewTemplate.issuerName,
                      holderFullName: 'Nguyễn Văn An',
                      holderEmployeeCode: 'TKV-HL-10284',
                      orgName: 'Công ty Than Hà Lầm — Vinacomin',
                      positionName: 'Kỹ sư An toàn Khai thác Mỏ',
                      courseTitle:
                        selectedPreviewTemplate.defaultValidityMonths === 24
                          ? 'Huấn luyện An toàn vệ sinh lao động hầm lò định kỳ năm 2026'
                          : 'Bồi dưỡng Năng lực Quản trị Cấp trung Tập đoàn TKV',
                      courseCode:
                        selectedPreviewTemplate.defaultValidityMonths === 24
                          ? 'ATLD-2026'
                          : 'QT-TKV-2026',
                      classCode: 'LỚP VBS-2026-12',
                      finalScore: 8.8,
                      issuedAt: '2026-12-16',
                      expiresAt: null,
                      validityMonths: selectedPreviewTemplate.defaultValidityMonths,
                      signerName: selectedPreviewTemplate.signerName,
                      signerTitle: selectedPreviewTemplate.signerTitle,
                      signatureMode: selectedPreviewTemplate.signatureMode,
                      accentColor: selectedPreviewTemplate.accentColor,
                      status: 'VALID',
                    }}
                  />

                  <div className="mt-4 rounded-lg border border-vbs-border bg-vbs-surface2 p-3 text-[12px] text-vbs-muted">
                    <strong className="text-vbs-text">Các trường động tự động trộn khi cấp:</strong>{' '}
                    {(selectedPreviewTemplate.dynamicFields ?? []).join(', ')}
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={<Eye className="h-6 w-6" />}
                  title="Chọn một mẫu chứng chỉ ở danh sách bên trái"
                  description="Bấm vào thẻ mẫu phôi chứng chỉ bất kỳ để xem trước bố cục hiển thị và quy tắc hiệu lực."
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Xem chi tiết chứng chỉ + QR SVG + SHA-256 */}
      <CertificateDetailModal
        open={Boolean(detailCert)}
        certificate={detailCert}
        accentColor={
          detailCert ? templateMap.get(detailCert.templateId)?.accentColor : undefined
        }
        downloading={Boolean(detailCert && downloadingCertId === detailCert.id)}
        onClose={() => setDetailCert(null)}
        onDownloadPdf={(cert) => void handleDownloadPdf(cert)}
        onRequestRevoke={(cert) => {
          setRevokeCert(cert);
        }}
      />

      {/* Modal Thu hồi chứng chỉ (bắt buộc nhập lý do >= 5 ký tự) */}
      <RevokeCertificateModal
        open={Boolean(revokeCert)}
        certificate={revokeCert}
        submitting={revokeMutation.isPending}
        onClose={() => setRevokeCert(null)}
        onConfirm={async (certId, payload) => {
          await revokeMutation.mutateAsync({ id: certId, payload });
        }}
      />

      {/* Modal Tạo / Cập nhật Mẫu phôi chứng chỉ */}
      <CertificateTemplateFormModal
        open={templateModalOpen}
        mode={templateModalMode}
        initialTemplate={editingTemplate}
        submitting={createTemplateMutation.isPending || updateTemplateMutation.isPending}
        onClose={() => setTemplateModalOpen(false)}
        onSubmit={handleTemplateFormSubmit}
      />
    </div>
  );
}

export default function OpsCertificatesPage() {
  return (
    <PermissionGate
      permission="CERT_COMPLETION"
      fallback={
        <OpsAccessDenied
          title="Chức năng Quản lý chứng chỉ chỉ dành cho CBQL Đào tạo & Quản trị Hệ thống"
          description="Sổ quản lý chứng chỉ VBS-YYYY-XXXX, nghiệp vụ thu hồi và cấu hình mẫu phôi chứng chỉ yêu cầu quyền CERT_COMPLETION (ẩn và chặn đối với vai trò Giảng viên thuần túy)."
        />
      }
    >
      <OpsCertificatesContent />
    </PermissionGate>
  );
}
