import * as crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parse as parseCsvSync } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import {
  AuthSource,
  CatalogItemDto,
  CatalogType,
  CreateUserDto,
  CreateUserSchema,
  HR_SYNCED_READONLY_FIELDS,
  HrSyncResultDto,
  ImportUserRowDto,
  ImportUsersErrorItemDto,
  ImportUsersRequestDto,
  ImportUsersResultDto,
  isOrgPathInTree,
  OrganizationTreeNodeDto,
  PaginationMeta,
  PERMISSION_DEFINITIONS,
  RbacMatrixDto,
  ROLE_DESCRIPTIONS_VN,
  ROLE_LABELS_VN,
  RoleCode,
  ROLES,
  SystemSettingsDto,
  UpdateRbacMatrixSchema,
  UpdateSystemSettingsDto,
  UpdateUserDto,
  UpdateUserSchema,
  UpsertCatalogItemDto,
  UpsertCatalogItemSchema,
  UserDto,
  UserListQueryParams,
  UserRoleAssignmentDto,
} from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import {
  encryptMfaSecret,
  generateBase32Secret,
  hashPassword,
} from '../../common/crypto.util';
import { ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { LmsStoreService } from '../../storage/lms-store.service';
import { SEED_DEFAULT_LOCAL_PASSWORD } from '../../storage/seed-data';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import { HR_SYNC_ADAPTER_TOKEN, HrSyncAdapter } from './adapters/hr-sync.adapter';

@Injectable()
export class IamOrgService {
  constructor(
    private readonly store: LmsStoreService,
    private readonly auditLogService: AuditLogService,
    @Inject(HR_SYNC_ADAPTER_TOKEN) private readonly hrSyncAdapter: HrSyncAdapter,
  ) {}

  // =========================================================================
  // 1. USERS LIST, CREATE, UPDATE, IMPORT & HR-TKV SYNC (FR-ADM-02)
  // =========================================================================

  public async listUsers(
    query: UserListQueryParams,
    scope: ScopeContext,
  ): Promise<{ items: UserDto[]; meta: PaginationMeta }> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 20));

    let filterOrgPath: string | null = null;
    if (query.orgId && query.orgId.trim()) {
      const targetOrg =
        this.store.getOrganizationById(query.orgId.trim()) ||
        this.store.getOrganizationByCode(query.orgId.trim());
      if (!targetOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị thành viên đã chọn.');
      }
      // Chống IDOR: Nếu người gọi truyền orgId ngoài cây đơn vị được cấp -> chặn 403 DATA_SCOPE_FORBIDDEN
      await scope.assertCanAccessOrg(targetOrg.id, targetOrg.materializedPath);
      filterOrgPath = targetOrg.materializedPath;
    }

    const searchQuery = query.search?.trim();

    const visibleDtos: UserDto[] = [];
    for (const rec of this.store.getAllUserRecords()) {
      const userOrg = this.store.getOrganizationById(rec.orgId);
      const userOrgPath = userOrg?.materializedPath ?? '/TKV/';

      // Lọc theo phạm vi DataScope (A / T / O / S)
      if (!scope.canAccessUser(rec.id, rec.orgId, userOrgPath)) {
        continue;
      }

      // Lọc theo cây đơn vị con khi truyền orgId
      if (filterOrgPath && !isOrgPathInTree(filterOrgPath, userOrgPath)) {
        continue;
      }

      if (query.role && !rec.roleAssignments.some((ra) => ra.role === query.role)) {
        continue;
      }
      if (query.authSource && rec.authSource !== query.authSource) {
        continue;
      }
      if (query.status && rec.status !== query.status) {
        continue;
      }

      const dto = this.store.toUserDto(rec);

      if (searchQuery) {
        const haystack = [
          dto.fullName,
          dto.username,
          dto.email ?? '',
          dto.employeeCode ?? '',
          dto.phone ?? '',
          dto.orgName ?? '',
          dto.orgCode ?? '',
          dto.positionName ?? '',
        ].join(' ');
        const lowerHay = haystack.toLocaleLowerCase('vi');
        const lowerNeedle = searchQuery.toLocaleLowerCase('vi');
        if (!lowerHay.includes(lowerNeedle) && !matchesSearchVN(haystack, searchQuery)) {
          continue;
        }
      }

      visibleDtos.push(dto);
    }

    const totalItems = visibleDtos.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const offset = (page - 1) * limit;
    const items = visibleDtos.slice(offset, offset + limit);

    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
      },
    };
  }

  public async getUserById(userId: string, scope: ScopeContext): Promise<UserDto> {
    const rec = this.store.findUserRecordById(userId);
    if (!rec) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
    }
    const org = this.store.getOrganizationById(rec.orgId);
    await scope.assertCanAccessUser(rec.id, rec.orgId, org?.materializedPath ?? '/TKV/');
    return this.store.toUserDto(rec);
  }

  private async normalizeAndValidateRoleAssignments(
    roles: RoleCode[],
    explicitAssignments: Array<{ role: RoleCode; scopedOrgId?: string | null }> | undefined,
    scope: ScopeContext,
  ): Promise<UserRoleAssignmentDto[]> {
    if (scope.activeRole !== 'AD' && roles.includes('AD')) {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        'Chỉ Quản trị Hệ thống (AD) mới được phép gán vai trò Quản trị Hệ thống.',
      );
    }

    const map = new Map<RoleCode, string | null>();
    for (const r of roles) {
      map.set(r, null);
    }
    if (explicitAssignments) {
      for (const item of explicitAssignments) {
        if (scope.activeRole !== 'AD' && item.role === 'AD') {
          throw new AppException(
            'RBAC_PERMISSION_DENIED',
            'Chỉ Quản trị Hệ thống (AD) mới được phép gán vai trò Quản trị Hệ thống.',
          );
        }
        if (item.scopedOrgId) {
          const scopedOrg = this.store.getOrganizationById(item.scopedOrgId);
          if (!scopedOrg) {
            throw new AppException('RESOURCE_NOT_FOUND', 'Đơn vị phạm vi (scopedOrgId) không tồn tại.');
          }
          await scope.assertCanAccessOrg(scopedOrg.id, scopedOrg.materializedPath);
        }
        map.set(item.role, item.scopedOrgId ?? null);
      }
    }

    return Array.from(map.entries()).map(([role, scopedOrgId]) => ({
      role,
      scopedOrgId,
    }));
  }

  public async createUser(
    rawInput: CreateUserDto,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<UserDto> {
    const dto = CreateUserSchema.parse(rawInput);

    const targetOrg =
      this.store.getOrganizationById(dto.orgId) ||
      this.store.getOrganizationByCode(dto.orgId);
    if (!targetOrg) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị trực thuộc đã chọn.');
    }

    await scope.assertCanAccessOrg(targetOrg.id, targetOrg.materializedPath);

    if (this.store.findUserRecordByUsername(dto.username)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Tên đăng nhập '${dto.username}' đã tồn tại trên hệ thống.`,
      );
    }
    if (dto.email && this.store.findUserRecordByEmail(dto.email)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Địa chỉ email '${dto.email}' đã được sử dụng bởi tài khoản khác.`,
      );
    }
    if (dto.employeeCode && this.store.findUserRecordByEmployeeCode(dto.employeeCode)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã nhân viên '${dto.employeeCode}' đã tồn tại trên hệ thống.`,
      );
    }

    if (dto.positionId && !this.store.getPositionById(dto.positionId)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Chức danh đã chọn không tồn tại.');
    }

    const roleAssignments = await this.normalizeAndValidateRoleAssignments(
      dto.roles,
      dto.roleAssignments,
      scope,
    );

    const isLocal = dto.authSource === 'LOCAL';
    const mfaEnabled = isLocal ? (dto.mfaEnabled ?? true) : false;
    const passwordHash = isLocal
      ? await hashPassword(dto.password || SEED_DEFAULT_LOCAL_PASSWORD)
      : null;
    const mfaSecretEnc = isLocal ? encryptMfaSecret(generateBase32Secret()) : null;

    const now = new Date().toISOString();
    const created = await this.store.insertUserRecord({
      id: crypto.randomUUID(),
      employeeCode: dto.employeeCode ?? null,
      username: dto.username,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
      fullName: dto.fullName,
      avatarUrl: null,
      orgId: targetOrg.id,
      positionId: dto.positionId ?? null,
      authSource: dto.authSource,
      passwordHash,
      mfaEnabled,
      mfaSecretEnc,
      hrSynced: dto.hrSynced ?? false,
      failedLoginCount: 0,
      lockedUntil: null,
      status: dto.status,
      roleAssignments,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const createdDto = this.store.toUserDto(created);

    await this.auditLogService.append({
      ...actor,
      category: 'USER',
      action: 'CREATE',
      targetType: 'USER_ACCOUNT',
      targetId: created.id,
      targetLabel: `Tạo mới tài khoản '${created.username}' (${created.fullName} — ${targetOrg.name})`,
      changesDiff: {
        summary: `Khởi tạo tài khoản nguồn ${created.authSource} với vai trò [${createdDto.roles.join(', ')}].`,
        before: null,
        after: {
          username: created.username,
          fullName: created.fullName,
          orgCode: targetOrg.code,
          authSource: created.authSource,
          mfaEnabled: created.mfaEnabled,
          roles: createdDto.roles,
          status: created.status,
        },
      },
      outcome: 'SUCCESS',
    });

    return createdDto;
  }

  public async updateUser(
    userId: string,
    rawInput: UpdateUserDto,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<UserDto> {
    const dto = UpdateUserSchema.parse(rawInput);

    const target = this.store.findUserRecordById(userId);
    if (!target) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
    }

    const currentOrg = this.store.getOrganizationById(target.orgId);
    await scope.assertCanAccessUser(
      target.id,
      target.orgId,
      currentOrg?.materializedPath ?? '/TKV/',
    );

    if (
      scope.activeRole !== 'AD' &&
      target.roleAssignments.some((ra) => ra.role === 'AD')
    ) {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        'Không được phép chỉnh sửa tài khoản Quản trị Hệ thống (AD).',
      );
    }

    // Kiểm tra bảo vệ trường gốc đồng bộ từ HR-TKV khi giá trị gửi lên bị thay đổi
    if (target.hrSynced) {
      const changedHrFields: string[] = [];
      if (dto.fullName !== undefined && dto.fullName !== target.fullName) {
        changedHrFields.push('fullName');
      }
      if (
        dto.employeeCode !== undefined &&
        (dto.employeeCode ?? null) !== (target.employeeCode ?? null)
      ) {
        changedHrFields.push('employeeCode');
      }
      if (dto.orgId !== undefined && dto.orgId !== target.orgId) {
        changedHrFields.push('orgId');
      }
      if (
        dto.positionId !== undefined &&
        (dto.positionId ?? null) !== (target.positionId ?? null)
      ) {
        changedHrFields.push('positionId');
      }

      if (changedHrFields.length > 0) {
        await this.auditLogService.append({
          ...actor,
          category: 'USER',
          action: 'UPDATE',
          targetType: 'USER_ACCOUNT',
          targetId: target.id,
          targetLabel: `Chặn sửa đổi trường HR-TKV (${changedHrFields.join(', ')}) của '${target.username}'`,
          changesDiff: {
            summary: 'Trường nhân sự gốc được quản lý bởi HR-TKV.',
            after: { changedHrFields, allowedReadonlyCheck: HR_SYNCED_READONLY_FIELDS },
          },
          outcome: 'FAILURE',
        });

        throw new AppException(
          'HR_SYNCED_FIELD_READONLY',
          `Không được phép thay đổi trực tiếp các trường gốc [${changedHrFields.join(', ')}] trên tài khoản đồng bộ từ HR-TKV.`,
          { readonlyFields: changedHrFields },
        );
      }
    }

    const beforeDto = this.store.toUserDto(target);

    if (dto.orgId !== undefined && dto.orgId !== target.orgId) {
      const nextOrg =
        this.store.getOrganizationById(dto.orgId) ||
        this.store.getOrganizationByCode(dto.orgId);
      if (!nextOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Đơn vị mới không tồn tại.');
      }
      await scope.assertCanAccessOrg(nextOrg.id, nextOrg.materializedPath);
      target.orgId = nextOrg.id;
    }

    if (dto.email !== undefined && dto.email !== target.email) {
      if (dto.email) {
        const dupEmail = this.store.findUserRecordByEmail(dto.email);
        if (dupEmail && dupEmail.id !== target.id) {
          throw new AppException('RESOURCE_CONFLICT', `Email '${dto.email}' đã thuộc tài khoản khác.`);
        }
      }
      target.email = dto.email ?? null;
    }

    if (dto.employeeCode !== undefined && dto.employeeCode !== target.employeeCode) {
      if (dto.employeeCode) {
        const dupCode = this.store.findUserRecordByEmployeeCode(dto.employeeCode);
        if (dupCode && dupCode.id !== target.id) {
          throw new AppException(
            'RESOURCE_CONFLICT',
            `Mã nhân viên '${dto.employeeCode}' đã thuộc tài khoản khác.`,
          );
        }
      }
      target.employeeCode = dto.employeeCode ?? null;
    }

    if (!target.hrSynced) {
      if (dto.fullName !== undefined) target.fullName = dto.fullName;
      if (dto.positionId !== undefined) target.positionId = dto.positionId || null;
    }

    if (dto.phone !== undefined) {
      target.phone = dto.phone ?? null;
    }

    if (dto.roles || dto.roleAssignments) {
      const nextRoles =
        dto.roles ??
        dto.roleAssignments?.map((ra) => ra.role) ??
        target.roleAssignments.map((ra) => ra.role);
      target.roleAssignments = await this.normalizeAndValidateRoleAssignments(
        nextRoles,
        dto.roleAssignments,
        scope,
      );
    }

    if (dto.mfaEnabled !== undefined && target.authSource === 'LOCAL') {
      target.mfaEnabled = dto.mfaEnabled;
      if (target.mfaEnabled && !target.mfaSecretEnc) {
        target.mfaSecretEnc = encryptMfaSecret(generateBase32Secret());
      }
    }

    if (dto.resetMfa) {
      target.mfaSecretEnc = encryptMfaSecret(generateBase32Secret());
      if (target.authSource === 'LOCAL') {
        target.mfaEnabled = true;
      }
      this.store.revokeAllUserRefreshTokens(target.id);
    }

    if (dto.newPassword && target.authSource === 'LOCAL') {
      target.passwordHash = await hashPassword(dto.newPassword);
      this.store.revokeAllUserRefreshTokens(target.id);
    }

    if (dto.unlockAccount || dto.status === 'ACTIVE') {
      target.status = 'ACTIVE';
      target.failedLoginCount = 0;
      target.lockedUntil = null;
    }
    if (dto.status && dto.status !== 'ACTIVE') {
      target.status = dto.status;
      this.store.revokeAllUserRefreshTokens(target.id);
    }

    target.updatedAt = new Date().toISOString();
    const afterDto = this.store.toUserDto(target);

    const auditAction =
      dto.status === 'LOCKED' && beforeDto.status !== 'LOCKED' ? 'DELETE' : 'UPDATE';

    await this.auditLogService.append({
      ...actor,
      category: 'USER',
      action: auditAction,
      targetType: 'USER_ACCOUNT',
      targetId: target.id,
      targetLabel: `Cập nhật tài khoản '${target.username}' (${target.fullName})`,
      changesDiff: {
        summary: dto.resetMfa
          ? 'Cập nhật hồ sơ & cấp lại khóa MFA 2 lớp.'
          : dto.unlockAccount
            ? 'Mở khóa tài khoản người dùng.'
            : 'Cập nhật thông tin / vai trò / trạng thái tài khoản.',
        before: {
          orgCode: beforeDto.orgCode,
          roles: beforeDto.roles,
          status: beforeDto.status,
          mfaEnabled: beforeDto.mfaEnabled,
          phone: beforeDto.phone,
        },
        after: {
          orgCode: afterDto.orgCode,
          roles: afterDto.roles,
          status: afterDto.status,
          mfaEnabled: afterDto.mfaEnabled,
          phone: afterDto.phone,
          mfaReset: Boolean(dto.resetMfa),
        },
      },
      outcome: 'SUCCESS',
    });

    return afterDto;
  }

  private extractRowsFromTabularRecords(records: Array<Record<string, unknown>>): ImportUserRowDto[] {
    const pick = (row: Record<string, unknown>, keys: string[]): string | undefined => {
      for (const k of keys) {
        for (const actualKey of Object.keys(row)) {
          if (actualKey.trim().toLocaleLowerCase('vi') === k.toLocaleLowerCase('vi')) {
            const val = row[actualKey];
            if (val !== undefined && val !== null && String(val).trim() !== '') {
              return String(val).trim();
            }
          }
        }
      }
      return undefined;
    };

    return records.map((rec) => ({
      employeeCode: pick(rec, ['employeeCode', 'employee_code', 'ma_nv', 'mã nv', 'mã nhân viên']) ?? null,
      username: pick(rec, ['username', 'ten_dang_nhap', 'tên đăng nhập', 'tai_khoan', 'tài khoản']) ?? '',
      fullName: pick(rec, ['fullName', 'full_name', 'ho_ten', 'họ và tên', 'họ tên']) ?? '',
      email: pick(rec, ['email', 'thu_dien_tu']) ?? null,
      phone: pick(rec, ['phone', 'sdt', 'sđt', 'số điện thoại']) ?? null,
      orgCode: pick(rec, ['orgCode', 'org_code', 'ma_don_vi', 'mã đơn vị', 'đơn vị']),
      orgId: pick(rec, ['orgId', 'org_id']),
      positionCode: pick(rec, ['positionCode', 'position_code', 'ma_chuc_danh', 'mã chức danh', 'chức danh']) ?? null,
      positionId: pick(rec, ['positionId', 'position_id']) ?? null,
      roles: pick(rec, ['roles', 'role', 'vai_tro', 'vai trò']) ?? 'HV',
      authSource: (pick(rec, ['authSource', 'auth_source', 'nguon', 'nguồn xác thực'])?.toUpperCase() as AuthSource | undefined),
      password: pick(rec, ['password', 'mat_khau', 'mật khẩu']),
    }));
  }

  public async importUsers(
    payload: ImportUsersRequestDto,
    uploadedFileBuffer: Buffer | undefined,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ImportUsersResultDto> {
    let candidateRows: ImportUserRowDto[] = [];

    if (Array.isArray(payload.rows) && payload.rows.length > 0) {
      candidateRows = payload.rows;
    } else if (typeof payload.csvContent === 'string' && payload.csvContent.trim().length > 0) {
      const cleaned = payload.csvContent.replace(/^\uFEFF/, '');
      const delimiter = cleaned.split('\n')[0]?.includes(';') ? ';' : ',';
      const parsedRecords = parseCsvSync(cleaned, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        delimiter,
        relax_column_count: true,
      }) as Array<Record<string, unknown>>;
      candidateRows = this.extractRowsFromTabularRecords(parsedRecords);
    } else if (uploadedFileBuffer || payload.fileBase64) {
      const buf =
        uploadedFileBuffer ??
        Buffer.from(
          (payload.fileBase64 ?? '').replace(/^data:[^;]+;base64,/, ''),
          'base64',
        );
      const workbook = XLSX.read(buf, { type: 'buffer' });
      const firstSheetName = workbook.SheetNames[0];
      if (firstSheetName) {
        const sheet = workbook.Sheets[firstSheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });
        candidateRows = this.extractRowsFromTabularRecords(jsonRows);
      }
    }

    if (candidateRows.length === 0) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Không tìm thấy dòng dữ liệu người dùng nào trong tệp CSV/Excel hoặc danh sách gửi lên.',
      );
    }

    let createdCount = 0;
    let updatedCount = 0;
    const errors: ImportUsersErrorItemDto[] = [];

    for (let i = 0; i < candidateRows.length; i++) {
      const rowNum = i + 1;
      const row = candidateRows[i];
      const username = (row.username ?? '').trim();
      const fullName = (row.fullName ?? '').trim();

      if (username.length < 3) {
        errors.push({
          row: rowNum,
          username: username || undefined,
          message: 'Tên đăng nhập không hợp lệ (tối thiểu 3 ký tự).',
        });
        continue;
      }
      if (fullName.length < 2) {
        errors.push({
          row: rowNum,
          username,
          message: 'Thiếu họ và tên người dùng.',
        });
        continue;
      }

      const org =
        (row.orgId ? this.store.getOrganizationById(row.orgId) : undefined) ||
        (row.orgCode ? this.store.getOrganizationByCode(row.orgCode) : undefined) ||
        (row.orgId ? this.store.getOrganizationByCode(row.orgId) : undefined);

      if (!org) {
        errors.push({
          row: rowNum,
          username,
          message: `Mã đơn vị '${row.orgCode || row.orgId || ''}' không tồn tại trong 42+ đơn vị TKV.`,
        });
        continue;
      }

      if (!scope.canAccessOrg(org.id, org.materializedPath)) {
        errors.push({
          row: rowNum,
          username,
          message: `Đơn vị '${org.code}' nằm ngoài phạm vi quản lý của bạn.`,
        });
        continue;
      }

      const rawRoles: string[] = Array.isArray(row.roles)
        ? row.roles
        : typeof row.roles === 'string' && row.roles.trim()
          ? row.roles.split(/[,;|/\s]+/).filter(Boolean)
          : ['HV'];

      const validRoles = rawRoles
        .map((r) => r.trim().toUpperCase() as RoleCode)
        .filter((r) => ROLES.includes(r));

      if (validRoles.length === 0) {
        errors.push({
          row: rowNum,
          username,
          message: 'Danh sách vai trò không hợp lệ (chấp nhận HV, GV, CBQL, AD, LD).',
        });
        continue;
      }

      if (scope.activeRole !== 'AD' && validRoles.includes('AD')) {
        errors.push({
          row: rowNum,
          username,
          message: 'Không đủ thẩm quyền gán vai trò Quản trị Hệ thống (AD).',
        });
        continue;
      }

      const pos =
        (row.positionId ? this.store.getPositionById(row.positionId) : undefined) ||
        (row.positionCode ? this.store.getPositionByCode(row.positionCode) : undefined) ||
        null;

      const authSource: AuthSource =
        row.authSource === 'AD_DOMAIN' || row.authSource === 'LOCAL'
          ? row.authSource
          : username.endsWith('@tkv.vn')
            ? 'AD_DOMAIN'
            : 'LOCAL';

      const existing =
        this.store.findUserRecordByUsername(username) ||
        (row.employeeCode ? this.store.findUserRecordByEmployeeCode(row.employeeCode) : undefined);

      const now = new Date().toISOString();
      if (existing) {
        if (!existing.hrSynced) {
          existing.fullName = fullName;
          existing.orgId = org.id;
          if (pos) existing.positionId = pos.id;
          if (row.employeeCode) existing.employeeCode = row.employeeCode;
        }
        if (row.email) existing.email = row.email;
        if (row.phone) existing.phone = row.phone;
        existing.roleAssignments = validRoles.map((r) => ({ role: r, scopedOrgId: null }));
        existing.updatedAt = now;
        updatedCount += 1;
      } else {
        const isLocal = authSource === 'LOCAL';
        await this.store.insertUserRecord({
          id: crypto.randomUUID(),
          employeeCode: row.employeeCode || null,
          username,
          email: row.email || null,
          phone: row.phone || null,
          fullName,
          avatarUrl: null,
          orgId: org.id,
          positionId: pos?.id ?? null,
          authSource,
          passwordHash: isLocal
            ? await hashPassword(row.password || SEED_DEFAULT_LOCAL_PASSWORD)
            : null,
          mfaEnabled: isLocal,
          mfaSecretEnc: isLocal ? encryptMfaSecret(generateBase32Secret()) : null,
          hrSynced: false,
          failedLoginCount: 0,
          lockedUntil: null,
          status: 'ACTIVE',
          roleAssignments: validRoles.map((r) => ({ role: r, scopedOrgId: null })),
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        });
        createdCount += 1;
      }
    }

    const result: ImportUsersResultDto = {
      totalRows: candidateRows.length,
      createdCount,
      updatedCount,
      failedCount: errors.length,
      errors,
    };

    await this.auditLogService.append({
      ...actor,
      category: 'USER',
      action: 'CREATE',
      targetType: 'USER_IMPORT',
      targetId: `import_${Date.now()}`,
      targetLabel: `Nhập danh sách người dùng hàng loạt (${createdCount} tạo mới, ${updatedCount} cập nhật, ${errors.length} lỗi)`,
      changesDiff: {
        summary: 'Hoàn tất xử lý nhập dữ liệu nhân sự CSV/Excel.',
        after: {
          totalRows: result.totalRows,
          createdCount,
          updatedCount,
          failedCount: result.failedCount,
        },
      },
      outcome: 'SUCCESS',
    });

    return result;
  }

  public async triggerHrSync(actor: AuditActorContext): Promise<HrSyncResultDto> {
    const syncResult = await this.hrSyncAdapter.executeSync();

    await this.auditLogService.append({
      ...actor,
      category: 'USER',
      action: 'UPDATE',
      targetType: 'HR_TKV_SYNC',
      targetId: `hr_sync_${Date.now()}`,
      targetLabel: `Kích hoạt đồng bộ nhân sự & cây tổ chức từ HR-TKV (${syncResult.driver})`,
      changesDiff: {
        summary: syncResult.message,
        after: {
          driver: syncResult.driver,
          organizationsSynced: syncResult.organizationsSynced,
          positionsSynced: syncResult.positionsSynced,
          usersCreated: syncResult.usersCreated,
          usersUpdated: syncResult.usersUpdated,
        },
      },
      outcome: 'SUCCESS',
    });

    return syncResult;
  }

  // =========================================================================
  // 2. ORGANIZATION TREE & COMMON CATALOGS (FR-ADM-03)
  // =========================================================================

  public getOrganizationTreeForScope(scope: ScopeContext): OrganizationTreeNodeDto[] {
    if (scope.dataScope === 'A') {
      return this.store.buildOrganizationTree({ scope: 'A' });
    }
    if (scope.dataScope === 'T') {
      return this.store.buildOrganizationTree({
        scope: 'T',
        rootOrgPath: scope.actorScopeOrgPath,
      });
    }
    return this.store.buildOrganizationTree({
      scope: 'O',
      orgId: scope.actorScopeOrgId,
    });
  }

  public listCatalogItems(
    type: CatalogType,
    search: string | undefined,
    scope: ScopeContext,
  ): CatalogItemDto[] {
    let items: CatalogItemDto[];

    if (type === 'organizations') {
      items = this.store
        .getAllOrganizations()
        .filter((org) => scope.canAccessOrg(org.id, org.materializedPath))
        .map((org) => ({
          id: org.id,
          type: 'organizations',
          code: org.code,
          name: org.name,
          parentId: org.parentId,
          materializedPath: org.materializedPath,
          level: org.level,
          syncSource: org.syncSource,
          status: 'ACTIVE',
        }));
    } else if (type === 'positions') {
      items = this.store.getAllPositions().map((pos) => ({
        id: pos.id,
        type: 'positions',
        code: pos.code,
        name: pos.name,
        groupName: pos.groupName,
        category: pos.groupName,
        syncSource: pos.syncSource,
        status: pos.status ?? 'ACTIVE',
      }));
    } else {
      items = this.store.getCatalogList(type);
    }

    const q = search?.trim();
    if (!q) {
      return items;
    }

    const lowerQ = q.toLocaleLowerCase('vi');
    return items.filter((item) => {
      const hay = [
        item.code,
        item.name,
        item.category ?? '',
        item.groupName ?? '',
        item.description ?? '',
        item.materializedPath ?? '',
      ].join(' ');
      return hay.toLocaleLowerCase('vi').includes(lowerQ) || matchesSearchVN(hay, q);
    });
  }

  public async upsertCatalogItem(
    type: CatalogType,
    rawInput: UpsertCatalogItemDto,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<CatalogItemDto> {
    const dto = UpsertCatalogItemSchema.parse(rawInput);

    if (type === 'organizations') {
      if (dto.parentId) {
        const parentOrg = this.store.getOrganizationById(dto.parentId);
        if (!parentOrg) {
          throw new AppException('RESOURCE_NOT_FOUND', 'Đơn vị cấp trên không tồn tại.');
        }
        await scope.assertCanAccessOrg(parentOrg.id, parentOrg.materializedPath);
      } else if (scope.dataScope !== 'A') {
        throw new AppException(
          'DATA_SCOPE_FORBIDDEN',
          'Chỉ phạm vi Toàn hệ thống (A) mới được phép tạo đơn vị cấp gốc.',
        );
      }

      const { item, isCreated, before } = await this.store.upsertOrganization({
        id: dto.id,
        code: dto.code,
        name: dto.name,
        parentId: dto.parentId,
        syncSource: dto.syncSource,
      });

      await this.auditLogService.append({
        ...actor,
        category: 'USER',
        action: isCreated ? 'CREATE' : 'UPDATE',
        targetType: 'ORGANIZATION',
        targetId: item.id,
        targetLabel: `${isCreated ? 'Thêm mới' : 'Cập nhật'} đơn vị '${item.name}' (${item.materializedPath})`,
        changesDiff: {
          before: before ? { ...before } : null,
          after: { ...item },
        },
        outcome: 'SUCCESS',
      });

      return {
        id: item.id,
        type: 'organizations',
        code: item.code,
        name: item.name,
        parentId: item.parentId,
        materializedPath: item.materializedPath,
        level: item.level,
        syncSource: item.syncSource,
        status: 'ACTIVE',
      };
    }

    if (type === 'positions') {
      const { item, isCreated } = await this.store.upsertPosition({
        id: dto.id,
        code: dto.code,
        name: dto.name,
        groupName: dto.groupName ?? dto.category ?? null,
        syncSource: dto.syncSource,
        status: dto.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });

      await this.auditLogService.append({
        ...actor,
        category: 'SYSTEM',
        action: isCreated ? 'CREATE' : 'UPDATE',
        targetType: 'POSITION_CATALOG',
        targetId: item.id,
        targetLabel: `${isCreated ? 'Thêm mới' : 'Cập nhật'} chức danh '${item.name}' (${item.code})`,
        changesDiff: { after: { ...item } },
        outcome: 'SUCCESS',
      });

      return {
        id: item.id,
        type: 'positions',
        code: item.code,
        name: item.name,
        groupName: item.groupName,
        category: item.groupName,
        syncSource: item.syncSource,
        status: item.status ?? 'ACTIVE',
      };
    }

    const { item, isCreated } = await this.store.upsertSimpleCatalog(type, {
      id: dto.id,
      code: dto.code,
      name: dto.name,
      category: dto.category ?? dto.groupName ?? null,
      groupName: dto.groupName ?? dto.category ?? null,
      description: dto.description ?? null,
      syncSource: dto.syncSource,
      status: dto.status,
    });

    await this.auditLogService.append({
      ...actor,
      category: 'SYSTEM',
      action: isCreated ? 'CREATE' : 'UPDATE',
      targetType: type === 'topics' ? 'TOPIC_CATALOG' : 'COST_TYPE_CATALOG',
      targetId: item.id,
      targetLabel: `${isCreated ? 'Thêm mới' : 'Cập nhật'} danh mục '${item.name}' (${item.code})`,
      changesDiff: { after: { ...item } },
      outcome: 'SUCCESS',
    });

    return item;
  }

  // =========================================================================
  // 3. RBAC 5×12 MATRIX & SYSTEM SETTINGS (FR-ADM-04, FR-ADM-05)
  // =========================================================================

  public getRbacMatrixDto(): RbacMatrixDto {
    const allUsers = this.store.getAllUserRecords();
    const roleCounts = new Map<RoleCode, number>();
    for (const r of ROLES) {
      roleCounts.set(r, 0);
    }
    for (const u of allUsers) {
      for (const ra of u.roleAssignments) {
        roleCounts.set(ra.role, (roleCounts.get(ra.role) ?? 0) + 1);
      }
    }

    const meta = this.store.getRbacMeta();
    return {
      roles: ROLES.map((code) => ({
        code,
        name: ROLE_LABELS_VN[code],
        description: ROLE_DESCRIPTIONS_VN[code],
        isSystem: true,
        userCount: roleCounts.get(code) ?? 0,
      })),
      permissions: PERMISSION_DEFINITIONS.map((p) => ({ ...p })),
      matrix: this.store.getRbacMatrix(),
      auditLogImmutable: true,
      updatedAt: meta.updatedAt,
      updatedBy: meta.updatedBy,
    };
  }

  public async updateRbacMatrix(
    rawBody: Record<string, unknown>,
    actor: AuditActorContext,
  ): Promise<RbacMatrixDto> {
    // Chặn tuyệt đối mọi nỗ lực mở khóa quyền sửa/xóa Nhật ký kiểm toán (ATTT Cấp độ 2)
    if (
      rawBody.auditLogImmutable === false ||
      rawBody.allowAuditLogMutation === true ||
      rawBody.allowAuditLogDelete === true ||
      rawBody.allowAuditLogEdit === true
    ) {
      await this.auditLogService.append({
        ...actor,
        category: 'RBAC',
        action: 'UPDATE',
        targetType: 'RBAC_MATRIX',
        targetId: 'rbac_matrix_5x12',
        targetLabel: 'Chặn thao tác mở quyền sửa/xóa Nhật ký kiểm toán bất biến',
        outcome: 'FAILURE',
      });
      throw new AppException('AUDIT_LOG_IMMUTABLE');
    }

    const parsed = UpdateRbacMatrixSchema.safeParse(rawBody);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        first?.message || 'Cấu trúc ma trận phân quyền RBAC 5×12 không hợp lệ.',
      );
    }

    const nextMatrix = parsed.data.matrix;
    if (
      nextMatrix.AD.RBAC_AUDIT_SYSTEM !== 'A' ||
      nextMatrix.AD.USER_ORG_MANAGE !== 'A'
    ) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Vai trò Quản trị Hệ thống (AD) bắt buộc giữ phạm vi A (Toàn hệ thống) trên nhóm Quản trị RBAC & Người dùng để tránh khóa trắng hệ thống.',
      );
    }

    const beforeMatrix = this.store.getRbacMatrix();
    await this.store.setRbacMatrix(nextMatrix, actor.actorUsername);

    await this.auditLogService.append({
      ...actor,
      category: 'RBAC',
      action: 'UPDATE',
      targetType: 'RBAC_MATRIX',
      targetId: 'rbac_matrix_5x12',
      targetLabel: 'Cập nhật ma trận phân quyền RBAC (5 vai trò × 12 nhóm chức năng)',
      changesDiff: {
        summary: 'Lưu cấu hình phạm vi dữ liệu A/T/O/S/NONE mới và áp dụng tức thời.',
        before: beforeMatrix,
        after: nextMatrix,
      },
      outcome: 'SUCCESS',
    });

    return this.getRbacMatrixDto();
  }

  public getSystemSettings(): SystemSettingsDto {
    return this.store.getSettings();
  }

  public async updateSystemSettings(
    dto: UpdateSystemSettingsDto,
    actor: AuditActorContext,
  ): Promise<SystemSettingsDto> {
    const before = this.store.getSettings();
    const updated = await this.store.updateSettings(dto, actor.actorUsername);

    await this.auditLogService.append({
      ...actor,
      category: 'SYSTEM',
      action: 'UPDATE',
      targetType: 'SYSTEM_SETTINGS',
      targetId: 'system_configs',
      targetLabel: 'Cập nhật thiết lập cấu hình hệ thống (Thương hiệu VBS / Thang điểm / Thông báo)',
      changesDiff: {
        summary: 'Quản trị viên cập nhật tham số cấu hình hệ thống.',
        before: {
          branding: before.branding,
          grading: before.grading,
        },
        after: {
          branding: updated.branding,
          grading: updated.grading,
        },
      },
      outcome: 'SUCCESS',
    });

    return updated;
  }
}
