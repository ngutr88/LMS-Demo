import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { examPoolLimits, postgresConnectionTimeout, warmExamPool } from './postgres-config';
import {
  AccountStatus,
  AuditAction,
  AuditCategory,
  AuditLogDto,
  AuditOutcome,
  AuthSource,
  CatalogItemDto,
  CatalogType,
  DataScope,
  generateUuidV7,
  isOrgPathInTree,
  MeProfileDto,
  normalizeMaterializedPath,
  NotificationTemplateToggleDto,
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
  buildDefaultSettings,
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
  private usersById = new Map<string, StoredUserRecord>();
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

  private get activePool(): Pool | null {
    return this.storageMode === 'postgres' ? this.pgPool : null;
  }

  private normalizeInet(ip: string | null | undefined): string {
    if (!ip) return '127.0.0.1';
    const cleaned = ip.trim().replace(/^::ffff:/i, '');
    return cleaned || '127.0.0.1';
  }

  private toIsoString(value: unknown, fallback?: string): string {
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
      return value;
    }
    return fallback ?? new Date().toISOString();
  }

  private toNullableIsoString(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
    }
    return null;
  }

  public resetToSeed(): void {
    const snap = createSeedSnapshot();
    this.organizations = snap.organizations;
    this.positions = snap.positions;
    this.topics = snap.topics;
    this.costTypes = snap.costTypes;
    this.users = snap.users;
    this.usersById = new Map(this.users.map((user) => [user.id, user]));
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

    const limits = examPoolLimits(10);
    const candidatePool = new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: postgresConnectionTimeout(),
      idleTimeoutMillis: 10000,
      ...limits,
    });

    try {
      await warmExamPool(candidatePool, limits.min);
      const orgRes = await candidatePool.query(
        `SELECT id, code, name, parent_id, materialized_path, level, sync_source
         FROM organizations
         WHERE deleted_at IS NULL
         ORDER BY level ASC, sort_order ASC, code ASC`,
      );
      if (orgRes.rows.length > 0) {
        this.pgPool = candidatePool;
        this.storageMode = 'postgres';
        await this.hydrateFromPostgres(candidatePool, orgRes.rows);
        this.logger.log(
          `Đã kết nối PostgreSQL 16 thành công (${this.organizations.length} đơn vị TKV, ${this.positions.length} chức danh, ${this.users.length} tài khoản, ${this.#auditLogs.length} bản ghi Audit Log).`,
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
      this.flushExamAudits(this.pgPool);
      await Promise.all(this.writingExamAudits);
      await this.pgPool.end().catch(() => undefined);
      this.pgPool = null;
    }
  }

  private async hydrateFromPostgres(
    pool: Pool,
    orgRows: Array<Record<string, unknown>>,
  ): Promise<void> {
    // 1. organizations
    this.organizations = orgRows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      parentId: r.parent_id ? String(r.parent_id) : null,
      materializedPath: normalizeMaterializedPath(String(r.materialized_path)),
      level: Number(r.level),
      syncSource: (r.sync_source as SyncSource) || 'HR_TKV',
    }));

    // 2. positions
    const posRes = await pool.query(
      `SELECT id, code, name, group_name, sync_source, status
       FROM positions
       WHERE deleted_at IS NULL
       ORDER BY code ASC`,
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

    // 3. catalog_items (TOPICS & COST_TYPES)
    const catRes = await pool.query(
      `SELECT id, catalog_type, code, name, group_name, description, sync_source, status, updated_at
       FROM catalog_items
       WHERE deleted_at IS NULL
       ORDER BY sort_order ASC, code ASC`,
    );
    if (catRes.rows.length > 0) {
      const hydratedTopics: CatalogItemDto[] = [];
      const hydratedCostTypes: CatalogItemDto[] = [];
      for (const r of catRes.rows) {
        const rawType = String(r.catalog_type || '').toUpperCase();
        const isTopic = rawType === 'TOPICS';
        const dto: CatalogItemDto = {
          id: String(r.id),
          type: isTopic ? 'topics' : 'cost-types',
          code: String(r.code),
          name: String(r.name),
          category: r.group_name ? String(r.group_name) : null,
          groupName: r.group_name ? String(r.group_name) : null,
          description: r.description ? String(r.description) : null,
          syncSource: (r.sync_source as SyncSource) || 'MANUAL',
          status: (r.status as 'ACTIVE' | 'DRAFT' | 'INACTIVE') || 'ACTIVE',
          updatedAt: this.toIsoString(r.updated_at),
        };
        if (isTopic) {
          hydratedTopics.push(dto);
        } else {
          hydratedCostTypes.push(dto);
        }
      }
      if (hydratedTopics.length > 0) this.topics = hydratedTopics;
      if (hydratedCostTypes.length > 0) this.costTypes = hydratedCostTypes;
    }

    // 4. users & 5. user_roles
    const userRolesRes = await pool.query(
      `SELECT ur.user_id, r.code AS role_code, ur.scoped_org_id
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       ORDER BY ur.assigned_at ASC`,
    );
    const rolesByUser = new Map<string, UserRoleAssignmentDto[]>();
    for (const row of userRolesRes.rows) {
      const uid = String(row.user_id);
      const roleCode = String(row.role_code) as RoleCode;
      if (!ROLES.includes(roleCode)) continue;
      const list = rolesByUser.get(uid) ?? [];
      list.push({
        role: roleCode,
        scopedOrgId: row.scoped_org_id ? String(row.scoped_org_id) : null,
      });
      rolesByUser.set(uid, list);
    }

    const usersRes = await pool.query(
      `SELECT id, employee_code, username, email, phone, full_name, avatar_url,
              org_id, position_id, auth_source, password_hash, mfa_enabled, mfa_secret_enc,
              hr_synced, failed_login_count, locked_until, status, last_login_at,
              created_at, updated_at, deleted_at
       FROM users
       WHERE deleted_at IS NULL
       ORDER BY created_at ASC, id ASC`,
    );
    if (usersRes.rows.length > 0) {
      this.users = usersRes.rows.map((r) => {
        const id = String(r.id);
        const assignments = rolesByUser.get(id) ?? [{ role: 'HV', scopedOrgId: null }];
        return {
          id,
          employeeCode: r.employee_code ? String(r.employee_code) : null,
          username: String(r.username),
          email: r.email ? String(r.email) : null,
          phone: r.phone ? String(r.phone) : null,
          fullName: String(r.full_name),
          avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
          orgId: String(r.org_id),
          positionId: r.position_id ? String(r.position_id) : null,
          authSource: (r.auth_source as AuthSource) || 'AD_DOMAIN',
          passwordHash: r.password_hash ? String(r.password_hash) : null,
          mfaEnabled: Boolean(r.mfa_enabled),
          mfaSecretEnc: r.mfa_secret_enc ? String(r.mfa_secret_enc) : null,
          hrSynced: Boolean(r.hr_synced),
          failedLoginCount: Number(r.failed_login_count ?? 0),
          lockedUntil: this.toNullableIsoString(r.locked_until),
          status: (r.status as AccountStatus) || 'ACTIVE',
          roleAssignments: assignments,
          lastLoginAt: this.toNullableIsoString(r.last_login_at),
          createdAt: this.toIsoString(r.created_at),
          updatedAt: this.toIsoString(r.updated_at),
          deletedAt: this.toNullableIsoString(r.deleted_at),
        };
      });
    }

    this.usersById = new Map(this.users.map((user) => [user.id, user]));

    // 6. role_permissions
    const permRes = await pool.query(
      `SELECT r.code AS role_code, rp.permission_code, rp.data_scope, rp.updated_at
       FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id`,
    );
    if (permRes.rows.length > 0) {
      let latestRbacUpdate: string | null = null;
      for (const row of permRes.rows) {
        const role = String(row.role_code) as RoleCode;
        const perm = String(row.permission_code) as PermissionCode;
        const scope = String(row.data_scope) as DataScope;
        if (ROLES.includes(role) && PERMISSION_CODES.includes(perm)) {
          this.rbacMatrix[role][perm] = scope;
        }
        const upd = this.toNullableIsoString(row.updated_at);
        if (upd && (!latestRbacUpdate || upd > latestRbacUpdate)) {
          latestRbacUpdate = upd;
        }
      }
      if (latestRbacUpdate) {
        this.rbacUpdatedAt = latestRbacUpdate;
      }
    }

    // 7. refresh_tokens (active sessions)
    const rtRes = await pool.query(
      `SELECT id, user_id, token_hash, replaced_by_id, ip_address, user_agent,
              expires_at, revoked_at, created_at
       FROM refresh_tokens
       WHERE revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at ASC`,
    );
    this.refreshTokens = rtRes.rows.map((r) => {
      const uid = String(r.user_id);
      const user = this.users.find((u) => u.id === uid);
      const activeRole: RoleCode = user?.roleAssignments[0]?.role ?? 'HV';
      return {
        id: String(r.id),
        tokenHash: String(r.token_hash),
        userId: uid,
        activeRole,
        expiresAt: this.toIsoString(r.expires_at),
        revokedAt: this.toNullableIsoString(r.revoked_at),
        replacedByTokenId: r.replaced_by_id ? String(r.replaced_by_id) : null,
        ipAddress: r.ip_address ? String(r.ip_address) : '127.0.0.1',
        userAgent: r.user_agent ? String(r.user_agent) : null,
        createdAt: this.toIsoString(r.created_at),
      };
    });

    // 8. system_configs (4 keys: branding, grading_scale, notification_templates, auth_policy)
    const cfgRes = await pool.query(
      `SELECT key, value, updated_by, updated_at
       FROM system_configs`,
    );
    if (cfgRes.rows.length > 0) {
      const defaults = buildDefaultSettings();
      let latestCfgUpdate: string | null = null;
      let latestUpdatedBy: string | null = this.settings.updatedBy ?? null;

      for (const row of cfgRes.rows) {
        const key = String(row.key);
        const val = row.value as Record<string, unknown> | NotificationTemplateToggleDto[] | null;
        if (!val) continue;

        const upd = this.toNullableIsoString(row.updated_at);
        if (upd && (!latestCfgUpdate || upd > latestCfgUpdate)) {
          latestCfgUpdate = upd;
          if (row.updated_by) {
            const actor = this.users.find((u) => u.id === String(row.updated_by));
            latestUpdatedBy = actor?.username ?? String(row.updated_by);
          }
        }

        if (key === 'branding' && !Array.isArray(val)) {
          this.settings.branding = {
            systemName: String(val.systemName ?? defaults.branding.systemName),
            organizationName: String(val.organizationName ?? defaults.branding.organizationName),
            parentGroupName: String(val.parentGroupName ?? defaults.branding.parentGroupName),
            logoUrl: String(val.logoUrl ?? defaults.branding.logoUrl),
            primaryColor: String(val.primaryColor ?? defaults.branding.primaryColor),
            accentColor: String(val.accentColor ?? defaults.branding.accentColor),
            supportEmail: String(val.supportEmail ?? defaults.branding.supportEmail),
            supportHotline: String(
              val.supportHotline ?? val.supportPhone ?? defaults.branding.supportHotline,
            ),
            footerText: String(
              val.footerText ?? val.footerCopyright ?? defaults.branding.footerText,
            ),
          };
        } else if (key === 'grading_scale' && !Array.isArray(val)) {
          const rawRounding = val.roundingMode
            ? String(val.roundingMode)
            : Number(val.roundingDecimals) === 2
              ? 'TWO_DECIMALS'
              : Number(val.roundingDecimals) === 1
                ? 'ONE_DECIMAL'
                : defaults.grading.roundingMode;
          this.settings.grading = {
            scaleType:
              val.scaleType === 'SCALE_100' ? 'SCALE_100' : 'SCALE_10',
            defaultPassScore: Number(val.defaultPassScore ?? defaults.grading.defaultPassScore),
            roundingMode:
              rawRounding === 'HALF_UP' ||
              rawRounding === 'ONE_DECIMAL' ||
              rawRounding === 'TWO_DECIMALS'
                ? rawRounding
                : defaults.grading.roundingMode,
            mandatoryVideoMinPct: Number(
              val.mandatoryVideoMinPct ?? defaults.grading.mandatoryVideoMinPct,
            ),
            maxExamViolations: Number(
              val.maxExamViolations ?? defaults.grading.maxExamViolations,
            ),
          };
        } else if (key === 'notification_templates') {
          if (Array.isArray(val) && val.length > 0) {
            this.settings.notifications = val.map((n) => ({ ...n }));
          } else if (!Array.isArray(val)) {
            const keyMap: Record<string, NotificationTemplateToggleDto['eventKey']> = {
              enrollmentApproved: 'ENROLLMENT_APPROVED',
              examReminder: 'EXAM_REMINDER',
              certificateIssued: 'CERT_ISSUED',
              postTrainingSurvey: 'POST_COURSE_SURVEY',
            };
            this.settings.notifications = defaults.notifications.map((def) => {
              const sqlKey = Object.keys(keyMap).find((k) => keyMap[k] === def.eventKey);
              const cfg = sqlKey ? (val[sqlKey] as Record<string, unknown> | undefined) : undefined;
              if (!cfg) return { ...def };
              return {
                ...def,
                inAppEnabled:
                  typeof cfg.inApp === 'boolean' ? cfg.inApp : def.inAppEnabled,
                emailEnabled:
                  typeof cfg.email === 'boolean' ? cfg.email : def.emailEnabled,
              };
            });
          }
        } else if (key === 'auth_policy' && !Array.isArray(val)) {
          const defAuth = defaults.authPolicy!;
          this.settings.authPolicy = {
            adSsoEnabled:
              typeof val.adSsoEnabled === 'boolean' ? val.adSsoEnabled : defAuth.adSsoEnabled,
            localMfaRequired:
              typeof val.localMfaRequired === 'boolean'
                ? val.localMfaRequired
                : defAuth.localMfaRequired,
            lockoutThreshold: Number(
              val.lockoutThreshold ?? val.maxFailedLoginAttempts ?? defAuth.lockoutThreshold,
            ),
            lockoutDurationMinutes: Number(
              val.lockoutDurationMinutes ?? defAuth.lockoutDurationMinutes,
            ),
            accessTokenTtlMinutes: Number(
              val.accessTokenTtlMinutes ?? defAuth.accessTokenTtlMinutes,
            ),
            auditRetentionMonths: Number(
              val.auditRetentionMonths ??
                val.auditLogRetentionMonths ??
                defAuth.auditRetentionMonths,
            ),
          };
        }
      }

      if (latestCfgUpdate) {
        this.settings.updatedAt = latestCfgUpdate;
      }
      if (latestUpdatedBy) {
        this.settings.updatedBy = latestUpdatedBy;
      }
    }

    // 9. audit_logs (append-only, ordered ASC for hash chain)
    const auditRes = await pool.query(
      `SELECT id, created_at, actor_id, actor_username, actor_org_id,
              category, action, target_type, target_id, target_label,
              ip_address, user_agent, changes_diff, outcome, integrity_hash
       FROM audit_logs
       ORDER BY created_at ASC, id ASC`,
    );
    if (auditRes.rows.length > 0) {
      const userMap = new Map(this.users.map((u) => [u.id, u]));
      const orgMap = new Map(this.organizations.map((o) => [o.id, o]));
      this.#auditLogs = auditRes.rows.map((r) => {
        const actorId = r.actor_id ? String(r.actor_id) : null;
        const actorOrgId = r.actor_org_id ? String(r.actor_org_id) : null;
        const diff =
          r.changes_diff && typeof r.changes_diff === 'object'
            ? Object.freeze({ ...(r.changes_diff as Record<string, unknown>) })
            : null;
        return Object.freeze({
          id: String(r.id),
          createdAt: this.toIsoString(r.created_at),
          actorId,
          actorUsername: r.actor_username ? String(r.actor_username) : 'system',
          actorFullName: actorId ? userMap.get(actorId)?.fullName ?? null : null,
          actorOrgId,
          actorOrgName: actorOrgId ? orgMap.get(actorOrgId)?.name ?? null : null,
          category: String(r.category) as AuditCategory,
          action: String(r.action) as AuditAction,
          targetType: r.target_type ? String(r.target_type) : 'SYSTEM',
          targetId: r.target_id ? String(r.target_id) : '',
          targetLabel: r.target_label ? String(r.target_label) : '',
          ipAddress: r.ip_address ? String(r.ip_address) : '127.0.0.1',
          userAgent: r.user_agent ? String(r.user_agent) : null,
          changesDiff: diff,
          outcome: (String(r.outcome) as AuditOutcome) || 'SUCCESS',
          integrityHash: r.integrity_hash ? String(r.integrity_hash) : undefined,
        });
      });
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

      const cascadedDescendants: OrganizationDto[] = [];
      // Cascade materialized_path & level to descendants if path changed
      if (oldPath !== materializedPath || oldLevel !== level) {
        const levelDelta = level - oldLevel;
        for (const org of this.organizations) {
          if (org.id !== existingById.id && org.materializedPath.startsWith(oldPath)) {
            const suffix = org.materializedPath.slice(oldPath.length);
            org.materializedPath = normalizeMaterializedPath(`${materializedPath}${suffix}`);
            org.level = Math.max(1, org.level + levelDelta);
            cascadedDescendants.push(org);
          }
        }
      }

      const pool = this.activePool;
      if (pool) {
        await pool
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

        for (const desc of cascadedDescendants) {
          await pool
            .query(
              `UPDATE organizations SET materialized_path = $2, level = $3 WHERE id = $1`,
              [desc.id, desc.materializedPath, desc.level],
            )
            .catch((err) => this.logger.warn(`PG cascade org path failed: ${err.message}`));
        }
      }

      return { item: { ...existingById }, isCreated: false, before };
    }

    const created: OrganizationDto = {
      id: generateUuidV7(),
      code: cleanCode,
      name: input.name.trim(),
      parentId: resolvedParentId ?? null,
      materializedPath,
      level,
      syncSource: input.syncSource ?? 'MANUAL',
    };
    this.organizations.push(created);

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `INSERT INTO organizations (id, code, name, parent_id, materialized_path, level, sync_source)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             code = EXCLUDED.code,
             name = EXCLUDED.name,
             parent_id = EXCLUDED.parent_id,
             materialized_path = EXCLUDED.materialized_path,
             level = EXCLUDED.level,
             sync_source = EXCLUDED.sync_source`,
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

    const pool = this.activePool;
    if (existingById) {
      existingById.code = cleanCode;
      existingById.name = input.name.trim();
      if (input.groupName !== undefined) existingById.groupName = input.groupName;
      if (input.syncSource) existingById.syncSource = input.syncSource;
      if (input.status) existingById.status = input.status;

      if (pool) {
        await pool
          .query(
            `UPDATE positions
             SET code = $2, name = $3, group_name = $4, sync_source = $5, status = $6
             WHERE id = $1`,
            [
              existingById.id,
              existingById.code,
              existingById.name,
              existingById.groupName,
              existingById.syncSource,
              existingById.status ?? 'ACTIVE',
            ],
          )
          .catch((err) => this.logger.warn(`PG sync update position failed: ${err.message}`));
      }

      return { item: { ...existingById }, isCreated: false };
    }

    const created: PositionDto = {
      id: generateUuidV7(),
      code: cleanCode,
      name: input.name.trim(),
      groupName: input.groupName ?? null,
      syncSource: input.syncSource ?? 'MANUAL',
      status: input.status ?? 'ACTIVE',
    };
    this.positions.push(created);

    if (pool) {
      await pool
        .query(
          `INSERT INTO positions (id, code, name, group_name, sync_source, status)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             code = EXCLUDED.code,
             name = EXCLUDED.name,
             group_name = EXCLUDED.group_name,
             sync_source = EXCLUDED.sync_source,
             status = EXCLUDED.status`,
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
    const pool = this.activePool;
    const dbType = type === 'topics' ? 'TOPICS' : 'COST_TYPES';

    if (existingById) {
      existingById.code = cleanCode;
      existingById.name = input.name.trim();
      if (input.category !== undefined) existingById.category = input.category;
      if (input.groupName !== undefined) existingById.groupName = input.groupName;
      if (input.description !== undefined) existingById.description = input.description;
      if (input.syncSource) existingById.syncSource = input.syncSource;
      if (input.status) existingById.status = input.status;
      existingById.updatedAt = now;

      if (pool) {
        await pool
          .query(
            `UPDATE catalog_items
             SET catalog_type = $2, code = $3, name = $4, group_name = $5,
                 description = $6, sync_source = $7, status = $8, updated_at = NOW()
             WHERE id = $1`,
            [
              existingById.id,
              dbType,
              existingById.code,
              existingById.name,
              existingById.groupName ?? existingById.category ?? null,
              existingById.description ?? null,
              existingById.syncSource,
              existingById.status,
            ],
          )
          .catch((err) => this.logger.warn(`PG sync update catalog_item failed: ${err.message}`));
      }

      return { item: { ...existingById }, isCreated: false };
    }

    const created: CatalogItemDto = {
      id: generateUuidV7(),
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

    if (pool) {
      await pool
        .query(
          `INSERT INTO catalog_items (id, catalog_type, code, name, group_name, description, sync_source, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO UPDATE SET
             catalog_type = EXCLUDED.catalog_type,
             code = EXCLUDED.code,
             name = EXCLUDED.name,
             group_name = EXCLUDED.group_name,
             description = EXCLUDED.description,
             sync_source = EXCLUDED.sync_source,
             status = EXCLUDED.status,
             updated_at = NOW()`,
          [
            created.id,
            dbType,
            created.code,
            created.name,
            created.groupName ?? created.category ?? null,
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
  // USERS & MAPPING TO DTO (+ POSTGRES PERSISTENCE FOR users & user_roles)
  // =========================================================================

  public getAllUserRecords(): StoredUserRecord[] {
    return this.users.filter((u) => !u.deletedAt);
  }

  public findUserRecordById(id: string): StoredUserRecord | undefined {
    const user = this.usersById.get(id);
    return user?.deletedAt ? undefined : user;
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

  public async insertUserRecord(record: StoredUserRecord): Promise<StoredUserRecord> {
    if (!record.id) {
      record.id = generateUuidV7();
    }
    // Chỉ cho ghi danh khi giao dịch tạo tài khoản và vai trò đã hoàn tất.
    await this.persistUser(record, true);
    this.users.push(record);
    this.usersById.set(record.id, record);
    return record;
  }

  public async updateUserRecord(record: StoredUserRecord): Promise<void> {
    if (this.activePool) {
      await this.persistUser(record);
    }
  }

  public async persistUser(record: StoredUserRecord, strict = false): Promise<void> {
    const pool = this.activePool;
    if (!pool) return;

    const client = await pool.connect().catch((err) => {
      if (strict) throw err;
      this.logger.warn(`PG connect failed while persisting user '${record.username}': ${err.message}`);
      return null;
    });
    if (!client) return;

    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO users (
           id, employee_code, username, email, phone, full_name, avatar_url,
           org_id, position_id, auth_source, password_hash, mfa_enabled, mfa_secret_enc,
           hr_synced, failed_login_count, locked_until, status, last_login_at,
           created_at, updated_at, deleted_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
         )
         ON CONFLICT (id) DO UPDATE SET
           employee_code      = EXCLUDED.employee_code,
           username           = EXCLUDED.username,
           email              = EXCLUDED.email,
           phone              = EXCLUDED.phone,
           full_name          = EXCLUDED.full_name,
           avatar_url         = EXCLUDED.avatar_url,
           org_id             = EXCLUDED.org_id,
           position_id        = EXCLUDED.position_id,
           auth_source        = EXCLUDED.auth_source,
           password_hash      = EXCLUDED.password_hash,
           mfa_enabled        = EXCLUDED.mfa_enabled,
           mfa_secret_enc     = EXCLUDED.mfa_secret_enc,
           hr_synced          = EXCLUDED.hr_synced,
           failed_login_count = EXCLUDED.failed_login_count,
           locked_until       = EXCLUDED.locked_until,
           status             = EXCLUDED.status,
           last_login_at      = EXCLUDED.last_login_at,
           updated_at         = EXCLUDED.updated_at,
           deleted_at         = EXCLUDED.deleted_at`,
        [
          record.id,
          record.employeeCode,
          record.username,
          record.email,
          record.phone,
          record.fullName,
          record.avatarUrl,
          record.orgId,
          record.positionId,
          record.authSource,
          record.passwordHash,
          record.mfaEnabled,
          record.mfaSecretEnc,
          record.hrSynced,
          record.failedLoginCount,
          record.lockedUntil,
          record.status,
          record.lastLoginAt,
          record.createdAt,
          record.updatedAt,
          record.deletedAt,
        ],
      );

      await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [record.id]);
      for (const ra of record.roleAssignments) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id, scoped_org_id)
           SELECT $1, r.id, $3
           FROM roles r
           WHERE r.code = $2
           ON CONFLICT (user_id, role_id) DO UPDATE SET
             scoped_org_id = EXCLUDED.scoped_org_id`,
          [record.id, ra.role, ra.scopedOrgId ?? null],
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      const msg = err instanceof Error ? err.message : String(err);
      if (strict) throw err;
      this.logger.warn(`PG persist user '${record.username}' failed: ${msg}`);
    } finally {
      client.release();
    }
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
  // REFRESH TOKENS (ROTATION & REVOCATION + POSTGRES PERSISTENCE)
  // =========================================================================

  public saveRefreshToken(record: StoredRefreshTokenRecord): void {
    if (!record.id) {
      record.id = generateUuidV7();
    }
    this.refreshTokens.push(record);

    const pool = this.activePool;
    if (pool) {
      void pool
        .query(
          `INSERT INTO refresh_tokens (
             id, user_id, token_hash, replaced_by_id,
             ip_address, user_agent, expires_at, revoked_at, created_at
           ) VALUES ($1, $2, $3, $4, $5::inet, $6, $7, $8, $9)
           ON CONFLICT (token_hash) DO NOTHING`,
          [
            record.id,
            record.userId,
            record.tokenHash,
            record.replacedByTokenId,
            this.normalizeInet(record.ipAddress),
            record.userAgent,
            record.expiresAt,
            record.revokedAt,
            record.createdAt,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync insert refresh_token failed: ${err.message}`));
    }
  }

  public findRefreshTokenByHash(tokenHash: string): StoredRefreshTokenRecord | undefined {
    return this.refreshTokens.find((rt) => rt.tokenHash === tokenHash);
  }

  public revokeRefreshToken(tokenId: string, replacedByTokenId: string | null = null): void {
    const found = this.refreshTokens.find((rt) => rt.id === tokenId);
    const now = new Date().toISOString();
    if (found && !found.revokedAt) {
      found.revokedAt = now;
      found.replacedByTokenId = replacedByTokenId;
    }

    const pool = this.activePool;
    if (pool) {
      void pool
        .query(
          `UPDATE refresh_tokens
           SET revoked_at = $2, replaced_by_id = COALESCE($3, replaced_by_id)
           WHERE id = $1 AND revoked_at IS NULL`,
          [tokenId, now, replacedByTokenId],
        )
        .catch((err) => this.logger.warn(`PG sync revoke refresh_token failed: ${err.message}`));
    }
  }

  public revokeAllUserRefreshTokens(userId: string): void {
    const now = new Date().toISOString();
    for (const rt of this.refreshTokens) {
      if (rt.userId === userId && !rt.revokedAt) {
        rt.revokedAt = now;
      }
    }

    const pool = this.activePool;
    if (pool) {
      void pool
        .query(
          `UPDATE refresh_tokens
           SET revoked_at = $2
           WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId, now],
        )
        .catch((err) =>
          this.logger.warn(`PG sync revoke all refresh_tokens failed: ${err.message}`),
        );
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

    const pool = this.activePool;
    if (pool) {
      const actorUser = this.findUserRecordByIdentifier(updatedBy);
      for (const role of ROLES) {
        for (const perm of PERMISSION_CODES) {
          await pool
            .query(
              `INSERT INTO role_permissions (role_id, permission_code, data_scope, updated_by, updated_at)
               SELECT r.id, $2, $3, $4, NOW()
               FROM roles r
               WHERE r.code = $1
               ON CONFLICT (role_id, permission_code) DO UPDATE SET
                 data_scope = EXCLUDED.data_scope,
                 updated_by = EXCLUDED.updated_by,
                 updated_at = NOW()`,
              [role, perm, this.rbacMatrix[role][perm], actorUser?.id ?? null],
            )
            .catch((err) =>
              this.logger.warn(`PG sync role_permission (${role}/${perm}) failed: ${err.message}`),
            );
        }
      }
    }
  }

  // =========================================================================
  // SYSTEM SETTINGS (FR-ADM-05 — 4 KEYS IN system_configs)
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

    const pool = this.activePool;
    if (pool) {
      const actorUser = this.findUserRecordByIdentifier(updatedBy);
      const updatedById = actorUser?.id ?? null;
      await pool
        .query(
          `INSERT INTO system_configs (key, value, updated_by, updated_at)
           VALUES ('branding', $1::jsonb, $5, NOW()),
                  ('grading_scale', $2::jsonb, $5, NOW()),
                  ('notification_templates', $3::jsonb, $5, NOW()),
                  ('auth_policy', $4::jsonb, $5, NOW())
           ON CONFLICT (key) DO UPDATE SET
             value = EXCLUDED.value,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()`,
          [
            JSON.stringify(this.settings.branding),
            JSON.stringify(this.settings.grading),
            JSON.stringify(this.settings.notifications),
            JSON.stringify(this.settings.authPolicy ?? buildDefaultSettings().authPolicy),
            updatedById,
          ],
        )
        .catch((err) => this.logger.warn(`PG sync system_configs failed: ${err.message}`));
    }

    return this.getSettings();
  }

  // =========================================================================
  // IMMUTABLE AUDIT LOG LEDGER (APPEND & READ ONLY — ZERO UPDATE/DELETE!)
  // =========================================================================

  private readonly examAudits: Array<{ row: AuditLogDto; resolve: () => void; reject: (error: Error) => void }> = [];
  private readonly writingExamAudits = new Set<Promise<void>>();

  private flushExamAudits(pool: Pool) {
    const batch = this.examAudits.splice(0);
    if (!batch.length) return;
    // Một tham số cho cả lô, thay vì dựng và mã hóa tới 960 tham số.
    // Chuỗi băm đã được tạo theo thứ tự trước khi xếp hàng.
    const write = pool.query(
      `INSERT INTO audit_logs (id, created_at, actor_id, actor_username, actor_org_id,
          category, action, target_type, target_id, target_label, ip_address, user_agent,
          changes_diff, outcome, integrity_hash)
       SELECT id, "createdAt", "actorId", "actorUsername", "actorOrgId",
          category, action, "targetType", "targetId", "targetLabel", "ipAddress", "userAgent",
          "changesDiff", outcome, "integrityHash"
       FROM jsonb_to_recordset($1::jsonb) AS log(
          id uuid, "createdAt" timestamptz, "actorId" uuid, "actorUsername" text, "actorOrgId" uuid,
          category text, action text, "targetType" text, "targetId" text, "targetLabel" text,
          "ipAddress" inet, "userAgent" text, "changesDiff" jsonb, outcome text, "integrityHash" text)`,
      [JSON.stringify(batch.map(item => item.row))],
    ).then(() => batch.forEach(item => item.resolve()),
      error => batch.forEach(item => item.reject(error)));
    this.writingExamAudits.add(write);
    void write.then(() => this.writingExamAudits.delete(write));
  }

  public async appendAuditRecord(params: AppendAuditRecordParams): Promise<AuditLogDto> {
    const id = generateUuidV7();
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

    const normalizedIp = this.normalizeInet(params.ipAddress);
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
      ipAddress: normalizedIp,
      userAgent: params.userAgent,
      changesDiff: frozenDiff,
      outcome: params.outcome,
      integrityHash,
    });

    this.#auditLogs.push(frozenEntry);

    const pool = this.activePool;
    if (pool && params.targetType === 'EXAM_ATTEMPT') {
      await new Promise<void>((resolve, reject) => {
        this.examAudits.push({ row: frozenEntry, resolve, reject });
        if (this.examAudits.length === 1) setImmediate(() => this.flushExamAudits(pool));
        if (this.examAudits.length >= 64) this.flushExamAudits(pool);
      });
    } else if (pool) {
      await pool
        .query(
          `INSERT INTO audit_logs (
             id, created_at, actor_id, actor_username, actor_org_id,
             category, action, target_type, target_id, target_label,
             ip_address, user_agent, changes_diff, outcome, integrity_hash
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::inet,$12,$13::jsonb,$14,$15)`,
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

  public getAuditRecordCount(): number {
    return this.#auditLogs.length;
  }

  public getAuditRecordsSnapshot(): readonly AuditLogDto[] {
    // Trả bản sao mảng mới chứa các bản ghi đã Object.freeze để đảm bảo bất biến 100%
    return [...this.#auditLogs];
  }
}
