import {
  AccountStatus,
  AuditAction,
  AuditCategory,
  AuditLogDto,
  AuditOutcome,
  AuthSource,
  CatalogItemDto,
  cloneDefaultRbacMatrix,
  OrganizationDto,
  PositionDto,
  RbacRoleMatrixMap,
  RoleCode,
  SyncSource,
  SystemSettingsDto,
  UserRoleAssignmentDto,
} from '@lms/shared-types';
import {
  computeAuditIntegrityHash,
  encryptMfaSecret,
  hashPasswordSync,
} from '../common/crypto.util';

export interface StoredUserRecord {
  id: string;
  employeeCode: string | null;
  username: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  orgId: string;
  positionId: string | null;
  authSource: AuthSource;
  passwordHash: string | null;
  mfaEnabled: boolean;
  mfaSecretEnc: string | null;
  hrSynced: boolean;
  failedLoginCount: number;
  lockedUntil: string | null;
  status: AccountStatus;
  roleAssignments: UserRoleAssignmentDto[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StoredRefreshTokenRecord {
  id: string;
  tokenHash: string;
  userId: string;
  activeRole: RoleCode;
  expiresAt: string;
  revokedAt: string | null;
  replacedByTokenId: string | null;
  ipAddress: string;
  userAgent: string | null;
  createdAt: string;
}

export interface SeedDatabaseSnapshot {
  organizations: OrganizationDto[];
  positions: PositionDto[];
  topics: CatalogItemDto[];
  costTypes: CatalogItemDto[];
  users: StoredUserRecord[];
  rbacMatrix: RbacRoleMatrixMap;
  rbacUpdatedAt: string;
  rbacUpdatedBy: string;
  settings: SystemSettingsDto;
  auditLogs: readonly AuditLogDto[];
}

export const SEED_DEFAULT_LOCAL_PASSWORD = 'Vbs@2026!Tkv';
export const SEED_DEFAULT_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
export const AUDIT_GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

/**
 * UUID đồng bộ 100% với infra/postgres/03-seed-vbs-tkv.sql (56 đơn vị TKV)
 */
export const SEED_ORG_IDS = {
  // Cấp 1: Tập đoàn TKV
  TKV: '0193b200-0000-7000-8000-000000000001',

  // Cấp 2: Trường VBS & 43 đơn vị thành viên TKV (44 đơn vị cấp 2)
  VBS: '0193b200-0000-7000-8000-000000000101',
  CDTKV: '0193b200-0000-7000-8000-000000000102',
  HL: '0193b200-0000-7000-8000-000000000103',
  NB: '0193b200-0000-7000-8000-000000000104',
  VD: '0193b200-0000-7000-8000-000000000105',
  MK: '0193b200-0000-7000-8000-000000000106',
  DH: '0193b200-0000-7000-8000-000000000107',
  HG: '0193b200-0000-7000-8000-000000000108',
  QH: '0193b200-0000-7000-8000-000000000109',
  TN: '0193b200-0000-7000-8000-000000000110',
  KC: '0193b200-0000-7000-8000-000000000111',
  HLG: '0193b200-0000-7000-8000-000000000112',
  UB: '0193b200-0000-7000-8000-000000000113',
  NM: '0193b200-0000-7000-8000-000000000114',
  MD: '0193b200-0000-7000-8000-000000000115',
  CS: '0193b200-0000-7000-8000-000000000116',
  HT: '0193b200-0000-7000-8000-000000000117',
  DNCS: '0193b200-0000-7000-8000-000000000118',
  CO: '0193b200-0000-7000-8000-000000000119',
  TTHG: '0193b200-0000-7000-8000-000000000120',
  KVCP: '0193b200-0000-7000-8000-000000000121',
  KVDB: '0193b200-0000-7000-8000-000000000122',
  KVHG: '0193b200-0000-7000-8000-000000000123',
  DL: '0193b200-0000-7000-8000-000000000124',
  KS: '0193b200-0000-7000-8000-000000000125',
  HCM: '0193b200-0000-7000-8000-000000000126',
  CNMVB: '0193b200-0000-7000-8000-000000000127',
  NHLD: '0193b200-0000-7000-8000-000000000128',
  NHDN: '0193b200-0000-7000-8000-000000000129',
  DTP: '0193b200-0000-7000-8000-000000000130',
  GTCB: '0193b200-0000-7000-8000-000000000131',
  NDCP: '0193b200-0000-7000-8000-000000000132',
  CKHG: '0193b200-0000-7000-8000-000000000133',
  CTM: '0193b200-0000-7000-8000-000000000134',
  CKUB: '0193b200-0000-7000-8000-000000000135',
  CKMK: '0193b200-0000-7000-8000-000000000136',
  XLMO: '0193b200-0000-7000-8000-000000000137',
  VTTKV: '0193b200-0000-7000-8000-000000000138',
  VKHCN: '0193b200-0000-7000-8000-000000000139',
  TVDT: '0193b200-0000-7000-8000-000000000140',
  DCMO: '0193b200-0000-7000-8000-000000000141',
  TTCC: '0193b200-0000-7000-8000-000000000142',
  MTMO: '0193b200-0000-7000-8000-000000000143',
  VITE: '0193b200-0000-7000-8000-000000000144',

  // Cấp 3: Các Khoa/Phòng VBS & Công trường/Phân xưởng trực thuộc đơn vị mỏ (11 đơn vị cấp 3)
  VBS_PDT: '0193b200-0000-7000-8000-000000000301',
  VBS_CNTT: '0193b200-0000-7000-8000-000000000302',
  VBS_KQT: '0193b200-0000-7000-8000-000000000303',
  HL_KT1: '0193b200-0000-7000-8000-000000000311',
  HL_KT2: '0193b200-0000-7000-8000-000000000312',
  HL_TG: '0193b200-0000-7000-8000-000000000313',
  HL_TCLD: '0193b200-0000-7000-8000-000000000314',
  NB_KT1: '0193b200-0000-7000-8000-000000000321',
  NB_CDVT: '0193b200-0000-7000-8000-000000000322',
  CS_VT1: '0193b200-0000-7000-8000-000000000331',
  VD_KT1: '0193b200-0000-7000-8000-000000000341',

  // Alias tương thích ngược cho các mã tham chiếu cũ
  HL_TG1: '0193b200-0000-7000-8000-000000000313',
  NB_KT2: '0193b200-0000-7000-8000-000000000321',
  VD_DL1: '0193b200-0000-7000-8000-000000000341',
} as const;

function buildOrganizations(): OrganizationDto[] {
  const root: OrganizationDto = {
    id: SEED_ORG_IDS.TKV,
    code: 'TKV',
    name: 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)',
    parentId: null,
    materializedPath: '/TKV/',
    level: 1,
    syncSource: 'HR_TKV',
  };

  // Cấp 2: Trường VBS & 43 Đơn vị thành viên TKV (44 đơn vị — khớp 100% 03-seed-vbs-tkv.sql)
  const level2Specs: Array<{ id: string; code: string; name: string; syncSource?: SyncSource }> = [
    // Đầu mối đào tạo Tập đoàn
    { id: SEED_ORG_IDS.VBS, code: 'VBS', name: 'Trường Quản trị Kinh doanh - Vinacomin (VBS)' },
    { id: SEED_ORG_IDS.CDTKV, code: 'CDTKV', name: 'Trường Cao đẳng Than - Khoáng sản Việt Nam' },

    // Khối Khai thác Than hầm lò (13 đơn vị)
    { id: SEED_ORG_IDS.HL, code: 'HL', name: 'Công ty Cổ phần Than Hà Lầm - Vinacomin' },
    { id: SEED_ORG_IDS.NB, code: 'NB', name: 'Công ty Cổ phần Than Núi Béo - Vinacomin' },
    { id: SEED_ORG_IDS.VD, code: 'VD', name: 'Công ty Cổ phần Than Vàng Danh - Vinacomin' },
    { id: SEED_ORG_IDS.MK, code: 'MK', name: 'Công ty Than Mạo Khê - TKV' },
    { id: SEED_ORG_IDS.DH, code: 'DH', name: 'Công ty Than Dương Huy - TKV' },
    { id: SEED_ORG_IDS.HG, code: 'HG', name: 'Công ty Than Hòn Gai - TKV' },
    { id: SEED_ORG_IDS.QH, code: 'QH', name: 'Công ty Than Quang Hanh - TKV' },
    { id: SEED_ORG_IDS.TN, code: 'TN', name: 'Công ty Than Thống Nhất - TKV' },
    { id: SEED_ORG_IDS.KC, code: 'KC', name: 'Công ty Than Khe Chàm - TKV' },
    { id: SEED_ORG_IDS.HLG, code: 'HLG', name: 'Công ty Than Hạ Long - TKV' },
    { id: SEED_ORG_IDS.UB, code: 'UB', name: 'Công ty Than Uông Bí - TKV' },
    { id: SEED_ORG_IDS.NM, code: 'NM', name: 'Công ty Than Nam Mẫu - TKV' },
    { id: SEED_ORG_IDS.MD, code: 'MD', name: 'Công ty Cổ phần Than Mông Dương - Vinacomin' },

    // Khối Khai thác Than lộ thiên (3 đơn vị)
    { id: SEED_ORG_IDS.CS, code: 'CS', name: 'Công ty Cổ phần Than Cao Sơn - TKV' },
    { id: SEED_ORG_IDS.HT, code: 'HT', name: 'Công ty Cổ phần Than Hà Tu - Vinacomin' },
    { id: SEED_ORG_IDS.DNCS, code: 'DNCS', name: 'Công ty Cổ phần Than Đèo Nai - Cọc Sáu - TKV' },

    // Khối Tuyển than, Kho vận & Cảng (5 đơn vị)
    { id: SEED_ORG_IDS.CO, code: 'CO', name: 'Công ty Tuyển than Cửa Ông - TKV' },
    { id: SEED_ORG_IDS.TTHG, code: 'TTHG', name: 'Công ty Tuyển than Hòn Gai - Vinacomin' },
    { id: SEED_ORG_IDS.KVCP, code: 'KVCP', name: 'Công ty Kho vận và Cảng Cẩm Phả - Vinacomin' },
    { id: SEED_ORG_IDS.KVDB, code: 'KVDB', name: 'Công ty Kho vận Đá Bạc - Vinacomin' },
    { id: SEED_ORG_IDS.KVHG, code: 'KVHG', name: 'Công ty Kho vận Hòn Gai - Vinacomin' },

    // Khối Điện lực, Khoáng sản, Nhôm & Hóa chất mỏ (9 đơn vị)
    { id: SEED_ORG_IDS.DL, code: 'DL', name: 'Tổng Công ty Điện lực - TKV' },
    { id: SEED_ORG_IDS.KS, code: 'KS', name: 'Tổng Công ty Khoáng sản - TKV (VIMICO)' },
    { id: SEED_ORG_IDS.HCM, code: 'HCM', name: 'Tổng Công ty Công nghiệp Hóa chất mỏ - Vinacomin (MICCO)' },
    { id: SEED_ORG_IDS.CNMVB, code: 'CNMVB', name: 'Tổng Công ty Công nghiệp Mỏ Việt Bắc TKV - CTCP' },
    { id: SEED_ORG_IDS.NHLD, code: 'NHLD', name: 'Công ty Nhôm Lâm Đồng - TKV' },
    { id: SEED_ORG_IDS.NHDN, code: 'NHDN', name: 'Công ty Nhôm Đắk Nông - TKV' },
    { id: SEED_ORG_IDS.DTP, code: 'DTP', name: 'Công ty Cổ phần Đồng Tả Phời - Vinacomin' },
    { id: SEED_ORG_IDS.GTCB, code: 'GTCB', name: 'Công ty Cổ phần Gang thép Cao Bằng' },
    { id: SEED_ORG_IDS.NDCP, code: 'NDCP', name: 'Công ty Nhiệt điện Cẩm Phả - TKV' },

    // Khối Cơ khí, Chế tạo máy, Xây lắp & Vật tư (6 đơn vị)
    { id: SEED_ORG_IDS.CKHG, code: 'CKHG', name: 'Công ty Cổ phần Cơ khí Hòn Gai - Vinacomin' },
    { id: SEED_ORG_IDS.CTM, code: 'CTM', name: 'Công ty Cổ phần Chế tạo máy - Vinacomin (VMC)' },
    { id: SEED_ORG_IDS.CKUB, code: 'CKUB', name: 'Công ty Cổ phần Cơ khí Uông Bí - Vinacomin' },
    { id: SEED_ORG_IDS.CKMK, code: 'CKMK', name: 'Công ty Cổ phần Cơ khí Mạo Khê - Vinacomin' },
    { id: SEED_ORG_IDS.XLMO, code: 'XLMO', name: 'Công ty Xây lắp mỏ - TKV' },
    { id: SEED_ORG_IDS.VTTKV, code: 'VTTKV', name: 'Công ty Cổ phần Vật tư - TKV' },

    // Khối Khoa học công nghệ, Địa chất, Cấp cứu mỏ & Môi trường (6 đơn vị)
    { id: SEED_ORG_IDS.VKHCN, code: 'VKHCN', name: 'Viện Khoa học Công nghệ Mỏ - Vinacomin (IMSAT)' },
    { id: SEED_ORG_IDS.TVDT, code: 'TVDT', name: 'Công ty Cổ phần Tư vấn Đầu tư Mỏ và Công nghiệp - Vinacomin' },
    { id: SEED_ORG_IDS.DCMO, code: 'DCMO', name: 'Công ty Cổ phần Địa chất mỏ - TKV' },
    { id: SEED_ORG_IDS.TTCC, code: 'TTCC', name: 'Trung tâm Cấp cứu mỏ - Vinacomin' },
    { id: SEED_ORG_IDS.MTMO, code: 'MTMO', name: 'Công ty TNHH MTV Môi trường - TKV' },
    { id: SEED_ORG_IDS.VITE, code: 'VITE', name: 'Công ty Cổ phần Tin học, Công nghệ, Môi trường - Vinacomin (VITE)' },
  ];

  const level2: OrganizationDto[] = level2Specs.map((spec) => ({
    id: spec.id,
    code: spec.code,
    name: spec.name,
    parentId: SEED_ORG_IDS.TKV,
    materializedPath: `/TKV/${spec.code}/`,
    level: 2,
    syncSource: spec.syncSource ?? 'HR_TKV',
  }));

  // Cấp 3: Các Khoa/Phòng thuộc Trường VBS & Công trường/Phân xưởng trực thuộc đơn vị mỏ (11 đơn vị)
  const level3: OrganizationDto[] = [
    {
      id: SEED_ORG_IDS.VBS_PDT,
      code: 'VBS-PDT',
      name: 'Phòng Đào tạo & Quản lý Học viên - VBS',
      parentId: SEED_ORG_IDS.VBS,
      materializedPath: '/TKV/VBS/PDT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.VBS_CNTT,
      code: 'VBS-CNTT',
      name: 'Trung tâm CNTT & Học liệu số - VBS',
      parentId: SEED_ORG_IDS.VBS,
      materializedPath: '/TKV/VBS/CNTT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.VBS_KQT,
      code: 'VBS-KQT',
      name: 'Khoa Quản trị Doanh nghiệp & Bồi dưỡng Chức danh - VBS',
      parentId: SEED_ORG_IDS.VBS,
      materializedPath: '/TKV/VBS/KQT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_KT1,
      code: 'HL-KT1',
      name: 'Công trường Khai thác Hầm lò 1 - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/KT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_KT2,
      code: 'HL-KT2',
      name: 'Công trường Khai thác Hầm lò 2 - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/KT2/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_TG,
      code: 'HL-TG',
      name: 'Công trường Thông gió - Thoát nước - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/TG/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_TCLD,
      code: 'HL-TCLD',
      name: 'Phòng Tổ chức Lao động & Đào tạo - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/TCLD/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.NB_KT1,
      code: 'NB-KT1',
      name: 'Công trường Khai thác 1 - Than Núi Béo',
      parentId: SEED_ORG_IDS.NB,
      materializedPath: '/TKV/NB/KT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.NB_CDVT,
      code: 'NB-CDVT',
      name: 'Phân xưởng Cơ điện - Vận tải - Than Núi Béo',
      parentId: SEED_ORG_IDS.NB,
      materializedPath: '/TKV/NB/CDVT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.CS_VT1,
      code: 'CS-VT1',
      name: 'Công trường Vận tải Ô tô 1 - Than Cao Sơn',
      parentId: SEED_ORG_IDS.CS,
      materializedPath: '/TKV/CS/VT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.VD_KT1,
      code: 'VD-KT1',
      name: 'Phân xưởng Khai thác Đào lò 1 - Than Vàng Danh',
      parentId: SEED_ORG_IDS.VD,
      materializedPath: '/TKV/VD/KT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
  ];

  return [root, ...level2, ...level3];
}

/**
 * 12 Chức danh nhân sự khớp 100% infra/postgres/03-seed-vbs-tkv.sql
 */
export const SEED_POSITION_IDS = {
  POS_CN_KTHL: '0193b201-0000-7000-8000-000000000001',
  POS_CN_CDVT: '0193b201-0000-7000-8000-000000000002',
  POS_KS_KTMO: '0193b201-0000-7000-8000-000000000003',
  POS_CB_ATLD: '0193b201-0000-7000-8000-000000000004',
  POS_QD_CTPX: '0193b201-0000-7000-8000-000000000005',
  POS_TP_NV: '0193b201-0000-7000-8000-000000000006',
  POS_CV_QLDT: '0193b201-0000-7000-8000-000000000007',
  POS_GV_CH: '0193b201-0000-7000-8000-000000000008',
  POS_GV_TG: '0193b201-0000-7000-8000-000000000009',
  POS_CV_CNTT: '0193b201-0000-7000-8000-000000000010',
  POS_LD_DV: '0193b201-0000-7000-8000-000000000011',
  POS_LD_TKV: '0193b201-0000-7000-8000-000000000012',

  // Alias tương thích ngược cho hr-sync.adapter.ts & E2E tests
  CNKT: '0193b201-0000-7000-8000-000000000001',
  KSM: '0193b201-0000-7000-8000-000000000003',
  ATLD: '0193b201-0000-7000-8000-000000000004',
  QD: '0193b201-0000-7000-8000-000000000005',
  TP: '0193b201-0000-7000-8000-000000000006',
  CVDT: '0193b201-0000-7000-8000-000000000007',
  GV: '0193b201-0000-7000-8000-000000000008',
  CNTT: '0193b201-0000-7000-8000-000000000010',
  LD: '0193b201-0000-7000-8000-000000000012',
} as const;

function buildPositions(): PositionDto[] {
  return [
    {
      id: SEED_POSITION_IDS.POS_CN_KTHL,
      code: 'POS-CN-KTHL',
      name: 'Công nhân Khai thác mỏ hầm lò',
      groupName: 'Sản xuất & Kỹ thuật mỏ',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_CN_CDVT,
      code: 'POS-CN-CDVT',
      name: 'Công nhân Cơ điện - Vận hành thiết bị mỏ',
      groupName: 'Sản xuất & Kỹ thuật mỏ',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_KS_KTMO,
      code: 'POS-KS-KTMO',
      name: 'Kỹ sư Khai thác & Thông gió mỏ',
      groupName: 'Kỹ thuật & An toàn',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_CB_ATLD,
      code: 'POS-CB-ATLD',
      name: 'Cán bộ An toàn - Vệ sinh lao động',
      groupName: 'Kỹ thuật & An toàn',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_QD_CTPX,
      code: 'POS-QD-CTPX',
      name: 'Quản đốc Công trường / Phân xưởng',
      groupName: 'Quản lý cấp trung',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_TP_NV,
      code: 'POS-TP-NV',
      name: 'Trưởng / Phó phòng Nghiệp vụ',
      groupName: 'Quản lý cấp trung',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_CV_QLDT,
      code: 'POS-CV-QLDT',
      name: 'Chuyên viên Quản lý Đào tạo',
      groupName: 'Nghiệp vụ Đào tạo',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_GV_CH,
      code: 'POS-GV-CH',
      name: 'Giảng viên Cơ hữu VBS',
      groupName: 'Đội ngũ Giảng dạy',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_GV_TG,
      code: 'POS-GV-TG',
      name: 'Giảng viên Thỉnh giảng / Chuyên gia',
      groupName: 'Đội ngũ Giảng dạy',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_CV_CNTT,
      code: 'POS-CV-CNTT',
      name: 'Chuyên viên Quản trị Hệ thống CNTT',
      groupName: 'Công nghệ thông tin',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_LD_DV,
      code: 'POS-LD-DV',
      name: 'Ban Giám đốc Đơn vị thành viên',
      groupName: 'Lãnh đạo điều hành',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.POS_LD_TKV,
      code: 'POS-LD-TKV',
      name: 'Ban Giám hiệu VBS / Lãnh đạo Tập đoàn',
      groupName: 'Lãnh đạo điều hành',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
  ];
}

/**
 * 8 Chủ đề đào tạo (TOPICS) khớp 100% infra/postgres/03-seed-vbs-tkv.sql
 */
function buildTopics(): CatalogItemDto[] {
  const now = '2026-12-10T00:00:00.000Z';
  return [
    {
      id: '0193b202-0000-7000-8000-000000000001',
      type: 'topics',
      code: 'TOP-ATLD-NHOM16',
      name: 'Huấn luyện An toàn vệ sinh lao động (Nhóm 1–6)',
      category: 'An toàn & Kỹ thuật mỏ',
      groupName: 'An toàn & Kỹ thuật mỏ',
      description: 'Đào tạo và sát hạch định kỳ bắt buộc theo Nghị định 44/2016/NĐ-CP, thời hạn chứng chỉ 24 tháng.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000002',
      type: 'topics',
      code: 'TOP-KT-TGHL',
      name: 'Kỹ thuật Thông gió, Khí mỏ & Phòng chống cháy nổ',
      category: 'An toàn & Kỹ thuật mỏ',
      groupName: 'An toàn & Kỹ thuật mỏ',
      description: 'Kiểm soát khí mê-tan (CH4), vận hành trạm quạt gió chính và phương án ứng cứu sự cố hầm lò.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000003',
      type: 'topics',
      code: 'TOP-NB-THOMO',
      name: 'Bồi dưỡng nghề & Thi nâng bậc thợ kỹ thuật mỏ',
      category: 'Kỹ thuật chuyên ngành',
      groupName: 'Kỹ thuật chuyên ngành',
      description: 'Ôn luyện lý thuyết và tay nghề thực hành nâng bậc công nhân khai thác, cơ điện, vận tải mỏ.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000004',
      type: 'topics',
      code: 'TOP-QT-CAPTRUNG',
      name: 'Quản trị Doanh nghiệp & Năng lực Quản đốc / Cấp phòng',
      category: 'Quản trị & Kinh doanh',
      groupName: 'Quản trị & Kinh doanh',
      description: 'Chương trình chuẩn hóa cán bộ quản lý cấp trung và quy hoạch nguồn lãnh đạo đơn vị TKV.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000005',
      type: 'topics',
      code: 'TOP-QT-TAICHINH',
      name: 'Quản trị Chi phí, Định mức Kinh tế - Kỹ thuật TKV',
      category: 'Quản trị & Kinh doanh',
      groupName: 'Quản trị & Kinh doanh',
      description: 'Quản trị giá thành công đoạn khai thác, đấu thầu vật tư và phân tích hiệu quả đầu tư mỏ.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000006',
      type: 'topics',
      code: 'TOP-CDS-ATTT',
      name: 'Chuyển đổi số, Tự động hóa mỏ & An toàn thông tin',
      category: 'Công nghệ & Chuyển đổi số',
      groupName: 'Công nghệ & Chuyển đổi số',
      description: 'Ứng dụng điều hành mỏ thông minh, AI/IoT công nghiệp và nhận thức ATTT Cấp độ 2.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000007',
      type: 'topics',
      code: 'TOP-VHDN-TKV',
      name: 'Văn hóa Doanh nghiệp TKV — Truyền thống Kỷ luật & Đồng tâm',
      category: 'Chính trị & Văn hóa DN',
      groupName: 'Chính trị & Văn hóa DN',
      description: 'Hội nhập nhân sự mới, quy tắc ứng xử và truyền thống thợ mỏ Vinacomin.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000008',
      type: 'topics',
      code: 'TOP-KNM-LANHDAO',
      name: 'Kỹ năng mềm, Giao tiếp điều hành & Huấn luyện kèm cặp',
      category: 'Kỹ năng mềm',
      groupName: 'Kỹ năng mềm',
      description: 'Kỹ năng giao ca sản xuất hiệu quả, giải quyết xung đột và kèm cặp công nhân mới tại hiện trường.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
  ];
}

/**
 * 4 Khoản mục chi phí đào tạo (COST_TYPES) khớp 100% infra/postgres/03-seed-vbs-tkv.sql
 */
function buildCostTypes(): CatalogItemDto[] {
  const now = '2026-12-10T00:00:00.000Z';
  return [
    {
      id: '0193b202-0000-7000-8000-000000000101',
      type: 'cost-types',
      code: 'INSTRUCTOR',
      name: 'Chi phí thù lao & công tác phí Giảng viên',
      category: 'Chi phí trực tiếp giảng dạy',
      groupName: 'Chi phí trực tiếp giảng dạy',
      description: 'Thù lao giờ giảng, biên soạn chuyên đề, chấm thi và lưu trú đi lại cho giảng viên.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000102',
      type: 'cost-types',
      code: 'MATERIAL_EQUIP',
      name: 'Chi phí học liệu, giáo trình & thiết bị thực hành',
      category: 'Chi phí học liệu & kỹ thuật',
      groupName: 'Chi phí học liệu & kỹ thuật',
      description: 'Sản xuất bài giảng Video/SCORM, in ấn tài liệu và khấu hao vật tư mô hình thực hành mỏ.',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000103',
      type: 'cost-types',
      code: 'VENUE_OTHER',
      name: 'Chi phí hội trường, lưu trú học viên & tổ chức lớp',
      category: 'Chi phí tổ chức vận hành',
      groupName: 'Chi phí tổ chức vận hành',
      description: 'Phòng học tập trung, xe đưa đón thực tế hiện trường, hậu cần lớp Offline/Blended.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b202-0000-7000-8000-000000000104',
      type: 'cost-types',
      code: 'EXAM_CERT',
      name: 'Chi phí tổ chức sát hạch, coi thi & cấp chứng chỉ',
      category: 'Chi phí khảo thí',
      groupName: 'Chi phí khảo thí',
      description: 'Tổ chức ca thi tập trung, hội đồng sát hạch và phát hành phôi chứng chỉ VBS.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
  ];
}

/**
 * 5 Vai trò hệ thống cốt lõi khớp 100% infra/postgres/03-seed-vbs-tkv.sql
 */
export const SEED_ROLE_IDS: Record<RoleCode, string> = {
  HV: '0193b203-0000-7000-8000-000000000001',
  GV: '0193b203-0000-7000-8000-000000000002',
  CBQL: '0193b203-0000-7000-8000-000000000003',
  AD: '0193b203-0000-7000-8000-000000000004',
  LD: '0193b203-0000-7000-8000-000000000005',
};

/**
 * Tài khoản mẫu đồng bộ 100% 8 tài khoản lõi từ 03-seed-vbs-tkv.sql (0193b204-...-0001..0008)
 * kèm nhóm tài khoản UAT/E2E (0193b204-...-0101..0114) giữ tương thích ngược với Web Login Presets & E2E tests.
 */
export const SEED_USER_IDS = {
  // 8 tài khoản gốc khớp chính xác 03-seed-vbs-tkv.sql
  ADMIN_CNTT: '0193b204-0000-7000-8000-000000000001',
  LANHDAO_TKV: '0193b204-0000-7000-8000-000000000002',
  HUONG_LT: '0193b204-0000-7000-8000-000000000003',
  CBQL_HALAM_SQL: '0193b204-0000-7000-8000-000000000004',
  GV_VBS_SQL: '0193b204-0000-7000-8000-000000000005',
  GV_PARTNER_LOCAL: '0193b204-0000-7000-8000-000000000006',
  HV_HALAM_KT1: '0193b204-0000-7000-8000-000000000007', // an.nv@halamcoal.vn (/TKV/HL/KT1/)
  HV_NUIBEO: '0193b204-0000-7000-8000-000000000008', // binh.tt@nuibeocoal.vn (/TKV/NB/KT1/)

  // Tài khoản UAT / E2E giữ tương thích cho apps/web login presets & sprint1-security.e2e-spec.ts
  ADMIN_SSO: '0193b204-0000-7000-8000-000000000101',
  ADMIN_LOCAL: '0193b204-0000-7000-8000-000000000102',
  CBQL_VBS: '0193b204-0000-7000-8000-000000000103',
  CBQL_HALAM: '0193b204-0000-7000-8000-000000000104',
  CBQL_HALAM_LOCAL: '0193b204-0000-7000-8000-000000000105',
  CBQL_NUIBEO: '0193b204-0000-7000-8000-000000000106',
  GV_VBS: '0193b204-0000-7000-8000-000000000107',
  GV_LOCAL: '0193b204-0000-7000-8000-000000000108',
  HV_HALAM: '0193b204-0000-7000-8000-000000000109',
  HV_CAOSON: '0193b204-0000-7000-8000-000000000110',
  HV_LOCAL: '0193b204-0000-7000-8000-000000000111',
  HV_LOCKTEST: '0193b204-0000-7000-8000-000000000112',
  LD_TKV: '0193b204-0000-7000-8000-000000000113',
  LD_LOCAL: '0193b204-0000-7000-8000-000000000114',
} as const;

function buildUsers(): StoredUserRecord[] {
  const defaultPasswordHash = hashPasswordSync(SEED_DEFAULT_LOCAL_PASSWORD);
  const defaultMfaEnc = encryptMfaSecret(SEED_DEFAULT_TOTP_SECRET);
  const createdAt = '2026-12-01T01:00:00.000Z';

  return [
    // =========================================================================
    // A. 8 TÀI KHOẢN KHỞI TẠO CHUẨN KHỚP 100% infra/postgres/03-seed-vbs-tkv.sql
    // =========================================================================
    {
      id: SEED_USER_IDS.ADMIN_CNTT,
      employeeCode: 'TKV-VBS-0001',
      username: 'admin.cntt@vbs.edu.vn',
      email: 'admin.cntt@vbs.edu.vn',
      phone: '0912300001',
      fullName: 'Nguyễn Quốc Cường',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      positionId: SEED_POSITION_IDS.POS_CV_CNTT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'AD', scopedOrgId: null }],
      lastLoginAt: '2026-12-10T07:00:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.LANHDAO_TKV,
      employeeCode: 'TKV-HDTV-0008',
      username: 'lanhdao.tkv@vinacomin.vn',
      email: 'lanhdao.tkv@vinacomin.vn',
      phone: '0912300002',
      fullName: 'Trần Minh Đức',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.TKV,
      positionId: SEED_POSITION_IDS.POS_LD_TKV,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'LD', scopedOrgId: SEED_ORG_IDS.TKV }],
      lastLoginAt: '2026-12-10T07:05:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HUONG_LT,
      employeeCode: 'TKV-VBS-0018',
      username: 'huong.lt@vbs.edu.vn',
      email: 'huong.lt@vbs.edu.vn',
      phone: '0912300003',
      fullName: 'Lê Thu Hương',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_PDT,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [
        { role: 'CBQL', scopedOrgId: SEED_ORG_IDS.TKV },
        { role: 'HV', scopedOrgId: null },
      ],
      lastLoginAt: '2026-12-10T07:10:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.CBQL_HALAM_SQL,
      employeeCode: 'TKV-HL-0102',
      username: 'cbql.halam@vinacomin.vn',
      email: 'cbql.halam@vinacomin.vn',
      phone: '0912300004',
      fullName: 'Phạm Văn Hùng',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'CBQL', scopedOrgId: SEED_ORG_IDS.HL }],
      lastLoginAt: '2026-12-10T07:20:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.GV_VBS_SQL,
      employeeCode: 'TKV-VBS-0045',
      username: 'giangvien.vbs@vbs.edu.vn',
      email: 'giangvien.vbs@vbs.edu.vn',
      phone: '0912300005',
      fullName: 'Đặng Quang Hải',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_KQT,
      positionId: SEED_POSITION_IDS.POS_GV_CH,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'GV', scopedOrgId: null }],
      lastLoginAt: '2026-12-10T07:25:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.GV_PARTNER_LOCAL,
      employeeCode: null,
      username: 'chuyengia.atld@partner.vn',
      email: 'chuyengia.atld@partner.vn',
      phone: '0988700006',
      fullName: 'TS. Vũ Hoàng Nam',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_GV_TG,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'GV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_HALAM_KT1,
      employeeCode: '20260145',
      username: 'an.nv@halamcoal.vn',
      email: 'an.nv@halamcoal.vn',
      phone: '0912300007',
      fullName: 'Nguyễn Văn An',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL_KT1,
      positionId: SEED_POSITION_IDS.POS_CN_KTHL,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_NUIBEO,
      employeeCode: '20260289',
      username: 'binh.tt@nuibeocoal.vn',
      email: 'binh.tt@nuibeocoal.vn',
      phone: '0912300008',
      fullName: 'Trần Thị Bình',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.NB_KT1,
      positionId: SEED_POSITION_IDS.POS_CB_ATLD,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },

    // =========================================================================
    // B. TÀI KHOẢN UAT / E2E TƯƠNG THÍCH NGƯỢC (Web Login Presets & E2E Tests)
    // =========================================================================
    {
      id: SEED_USER_IDS.ADMIN_SSO,
      employeeCode: 'VBS20260001',
      username: 'admin.vbs@tkv.vn',
      email: 'admin.vbs@tkv.vn',
      phone: '0912000001',
      fullName: 'Nguyễn Minh Quản Trị',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      positionId: SEED_POSITION_IDS.POS_CV_CNTT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [
        { role: 'AD', scopedOrgId: SEED_ORG_IDS.TKV },
        { role: 'CBQL', scopedOrgId: SEED_ORG_IDS.TKV },
        { role: 'LD', scopedOrgId: SEED_ORG_IDS.VBS },
      ],
      lastLoginAt: '2026-12-10T07:30:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.ADMIN_LOCAL,
      employeeCode: 'VBS20260002',
      username: 'admin.local@vbs.edu.vn',
      email: 'admin.local@vbs.edu.vn',
      phone: '0912000002',
      fullName: 'Phạm Hoàng Hải (Quản trị CNTT)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_CV_CNTT,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [
        { role: 'AD', scopedOrgId: SEED_ORG_IDS.TKV },
        { role: 'CBQL', scopedOrgId: SEED_ORG_IDS.VBS },
      ],
      lastLoginAt: '2026-12-10T07:45:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.CBQL_VBS,
      employeeCode: 'VBS20260010',
      username: 'cbql.vbs@tkv.vn',
      email: 'cbql.vbs@tkv.vn',
      phone: '0912000010',
      fullName: 'Trần Thị Thu Hương',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_PDT,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [
        { role: 'CBQL', scopedOrgId: SEED_ORG_IDS.TKV },
        { role: 'GV', scopedOrgId: SEED_ORG_IDS.VBS },
      ],
      lastLoginAt: '2026-12-10T08:00:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.CBQL_HALAM,
      employeeCode: 'HL20260015',
      username: 'cbql.halam@tkv.vn',
      email: 'cbql.halam@tkv.vn',
      phone: '0912000015',
      fullName: 'Lê Quang Tuấn (CBQL Than Hà Lầm)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'CBQL', scopedOrgId: SEED_ORG_IDS.HL }],
      lastLoginAt: '2026-12-10T08:10:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.CBQL_HALAM_LOCAL,
      employeeCode: 'HL20260016',
      username: 'cbql.halam.local@vbs.edu.vn',
      email: 'cbql.halam.local@vbs.edu.vn',
      phone: '0912000016',
      fullName: 'Đỗ Văn Khánh (CBQL Hà Lầm - MFA)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'CBQL', scopedOrgId: SEED_ORG_IDS.HL }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.CBQL_NUIBEO,
      employeeCode: 'NB20260020',
      username: 'cbql.nuibeo@tkv.vn',
      email: 'cbql.nuibeo@tkv.vn',
      phone: '0912000020',
      fullName: 'Vũ Thị Mai (CBQL Than Núi Béo)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.NB,
      positionId: SEED_POSITION_IDS.POS_CV_QLDT,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'CBQL', scopedOrgId: SEED_ORG_IDS.NB }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.GV_VBS,
      employeeCode: 'VBS20260030',
      username: 'gv.vbs@tkv.vn',
      email: 'gv.vbs@tkv.vn',
      phone: '0912000030',
      fullName: 'TS. Hoàng Văn Nam (Giảng viên VBS)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_GV_CH,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'GV', scopedOrgId: SEED_ORG_IDS.VBS }],
      lastLoginAt: '2026-12-10T08:15:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.GV_LOCAL,
      employeeCode: null,
      username: 'gv.thinhgiang@vbs.edu.vn',
      email: 'gv.thinhgiang@vbs.edu.vn',
      phone: '0912000031',
      fullName: 'PGS.TS. Bùi Đức Thành (GV Thỉnh giảng)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_GV_TG,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'GV', scopedOrgId: SEED_ORG_IDS.VBS }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_HALAM,
      employeeCode: 'TKV20260101',
      username: 'hv.halam@tkv.vn',
      email: 'hv.halam@tkv.vn',
      phone: '0912000101',
      fullName: 'Nguyễn Văn An (Than Hà Lầm)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: '2026-12-10T08:20:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_CAOSON,
      employeeCode: 'TKV20260301',
      username: 'hv.caoson@tkv.vn',
      email: 'hv.caoson@tkv.vn',
      phone: '0912000301',
      fullName: 'Lương Minh Đức (Than Cao Sơn)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.CS,
      positionId: SEED_POSITION_IDS.POS_QD_CTPX,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_LOCAL,
      employeeCode: 'DT20260501',
      username: 'hv.doitac@vbs.edu.vn',
      email: 'hv.doitac@vbs.edu.vn',
      phone: '0912000501',
      fullName: 'Phan Thanh Tùng (Học viên Đối tác)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_KS_KTMO,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.HV_LOCKTEST,
      employeeCode: null,
      username: 'hv.locktest@vbs.edu.vn',
      email: 'hv.locktest@vbs.edu.vn',
      phone: '0912000599',
      fullName: 'Ngô Văn Thử Khóa (Tài khoản Cục bộ)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VD,
      positionId: SEED_POSITION_IDS.POS_CN_KTHL,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'HV', scopedOrgId: null }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.LD_TKV,
      employeeCode: 'TKV20260005',
      username: 'ld.vbs@tkv.vn',
      email: 'ld.vbs@tkv.vn',
      phone: '0912000005',
      fullName: 'Ngô Quốc Hưng (Ban Giám hiệu VBS)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_LD_TKV,
      authSource: 'AD_DOMAIN',
      passwordHash: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      hrSynced: true,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'LD', scopedOrgId: SEED_ORG_IDS.TKV }],
      lastLoginAt: '2026-12-10T07:00:00.000Z',
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
    {
      id: SEED_USER_IDS.LD_LOCAL,
      employeeCode: 'VBS20260006',
      username: 'ld.local@vbs.edu.vn',
      email: 'ld.local@vbs.edu.vn',
      phone: '0912000006',
      fullName: 'Đinh Quang Vinh (Lãnh đạo - MFA)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS,
      positionId: SEED_POSITION_IDS.POS_LD_TKV,
      authSource: 'LOCAL',
      passwordHash: defaultPasswordHash,
      mfaEnabled: true,
      mfaSecretEnc: defaultMfaEnc,
      hrSynced: false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: 'ACTIVE',
      roleAssignments: [{ role: 'LD', scopedOrgId: SEED_ORG_IDS.TKV }],
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    },
  ];
}

