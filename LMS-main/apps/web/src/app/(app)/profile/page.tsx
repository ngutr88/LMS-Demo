'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  ACCOUNT_STATUS_LABELS_VN,
  AUTH_SOURCE_LABELS_VN,
  ChangePasswordFormDto,
  ChangePasswordFormSchema,
  PERMISSION_DEFINITIONS,
  ROLE_LABELS_VN,
  UpdateProfileDto,
} from '@lms/shared-types';
import { formatDateTimeVN, getInitialsVN } from '@lms/design-tokens';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const LOCAL_AVATAR_PRESETS = [
  { label: 'Mặc định chữ viết tắt', url: '' },
  { label: 'Biểu trưng Trường VBS', url: '/logo-school-round.png' },
  { label: 'Ảnh đại diện Kỹ thuật mỏ', url: '/course-covers/safety.jpg' },
  { label: 'Ảnh đại diện Quản trị VBS', url: '/course-covers/leadership.jpg' },
];

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const storeUser = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole);
  const updateUserLocal = useAuthStore((s) => s.updateUserLocal);
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const meQuery = useQuery({
    queryKey: ['me', activeRole],
    queryFn: async () => {
      const res = await apiClient.me.get();
      return res.data;
    },
    initialData: storeUser ?? undefined,
  });

  const profile = meQuery.data ?? storeUser;

  useEffect(() => {
    if (meQuery.data) {
      updateUserLocal(meQuery.data);
    }
  }, [meQuery.data, updateUserLocal]);

  const [fullNameInput, setFullNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFullNameInput(profile.fullName ?? '');
    setPhoneInput(profile.phone ?? '');
    setAvatarUrlInput(profile.avatarUrl ?? '');
  }, [profile]);

  const isHrSynced = Boolean(profile?.hrSynced);
  const isLocalAuth = profile?.authSource === 'LOCAL';

  const updateProfileMutation = useMutation({
    mutationFn: async (payload: UpdateProfileDto) => {
      const res = await apiClient.me.updateProfile(payload);
      return res.data;
    },
    onSuccess: (updated) => {
      setProfileError(null);
      updateUserLocal(updated);
      queryClient.setQueryData(['me', activeRole], updated);
      toast.success(
        'Đã lưu thông tin cá nhân',
        'Số điện thoại và tùy chọn ảnh đại diện của bạn đã được cập nhật.'
      );
    },
    onError: (err) => {
      const msg = isLmsApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể cập nhật hồ sơ cá nhân.';
      setProfileError(msg);
      toast.error('Cập nhật hồ sơ thất bại', msg);
    },
  });

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);

    const trimmedPhone = phoneInput.trim();
    if (trimmedPhone && !/^(0|\+84)[0-9]{8,10}$/.test(trimmedPhone.replace(/\s+/g, ''))) {
      setProfileError('Số điện thoại không đúng định dạng Việt Nam (ví dụ: 0912345678).');
      return;
    }

    // Khi hrSynced = true, tuyệt đối chỉ gửi các trường cho phép chỉnh sửa (phone, avatarUrl)
    const payload: UpdateProfileDto = {
      phone: trimmedPhone ? trimmedPhone.replace(/\s+/g, '') : null,
      avatarUrl: avatarUrlInput.trim() ? avatarUrlInput.trim() : null,
    };

    if (!isHrSynced && fullNameInput.trim()) {
      payload.fullName = fullNameInput.trim();
    }

    updateProfileMutation.mutate(payload);
  };

  // ==================== BIỂU MẪU ĐỔI MẬT KHẨU ATTT CẤP ĐỘ 2 ====================
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const {
    register: registerPw,
    handleSubmit: handleSubmitPw,
    watch: watchPw,
    reset: resetPw,
    formState: { errors: pwErrors, isSubmitting: isSubmittingPw },
  } = useForm<ChangePasswordFormDto>({
    resolver: zodResolver(ChangePasswordFormSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const watchedNewPassword = watchPw('newPassword') || '';

  const passwordChecks = useMemo(
    () => [
      { label: 'Tối thiểu 10 ký tự (chuẩn ATTT Cấp độ 2)', met: watchedNewPassword.length >= 10 },
      { label: 'Chứa chữ cái in hoa (A–Z)', met: /[A-Z]/.test(watchedNewPassword) },
      { label: 'Chứa chữ cái in thường (a–z)', met: /[a-z]/.test(watchedNewPassword) },
      { label: 'Chứa chữ số (0–9)', met: /[0-9]/.test(watchedNewPassword) },
      {
        label: 'Chứa ký tự đặc biệt (!@#$%^&*...)',
        met: /[^A-Za-z0-9]/.test(watchedNewPassword),
      },
    ],
    [watchedNewPassword]
  );

  const onSubmitChangePassword = async (values: ChangePasswordFormDto) => {
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      const res = await apiClient.me.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      });
      const successMsg =
        res.data.message ?? 'Đổi mật khẩu thành công theo quy chuẩn ATTT Cấp độ 2.';
      setPasswordSuccess(successMsg);
      toast.success('Đã đổi mật khẩu', successMsg);
      resetPw();
    } catch (err) {
      const msg = isLmsApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại.';
      setPasswordError(msg);
      toast.error('Đổi mật khẩu thất bại', msg);
    }
  };

  if (!profile) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-96" />
          <Skeleton className="h-96 lg:col-span-2" />
        </div>
      </div>
    );
  }

  const initials = getInitialsVN(profile.fullName);
  const orgName = profile.organization?.name ?? profile.orgName ?? 'Tập đoàn TKV';
  const orgCode = profile.organization?.code ?? profile.orgCode ?? 'TKV';
  const orgPath = profile.organization?.materializedPath ?? profile.orgPath ?? '/TKV/';
  const positionName =
    profile.position?.name ?? profile.positionName ?? 'Cán bộ / Nhân viên Tập đoàn';
  const currentActiveRole = activeRole ?? profile.activeRole;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Tài khoản › Hồ sơ cá nhân</div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Hồ sơ cá nhân &amp; Bảo mật tài khoản
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Quản lý thông tin liên hệ, trạng thái đồng bộ nhân sự HR-TKV và bảo mật xác thực.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isHrSynced ? (
            <Badge variant="brand" className="px-3 py-1 text-[12px]">
              <Lock className="h-3.5 w-3.5" />
              Đồng bộ từ HR-TKV • Chỉ xem
            </Badge>
          ) : (
            <Badge variant="accent" className="px-3 py-1 text-[12px]">
              Tài khoản ngoài HR-TKV
            </Badge>
          )}
          <Badge variant={profile.status === 'ACTIVE' ? 'success' : 'danger'} className="px-3 py-1 text-[12px]">
            {ACCOUNT_STATUS_LABELS_VN[profile.status]}
          </Badge>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        {/* ==================== CỘT TRÁI: THẺ ĐỊNH DANH & PHẠM VI QUYỀN ==================== */}
        <div className="space-y-5">
          <div className="vbs-card p-6 text-center">
            {avatarUrlInput ? (
              <img
                src={avatarUrlInput}
                alt={profile.fullName}
                className="mx-auto h-24 w-24 rounded-full border-2 border-brand/20 object-cover shadow-sm"
              />
            ) : (
              <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-brand text-[30px] font-bold text-white shadow-sm">
                {initials}
              </div>
            )}

            <h2 className="mt-3.5 text-[17px] font-bold text-vbs-text">{profile.fullName}</h2>
            <p className="mt-0.5 text-[13px] font-medium text-vbs-muted">{positionName}</p>
            <p className="mt-0.5 text-[12.5px] text-brand font-semibold">{orgName}</p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {profile.roles.map((r) => (
                <Badge key={r} variant={r === currentActiveRole ? 'brand' : 'neutral'}>
                  {ROLE_LABELS_VN[r]} ({r})
                </Badge>
              ))}
            </div>

            <dl className="mt-5 divide-y divide-vbs-border border-t border-vbs-border pt-3 text-left text-[12.5px]">
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Tên đăng nhập</dt>
                <dd className="font-mono font-semibold text-vbs-text">{profile.username}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Mã nhân viên</dt>
                <dd className="font-mono font-semibold text-vbs-text">
                  {profile.employeeCode ?? 'Chưa cấp mã'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Nguồn xác thực</dt>
                <dd className="font-semibold text-vbs-text">
                  {AUTH_SOURCE_LABELS_VN[profile.authSource]}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Xác thực 2 lớp (MFA)</dt>
                <dd>
                  {profile.mfaEnabled ? (
                    <span className="font-semibold text-success">Đang bật (OTP 6 số)</span>
                  ) : (
                    <span className="text-vbs-muted">Theo miền AD-Domain</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-vbs-muted">Đường dẫn cây đơn vị</dt>
                <dd className="font-mono text-[11.5px] font-bold text-brand">{orgPath}</dd>
              </div>
              {profile.lastLoginAt ? (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-vbs-muted">Đăng nhập gần nhất</dt>
                  <dd className="vbs-tabular text-vbs-text">
                    {formatDateTimeVN(profile.lastLoginAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          {/* Tóm tắt Ma trận Quyền hiệu lực theo vai trò đang chọn */}
          <div className="vbs-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-vbs-text">
                Quyền hiệu lực ({ROLE_LABELS_VN[currentActiveRole]})
              </h3>
              <ShieldCheck className="h-4 w-4 text-brand" />
            </div>
            <p className="mt-1 text-[12px] text-vbs-muted">
              Phạm vi dữ liệu áp dụng cho phiên làm việc hiện tại:
            </p>
            <div className="mt-3 divide-y divide-vbs-border text-[12px]">
              {PERMISSION_DEFINITIONS.map((perm) => {
                const scope = getPermissionScope(perm.code);
                return (
                  <div key={perm.code} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="truncate text-vbs-text" title={perm.description}>
                      {perm.name}
                    </span>
                    <DataScopeBadge scope={scope} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== CỘT PHẢI: THÔNG TIN HỒ SƠ & ĐỔI MẬT KHẨU ==================== */}
        <div className="space-y-5 lg:col-span-2">
          {/* KHỐI 1: THÔNG TIN HỒ SƠ CÁ NHÂN (KHÓA CỨNG HR-TKV) */}
          <form onSubmit={handleSaveProfile} className="vbs-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vbs-border pb-4">
              <div>
                <h2 className="text-[16.5px] font-bold text-vbs-text">Thông tin hồ sơ nhân sự</h2>
                <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                  {isHrSynced
                    ? 'Các trường gốc nhân sự được đồng bộ tự động từ hệ thống HR-TKV (chỉ xem).'
                    : 'Cập nhật thông tin hồ sơ và số điện thoại liên hệ nhận thông báo đào tạo.'}
                </p>
              </div>
              {isHrSynced ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand-50 px-3 py-1 text-[12px] font-bold text-brand">
                  <Lock className="h-3.5 w-3.5" />
                  Đồng bộ từ HR-TKV • Chỉ xem
                </span>
              ) : null}
            </div>

            {profileError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 p-3 text-[13px] text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            ) : null}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {/* 1. Mã nhân viên — Khóa cứng HR-TKV */}
              <div>
                <label
                  htmlFor="profile-employee-code"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Mã nhân viên</span>
                  {isHrSynced ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                      <Lock className="h-3 w-3" /> HR-TKV
                    </span>
                  ) : null}
                </label>
                <input
                  id="profile-employee-code"
                  type="text"
                  value={profile.employeeCode ?? 'Chưa gán mã nhân viên'}
                  readOnly
                  disabled
                  aria-readonly="true"
                  className="vbs-input font-mono"
                />
              </div>

              {/* 2. Họ và tên — Khóa cứng khi hrSynced = true */}
              <div>
                <label
                  htmlFor="profile-fullname"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Họ và tên</span>
                  {isHrSynced ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                      <Lock className="h-3 w-3" /> HR-TKV
                    </span>
                  ) : null}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="profile-fullname"
                    type="text"
                    value={fullNameInput}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    readOnly={isHrSynced}
                    disabled={isHrSynced}
                    aria-readonly={isHrSynced}
                    className="vbs-input pl-9"
                  />
                </div>
              </div>

              {/* 3. Đơn vị thành viên — Khóa cứng HR-TKV */}
              <div>
                <label
                  htmlFor="profile-org"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Đơn vị thành viên</span>
                  {isHrSynced ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                      <Lock className="h-3 w-3" /> HR-TKV
                    </span>
                  ) : null}
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="profile-org"
                    type="text"
                    value={`${orgName} (${orgCode})`}
                    readOnly
                    disabled
                    aria-readonly="true"
                    className="vbs-input pl-9"
                  />
                </div>
              </div>

              {/* 4. Chức danh — Khóa cứng HR-TKV */}
              <div>
                <label
                  htmlFor="profile-position"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Chức danh</span>
                  {isHrSynced ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand">
                      <Lock className="h-3 w-3" /> HR-TKV
                    </span>
                  ) : null}
                </label>
                <input
                  id="profile-position"
                  type="text"
                  value={positionName}
                  readOnly
                  disabled
                  aria-readonly="true"
                  className="vbs-input"
                />
              </div>

              {/* 5. Email công vụ (Chỉ xem) */}
              <div>
                <label
                  htmlFor="profile-email"
                  className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                >
                  Hộp thư điện tử (Email)
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="profile-email"
                    type="email"
                    value={profile.email ?? 'Chưa cập nhật email'}
                    readOnly
                    disabled
                    className="vbs-input pl-9"
                  />
                </div>
              </div>

              {/* 6. Số điện thoại — CHO PHÉP CẬP NHẬT */}
              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Số điện thoại liên hệ</span>
                  <span className="text-[11px] font-semibold text-success">Cho phép cập nhật</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="profile-phone"
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Ví dụ: 0912345678"
                    className="vbs-input pl-9"
                  />
                </div>
              </div>

              {/* 7. Ảnh đại diện nội bộ — CHO PHÉP CẬP NHẬT (Zero External CDN) */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-avatar"
                  className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-vbs-muted"
                >
                  <span>Đường dẫn ảnh đại diện nội bộ</span>
                  <span className="text-[11px] text-vbs-faint">Tài nguyên mạng nội bộ VBS/MinIO</span>
                </label>
                <input
                  id="profile-avatar"
                  type="text"
                  value={avatarUrlInput}
                  onChange={(e) => setAvatarUrlInput(e.target.value)}
                  placeholder="/logo-school-round.png hoặc để trống dùng chữ viết tắt"
                  className="vbs-input"
                />
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] text-vbs-muted">Chọn nhanh mẫu nội bộ:</span>
                  {LOCAL_AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setAvatarUrlInput(preset.url)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                        avatarUrlInput === preset.url
                          ? 'border-brand bg-brand-50 text-brand font-semibold'
                          : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/50'
                      )}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {isHrSynced ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[#F0DCB4] bg-accent-50 p-3 text-[12.5px] text-vbs-text">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div>
                  Các trường <strong>Mã nhân viên, Họ và tên, Đơn vị thành viên, Chức danh</strong>{' '}
                  được khóa bảo vệ theo quy tắc bất biến dữ liệu gốc <code>HR-TKV</code> (
                  <code>FR-ADM-02</code>). Nếu có thay đổi quyết định nhân sự, dữ liệu sẽ tự động
                  cập nhật trong phiên đồng bộ định kỳ hàng đêm.
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex justify-end border-t border-vbs-border pt-4">
              <button
                type="submit"
                disabled={updateProfileMutation.isPending}
                className="vbs-btn vbs-btn-primary"
              >
                {updateProfileMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Lưu thông tin liên hệ</span>
              </button>
            </div>
          </form>

          {/* KHỐI 2: ĐỔI MẬT KHẨU CHUẨN ATTT CẤP ĐỘ 2 (10+ KÝ TỰ) */}
          <div className="vbs-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-4">
              <div>
                <h2 className="text-[16.5px] font-bold text-vbs-text">
                  Đổi mật khẩu (Quy chuẩn ATTT Cấp độ 2)
                </h2>
                <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                  Áp dụng đối với tài khoản cục bộ (ngoài miền AD-Domain Tập đoàn TKV).
                </p>
              </div>
              <Badge variant={isLocalAuth ? 'success' : 'neutral'}>
                {AUTH_SOURCE_LABELS_VN[profile.authSource]}
              </Badge>
            </div>

            {!isLocalAuth ? (
              <div className="mt-4 flex items-start gap-3 rounded-vbs border border-brand/20 bg-brand-50/70 p-4 text-[13px] text-vbs-text">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div>
                  <div className="font-bold text-brand">
                    Tài khoản xác thực tập trung qua miền AD-Domain TKV
                  </div>
                  <p className="mt-1 leading-relaxed text-vbs-muted">
                    Tài khoản <strong>{profile.username}</strong> sử dụng cơ chế Đăng nhập một lần
                    (SSO) qua Active Directory của Tập đoàn TKV. Để thay đổi mật khẩu miền, vui lòng
                    thực hiện trên máy trạm nội bộ Windows hoặc Cổng thông tin CNTT Tập đoàn.
                  </p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitPw(onSubmitChangePassword)}
                noValidate
                className="mt-5 space-y-4"
              >
                {passwordError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 p-3 text-[13px] text-danger"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{passwordError}</span>
                  </div>
                ) : null}

                {passwordSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-vbs border border-success/35 bg-success-50 p-3 text-[13px] text-success"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="font-medium">{passwordSuccess}</span>
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="pw-current"
                      className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                    >
                      Mật khẩu hiện tại <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="pw-current"
                        type={showCurrentPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        className="vbs-input pr-9"
                        {...registerPw('currentPassword')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((p) => !p)}
                        aria-label="Hiện/ẩn mật khẩu hiện tại"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-vbs-faint hover:text-vbs-text"
                      >
                        {showCurrentPw ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {pwErrors.currentPassword ? (
                      <p className="mt-1 text-[11.5px] text-danger">
                        {pwErrors.currentPassword.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="pw-new"
                      className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                    >
                      Mật khẩu mới (10+ ký tự) <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="pw-new"
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        className="vbs-input pr-9"
                        {...registerPw('newPassword')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((p) => !p)}
                        aria-label="Hiện/ẩn mật khẩu mới"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-vbs-faint hover:text-vbs-text"
                      >
                        {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {pwErrors.newPassword ? (
                      <p className="mt-1 text-[11.5px] text-danger">
                        {pwErrors.newPassword.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="pw-confirm"
                      className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                    >
                      Xác nhận mật khẩu mới <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="pw-confirm"
                        type={showConfirmPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        className="vbs-input pr-9"
                        {...registerPw('confirmPassword')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((p) => !p)}
                        aria-label="Hiện/ẩn mật khẩu xác nhận"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-vbs-faint hover:text-vbs-text"
                      >
                        {showConfirmPw ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {pwErrors.confirmPassword ? (
                      <p className="mt-1 text-[11.5px] text-danger">
                        {pwErrors.confirmPassword.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Thước đo tiêu chí mật khẩu ATTT Cấp độ 2 */}
                <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
                  <div className="mb-2 text-[12px] font-semibold text-vbs-muted">
                    Yêu cầu độ mạnh mật khẩu ATTT Cấp độ 2:
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {passwordChecks.map((rule) => (
                      <div
                        key={rule.label}
                        className={cn(
                          'flex items-center gap-2 text-[12px]',
                          rule.met ? 'font-semibold text-success' : 'text-vbs-muted'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                            rule.met ? 'bg-success text-white' : 'bg-vbs-border text-vbs-faint'
                          )}
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
                        <span>{rule.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end border-t border-vbs-border pt-4">
                  <button
                    type="submit"
                    disabled={isSubmittingPw}
                    className="vbs-btn vbs-btn-primary"
                  >
                    {isSubmittingPw ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    <span>Cập nhật mật khẩu mới</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
