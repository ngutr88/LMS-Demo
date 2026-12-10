'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Award,
  Bell,
  Check,
  GraduationCap,
  Loader2,
  Mail,
  Palette,
  Phone,
  RotateCcw,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  UpdateSystemSettingsSchema,
  type SystemSettingsDto,
  type UpdateSystemSettingsDto,
} from '@lms/shared-types';
import { VBS_COLORS, formatDateTimeVN } from '@lms/design-tokens';
import {
  AdminBreadcrumb,
  AdminErrorBanner,
  AdminPageHeader,
  AdminToastViewport,
  extractErrorMessage,
  useAdminToast,
} from '@/components/admin/AdminUi';

const DEFAULT_SETTINGS_FALLBACK: SystemSettingsDto = {
  branding: {
    systemName: 'E-Learning VBS',
    organizationName: 'Trường Quản trị Kinh doanh Vinacomin (VBS)',
    parentGroupName: 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)',
    logoUrl: '/logo-school-round.png',
    primaryColor: VBS_COLORS.brand,
    accentColor: VBS_COLORS.accent,
    supportEmail: 'hotro.elearning@vbs.edu.vn',
    supportHotline: '0203.3855.118',
    footerText: '© Trường Quản trị Kinh doanh Vinacomin (VBS — TKV) · Chuẩn ATTT Cấp độ 2',
  },
  grading: {
    scaleType: 'SCALE_10',
    defaultPassScore: 5.0,
    roundingMode: 'ONE_DECIMAL',
    mandatoryVideoMinPct: 90,
    maxExamViolations: 3,
  },
  notifications: [
    {
      eventKey: 'ENROLLMENT_APPROVED',
      label: 'Duyệt đăng ký lớp học',
      description: 'Thông báo khi CBQL phê duyệt hoặc phân công học viên vào lớp đào tạo.',
      inAppEnabled: true,
      emailEnabled: true,
      subjectTemplate: '[VBS] Thông báo phê duyệt ghi danh lớp học {{className}}',
    },
    {
      eventKey: 'EXAM_REMINDER',
      label: 'Nhắc lịch ca thi sát hạch',
      description: 'Tự động nhắc trước giờ mở phòng thi trực tuyến 24 giờ và 60 phút.',
      inAppEnabled: true,
      emailEnabled: true,
      subjectTemplate: '[VBS] Nhắc lịch dự thi sát hạch {{examSessionName}}',
    },
    {
      eventKey: 'CERT_ISSUED',
      label: 'Phát hành chứng chỉ đào tạo',
      description: 'Gửi mã chứng chỉ VBS-YYYY-XXXX sau khi CBQL phê duyệt xét hoàn thành.',
      inAppEnabled: true,
      emailEnabled: true,
      subjectTemplate: '[VBS] Chứng chỉ hoàn thành khóa học {{courseName}} đã được cấp',
    },
    {
      eventKey: 'POST_COURSE_SURVEY',
      label: 'Khảo sát đánh giá sau đào tạo',
      description: 'Mời học viên gửi đánh giá chất lượng giảng dạy và mức độ áp dụng thực tế.',
      inAppEnabled: true,
      emailEnabled: false,
      subjectTemplate: '[VBS] Mời tham gia khảo sát chất lượng khóa học {{courseName}}',
    },
    {
      eventKey: 'ACCOUNT_SECURITY',
      label: 'Cảnh báo bảo mật & xác thực MFA',
      description: 'Gửi mã OTP 6 số, cảnh báo đăng nhập lạ hoặc khóa tạm thời tài khoản.',
      inAppEnabled: true,
      emailEnabled: true,
      subjectTemplate: '[VBS ATTT] Cảnh báo bảo mật tài khoản {{username}}',
    },
  ],
  authPolicy: {
    adSsoEnabled: true,
    localMfaRequired: true,
    lockoutThreshold: 5,
    lockoutDurationMinutes: 15,
    accessTokenTtlMinutes: 15,
    auditRetentionMonths: 24,
  },
};

