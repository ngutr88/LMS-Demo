'use client';

import { useAuthStore } from '@/stores/auth-store';
import { PermissionAlias } from '@/lib/navigation';
import { DataScope, RoleCode } from '@lms/shared-types';

export function usePermission(permission: PermissionAlias): {
  allowed: boolean;
  scope: DataScope;
  activeRole: RoleCode | null;
} {
  const activeRole = useAuthStore((s) => s.activeRole);
  // Subscribe to user so effectivePermissions changes trigger re-render
  useAuthStore((s) => s.user);
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  return {
    allowed: hasPermission(permission),
    scope: getPermissionScope(permission),
    activeRole,
  };
}
