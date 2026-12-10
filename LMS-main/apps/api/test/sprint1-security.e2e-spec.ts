import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import {
  DEFAULT_RBAC_MATRIX,
  PERMISSION_CODES,
  RoleCode,
} from '@lms/shared-types';
import { AppModule } from '../src/app.module';
import { generateTotpCode } from '../src/common/crypto.util';
import { configureNestApp } from '../src/main';
import { AuditLogService } from '../src/modules/audit/audit-log.service';
import { LmsStoreService } from '../src/storage/lms-store.service';
import {
  SEED_DEFAULT_LOCAL_PASSWORD,
  SEED_DEFAULT_TOTP_SECRET,
  SEED_ORG_IDS,
  SEED_POSITION_IDS,
  SEED_USER_IDS,
} from '../src/storage/seed-data';

describe('Sprint 1 Security & IAM Integration Suite (Supertest E2E)', () => {
  let app: INestApplication;
  let store: LmsStoreService;
  let auditService: AuditLogService;
  let jwtService: JwtService;

  beforeAll(async () => {
    process.env.STORAGE_MODE = 'in-memory';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();

    store = app.get(LmsStoreService);
    auditService = app.get(AuditLogService);
    jwtService = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function ssoLoginAs(username: string): Promise<{
    accessToken: string;
    refreshToken: string;
    cookies: string[];
  }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/sso/callback')
      .send({ username, ticket: `mock-ticket:${username}` })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    const rawCookies = res.headers['set-cookie'];
    const cookies = Array.isArray(rawCookies)
      ? rawCookies
      : typeof rawCookies === 'string'
        ? [rawCookies]
        : [];
    return {
      accessToken: res.body.data.accessToken,
      refreshToken: res.body.data.refreshToken,
      cookies,
    };
  }

  // =========================================================================
  // 1. HEALTH & 42+ TKV MEMBER UNITS SEED
  // =========================================================================
  it('GET /api/v1/health nạp sẵn >= 42 đơn vị thành viên Tập đoàn TKV và chạy mượt không cần Docker', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.organizationCount).toBeGreaterThanOrEqual(45);
    expect(res.headers['x-trace-id']).toMatch(/^req_/);
  });

  // =========================================================================
  // 2. SSO AD-DOMAIN, LOCAL + MFA 6 SỐ, REFRESH ROTATION & EXPIRED TOKEN
  // =========================================================================
  it('Đăng nhập SSO AD-Domain trọn luồng (/auth/sso/initiate -> /auth/sso/callback -> /me)', async () => {
    const initRes = await request(app.getHttpServer())
      .get('/api/v1/auth/sso/initiate')
      .expect(200);

    expect(initRes.body.success).toBe(true);
    expect(Array.isArray(initRes.body.data.mockAccounts)).toBe(true);
    expect(initRes.body.data.mockAccounts.length).toBeGreaterThanOrEqual(8);

    const { accessToken, cookies } = await ssoLoginAs('admin.vbs@tkv.vn');
    expect(cookies.some((c) => c.includes('lms_refresh_token=') && c.includes('HttpOnly'))).toBe(
      true,
    );

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Active-Role', 'AD')
      .expect(200);

    expect(meRes.body.success).toBe(true);
    expect(meRes.body.data.username).toBe('admin.vbs@tkv.vn');
    expect(meRes.body.data.activeRole).toBe('AD');
    expect(meRes.body.data.effectivePermissions.RBAC_AUDIT_SYSTEM).toBe('A');
  });

  it('Đăng nhập Local bắt buộc qua bước MFA TOTP 6 số (RFC 6238) + Refresh Token Rotation', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username: 'admin.local@vbs.edu.vn',
        password: SEED_DEFAULT_LOCAL_PASSWORD,
      })
      .expect(200);

    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.mfaRequired).toBe(true);
    expect(loginRes.body.data.accessToken).toBeUndefined();
    const challengeToken: string = loginRes.body.data.mfaChallengeToken;
    expect(challengeToken).toBeDefined();

    // Cố dùng mfaChallengeToken làm Bearer token gọi API bảo vệ -> bị chặn 401 AUTH_MFA_REQUIRED
    const bypassAttempt = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${challengeToken}`)
      .expect(401);
    expect(bypassAttempt.body.error.code).toBe('AUTH_MFA_REQUIRED');

    // Nhập sai mã OTP -> bị chặn 401 AUTH_MFA_INVALID
    const badOtp = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: challengeToken, otpCode: '000000' })
      .expect(401);
    expect(badOtp.body.error.code).toBe('AUTH_MFA_INVALID');

    // Nhập mã TOTP RFC 6238 thật 6 chữ số -> cấp phiên thành công
    const validTotp = generateTotpCode(SEED_DEFAULT_TOTP_SECRET);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: challengeToken, otpCode: validTotp })
      .expect(200);

    expect(verifyRes.body.data.mfaRequired).toBe(false);
    expect(verifyRes.body.data.accessToken).toBeDefined();
    const firstRefreshToken: string = verifyRes.body.data.refreshToken;

    // Refresh Token Rotation: lần 1 xoay vòng thành công
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(200);

    const rotatedRefreshToken: string = refreshRes.body.data.refreshToken;
    expect(rotatedRefreshToken).not.toEqual(firstRefreshToken);

    // Chống Replay: Dùng lại firstRefreshToken cũ bị từ chối 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(401);

    // Token hết hạn trả đúng 401 AUTH_TOKEN_EXPIRED để Frontend tự refresh
    const expiredJwt = await jwtService.signAsync(
      {
        sub: SEED_USER_IDS.ADMIN_LOCAL,
        username: 'admin.local@vbs.edu.vn',
        orgId: SEED_ORG_IDS.VBS,
        orgPath: '/TKV/VBS/',
        roles: ['AD'],
        purpose: 'ACCESS',
      },
      {
        secret:
          process.env.JWT_ACCESS_SECRET ||
          'vbs_tkv_attt_level2_jwt_access_secret_change_in_prod',
        expiresIn: '-10s',
      },
    );

    const expiredRes = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${expiredJwt}`)
      .expect(401);
    expect(expiredRes.body.error.code).toBe('AUTH_TOKEN_EXPIRED');
  });

  // =========================================================================
  // 3. KHÓA TÀI KHOẢN TỰ ĐỘNG SAU ĐÚNG 5 LẦN ĐĂNG NHẬP SAI (423 AUTH_ACCOUNT_LOCKED)
  // =========================================================================
  it('Tự động khóa tài khoản 15 phút với mã 423 AUTH_ACCOUNT_LOCKED đúng ở lần nhập sai thứ 5', async () => {
    // 4 lần sai đầu trả 401 AUTH_INVALID_CREDENTIALS
    for (let attempt = 1; attempt <= 4; attempt++) {
      const failRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          username: 'hv.locktest@vbs.edu.vn',
          password: `SaiMatKhau_${attempt}!`,
        })
        .expect(401);

      expect(failRes.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
      expect(failRes.body.error.details.failedAttempts).toBe(attempt);
      expect(failRes.body.error.details.remainingAttempts).toBe(5 - attempt);
    }

    // Lần nhập sai thứ 5 -> Khóa ngay và trả 423 AUTH_ACCOUNT_LOCKED
    const fifthRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username: 'hv.locktest@vbs.edu.vn',
        password: 'SaiMatKhau_Lan5!',
      })
      .expect(423);

    expect(fifthRes.body.success).toBe(false);
    expect(fifthRes.body.error.code).toBe('AUTH_ACCOUNT_LOCKED');
    expect(fifthRes.body.error.details.lockedUntil).toBeDefined();

    // Kể cả nhập ĐÚNG mật khẩu ngay sau đó vẫn bị chặn 423 khi đang trong thời hạn khóa
    const lockedRightPassRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username: 'hv.locktest@vbs.edu.vn',
        password: SEED_DEFAULT_LOCAL_PASSWORD,
      })
      .expect(423);
    expect(lockedRightPassRes.body.error.code).toBe('AUTH_ACCOUNT_LOCKED');

    // Quản trị viên mở khóa tài khoản -> đăng nhập lại bình thường
    const adminSession = await ssoLoginAs('admin.vbs@tkv.vn');
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${SEED_USER_IDS.HV_LOCKTEST}`)
      .set('Authorization', `Bearer ${adminSession.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({ unlockAccount: true, status: 'ACTIVE' })
      .expect(200);

    const unlockedLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username: 'hv.locktest@vbs.edu.vn',
        password: SEED_DEFAULT_LOCAL_PASSWORD,
      })
      .expect(200);
    expect(unlockedLogin.body.data.mfaRequired).toBe(true);
  });

  // =========================================================================
  // 4. BẤT BIẾN DỮ LIỆU HR-TKV (403 HR_SYNCED_FIELD_READONLY) & ĐỔI MẬT KHẨU ATTT CẤP 2
  // =========================================================================
  it('Chặn cứng 403 HR_SYNCED_FIELD_READONLY khi Học viên hr_synced=true cố sửa Họ tên, Mã NV, Đơn vị, Chức danh', async () => {
    const hvSession = await ssoLoginAs('hv.halam@tkv.vn');

    for (const forbiddenPayload of [
      { fullName: 'Nguyễn Văn Giả Mạo' },
      { orgId: SEED_ORG_IDS.NB },
      { employeeCode: 'FAKE9999' },
      { positionId: SEED_POSITION_IDS.LD },
    ]) {
      const blocked = await request(app.getHttpServer())
        .patch('/api/v1/me/profile')
        .set('Authorization', `Bearer ${hvSession.accessToken}`)
        .set('X-Active-Role', 'HV')
        .send(forbiddenPayload)
        .expect(403);

      expect(blocked.body.success).toBe(false);
      expect(blocked.body.error.code).toBe('HR_SYNCED_FIELD_READONLY');
      expect(blocked.body.error.traceId).toBeDefined();
    }

    // Cho phép cập nhật SĐT và ảnh đại diện hợp lệ
    const allowed = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${hvSession.accessToken}`)
      .set('X-Active-Role', 'HV')
      .send({ phone: '0988112233', avatarUrl: '/avatars/hv-halam.png' })
      .expect(200);

    expect(allowed.body.data.phone).toBe('0988112233');
    expect(allowed.body.data.avatarUrl).toBe('/avatars/hv-halam.png');

    // Tài khoản AD-Domain không được phép đổi mật khẩu cục bộ (400 AUTH_LOCAL_ONLY)
    const adChangePw = await request(app.getHttpServer())
      .post('/api/v1/me/change-password')
      .set('Authorization', `Bearer ${hvSession.accessToken}`)
      .set('X-Active-Role', 'HV')
      .send({
        currentPassword: 'AnyPassword@123',
        newPassword: 'StrongNewPassword@2026',
      })
      .expect(400);
    expect(adChangePw.body.error.code).toBe('AUTH_LOCAL_ONLY');
  });

  // =========================================================================
  // 5. KIỂM THỬ MA TRẬN ĐẦY ĐỦ 5 VAI TRÒ × 12 NHÓM QUYỀN = 60 TỔ HỢP & CHỐNG GIẢ MẠO X-ACTIVE-ROLE
  // =========================================================================
  it('Kiểm chứng toàn diện 60 tổ hợp (5 vai trò × 12 nhóm quyền) khớp 100% PRD.md §3.2 & chặn giả mạo X-Active-Role', async () => {
    const roleAccounts: Record<RoleCode, string> = {
      HV: 'hv.halam@tkv.vn',
      GV: 'gv.vbs@tkv.vn',
      CBQL: 'cbql.halam@tkv.vn',
      AD: 'admin.vbs@tkv.vn',
      LD: 'ld.vbs@tkv.vn',
    };

    const roleTokens: Record<RoleCode, string> = {
      HV: (await ssoLoginAs(roleAccounts.HV)).accessToken,
      GV: (await ssoLoginAs(roleAccounts.GV)).accessToken,
      CBQL: (await ssoLoginAs(roleAccounts.CBQL)).accessToken,
      AD: (await ssoLoginAs(roleAccounts.AD)).accessToken,
      LD: (await ssoLoginAs(roleAccounts.LD)).accessToken,
    };

    // Chặn Học viên cố tình gửi header X-Active-Role: AD
    const spoofRes = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${roleTokens.HV}`)
      .set('X-Active-Role', 'AD')
      .expect(403);
    expect(spoofRes.body.error.code).toBe('RBAC_PERMISSION_DENIED');

    // Quét đủ 5 × 12 = 60 ô trong ma trận RBAC qua HTTP thật
    for (const role of Object.keys(roleTokens) as RoleCode[]) {
      for (const permCode of PERMISSION_CODES) {
        const expectedScope = DEFAULT_RBAC_MATRIX[role][permCode];
        const res = await request(app.getHttpServer())
          .get(`/api/v1/me/permissions/${permCode}`)
          .set('Authorization', `Bearer ${roleTokens[role]}`)
          .set('X-Active-Role', role);

        if (expectedScope === 'NONE') {
          expect(res.status).toBe(403);
          expect(res.body.error.code).toBe('RBAC_PERMISSION_DENIED');
        } else {
          expect(res.status).toBe(200);
          expect(res.body.data.dataScope).toBe(expectedScope);
        }
      }
    }

    // HV và GV gọi các endpoint /api/v1/admin/* đều bị chặn cứng 403 RBAC_PERMISSION_DENIED
    for (const deniedRole of ['HV', 'GV'] as RoleCode[]) {
      for (const adminEndpoint of [
        '/api/v1/admin/users',
        '/api/v1/admin/organizations/tree',
        '/api/v1/admin/rbac/matrix',
        '/api/v1/admin/settings',
        '/api/v1/admin/audit-logs',
      ]) {
        const res = await request(app.getHttpServer())
          .get(adminEndpoint)
          .set('Authorization', `Bearer ${roleTokens[deniedRole]}`)
          .set('X-Active-Role', deniedRole)
          .expect(403);
        expect(res.body.error.code).toBe('RBAC_PERMISSION_DENIED');
      }
    }
  });

  // =========================================================================
  // 6. CHỐNG IDOR CHÉO ĐƠN VỊ TKV (CBQL THAN HÀ LẦM /TKV/HL/ vs THAN NÚI BÉO /TKV/NB/)
  // =========================================================================
  it('Anti-IDOR đa đơn vị: CBQL Than Hà Lầm (/TKV/HL/) xem/sửa được /TKV/HL/ & /TKV/HL/KT1/ (200) nhưng bị chặn 403 DATA_SCOPE_FORBIDDEN với Than Núi Béo (/TKV/NB/)', async () => {
    const cbqlHaLam = await ssoLoginAs('cbql.halam@tkv.vn');

    // 1. Cây tổ chức của CBQL Hà Lầm chỉ trả nhánh /TKV/HL/ và các công trường con, không lộ /TKV/NB/
    const treeRes = await request(app.getHttpServer())
      .get('/api/v1/admin/organizations/tree')
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(200);

    expect(treeRes.body.data).toHaveLength(1);
    expect(treeRes.body.data[0].materializedPath).toBe('/TKV/HL/');
    expect(
      treeRes.body.data[0].children.some(
        (c: { materializedPath: string }) => c.materializedPath === '/TKV/HL/KT1/',
      ),
    ).toBe(true);

    // 2. Truy xuất danh sách nhân sự của /TKV/HL/ và công trường con /TKV/HL/KT1/ -> 200 OK
    const listHaLamRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/users?orgId=${SEED_ORG_IDS.HL}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(200);

    expect(listHaLamRes.body.data.length).toBeGreaterThanOrEqual(3);
    expect(
      listHaLamRes.body.data.every((u: { orgPath: string }) => u.orgPath.startsWith('/TKV/HL/')),
    ).toBe(true);

    const listKt1Res = await request(app.getHttpServer())
      .get(`/api/v1/admin/users?orgId=${SEED_ORG_IDS.HL_KT1}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(200);

    expect(listKt1Res.body.data).toHaveLength(1);
    expect(listKt1Res.body.data[0].id).toBe(SEED_USER_IDS.HV_HALAM_KT1);

    // Xem & cập nhật SĐT học viên thuộc công trường con /TKV/HL/KT1/ -> 200 OK
    await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${SEED_USER_IDS.HV_HALAM_KT1}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${SEED_USER_IDS.HV_HALAM_KT1}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .send({ phone: '0912777102' })
      .expect(200);

    // 3. Cố tình truy vấn danh sách, xem chi tiết hoặc sửa nhân sự thuộc Công ty Than Núi Béo (/TKV/NB/) -> 403 DATA_SCOPE_FORBIDDEN!
    const idorListNb = await request(app.getHttpServer())
      .get(`/api/v1/admin/users?orgId=${SEED_ORG_IDS.NB}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(403);
    expect(idorListNb.body.error.code).toBe('DATA_SCOPE_FORBIDDEN');

    const idorGetNbUser = await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${SEED_USER_IDS.HV_NUIBEO}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .expect(403);
    expect(idorGetNbUser.body.error.code).toBe('DATA_SCOPE_FORBIDDEN');

    const idorPatchNbUser = await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${SEED_USER_IDS.HV_NUIBEO}`)
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .send({ phone: '0999000111' })
      .expect(403);
    expect(idorPatchNbUser.body.error.code).toBe('DATA_SCOPE_FORBIDDEN');

    // Cố tạo tài khoản sang Than Núi Béo -> 403 DATA_SCOPE_FORBIDDEN
    const idorCreateNbUser = await request(app.getHttpServer())
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${cbqlHaLam.accessToken}`)
      .set('X-Active-Role', 'CBQL')
      .send({
        username: 'idor.hack@vbs.edu.vn',
        fullName: 'Tài khoản Vượt Phạm Vi',
        orgId: SEED_ORG_IDS.NB,
        authSource: 'LOCAL',
        roles: ['HV'],
      })
      .expect(403);
    expect(idorCreateNbUser.body.error.code).toBe('DATA_SCOPE_FORBIDDEN');
  });

  // =========================================================================
  // 7. DANH MỤC TỰ TÍNH MATERIALIZED_PATH, IMPORT CSV, ĐỒNG BỘ HR-TKV & CẬP NHẬT RBAC TỨC THỜI
  // =========================================================================
  it('Quản trị Danh mục tự động tính materialized_path, Import CSV tiếng Việt, Đồng bộ HR-TKV và đổi RBAC có hiệu lực ngay', async () => {
    const admin = await ssoLoginAs('admin.vbs@tkv.vn');

    // 1. Tạo công trường con mới dưới Than Hà Lầm -> tự động tính materializedPath = '/TKV/HL/KT5/' & level = 3
    const newOrgRes = await request(app.getHttpServer())
      .post('/api/v1/admin/catalogs/organizations')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({
        code: 'KT5',
        name: 'Công trường Khai thác 5 - Than Hà Lầm',
        parentId: SEED_ORG_IDS.HL,
      })
      .expect(201);

    expect(newOrgRes.body.data.materializedPath).toBe('/TKV/HL/KT5/');
    expect(newOrgRes.body.data.level).toBe(3);

    // 2. Import CSV người dùng hàng loạt (có cả dòng hợp lệ và dòng mã đơn vị sai để kiểm tra báo lỗi từng dòng)
    const csvContent = [
      'employeeCode,username,fullName,email,phone,orgCode,positionCode,roles,authSource',
      'HL20260901,kien.nv.hl@tkv.vn,Nguyễn Trung Kiên,kien.nv.hl@tkv.vn,0912333901,HL,POS-KSM,HV,AD_DOMAIN',
      'ERR20260902,loi.donvi@tkv.vn,Nhân sự Sai Đơn Vị,loi@tkv.vn,0912333902,DON_VI_AO,POS-CNKT,HV,AD_DOMAIN',
    ].join('\n');

    const importRes = await request(app.getHttpServer())
      .post('/api/v1/admin/users/import')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({ csvContent })
      .expect(200);

    expect(importRes.body.data.totalRows).toBe(2);
    expect(importRes.body.data.createdCount).toBe(1);
    expect(importRes.body.data.failedCount).toBe(1);

    // Tìm kiếm tiếng Việt có dấu / không dấu
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/admin/users?search=trung%20kiên')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .expect(200);
    expect(searchRes.body.data.some((u: { username: string }) => u.username === 'kien.nv.hl@tkv.vn')).toBe(
      true,
    );

    // 3. Kích hoạt đồng bộ HR-TKV
    const syncRes = await request(app.getHttpServer())
      .post('/api/v1/admin/hr-sync/trigger')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({})
      .expect(200);
    expect(syncRes.body.data.usersCreated).toBeGreaterThanOrEqual(1);

    // 4. Đổi quyền RBAC trên /admin/rbac/matrix có hiệu lực tức thời không cần đăng nhập lại
    const currentMatrix = store.getRbacMatrix();
    const upgradedMatrix = {
      ...currentMatrix,
      GV: {
        ...currentMatrix.GV,
        PLAN_BUDGET: 'O' as const,
      },
    };

    await request(app.getHttpServer())
      .put('/api/v1/admin/rbac/matrix')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({ matrix: upgradedMatrix })
      .expect(200);

    const gvSession = await ssoLoginAs('gv.vbs@tkv.vn');
    const gvNowAllowed = await request(app.getHttpServer())
      .get('/api/v1/me/permissions/PLAN_BUDGET')
      .set('Authorization', `Bearer ${gvSession.accessToken}`)
      .set('X-Active-Role', 'GV')
      .expect(200);
    expect(gvNowAllowed.body.data.dataScope).toBe('O');

    // Khôi phục ma trận mặc định
    await request(app.getHttpServer())
      .put('/api/v1/admin/rbac/matrix')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({ matrix: currentMatrix })
      .expect(200);
  });

  // =========================================================================
  // 8. TÍNH BẤT BIẾN CỦA AUDIT LOG & TỰ GHI SỰ KIỆN 'EXPORT' KHI XUẤT CSV
  // =========================================================================
  it('Đảm bảo Audit Log bất biến (không có endpoint sửa/xóa, chặn mở quyền sửa log) và xuất CSV tự ghi bản ghi EXPORT', async () => {
    const admin = await ssoLoginAs('admin.vbs@tkv.vn');

    // Chặn cố tình mở quyền sửa/xóa Audit Log qua RBAC
    const unlockAuditAttempt = await request(app.getHttpServer())
      .put('/api/v1/admin/rbac/matrix')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({
        matrix: store.getRbacMatrix(),
        auditLogImmutable: false,
      })
      .expect(403);
    expect(unlockAuditAttempt.body.error.code).toBe('AUDIT_LOG_IMMUTABLE');

    // Không tồn tại endpoint DELETE hay PATCH trên /admin/audit-logs
    await request(app.getHttpServer())
      .delete('/api/v1/admin/audit-logs/0193b500-0000-7000-8000-000000000001')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .expect(404);

    await request(app.getHttpServer())
      .patch('/api/v1/admin/audit-logs/0193b500-0000-7000-8000-000000000001')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .send({ outcome: 'SUCCESS' })
      .expect(404);

    // Xuất CSV nhật ký kiểm toán -> trả CSV UTF-8 và tự động sinh thêm 1 bản ghi action = 'EXPORT'
    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs/export')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .expect(200);

    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('id,createdAt,actorUsername');
    expect(csvRes.text).toContain('EXPORT');

    const exportLogsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?action=EXPORT')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('X-Active-Role', 'AD')
      .expect(200);

    expect(exportLogsRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(exportLogsRes.body.data[0].action).toBe('EXPORT');

    // Chuỗi băm toàn vẹn SHA-256 hợp lệ 100% xuyên suốt toàn bộ sự kiện kiểm thử
    const chainCheck = auditService.verifyChainIntegrity();
    expect(chainCheck.valid).toBe(true);
  });
});