/**
 * 4 nhóm cấu hình hệ thống (branding, grading_scale, notification_templates, auth_policy)
 * đồng bộ giá trị với infra/postgres/03-seed-vbs-tkv.sql
 */
export function buildDefaultSettings(): SystemSettingsDto {
  return {
    branding: {
      systemName: 'E-Learning VBS',
      organizationName: 'Trường Quản trị Kinh doanh - Vinacomin (VBS)',
      parentGroupName: 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)',
      logoUrl: '/logo-school-round.png',
      primaryColor: '#1c498c',
      accentColor: '#D99A2B',
      supportEmail: 'daotao@vbs.edu.vn',
      supportHotline: '0203 3851 555',
      footerText: '© 2026 Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn TKV',
    },
    grading: {
      scaleType: 'SCALE_10',
      defaultPassScore: 7.0,
      roundingMode: 'TWO_DECIMALS',
      mandatoryVideoMinPct: 95,
      maxExamViolations: 3,
    },
    notifications: [
      {
        eventKey: 'ENROLLMENT_APPROVED',
        label: 'Duyệt đăng ký & Ghi danh lớp học',
        description: 'Gửi thông báo khi CBQL phê duyệt hoặc phân công học viên vào lớp đào tạo.',
        inAppEnabled: true,
        emailEnabled: true,
        subjectTemplate: '[VBS E-Learning] Xác nhận ghi danh lớp đào tạo {{className}}',
      },
      {
        eventKey: 'EXAM_REMINDER',
        label: 'Nhắc lịch ca thi sát hạch',
        description: 'Gửi thông báo nhắc trước 24 giờ và 2 giờ trước khi mở phòng thi trực tuyến.',
        inAppEnabled: true,
        emailEnabled: true,
        subjectTemplate: '[VBS E-Learning] Nhắc lịch dự thi sát hạch {{sessionName}}',
      },
      {
        eventKey: 'CERT_ISSUED',
        label: 'Phát hành chứng chỉ điện tử VBS-YYYY-XXXX',
        description: 'Thông báo kèm liên kết tra cứu QR khi chứng chỉ đào tạo được CBQL phê duyệt.',
        inAppEnabled: true,
        emailEnabled: true,
        subjectTemplate: '[VBS E-Learning] Chứng chỉ đào tạo {{certCode}} đã được cấp',
      },
      {
        eventKey: 'POST_COURSE_SURVEY',
        label: 'Khảo sát đánh giá chất lượng sau đào tạo',
        description: 'Mời học viên gửi đánh giá sao và góp ý ẩn danh sau khi kết thúc lớp học.',
        inAppEnabled: true,
        emailEnabled: false,
        subjectTemplate: '[VBS E-Learning] Mời đánh giá chất lượng khóa học {{courseTitle}}',
      },
      {
        eventKey: 'ACCOUNT_SECURITY',
        label: 'Cảnh báo bảo mật & Khóa tạm thời tài khoản (ATTT Cấp độ 2)',
        description: 'Gửi cảnh báo tức thời khi tài khoản đăng nhập sai liên tiếp hoặc đổi mật khẩu.',
        inAppEnabled: true,
        emailEnabled: true,
        subjectTemplate: '[VBS ATTT Cấp 2] Cảnh báo bảo mật tài khoản {{username}}',
      },
    ],
    authPolicy: {
      adSsoEnabled: true,
      localMfaRequired: true,
      lockoutThreshold: Number(process.env.AUTH_LOCKOUT_THRESHOLD || 5),
      lockoutDurationMinutes: Number(process.env.AUTH_LOCKOUT_DURATION_MINUTES || 15),
      accessTokenTtlMinutes: 15,
      auditRetentionMonths: 24,
    },
    updatedAt: '2026-12-10T00:00:00.000Z',
    updatedBy: 'admin.cntt@vbs.edu.vn',
  };
}

