import * as crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ChangePasswordDto,
  HR_SYNCED_READONLY_FIELDS,
  LoginRequestDto,
  LoginResponseDto,
  MeProfileDto,
  MfaVerifyDto,
  normalizeMaterializedPath,
  RoleCode,
  SsoCallbackDto,
  SsoInitiateResponseDto,
  UpdateProfileDto,
  UpdateProfileSchema,
} from '@lms/shared-types';
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  hashPassword,
  verifyPassword,
  verifyTotpCode,
} from '../../common/crypto.util';
import { AppException } from '../../common/exceptions/app.exception';
import { LmsStoreService } from '../../storage/lms-store.service';
import { SEED_DEFAULT_TOTP_SECRET, StoredUserRecord } from '../../storage/seed-data';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import { AdAuthProvider, AUTH_PROVIDER_TOKEN } from './providers/auth-provider.interface';

export interface RequestMeta {
  ipAddress: string;
  userAgent: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly store: LmsStoreService,
    private readonly jwtService: JwtService,
    private readonly auditLogService: AuditLogService,
    @Inject(AUTH_PROVIDER_TOKEN) private readonly adAuthProvider: AdAuthProvider,
  ) {}

  private get accessSecret(): string {
    return (
      process.env.JWT_ACCESS_SECRET ||
      'vbs_tkv_attt_level2_jwt_access_secret_change_in_prod'
    );
  }

  private hashOpaqueToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
  }

  private maskDestination(emailOrUsername: string): string {
    const idx = emailOrUsername.indexOf('@');
    if (idx <= 1) {
      return `Authenticator TOTP (${emailOrUsername.slice(0, 2)}***)`;
    }
    const local = emailOrUsername.slice(0, idx);
    const domain = emailOrUsername.slice(idx);
    const visible = local.slice(0, Math.min(2, local.length));
    return `Authenticator TOTP / ${visible}***${domain}`;
  }

  private buildUserActor(user: StoredUserRecord, meta: RequestMeta): AuditActorContext {
    const org = this.store.getOrganizationById(user.orgId);
    return {
      actorId: user.id,
      actorUsername: user.username,
      actorFullName: user.fullName,
      actorOrgId: user.orgId,
      actorOrgName: org?.name ?? null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    };
  }

  private async issueSessionForUser(
    user: StoredUserRecord,
    meta: RequestMeta,
    preferredRole?: RoleCode,
  ): Promise<{ response: LoginResponseDto; rawRefreshToken: string }> {
    const org = this.store.getOrganizationById(user.orgId);
    const orgPath = normalizeMaterializedPath(org?.materializedPath ?? '/TKV/');
    const roles = user.roleAssignments.map((r) => r.role);
    const activeRole =
      preferredRole && roles.includes(preferredRole) ? preferredRole : roles[0] ?? 'HV';

    const settings = this.store.getSettings();
    const accessTtlMinutes = settings.authPolicy?.accessTokenTtlMinutes ?? 15;
    const expiresInSeconds = accessTtlMinutes * 60;

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        username: user.username,
        orgId: user.orgId,
        orgPath,
        roles,
        activeRole,
        purpose: 'ACCESS',
      },
      {
        secret: this.accessSecret,
        expiresIn: `${accessTtlMinutes}m`,
      },
    );

    const rawRefreshToken = `vbs_rt_${crypto.randomBytes(36).toString('hex')}`;
    const refreshId = crypto.randomUUID();
    const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

    this.store.saveRefreshToken({
      id: refreshId,
      tokenHash: this.hashOpaqueToken(rawRefreshToken),
      userId: user.id,
      activeRole,
      expiresAt: refreshExpiresAt,
      revokedAt: null,
      replacedByTokenId: null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      createdAt: new Date().toISOString(),
    });

    const nowIso = new Date().toISOString();
    user.lastLoginAt = nowIso;
    user.failedLoginCount = 0;
    user.lockedUntil = null;

    const profile = this.store.toMeProfileDto(user, activeRole);

    return {
      rawRefreshToken,
      response: {
        mfaRequired: false,
        accessToken,
        refreshToken: rawRefreshToken,
        expiresIn: expiresInSeconds,
        user: profile,
      },
    };
  }

  public async initiateSso(redirectUri?: string): Promise<SsoInitiateResponseDto> {
    return this.adAuthProvider.initiateSso(redirectUri);
  }

  public async handleSsoCallback(
    payload: SsoCallbackDto,
    meta: RequestMeta,
  ): Promise<{ response: LoginResponseDto; rawRefreshToken: string }> {
    try {
      const user = await this.adAuthProvider.authenticateSsoCallback(payload);
      const issued = await this.issueSessionForUser(user, meta);

      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN',
        targetType: 'SSO_SESSION',
        targetId: user.id,
        targetLabel: `Đăng nhập SSO qua AD-Domain TKV thành công (${this.adAuthProvider.driverName})`,
        changesDiff: {
          summary: 'Xác thực một lần (SSO) qua miền nội bộ TKV thành công.',
          after: {
            driver: this.adAuthProvider.driverName,
            activeRole: issued.response.user?.activeRole,
          },
        },
        outcome: 'SUCCESS',
      });

      return issued;
    } catch (err: unknown) {
      await this.auditLogService.append({
        actorId: null,
        actorUsername: payload.username || 'sso-unknown',
        actorFullName: null,
        actorOrgId: null,
        actorOrgName: null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'SSO_SESSION',
        targetId: payload.username || 'sso-callback',
        targetLabel: 'Đăng nhập SSO AD-Domain thất bại',
        changesDiff: {
          summary: err instanceof Error ? err.message : 'Xác thực SSO thất bại',
        },
        outcome: 'FAILURE',
      });
      throw err;
    }
  }

  public async loginLocal(
    payload: LoginRequestDto,
    meta: RequestMeta,
  ): Promise<{ response: LoginResponseDto; rawRefreshToken?: string }> {
    const user = this.store.findUserRecordByIdentifier(payload.username);
    if (!user) {
      await this.auditLogService.append({
        actorId: null,
        actorUsername: payload.username,
        actorFullName: null,
        actorOrgId: null,
        actorOrgName: null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'USER_ACCOUNT',
        targetId: payload.username,
        targetLabel: `Đăng nhập thất bại — Không tìm thấy tài khoản '${payload.username}'`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_INVALID_CREDENTIALS');
    }

    if (user.status === 'INACTIVE') {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'USER_ACCOUNT',
        targetId: user.id,
        targetLabel: `Từ chối đăng nhập tài khoản ngừng hoạt động '${user.username}'`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_ACCOUNT_INACTIVE');
    }

    const settings = this.store.getSettings();
    const lockoutThreshold =
      settings.authPolicy?.lockoutThreshold ?? Number(process.env.AUTH_LOCKOUT_THRESHOLD || 5);
    const lockoutMinutes =
      settings.authPolicy?.lockoutDurationMinutes ??
      Number(process.env.AUTH_LOCKOUT_DURATION_MINUTES || 15);

    const nowMs = Date.now();
    if (user.lockedUntil) {
      const lockExpiresMs = new Date(user.lockedUntil).getTime();
      if (lockExpiresMs > nowMs) {
        await this.auditLogService.append({
          ...this.buildUserActor(user, meta),
          category: 'AUTH',
          action: 'LOGIN_FAILED',
          targetType: 'USER_ACCOUNT',
          targetId: user.id,
          targetLabel: `Từ chối đăng nhập — Tài khoản '${user.username}' đang bị tạm khóa đến ${user.lockedUntil}`,
          changesDiff: {
            summary: 'Tài khoản đang trong thời gian khóa tạm thời ATTT Cấp độ 2.',
            after: { lockedUntil: user.lockedUntil, failedLoginCount: user.failedLoginCount },
          },
          outcome: 'FAILURE',
        });
        throw new AppException('AUTH_ACCOUNT_LOCKED', undefined, {
          lockedUntil: user.lockedUntil,
          failedAttempts: user.failedLoginCount,
        });
      }
      // Đã hết thời gian khóa 15 phút -> tự động mở khóa
      user.lockedUntil = null;
      user.failedLoginCount = 0;
      if (user.status === 'LOCKED') {
        user.status = 'ACTIVE';
      }
    } else if (user.status === 'LOCKED') {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'USER_ACCOUNT',
        targetId: user.id,
        targetLabel: `Từ chối đăng nhập — Tài khoản '${user.username}' đang bị Quản trị viên khóa`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_ACCOUNT_LOCKED');
    }

    if (user.authSource === 'AD_DOMAIN') {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'USER_ACCOUNT',
        targetId: user.id,
        targetLabel: `Tài khoản AD-Domain '${user.username}' gọi nhầm luồng mật khẩu cục bộ`,
        outcome: 'FAILURE',
      });
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        'Tài khoản thuộc miền nội bộ TKV. Vui lòng bấm nút "Đăng nhập SSO qua AD-Domain".',
      );
    }

    const passwordOk = await verifyPassword(payload.password, user.passwordHash);
    if (!passwordOk) {
      const prevFailures = user.failedLoginCount;
      user.failedLoginCount = prevFailures + 1;
      user.updatedAt = new Date().toISOString();

      if (user.failedLoginCount >= lockoutThreshold) {
        const lockedUntil = new Date(nowMs + lockoutMinutes * 60_000).toISOString();
        user.lockedUntil = lockedUntil;
        user.status = 'LOCKED';

        await this.auditLogService.append({
          ...this.buildUserActor(user, meta),
          category: 'AUTH',
          action: 'LOGIN_FAILED',
          targetType: 'USER_ACCOUNT',
          targetId: user.id,
          targetLabel: `Tự động khóa tài khoản '${user.username}' ${lockoutMinutes} phút do nhập sai mật khẩu ${user.failedLoginCount} lần liên tiếp`,
          changesDiff: {
            summary: `Vượt ngưỡng đăng nhập sai (${user.failedLoginCount}/${lockoutThreshold}) theo quy định ATTT Cấp độ 2.`,
            before: { status: 'ACTIVE', failedLoginCount: prevFailures, lockedUntil: null },
            after: { status: 'LOCKED', failedLoginCount: user.failedLoginCount, lockedUntil },
          },
          outcome: 'FAILURE',
        });

        throw new AppException('AUTH_ACCOUNT_LOCKED', undefined, {
          lockedUntil,
          failedAttempts: user.failedLoginCount,
          lockoutDurationMinutes: lockoutMinutes,
        });
      }

      const remainingAttempts = lockoutThreshold - user.failedLoginCount;
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'USER_ACCOUNT',
        targetId: user.id,
        targetLabel: `Nhập sai mật khẩu lần ${user.failedLoginCount}/${lockoutThreshold} cho tài khoản '${user.username}'`,
        changesDiff: {
          before: { failedLoginCount: prevFailures },
          after: { failedLoginCount: user.failedLoginCount, remainingAttempts },
        },
        outcome: 'FAILURE',
      });

      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        `Tên đăng nhập hoặc mật khẩu không chính xác (còn ${remainingAttempts} lần thử trước khi tạm khóa ${lockoutMinutes} phút).`,
        {
          failedAttempts: user.failedLoginCount,
          remainingAttempts,
        },
      );
    }

    // Mật khẩu chính xác -> xóa bộ đếm sai
    user.failedLoginCount = 0;
    user.lockedUntil = null;

    const requireMfa = user.mfaEnabled || (settings.authPolicy?.localMfaRequired ?? true);
    if (requireMfa) {
      if (!user.mfaSecretEnc) {
        user.mfaSecretEnc = encryptMfaSecret(generateBase32Secret());
      }
      const mfaChallengeToken = await this.jwtService.signAsync(
        {
          sub: user.id,
          username: user.username,
          purpose: 'MFA_CHALLENGE',
        },
        {
          secret: this.accessSecret,
          expiresIn: '5m',
        },
      );

      return {
        response: {
          mfaRequired: true,
          mfaChallengeToken,
          mfaMethod: 'TOTP',
          maskedDestination: this.maskDestination(user.email || user.username),
        },
      };
    }

    const issued = await this.issueSessionForUser(user, meta);
    await this.auditLogService.append({
      ...this.buildUserActor(user, meta),
      category: 'AUTH',
      action: 'LOGIN',
      targetType: 'LOCAL_SESSION',
      targetId: user.id,
      targetLabel: `Đăng nhập tài khoản cục bộ '${user.username}' thành công`,
      outcome: 'SUCCESS',
    });

    return issued;
  }

  public async verifyMfa(
    payload: MfaVerifyDto,
    meta: RequestMeta,
  ): Promise<{ response: LoginResponseDto; rawRefreshToken: string }> {
    let decoded: { sub: string; username: string; purpose?: string };
    try {
      decoded = await this.jwtService.verifyAsync(payload.mfaChallengeToken, {
        secret: this.accessSecret,
      });
    } catch {
      throw new AppException(
        'AUTH_MFA_INVALID',
        'Phiên xác thực MFA đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      );
    }

    if (decoded.purpose !== 'MFA_CHALLENGE') {
      throw new AppException('AUTH_MFA_INVALID', 'Mã phiên xác thực MFA không hợp lệ.');
    }

    const user = this.store.findUserRecordById(decoded.sub);
    if (!user) {
      throw new AppException('AUTH_UNAUTHORIZED');
    }
    if (user.status === 'INACTIVE') {
      throw new AppException('AUTH_ACCOUNT_INACTIVE');
    }
    if (user.status === 'LOCKED' || (user.lockedUntil && new Date(user.lockedUntil) > new Date())) {
      throw new AppException('AUTH_ACCOUNT_LOCKED');
    }

    const plainSecret = user.mfaSecretEnc
      ? decryptMfaSecret(user.mfaSecretEnc)
      : SEED_DEFAULT_TOTP_SECRET;

    const isTotpValid = verifyTotpCode(plainSecret, payload.otpCode);
    const bypassOtp = process.env.MFA_TEST_BYPASS_OTP || '123456';
    const isUatBypassValid =
      process.env.NODE_ENV !== 'production' &&
      bypassOtp.length === 6 &&
      payload.otpCode === bypassOtp;

    if (!isTotpValid && !isUatBypassValid) {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGIN_FAILED',
        targetType: 'MFA_CHALLENGE',
        targetId: user.id,
        targetLabel: `Nhập sai mã OTP xác thực 2 lớp (MFA) cho tài khoản '${user.username}'`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_MFA_INVALID');
    }

    const issued = await this.issueSessionForUser(user, meta);
    await this.auditLogService.append({
      ...this.buildUserActor(user, meta),
      category: 'AUTH',
      action: 'LOGIN',
      targetType: 'LOCAL_MFA_SESSION',
      targetId: user.id,
      targetLabel: `Đăng nhập tài khoản cục bộ kèm xác thực MFA 2 lớp thành công ('${user.username}')`,
      changesDiff: {
        summary: 'Hoàn tất xác thực 2 lớp MFA (TOTP 6 chữ số).',
        after: { authSource: 'LOCAL', mfaVerified: true, activeRole: issued.response.user?.activeRole },
      },
      outcome: 'SUCCESS',
    });

    return issued;
  }

  public async refreshSession(
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
  ): Promise<{ response: LoginResponseDto; rawRefreshToken: string }> {
    if (!rawRefreshToken || !rawRefreshToken.trim()) {
      throw new AppException('AUTH_UNAUTHORIZED', 'Thiếu Refresh Token để làm mới phiên đăng nhập.');
    }

    const tokenHash = this.hashOpaqueToken(rawRefreshToken.trim());
    const stored = this.store.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw new AppException('AUTH_UNAUTHORIZED', 'Refresh Token không hợp lệ.');
    }

    // Chống phát lại Refresh Token đã xoay vòng (Refresh Token Reuse Detection)
    if (stored.revokedAt) {
      this.store.revokeAllUserRefreshTokens(stored.userId);
      throw new AppException(
        'AUTH_UNAUTHORIZED',
        'Refresh Token đã được thu hồi hoặc xoay vòng trước đó. Vui lòng đăng nhập lại.',
      );
    }

    if (new Date(stored.expiresAt).getTime() <= Date.now()) {
      this.store.revokeRefreshToken(stored.id);
      throw new AppException('AUTH_TOKEN_EXPIRED', 'Refresh Token đã hết hạn. Vui lòng đăng nhập lại.');
    }

    const user = this.store.findUserRecordById(stored.userId);
    if (!user || user.status !== 'ACTIVE') {
      this.store.revokeRefreshToken(stored.id);
      throw new AppException('AUTH_UNAUTHORIZED');
    }

    const issued = await this.issueSessionForUser(user, meta, stored.activeRole);
    const newStored = this.store.findRefreshTokenByHash(this.hashOpaqueToken(issued.rawRefreshToken));
    this.store.revokeRefreshToken(stored.id, newStored?.id ?? null);

    return issued;
  }

  public async logout(
    userId: string,
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
  ): Promise<{ loggedOut: true }> {
    if (rawRefreshToken && rawRefreshToken.trim()) {
      const stored = this.store.findRefreshTokenByHash(this.hashOpaqueToken(rawRefreshToken.trim()));
      if (stored) {
        this.store.revokeRefreshToken(stored.id);
      }
    }
    this.store.revokeAllUserRefreshTokens(userId);

    const user = this.store.findUserRecordById(userId);
    if (user) {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'LOGOUT',
        targetType: 'SESSION',
        targetId: user.id,
        targetLabel: `Đăng xuất và thu hồi phiên làm việc của '${user.username}'`,
        outcome: 'SUCCESS',
      });
    }

    return { loggedOut: true };
  }

  public getMeProfile(userId: string, activeRole: RoleCode): MeProfileDto {
    const user = this.store.findUserRecordById(userId);
    if (!user) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
    }
    return this.store.toMeProfileDto(user, activeRole);
  }

  public async updateMyProfile(
    userId: string,
    activeRole: RoleCode,
    rawBody: Record<string, unknown>,
    meta: RequestMeta,
  ): Promise<MeProfileDto> {
    const user = this.store.findUserRecordById(userId);
    if (!user) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
    }

    // Kiểm tra cứng các trường đồng bộ từ HR-TKV TRƯỚC khi parse để đảm bảo trả 403 HR_SYNCED_FIELD_READONLY
    if (user.hrSynced) {
      const attemptedReadonlyFields = HR_SYNCED_READONLY_FIELDS.filter(
        (field) => rawBody && Object.prototype.hasOwnProperty.call(rawBody, field) && rawBody[field] !== undefined,
      );
      if (attemptedReadonlyFields.length > 0) {
        await this.auditLogService.append({
          ...this.buildUserActor(user, meta),
          category: 'USER',
          action: 'UPDATE',
          targetType: 'USER_PROFILE',
          targetId: user.id,
          targetLabel: `Chặn chỉnh sửa trường gốc HR-TKV (${attemptedReadonlyFields.join(', ')}) trên hồ sơ '${user.username}'`,
          changesDiff: {
            summary: 'Vi phạm quy tắc bất biến dữ liệu đồng bộ từ HR-TKV (FR-ADM-02).',
            after: { attemptedReadonlyFields },
          },
          outcome: 'FAILURE',
        });

        throw new AppException(
          'HR_SYNCED_FIELD_READONLY',
          `Các trường [${attemptedReadonlyFields.join(', ')}] được đồng bộ gốc từ hệ thống HR-TKV nên chỉ được phép xem, không thể chỉnh sửa.`,
          { readonlyFields: attemptedReadonlyFields },
        );
      }
    }

    const parsed = UpdateProfileSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        first?.message || 'Thông tin cập nhật hồ sơ không hợp lệ.',
      );
    }
    const dto: UpdateProfileDto = parsed.data;

    const before = {
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      fullName: user.fullName,
    };

    if (dto.phone !== undefined) {
      user.phone = dto.phone === '' ? null : dto.phone;
    }
    if (dto.avatarUrl !== undefined) {
      user.avatarUrl = dto.avatarUrl === '' ? null : dto.avatarUrl;
    }
    if (!user.hrSynced && dto.fullName !== undefined) {
      user.fullName = dto.fullName;
    }
    user.updatedAt = new Date().toISOString();

    const after = {
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      fullName: user.fullName,
    };

    await this.auditLogService.append({
      ...this.buildUserActor(user, meta),
      category: 'USER',
      action: 'UPDATE',
      targetType: 'USER_PROFILE',
      targetId: user.id,
      targetLabel: `Cập nhật thông tin liên hệ cá nhân của '${user.username}'`,
      changesDiff: {
        summary: 'Người dùng cập nhật hồ sơ cá nhân.',
        before,
        after,
      },
      outcome: 'SUCCESS',
    });

    return this.store.toMeProfileDto(user, activeRole);
  }

  public async changeMyPassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: RequestMeta,
  ): Promise<{ changed: true; message: string }> {
    const user = this.store.findUserRecordById(userId);
    if (!user) {
      throw new AppException('RESOURCE_NOT_FOUND');
    }

    if (user.authSource !== 'LOCAL') {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'UPDATE',
        targetType: 'USER_PASSWORD',
        targetId: user.id,
        targetLabel: `Từ chối đổi mật khẩu cục bộ trên tài khoản miền AD-Domain '${user.username}'`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_LOCAL_ONLY');
    }

    const currentValid = await verifyPassword(dto.currentPassword, user.passwordHash);
    if (!currentValid) {
      await this.auditLogService.append({
        ...this.buildUserActor(user, meta),
        category: 'AUTH',
        action: 'UPDATE',
        targetType: 'USER_PASSWORD',
        targetId: user.id,
        targetLabel: `Đổi mật khẩu thất bại — Mật khẩu hiện tại không đúng ('${user.username}')`,
        outcome: 'FAILURE',
      });
      throw new AppException('AUTH_INVALID_CREDENTIALS', 'Mật khẩu hiện tại không chính xác.');
    }

    user.passwordHash = await hashPassword(dto.newPassword);
    user.updatedAt = new Date().toISOString();
    this.store.revokeAllUserRefreshTokens(user.id);

    await this.auditLogService.append({
      ...this.buildUserActor(user, meta),
      category: 'AUTH',
      action: 'UPDATE',
      targetType: 'USER_PASSWORD',
      targetId: user.id,
      targetLabel: `Đổi mật khẩu tài khoản cục bộ '${user.username}' theo chuẩn ATTT Cấp độ 2`,
      changesDiff: {
        summary: 'Đổi mật khẩu thành công và thu hồi các phiên cũ.',
      },
      outcome: 'SUCCESS',
    });

    return {
      changed: true,
      message: 'Đổi mật khẩu thành công theo tiêu chuẩn ATTT Cấp độ 2.',
    };
  }
}
