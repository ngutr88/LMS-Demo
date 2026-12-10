import {
  ApiErrorCode,
  ApiErrorResponse,
  ApiSuccessResponse,
  AuditLogDto,
  AuditLogQueryParams,
  CatalogItemDto,
  CatalogType,
  ChangePasswordDto,
  CreateUserDto,
  HealthStatusDto,
  HrSyncResultDto,
  ImportUsersRequestDto,
  ImportUsersResultDto,
  LoginRequestDto,
  LoginResponseDto,
  MeProfileDto,
  MfaVerifyDto,
  OrganizationTreeNodeDto,
  RbacMatrixDto,
  RoleCode,
  SsoCallbackDto,
  SsoInitiateResponseDto,
  SystemSettingsDto,
  UpdateProfileDto,
  UpdateRbacMatrixDto,
  UpdateSystemSettingsDto,
  UpdateUserDto,
  UpsertCatalogItemDto,
  UserDto,
  UserListQueryParams,
} from '@lms/shared-types';

export type ClientPlatform = 'web' | 'mobile-ios' | 'mobile-android';

export class LmsApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode | string;
  public readonly details?: Record<string, unknown>;
  public readonly traceId?: string;

  constructor(params: {
    status: number;
    code: ApiErrorCode | string;
    message: string;
    details?: Record<string, unknown>;
    traceId?: string;
  }) {
    super(params.message);
    this.name = 'LmsApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.traceId = params.traceId;
    Object.setPrototypeOf(this, LmsApiError.prototype);
  }
}

export function isLmsApiError(err: unknown): err is LmsApiError {
  return err instanceof LmsApiError;
}

export interface ApiClientAuthContext {
  accessToken?: string | null;
  refreshToken?: string | null;
  activeRole?: RoleCode | null;
}

export interface LmsApiClientOptions {
  baseUrl?: string;
  clientPlatform?: ClientPlatform;
  getAuthContext?: () => ApiClientAuthContext;
  onTokensRefreshed?: (tokens: { accessToken: string; refreshToken?: string }) => void;
  onSessionExpired?: (error: LmsApiError) => void;
  fetchImpl?: typeof fetch;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
  activeRoleOverride?: RoleCode;
  signal?: AbortSignal;
}

function resolveDefaultBaseUrl(): string {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_API_URL) {
    // In the browser, prefer relative '/api/v1' via Next.js rewrites when on localhost/intranet
    // unless NEXT_PUBLIC_API_URL is explicitly needed on SSR.
    if (typeof window !== 'undefined') {
      return '/api/v1';
    }
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return '/api/v1';
  }
  return 'http://127.0.0.1:4000/api/v1';
}

function buildQueryString(
  query?: Record<string, string | number | boolean | null | undefined>
): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== null && val !== '') {
      params.append(key, String(val));
    }
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

export class LmsApiClient {
  private baseUrl: string;
  private clientPlatform: ClientPlatform;
  private internalAccessToken: string | null = null;
  private internalRefreshToken: string | null = null;
  private internalActiveRole: RoleCode | null = null;
  private getAuthContextFn?: () => ApiClientAuthContext;
  private onTokensRefreshedFn?: (tokens: { accessToken: string; refreshToken?: string }) => void;
  private onSessionExpiredFn?: (error: LmsApiError) => void;
  private fetchFn: typeof fetch;
  private refreshInFlight: Promise<string | null> | null = null;

