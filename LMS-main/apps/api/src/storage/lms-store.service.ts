import * as crypto from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import {
  AuditAction,
  AuditCategory,
  AuditLogDto,
  AuditOutcome,
  CatalogItemDto,
  CatalogType,
  DataScope,
  isOrgPathInTree,
  MeProfileDto,
  normalizeMaterializedPath,
  OrganizationDto,
  OrganizationTreeNodeDto,
  PERMISSION_CODES,
  PermissionCode,
  PositionDto,
  RbacRoleMatrixMap,
  RoleCode,
  ROLES,
  SyncSource,
  SystemSettingsDto,
  UserDto,
  UserRoleAssignmentDto,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import { computeAuditIntegrityHash } from '../common/crypto.util';
import {
  AUDIT_GENESIS_HASH,
  createSeedSnapshot,
  StoredRefreshTokenRecord,
  StoredUserRecord,
} from './seed-data';

export interface AppendAuditRecordParams {
  actorId: string | null;
  actorUsername: string;
  actorFullName?: string | null;
  actorOrgId: string | null;
  actorOrgName?: string | null;
  category: AuditCategory;
  action: AuditAction;
  targetType: string;
  targetId: string;
  targetLabel: string;
  ipAddress: string;
  userAgent: string | null;
  changesDiff: Record<string, unknown> | null;
  outcome: AuditOutcome;
}

@Injectable()
export class LmsStoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LmsStoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private organizations: OrganizationDto[] = [];
  private positions: PositionDto[] = [];
  private topics: CatalogItemDto[] = [];
  private costTypes: CatalogItemDto[] = [];
  private users: StoredUserRecord[] = [];
  private refreshTokens: StoredRefreshTokenRecord[] = [];
  private rbacMatrix!: RbacRoleMatrixMap;
  private rbacUpdatedAt = '';
  private rbacUpdatedBy: string | null = null;
  private settings!: SystemSettingsDto;

  // Private immutable append-only ledger — KHÔNG BAO GIỜ cho phép sửa hay xóa phần tử
  #auditLogs: AuditLogDto[] = [];

  constructor() {
    this.resetToSeed();
  }

  public resetToSeed(): void {
    const snap = createSeedSnapshot();
    this.organizations = snap.organizations;
    this.positions = snap.positions;
    this.topics = snap.topics;
    this.costTypes = snap.costTypes;
    this.users = snap.users;
    this.refreshTokens = [];
    this.rbacMatrix = snap.rbacMatrix;
    this.rbacUpdatedAt = snap.rbacUpdatedAt;
    this.rbacUpdatedBy = snap.rbacUpdatedBy;
    this.settings = snap.settings;
    this.#auditLogs = [...snap.auditLogs];
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const forceMemory =
      process.env.STORAGE_MODE === 'in-memory' || process.env.NODE_ENV === 'test';

    if (!dbUrl || forceMemory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo LmsStore ở chế độ In-Memory Seeded Persistence (${this.organizations.length} đơn vị TKV, ${this.users.length} tài khoản mẫu).`,
      );
      return;
    }

    const candidatePool = new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: 1500,
      idleTimeoutMillis: 10000,
      max: 10,
    });

    try {
      const orgRes = await candidatePool.query(
        `SELECT id, code, name, parent_id, materialized_path, level, sync_source
         FROM organizations
         WHERE deleted_at IS NULL
         ORDER BY level ASC, code ASC`,
      );
      if (orgRes.rows.length > 0) {
        this.pgPool = candidatePool;
        this.storageMode = 'postgres';
        await this.hydrateFromPostgres(candidatePool, orgRes.rows);
        this.logger.log(
          `Đã kết nối PostgreSQL 16 thành công (${this.organizations.length} đơn vị TKV, ${this.users.length} tài khoản).`,
        );
        return;
      }
      await candidatePool.end().catch(() => undefined);
    } catch {
      await candidatePool.end().catch(() => undefined);
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng tại DATABASE_URL — tự động kích hoạt In-Memory Seeded Persistence (${this.organizations.length} đơn vị TKV).`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end().catch(() => undefined);
      this.pgPool = null;
    }
  }

  private async hydrateFromPostgres(
    pool: Pool,
    orgRows: Array<Record<string, unknown>>,
  ): Promise<void> {
    this.organizations = orgRows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      parentId: r.parent_id ? String(r.parent_id) : null,
      materializedPath: normalizeMaterializedPath(String(r.materialized_path)),
      level: Number(r.level),
      syncSource: (r.sync_source as SyncSource) || 'HR_TKV',
    }));

    const posRes = await pool.query(
      `SELECT id, code, name, group_name, sync_source, status
       FROM positions WHERE deleted_at IS NULL ORDER BY code ASC`,
    );
    if (posRes.rows.length > 0) {
      this.positions = posRes.rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        groupName: r.group_name ? String(r.group_name) : null,
        syncSource: (r.sync_source as SyncSource) || 'HR_TKV',
        status: (r.status as 'ACTIVE' | 'INACTIVE') || 'ACTIVE',
      }));
    }

    const permRes = await pool.query(
      `SELECT r.code AS role_code, rp.permission_code, rp.data_scope
       FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id`,
    );
    if (permRes.rows.length > 0) {
      for (const row of permRes.rows) {
        const role = String(row.role_code) as RoleCode;
        const perm = String(row.permission_code) as PermissionCode;
        const scope = String(row.data_scope) as DataScope;
        if (ROLES.includes(role) && PERMISSION_CODES.includes(perm)) {
          this.rbacMatrix[role][perm] = scope;
        }
      }
    }
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  public getOrganizationCount(): number {
    return this.organizations.length;
  }

  public getActiveUserCount(): number {
    return this.users.filter((u) => !u.deletedAt).length;
  }

  // =========================================================================
  // ORGANIZATIONS & TREE
  // =========================================================================

  public getAllOrganizations(): OrganizationDto[] {
    const memberCounts = new Map<string, number>();
    for (const u of this.users) {
      if (u.deletedAt) continue;
      memberCounts.set(u.orgId, (memberCounts.get(u.orgId) ?? 0) + 1);
    }
    return this.organizations.map((org) => ({
      ...org,
      memberCount: memberCounts.get(org.id) ?? 0,
    }));
  }

  public getOrganizationById(id: string | null | undefined): OrganizationDto | undefined {
    if (!id) return undefined;
    const found = this.organizations.find((o) => o.id === id);
    return found ? { ...found } : undefined;
  }

  public getOrganizationByCode(code: string | null | undefined): OrganizationDto | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.organizations.find((o) => o.code.toUpperCase() === upper);
    return found ? { ...found } : undefined;
  }

  public buildOrganizationTree(
    filterMode: { scope: 'A' } | { scope: 'T'; rootOrgPath: string } | { scope: 'O'; orgId: string },
  ): OrganizationTreeNodeDto[] {
    const allOrgs = this.getAllOrganizations();
    let visibleOrgs: OrganizationDto[];

    if (filterMode.scope === 'A') {
      visibleOrgs = allOrgs;
    } else if (filterMode.scope === 'T') {
      visibleOrgs = allOrgs.filter((org) =>
        isOrgPathInTree(filterMode.rootOrgPath, org.materializedPath),
      );
    } else {
      visibleOrgs = allOrgs.filter((org) => org.id === filterMode.orgId);
    }

    const nodeMap = new Map<string, OrganizationTreeNodeDto>();
    for (const org of visibleOrgs) {
      nodeMap.set(org.id, {
        ...org,
        children: [],
      });
    }

    const roots: OrganizationTreeNodeDto[] = [];
    for (const org of visibleOrgs) {
      const node = nodeMap.get(org.id)!;
      if (org.parentId && nodeMap.has(org.parentId)) {
        nodeMap.get(org.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    // Roll up subtree memberCount so parent units reflect total personnel across sub-units
    const computeSubtreeCount = (node: OrganizationTreeNodeDto): number => {
      let total = node.memberCount ?? 0;
      for (const child of node.children) {
        total += computeSubtreeCount(child);
      }
      node.memberCount = total;
      return total;
    };
    for (const r of roots) {
      computeSubtreeCount(r);
    }

    return roots;
  }

  public async upsertOrganization(input: {
    id?: string;
    code: string;
    name: string;
    parentId?: string | null;
    syncSource?: SyncSource;
  }): Promise<{ item: OrganizationDto; isCreated: boolean; before: OrganizationDto | null }> {
    const cleanCode = input.code.trim().toUpperCase();
    const existingByCode = this.organizations.find((o) => o.code.toUpperCase() === cleanCode);
    const existingById = input.id ? this.organizations.find((o) => o.id === input.id) : undefined;

    if (!input.id && existingByCode) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã đơn vị '${cleanCode}' đã tồn tại trong cây tổ chức TKV.`,
      );
    }
    if (input.id && existingByCode && existingByCode.id !== input.id) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã đơn vị '${cleanCode}' đã thuộc về một đơn vị khác.`,
      );
    }

    let parentOrg: OrganizationDto | undefined;
    const resolvedParentId =
      input.parentId !== undefined
        ? input.parentId
        : existingById
          ? existingById.parentId
          : null;

    if (resolvedParentId) {
      parentOrg = this.organizations.find((o) => o.id === resolvedParentId);
      if (!parentOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị cấp trên (parentId).');
      }
      if (existingById && isOrgPathInTree(existingById.materializedPath, parentOrg.materializedPath)) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Không thể chọn chính đơn vị hiện tại hoặc đơn vị cấp dưới làm đơn vị cha.',
        );
      }
    }

    const level = parentOrg ? parentOrg.level + 1 : 1;
    const materializedPath = parentOrg
      ? normalizeMaterializedPath(`${parentOrg.materializedPath}${cleanCode}`)
      : normalizeMaterializedPath(`/${cleanCode}/`);

    if (existingById) {
      const before = { ...existingById };
      const oldPath = existingById.materializedPath;
      const oldLevel = existingById.level;

      existingById.code = cleanCode;
      existingById.name = input.name.trim();
      existingById.parentId = resolvedParentId ?? null;
      existingById.level = level;
      existingById.materializedPath = materializedPath;
      if (input.syncSource) {
        existingById.syncSource = input.syncSource;
      }

      // Cascade materialized_path & level to descendants if path changed
      if (oldPath !== materializedPath || oldLevel !== level) {
        const levelDelta = level - oldLevel;
        for (const org of this.organizations) {
          if (org.id !== existingById.id && org.materializedPath.startsWith(oldPath)) {
            const suffix = org.materializedPath.slice(oldPath.length);
            org.materializedPath = normalizeMaterializedPath(`${materializedPath}${suffix}`);
            org.level = Math.max(1, org.level + levelDelta);
          }
        }
      }

      if (this.pgPool) {
        await this.pgPool
          .query(
            `UPDATE organizations
             SET code = $2, name = $3, parent_id = $4, materialized_path = $5, level = $6, sync_source = $7
             WHERE id = $1`,
            [
              existingById.id,
              existingById.code,
              existingById.name,
              existingById.parentId,
              existingById.materializedPath,
              existingById.level,
              existingById.syncSource,
            ],
          )
          .catch((err) => this.logger.warn(`PG sync update org failed: ${err.message}`));
      }

      return { item: { ...existingById }, isCreated: false, before };
    }

    const created: OrganizationDto = {
      id: crypto.randomUUID(),
      code: cleanCode,
      name: input.name.trim(),
      parentId: resolvedParentId ?? null,
      materializedPath,
      level,
      syncSource: input.syncSource ?? 'MANUAL',
    };
    this.organizations.push(created);

    if (this.pgPool) {
      await this.pgPool
        .query(
          `INSERT INTO organizations (id, code, name, parent_id, materialized_path, level, sync_source)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            created.id,
            created.code,
            created.name,
            created.parentId,
            created.materializedPath,
            created.level,
            created.syncSource,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync insert org failed: ${err.message}`));
    }

    return { item: { ...created }, isCreated: true, before: null };
  }

  // =========================================================================
  // POSITIONS & COMMON CATALOGS
  // =========================================================================

  public getAllPositions(): PositionDto[] {
    return this.positions.map((p) => ({ ...p }));
  }

  public getPositionById(id: string | null | undefined): PositionDto | undefined {
    if (!id) return undefined;
    const found = this.positions.find((p) => p.id === id);
    return found ? { ...found } : undefined;
  }

  public getPositionByCode(code: string | null | undefined): PositionDto | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.positions.find((p) => p.code.toUpperCase() === upper);
    return found ? { ...found } : undefined;
  }

  public async upsertPosition(input: {
    id?: string;
    code: string;
    name: string;
    groupName?: string | null;
    syncSource?: SyncSource;
    status?: 'ACTIVE' | 'INACTIVE';
  }): Promise<{ item: PositionDto; isCreated: boolean }> {
    const cleanCode = input.code.trim().toUpperCase();
    const existingByCode = this.positions.find((p) => p.code.toUpperCase() === cleanCode);
    const existingById = input.id ? this.positions.find((p) => p.id === input.id) : undefined;

    if (!input.id && existingByCode) {
      throw new AppException('RESOURCE_CONFLICT', `Mã chức danh '${cleanCode}' đã tồn tại.`);
    }
    if (input.id && existingByCode && existingByCode.id !== input.id) {
      throw new AppException('RESOURCE_CONFLICT', `Mã chức danh '${cleanCode}' đã tồn tại.`);
    }

    if (existingById) {
      existingById.code = cleanCode;
      existingById.name = input.name.trim();
      if (input.groupName !== undefined) existingById.groupName = input.groupName;
      if (input.syncSource) existingById.syncSource = input.syncSource;
      if (input.status) existingById.status = input.status;
      return { item: { ...existingById }, isCreated: false };
    }

    const created: PositionDto = {
      id: crypto.randomUUID(),
      code: cleanCode,
      name: input.name.trim(),
      groupName: input.groupName ?? null,
      syncSource: input.syncSource ?? 'MANUAL',
      status: input.status ?? 'ACTIVE',
    };
    this.positions.push(created);

    if (this.pgPool) {
      await this.pgPool
        .query(
          `INSERT INTO positions (id, code, name, group_name, sync_source, status)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            created.id,
            created.code,
            created.name,
            created.groupName,
            created.syncSource,
            created.status,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync insert position failed: ${err.message}`));
    }

    return { item: { ...created }, isCreated: true };
  }

  public getCatalogList(type: Exclude<CatalogType, 'organizations' | 'positions'>): CatalogItemDto[] {
    const list = type === 'topics' ? this.topics : this.costTypes;
    return list.map((item) => ({ ...item }));
  }

  public async upsertSimpleCatalog(
    type: Exclude<CatalogType, 'organizations' | 'positions'>,
    input: {
      id?: string;
      code: string;
      name: string;
      category?: string | null;
      groupName?: string | null;
      description?: string | null;
      syncSource?: SyncSource;
      status?: 'ACTIVE' | 'DRAFT' | 'INACTIVE';
    },
  ): Promise<{ item: CatalogItemDto; isCreated: boolean }> {
    const list = type === 'topics' ? this.topics : this.costTypes;
    const cleanCode = input.code.trim().toUpperCase();
    const existingByCode = list.find((c) => c.code.toUpperCase() === cleanCode);
    const existingById = input.id ? list.find((c) => c.id === input.id) : undefined;

    if (!input.id && existingByCode) {
      throw new AppException('RESOURCE_CONFLICT', `Mã danh mục '${cleanCode}' đã tồn tại.`);
    }
    if (input.id && existingByCode && existingByCode.id !== input.id) {
      throw new AppException('RESOURCE_CONFLICT', `Mã danh mục '${cleanCode}' đã tồn tại.`);
    }

    const now = new Date().toISOString();
    if (existingById) {
      existingById.code = cleanCode;
      existingById.name = input.name.trim();
      if (input.category !== undefined) existingById.category = input.category;
      if (input.groupName !== undefined) existingById.groupName = input.groupName;
      if (input.description !== undefined) existingById.description = input.description;
      if (input.syncSource) existingById.syncSource = input.syncSource;
      if (input.status) existingById.status = input.status;
      existingById.updatedAt = now;
      return { item: { ...existingById }, isCreated: false };
    }

    const created: CatalogItemDto = {
      id: crypto.randomUUID(),
      type,
      code: cleanCode,
      name: input.name.trim(),
      category: input.category ?? input.groupName ?? null,
      groupName: input.groupName ?? input.category ?? null,
      description: input.description ?? null,
      syncSource: input.syncSource ?? 'MANUAL',
      status: input.status ?? 'ACTIVE',
      updatedAt: now,
    };
    list.push(created);

    if (this.pgPool) {
      const dbType = type === 'topics' ? 'TOPICS' : 'COST_TYPES';
      await this.pgPool
        .query(
          `INSERT INTO catalog_items (id, catalog_type, code, name, group_name, description, sync_source, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            created.id,
            dbType,
            created.code,
            created.name,
            created.category,
            created.description,
            created.syncSource,
            created.status,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync insert catalog_item failed: ${err.message}`));
    }

    return { item: { ...created }, isCreated: true };
  }

  // =========================================================================
  // USERS & MAPPING TO DTO
  // =========================================================================

  public getAllUserRecords(): StoredUserRecord[] {
    return this.users.filter((u) => !u.deletedAt);
  }

  public findUserRecordById(id: string): StoredUserRecord | undefined {
    return this.users.find((u) => !u.deletedAt && u.id === id);
  }

  public findUserRecordByIdentifier(identifier: string): StoredUserRecord | undefined {
    const normalized = identifier.trim().toLowerCase();
    return this.users.find(
      (u) =>
        !u.deletedAt &&
        (u.username.toLowerCase() === normalized ||
          (u.email && u.email.toLowerCase() === normalized) ||
          (u.employeeCode && u.employeeCode.toLowerCase() === normalized)),
    );
  }

  public findUserRecordByUsername(username: string): StoredUserRecord | undefined {
    const normalized = username.trim().toLowerCase();
    return this.users.find((u) => !u.deletedAt && u.username.toLowerCase() === normalized);
  }

  public findUserRecordByEmail(email: string): StoredUserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return this.users.find(
      (u) => !u.deletedAt && u.email !== null && u.email.toLowerCase() === normalized,
    );
  }

  public findUserRecordByEmployeeCode(code: string): StoredUserRecord | undefined {
    const normalized = code.trim().toLowerCase();
    return this.users.find(
      (u) =>
        !u.deletedAt &&
        u.employeeCode !== null &&
        u.employeeCode.toLowerCase() === normalized,
    );
  }

  public insertUserRecord(record: StoredUserRecord): StoredUserRecord {
    this.users.push(record);
    return record;
  }

  public toUserDto(record: StoredUserRecord): UserDto {
    const org = this.getOrganizationById(record.orgId);
    const pos = this.getPositionById(record.positionId);

    const enrichedAssignments: UserRoleAssignmentDto[] = record.roleAssignments.map((ra) => {
      const scopedOrg = ra.scopedOrgId ? this.getOrganizationById(ra.scopedOrgId) : undefined;
      return {
        role: ra.role,
        scopedOrgId: ra.scopedOrgId ?? null,
        scopedOrgCode: scopedOrg?.code ?? null,
        scopedOrgName: scopedOrg?.name ?? null,
        scopedOrgPath: scopedOrg?.materializedPath ?? null,
      };
    });

    return {
      id: record.id,
      employeeCode: record.employeeCode,
      username: record.username,
      email: record.email,
      phone: record.phone,
      fullName: record.fullName,
      avatarUrl: record.avatarUrl,
      orgId: record.orgId,
      orgCode: org?.code,
      orgName: org?.name,
      orgPath: org?.materializedPath,
      positionId: record.positionId,
      positionCode: pos?.code ?? null,
      positionName: pos?.name ?? null,
      authSource: record.authSource,
      mfaEnabled: record.mfaEnabled,
      hrSynced: record.hrSynced,
      status: record.status,
      roles: enrichedAssignments.map((a) => a.role),
      roleAssignments: enrichedAssignments,
      failedLoginCount: record.failedLoginCount,
      lockedUntil: record.lockedUntil,
      lastLoginAt: record.lastLoginAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  public toMeProfileDto(record: StoredUserRecord, activeRole?: RoleCode): MeProfileDto {
    const userDto = this.toUserDto(record);
    const org =
      this.getOrganizationById(record.orgId) ?? {
        id: record.orgId,
        code: 'UNKNOWN',
        name: 'Đơn vị không xác định',
        parentId: null,
        materializedPath: '/TKV/',
        level: 1,
        syncSource: 'MANUAL' as const,
      };
    const pos = this.getPositionById(record.positionId) ?? null;
    const resolvedActiveRole =
      activeRole && userDto.roles.includes(activeRole)
        ? activeRole
        : userDto.roles[0] ?? 'HV';

    const effectivePermissions = { ...this.rbacMatrix[resolvedActiveRole] };

    return {
      ...userDto,
      organization: org,
      position: pos,
      activeRole: resolvedActiveRole,
      effectivePermissions,
    };
  }

  // =========================================================================
  // REFRESH TOKENS (ROTATION & REVOCATION)
  // =========================================================================

  public saveRefreshToken(record: StoredRefreshTokenRecord): void {
    this.refreshTokens.push(record);
  }

  public findRefreshTokenByHash(tokenHash: string): StoredRefreshTokenRecord | undefined {
    return this.refreshTokens.find((rt) => rt.tokenHash === tokenHash);
  }

  public revokeRefreshToken(tokenId: string, replacedByTokenId: string | null = null): void {
    const found = this.refreshTokens.find((rt) => rt.id === tokenId);
    if (found && !found.revokedAt) {
      found.revokedAt = new Date().toISOString();
      found.replacedByTokenId = replacedByTokenId;
    }
  }

  public revokeAllUserRefreshTokens(userId: string): void {
    const now = new Date().toISOString();
    for (const rt of this.refreshTokens) {
      if (rt.userId === userId && !rt.revokedAt) {
        rt.revokedAt = now;
      }
    }
  }

  // =========================================================================
  // RBAC 5×12 MATRIX (LIVE IN-MEMORY + POSTGRES SYNC)
  // =========================================================================

  public getRbacMatrix(): RbacRoleMatrixMap {
    return {
      HV: { ...this.rbacMatrix.HV },
      GV: { ...this.rbacMatrix.GV },
      CBQL: { ...this.rbacMatrix.CBQL },
      AD: { ...this.rbacMatrix.AD },
      LD: { ...this.rbacMatrix.LD },
    };
  }

  public getLivePermissionScope(role: RoleCode, permission: PermissionCode): DataScope {
    return this.rbacMatrix[role]?.[permission] ?? 'NONE';
  }

  public getRbacMeta(): { updatedAt: string; updatedBy: string | null } {
    return {
      updatedAt: this.rbacUpdatedAt,
      updatedBy: this.rbacUpdatedBy,
    };
  }

  public async setRbacMatrix(newMatrix: RbacRoleMatrixMap, updatedBy: string): Promise<void> {
    this.rbacMatrix = {
      HV: { ...newMatrix.HV },
      GV: { ...newMatrix.GV },
      CBQL: { ...newMatrix.CBQL },
      AD: { ...newMatrix.AD },
      LD: { ...newMatrix.LD },
    };
    this.rbacUpdatedAt = new Date().toISOString();
    this.rbacUpdatedBy = updatedBy;

    if (this.pgPool) {
      for (const role of ROLES) {
        for (const perm of PERMISSION_CODES) {
          await this.pgPool
            .query(
              `UPDATE role_permissions rp
               SET data_scope = $3, updated_at = NOW()
               FROM roles r
               WHERE rp.role_id = r.id AND r.code = $1 AND rp.permission_code = $2`,
              [role, perm, this.rbacMatrix[role][perm]],
            )
            .catch(() => undefined);
        }
      }
    }
  }

  // =========================================================================
  // SYSTEM SETTINGS (FR-ADM-05)
  // =========================================================================

  public getSettings(): SystemSettingsDto {
    return JSON.parse(JSON.stringify(this.settings)) as SystemSettingsDto;
  }

  public async updateSettings(
    partial: Partial<Pick<SystemSettingsDto, 'branding' | 'grading' | 'notifications' | 'authPolicy'>>,
    updatedBy: string,
  ): Promise<SystemSettingsDto> {
    const now = new Date().toISOString();
    this.settings = {
      branding: partial.branding ? { ...partial.branding } : { ...this.settings.branding },
      grading: partial.grading ? { ...partial.grading } : { ...this.settings.grading },
      notifications: partial.notifications
        ? partial.notifications.map((n) => ({ ...n }))
        : this.settings.notifications.map((n) => ({ ...n })),
      authPolicy: partial.authPolicy
        ? { ...partial.authPolicy }
        : this.settings.authPolicy
          ? { ...this.settings.authPolicy }
          : undefined,
      updatedAt: now,
      updatedBy,
    };

    if (this.pgPool) {
      await this.pgPool
        .query(
          `INSERT INTO system_configs (key, value, updated_at)
           VALUES ('branding', $1::jsonb, NOW()),
                  ('grading_scale', $2::jsonb, NOW()),
                  ('notification_templates', $3::jsonb, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [
            JSON.stringify(this.settings.branding),
            JSON.stringify(this.settings.grading),
            JSON.stringify(this.settings.notifications),
          ],
        )
        .catch(() => undefined);
    }

    return this.getSettings();
  }

  // =========================================================================
  // IMMUTABLE AUDIT LOG LEDGER (APPEND & READ ONLY — ZERO UPDATE/DELETE!)
  // =========================================================================

  public async appendAuditRecord(params: AppendAuditRecordParams): Promise<AuditLogDto> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const lastEntry = this.#auditLogs[this.#auditLogs.length - 1];
    const previousHash = lastEntry?.integrityHash ?? AUDIT_GENESIS_HASH;

    const frozenDiff = params.changesDiff
      ? Object.freeze(JSON.parse(JSON.stringify(params.changesDiff)) as Record<string, unknown>)
      : null;

    const integrityHash = computeAuditIntegrityHash({
      previousHash,
      id,
      createdAt,
      actorId: params.actorId,
      actorUsername: params.actorUsername,
      category: params.category,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      outcome: params.outcome,
      changesDiff: frozenDiff,
    });

    const frozenEntry: AuditLogDto = Object.freeze({
      id,
      createdAt,
      actorId: params.actorId,
      actorUsername: params.actorUsername,
      actorFullName: params.actorFullName ?? null,
      actorOrgId: params.actorOrgId,
      actorOrgName: params.actorOrgName ?? null,
      category: params.category,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      ipAddress: params.ipAddress || '127.0.0.1',
      userAgent: params.userAgent,
      changesDiff: frozenDiff,
      outcome: params.outcome,
      integrityHash,
    });

    this.#auditLogs.push(frozenEntry);

    if (this.pgPool) {
      await this.pgPool
        .query(
          `INSERT INTO audit_logs (
             id, created_at, actor_id, actor_username, actor_org_id,
             category, action, target_type, target_id, target_label,
             ip_address, user_agent, changes_diff, outcome, integrity_hash
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15)`,
          [
            frozenEntry.id,
            frozenEntry.createdAt,
            frozenEntry.actorId,
            frozenEntry.actorUsername,
            frozenEntry.actorOrgId,
            frozenEntry.category,
            frozenEntry.action,
            frozenEntry.targetType,
            frozenEntry.targetId,
            frozenEntry.targetLabel,
            frozenEntry.ipAddress,
            frozenEntry.userAgent,
            frozenDiff ? JSON.stringify(frozenDiff) : null,
            frozenEntry.outcome,
            frozenEntry.integrityHash,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync insert audit_log failed: ${err.message}`));
    }

    return frozenEntry;
  }

  public getAuditRecordsSnapshot(): readonly AuditLogDto[] {
    // Trả bản sao mảng mới chứa các bản ghi đã Object.freeze để đảm bảo bất biến 100%
    return [...this.#auditLogs];
  }
}
