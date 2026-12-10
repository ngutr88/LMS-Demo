'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import { MfaVerifySchema, ROLE_DEFAULT_ROUTE, ROLE_LABELS_VN } from '@lms/shared-types';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

const OTP_LENGTH = 6;

function MfaVerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryToken = searchParams.get('token');

  const pendingMfa = useAuthStore((s) => s.pendingMfa);
  const setPendingMfa = useAuthStore((s) => s.setPendingMfa);
  const completeAuthFromResponse = useAuthStore((s) => s.completeAuthFromResponse);

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);

  const challengeToken = pendingMfa?.mfaChallengeToken ?? queryToken ?? '';
  const otpValue = digits.join('');

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleDigitChange = (index: number, rawValue: string) => {
    setErrorMessage(null);
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Nếu người dùng gõ hoặc tự điền nhiều số cùng lúc vào 1 ô
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, OTP_LENGTH).split('');
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < OTP_LENGTH; i += 1) {
          next[i] = chars[i] ?? '';
        }
        return next;
      });
      const focusIdx = Math.min(chars.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });

    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  // Hỗ trợ dán (paste) chuỗi 6 chữ số OTP mượt mà ở bất kỳ ô nào
  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    const pastedText = event.clipboardData.getData('text') || '';
    const extractedDigits = pastedText.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!extractedDigits) return;

    const nextDigits = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < extractedDigits.length; i += 1) {
      nextDigits[i] = extractedDigits[i];
    }
    setDigits(nextDigits);

    if (extractedDigits.length === OTP_LENGTH) {
      submitBtnRef.current?.focus();
    } else {
      inputRefs.current[extractedDigits.length]?.focus();
    }
  };

  const handleQuickFillDemoOtp = (code: string) => {
    setErrorMessage(null);
    const arr = code.slice(0, 6).split('');
    setDigits(arr);
    submitBtnRef.current?.focus();
  };

  const handleVerifySubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = MfaVerifySchema.safeParse({
      mfaChallengeToken: challengeToken,
      otpCode: otpValue,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Mã OTP không hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.auth.verifyMfa(parsed.data);
      const profile = await completeAuthFromResponse(res.data);
      toast.success(
        'Xác thực 2 lớp (MFA) thành công',
        `Chào mừng ${profile.fullName} (${ROLE_LABELS_VN[profile.activeRole]}).`
      );
      router.replace(ROLE_DEFAULT_ROUTE[profile.activeRole]);
    } catch (err) {
      if (isLmsApiError(err)) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể xác thực mã OTP lúc này. Vui lòng thử lại.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToLogin = () => {
    setPendingMfa(null);
    router.replace('/login');
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-vbs-bg px-4 py-10">
      <div className="w-full max-w-[440px]">
        {/* Header nhận diện Trường VBS */}
        <div className="mb-6 flex items-center justify-center gap-3">
          <img
            src="/logo-school-round.png"
            alt="Logo Trường QTKD Vinacomin"
            className="h-11 w-11 rounded-full object-contain"
          />
          <div>
            <div className="text-[17px] font-bold text-brand">E-Learning VBS — TKV</div>
            <div className="text-[12px] text-vbs-muted">Xác thực Bảo mật 2 Lớp (ATTT Cấp độ 2)</div>
          </div>
        </div>

        <div className="vbs-card p-6 sm:p-7">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-vbs bg-brand-50 text-brand">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-[20px] font-bold text-vbs-text">Nhập mã xác thực OTP</h1>
              <p className="text-[13px] text-vbs-muted">
                {pendingMfa?.mfaMethod === 'EMAIL_OTP'
                  ? 'Mã OTP 6 chữ số đã gửi tới hộp thư đăng ký'
                  : 'Mở ứng dụng Authenticator (TOTP) hoặc mã OTP của bạn'}
              </p>
            </div>
          </div>

          {pendingMfa?.username ? (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[12.5px]">
              <span className="text-vbs-muted">Tài khoản đang xác thực:</span>
              <strong className="font-semibold text-vbs-text">
                {pendingMfa.maskedDestination ?? pendingMfa.username}
              </strong>
            </div>
          ) : null}

          {!challengeToken ? (
            <div className="mt-5 rounded-vbs border border-warning/40 bg-warning-50 p-4 text-[13px] text-vbs-text">
              <div className="font-bold text-[#9A630E]">
                Chưa có phiên chờ xác thực MFA hoặc phiên đã hết hạn
              </div>
              <p className="mt-1 text-vbs-muted">
                Vui lòng quay lại trang đăng nhập để nhập thông tin tài khoản cục bộ trước khi xác
                thực mã OTP 6 chữ số.
              </p>
              <button
                type="button"
                onClick={handleBackToLogin}
                className="vbs-btn vbs-btn-primary mt-4 w-full"
              >
                <ArrowLeft className="h-4 w-4" />
                Quay lại trang Đăng nhập
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifySubmit} className="mt-5 space-y-5" noValidate>
              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 p-3 text-[13px] text-danger"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="font-medium">{errorMessage}</span>
                </div>
              ) : null}

              <div>
                <label className="mb-2 block text-center text-[12.5px] font-semibold text-vbs-muted">
                  Nhập hoặc dán mã OTP gồm 6 chữ số
                </label>
                <div
                  className="flex items-center justify-center gap-2 sm:gap-2.5"
                  role="group"
                  aria-label="Mã xác thực OTP 6 chữ số"
                >
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      pattern="\d*"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      aria-label={`Chữ số OTP thứ ${index + 1}`}
                      className={cn(
                        'vbs-tabular h-12 w-11 rounded-[10px] border text-center text-[20px] font-bold text-vbs-text transition-all focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:h-13 sm:w-12',
                        digit ? 'border-brand bg-brand-50/40' : 'border-vbs-borderStrong bg-white'
                      )}
                    />
                  ))}
                </div>
              </div>

              <button
                ref={submitBtnRef}
                type="submit"
                disabled={submitting || otpValue.length !== OTP_LENGTH}
                className="vbs-btn vbs-btn-primary min-h-[44px] w-full text-[14px]"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>{submitting ? 'Đang xác minh mã OTP...' : 'Xác nhận & Vào hệ thống'}</span>
              </button>

              {/* Gợi ý kiểm thử UAT cho môi trường Staging */}
              <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3 text-[12px] text-vbs-muted">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-vbs-text">
                    <KeyRound className="h-3.5 w-3.5 text-accent" />
                    Hỗ trợ UAT / Staging:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQuickFillDemoOtp('123456')}
                    className="rounded bg-brand-50 px-2 py-0.5 text-[11.5px] font-semibold text-brand hover:bg-brand hover:text-white"
                  >
                    Điền nhanh OTP UAT (123456)
                  </button>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-vbs-faint">
                  Hỗ trợ cả mã TOTP chuẩn RFC 6238 từ ứng dụng Authenticator và mã OTP kiểm thử UAT
                  trên môi trường Staging nội bộ.
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-vbs-border pt-3 text-[12.5px]">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="inline-flex items-center gap-1.5 font-semibold text-vbs-muted hover:text-brand"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Đổi tài khoản đăng nhập
                </button>
                <span className="inline-flex items-center gap-1 text-[11.5px] text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Kết nối TLS bảo mật
                </span>
              </div>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[12px] text-vbs-faint">
          Gặp sự cố xác thực 2 lớp? Liên hệ Bộ phận CNTT Trường VBS hoặc{' '}
          <Link href="/login" className="font-semibold text-brand hover:underline">
            đăng nhập qua AD-Domain
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function MfaVerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-vbs-bg text-vbs-muted">
          Đang tải màn hình xác thực MFA...
        </div>
      }
    >
      <MfaVerifyContent />
    </Suspense>
  );
}
