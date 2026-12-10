'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LockOpen,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  ACCOUNT_STATUS_LABELS_VN,
  AUTH_SOURCE_LABELS_VN,
  PasswordPolicySchema,
  ROLES,
  ROLE_LABELS_VN,
  type AccountStatus,
  type AuthSource,
  type CatalogItemDto,
  type CreateUserDto,
  type OrganizationTreeNodeDto,
  type RoleCode,
  type UpdateUserDto,
  type UserDto,
  type UserRoleAssignmentDto,
} from '@lms/shared-types';
import { formatDateTimeVN } from '@lms/design-tokens';
import {
  AdminModal,
  extractErrorMessage,
  flattenOrganizationTree,
} from '../AdminUi';

interface UserFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  user: UserDto | null;
  orgTree: OrganizationTreeNodeDto[];
  positions: CatalogItemDto[];
  submitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUserDto) => Promise<void>;
  onUpdate: (userId: string, payload: UpdateUserDto) => Promise<void>;
  onResetMfa: (user: UserDto) => void;
  onToggleLock: (user: UserDto) => void;
}

function generateStrongVbsPassword(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `Vbs@${randomDigits}#Tkv26`;
}

export function UserFormModal({
  open,
  mode,
  user,
  orgTree,
  positions,
  submitting,
  onClose,
  onCreate,
  onUpdate,
  onResetMfa,
  onToggleLock,
}: UserFormModalProps) {
  const flatOrgs = useMemo(() => flattenOrganizationTree(orgTree), [orgTree]);
  const isEdit = mode === 'edit' && Boolean(user);
  const isHrSynced = Boolean(isEdit && user?.hrSynced);

  const [username, setUsername] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [orgId, setOrgId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [authSource, setAuthSource] = useState<AuthSource>('LOCAL');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<AccountStatus>('ACTIVE');
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [roleScopes, setRoleScopes] = useState<Partial<Record<RoleCode, string | null>>>({
    HV: null,
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowPassword(false);

    if (mode === 'edit' && user) {
      setUsername(user.username ?? '');
      setEmployeeCode(user.employeeCode ?? '');
      setFullName(user.fullName ?? '');
      setEmail(user.email ?? '');
      setPhone(user.phone ?? '');
      setOrgId(user.orgId ?? flatOrgs[0]?.id ?? '');
      setPositionId(user.positionId ?? '');
      setAuthSource(user.authSource ?? 'LOCAL');
      setPassword('');
      setStatus(user.status ?? 'ACTIVE');
      setMfaEnabled(Boolean(user.mfaEnabled));

      const nextMap: Partial<Record<RoleCode, string | null>> = {};
      if (user.roleAssignments && user.roleAssignments.length > 0) {
        for (const ra of user.roleAssignments) {
          nextMap[ra.role] = ra.scopedOrgId ?? null;
        }
      } else if (user.roles && user.roles.length > 0) {
        for (const r of user.roles) {
          nextMap[r] = null;
        }
      } else {
        nextMap.HV = null;
      }
      setRoleScopes(nextMap);
    } else {
      const defaultOrg =
        flatOrgs.find((o) => o.code === 'VBS')?.id ?? flatOrgs[0]?.id ?? '';
      setUsername('');
      setEmployeeCode('');
      setFullName('');
      setEmail('');
      setPhone('');
      setOrgId(defaultOrg);
      setPositionId('');
      setAuthSource('LOCAL');
      setPassword(generateStrongVbsPassword());
      setStatus('ACTIVE');
      setMfaEnabled(true);
      setRoleScopes({ HV: null });
    }
  }, [open, mode, user, flatOrgs]);

  const selectedRoles = useMemo(
    () => ROLES.filter((r) => Object.prototype.hasOwnProperty.call(roleScopes, r)),
    [roleScopes]
  );

  const toggleRole = (role: RoleCode) => {
    setRoleScopes((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, role)) {
        delete next[role];
      } else {
        next[role] = null;
      }
      return next;
    });
  };

  const changeRoleScopeOrg = (role: RoleCode, scopedId: string) => {
    setRoleScopes((prev) => ({
      ...prev,
      [role]: scopedId ? scopedId : null,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (selectedRoles.length === 0) {
      setFormError('Vui lòng gán ít nhất 1 vai trò hệ thống cho tài khoản.');
      return;
    }

    const roleAssignments: UserRoleAssignmentDto[] = selectedRoles.map((role) => ({
      role,
      scopedOrgId: roleScopes[role] ?? null,
    }));

    try {
      if (!isEdit) {
        if (!username.trim() || username.trim().length < 3) {
          setFormError('Tên đăng nhập phải có ít nhất 3 ký tự.');
          return;
        }
        if (!fullName.trim() || fullName.trim().length < 2) {
          setFormError('Vui lòng nhập họ và tên đầy đủ.');
          return;
        }
        if (!orgId) {
          setFormError('Vui lòng chọn đơn vị thành viên trực thuộc.');
          return;
        }
        if (authSource === 'LOCAL') {
          const pwCheck = PasswordPolicySchema.safeParse(password);
          if (!pwCheck.success) {
            setFormError(pwCheck.error.issues[0]?.message ?? 'Mật khẩu chưa đạt chuẩn ATTT Cấp độ 2.');
            return;
          }
        }

        const createPayload: CreateUserDto = {
          username: username.trim(),
          fullName: fullName.trim(),
          employeeCode: employeeCode.trim() ? employeeCode.trim() : null,
          email: email.trim() ? email.trim() : null,
          phone: phone.trim() ? phone.trim() : null,
          orgId,
          positionId: positionId ? positionId : null,
          authSource,
          password: authSource === 'LOCAL' ? password : undefined,
          mfaEnabled: authSource === 'LOCAL' ? true : mfaEnabled,
          roles: selectedRoles,
          roleAssignments,
          status,
        };
        await onCreate(createPayload);
      } else if (user) {
        if (!isHrSynced && (!fullName.trim() || fullName.trim().length < 2)) {
          setFormError('Họ và tên phải có ít nhất 2 ký tự.');
          return;
        }
        if (password.trim()) {
          const pwCheck = PasswordPolicySchema.safeParse(password.trim());
          if (!pwCheck.success) {
            setFormError(pwCheck.error.issues[0]?.message ?? 'Mật khẩu mới chưa đạt chuẩn ATTT Cấp độ 2.');
            return;
          }
        }

        const updatePayload: UpdateUserDto = {
          email: email.trim() ? email.trim() : null,
          phone: phone.trim() ? phone.trim() : null,
          roles: selectedRoles,
          roleAssignments,
          status,
          mfaEnabled: user.authSource === 'LOCAL' ? true : mfaEnabled,
          unlockAccount: user.status === 'LOCKED' && status === 'ACTIVE' ? true : undefined,
          newPassword: password.trim() ? password.trim() : undefined,
        };

        // TUYỆT ĐỐI không gửi 4 trường gốc khi hrSynced = true để bảo toàn dữ liệu HR-TKV
        if (!isHrSynced) {
          updatePayload.employeeCode = employeeCode.trim() ? employeeCode.trim() : null;
          updatePayload.fullName = fullName.trim();
          updatePayload.orgId = orgId;
          updatePayload.positionId = positionId ? positionId : null;
        }

        await onUpdate(user.id, updatePayload);
      }
    } catch (err) {
      const info = extractErrorMessage(err, 'Không thể lưu thông tin tài khoản.');
      setFormError(info.code ? `${info.message} (${info.code})` : info.message);
    }
  };

  return (
    <AdminModal
      open={open}
      title={isEdit ? 'Chi tiết & Chỉnh sửa người dùng' : 'Thêm tài khoản người dùng mới'}
      subtitle={
        isEdit && user
          ? `Tài khoản: ${user.username} · Đăng nhập gần nhất: ${formatDateTimeVN(user.lastLoginAt, 'Chưa đăng nhập')}`
          : 'Khởi tạo tài khoản mới và phân công vai trò theo phạm vi cây tổ chức TKV'
      }
      maxWidthClass="max-w-2xl"
      onClose={() => {
        if (!submitting) onClose();
      }}
      footer={
        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {isEdit && user ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onToggleLock(user)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border px-3 text-[12.5px] font-semibold transition-colors ${
                    user.status === 'LOCKED'
                      ? 'border-success/35 bg-success-50 text-success hover:bg-success hover:text-white'
                      : 'border-danger/35 bg-danger-50 text-danger hover:bg-danger hover:text-white'
                  }`}
                >
                  {user.status === 'LOCKED' ? (
                    <>
                      <LockOpen className="h-3.5 w-3.5" />
                      Mở khóa tài khoản
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Khóa tài khoản
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onResetMfa(user)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-accent/40 bg-accent-50 px-3 text-[12.5px] font-semibold text-[#9A6710] transition-colors hover:bg-accent hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset MFA / 2FA
                </button>
              </>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-4 text-[13.5px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="vbs-admin-user-form"
              disabled={submitting}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-vbs-sm bg-brand px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </button>
          </div>
        </div>
      }
    >
      <form id="vbs-admin-user-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Cảnh báo khóa trường HR-TKV */}
        {isHrSynced ? (
          <div className="flex items-start gap-3 rounded-[10px] border border-brand/25 bg-brand-50 px-3.5 py-3 text-[12.5px] text-brand-700 leading-relaxed">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <div>
              <strong>Hồ sơ đồng bộ từ hệ thống HR-TKV:</strong> Các trường gốc{' '}
              <em>Mã nhân viên, Họ và tên, Đơn vị thành viên, Chức danh</em> được khóa chỉ xem nhằm
              đảm bảo tính toàn vẹn dữ liệu nhân sự chuẩn ATTT Cấp độ 2. Bạn vẫn có thể cập nhật liên hệ,
              phân công vai trò (RBAC), khóa/mở khóa hoặc Reset MFA.
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-[10px] border border-accent/35 bg-accent-50 px-3.5 py-2.5 text-[12.5px] text-[#8B5E0B]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div>
              Tài khoản cục bộ (ngoài miền AD-Domain TKV) bắt buộc kích hoạt{' '}
              <strong>xác thực 2 lớp (MFA/TOTP)</strong> theo tiêu chuẩn ATTT Cấp độ 2.
            </div>
          </div>
        )}

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/35 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}

        {/* Lưới thông tin gốc & liên hệ */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="u-emp-code"
              className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-vbs-text"
            >
              <span>Mã nhân viên</span>
              {isHrSynced ? (
                <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Lock className="h-3 w-3" />
                  Chỉ xem (HR-TKV)
                </span>
              ) : null}
            </label>
            <input
              id="u-emp-code"
              type="text"
              value={employeeCode}
              readOnly={isHrSynced}
              disabled={isHrSynced}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="Ví dụ: TKV-10482 hoặc EXT-20105"
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none transition-colors ${
                isHrSynced
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="u-fullname"
              className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-vbs-text"
            >
              <span>
                Họ và tên <span className="text-danger">*</span>
              </span>
              {isHrSynced ? (
                <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Lock className="h-3 w-3" />
                  Chỉ xem (HR-TKV)
                </span>
              ) : null}
            </label>
            <input
              id="u-fullname"
              type="text"
              required
              value={fullName}
              readOnly={isHrSynced}
              disabled={isHrSynced}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nhập họ và tên đầy đủ"
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none transition-colors ${
                isHrSynced
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="u-org"
              className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-vbs-text"
            >
              <span>
                Đơn vị thành viên <span className="text-danger">*</span>
              </span>
              {isHrSynced ? (
                <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Lock className="h-3 w-3" />
                  Chỉ xem (HR-TKV)
                </span>
              ) : null}
            </label>
            <select
              id="u-org"
              required
              value={orgId}
              disabled={isHrSynced}
              onChange={(e) => setOrgId(e.target.value)}
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none transition-colors ${
                isHrSynced
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            >
              <option value="">-- Chọn đơn vị trực thuộc --</option>
              {flatOrgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.indentLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="u-position"
              className="mb-1.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-vbs-text"
            >
              <span>Chức danh</span>
              {isHrSynced ? (
                <span className="inline-flex items-center gap-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Lock className="h-3 w-3" />
                  Chỉ xem (HR-TKV)
                </span>
              ) : null}
            </label>
            <select
              id="u-position"
              value={positionId}
              disabled={isHrSynced}
              onChange={(e) => setPositionId(e.target.value)}
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none transition-colors ${
                isHrSynced
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            >
              <option value="">
                {isEdit && user?.positionName && !positions.some((p) => p.id === user.positionId)
                  ? user.positionName
                  : '-- Chọn chức danh --'}
              </option>
              {positions.map((pos) => (
                <option key={pos.id} value={pos.id}>
                  {pos.name} ({pos.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="u-username"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Tên đăng nhập / Tài khoản AD <span className="text-danger">*</span>
            </label>
            <input
              id="u-username"
              type="text"
              required
              value={username}
              readOnly={isEdit}
              disabled={isEdit}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ví dụ: cuong.lv@halamcoal.com.vn"
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none ${
                isEdit
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="u-auth-source"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Nguồn xác thực <span className="text-danger">*</span>
            </label>
            <select
              id="u-auth-source"
              value={authSource}
              disabled={isEdit}
              onChange={(e) => {
                const next = e.target.value as AuthSource;
                setAuthSource(next);
                if (next === 'LOCAL') setMfaEnabled(true);
              }}
              className={`h-10 w-full rounded-vbs-sm border px-3 text-[13.5px] outline-none ${
                isEdit
                  ? 'cursor-not-allowed border-vbs-border bg-[#F1F4F9] text-vbs-muted'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-text focus:border-brand focus:ring-2 focus:ring-brand/15'
              }`}
            >
              <option value="LOCAL">{AUTH_SOURCE_LABELS_VN.LOCAL} (Ngoài miền AD)</option>
              <option value="AD_DOMAIN">{AUTH_SOURCE_LABELS_VN.AD_DOMAIN} (Nội bộ TKV)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="u-email"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Email công vụ / Nhận OTP
            </label>
            <input
              id="u-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ten.ho@vinacomin.vn"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>

          <div>
            <label
              htmlFor="u-phone"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Số điện thoại liên hệ
            </label>
            <input
              id="u-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912345678"
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
          </div>

          <div>
            <label
              htmlFor="u-status"
              className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
            >
              Trạng thái tài khoản
            </label>
            <select
              id="u-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as AccountStatus)}
              className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface px-3 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
            >
              <option value="ACTIVE">{ACCOUNT_STATUS_LABELS_VN.ACTIVE}</option>
              <option value="LOCKED">{ACCOUNT_STATUS_LABELS_VN.LOCKED}</option>
              <option value="INACTIVE">{ACCOUNT_STATUS_LABELS_VN.INACTIVE}</option>
            </select>
          </div>

          {/* Mật khẩu cho tài khoản LOCAL */}
          {authSource === 'LOCAL' ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="u-password"
                  className="text-[12.5px] font-semibold text-vbs-text"
                >
                  {isEdit ? 'Đặt lại mật khẩu mới (tùy chọn)' : 'Mật khẩu khởi tạo *'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generateStrongVbsPassword());
                    setShowPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                   Tạo tự động
                </button>
              </div>
              <div className="relative">
                <input
                  id="u-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEdit ? 'Để trống nếu giữ nguyên' : 'Tối thiểu 10 ký tự chuẩn ATTT'}
                  className="h-10 w-full rounded-vbs-sm border border-vbs-borderStrong bg-vbs-surface pl-3 pr-9 text-[13.5px] text-vbs-text outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-vbs-muted hover:text-vbs-text"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-end">
              <div className="flex h-10 w-full items-center gap-2 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3 text-[12.5px] text-vbs-muted">
                <KeyRound className="h-4 w-4 text-brand shrink-0" />
                <span>Xác thực tập trung qua Active Directory TKV</span>
              </div>
            </div>
          )}
        </div>

        {/* Gán nhiều vai trò kèm Đơn vị phạm vi (Data Scope) */}
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[13px] font-bold text-vbs-text">
                Phân công Vai trò &amp; Đơn vị phạm vi (RBAC) <span className="text-danger">*</span>
              </span>
              <p className="text-[12px] text-vbs-muted">
                Có thể gán đồng thời nhiều vai trò (ví dụ: Giảng viên kiêm CBQL phụ trách riêng một công ty thành viên).
              </p>
            </div>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-brand">
              Đã chọn: {selectedRoles.length} vai trò
            </span>
          </div>

          <div className="space-y-2">
            {ROLES.map((roleCode) => {
              const checked = Object.prototype.hasOwnProperty.call(roleScopes, roleCode);
              const scopedValue = roleScopes[roleCode] ?? '';
              return (
                <div
                  key={roleCode}
                  className={`flex flex-col gap-2 rounded-vbs-sm border p-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    checked
                      ? 'border-brand/35 bg-vbs-surface shadow-sm'
                      : 'border-vbs-border bg-vbs-surface/60'
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(roleCode)}
                      className="h-4 w-4 rounded accent-brand"
                    />
                    <span className="font-semibold text-vbs-text">
                      {ROLE_LABELS_VN[roleCode]}
                    </span>
                    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">
                      {roleCode}
                    </span>
                  </label>

                  {checked ? (
                    <div className="flex items-center gap-2 sm:w-72">
                      <select
                        value={scopedValue ?? ''}
                        onChange={(e) => changeRoleScopeOrg(roleCode, e.target.value)}
                        aria-label={`Đơn vị phạm vi cho vai trò ${roleCode}`}
                        className="h-8 w-full rounded-md border border-vbs-borderStrong bg-vbs-surface px-2.5 text-[12px] text-vbs-text outline-none focus:border-brand"
                      >
                        <option value="">Phạm vi: Theo đơn vị trực thuộc</option>
                        {flatOrgs.map((org) => (
                          <option key={org.id} value={org.id}>
                            {org.indentLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Chính sách MFA */}
        <label className="flex items-start gap-2.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12.5px] text-vbs-text">
          <input
            type="checkbox"
            checked={authSource === 'LOCAL' ? true : mfaEnabled}
            disabled={authSource === 'LOCAL'}
            onChange={(e) => setMfaEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-brand"
          />
          <span className="leading-relaxed">
            <ShieldCheck className="mr-1 inline h-4 w-4 text-success" />
            Bắt buộc xác thực 2 lớp (<strong>MFA / TOTP 6 số</strong>) khi đăng nhập từ ngoài mạng
            WAN nội bộ TKV (Mặc định khóa cứng Bật đối với tài khoản Cục bộ).
          </span>
        </label>
      </form>
    </AdminModal>
  );
}
