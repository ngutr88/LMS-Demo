import {
  DEFAULT_RBAC_MATRIX,
  isOrgPathInTree,
  normalizeMaterializedPath,
  PERMISSION_CODES,
  ROLES,
} from '@lms/shared-types';
import {
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  generateTotpCode,
  hashPassword,
  verifyPassword,
  verifyTotpCode,
} from '../src/common/crypto.util';
import { AuditLogService } from '../src/modules/audit/audit-log.service';
import { LmsStoreService } from '../src/storage/lms-store.service';

describe('Unit Tests — Crypto, TOTP MFA, Materialized Path & Immutable Audit Ledger', () => {
  describe('Password Hashing (scrypt ATTT Cấp độ 2)', () => {
    it('băm mật khẩu ngẫu nhiên muối và xác thực chính xác', async () => {
      const hash1 = await hashPassword('Vbs@2026!Tkv');
      const hash2 = await hashPassword('Vbs@2026!Tkv');
      expect(hash1).not.toEqual(hash2);
      expect(await verifyPassword('Vbs@2026!Tkv', hash1)).toBe(true);
      expect(await verifyPassword('WrongPass@123', hash1)).toBe(false);
      expect(await verifyPassword('Vbs@2026!Tkv', null)).toBe(false);
    });
  });

  describe('MFA AES-256-GCM & RFC 6238 TOTP 6 chữ số', () => {
    it('mã hóa AES-256-GCM khóa bí mật TOTP và sinh/kiểm tra mã OTP 6 số chuẩn RFC 6238', () => {
      const rawSecret = generateBase32Secret();
      const encrypted = encryptMfaSecret(rawSecret);
      expect(encrypted.startsWith('aes256gcm:')).toBe(true);
      expect(decryptMfaSecret(encrypted)).toBe(rawSecret);

      const fixedNow = 1_765_000_000_000;
      const otp = generateTotpCode(rawSecret, fixedNow);
      expect(otp).toMatch(/^\d{6}$/);
      expect(verifyTotpCode(rawSecret, otp, fixedNow)).toBe(true);
      // Cửa sổ dung sai ±30 giây vẫn hợp lệ
      expect(verifyTotpCode(rawSecret, otp, fixedNow + 25_000)).toBe(true);
      // Quá hạn 90 giây bị từ chối
      expect(verifyTotpCode(rawSecret, otp, fixedNow + 90_000)).toBe(false);
    });
  });

  describe('Materialized Path & Ma trận RBAC 5×12 (PRD.md §3.2)', () => {
    it('lọc chính xác cây tổ chức TKV và chống va chạm tiền tố (/TKV/HL/ vs /TKV/HL2/)', () => {
      expect(normalizeMaterializedPath('TKV/HL')).toBe('/TKV/HL/');
      expect(isOrgPathInTree('/TKV/HL/', '/TKV/HL/')).toBe(true);
      expect(isOrgPathInTree('/TKV/HL/', '/TKV/HL/KT1/')).toBe(true);
      expect(isOrgPathInTree('/TKV/HL/', '/TKV/NB/')).toBe(false);
      expect(isOrgPathInTree('/TKV/HL/', '/TKV/HL2/')).toBe(false);
    });

    it('đảm bảo đủ 5 vai trò × 12 nhóm quyền = 60 ô cấu hình chuẩn PRD §3.2', () => {
      expect(ROLES).toHaveLength(5);
      expect(PERMISSION_CODES).toHaveLength(12);
      for (const role of ROLES) {
        expect(Object.keys(DEFAULT_RBAC_MATRIX[role])).toHaveLength(12);
      }
      expect(DEFAULT_RBAC_MATRIX.HV.COURSE_LEARN).toBe('S');
      expect(DEFAULT_RBAC_MATRIX.GV.CLASS_MANAGE).toBe('O');
      expect(DEFAULT_RBAC_MATRIX.GV.CERT_COMPLETION).toBe('NONE');
      expect(DEFAULT_RBAC_MATRIX.CBQL.CERT_COMPLETION).toBe('T');
      expect(DEFAULT_RBAC_MATRIX.CBQL.USER_ORG_MANAGE).toBe('NONE');
      expect(DEFAULT_RBAC_MATRIX.AD.RBAC_AUDIT_SYSTEM).toBe('A');
      expect(DEFAULT_RBAC_MATRIX.LD.REPORT_VIEW).toBe('T');
    });
  });

  describe('Immutable Audit Log Service & SHA-256 Hash Chain', () => {
    it('chỉ cung cấp append/query/exportCsv/verifyChainIntegrity, đóng băng Object.freeze và bảo toàn chuỗi SHA-256', async () => {
      const store = new LmsStoreService();
      const auditService = new AuditLogService(store);

      // Kiểm chứng tuyệt đối KHÔNG có hàm sửa hay xóa log trên service lẫn store
      const forbiddenMethods = ['update', 'edit', 'delete', 'remove', 'clear', 'truncate'];
      for (const method of forbiddenMethods) {
        expect((auditService as unknown as Record<string, unknown>)[method]).toBeUndefined();
        expect(
          (store as unknown as Record<string, unknown>)[`${method}AuditLog`],
        ).toBeUndefined();
      }

      const entry = await auditService.append({
        actorId: '0193b400-0000-7000-8000-000000000001',
        actorUsername: 'admin.vbs@tkv.vn',
        actorFullName: 'Nguyễn Minh Quản Trị',
        actorOrgId: '0193b000-0000-7000-8000-000000000002',
        actorOrgName: 'Trường QTKD Vinacomin (VBS)',
        ipAddress: '10.20.1.99',
        userAgent: 'Jest-Security-Spec',
        category: 'SECURITY' as never,
        action: 'UPDATE',
        targetType: 'UNIT_TEST',
        targetId: 'test-1',
        targetLabel: 'Kiểm tra tính bất biến bản ghi Audit Log',
        changesDiff: { summary: 'Test immutable freeze' },
        outcome: 'SUCCESS',
      });

      expect(Object.isFrozen(entry)).toBe(true);
      expect(() => {
        (entry as { outcome: string }).outcome = 'FAILURE';
      }).toThrow();

      const verification = auditService.verifyChainIntegrity();
      expect(verification.valid).toBe(true);
      expect(verification.totalChecked).toBeGreaterThanOrEqual(4);
    });
  });
});