function deepCloneSettings(src: SystemSettingsDto): SystemSettingsDto {
  return JSON.parse(JSON.stringify(src)) as SystemSettingsDto;
}

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { toasts, pushToast, dismissToast } = useAdminToast();

  const [draft, setDraft] = useState<SystemSettingsDto>(() =>
    deepCloneSettings(DEFAULT_SETTINGS_FALLBACK)
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const res = await apiClient.admin.getSettings();
      return res.data;
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setDraft(
        deepCloneSettings({
          ...DEFAULT_SETTINGS_FALLBACK,
          ...settingsQuery.data,
          branding: {
            ...DEFAULT_SETTINGS_FALLBACK.branding,
            ...settingsQuery.data.branding,
          },
          grading: {
            ...DEFAULT_SETTINGS_FALLBACK.grading,
            ...settingsQuery.data.grading,
          },
          notifications:
            settingsQuery.data.notifications && settingsQuery.data.notifications.length > 0
              ? settingsQuery.data.notifications
              : DEFAULT_SETTINGS_FALLBACK.notifications,
          authPolicy: {
            ...DEFAULT_SETTINGS_FALLBACK.authPolicy!,
            ...(settingsQuery.data.authPolicy ?? {}),
          },
        })
      );
    }
  }, [settingsQuery.data]);

  const baseline = useMemo<SystemSettingsDto>(() => {
    if (!settingsQuery.data) return DEFAULT_SETTINGS_FALLBACK;
    return {
      ...DEFAULT_SETTINGS_FALLBACK,
      ...settingsQuery.data,
      branding: {
        ...DEFAULT_SETTINGS_FALLBACK.branding,
        ...settingsQuery.data.branding,
      },
      grading: {
        ...DEFAULT_SETTINGS_FALLBACK.grading,
        ...settingsQuery.data.grading,
      },
      notifications:
        settingsQuery.data.notifications && settingsQuery.data.notifications.length > 0
          ? settingsQuery.data.notifications
          : DEFAULT_SETTINGS_FALLBACK.notifications,
      authPolicy: {
        ...DEFAULT_SETTINGS_FALLBACK.authPolicy!,
        ...(settingsQuery.data.authPolicy ?? {}),
      },
    };
  }, [settingsQuery.data]);

  const isDirty = useMemo(() => {
    return (
      JSON.stringify({
        branding: draft.branding,
        grading: draft.grading,
        notifications: draft.notifications,
        authPolicy: draft.authPolicy,
      }) !==
      JSON.stringify({
        branding: baseline.branding,
        grading: baseline.grading,
        notifications: baseline.notifications,
        authPolicy: baseline.authPolicy,
      })
    );
  }, [draft, baseline]);

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateSystemSettingsDto) =>
      apiClient.admin.updateSettings(payload),
    onSuccess: async (res) => {
      setValidationError(null);
      setDraft(deepCloneSettings(res.data));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
      pushToast(
        'success',
        'Đã lưu thiết lập cấu hình hệ thống',
        'Các tham số thương hiệu VBS, thang điểm và mẫu thông báo đã được cập nhật.'
      );
    },
    onError: (err) => {
      const info = extractErrorMessage(err, 'Không thể lưu thiết lập hệ thống.');
      pushToast('error', 'Lưu cấu hình thất bại', info.message);
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (
      draft.grading.scaleType === 'SCALE_10' &&
      (draft.grading.defaultPassScore < 0 || draft.grading.defaultPassScore > 10)
    ) {
      setValidationError('Với Thang điểm 10, điểm đạt mặc định phải nằm trong khoảng 0 đến 10.');
      return;
    }

    if (/^https?:\/\//i.test(draft.branding.logoUrl.trim())) {
      setValidationError(
        'Để tuân thủ kiến trúc Intranet TKV không phụ thuộc CDN ngoài, đường dẫn Logo phải là đường dẫn nội bộ (ví dụ: /logo-school-round.png).'
      );
      return;
    }

    const payloadCandidate: UpdateSystemSettingsDto = {
      branding: draft.branding,
      grading: draft.grading,
      notifications: draft.notifications,
      authPolicy: draft.authPolicy,
    };

    const parsed = UpdateSystemSettingsSchema.safeParse(payloadCandidate);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? 'Dữ liệu cấu hình chưa hợp lệ.'
      );
      return;
    }

    saveMutation.mutate(parsed.data);
  };

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-[1480px] min-w-0 pb-16">
      <AdminBreadcrumb current="Thiết lập hệ thống" />

      <AdminPageHeader
        title="Thiết lập cấu hình hệ thống"
        subtitle="Quản trị nhận diện thương hiệu VBS — TKV, quy chế thang điểm khảo thí và mẫu thông báo tự động"
        actions={
          <>
            {isDirty ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(deepCloneSettings(baseline));
                  setValidationError(null);
                }}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3.5 text-[13.5px] font-semibold text-vbs-muted transition-colors hover:border-danger hover:text-danger"
              >
                <Undo2 className="h-4 w-4" />
                Hủy thay đổi
              </button>
            ) : null}
            <button
              type="submit"
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Lưu thiết lập
            </button>
          </>
        }
      />

      {settingsQuery.isError ? (
        <AdminErrorBanner
          error={settingsQuery.error}
          title="Không thể tải cấu hình hệ thống từ máy chủ"
          onRetry={() => {
            void settingsQuery.refetch();
          }}
        />
      ) : null}

      {validationError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 px-4 py-3 text-[13px] text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      ) : null}

      {settingsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <div className="h-72 animate-pulse rounded-vbs border border-vbs-border bg-vbs-surface" />
            <div className="h-56 animate-pulse rounded-vbs border border-vbs-border bg-vbs-surface" />
          </div>
          <div className="h-96 animate-pulse rounded-vbs border border-vbs-border bg-vbs-surface" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(340px,1fr)]">
          {/* Cột trái: Nhận diện thương hiệu VBS + Thang điểm */}
          <div className="space-y-5 min-w-0">
            {/* 1. Nhận diện thương hiệu VBS */}
            <section className="rounded-vbs border border-vbs-border bg-vbs-surface p-5 shadow-vbs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand">
                    <Palette className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <h2 className="text-[16px] font-bold text-vbs-text">
                      Nhận diện thương hiệu VBS — TKV
                    </h2>
                    <p className="text-[12.5px] text-vbs-muted">
                      Thông tin đơn vị đào tạo, bảng màu thương hiệu và đầu mối hỗ trợ kỹ thuật
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      branding: {
                        ...prev.branding,
                        primaryColor: VBS_COLORS.brand,
                        accentColor: VBS_COLORS.accent,
                        logoUrl: '/logo-school-round.png',
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Khôi phục màu chuẩn VBS
                </button>
              </div>

              {/* Khung xem trước trực quan */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={{ backgroundColor: draft.branding.primaryColor }}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-[13px] font-bold text-white shadow-sm"
                  >
                    VBS
                  </div>
                  <div className="min-w-0">
                    <strong
                      style={{ color: draft.branding.primaryColor }}
                      className="block truncate text-[15px] font-bold"
                    >
                      {draft.branding.systemName || 'E-Learning VBS'}
                    </strong>
                    <small className="block truncate text-[12px] text-vbs-muted">
                      {draft.branding.organizationName} · {draft.branding.parentGroupName}
                    </small>
                  </div>
                </div>
                <span
                  style={{ backgroundColor: draft.branding.accentColor }}
                  className="rounded-full px-3 py-1 text-[11.5px] font-semibold text-white"
                >
                  Xem trước nhãn nhấn
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="set-sys-name"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Tên hệ thống <span className="text-danger">*</span>
                  </label>
                  <input
                    id="set-sys-name"
                    type="text"
                    required
                    value={draft.branding.systemName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, systemName: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-logo-url"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Đường dẫn Logo nội bộ (Offline Intranet) <span className="text-danger">*</span>
                  </label>
                  <input
                    id="set-logo-url"
                    type="text"
                    required
                    value={draft.branding.logoUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, logoUrl: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 font-mono text-[12.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-org-name"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Tên đơn vị đào tạo <span className="text-danger">*</span>
                  </label>
                  <input
                    id="set-org-name"
                    type="text"
                    required
                    value={draft.branding.organizationName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, organizationName: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-parent-group"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Tập đoàn chủ quản <span className="text-danger">*</span>
                  </label>
                  <input
                    id="set-parent-group"
                    type="text"
                    required
                    value={draft.branding.parentGroupName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, parentGroupName: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                {/* Màu chủ đạo & Màu nhấn */}
                <div>
                  <label
                    htmlFor="set-primary-color"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Màu thương hiệu chủ đạo (HEX)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Chọn màu chủ đạo"
                      value={
                        /^#[0-9A-Fa-f]{6}$/.test(draft.branding.primaryColor)
                          ? draft.branding.primaryColor
                          : '#1c498c'
                      }
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, primaryColor: e.target.value },
                        }))
                      }
                      className="h-10 w-12 cursor-pointer rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface p-1"
                    />
                    <input
                      id="set-primary-color"
                      type="text"
                      value={draft.branding.primaryColor}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, primaryColor: e.target.value },
                        }))
                      }
                      className="h-10 flex-1 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 font-mono text-[13px] text-vbs-text outline-none focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="set-accent-color"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Màu nhấn phụ trợ (HEX)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Chọn màu nhấn"
                      value={
                        /^#[0-9A-Fa-f]{6}$/.test(draft.branding.accentColor)
                          ? draft.branding.accentColor
                          : '#D99A2B'
                      }
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, accentColor: e.target.value },
                        }))
                      }
                      className="h-10 w-12 cursor-pointer rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface p-1"
                    />
                    <input
                      id="set-accent-color"
                      type="text"
                      value={draft.branding.accentColor}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, accentColor: e.target.value },
                        }))
                      }
                      className="h-10 flex-1 rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 font-mono text-[13px] text-vbs-text outline-none focus:border-brand"
                    />
                  </div>
                </div>

                {/* Email & Hotline hỗ trợ */}
                <div>
                  <label
                    htmlFor="set-support-email"
                    className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-vbs-text"
                  >
                    <Mail className="h-3.5 w-3.5 text-vbs-muted" />
                    Email hỗ trợ học viên &amp; đơn vị
                  </label>
                  <input
                    id="set-support-email"
                    type="email"
                    required
                    value={draft.branding.supportEmail}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, supportEmail: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-support-hotline"
                    className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-vbs-text"
                  >
                    <Phone className="h-3.5 w-3.5 text-vbs-muted" />
                    Đường dây nóng hỗ trợ kỹ thuật
                  </label>
                  <input
                    id="set-support-hotline"
                    type="text"
                    required
                    value={draft.branding.supportHotline}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, supportHotline: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="set-footer"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Thông điệp chân trang (Footer)
                  </label>
                  <input
                    id="set-footer"
                    type="text"
                    value={draft.branding.footerText}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, footerText: e.target.value },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                  />
                </div>
              </div>
            </section>

            {/* 2. Cấu hình Thang điểm hệ thống & Quy chế Khảo thí */}
            <section className="rounded-vbs border border-vbs-border bg-vbs-surface p-5 shadow-vbs">
              <div className="mb-4 flex items-center gap-2.5 border-b border-vbs-border pb-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-success-50 text-success">
                  <GraduationCap className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <h2 className="text-[16px] font-bold text-vbs-text">
                    Thang điểm hệ thống &amp; Quy chế Đào tạo
                  </h2>
                  <p className="text-[12.5px] text-vbs-muted">
                    Áp dụng mặc định khi khởi tạo lớp học, đề thi sát hạch và xét hoàn thành cấp chứng chỉ
                  </p>
                </div>
              </div>

              {/* Thẻ chọn hệ thang điểm (Radio Cards) */}
              <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      value: 'SCALE_10',
                      title: 'Hệ thang điểm 10 (0,0 – 10,0)',
                      desc: 'Chuẩn đào tạo & sát hạch doanh nghiệp Việt Nam (Điểm đạt thường là 5,0 hoặc 7,0 với ATLĐ)',
                    },
                    {
                      value: 'SCALE_100',
                      title: 'Hệ thang điểm 100 (0 – 100)',
                      desc: 'Phù hợp cho bài thi trắc nghiệm nhiều câu hỏi hoặc gói bài giảng SCORM 2004',
                    },
                  ] as const
                ).map((opt) => {
                  const active = draft.grading.scaleType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => {
                          let nextPass = prev.grading.defaultPassScore;
                          if (prev.grading.scaleType !== opt.value) {
                            nextPass =
                              opt.value === 'SCALE_100'
                                ? Math.min(100, Math.round(prev.grading.defaultPassScore * 10))
                                : Number((prev.grading.defaultPassScore / 10).toFixed(1));
                          }
                          return {
                            ...prev,
                            grading: {
                              ...prev.grading,
                              scaleType: opt.value,
                              defaultPassScore: nextPass,
                            },
                          };
                        })
                      }
                      className={`rounded-vbs-sm border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-brand bg-brand-50/70 ring-1 ring-brand'
                          : 'border-vbs-borderStrong bg-vbs-surface hover:border-brand/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong
                          className={`text-[13.5px] font-bold ${
                            active ? 'text-brand' : 'text-vbs-text'
                          }`}
                        >
                          {opt.title}
                        </strong>
                        <span
                          className={`h-4 w-4 rounded-full border-2 ${
                            active ? 'border-brand bg-brand' : 'border-vbs-borderStrong'
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-[12px] text-vbs-muted leading-relaxed">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="set-pass-score"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Điểm đạt mặc định
                  </label>
                  <input
                    id="set-pass-score"
                    type="number"
                    step="0.5"
                    min={0}
                    max={draft.grading.scaleType === 'SCALE_10' ? 10 : 100}
                    value={draft.grading.defaultPassScore}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        grading: {
                          ...prev.grading,
                          defaultPassScore: Number(e.target.value),
                        },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] font-semibold text-vbs-text tabular-nums outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-rounding"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Quy tắc làm tròn
                  </label>
                  <select
                    id="set-rounding"
                    value={draft.grading.roundingMode}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        grading: {
                          ...prev.grading,
                          roundingMode: e.target.value as
                            | 'HALF_UP'
                            | 'ONE_DECIMAL'
                            | 'TWO_DECIMALS',
                        },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13px] text-vbs-text outline-none focus:border-brand"
                  >
                    <option value="ONE_DECIMAL">1 chữ số thập phân (8,5)</option>
                    <option value="TWO_DECIMALS">2 chữ số thập phân (8,55)</option>
                    <option value="HALF_UP">Làm tròn chuẩn số nguyên</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="set-video-pct"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    % Xem Video tối thiểu
                  </label>
                  <input
                    id="set-video-pct"
                    type="number"
                    min={50}
                    max={100}
                    value={draft.grading.mandatoryVideoMinPct}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        grading: {
                          ...prev.grading,
                          mandatoryVideoMinPct: Number(e.target.value),
                        },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text tabular-nums outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label
                    htmlFor="set-max-violations"
                    className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
                  >
                    Ngưỡng rời tab đình chỉ
                  </label>
                  <input
                    id="set-max-violations"
                    type="number"
                    min={1}
                    max={10}
                    value={draft.grading.maxExamViolations}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        grading: {
                          ...prev.grading,
                          maxExamViolations: Number(e.target.value),
                        },
                      }))
                    }
                    className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text tabular-nums outline-none focus:border-brand"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Cột phải: Mẫu thông báo tự động & Chính sách ATTT Cấp độ 2 */}
          <div className="space-y-5 min-w-0">
            {/* 3. Bật / tắt mẫu thông báo tự động */}
            <section className="rounded-vbs border border-vbs-border bg-vbs-surface p-5 shadow-vbs">
              <div className="mb-4 flex items-center gap-2.5 border-b border-vbs-border pb-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-50 text-[#B4791A]">
                  <Bell className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <h2 className="text-[16px] font-bold text-vbs-text">
                    Mẫu thông báo tự động
                  </h2>
                  <p className="text-[12.5px] text-vbs-muted">
                    Bật/tắt kênh In-App &amp; Email theo sự kiện đào tạo
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {draft.notifications.map((tpl, idx) => (
                  <div
                    key={tpl.eventKey}
                    className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong className="block text-[13.5px] font-semibold text-vbs-text">
                          {tpl.label}
                        </strong>
                        {tpl.description ? (
                          <p className="mt-0.5 text-[11.5px] text-vbs-muted leading-snug">
                            {tpl.description}
                          </p>
                        ) : null}
                      </div>
                      <Award className="h-4 w-4 shrink-0 text-brand/60" />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[12.5px]">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-vbs-text">
                        <input
                          type="checkbox"
                          checked={tpl.inAppEnabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDraft((prev) => ({
                              ...prev,
                              notifications: prev.notifications.map((item, i) =>
                                i === idx ? { ...item, inAppEnabled: checked } : item
                              ),
                            }));
                          }}
                          className="h-4 w-4 rounded accent-brand"
                        />
                        <span>Thông báo In-App</span>
                      </label>

                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-vbs-text">
                        <input
                          type="checkbox"
                          checked={tpl.emailEnabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDraft((prev) => ({
                              ...prev,
                              notifications: prev.notifications.map((item, i) =>
                                i === idx ? { ...item, emailEnabled: checked } : item
                              ),
                            }));
                          }}
                          className="h-4 w-4 rounded accent-brand"
                        />
                        <span>Gửi Email tự động</span>
                      </label>
                    </div>

                    <div className="mt-2.5">
                      <input
                        type="text"
                        value={tpl.subjectTemplate}
                        aria-label={`Tiêu đề mẫu thông báo ${tpl.label}`}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setDraft((prev) => ({
                            ...prev,
                            notifications: prev.notifications.map((item, i) =>
                              i === idx ? { ...item, subjectTemplate: nextVal } : item
                            ),
                          }));
                        }}
                        className="h-8 w-full rounded border border-vbs-borderStrong bg-vbs-surface px-2.5 text-[12px] text-vbs-text outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Chính sách Xác thực & ATTT Cấp độ 2 */}
            {draft.authPolicy ? (
              <section className="rounded-vbs border border-brand/25 bg-brand-50/70 p-4 text-[12.5px] text-vbs-text">
                <div className="mb-2.5 flex items-center gap-2 font-bold text-brand">
                  <ShieldCheck className="h-4 w-4" />
                  Chính sách Xác thực &amp; ATTT Cấp độ 2
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                  <div className="rounded-md bg-vbs-surface p-2.5 border border-vbs-border">
                    <span className="block text-vbs-muted">AD-Domain SSO</span>
                    <strong className="text-success">
                      {draft.authPolicy.adSsoEnabled ? 'Đang kích hoạt' : 'Tạm tắt'}
                    </strong>
                  </div>
                  <div className="rounded-md bg-vbs-surface p-2.5 border border-vbs-border">
                    <span className="block text-vbs-muted">Tài khoản Cục bộ</span>
                    <strong className="text-brand">
                      {draft.authPolicy.localMfaRequired ? 'Bắt buộc MFA 6 số' : 'Tùy chọn'}
                    </strong>
                  </div>
                  <div className="rounded-md bg-vbs-surface p-2.5 border border-vbs-border">
                    <span className="block text-vbs-muted">Khóa đăng nhập sai</span>
                    <strong className="tabular-nums">
                      {draft.authPolicy.lockoutThreshold} lần / {draft.authPolicy.lockoutDurationMinutes} phút
                    </strong>
                  </div>
                  <div className="rounded-md bg-vbs-surface p-2.5 border border-vbs-border">
                    <span className="block text-vbs-muted">Lưu trữ Audit Log</span>
                    <strong className="tabular-nums">
                      {draft.authPolicy.auditRetentionMonths} tháng (Bất biến)
                    </strong>
                  </div>
                </div>
                {settingsQuery.data?.updatedAt ? (
                  <p className="mt-2.5 text-[11.5px] text-vbs-muted">
                    Cập nhật lần cuối: {formatDateTimeVN(settingsQuery.data.updatedAt)}
                  </p>
                ) : null}
              </section>
            ) : null}
          </div>
        </div>
      )}

      {/* Thanh Lưu Cố định khi có thay đổi chưa lưu */}
      {isDirty ? (
        <div className="fixed bottom-4 left-1/2 z-[70] flex w-[min(680px,calc(100vw-24px))] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-vbs border border-brand/30 bg-vbs-surface px-4 py-3 shadow-vbs-lg">
          <span className="text-[13px] font-semibold text-vbs-text">
            Bạn có thay đổi cấu hình hệ thống chưa lưu
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(deepCloneSettings(baseline));
                setValidationError(null);
              }}
              className="inline-flex h-9 items-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[12.5px] font-semibold text-vbs-text hover:border-danger hover:text-danger"
            >
              Hoàn tác
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm bg-brand px-4 text-[12.5px] font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saveMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Lưu thiết lập ngay
            </button>
          </div>
        </div>
      ) : null}

      <AdminToastViewport toasts={toasts} onDismiss={dismissToast} />
    </form>
  );
}