function buildInitialAuditLogs(): readonly AuditLogDto[] {
  const seeds: Array<{
    id: string;
    createdAt: string;
    actorId: string | null;
    actorUsername: string;
    actorFullName: string;
    actorOrgId: string | null;
    actorOrgName: string;
    category: AuditCategory;
    action: AuditAction;
    targetType: string;
    targetId: string;
    targetLabel: string;
    ipAddress: string;
    userAgent: string;
    changesDiff: Record<string, unknown>;
    outcome: AuditOutcome;
  }> = [
    {
      id: '0193b205-0000-7000-8000-000000000001',
      createdAt: '2026-12-10T00:00:00.000Z',
      actorId: SEED_USER_IDS.ADMIN_CNTT,
      actorUsername: 'admin.cntt@vbs.edu.vn',
      actorFullName: 'Nguyễn Quốc Cường',
      actorOrgId: SEED_ORG_IDS.VBS_CNTT,
      actorOrgName: 'Trung tâm CNTT & Học liệu số - VBS',
      category: 'SYSTEM',
      action: 'CREATE',
      targetType: 'DATABASE_SCHEMA',
      targetId: 'sprint1-attt-level2-init',
      targetLabel: 'Khởi tạo CSDL E-Learning VBS (TKV) & Cây tổ chức 42+ đơn vị thành viên chuẩn ATTT Cấp độ 2',
      ipAddress: '127.0.0.1',
      userAgent: 'PostgreSQL/16 Init Seed Runner',
      changesDiff: {
        organizations_seeded: 56,
        rbac_rules_seeded: 60,
        audit_immutability: 'ENABLED',
      },
      outcome: 'SUCCESS',
    },
    {
      id: '0193b205-0000-7000-8000-000000000002',
      createdAt: '2026-12-10T07:15:00.000Z',
      actorId: SEED_USER_IDS.ADMIN_CNTT,
      actorUsername: 'admin.cntt@vbs.edu.vn',
      actorFullName: 'Nguyễn Quốc Cường',
      actorOrgId: SEED_ORG_IDS.VBS_CNTT,
      actorOrgName: 'Trung tâm CNTT & Học liệu số - VBS',
      category: 'RBAC',
      action: 'APPROVE',
      targetType: 'RBAC_MATRIX',
      targetId: 'rbac_matrix_5x12',
      targetLabel: 'Khởi tạo & khóa bảo vệ ma trận phân quyền chuẩn 5 vai trò × 12 nhóm quyền',
      ipAddress: '10.20.1.15',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0',
      changesDiff: {
        summary: 'Thiết lập Data Scope A/T/O/S/NONE chuẩn ATTT Cấp độ 2, thu hồi quyền sửa/xóa Audit Log.',
        after: { roles: 5, permissions: 12, auditLogImmutable: true },
      },
      outcome: 'SUCCESS',
    },
    {
      id: '0193b205-0000-7000-8000-000000000003',
      createdAt: '2026-12-10T08:10:00.000Z',
      actorId: SEED_USER_IDS.CBQL_HALAM_SQL,
      actorUsername: 'cbql.halam@vinacomin.vn',
      actorFullName: 'Phạm Văn Hùng',
      actorOrgId: SEED_ORG_IDS.HL,
      actorOrgName: 'Công ty Cổ phần Than Hà Lầm - Vinacomin',
      category: 'AUTH',
      action: 'LOGIN',
      targetType: 'SESSION',
      targetId: SEED_USER_IDS.CBQL_HALAM_SQL,
      targetLabel: 'Đăng nhập SSO qua AD-Domain TKV (Phạm vi cây đơn vị /TKV/HL/)',
      ipAddress: '10.42.12.88',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      changesDiff: {
        summary: 'Xác thực SSO AD-Domain thành công.',
        after: { authSource: 'AD_DOMAIN', activeRole: 'CBQL', orgPath: '/TKV/HL/' },
      },
      outcome: 'SUCCESS',
    },
  ];

  let prevHash = AUDIT_GENESIS_HASH;
  const frozenLogs: AuditLogDto[] = [];
  for (const item of seeds) {
    const integrityHash = computeAuditIntegrityHash({
      previousHash: prevHash,
      id: item.id,
      createdAt: item.createdAt,
      actorId: item.actorId,
      actorUsername: item.actorUsername,
      category: item.category,
      action: item.action,
      targetType: item.targetType,
      targetId: item.targetId,
      outcome: item.outcome,
      changesDiff: item.changesDiff,
    });
    prevHash = integrityHash;
    const entry: AuditLogDto = Object.freeze({
      ...item,
      changesDiff: Object.freeze({ ...item.changesDiff }),
      integrityHash,
    });
    frozenLogs.push(entry);
  }
  return frozenLogs;
}

