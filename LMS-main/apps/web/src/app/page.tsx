'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ROLE_DEFAULT_ROUTE } from '@lms/shared-types';
import { useAuthStore } from '@/stores/auth-store';

export default function RootRedirectPage() {
  const router = useRouter();
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const activeRole = useAuthStore((s) => s.activeRole);

  useEffect(() => {
    if (!isHydrated || isInitializing) return;

    if (user && accessToken) {
      const targetRole = activeRole ?? user.activeRole ?? user.roles[0] ?? 'HV';
      router.replace(ROLE_DEFAULT_ROUTE[targetRole]);
    } else {
      router.replace('/login');
    }
  }, [isHydrated, isInitializing, user, accessToken, activeRole, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-vbs-bg px-4">
      <div className="flex items-center gap-3.5 rounded-vbs border border-vbs-border bg-vbs-surface px-6 py-4 shadow-vbs">
        <img
          src="/logo-school-round.png"
          alt="Logo VBS"
          className="h-10 w-10 animate-pulse rounded-full object-contain"
        />
        <div>
          <div className="text-[14.5px] font-bold text-brand">E-Learning VBS — TKV</div>
          <div className="text-[12.5px] text-vbs-muted">Đang khởi tạo không gian làm việc...</div>
        </div>
      </div>
    </div>
  );
}
