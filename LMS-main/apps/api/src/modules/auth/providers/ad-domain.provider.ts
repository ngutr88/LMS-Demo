import * as crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  SsoAccountOptionDto,
  SsoCallbackDto,
  SsoInitiateResponseDto,
} from '@lms/shared-types';
import { AppException } from '../../../common/exceptions/app.exception';
import { LmsStoreService } from '../../../storage/lms-store.service';
import { StoredUserRecord } from '../../../storage/seed-data';
import { AdAuthProvider } from './auth-provider.interface';

@Injectable()
export class TkvAdDomainAuthProvider implements AdAuthProvider {
  public readonly driverName: string;

  constructor(private readonly store: LmsStoreService) {
    this.driverName = process.env.AUTH_AD_DRIVER || 'mock-ldap';
  }

  async initiateSso(redirectUri?: string): Promise<SsoInitiateResponseDto> {
    const state = `sso_${crypto.randomBytes(12).toString('hex')}`;
    const issuer = process.env.OIDC_ISSUER || 'https://sso.tkv.local/realms/vbs';
    const clientId = process.env.OIDC_CLIENT_ID || 'vbs-lms-web';
    const targetRedirect =
      redirectUri ||
      process.env.OIDC_REDIRECT_URI ||
      'http://127.0.0.1:3000/login';

    const authorizeUrl = `${issuer}/protocol/openid-connect/auth?client_id=${encodeURIComponent(
      clientId,
    )}&response_type=code&scope=openid%20profile%20email&redirect_uri=${encodeURIComponent(
      targetRedirect,
    )}&state=${state}`;

    const isMockCapable =
      this.driverName === 'mock-ldap' || process.env.NODE_ENV !== 'production';

    let mockAccounts: SsoAccountOptionDto[] | undefined;
    if (isMockCapable) {
      mockAccounts = this.store
        .getAllUserRecords()
        .filter((u) => u.authSource === 'AD_DOMAIN' && u.status === 'ACTIVE')
        .map((u) => {
          const org = this.store.getOrganizationById(u.orgId);
          return {
            username: u.username,
            fullName: u.fullName,
            employeeCode: u.employeeCode,
            orgId: u.orgId,
            orgName: org?.name ?? 'Tập đoàn TKV',
            orgPath: org?.materializedPath ?? '/TKV/',
            roles: u.roleAssignments.map((r) => r.role),
          };
        });
    }

    return {
      driver: this.driverName,
      authorizeUrl,
      state,
      ...(mockAccounts ? { mockAccounts } : {}),
    };
  }

  async authenticateSsoCallback(payload: SsoCallbackDto): Promise<StoredUserRecord> {
    let resolvedUsername = payload.username?.trim();

    if (!resolvedUsername && payload.ticket) {
      const ticket = payload.ticket.trim();
      resolvedUsername = ticket.startsWith('mock-ticket:')
        ? ticket.slice('mock-ticket:'.length).trim()
        : ticket;
    }

    if (!resolvedUsername && payload.code) {
      const code = payload.code.trim();
      if (code.startsWith('sso-code:')) {
        resolvedUsername = code.slice('sso-code:'.length).trim();
      } else if (code.includes('@')) {
        resolvedUsername = code;
      } else if (this.driverName === 'mock-ldap' || process.env.NODE_ENV !== 'production') {
        resolvedUsername = 'admin.vbs@tkv.vn';
      }
    }

    if (!resolvedUsername) {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        'Thiếu thông tin vé xác thực (ticket/code/username) từ máy chủ AD-Domain TKV.',
      );
    }

    const user = this.store.findUserRecordByIdentifier(resolvedUsername);
    if (!user) {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        `Không tìm thấy tài khoản miền AD-Domain '${resolvedUsername}' trên hệ thống E-Learning VBS.`,
      );
    }

    if (user.authSource !== 'AD_DOMAIN') {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        'Tài khoản này là tài khoản cục bộ (ngoài miền AD). Vui lòng đăng nhập bằng mật khẩu kèm MFA 2 lớp.',
      );
    }

    if (user.status === 'INACTIVE') {
      throw new AppException('AUTH_ACCOUNT_INACTIVE');
    }

    if (user.status === 'LOCKED' || (user.lockedUntil && new Date(user.lockedUntil) > new Date())) {
      throw new AppException('AUTH_ACCOUNT_LOCKED', undefined, {
        lockedUntil: user.lockedUntil,
      });
    }

    return user;
  }
}
