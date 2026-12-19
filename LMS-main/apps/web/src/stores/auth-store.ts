'use client';

import { create } from 'zustand';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DATA_SCOPE_RANK,
  DataScope,
  DEFAULT_RBAC_MATRIX,
  LoginResponseDto,
  MeProfileDto,
  PermissionCode,
  ROLE_DEFAULT_ROUTE,
  ROLES,
  RoleCode,
} from '@lms/shared-types';
import { PermissionAlias, resolvePermissionCode } from '@/lib/navigation';

const SESSION_STORAGE_KEY = 'vbs_lms_auth_session_v1';
const MFA_CHALLENGE_STORAGE_KEY = 'vbs_lms_mfa_challenge_v1';

export interface PendingMfaChallenge {
  mfaChallengeToken: string;
  username: string;
  mfaMethod: 'TOTP' | 'EMAIL_OTP';
  maskedDestination?: string;
  createdAt: number;
}

/**
 * Snapshot phiên nhẹ lưu trên Web localStorage (chỉ giữ accessToken + metadata hiển thị).
 * Refresh Token tuyệt đối KHÔNG lưu ở localStorage — được Backend quản lý qua HttpOnly SameSite=Strict Cookie.
 */
interface PersistedSessionSnapshot {
  accessToken: string | null;
  activeRole: RoleCode | null;
  user: MeProfileDto | null;
}

interface AuthState {
  user: MeProfileDto | null;
  accessToken: string | null;
  activeRole: RoleCode | null;
  pendingMfa: PendingMfaChallenge | null;
  isHydrated: boolean;
  isInitializing: boolean;
  isSwitchingRole: boolean;

  hydrateAndRestoreSession: () => Promise<void>;
  setPendingMfa: (challenge: PendingMfaChallenge | null) => void;
  completeAuthFromResponse: (response: LoginResponseDto, preferredRole?: RoleCode) => Promise<MeProfileDto>;
  refreshMeProfile: (roleOverride?: RoleCode) => Promise<MeProfileDto | null>;
  updateUserLocal: (user: MeProfileDto) => void;
  switchActiveRole: (nextRole: RoleCode) => Promise<string>;
  logout: () => Promise<void>;
  clearAuthState: () => void;
  getPermissionScope: (permission: PermissionAlias) => DataScope;
  hasPermission: (permission: PermissionAlias) => boolean;
}

function readPersistedSession(): PersistedSessionSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSessionSnapshot> & {
      refreshToken?: unknown;
    };
    const sanitized: PersistedSessionSnapshot = {
      accessToken: parsed.accessToken ?? null,
      activeRole: parsed.activeRole ?? null,
      user: parsed.user ?? null,
    };
    // Dọn dẹp trường refreshToken legacy nếu phiên bản cũ từng ghi vào localStorage
    if ('refreshToken' in parsed) {
      writePersistedSession(sanitized);
    }
    return sanitized;
  } catch {
    return null;
  }
}

function writePersistedSession(snapshot: PersistedSessionSnapshot | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!snapshot || (!snapshot.accessToken && !snapshot.user)) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    const payload: PersistedSessionSnapshot = {
      accessToken: snapshot.accessToken,
      activeRole: snapshot.activeRole,
      user: snapshot.user,
    };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function readPersistedMfa(): PendingMfaChallenge | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(MFA_CHALLENGE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingMfaChallenge;
  } catch {
    return null;
  }
}

function writePersistedMfa(challenge: PendingMfaChallenge | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!challenge) {
      window.sessionStorage.removeItem(MFA_CHALLENGE_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(MFA_CHALLENGE_STORAGE_KEY, JSON.stringify(challenge));
  } catch {
    // Ignore storage errors
  }
}

function pickValidActiveRole(ownedRoles: RoleCode[], candidate?: RoleCode | null): RoleCode {
  if (candidate && ownedRoles.includes(candidate)) {
    return candidate;
  }
  // Ưu tiên vai trò chính của tài khoản theo thứ tự danh sách roles từ Backend
  if (ownedRoles.length > 0) {
    return ownedRoles[0];
  }
  return 'HV';
}

export function sortOwnedRoles(roles: readonly RoleCode[]): RoleCode[] {
  const order: Record<RoleCode, number> = {
    HV: 1,
    GV: 2,
    CBQL: 3,
    AD: 4,
    LD: 5,
  };
  return Array.from(new Set(roles))
    .filter((r): r is RoleCode => (ROLES as readonly string[]).includes(r))
    .sort((a, b) => order[a] - order[b]);
}

let sessionRestorePromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  activeRole: null,
  pendingMfa: null,
  isHydrated: false,
  isInitializing: true,
  isSwitchingRole: false,

  hydrateAndRestoreSession: async () => {
    if (sessionRestorePromise) {
      return sessionRestorePromise;
    }
    sessionRestorePromise = (async () => {
      try {
        const persistedMfa = readPersistedMfa();
        const persisted = readPersistedSession();

        // Cấu hình callback cho singleton apiClient để mọi request luôn tự động gửi kèm
        // Authorization Bearer + X-Active-Role; refresh dựa trên HttpOnly cookie (credentials: 'include')
        apiClient.configureAuthCallbacks({
          getAuthContext: () => {
            const state = get();
            return {
              accessToken: state.accessToken,
              activeRole: state.activeRole,
            };
          },
          onTokensRefreshed: ({ accessToken }) => {
            const current = get();
            set({ accessToken });
            writePersistedSession({
              accessToken,
              activeRole: current.activeRole,
              user: current.user,
            });
          },
          onSessionExpired: () => {
            get().clearAuthState();
          },
        });

        if (persistedMfa) {
          set({ pendingMfa: persistedMfa });
        }

        if (!persisted?.accessToken) {
          set({ isHydrated: true, isInitializing: false });
          return;
        }

        const initialRole = persisted.user
          ? pickValidActiveRole(persisted.user.roles, persisted.activeRole ?? persisted.user.activeRole)
          : persisted.activeRole;

        apiClient.setAccessToken(persisted.accessToken);
        apiClient.setActiveRole(initialRole ?? null);

        set({
          accessToken: persisted.accessToken,
          activeRole: initialRole ?? null,
          user: persisted.user,
        });

        // Kiểm chứng lại phiên sống với GET /api/v1/me
        try {
          const meRes = await apiClient.me.get();
          const meUser = meRes.data;
          const resolvedRole = pickValidActiveRole(meUser.roles, initialRole ?? meUser.activeRole);
          apiClient.setActiveRole(resolvedRole);
          const updatedUser: MeProfileDto = {
            ...meUser,
            activeRole: resolvedRole,
          };
          set({
            user: updatedUser,
            activeRole: resolvedRole,
            isHydrated: true,
            isInitializing: false,
          });
          writePersistedSession({
            accessToken: get().accessToken,
            activeRole: resolvedRole,
            user: updatedUser,
          });
        } catch (err) {
          // Nếu lỗi 401/403 xác thực thì xóa phiên cũ; nếu lỗi mạng tạm thời vẫn cho clear an toàn
          if (isLmsApiError(err) && (err.status === 401 || err.status === 403)) {
            get().clearAuthState();
          } else {
            get().clearAuthState();
          }
          set({ isHydrated: true, isInitializing: false });
        }
      } finally {
        sessionRestorePromise = null;
      }
    })();

    return sessionRestorePromise;
  },

  setPendingMfa: (challenge) => {
    writePersistedMfa(challenge);
    set({ pendingMfa: challenge });
  },

  completeAuthFromResponse: async (response, preferredRole) => {
    const accessToken = response.accessToken ?? null;

    if (!accessToken) {
      throw new Error('Phản hồi xác thực không chứa Access Token hợp lệ.');
    }

    const preliminaryRoles = response.user?.roles ?? [];
    const preliminaryRole =
      preliminaryRoles.length > 0
        ? pickValidActiveRole(preliminaryRoles, preferredRole ?? response.user?.activeRole)
        : preferredRole ?? null;

    apiClient.setAccessToken(accessToken);
    if (preliminaryRole) {
      apiClient.setActiveRole(preliminaryRole);
    }

    set({
      accessToken,
      activeRole: preliminaryRole,
    });

    // Luôn đồng bộ hồ sơ đầy đủ từ GET /api/v1/me với X-Active-Role chuẩn
    let fullProfile: MeProfileDto;
    try {
      const meRes = await apiClient.me.get();
      fullProfile = meRes.data;
    } catch {
      if (!response.user) {
        throw new Error('Không thể tải hồ sơ người dùng sau khi đăng nhập.');
      }
      fullProfile = response.user;
    }

    const finalRole = pickValidActiveRole(
      fullProfile.roles,
      preferredRole ?? preliminaryRole ?? fullProfile.activeRole
    );

    if (finalRole !== fullProfile.activeRole) {
      apiClient.setActiveRole(finalRole);
      try {
        const syncedMe = await apiClient.me.get();
        fullProfile = syncedMe.data;
      } catch {
        fullProfile = {
          ...fullProfile,
          activeRole: finalRole,
          effectivePermissions: { ...DEFAULT_RBAC_MATRIX[finalRole] },
        };
      }
    }

    apiClient.setActiveRole(finalRole);
    const normalizedUser: MeProfileDto = {
      ...fullProfile,
      activeRole: finalRole,
    };

    writePersistedMfa(null);
    writePersistedSession({
      accessToken: get().accessToken ?? accessToken,
      activeRole: finalRole,
      user: normalizedUser,
    });

    set({
      user: normalizedUser,
      activeRole: finalRole,
      pendingMfa: null,
      isHydrated: true,
      isInitializing: false,
    });

    return normalizedUser;
  },

  refreshMeProfile: async (roleOverride) => {
    const current = get();
    if (!current.accessToken) return null;
    const roleToUse = roleOverride ?? current.activeRole;
    if (roleToUse) {
      apiClient.setActiveRole(roleToUse);
    }
    const res = await apiClient.me.get();
    const validRole = pickValidActiveRole(res.data.roles, roleToUse ?? res.data.activeRole);
    const updatedUser: MeProfileDto = {
      ...res.data,
      activeRole: validRole,
    };
    apiClient.setActiveRole(validRole);
    set({
      user: updatedUser,
      activeRole: validRole,
    });
    writePersistedSession({
      accessToken: get().accessToken,
      activeRole: validRole,
      user: updatedUser,
    });
    return updatedUser;
  },

  updateUserLocal: (updatedUser) => {
    const current = get();
    const validRole = pickValidActiveRole(updatedUser.roles, current.activeRole ?? updatedUser.activeRole);
    const nextUser: MeProfileDto = { ...updatedUser, activeRole: validRole };
    set({ user: nextUser, activeRole: validRole });
    writePersistedSession({
      accessToken: current.accessToken,
      activeRole: validRole,
      user: nextUser,
    });
  },

  switchActiveRole: async (nextRole) => {
    const current = get();
    if (!current.user || !current.user.roles.includes(nextRole)) {
      throw new Error('Tài khoản hiện tại không sở hữu vai trò này.');
    }

    apiClient.setActiveRole(nextRole);

    // Cập nhật tức thời UI (Optimistic) với ma trận quyền của vai trò mới
    const optimisticUser: MeProfileDto = {
      ...current.user,
      activeRole: nextRole,
      effectivePermissions: { ...DEFAULT_RBAC_MATRIX[nextRole] },
    };

    set({
      activeRole: nextRole,
      user: optimisticUser,
      isSwitchingRole: true,
    });

    writePersistedSession({
      accessToken: current.accessToken,
      activeRole: nextRole,
      user: optimisticUser,
    });

    try {
      const meRes = await apiClient.me.get();
      const syncedUser: MeProfileDto = {
        ...meRes.data,
        activeRole: nextRole,
      };
      set({
        user: syncedUser,
        activeRole: nextRole,
        isSwitchingRole: false,
      });
      writePersistedSession({
        accessToken: get().accessToken,
        activeRole: nextRole,
        user: syncedUser,
      });
    } catch {
      set({ isSwitchingRole: false });
    }

    return ROLE_DEFAULT_ROUTE[nextRole];
  },

  logout: async () => {
    try {
      if (get().accessToken) {
        await apiClient.auth.logout();
      }
    } catch {
      // Vẫn dọn sạch phiên cục bộ ngay cả khi mất kết nối API
    } finally {
      get().clearAuthState();
    }
  },

  clearAuthState: () => {
    apiClient.clearSession();
    writePersistedSession(null);
    writePersistedMfa(null);
    set({
      user: null,
      accessToken: null,
      activeRole: null,
      pendingMfa: null,
      isHydrated: true,
      isInitializing: false,
      isSwitchingRole: false,
    });
  },

  getPermissionScope: (permission) => {
    const code: PermissionCode = resolvePermissionCode(permission);
    const { user, activeRole } = get();
    const role = activeRole ?? user?.activeRole;
    if (!role) return 'NONE';

    // Nếu Backend trả về effectivePermissions đúng theo activeRole hiện tại thì ưu tiên tuyệt đối
    // Đặc biệt: đảm bảo khi chuyển sang GV thuần túy trên tài khoản kiêm nhiệm CBQL+GV,
    // nếu Backend gộp quyền các vai trò thì các quyền cbqlOnly (CERT_COMPLETION, PLAN_BUDGET) vẫn tôn trọng vai trò đang chọn!
    if (user?.effectivePermissions && user.activeRole === role) {
      if (
        role === 'GV' &&
        (code === 'CERT_COMPLETION' || code === 'PLAN_BUDGET') &&
        user.roles.includes('CBQL') &&
        DEFAULT_RBAC_MATRIX.GV[code] === 'NONE' &&
        user.effectivePermissions[code] === DEFAULT_RBAC_MATRIX.CBQL[code]
      ) {
        // Nếu Backend gộp union các roles thay vì lọc theo X-Active-Role, vẫn đảm bảo không gian GV thuần túy ẩn menu CBQL
        return 'NONE';
      }
      return user.effectivePermissions[code] ?? DEFAULT_RBAC_MATRIX[role][code] ?? 'NONE';
    }

    return DEFAULT_RBAC_MATRIX[role]?.[code] ?? 'NONE';
  },

  hasPermission: (permission) => {
    const scope = get().getPermissionScope(permission);
    return DATA_SCOPE_RANK[scope] > 0;
  },
}));
