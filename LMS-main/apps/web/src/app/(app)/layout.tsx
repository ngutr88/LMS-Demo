'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AppShellLayout } from '@/components/shell/app-shell-layout';
import { Skeleton } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';

export default function ProtectedAppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    if (!isHydrated || isInitializing) return;
    if (!user || !accessToken) {
      const nextParam = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
    }
  }, [isHydrated, isInitializing, user, accessToken, pathname, router]);

  if (!isHydrated || isInitializing || !user || !accessToken) {
    return (
      <div className="min-h-screen bg-vbs-bg">
        <div className="fixed inset-x-0 top-0 z-40 flex h-[62px] items-center justify-between border-b border-vbs-border bg-vbs-surface px-5">
          <div className="flex items-center gap-3">
            <img
              src="/logo-school-round.png"
              alt="VBS"
              className="h-[34px] w-[34px] rounded-full object-contain"
            />
            <div className="text-[15px] font-bold text-brand">E-Learning VBS</div>
          </div>
          <Skeleton className="h-8 w-44 rounded-full" />
        </div>
        <div className="pt-[86px] px-6 md:pl-[272px]">
          <div className="mx-auto max-w-[1280px] space-y-4">
            <Skeleton className="h-8 w-64" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-72" />
          </div>
        </div>
      </div>
    );
  }

  return <AppShellLayout>{children}</AppShellLayout>;
}