  public readonly auth: {
    initiateSso: (params?: { redirectUri?: string }) => Promise<ApiSuccessResponse<SsoInitiateResponseDto>>;
    ssoCallback: (payload: SsoCallbackDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    login: (payload: LoginRequestDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    verifyMfa: (payload: MfaVerifyDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    refresh: (payload?: { refreshToken?: string }) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    logout: () => Promise<ApiSuccessResponse<{ loggedOut: boolean }>>;
  };

  public readonly me: {
    get: () => Promise<ApiSuccessResponse<MeProfileDto>>;
    updateProfile: (payload: UpdateProfileDto) => Promise<ApiSuccessResponse<MeProfileDto>>;
    changePassword: (
      payload: ChangePasswordDto
    ) => Promise<ApiSuccessResponse<{ changed: boolean; message?: string }>>;
  };

  public readonly admin: {
    listUsers: (params?: UserListQueryParams) => Promise<ApiSuccessResponse<UserDto[]>>;
    createUser: (payload: CreateUserDto) => Promise<ApiSuccessResponse<UserDto>>;
    updateUser: (id: string, payload: UpdateUserDto) => Promise<ApiSuccessResponse<UserDto>>;
    importUsers: (
      payload: ImportUsersRequestDto | FormData
    ) => Promise<ApiSuccessResponse<ImportUsersResultDto>>;
    triggerHrSync: () => Promise<ApiSuccessResponse<HrSyncResultDto>>;
    getOrganizationsTree: () => Promise<ApiSuccessResponse<OrganizationTreeNodeDto[]>>;
    listCatalogs: (
      type: CatalogType,
      params?: { search?: string }
    ) => Promise<ApiSuccessResponse<CatalogItemDto[]>>;
    upsertCatalog: (
      type: CatalogType,
      payload: UpsertCatalogItemDto
    ) => Promise<ApiSuccessResponse<CatalogItemDto>>;
    getRbacMatrix: () => Promise<ApiSuccessResponse<RbacMatrixDto>>;
    updateRbacMatrix: (payload: UpdateRbacMatrixDto) => Promise<ApiSuccessResponse<RbacMatrixDto>>;
    getSettings: () => Promise<ApiSuccessResponse<SystemSettingsDto>>;
    updateSettings: (
      payload: UpdateSystemSettingsDto
    ) => Promise<ApiSuccessResponse<SystemSettingsDto>>;
    listAuditLogs: (params?: AuditLogQueryParams) => Promise<ApiSuccessResponse<AuditLogDto[]>>;
    exportAuditLogs: (params?: AuditLogQueryParams) => Promise<string>;
  };

  public readonly health: {
    check: () => Promise<ApiSuccessResponse<HealthStatusDto>>;
  };

  constructor(options: LmsApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? resolveDefaultBaseUrl()).replace(/\/+$/, '');
    this.clientPlatform = options.clientPlatform ?? 'web';
    this.getAuthContextFn = options.getAuthContext;
    this.onTokensRefreshedFn = options.onTokensRefreshed;
    this.onSessionExpiredFn = options.onSessionExpired;
    this.fetchFn = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

    this.auth = {
      initiateSso: (params) =>
        this.get<SsoInitiateResponseDto>('/auth/sso/initiate', {
          query: params,
          skipAuthRefresh: true,
        }),
      ssoCallback: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/sso/callback', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      login: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/login', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      verifyMfa: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/mfa/verify', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      refresh: async (payload) => {
        const current = this.resolveAuthContext();
        const body = payload ?? (current.refreshToken ? { refreshToken: current.refreshToken } : {});
        const res = await this.post<LoginResponseDto>('/auth/refresh', body, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      logout: async () => {
        try {
          return await this.post<{ loggedOut: boolean }>(
            '/auth/logout',
            {},
            { skipAuthRefresh: true }
          );
        } finally {
          this.clearSession();
        }
      },
    };

    this.me = {
      get: () => this.get<MeProfileDto>('/me'),
      updateProfile: (payload) => this.patch<MeProfileDto>('/me/profile', payload),
      changePassword: (payload) =>
        this.post<{ changed: boolean; message?: string }>('/me/change-password', payload),
    };

    this.admin = {
      listUsers: (params) =>
        this.get<UserDto[]>('/admin/users', {
          query: params as Record<string, string | number | boolean | undefined>,
        }),
      createUser: (payload) => this.post<UserDto>('/admin/users', payload),
      updateUser: (id, payload) =>
        this.patch<UserDto>(`/admin/users/${encodeURIComponent(id)}`, payload),
      importUsers: (payload) => this.post<ImportUsersResultDto>('/admin/users/import', payload),
      triggerHrSync: () => this.post<HrSyncResultDto>('/admin/hr-sync/trigger', {}),
      getOrganizationsTree: () =>
        this.get<OrganizationTreeNodeDto[]>('/admin/organizations/tree'),
      listCatalogs: (type, params) =>
        this.get<CatalogItemDto[]>(`/admin/catalogs/${encodeURIComponent(type)}`, {
          query: params,
        }),
      upsertCatalog: (type, payload) =>
        this.post<CatalogItemDto>(`/admin/catalogs/${encodeURIComponent(type)}`, payload),
      getRbacMatrix: () => this.get<RbacMatrixDto>('/admin/rbac/matrix'),
      updateRbacMatrix: (payload) => this.put<RbacMatrixDto>('/admin/rbac/matrix', payload),
      getSettings: () => this.get<SystemSettingsDto>('/admin/settings'),
      updateSettings: (payload) => this.put<SystemSettingsDto>('/admin/settings', payload),
      listAuditLogs: (params) =>
        this.get<AuditLogDto[]>('/admin/audit-logs', {
          query: params as Record<string, string | number | boolean | undefined>,
        }),
      exportAuditLogs: (params) =>
        this.requestText('/admin/audit-logs/export', {
          method: 'GET',
          query: params as Record<string, string | number | boolean | undefined>,
        }),
    };

    this.health = {
      check: () => this.get<HealthStatusDto>('/health', { skipAuthRefresh: true }),
    };
  }

  public setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setAccessToken(accessToken: string | null, refreshToken?: string | null): void {
    this.internalAccessToken = accessToken;
    if (refreshToken !== undefined) {
      this.internalRefreshToken = refreshToken;
    }
  }

  public getAccessToken(): string | null {
    return this.resolveAuthContext().accessToken ?? null;
  }

  public setActiveRole(role: RoleCode | null): void {
    this.internalActiveRole = role;
  }

  public getActiveRole(): RoleCode | null {
    return this.resolveAuthContext().activeRole ?? null;
  }

  public clearSession(): void {
    this.internalAccessToken = null;
    this.internalRefreshToken = null;
    this.internalActiveRole = null;
  }

  public configureAuthCallbacks(callbacks: {
    getAuthContext?: () => ApiClientAuthContext;
    onTokensRefreshed?: (tokens: { accessToken: string; refreshToken?: string }) => void;
    onSessionExpired?: (error: LmsApiError) => void;
  }): void {
    if (callbacks.getAuthContext) this.getAuthContextFn = callbacks.getAuthContext;
    if (callbacks.onTokensRefreshed) this.onTokensRefreshedFn = callbacks.onTokensRefreshed;
    if (callbacks.onSessionExpired) this.onSessionExpiredFn = callbacks.onSessionExpired;
  }

  private resolveAuthContext(): ApiClientAuthContext {
    const external = this.getAuthContextFn?.();
    return {
      accessToken: external?.accessToken ?? this.internalAccessToken,
      refreshToken: external?.refreshToken ?? this.internalRefreshToken,
      activeRole: external?.activeRole ?? this.internalActiveRole,
    };
  }

  private applyAuthResponse(data?: LoginResponseDto): void {
    if (!data) return;
    if (data.accessToken) {
      this.internalAccessToken = data.accessToken;
    }
    if (data.refreshToken) {
      this.internalRefreshToken = data.refreshToken;
    }
    if (data.user?.activeRole) {
      this.internalActiveRole = data.user.activeRole;
    } else if (data.user?.roles?.length && !this.internalActiveRole) {
      this.internalActiveRole = data.user.roles[0];
    }
  }

  private buildHeaders(options: ApiRequestOptions, isFormData: boolean): Record<string, string> {
    const ctx = this.resolveAuthContext();
    const headers: Record<string, string> = {
      'X-Client-Platform': this.clientPlatform,
      Accept: 'application/json',
      ...options.headers,
    };
    if (!isFormData && options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (ctx.accessToken) {
      headers.Authorization = `Bearer ${ctx.accessToken}`;
    }
    const role = options.activeRoleOverride ?? ctx.activeRole;
    if (role) {
      headers['X-Active-Role'] = role;
    }
    return headers;
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean | null | undefined>
  ): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${normalizedPath}${buildQueryString(query)}`;
  }

  private async tryRefreshAccessToken(): Promise<string | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }
    this.refreshInFlight = (async () => {
      try {
        const res = await this.auth.refresh();
        const newToken = res.data?.accessToken ?? null;
        if (newToken) {
          this.internalAccessToken = newToken;
          if (res.data?.refreshToken) {
            this.internalRefreshToken = res.data.refreshToken;
          }
          this.onTokensRefreshedFn?.({
            accessToken: newToken,
            refreshToken: res.data?.refreshToken,
          });
        }
        return newToken;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  private async parseErrorFromResponse(response: Response): Promise<LmsApiError> {
    let parsed: Partial<ApiErrorResponse> | null = null;
    try {
      parsed = (await response.json()) as Partial<ApiErrorResponse>;
    } catch {
      // Non-JSON error body
    }
    const errObj = parsed?.error;
    return new LmsApiError({
      status: response.status,
      code: errObj?.code ?? `HTTP_${response.status}`,
      message:
        errObj?.message ??
        (response.status === 401
          ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'
          : response.status === 403
            ? 'Bạn không có quyền truy cập dữ liệu này.'
            : `Yêu cầu thất bại (Mã HTTP ${response.status}).`),
      details: errObj?.details,
      traceId: errObj?.traceId,
    });
  }

  public async request<T>(
    path: string,
    options: ApiRequestOptions = {},
    isRetry = false
  ): Promise<ApiSuccessResponse<T>> {
    const method = options.method ?? 'GET';
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers = this.buildHeaders(options, isFormData);
    const url = this.buildUrl(path, options.query);

    const response = await this.fetchFn(url, {
      method,
      headers,
      credentials: 'include',
      body:
        options.body === undefined
          ? undefined
          : isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
    });

    if (!response.ok) {
      const apiError = await this.parseErrorFromResponse(response);
      if (
        !isRetry &&
        !options.skipAuthRefresh &&
        response.status === 401 &&
        apiError.code === 'AUTH_TOKEN_EXPIRED'
      ) {
        const refreshedToken = await this.tryRefreshAccessToken();
        if (refreshedToken) {
          return this.request<T>(path, options, true);
        }
        this.clearSession();
        this.onSessionExpiredFn?.(apiError);
      }
      throw apiError;
    }

    const payload = (await response.json()) as ApiSuccessResponse<T> | T;
    if (
      payload &&
      typeof payload === 'object' &&
      'success' in (payload as Record<string, unknown>)
    ) {
      return payload as ApiSuccessResponse<T>;
    }
    return {
      success: true,
      data: payload as T,
    };
  }

  public async requestText(
    path: string,
    options: ApiRequestOptions = {},
    isRetry = false
  ): Promise<string> {
    const method = options.method ?? 'GET';
    const headers = this.buildHeaders(
      {
        ...options,
        headers: {
          Accept: 'text/csv, text/plain, */*',
          ...options.headers,
        },
      },
      false
    );
    const url = this.buildUrl(path, options.query);

    const response = await this.fetchFn(url, {
      method,
      headers,
      credentials: 'include',
      signal: options.signal,
    });

    if (!response.ok) {
      const apiError = await this.parseErrorFromResponse(response);
      if (
        !isRetry &&
        !options.skipAuthRefresh &&
        response.status === 401 &&
        apiError.code === 'AUTH_TOKEN_EXPIRED'
      ) {
        const refreshedToken = await this.tryRefreshAccessToken();
        if (refreshedToken) {
          return this.requestText(path, options, true);
        }
        this.clearSession();
        this.onSessionExpiredFn?.(apiError);
      }
      throw apiError;
    }

    return response.text();
  }

  public get<T>(
    path: string,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  public post<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  public put<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  public patch<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  public delete<T>(
    path: string,
    options: Omit<ApiRequestOptions, 'method'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export function createApiClient(options?: LmsApiClientOptions): LmsApiClient {
  return new LmsApiClient(options);
}

export const apiClient = new LmsApiClient();
