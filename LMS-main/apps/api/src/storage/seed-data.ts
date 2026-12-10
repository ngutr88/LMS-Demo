import {
  AccountStatus,
  AuditAction,
  AuditCategory,
  AuditLogDto,
  AuditOutcome,
  AuthSource,
  CatalogItemDto,
  cloneDefaultRbacMatrix,
  normalizeMaterializedPath,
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

export const SEED_ORG_IDS = {
  TKV: '0193b000-0000-7000-8000-000000000001',
  VBS: '0193b000-0000-7000-8000-000000000002',
  HL: '0193b000-0000-7000-8000-000000000003',
  NB: '0193b000-0000-7000-8000-000000000004',
  CS: '0193b000-0000-7000-8000-000000000005',
  VD: '0193b000-0000-7000-8000-000000000006',
  MK: '0193b000-0000-7000-8000-000000000007',
  DH: '0193b000-0000-7000-8000-000000000008',
  CO: '0193b000-0000-7000-8000-000000000009',
  HG: '0193b000-0000-7000-8000-000000000010',
  DL: '0193b000-0000-7000-8000-000000000011',
  KS: '0193b000-0000-7000-8000-000000000012',
  HCM: '0193b000-0000-7000-8000-000000000013',
  CKHG: '0193b000-0000-7000-8000-000000000014',
  VBS_PDT: '0193b000-0000-7000-8000-000000000101',
  VBS_CNTT: '0193b000-0000-7000-8000-000000000102',
  HL_KT1: '0193b000-0000-7000-8000-000000000103',
  HL_TG1: '0193b000-0000-7000-8000-000000000104',
  NB_KT2: '0193b000-0000-7000-8000-000000000105',
  CS_VT1: '0193b000-0000-7000-8000-000000000106',
  VD_DL1: '0193b000-0000-7000-8000-000000000107',
} as const;

function makeOrgUuid(seq: number): string {
  return `0193b000-0000-7000-8000-${String(seq).padStart(12, '0')}`;
}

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

  // Trường VBS + 44 đơn vị thành viên Tập đoàn TKV (45 đơn vị cấp 2)
  const level2Specs: Array<{ id?: string; code: string; name: string; syncSource?: SyncSource }> = [
    { id: SEED_ORG_IDS.VBS, code: 'VBS', name: 'Trường Quản trị Kinh doanh Vinacomin (VBS)' },
    { id: SEED_ORG_IDS.HL, code: 'HL', name: 'Công ty CP Than Hà Lầm - Vinacomin' },
    { id: SEED_ORG_IDS.NB, code: 'NB', name: 'Công ty CP Than Núi Béo - Vinacomin' },
    { id: SEED_ORG_IDS.CS, code: 'CS', name: 'Công ty CP Than Cao Sơn - TKV' },
    { id: SEED_ORG_IDS.VD, code: 'VD', name: 'Công ty CP Than Vàng Danh - Vinacomin' },
    { id: SEED_ORG_IDS.MK, code: 'MK', name: 'Công ty Than Mạo Khê - TKV' },
    { id: SEED_ORG_IDS.DH, code: 'DH', name: 'Công ty Than Dương Huy - TKV' },
    { id: SEED_ORG_IDS.CO, code: 'CO', name: 'Công ty Tuyển than Cửa Ông - TKV' },
    { id: SEED_ORG_IDS.HG, code: 'HG', name: 'Công ty Than Hòn Gai - TKV' },
    { id: SEED_ORG_IDS.DL, code: 'DL', name: 'Tổng Công ty Điện lực - TKV' },
    { id: SEED_ORG_IDS.KS, code: 'KS', name: 'Tổng Công ty Khoáng sản - TKV' },
    { id: SEED_ORG_IDS.HCM, code: 'HCM', name: 'Tổng Công ty Công nghiệp Hóa chất mỏ - Vinacomin' },
    { id: SEED_ORG_IDS.CKHG, code: 'CKHG', name: 'Công ty CP Cơ khí Hòn Gai - Vinacomin' },
    { code: 'HT', name: 'Công ty CP Than Hà Tu - Vinacomin' },
    { code: 'DNCS', name: 'Công ty CP Than Đèo Nai - Cọc Sáu - TKV' },
    { code: 'TN', name: 'Công ty Than Thống Nhất - TKV' },
    { code: 'QH', name: 'Công ty Than Quang Hanh - TKV' },
    { code: 'HLG', name: 'Công ty Than Hạ Long - TKV' },
    { code: 'UB', name: 'Công ty Than Uông Bí - TKV' },
    { code: 'NM', name: 'Công ty Than Nam Mẫu - TKV' },
    { code: 'KC', name: 'Công ty Than Khe Chàm - TKV' },
    { code: 'MD', name: 'Công ty CP Than Mông Dương - Vinacomin' },
    { code: 'KVCP', name: 'Công ty Kho vận và Cảng Cẩm Phả - Vinacomin' },
    { code: 'KVDB', name: 'Công ty Kho vận Đá Bạc - Vinacomin' },
    { code: 'TTHG', name: 'Công ty Tuyển than Hòn Gai - Vinacomin' },
    { code: 'MVB', name: 'Công ty Công nghiệp Mỏ Việt Bắc TKV - CTCP' },
    { code: 'TND', name: 'Công ty Than Nội địa - TKV' },
    { code: 'KTMB', name: 'Công ty CP Kinh doanh Than Miền Bắc - Vinacomin' },
    { code: 'KTMN', name: 'Công ty CP Kinh doanh Than Miền Nam - Vinacomin' },
    { code: 'XNK', name: 'Công ty CP Xuất nhập khẩu Than - Vinacomin' },
    { code: 'NLD', name: 'Công ty Nhôm Lâm Đồng - TKV' },
    { code: 'NDN', name: 'Công ty Nhôm Đắk Nông - TKV' },
    { code: 'DSQ', name: 'Công ty Đồng Sin Quyền Lào Cai - TKV' },
    { code: 'CTM', name: 'Công ty CP Chế tạo máy - Vinacomin' },
    { code: 'CKMK', name: 'Công ty CP Cơ khí Mạo Khê - Vinacomin' },
    { code: 'CKOT', name: 'Công ty CP Cơ khí Ô tô Uông Bí' },
    { code: 'DCM', name: 'Công ty CP Địa chất Mỏ - TKV' },
    { code: 'TVM', name: 'Công ty CP Tư vấn Đầu tư Mỏ và Công nghiệp - Vinacomin' },
    { code: 'VKHCN', name: 'Viện Khoa học Công nghệ Mỏ - Vinacomin' },
    { code: 'THM', name: 'Công ty CP Tin học, Công nghệ, Môi trường - Vinacomin' },
    { code: 'MTTKV', name: 'Công ty TNHH MTV Môi trường - TKV' },
    { code: 'CCCM', name: 'Trung tâm Cấp cứu Mỏ - Vinacomin' },
    { code: 'CDTKV', name: 'Trường Cao đẳng Than - Khoáng sản Việt Nam' },
    { code: 'YTMK', name: 'Trung tâm Y tế Than khu vực Mạo Khê' },
    { code: 'VTTM', name: 'Công ty CP Vận tải và Đưa đón Thợ mỏ - Vinacomin' },
  ];

  let autoSeq = 15;
  const level2: OrganizationDto[] = level2Specs.map((spec) => {
    const id = spec.id ?? makeOrgUuid(autoSeq++);
    return {
      id,
      code: spec.code,
      name: spec.name,
      parentId: SEED_ORG_IDS.TKV,
      materializedPath: normalizeMaterializedPath(`/TKV/${spec.code}/`),
      level: 2,
      syncSource: spec.syncSource ?? 'HR_TKV',
    };
  });

  // Phòng ban & Công trường / Phân xưởng cấp 3 để kiểm thử sâu Data Scope T
  const level3: OrganizationDto[] = [
    {
      id: SEED_ORG_IDS.VBS_PDT,
      code: 'VBS-PDT',
      name: 'Phòng Đào tạo & Khảo thí VBS',
      parentId: SEED_ORG_IDS.VBS,
      materializedPath: '/TKV/VBS/VBS-PDT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.VBS_CNTT,
      code: 'VBS-CNTT',
      name: 'Bộ phận CNTT & Học liệu số VBS',
      parentId: SEED_ORG_IDS.VBS,
      materializedPath: '/TKV/VBS/VBS-CNTT/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_KT1,
      code: 'KT1',
      name: 'Công trường Khai thác Hầm lò 1 - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/KT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.HL_TG1,
      code: 'TG1',
      name: 'Công trường Thông gió - Thoát nước - Than Hà Lầm',
      parentId: SEED_ORG_IDS.HL,
      materializedPath: '/TKV/HL/TG1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.NB_KT2,
      code: 'NB-KT2',
      name: 'Công trường Khai thác 2 - Than Núi Béo',
      parentId: SEED_ORG_IDS.NB,
      materializedPath: '/TKV/NB/NB-KT2/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.CS_VT1,
      code: 'CS-VT1',
      name: 'Công trường Vận tải Lộ thiên 1 - Than Cao Sơn',
      parentId: SEED_ORG_IDS.CS,
      materializedPath: '/TKV/CS/CS-VT1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
    {
      id: SEED_ORG_IDS.VD_DL1,
      code: 'VD-DL1',
      name: 'Phân xưởng Đào lò 1 - Than Vàng Danh',
      parentId: SEED_ORG_IDS.VD,
      materializedPath: '/TKV/VD/VD-DL1/',
      level: 3,
      syncSource: 'HR_TKV',
    },
  ];

  return [root, ...level2, ...level3];
}

export const SEED_POSITION_IDS = {
  CNKT: '0193b100-0000-7000-8000-000000000001',
  KSM: '0193b100-0000-7000-8000-000000000002',
  QD: '0193b100-0000-7000-8000-000000000003',
  ATLD: '0193b100-0000-7000-8000-000000000004',
  CVDT: '0193b100-0000-7000-8000-000000000005',
  GV: '0193b100-0000-7000-8000-000000000006',
  CNTT: '0193b100-0000-7000-8000-000000000007',
  TP: '0193b100-0000-7000-8000-000000000008',
  LD: '0193b100-0000-7000-8000-000000000009',
} as const;

function buildPositions(): PositionDto[] {
  return [
    {
      id: SEED_POSITION_IDS.CNKT,
      code: 'POS-CNKT',
      name: 'Công nhân Khai thác & Cơ điện Mỏ',
      groupName: 'Kỹ thuật & Sản xuất mỏ',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.KSM,
      code: 'POS-KSM',
      name: 'Kỹ sư Khai thác & Thông gió Mỏ',
      groupName: 'Kỹ thuật & Sản xuất mỏ',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.QD,
      code: 'POS-QD',
      name: 'Quản đốc Phân xưởng / Công trường',
      groupName: 'Quản lý cấp cơ sở',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.ATLD,
      code: 'POS-ATLD',
      name: 'Cán bộ An toàn - Vệ sinh lao động',
      groupName: 'An toàn & Môi trường',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.CVDT,
      code: 'POS-CVDT',
      name: 'Chuyên viên Quản lý Đào tạo',
      groupName: 'Nghiệp vụ Đào tạo',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.GV,
      code: 'POS-GV',
      name: 'Giảng viên Cơ hữu / Thỉnh giảng',
      groupName: 'Giảng dạy & Học thuật',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.CNTT,
      code: 'POS-CNTT',
      name: 'Chuyên viên Quản trị Hệ thống CNTT',
      groupName: 'Công nghệ thông tin',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.TP,
      code: 'POS-TP',
      name: 'Trưởng phòng / Phó Trưởng phòng',
      groupName: 'Quản lý cấp trung',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
    {
      id: SEED_POSITION_IDS.LD,
      code: 'POS-LD',
      name: 'Ban Giám hiệu / Ban Giám đốc Đơn vị',
      groupName: 'Lãnh đạo điều hành',
      syncSource: 'HR_TKV',
      status: 'ACTIVE',
    },
  ];
}

function buildTopics(): CatalogItemDto[] {
  const now = '2026-12-10T08:00:00.000Z';
  return [
    {
      id: '0193b200-0000-7000-8000-000000000001',
      type: 'topics',
      code: 'TOP-ATLD',
      name: 'An toàn vệ sinh lao động Nhóm 1–6 (Sát hạch định kỳ)',
      category: 'An toàn & Kỹ thuật mỏ',
      description: 'Đào tạo và sát hạch bắt buộc theo quy định pháp luật và quy chuẩn an toàn TKV.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000002',
      type: 'topics',
      code: 'TOP-TGHL',
      name: 'Thông gió hầm lò & Phòng chống cháy nổ khí Mê-tan',
      category: 'An toàn & Kỹ thuật mỏ',
      description: 'Chuyên đề kiểm soát khí mỏ, vận hành trạm quạt gió và quy trình tự cứu hầm lò.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000003',
      type: 'topics',
      code: 'TOP-CHM',
      name: 'Cứu hộ mỏ & Ứng phó sự cố khẩn cấp',
      category: 'An toàn & Kỹ thuật mỏ',
      description: 'Diễn tập phương án thủ tiêu sự cố và cấp cứu ban đầu tại khai trường.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000004',
      type: 'topics',
      code: 'TOP-NBT',
      name: 'Bồi dưỡng & Thi Nâng bậc Công nhân Kỹ thuật',
      category: 'Kỹ thuật & Nâng bậc thợ',
      description: 'Bồi dưỡng lý thuyết và tay nghề nâng bậc thợ khai thác, cơ điện, vận tải mỏ.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000005',
      type: 'topics',
      code: 'TOP-QTKD',
      name: 'Quản trị doanh nghiệp & Điều hành sản xuất mỏ hiện đại',
      category: 'Quản trị & Kinh doanh',
      description: 'Chương trình bồi dưỡng cán bộ quản lý cấp phòng, quản đốc và giám đốc đơn vị.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000006',
      type: 'topics',
      code: 'TOP-CDS',
      name: 'Chuyển đổi số, Tự động hóa mỏ & An toàn thông tin',
      category: 'Công nghệ & Chuyển đổi số',
      description: 'Nâng cao năng lực số và nhận thức ATTT Cấp độ 2 trong toàn Tập đoàn TKV.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b200-0000-7000-8000-000000000007',
      type: 'topics',
      code: 'TOP-VHDN',
      name: 'Chính trị & Văn hóa doanh nghiệp "Kỷ luật và Đồng tâm"',
      category: 'Chính trị & Văn hóa DN',
      description: 'Đào tạo hội nhập nhân sự mới và bồi dưỡng truyền thống ngành Than - Khoáng sản.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
  ];
}

function buildCostTypes(): CatalogItemDto[] {
  const now = '2026-12-10T08:00:00.000Z';
  return [
    {
      id: '0193b300-0000-7000-8000-000000000001',
      type: 'cost-types',
      code: 'COST-INSTRUCTOR',
      name: 'Thù lao & công tác phí Giảng viên',
      category: 'INSTRUCTOR',
      description: 'Chi phí giảng dạy, biên soạn đề thi, chấm bài cho giảng viên nội bộ & thỉnh giảng.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b300-0000-7000-8000-000000000002',
      type: 'cost-types',
      code: 'COST-MATERIAL',
      name: 'Học liệu số, gói SCORM & Vật tư thực hành',
      category: 'MATERIAL_EQUIP',
      description: 'Chi phí sản xuất video bài giảng HLS, học liệu SCORM và thiết bị mô phỏng an toàn.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b300-0000-7000-8000-000000000003',
      type: 'cost-types',
      code: 'COST-VENUE',
      name: 'Hội trường, thao trường huấn luyện & Hậu cần lớp học',
      category: 'VENUE_OTHER',
      description: 'Chi phí tổ chức lớp trực tiếp/kết hợp, đi lại và lưu trú học viên các đơn vị xa.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
    {
      id: '0193b300-0000-7000-8000-000000000004',
      type: 'cost-types',
      code: 'COST-CERT',
      name: 'Sát hạch, phôi & Cấp phát chứng chỉ đào tạo',
      category: 'VENUE_OTHER',
      description: 'Chi phí tổ chức ca thi tập trung và phát hành chứng chỉ VBS-YYYY-XXXX.',
      syncSource: 'MANUAL',
      status: 'ACTIVE',
      updatedAt: now,
    },
  ];
}

export const SEED_USER_IDS = {
  ADMIN_SSO: '0193b400-0000-7000-8000-000000000001',
  ADMIN_LOCAL: '0193b400-0000-7000-8000-000000000002',
  CBQL_VBS: '0193b400-0000-7000-8000-000000000003',
  CBQL_HALAM: '0193b400-0000-7000-8000-000000000004',
  CBQL_HALAM_LOCAL: '0193b400-0000-7000-8000-000000000005',
  CBQL_NUIBEO: '0193b400-0000-7000-8000-000000000006',
  GV_VBS: '0193b400-0000-7000-8000-000000000007',
  GV_LOCAL: '0193b400-0000-7000-8000-000000000008',
  HV_HALAM: '0193b400-0000-7000-8000-000000000009',
  HV_HALAM_KT1: '0193b400-0000-7000-8000-000000000010',
  HV_NUIBEO: '0193b400-0000-7000-8000-000000000011',
  HV_CAOSON: '0193b400-0000-7000-8000-000000000012',
  HV_LOCAL: '0193b400-0000-7000-8000-000000000013',
  HV_LOCKTEST: '0193b400-0000-7000-8000-000000000014',
  LD_TKV: '0193b400-0000-7000-8000-000000000015',
  LD_LOCAL: '0193b400-0000-7000-8000-000000000016',
} as const;

function buildUsers(): StoredUserRecord[] {
  const defaultPasswordHash = hashPasswordSync(SEED_DEFAULT_LOCAL_PASSWORD);
  const defaultMfaEnc = encryptMfaSecret(SEED_DEFAULT_TOTP_SECRET);
  const createdAt = '2026-12-01T01:00:00.000Z';

  return [
    {
      id: SEED_USER_IDS.ADMIN_SSO,
      employeeCode: 'VBS20260001',
      username: 'admin.vbs@tkv.vn',
      email: 'admin.vbs@tkv.vn',
      phone: '0912000001',
      fullName: 'Nguyễn Minh Quản Trị',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.VBS_CNTT,
      positionId: SEED_POSITION_IDS.CNTT,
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
      positionId: SEED_POSITION_IDS.CNTT,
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
      positionId: SEED_POSITION_IDS.CVDT,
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
      positionId: SEED_POSITION_IDS.CVDT,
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
      positionId: SEED_POSITION_IDS.CVDT,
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
      positionId: SEED_POSITION_IDS.CVDT,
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
      positionId: SEED_POSITION_IDS.GV,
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
      positionId: SEED_POSITION_IDS.GV,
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
      fullName: 'Nguyễn Văn An',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL,
      positionId: SEED_POSITION_IDS.KSM,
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
      id: SEED_USER_IDS.HV_HALAM_KT1,
      employeeCode: 'TKV20260102',
      username: 'hv.kt1.halam@tkv.vn',
      email: 'hv.kt1.halam@tkv.vn',
      phone: '0912000102',
      fullName: 'Đặng Quốc Bảo (Công trường KT1 - Hà Lầm)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.HL_KT1,
      positionId: SEED_POSITION_IDS.CNKT,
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
      employeeCode: 'TKV20260201',
      username: 'hv.nuibeo@tkv.vn',
      email: 'hv.nuibeo@tkv.vn',
      phone: '0912000201',
      fullName: 'Trần Thị Bình (Than Núi Béo)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.NB,
      positionId: SEED_POSITION_IDS.ATLD,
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
      id: SEED_USER_IDS.HV_CAOSON,
      employeeCode: 'TKV20260301',
      username: 'hv.caoson@tkv.vn',
      email: 'hv.caoson@tkv.vn',
      phone: '0912000301',
      fullName: 'Lương Minh Đức (Than Cao Sơn)',
      avatarUrl: null,
      orgId: SEED_ORG_IDS.CS,
      positionId: SEED_POSITION_IDS.QD,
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
      positionId: SEED_POSITION_IDS.KSM,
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
      positionId: SEED_POSITION_IDS.CNKT,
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
      positionId: SEED_POSITION_IDS.LD,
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
      positionId: SEED_POSITION_IDS.LD,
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

function buildDefaultSettings(): SystemSettingsDto {
  return {
    branding: {
      systemName: 'Hệ thống Quản lý Đào tạo Trực tuyến E-Learning VBS',
      organizationName: 'Trường Quản trị Kinh doanh Vinacomin (VBS)',
      parentGroupName: 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV)',
      logoUrl: '/logo-school-round.png',
      primaryColor: '#1c498c',
      accentColor: '#D99A2B',
      supportEmail: 'cntt-daotao@vbs.edu.vn',
      supportHotline: '0203 385 6888',
      footerText:
        '© 2026 Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV). Chuẩn ATTT Cấp độ 2.',
    },
    grading: {
      scaleType: 'SCALE_10',
      defaultPassScore: 7.0,
      roundingMode: 'ONE_DECIMAL',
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
        description: 'Gửi thông báo nhắc trước 24 giờ và 60 phút trước khi mở phòng thi trực tuyến.',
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
    updatedAt: '2026-12-10T07:00:00.000Z',
    updatedBy: 'admin.vbs@tkv.vn',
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
      id: '0193b500-0000-7000-8000-000000000001',
      createdAt: '2026-12-10T07:00:00.000Z',
      actorId: SEED_USER_IDS.ADMIN_SSO,
      actorUsername: 'admin.vbs@tkv.vn',
      actorFullName: 'Nguyễn Minh Quản Trị',
      actorOrgId: SEED_ORG_IDS.VBS_CNTT,
      actorOrgName: 'Bộ phận CNTT & Học liệu số VBS',
      category: 'SYSTEM',
      action: 'UPDATE',
      targetType: 'HR_TKV_SYNC',
      targetId: 'hr-sync-20261210',
      targetLabel: 'Đồng bộ định kỳ cây tổ chức 42+ đơn vị & nhân sự từ HR-TKV',
      ipAddress: '10.20.1.15',
      userAgent: 'VBS-HR-Sync-Worker/1.0',
      changesDiff: {
        summary: 'Đồng bộ thành công 53 đầu mối tổ chức TKV và danh mục chức danh chuẩn.',
        after: { organizationsSynced: 53, positionsSynced: 9, hrSyncedFlag: true },
      },
      outcome: 'SUCCESS',
    },
    {
      id: '0193b500-0000-7000-8000-000000000002',
      createdAt: '2026-12-10T07:15:00.000Z',
      actorId: SEED_USER_IDS.ADMIN_SSO,
      actorUsername: 'admin.vbs@tkv.vn',
      actorFullName: 'Nguyễn Minh Quản Trị',
      actorOrgId: SEED_ORG_IDS.VBS_CNTT,
      actorOrgName: 'Bộ phận CNTT & Học liệu số VBS',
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
      id: '0193b500-0000-7000-8000-000000000003',
      createdAt: '2026-12-10T08:10:00.000Z',
      actorId: SEED_USER_IDS.CBQL_HALAM,
      actorUsername: 'cbql.halam@tkv.vn',
      actorFullName: 'Lê Quang Tuấn (CBQL Than Hà Lầm)',
      actorOrgId: SEED_ORG_IDS.HL,
      actorOrgName: 'Công ty CP Than Hà Lầm - Vinacomin',
      category: 'AUTH',
      action: 'LOGIN',
      targetType: 'SESSION',
      targetId: SEED_USER_IDS.CBQL_HALAM,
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
      rbacUpdatedBy: 'admin.vbs@tkv.vn',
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
