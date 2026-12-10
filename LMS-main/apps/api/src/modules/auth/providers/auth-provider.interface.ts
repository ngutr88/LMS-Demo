import {
  SsoCallbackDto,
  SsoInitiateResponseDto,
} from '@lms/shared-types';
import { StoredUserRecord } from '../../../storage/seed-data';

export const AUTH_PROVIDER_TOKEN = 'LMS_AUTH_PROVIDER';

/**
 * Kiến trúc Plug-in AuthProvider theo Biên bản Thống nhất Tích hợp P0.4 (§2.1):
 * Hỗ trợ chuyển đổi nóng giữa mock-ldap (UAT/Staging) và oidc/ldaps (AD-Domain TKV thật).
 */
export interface AdAuthProvider {
  readonly driverName: string;
  initiateSso(redirectUri?: string): Promise<SsoInitiateResponseDto>;
  authenticateSsoCallback(payload: SsoCallbackDto): Promise<StoredUserRecord>;
}
