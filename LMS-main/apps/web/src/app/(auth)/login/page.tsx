'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  LoginRequestDto,
  LoginRequestSchema,
  ROLE_DEFAULT_ROUTE,
  ROLE_LABELS_VN,
  RoleCode,
  SsoAccountOptionDto,
} from '@lms/shared-types';
import { formatDateTimeVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

interface UatPresetAccount {
  id: string;
  label: string;
  roleTag: string;
  roles: RoleCode[];
  orgName: string;
  orgPath: string;
  authMode: 'AD_SSO' | 'LOCAL_MFA';
  username: string;
  password?: string;
  note: string;
}

const DEFAULT_UAT_LOCAL_PRESETS: UatPresetAccount[] = [
  {
    id: 'uat-local-admin',
    label: 'Quản trị Hệ thống (Local + MFA)',
    roleTag: 'AD',
    roles: ['AD', 'CBQL'],
    orgName: 'Trường QTKD Vinacomin (VBS)',
    orgPath: '/TKV/VBS/',
    authMode: 'LOCAL_MFA',
    username: 'admin.local@vbs.edu.vn',
    password: 'Vbs@2026!Tkv',
    note: 'Tài khoản cục bộ bắt buộc xác thực OTP 6 số',
  },
  {
    id: 'uat-local-cbql-hl',
    label: 'CBQL Than Hà Lầm (Local + MFA)',
    roleTag: 'CBQL Hà Lầm',
    roles: ['CBQL'],
    orgName: 'Công ty CP Than Hà Lầm - Vinacomin',
    orgPath: '/TKV/HL/',
    authMode: 'LOCAL_MFA',
    username: 'cbql.halam.local@vbs.edu.vn',
    password: 'Vbs@2026!Tkv',
    note: 'Phạm vi cây đơn vị T (/TKV/HL/*)',
  },
  {
    id: 'uat-local-gv',
    label: 'Giảng viên Thỉnh giảng (Local + MFA)',
    roleTag: 'GV',
    roles: ['GV'],
    orgName: 'Trường QTKD Vinacomin (VBS)',
    orgPath: '/TKV/VBS/',
    authMode: 'LOCAL_MFA',
    username: 'gv.thinhgiang@vbs.edu.vn',
    password: 'Vbs@2026!Tkv',
    note: 'Ngoài miền AD-Domain · Phạm vi O (Ẩn menu CBQL)',
  },
  {
    id: 'uat-local-hv',
    label: 'Học viên Đối tác (Local + MFA)',
    roleTag: 'HV',
    roles: ['HV'],
    orgName: 'Trường QTKD Vinacomin (VBS)',
    orgPath: '/TKV/VBS/',
    authMode: 'LOCAL_MFA',
    username: 'hv.doitac@vbs.edu.vn',
    password: 'Vbs@2026!Tkv',
    note: 'Đồng bộ HR-TKV (Chỉ xem trường gốc) · Bắt buộc MFA',
  },
  {
    id: 'uat-local-ld',
    label: 'Lãnh đạo Điều hành (Local + MFA)',
    roleTag: 'LD',
    roles: ['LD'],
    orgName: 'Trường QTKD Vinacomin (VBS)',
    orgPath: '/TKV/VBS/',
    authMode: 'LOCAL_MFA',
    username: 'ld.local@vbs.edu.vn',
    password: 'Vbs@2026!Tkv',
    note: 'Theo dõi KPI & Đối sánh 42+ đơn vị TKV',
  },
];

const FALLBACK_SSO_ACCOUNTS: SsoAccountOptionDto[] = [
  {
    username: 'admin.vbs@tkv.vn',
    fullName: 'Nguyễn Minh Quản Trị',
    employeeCode: 'VBS20260001',
    orgName: 'Phòng CNTT & Học liệu số — VBS',
    orgPath: '/TKV/VBS/CNTT/',
    roles: ['AD', 'CBQL', 'LD'],
  },
  {
    username: 'cbql.halam@tkv.vn',
    fullName: 'Lê Quang Tuấn (CBQL Than Hà Lầm)',
    employeeCode: 'HL20260015',
    orgName: 'Công ty Cổ phần Than Hà Lầm - Vinacomin',
    orgPath: '/TKV/HL/',
    roles: ['CBQL'],
  },
  {
    username: 'cbql.vbs@tkv.vn',
    fullName: 'Trần Thị Thu Hương',
    employeeCode: 'VBS20260010',
    orgName: 'Phòng Đào tạo — Trường VBS',
    orgPath: '/TKV/VBS/PDT/',
    roles: ['CBQL', 'GV'],
  },
  {
    username: 'gv.vbs@tkv.vn',
    fullName: 'TS. Hoàng Văn Nam (Giảng viên VBS)',
    employeeCode: 'VBS20260030',
    orgName: 'Trường Quản trị Kinh doanh Vinacomin',
    orgPath: '/TKV/VBS/',
    roles: ['GV'],
  },
  {
    username: 'hv.halam@tkv.vn',
    fullName: 'Nguyễn Văn An',
    employeeCode: 'TKV20260101',
    orgName: 'Công ty Cổ phần Than Hà Lầm - Vinacomin',
    orgPath: '/TKV/HL/',
    roles: ['HV'],
  },
  {
    username: 'ld.vbs@tkv.vn',
    fullName: 'Ngô Quốc Hưng (Ban Giám hiệu VBS)',
    employeeCode: 'TKV20260005',
    orgName: 'Trường Quản trị Kinh doanh Vinacomin',
    orgPath: '/TKV/VBS/',
    roles: ['LD'],
  },
];

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const ssoCodeParam = searchParams.get('code');
  const ssoStateParam = searchParams.get('state');

  const isHydrated = useAuthStore((s) => s.isHydrated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const currentUser = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const completeAuthFromResponse = useAuthStore((s) => s.completeAuthFromResponse);
  const setPendingMfa = useAuthStore((s) => s.setPendingMfa);

  const [showPassword, setShowPassword] = useState(false);
  const [ssoModalOpen, setSsoModalOpen] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [ssoSubmittingUser, setSsoSubmittingUser] = useState<string | null>(null);
  const [ssoState, setSsoState] = useState<string>('vbs-tkv-uat-state');
  const [ssoDriver, setSsoDriver] = useState<string>('mock-ldap');
  const [ssoAccounts, setSsoAccounts] = useState<SsoAccountOptionDto[]>([]);
  const [uatExpanded, setUatExpanded] = useState(true);

  const [authError, setAuthError] = useState<{
    code: string;
    message: string;
    isLocked: boolean;
    lockedUntil?: string;
    remainingAttempts?: number;
  } | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequestDto>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  // Nếu đã có phiên đăng nhập hợp lệ thì chuyển thẳng vào ứng dụng
  useEffect(() => {
    if (!isHydrated || isInitializing) return;
    if (currentUser && accessToken) {
      const target =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('/login')
          ? nextPath
          : ROLE_DEFAULT_ROUTE[currentUser.activeRole ?? currentUser.roles[0] ?? 'HV'];
      router.replace(target);
    }
  }, [isHydrated, isInitializing, currentUser, accessToken, nextPath, router]);

  // Nạp danh sách tài khoản miền AD-Domain mẫu từ Backend (/auth/sso/initiate) phục vụ SSO & Bảng trợ giúp UAT
  const fetchSsoMetadata = useCallback(async (openModalAfter = false) => {
    setSsoLoading(true);
    try {
      const redirectUri =
        typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
      const res = await apiClient.auth.initiateSso({ redirectUri });
      setSsoState(res.data.state || 'vbs-tkv-uat-state');
      setSsoDriver(res.data.driver || 'mock-ldap');
      if (res.data.mockAccounts && res.data.mockAccounts.length > 0) {
        setSsoAccounts(res.data.mockAccounts);
      } else if (ssoAccounts.length === 0) {
        setSsoAccounts(FALLBACK_SSO_ACCOUNTS);
      }
      if (openModalAfter) {
        setSsoModalOpen(true);
      }
    } catch {
      if (ssoAccounts.length === 0) {
        setSsoAccounts(FALLBACK_SSO_ACCOUNTS);
      }
      if (openModalAfter) {
        setSsoModalOpen(true);
      }
    } finally {
      setSsoLoading(false);
    }
  }, [ssoAccounts.length]);

  useEffect(() => {
    void fetchSsoMetadata(false);
  }, [fetchSsoMetadata]);

  // Tự động xử lý nếu IdP thật redirect về /login?code=...&state=...
  useEffect(() => {
    if (!ssoCodeParam) return;
    let cancelled = false;
    (async () => {
      try {
        setSsoSubmittingUser(ssoCodeParam);
        const res = await apiClient.auth.ssoCallback({
          code: ssoCodeParam,
          state: ssoStateParam ?? undefined,
        });
        if (cancelled) return;
        if (res.data.mfaRequired && res.data.mfaChallengeToken) {
          setPendingMfa({
            mfaChallengeToken: res.data.mfaChallengeToken,
            username: ssoCodeParam,
            mfaMethod: res.data.mfaMethod ?? 'TOTP',
            maskedDestination: res.data.maskedDestination,
            createdAt: Date.now(),
          });
          router.push('/login/mfa');
          return;
        }
        const profile = await completeAuthFromResponse(res.data);
        toast.success(
          `Xin chào, ${profile.fullName}`,
          `Đăng nhập SSO AD-Domain thành công (${ROLE_LABELS_VN[profile.activeRole]}).`
        );
        router.replace(ROLE_DEFAULT_ROUTE[profile.activeRole]);
      } catch (err) {
        if (cancelled) return;
        setAuthError({
          code: isLmsApiError(err) ? String(err.code) : 'SSO_CALLBACK_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Xác thực SSO AD-Domain không thành công. Vui lòng thử lại.',
          isLocked: isLmsApiError(err) && (err.status === 423 || err.code === 'AUTH_ACCOUNT_LOCKED'),
        });
      } finally {
        if (!cancelled) setSsoSubmittingUser(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ssoCodeParam, ssoStateParam, completeAuthFromResponse, router, setPendingMfa]);

  const handleOneTapSsoLogin = async (account: SsoAccountOptionDto, preferredRole?: RoleCode) => {
    setAuthError(null);
    setSsoSubmittingUser(account.username);
    try {
      const res = await apiClient.auth.ssoCallback({
        username: account.username,
        code: account.username,
        ticket: `ad-ticket-${account.username}`,
        state: ssoState,
      });

      if (res.data.mfaRequired && res.data.mfaChallengeToken) {
        setSsoModalOpen(false);
        setPendingMfa({
          mfaChallengeToken: res.data.mfaChallengeToken,
          username: account.username,
          mfaMethod: res.data.mfaMethod ?? 'TOTP',
          maskedDestination: res.data.maskedDestination,
          createdAt: Date.now(),
        });
        router.push('/login/mfa');
        return;
      }

      const profile = await completeAuthFromResponse(res.data, preferredRole);
      setSsoModalOpen(false);
      toast.success(
        `Đăng nhập SSO thành công`,
        `${profile.fullName} · ${profile.organization?.name ?? account.orgName}`
      );
      const target =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('/login')
          ? nextPath
          : ROLE_DEFAULT_ROUTE[profile.activeRole];
      router.replace(target);
    } catch (err) {
      setSsoModalOpen(false);
      if (isLmsApiError(err)) {
        setAuthError({
          code: String(err.code),
          message: err.message,
          isLocked: err.status === 423 || err.code === 'AUTH_ACCOUNT_LOCKED',
          lockedUntil:
            typeof err.details?.lockedUntil === 'string' ? err.details.lockedUntil : undefined,
        });
      } else {
        setAuthError({
          code: 'SSO_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Không thể kết nối máy chủ xác thực AD-Domain. Vui lòng kiểm tra dịch vụ API.',
          isLocked: false,
        });
      }
    } finally {
      setSsoSubmittingUser(null);
    }
  };

  const onSubmitLocalLogin = async (values: LoginRequestDto) => {
    setAuthError(null);
    try {
      const res = await apiClient.auth.login(values);

      if (res.data.mfaRequired && res.data.mfaChallengeToken) {
        setPendingMfa({
          mfaChallengeToken: res.data.mfaChallengeToken,
          username: values.username,
          mfaMethod: res.data.mfaMethod ?? 'TOTP',
          maskedDestination: res.data.maskedDestination,
          createdAt: Date.now(),
        });
        toast.info(
          'Yêu cầu xác thực bảo mật 2 lớp (MFA)',
          'Vui lòng nhập mã OTP 6 chữ số để hoàn tất đăng nhập.'
        );
        router.push('/login/mfa');
        return;
      }

      const profile = await completeAuthFromResponse(res.data);
      toast.success(`Xin chào, ${profile.fullName}`, 'Đăng nhập hệ thống E-Learning VBS thành công.');
      const target =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('/login')
          ? nextPath
          : ROLE_DEFAULT_ROUTE[profile.activeRole];
      router.replace(target);
    } catch (err) {
      if (isLmsApiError(err)) {
        // Hỗ trợ cả trường hợp API trả HTTP 401 AUTH_MFA_REQUIRED kèm details.mfaChallengeToken
        if (
          err.code === 'AUTH_MFA_REQUIRED' &&
          typeof err.details?.mfaChallengeToken === 'string'
        ) {
          setPendingMfa({
            mfaChallengeToken: err.details.mfaChallengeToken,
            username: values.username,
            mfaMethod:
              err.details.mfaMethod === 'EMAIL_OTP' ? 'EMAIL_OTP' : 'TOTP',
            maskedDestination:
              typeof err.details.maskedDestination === 'string'
                ? err.details.maskedDestination
                : undefined,
            createdAt: Date.now(),
          });
          router.push('/login/mfa');
          return;
        }

        const isLocked = err.status === 423 || err.code === 'AUTH_ACCOUNT_LOCKED';
        const lockedUntil =
          typeof err.details?.lockedUntil === 'string' ? err.details.lockedUntil : undefined;
        const remainingAttempts =
          typeof err.details?.remainingAttempts === 'number'
            ? err.details.remainingAttempts
            : undefined;

        setAuthError({
          code: String(err.code),
          message: err.message,
          isLocked,
          lockedUntil,
          remainingAttempts,
        });
      } else {
        setAuthError({
          code: 'NETWORK_ERROR',
          message:
            'Không thể kết nối tới máy chủ E-Learning VBS (/api/v1). Vui lòng kiểm tra kết nối mạng nội bộ.',
          isLocked: false,
        });
      }
    }
  };

  const effectiveSsoList = ssoAccounts.length > 0 ? ssoAccounts : FALLBACK_SSO_ACCOUNTS;

  // Tổng hợp danh sách UAT Quick-Fill bao phủ đủ 5 vai trò (AD, CBQL Hà Lầm, CBQL+GV, GV, HV, LD) + Local MFA
  const uatHelperRows = useMemo(() => {
    const picked: SsoAccountOptionDto[] = [];
    const addFirstMatching = (predicate: (a: SsoAccountOptionDto) => boolean) => {
      const found = effectiveSsoList.find(
        (a) => predicate(a) && !picked.some((p) => p.username === a.username)
      );
      if (found) picked.push(found);
    };

    addFirstMatching((a) => a.roles.includes('AD'));
    addFirstMatching((a) => a.roles.includes('CBQL') && (a.orgPath ?? '').includes('/HL/'));
    addFirstMatching((a) => a.roles.includes('CBQL') && a.roles.includes('GV'));
    addFirstMatching((a) => a.roles.length === 1 && a.roles[0] === 'GV');
    addFirstMatching((a) => a.roles.includes('HV'));
    addFirstMatching((a) => a.roles.includes('LD'));

    const ssoRows = picked.length > 0 ? picked : effectiveSsoList.slice(0, 6);
    return {
      ssoRows,
      localRows: DEFAULT_UAT_LOCAL_PRESETS,
    };
  }, [effectiveSsoList]);

  const handleQuickFillLocal = (username: string, password = '') => {
    setAuthError(null);
    setValue('username', username, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
    toast.info('Đã điền thông tin tài khoản mẫu', `Tài khoản: ${username}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-vbs-bg lg:flex-row">
      {/* ==================== CỘT TRÁI: NHẬN DIỆN THƯƠNG HIỆU VBS — TKV ==================== */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-[radial-gradient(circle_at_28%_20%,#22539B,#0F2A52)] px-6 py-8 text-white lg:w-[46%] lg:px-12 lg:py-12">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-vbs bg-white/95 p-1.5 shadow-md">
            <img
              src="/logo-school-round.png"
              alt="Logo Trường Quản trị Kinh doanh Vinacomin"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="text-[18px] font-bold tracking-tight">E-Learning VBS</div>
            <div className="text-[12px] text-white/80">
              Trường Quản trị Kinh doanh Vinacomin — Tập đoàn TKV
            </div>
          </div>
        </div>

        <div className="my-8 lg:my-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11.5px] font-semibold text-accent-50">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            Hệ thống đạt chuẩn An toàn thông tin Cấp độ 2
          </span>
          <h1 className="mt-4 max-w-lg text-[24px] font-bold leading-[1.28] tracking-tight sm:text-[30px]">
            Nền tảng Quản lý Đào tạo &amp; Sát hạch Trực tuyến Toàn Tập đoàn TKV
          </h1>
          <p className="mt-3.5 max-w-md text-[14px] leading-relaxed text-white/85">
            Phục vụ 5.000+ cán bộ, kỹ sư, công nhân viên tại Trường VBS và 42+ đơn vị thành viên —
            tích hợp đồng bộ nhân sự HR-TKV, huấn luyện An toàn lao động mỏ và khảo thí tập trung.
          </p>

          <div className="mt-7 hidden grid-cols-3 gap-3 sm:grid">
            <div className="rounded-vbs border border-white/15 bg-white/10 p-3.5">
              <div className="text-[20px] font-bold text-white">42+</div>
              <div className="mt-0.5 text-[11.5px] text-white/75">Đơn vị thành viên TKV</div>
            </div>
            <div className="rounded-vbs border border-white/15 bg-white/10 p-3.5">
              <div className="text-[20px] font-bold text-accent">SSO + MFA</div>
              <div className="mt-0.5 text-[11.5px] text-white/75">Xác thực kép bảo mật</div>
            </div>
            <div className="rounded-vbs border border-white/15 bg-white/10 p-3.5">
              <div className="text-[20px] font-bold text-white">100%</div>
              <div className="mt-0.5 text-[11.5px] text-white/75">Tự chủ mạng nội bộ WAN</div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4 text-[12px] text-white/70">
          <span>© 2026 Trường Quản trị Kinh doanh Vinacomin (VBS — TKV)</span>
          <span>TCVN 11930:2017 · ATTT Cấp độ 2</span>
        </div>
      </section>

      {/* ==================== CỘT PHẢI: ĐĂNG NHẬP SSO & TÀI KHOẢN CỤC BỘ ==================== */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 lg:py-10">
        <div className="w-full max-w-[460px] space-y-5">
          <div className="vbs-card p-6 sm:p-7">
            <div>
              <h2 className="text-[22px] font-bold tracking-tight text-vbs-text">
                Đăng nhập hệ thống
              </h2>
              <p className="mt-1 text-[13.5px] text-vbs-muted">
                Chọn phương thức xác thực phù hợp với loại tài khoản của bạn.
              </p>
            </div>

            {/* Cảnh báo lỗi xác thực / Khóa tài khoản 423 AUTH_ACCOUNT_LOCKED */}
            {authError ? (
              <div
                role="alert"
                className={cn(
                  'mt-4 flex items-start gap-3 rounded-vbs border p-3.5',
                  authError.isLocked
                    ? 'border-danger/40 bg-danger-50 text-vbs-text'
                    : 'border-warning/40 bg-warning-50 text-vbs-text'
                )}
              >
                {authError.isLocked ? (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B4791A]" />
                )}
                <div className="min-w-0 flex-1 text-[13px]">
                  <div
                    className={cn(
                      'font-bold',
                      authError.isLocked ? 'text-danger' : 'text-[#9A630E]'
                    )}
                  >
                    {authError.isLocked
                      ? 'Tài khoản tạm khóa 15 phút (Mã 423 · AUTH_ACCOUNT_LOCKED)'
                      : 'Đăng nhập không thành công'}
                  </div>
                  <p className="mt-0.5 leading-relaxed text-vbs-text">{authError.message}</p>
                  {authError.isLocked ? (
                    <p className="mt-1.5 text-[12px] text-vbs-muted">
                      Theo quy chuẩn ATTT Cấp độ 2, hệ thống tự động khóa đăng nhập tạm thời trong{' '}
                      <strong>15 phút</strong> sau <strong>5 lần</strong> nhập sai mật khẩu liên tiếp.
                      {authError.lockedUntil
                        ? ` Thời điểm mở khóa dự kiến: ${formatDateTimeVN(authError.lockedUntil)}.`
                        : ''}
                    </p>
                  ) : authError.remainingAttempts !== undefined ? (
                    <p className="mt-1 text-[12px] font-medium text-[#9A630E]">
                      Cảnh báo: Còn {authError.remainingAttempts} lần thử trước khi tài khoản bị tạm
                      khóa 15 phút.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* CHẾ ĐỘ 1: ĐĂNG NHẬP SSO QUA AD-DOMAIN TKV */}
            <div className="mt-5">
              <button
                type="button"
                disabled={ssoLoading || Boolean(ssoSubmittingUser)}
                onClick={() => void fetchSsoMetadata(true)}
                className="vbs-btn vbs-btn-primary min-h-[44px] w-full text-[13.5px]"
              >
                {ssoLoading || ssoSubmittingUser ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>Đăng nhập SSO qua AD-Domain (Mạng nội bộ TKV)</span>
              </button>
              <p className="mt-1.5 text-center text-[11.5px] text-vbs-faint">
                Dành cho cán bộ, giảng viên, công nhân viên thuộc VBS và 42+ đơn vị Tập đoàn TKV
              </p>
            </div>

            {/* Đường phân cách 2 chế độ */}
            <div className="my-5 flex items-center gap-3 text-[12px] text-vbs-faint">
              <span className="h-px flex-1 bg-vbs-border" />
              <span className="font-medium">Tài khoản cục bộ (Đối tác / Thỉnh giảng)</span>
              <span className="h-px flex-1 bg-vbs-border" />
            </div>

            {/* CHẾ ĐỘ 2: BIỂU MẪU TÀI KHOẢN CỤC BỘ + MFA */}
            <form onSubmit={handleSubmit(onSubmitLocalLogin)} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                >
                  Tên đăng nhập hoặc Email <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Ví dụ: gv.thinhgiang@vbs.edu.vn"
                    className={cn(
                      'vbs-input pl-10',
                      errors.username ? 'border-danger focus:border-danger' : ''
                    )}
                    {...register('username')}
                  />
                </div>
                {errors.username ? (
                  <p className="mt-1 text-[12px] font-medium text-danger">
                    {errors.username.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-[12.5px] font-semibold text-vbs-muted"
                >
                  Mật khẩu <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu tài khoản cục bộ"
                    className={cn(
                      'vbs-input pl-10 pr-10',
                      errors.password ? 'border-danger focus:border-danger' : ''
                    )}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-vbs-faint hover:bg-vbs-bg hover:text-vbs-text"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password ? (
                  <p className="mt-1 text-[12px] font-medium text-danger">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={isSubmitting || Boolean(ssoSubmittingUser)}
                className="vbs-btn vbs-btn-secondary min-h-[42px] w-full border-brand/30 bg-brand-50/60 font-semibold text-brand hover:bg-brand hover:text-white"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>Đăng nhập Tài khoản cục bộ (Kèm MFA 2 lớp)</span>
              </button>
            </form>

            <div className="mt-4 flex items-start gap-2.5 rounded-[10px] border border-[#F0DCB4] bg-accent-50 p-3 text-[12px] text-vbs-text">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <div>
                Tài khoản cục bộ ngoài miền AD bắt buộc xác thực <strong>OTP 6 chữ số (MFA)</strong>{' '}
                và tự động tạm khóa <strong>15 phút</strong> nếu nhập sai mật khẩu 5 lần liên tiếp.
              </div>
            </div>
          </div>

          {/* ==================== BẢNG TRỢ GIÚP UAT NHỎ GỌN ==================== */}
          <div className="vbs-card overflow-hidden">
            <button
              type="button"
              onClick={() => setUatExpanded((prev) => !prev)}
              aria-expanded={uatExpanded}
              className="flex w-full items-center justify-between gap-2 bg-vbs-surface2 px-4 py-3 text-left transition-colors hover:bg-brand-50/50"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand" />
                <span className="text-[12.5px] font-bold text-vbs-text">
                  Trợ giúp Kiểm thử UAT / Staging — Tài khoản mẫu 5 vai trò
                </span>
              </div>
              {uatExpanded ? (
                <ChevronUp className="h-4 w-4 text-vbs-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 text-vbs-muted" />
              )}
            </button>

            {uatExpanded ? (
              <div className="divide-y divide-vbs-border px-4 py-3 text-[12px]">
                <div className="pb-2.5">
                  <div className="mb-2 font-semibold text-vbs-muted">
                    1. Đăng nhập nhanh 1 chạm qua miền AD-Domain TKV ({ssoDriver}):
                  </div>
                  <div className="space-y-1.5">
                    {uatHelperRows.ssoRows.map((acc) => {
                      const busy = ssoSubmittingUser === acc.username;
                      return (
                        <div
                          key={acc.username}
                          className="flex items-center justify-between gap-2 rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-semibold text-vbs-text">
                                {acc.fullName}
                              </span>
                              {acc.roles.map((r) => (
                                <span
                                  key={r}
                                  className="rounded bg-brand-50 px-1.5 py-0.2 text-[10.5px] font-bold text-brand"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                            <div className="truncate text-[11px] text-vbs-muted">
                              {acc.username} · {acc.orgName}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(ssoSubmittingUser)}
                            onClick={() => void handleOneTapSsoLogin(acc)}
                            className="shrink-0 rounded-md bg-brand px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
                          >
                            {busy ? 'Đang vào...' : 'SSO 1 chạm'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2.5">
                  <div className="mb-2 font-semibold text-vbs-muted">
                    2. Điền nhanh biểu mẫu Tài khoản cục bộ + MFA (OTP 6 số):
                  </div>
                  <div className="space-y-1.5">
                    {uatHelperRows.localRows.map((preset) => (
                      <div
                        key={preset.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-vbs-border bg-white px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-vbs-text">
                              {preset.label}
                            </span>
                            <span className="rounded bg-accent-50 px-1.5 text-[10.5px] font-bold text-[#A87114]">
                              {preset.roleTag}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-vbs-muted">
                            <code>{preset.username}</code> · MK: <code>{preset.password}</code>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickFillLocal(preset.username, preset.password)}
                          className="shrink-0 rounded-md border border-vbs-borderStrong bg-vbs-surface2 px-2.5 py-1 text-[11px] font-semibold text-vbs-text transition-colors hover:border-brand hover:text-brand"
                        >
                          Điền mẫu
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </main>

      {/* ==================== MODAL CHỌN TÀI KHOẢN MIỀN AD-DOMAIN TKV ==================== */}
      <Modal
        open={ssoModalOpen}
        onClose={() => setSsoModalOpen(false)}
        title="Cổng Xác thực Tập trung SSO AD-Domain (TKV)"
        description={`Chế độ tích hợp hiện tại: ${ssoDriver.toUpperCase()} — Chọn tài khoản miền nội bộ TKV để đăng nhập ngay 1 chạm.`}
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-2.5">
          {effectiveSsoList.map((acc) => {
            const isBusy = ssoSubmittingUser === acc.username;
            return (
              <div
                key={acc.username}
                className="flex flex-col justify-between gap-3 rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 transition-colors hover:border-brand/50 hover:bg-brand-50/40 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[14px] font-bold text-vbs-text">{acc.fullName}</span>
                    {acc.employeeCode ? (
                      <Badge variant="neutral">Mã NV: {acc.employeeCode}</Badge>
                    ) : null}
                    {acc.roles.map((r) => (
                      <Badge key={r} variant="brand">
                        {ROLE_LABELS_VN[r]} ({r})
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-vbs-muted">
                    <span className="font-mono text-vbs-text">{acc.username}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-3.5 w-3.5 text-brand" />
                      {acc.orgName}
                    </span>
                    {acc.orgPath ? (
                      <code className="rounded bg-white px-1.5 py-0.5 text-[11px] text-brand">
                        {acc.orgPath}
                      </code>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={Boolean(ssoSubmittingUser)}
                  onClick={() => void handleOneTapSsoLogin(acc)}
                  className="vbs-btn vbs-btn-primary shrink-0 px-3.5 py-2 text-[12.5px]"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserCheck className="h-4 w-4" />
                  )}
                  <span>{isBusy ? 'Đang xác thực...' : 'Đăng nhập 1 chạm'}</span>
                </button>
              </div>
            );
          })}

          <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#E7F6ED] px-3 py-2 text-[12px] text-[#187D45]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Mọi phiên đăng nhập SSO AD-Domain đều được ghi nhận tự động vào Nhật ký kiểm toán bất
              biến (Audit Log).
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-vbs-bg text-vbs-muted">
          Đang tải cổng đăng nhập E-Learning VBS...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
