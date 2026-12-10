'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, CalendarClock, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import {
  DATA_SCOPE_LABELS_VN,
  ROLE_DEFAULT_ROUTE,
  ROLE_LABELS_VN,
} from '@lms/shared-types';
import { findNavItemByPath, PermissionAlias } from '@/lib/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Badge, DataScopeBadge } from '@/components/ui/badge';

export function SprintRoadmapPreview({
  fallbackTitle,
  fallbackSprint = 'Sprint 2–5',
  requiredPermission,
}: {
  fallbackTitle: string;
  fallbackSprint?: string;
  requiredPermission?: PermissionAlias;
}) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'HV';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const navItem = findNavItemByPath(pathname);
  const effectivePerm = requiredPermission ?? navItem?.permission;

  if (effectivePerm && !hasPermission(effectivePerm)) {
    return (
      <div className="vbs-card mx-auto max-w-2xl p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-vbs bg-danger-50 text-danger">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <Badge variant="danger">403 · Giới hạn quyền hạn theo vai trò</Badge>
            <h1 className="mt-2 text-[20px] font-bold text-vbs-text">
              Chức năng chỉ dành cho Cán bộ Quản lý Đào tạo (CBQL)
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-vbs-muted">
              Bạn đang làm việc với vai trò <strong>{ROLE_LABELS_VN[activeRole]}</strong>. Theo quy
              chuẩn phân quyền RBAC của Trường Quản trị Kinh doanh Vinacomin, phân hệ{' '}
              <strong>{navItem?.label ?? fallbackTitle}</strong> không được cấp quyền ở vai trò hiện
              tại.
            </p>
            <div className="mt-5">
              <Link href={ROLE_DEFAULT_ROUTE[activeRole]} className="vbs-btn vbs-btn-primary">
                <ArrowLeft className="h-4 w-4" />
                Quay về trang tổng quan
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const scope = effectivePerm ? getPermissionScope(effectivePerm) : 'S';
  const title = navItem?.label ?? fallbackTitle;
  const sprintTag = navItem?.sprintTag ?? fallbackSprint;
  const frCode = navItem?.frCode ?? 'FR-LMS';
  const description =
    navItem?.description ??
    'Phân hệ nghiệp vụ đã hoàn thiện thiết kế kiến trúc ở Phase 0 và được định tuyến sẵn trong khung AppShellLayout.';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian {ROLE_LABELS_VN[activeRole]} › {title}
          </div>
          <h1 className="mt-1 text-[22px] font-bold tracking-tight text-vbs-text">{title}</h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">{description}</p>
        </div>
        <Link href={ROLE_DEFAULT_ROUTE[activeRole]} className="vbs-btn vbs-btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Về Dashboard {ROLE_LABELS_VN[activeRole]}
        </Link>
      </div>

      <div className="vbs-card p-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="brand">Mã yêu cầu: {frCode}</Badge>
          <Badge variant="accent">Lộ trình: {sprintTag}</Badge>
          <DataScopeBadge scope={scope} showLabel />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-vbs-text">
              <ShieldCheck className="h-4 w-4 text-brand" />
               Ngữ cảnh Phân quyền & Phạm vi Đơn vị Hiệu lực
            </div>
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="flex justify-between gap-2">
                <dt className="text-vbs-muted">Người dùng phiên:</dt>
                <dd className="font-semibold text-vbs-text">{user?.fullName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-vbs-muted">Đơn vị chủ quản:</dt>
                <dd className="font-semibold text-vbs-text">
                  {user?.organization?.name ?? user?.orgName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-vbs-muted">Đường dẫn cây tổ chức:</dt>
                <dd className="font-mono text-[12px] font-semibold text-brand">
                  {user?.organization?.materializedPath ?? user?.orgPath}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-vbs-muted">Phạm vi dữ liệu (Data Scope):</dt>
                <dd className="font-semibold text-vbs-text">{DATA_SCOPE_LABELS_VN[scope]}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-vbs-text">
              <CalendarClock className="h-4 w-4 text-accent" />
              Trạng thái Triển khai Kế hoạch Dự án
            </div>
            <ul className="mt-3 space-y-2 text-[13px] text-vbs-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>
                  <strong>Phase 1 — Sprint 1 (Đã vận hành sống):</strong> Xác thực kép SSO AD-Domain
                  &amp; Cục bộ MFA, Cây tổ chức 42+ đơn vị TKV, Ma trận RBAC 5×12, Nhật ký kiểm toán
                  bất biến ATTT Cấp độ 2 và Hồ sơ nhân sự HR-TKV.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>
                  <strong>Mốc kích hoạt nghiệp vụ {title}:</strong> Tích hợp API chuyên sâu theo kế
                  hoạch tại <strong>{sprintTag}</strong>, kế thừa nguyên vẹn bộ nhận diện và kiểm
                  soát Data Scope hiện tại.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