let cachedSnapshotTemplate: SeedDatabaseSnapshot | null = null;

export function createSeedSnapshot(): SeedDatabaseSnapshot {
  if (!cachedSnapshotTemplate) {
    cachedSnapshotTemplate = {
      organizations: buildOrganizations(),
      positions: buildPositions(),
      topics: buildTopics(),
      costTypes: buildCostTypes(),
      users: buildUsers(),
      rbacMatrix: cloneDefaultRbacMatrix(),
      rbacUpdatedAt: '2026-12-10T07:15:00.000Z',
      rbacUpdatedBy: 'admin.cntt@vbs.edu.vn',
      settings: buildDefaultSettings(),
      auditLogs: buildInitialAuditLogs(),
    };
  }

  return {
    organizations: cachedSnapshotTemplate.organizations.map((o) => ({ ...o })),
    positions: cachedSnapshotTemplate.positions.map((p) => ({ ...p })),
    topics: cachedSnapshotTemplate.topics.map((t) => ({ ...t })),
    costTypes: cachedSnapshotTemplate.costTypes.map((c) => ({ ...c })),
    users: cachedSnapshotTemplate.users.map((u) => ({
      ...u,
      roleAssignments: u.roleAssignments.map((ra) => ({ ...ra })),
    })),
    rbacMatrix: {
      HV: { ...cachedSnapshotTemplate.rbacMatrix.HV },
      GV: { ...cachedSnapshotTemplate.rbacMatrix.GV },
      CBQL: { ...cachedSnapshotTemplate.rbacMatrix.CBQL },
      AD: { ...cachedSnapshotTemplate.rbacMatrix.AD },
      LD: { ...cachedSnapshotTemplate.rbacMatrix.LD },
    },
    rbacUpdatedAt: cachedSnapshotTemplate.rbacUpdatedAt,
    rbacUpdatedBy: cachedSnapshotTemplate.rbacUpdatedBy,
    settings: JSON.parse(JSON.stringify(cachedSnapshotTemplate.settings)) as SystemSettingsDto,
    auditLogs: [...cachedSnapshotTemplate.auditLogs],
  };
}
