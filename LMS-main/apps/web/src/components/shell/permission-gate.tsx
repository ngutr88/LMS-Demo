'use client';

import React from 'react';
import { DATA_SCOPE_RANK, DataScope, RoleCode } from '@lms/shared-types';
import { PermissionAlias } from '@/lib/navigation';
import { useAuthStore } from '@/stores/auth-store';

export interface PermissionGateProps {
  /** Mã quyền chức năng cần kiểm tra (ví dụ: 'PLAN_BUDGET', 'CERT_COMPLETION', 'PLAN_VIEW') */
  permission?: PermissionAlias;
  /** Danh sách vai trò cho phép trực tiếp (tùy chọn bổ sung) */
  allowedRoles?: readonly RoleCode[];
  /** Ngưỡng phạm vi dữ liệu tối thiểu yêu cầu (mặc định: bất kỳ scope > NONE) */
  minScope?: Exclude<DataScope, 'NONE'>;
  /** Nội dung hiển thị thay thế khi không đủ quyền (mặc định: ẩn hoàn toàn null) */
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Component kiểm soát hiển thị giao diện theo quyền RBAC & vai trò đang chọn (activeRole).
 * Đặc biệt: Ẩn hoàn toàn các mục quản lý của CBQL (Kế hoạch năm, Chi phí đào tạo,
 * Xét hoàn thành, Quản lý chứng chỉ, Khung năng lực) khi người dùng đang ở vai trò GV thuần túy.
 */
export function PermissionGate({
  permission,
  allowedRoles,
  minScope,
  fallback = null,
  children,
}: PermissionGateProps) {
  const activeRole = useAuthStore((s) => s.activeRole);
  // Subscribe to user profile updates
  useAuthStore((s) => s.user);
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  if (!activeRole) {
    return <>{fallback}</>;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(activeRole)) {
    return <>{fallback}</>;
  }

  if (permission) {
    const scope = getPermissionScope(permission);
    const requiredRank = minScope ? DATA_SCOPE_RANK[minScope] : 1;
    if (DATA_SCOPE_RANK[scope] < requiredRank) {
      return <>{fallback}</>;
    }
  }

  return <>{children}</>;
}
