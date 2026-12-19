import * as crypto from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { examPoolLimits, postgresConnectionTimeout, warmExamPool } from './postgres-config';
import {
  generateUuidV7,
  type AiInteractionMode,
  type AiProviderMode,
  type BadgeCriteriaType,
  type OfflineLeaseStatus,
  type OfflineLessonBundleItemDto,
  type RecertAlertStatus,
  type RecertAlertWindow,
  type RewardCategory,
  type RewardRedemptionStatus,
  type XpReasonCode,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import {
  createPhase3SeedSnapshot,
  type StoredAiKnowledgeChunkRecord,
  type StoredAiTutorInteractionRecord,
  type StoredBadgeRecord,
  type StoredOfflineContentPackageRecord,
  type StoredOfflineDeviceLeaseRecord,
  type StoredOfflinePackageManifest,
  type StoredRecertificationAlertRecord,
  type StoredRewardItemRecord,
  type StoredRewardRedemptionRecord,
  type StoredUserBadgeRecord,
  type StoredXpTransactionRecord,
} from './phase3-seed-data';
import type { StoredCertificateRecord } from './sprint5-seed-data';

export type {
  StoredAiKnowledgeChunkRecord,
  StoredAiTutorInteractionRecord,
  StoredBadgeRecord,
  StoredOfflineContentPackageRecord,
  StoredOfflineDeviceLeaseRecord,
  StoredOfflinePackageManifest,
  StoredRecertificationAlertRecord,
  StoredRewardItemRecord,
  StoredRewardRedemptionRecord,
  StoredUserBadgeRecord,
  StoredXpTransactionRecord,
};

@Injectable()
export class Phase3StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Phase3StoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private badges: StoredBadgeRecord[] = [];
  private xpTransactions: StoredXpTransactionRecord[] = [];
  private userBadges: StoredUserBadgeRecord[] = [];
  private rewardItems: StoredRewardItemRecord[] = [];
  private rewardRedemptions: StoredRewardRedemptionRecord[] = [];
  private offlinePackages: StoredOfflineContentPackageRecord[] = [];
  private offlineLeases: StoredOfflineDeviceLeaseRecord[] = [];
  private recertificationAlerts: StoredRecertificationAlertRecord[] = [];
  private aiKnowledgeChunks: StoredAiKnowledgeChunkRecord[] = [];
  private aiTutorInteractions: StoredAiTutorInteractionRecord[] = [];
  private historicalCertificates: StoredCertificateRecord[] = [];

  constructor() {
    this.resetToSeed();
  }

  private get activePool(): Pool | null {
    return this.storageMode === 'postgres' ? this.pgPool : null;
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  private cloneValue<T>(value: T): T {
    if (value === null || value === undefined || typeof value !== 'object') {
      return value;
    }
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private toIsoString(value: unknown, fallback?: string): string {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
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

  private normalizeManifest(raw: unknown): StoredOfflinePackageManifest {
    if (!raw || typeof raw !== 'object') {
      return { bundleItems: [] };
    }
    const obj = raw as Record<string, unknown>;
    const rawItems = Array.isArray(obj.bundleItems) ? obj.bundleItems : [];
    const bundleItems: OfflineLessonBundleItemDto[] = rawItems
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        lessonId: String(item.lessonId ?? ''),
        chapterTitle: item.chapterTitle ? String(item.chapterTitle) : null,
        lessonOrder:
          item.lessonOrder !== undefined && item.lessonOrder !== null
            ? Number(item.lessonOrder)
            : undefined,
        title: String(item.title ?? ''),
        materialId: item.materialId ? String(item.materialId) : null,
        materialType: (item.materialType as OfflineLessonBundleItemDto['materialType']) ?? 'PDF',
        durationSeconds: Number(item.durationSeconds ?? 900),
        summaryText: String(item.summaryText ?? ''),
        keySafetyPoints: Array.isArray(item.keySafetyPoints)
          ? item.keySafetyPoints.map((pt: unknown) => String(pt))
          : [],
        encryptedPayloadBase64: String(item.encryptedPayloadBase64 ?? ''),
        ivBase64: item.ivBase64 ? String(item.ivBase64) : undefined,
        authTagBase64: item.authTagBase64 ? String(item.authTagBase64) : undefined,
        sha256Checksum: String(item.sha256Checksum ?? ''),
      }));

    return {
      packageCode: obj.packageCode ? String(obj.packageCode) : undefined,
      encryptionAlgo: 'AES-256-GCM',
      offlineAntiSkipPolicy:
        obj.offlineAntiSkipPolicy && typeof obj.offlineAntiSkipPolicy === 'object'
          ? {
              minWatchPct: Number(
                (obj.offlineAntiSkipPolicy as Record<string, unknown>).minWatchPct ?? 95,
              ),
              maxPlaybackRate: Number(
                (obj.offlineAntiSkipPolicy as Record<string, unknown>).maxPlaybackRate ?? 1.0,
              ),
            }
          : { minWatchPct: 95, maxPlaybackRate: 1.0 },
      bundleItems,
    };
  }

  public resetToSeed(): void {
    const snap = createPhase3SeedSnapshot();
    this.badges = snap.badges.map((b) => ({ ...b }));
    this.xpTransactions = snap.xpTransactions.map((tx) => ({ ...tx }));
    this.userBadges = snap.userBadges.map((ub) => ({ ...ub }));
    this.rewardItems = snap.rewardItems.map((ri) => ({ ...ri }));
    this.rewardRedemptions = snap.rewardRedemptions.map((rr) => ({ ...rr }));
    this.offlinePackages = snap.offlinePackages.map((pkg) => ({
      ...pkg,
      manifestJson: this.cloneValue(pkg.manifestJson),
    }));
    this.offlineLeases = snap.offlineLeases.map((ls) => ({ ...ls }));
    this.recertificationAlerts = snap.recertificationAlerts.map((al) => ({ ...al }));
    this.aiKnowledgeChunks = snap.aiKnowledgeChunks.map((ch) => ({
      ...ch,
      keywords: [...ch.keywords],
    }));
    this.aiTutorInteractions = snap.aiTutorInteractions.map((it) => ({
      ...it,
      responseJson: this.cloneValue(it.responseJson),
    }));
    this.historicalCertificates = snap.historicalCertificates.map((cert) => ({
      ...cert,
      snapshotPayload: this.cloneValue(cert.snapshotPayload),
    }));
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const requirePostgres = process.env.STORAGE_MODE === 'postgres';
    const forceMemory =
      process.env.STORAGE_MODE === 'in-memory' ||
      (process.env.NODE_ENV === 'test' && !requirePostgres);

    if (requirePostgres && !dbUrl) {
      throw new Error('STORAGE_MODE=postgres requires DATABASE_URL');
    }

    if (!dbUrl || forceMemory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo Phase3Store ở chế độ In-Memory Seeded (${this.xpTransactions.length} giao dịch XP, ${this.badges.length} huy hiệu, ${this.rewardItems.length} phần thưởng, ${this.offlinePackages.length} gói ngoại tuyến AES-256-GCM, ${this.recertificationAlerts.length} cảnh báo tái sát hạch, ${this.aiKnowledgeChunks.length} đoạn tri thức RAG nội bộ).`,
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
      await this.hydrateFromPostgres(candidatePool);
      this.pgPool = candidatePool;
      this.storageMode = 'postgres';
      this.logger.log(
        `Đã đồng bộ 10 bảng Phase 3 từ PostgreSQL 16 (${this.xpTransactions.length} giao dịch XP, ${this.badges.length} huy hiệu, ${this.offlinePackages.length} gói ngoại tuyến, ${this.recertificationAlerts.length} cảnh báo tái sát hạch, ${this.aiKnowledgeChunks.length} đoạn tri thức RAG nội bộ).`,
      );
    } catch (error) {
      await candidatePool.end().catch(() => undefined);
      if (requirePostgres) throw error;
      this.resetToSeed();
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho Phase 3 — dùng In-Memory Seeded Persistence (${this.xpTransactions.length} giao dịch XP, ${this.aiKnowledgeChunks.length} đoạn tri thức RAG).`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end().catch(() => undefined);
      this.pgPool = null;
    }
  }

  private async hydrateFromPostgres(pool: Pool): Promise<void> {
    const [
      badgeRes,
      xpRes,
      userBadgeRes,
      rewardRes,
      redemptionRes,
      pkgRes,
      leaseRes,
      alertRes,
      chunkRes,
      interactionRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, code, name, description, icon_key, criteria_type, threshold_value, xp_bonus, created_at
         FROM badges
         ORDER BY created_at ASC, code ASC`,
      ),
      pool.query(
        `SELECT id, learner_id, org_id, points_delta, reason_code, reference_type, reference_id, description, created_at
         FROM xp_transactions
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, learner_id, badge_id, awarded_at
         FROM user_badges
         ORDER BY awarded_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, code, title, description, category, cost_xp, stock_qty, is_active, created_at, updated_at
         FROM reward_items
         ORDER BY cost_xp ASC, code ASC`,
      ),
      pool.query(
        `SELECT id, learner_id, reward_id, spent_xp, voucher_code, status, redeemed_at
         FROM reward_redemptions
         ORDER BY redeemed_at DESC, id DESC`,
      ),
      pool.query(
        `SELECT id, package_code, course_id, class_id, title, version, encryption_algo,
                key_fingerprint, manifest_json, total_size_bytes, lease_duration_hours,
                status, created_at, updated_at
         FROM offline_content_packages
         ORDER BY created_at ASC, package_code ASC`,
      ),
      pool.query(
        `SELECT id, package_id, learner_id, enrollment_id, device_id, device_name,
                encrypted_cek, leased_at, expires_at, last_synced_at, status, review_seconds
         FROM offline_device_leases
         ORDER BY leased_at DESC, id DESC`,
      ),
      pool.query(
        `SELECT id, certificate_id, learner_id, org_id, course_id, alert_window_days,
                days_remaining, suggested_class_id, status, notified_at, created_at, updated_at
         FROM cert_recertification_alerts
         ORDER BY days_remaining ASC, alert_window_days ASC`,
      ),
      pool.query(
        `SELECT id, course_id, material_id, topic, source_title, section_ref, content_text, keywords, created_at
         FROM ai_knowledge_chunks
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, user_id, course_id, mode, prompt_text, response_json, provider_mode, created_at
         FROM ai_tutor_interactions
         ORDER BY created_at DESC, id DESC`,
      ),
    ]);

    this.badges = badgeRes.rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      description: r.description ? String(r.description) : null,
      iconKey: String(r.icon_key ?? 'award'),
      criteriaType: r.criteria_type as BadgeCriteriaType,
      thresholdValue: Number(r.threshold_value ?? 100),
      xpBonus: Number(r.xp_bonus ?? 50),
      createdAt: this.toIsoString(r.created_at),
    }));

    this.xpTransactions = xpRes.rows.map((r) => ({
      id: String(r.id),
      learnerId: String(r.learner_id),
      orgId: String(r.org_id),
      pointsDelta: Number(r.points_delta),
      reasonCode: r.reason_code as XpReasonCode,
      referenceType: r.reference_type ? String(r.reference_type) : null,
      referenceId: r.reference_id ? String(r.reference_id) : null,
      description: r.description ? String(r.description) : null,
      createdAt: this.toIsoString(r.created_at),
    }));

    this.userBadges = userBadgeRes.rows.map((r) => ({
      id: String(r.id),
      learnerId: String(r.learner_id),
      badgeId: String(r.badge_id),
      awardedAt: this.toIsoString(r.awarded_at),
    }));

    this.rewardItems = rewardRes.rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      title: String(r.title),
      description: r.description ? String(r.description) : null,
      category: r.category as RewardCategory,
      costXp: Number(r.cost_xp),
      stockQty: Number(r.stock_qty ?? 0),
      isActive: Boolean(r.is_active),
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.rewardRedemptions = redemptionRes.rows.map((r) => ({
      id: String(r.id),
      learnerId: String(r.learner_id),
      rewardId: String(r.reward_id),
      spentXp: Number(r.spent_xp),
      voucherCode: String(r.voucher_code),
      status: (r.status as RewardRedemptionStatus) ?? 'ISSUED',
      note: null,
      redeemedAt: this.toIsoString(r.redeemed_at),
    }));

    this.offlinePackages = pkgRes.rows.map((r) => ({
      id: String(r.id),
      packageCode: String(r.package_code),
      courseId: String(r.course_id),
      classId: r.class_id ? String(r.class_id) : null,
      title: String(r.title),
      version: String(r.version ?? '1.0.0'),
      encryptionAlgo: 'AES-256-GCM',
      keyFingerprint: String(r.key_fingerprint),
      manifestJson: this.normalizeManifest(r.manifest_json),
      totalSizeBytes: Number(r.total_size_bytes ?? 0),
      leaseDurationHours: Number(r.lease_duration_hours ?? 168),
      status: String(r.status).toUpperCase() === 'ARCHIVED' ? 'ARCHIVED' : 'READY',
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.offlineLeases = leaseRes.rows.map((r) => ({
      id: String(r.id),
      packageId: String(r.package_id),
      learnerId: String(r.learner_id),
      enrollmentId: r.enrollment_id ? String(r.enrollment_id) : null,
      deviceId: String(r.device_id),
      deviceName: r.device_name ? String(r.device_name) : null,
      encryptedCek: String(r.encrypted_cek),
      leasedAt: this.toIsoString(r.leased_at),
      expiresAt: this.toIsoString(r.expires_at),
      lastSyncedAt: this.toNullableIsoString(r.last_synced_at),
      reviewSeconds: r.review_seconds ?? {},
      revokedAt: null,
      revokedReason: null,
      status: (r.status as OfflineLeaseStatus) ?? 'ACTIVE',
    }));

    this.recertificationAlerts = alertRes.rows.map((r) => ({
      id: String(r.id),
      certificateId: String(r.certificate_id),
      learnerId: String(r.learner_id),
      orgId: String(r.org_id),
      courseId: String(r.course_id),
      alertWindowDays: (Number(r.alert_window_days) === 30 ? 30 : 60) as RecertAlertWindow,
      daysRemaining: Number(r.days_remaining ?? 0),
      suggestedClassId: r.suggested_class_id ? String(r.suggested_class_id) : null,
      status: (r.status as RecertAlertStatus) ?? 'PENDING',
      notifiedAt: this.toNullableIsoString(r.notified_at),
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.aiKnowledgeChunks = chunkRes.rows.map((r) => ({
      id: String(r.id),
      courseId: r.course_id ? String(r.course_id) : null,
      materialId: r.material_id ? String(r.material_id) : null,
      topic: String(r.topic),
      sourceTitle: String(r.source_title),
      sectionRef: String(r.section_ref),
      contentText: String(r.content_text),
      keywords: Array.isArray(r.keywords) ? r.keywords.map((kw: unknown) => String(kw)) : [],
      createdAt: this.toIsoString(r.created_at),
    }));

    this.aiTutorInteractions = interactionRes.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      courseId: r.course_id ? String(r.course_id) : null,
      mode: r.mode as AiInteractionMode,
      promptText: String(r.prompt_text),
      responseJson:
        r.response_json && typeof r.response_json === 'object'
          ? (r.response_json as Record<string, unknown>)
          : {},
      providerMode: (r.provider_mode as AiProviderMode) ?? 'LOCAL_RAG',
      createdAt: this.toIsoString(r.created_at),
    }));
  }

  // ===========================================================================
  // 1. GAMIFICATION: XP_TRANSACTIONS, BADGES, USER_BADGES, REWARDS & REDEMPTIONS
  // ===========================================================================

  public listBadges(): StoredBadgeRecord[] {
    return this.badges.map((b) => ({ ...b }));
  }

  public listUserBadges(learnerId?: string): StoredUserBadgeRecord[] {
    return this.userBadges
      .filter((ub) => !learnerId || ub.learnerId === learnerId)
      .map((ub) => ({ ...ub }));
  }

  public listXpTransactions(filter?: {
    learnerId?: string;
    orgId?: string;
    reasonCode?: XpReasonCode;
  }): StoredXpTransactionRecord[] {
    return this.xpTransactions
      .filter((tx) => !filter?.learnerId || tx.learnerId === filter.learnerId)
      .filter((tx) => !filter?.orgId || tx.orgId === filter.orgId)
      .filter((tx) => !filter?.reasonCode || tx.reasonCode === filter.reasonCode)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))
      .map((tx) => ({ ...tx }));
  }

  /** Không sắp xếp và sao chép cả sổ cái mỗi lần xét hạng sau khi cộng XP. */
  public getRankingTotals(periodStartMs: number) {
    // Tổng hợp XP theo người dùng
    const periodEarnedByUser = new Map<string, number>();
    const allTimeEarnedByUser = new Map<string, number>();
    const redeemedByUser = new Map<string, number>();

    for (const tx of this.xpTransactions) {
      const createdMs = Date.parse(tx.createdAt);
      if (tx.pointsDelta > 0) {
        allTimeEarnedByUser.set(
          tx.learnerId,
          (allTimeEarnedByUser.get(tx.learnerId) ?? 0) + tx.pointsDelta,
        );
        if (createdMs >= periodStartMs) {
          periodEarnedByUser.set(
            tx.learnerId,
            (periodEarnedByUser.get(tx.learnerId) ?? 0) + tx.pointsDelta,
          );
        }
      } else if (tx.pointsDelta < 0) {
        redeemedByUser.set(
          tx.learnerId,
          (redeemedByUser.get(tx.learnerId) ?? 0) + Math.abs(tx.pointsDelta),
        );
      }
    }
    return { periodEarnedByUser, allTimeEarnedByUser, redeemedByUser };
  }

  public getLearnerXpBalance(learnerId: string): {
    totalEarnedXp: number;
    redeemedXp: number;
    availableXp: number;
  } {
    let totalEarnedXp = 0;
    let redeemedXp = 0;
    for (const tx of this.xpTransactions) {
      if (tx.learnerId !== learnerId) continue;
      if (tx.pointsDelta > 0) {
        totalEarnedXp += tx.pointsDelta;
      } else if (tx.pointsDelta < 0) {
        redeemedXp += Math.abs(tx.pointsDelta);
      }
    }
    return {
      totalEarnedXp,
      redeemedXp,
      availableXp: Math.max(0, totalEarnedXp - redeemedXp),
    };
  }

  public hasXpTransactionForReference(params: {
    learnerId: string;
    reasonCode: XpReasonCode;
    referenceId: string;
  }): boolean {
    return this.xpTransactions.some(
      (tx) =>
        tx.learnerId === params.learnerId &&
        tx.reasonCode === params.reasonCode &&
        tx.referenceId === params.referenceId,
    );
  }

  /** Một học viên chỉ nhận XP một lần cho mỗi bài, bất kể kênh học hay số lần gửi lại. */
  public async awardLessonXp(input: {
    learnerId: string;
    orgId: string;
    lessonId: string;
    title: string;
  }): Promise<number> {
    return this.awardActivityXp({
      learnerId: input.learnerId,
      orgId: input.orgId,
      pointsDelta: 80,
      reasonCode: 'LESSON_COMPLETED',
      referenceType: 'LESSON',
      referenceId: input.lessonId,
      description: 'Hoàn thành bài học: ' + input.title,
    });
  }

  public async awardActivityXp(input: Omit<StoredXpTransactionRecord, 'id' | 'createdAt'> & {
    reasonCode: 'LESSON_COMPLETED' | 'EXAM_PASSED' | 'ATTENDANCE_PRESENT';
    referenceId: string;
  }): Promise<number> {
    if (this.hasXpTransactionForReference(input)) return 0;
    const record: StoredXpTransactionRecord = {
      ...input,
      id: generateUuidV7(),
      createdAt: new Date().toISOString(),
    };

    if (this.activePool) {
      const saved = await this.activePool.query(
        `INSERT INTO xp_transactions (
           id, learner_id, org_id, points_delta, reason_code,
           reference_type, reference_id, description, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT DO NOTHING`,
        [
          record.id,
          record.learnerId,
          record.orgId,
          record.pointsDelta,
          record.reasonCode,
          record.referenceType,
          record.referenceId,
          record.description,
          record.createdAt,
        ],
      );
      if (!saved.rowCount) return 0;
    }

    this.xpTransactions.push(record);
    return record.pointsDelta;
  }

  public async awardUserBadgeIfMissing(input: {
    learnerId: string;
    orgId: string;
    badgeId: string;
    awardedAt?: string;
  }): Promise<(StoredUserBadgeRecord & { bonusXp: number }) | null> {
    const existing = this.userBadges.find(
      (ub) => ub.learnerId === input.learnerId && ub.badgeId === input.badgeId,
    );
    if (existing) {
      return null;
    }

    const badge = this.badges.find((item) => item.id === input.badgeId);
    if (!badge) return null;
    const record: StoredUserBadgeRecord = {
      id: generateUuidV7(),
      learnerId: input.learnerId,
      badgeId: input.badgeId,
      awardedAt: input.awardedAt ?? new Date().toISOString(),
    };

    const bonus: StoredXpTransactionRecord = {
      id: generateUuidV7(),
      learnerId: record.learnerId,
      orgId: input.orgId,
      pointsDelta: badge.xpBonus,
      reasonCode: 'BADGE_BONUS',
      referenceType: 'BADGE',
      referenceId: badge.id,
      description: 'Nhận huy hiệu ' + badge.name,
      createdAt: record.awardedAt,
    };
    let credited = badge.xpBonus > 0 && !this.hasXpTransactionForReference({
      learnerId: record.learnerId, reasonCode: 'BADGE_BONUS', referenceId: badge.id,
    });
    if (this.activePool) {
      // Cấp huy hiệu và ghi thưởng trong một câu lệnh, kể cả khi nhiều tiến trình cùng xét.
      const saved = await this.activePool.query(
        `WITH awarded AS (
           INSERT INTO user_badges (id, learner_id, badge_id, awarded_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (learner_id, badge_id) DO NOTHING
           RETURNING learner_id, badge_id, awarded_at
         ), credited AS (
           INSERT INTO xp_transactions (id, learner_id, org_id, points_delta, reason_code,
                                        reference_type, reference_id, description, created_at)
           SELECT $5, learner_id, $6, $7::integer, 'BADGE_BONUS', 'BADGE', badge_id, $8, awarded_at
           FROM awarded WHERE $7::integer > 0
           ON CONFLICT DO NOTHING RETURNING id
         )
         SELECT EXISTS (SELECT FROM credited) AS credited FROM awarded`,
        [record.id, record.learnerId, record.badgeId, record.awardedAt,
          bonus.id, bonus.orgId, bonus.pointsDelta, bonus.description],
      );
      if (!saved.rows.length) return null;
      credited = saved.rows[0].credited;
    }

    if (credited) this.xpTransactions.push(bonus);
    this.userBadges.push(record);
    return { ...record, bonusXp: credited ? bonus.pointsDelta : 0 };
  }

  public listRewardItems(onlyActive = false): StoredRewardItemRecord[] {
    return this.rewardItems
      .filter((r) => !onlyActive || r.isActive)
      .sort((a, b) => a.costXp - b.costXp || a.code.localeCompare(b.code))
      .map((r) => ({ ...r }));
  }

  public getRewardItemById(id: string | null | undefined): StoredRewardItemRecord | undefined {
    if (!id) return undefined;
    const found = this.rewardItems.find((r) => r.id === id);
    return found ? { ...found } : undefined;
  }

  public async setRewardItemStock(
    rewardId: string,
    stockQty: number,
    isActive?: boolean,
  ): Promise<StoredRewardItemRecord> {
    const idx = this.rewardItems.findIndex((r) => r.id === rewardId);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy phần thưởng.');
    }
    const now = new Date().toISOString();
    const updated: StoredRewardItemRecord = {
      ...this.rewardItems[idx],
      stockQty: Math.max(0, Math.trunc(stockQty)),
      isActive: isActive !== undefined ? isActive : this.rewardItems[idx].isActive,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE reward_items SET stock_qty = $2, is_active = $3, updated_at = $4 WHERE id = $1`,
        [updated.id, updated.stockQty, updated.isActive, updated.updatedAt],
      );
    }

    this.rewardItems[idx] = updated;
    return { ...updated };
  }

  public listRewardRedemptions(learnerId?: string): StoredRewardRedemptionRecord[] {
    return this.rewardRedemptions
      .filter((rr) => !learnerId || rr.learnerId === learnerId)
      .sort((a, b) => Date.parse(b.redeemedAt) - Date.parse(a.redeemedAt))
      .map((rr) => ({ ...rr }));
  }

  private generateUniqueVoucherCode(year = new Date().getUTCFullYear()): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    while (true) {
      const bytes = crypto.randomBytes(6);
      let suffix = '';
      for (let i = 0; i < 6; i += 1) {
        suffix += alphabet[bytes[i] % alphabet.length];
      }
      const code = `VBS-RWD-${year}-${suffix}`;
      if (!this.rewardRedemptions.some((rr) => rr.voucherCode.toUpperCase() === code)) {
        return code;
      }
    }
  }

  public async redeemRewardAtomic(input: {
    rewardId: string;
    learnerId: string;
    orgId: string;
    note?: string | null;
  }): Promise<{
    reward: StoredRewardItemRecord;
    redemption: StoredRewardRedemptionRecord;
    transaction: StoredXpTransactionRecord;
    remainingAvailableXp: number;
  }> {
    const rewardIdx = this.rewardItems.findIndex((r) => r.id === input.rewardId);
    if (rewardIdx < 0) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        'Không tìm thấy phần thưởng yêu cầu trong danh mục đổi điểm XP.',
      );
    }

    const currentReward = this.rewardItems[rewardIdx];
    if (!currentReward.isActive || currentReward.stockQty <= 0) {
      throw new AppException('REWARD_OUT_OF_STOCK');
    }

    const balance = this.getLearnerXpBalance(input.learnerId);
    if (balance.availableXp < currentReward.costXp) {
      throw new AppException('REWARD_INSUFFICIENT_XP', undefined, {
        availableXp: balance.availableXp,
        requiredXp: currentReward.costXp,
      });
    }

    const now = new Date().toISOString();
    const year = new Date(now).getUTCFullYear();
    const voucherCode = this.generateUniqueVoucherCode(year);
    const cleanNote = input.note?.trim() || null;

    const updatedReward: StoredRewardItemRecord = {
      ...currentReward,
      stockQty: currentReward.stockQty - 1,
      updatedAt: now,
    };

    const redemption: StoredRewardRedemptionRecord = {
      id: generateUuidV7(),
      learnerId: input.learnerId,
      rewardId: currentReward.id,
      spentXp: currentReward.costXp,
      voucherCode,
      status: 'ISSUED',
      note: cleanNote,
      redeemedAt: now,
    };

    const txDescription = cleanNote
      ? `Đổi ${currentReward.costXp} XP nhận "${currentReward.title}" (Mã voucher: ${voucherCode}) — Ghi chú: ${cleanNote}`
      : `Đổi ${currentReward.costXp} XP nhận "${currentReward.title}" (Mã voucher: ${voucherCode})`;

    const transaction: StoredXpTransactionRecord = {
      id: generateUuidV7(),
      learnerId: input.learnerId,
      orgId: input.orgId,
      pointsDelta: -currentReward.costXp,
      reasonCode: 'REWARD_REDEEM',
      referenceType: 'REWARD_REDEMPTION',
      referenceId: redemption.id,
      description: txDescription,
      createdAt: now,
    };

    if (this.activePool) {
      const client = await this.activePool.connect();
      try {
        await client.query('BEGIN');
        // Các lần đổi quà khác nhau của cùng học viên cũng dùng chung số dư.
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [input.learnerId]);
        const ledger = await client.query<{ available: string }>(
          'SELECT COALESCE(SUM(points_delta), 0) AS available FROM xp_transactions WHERE learner_id = $1',
          [input.learnerId],
        );
        balance.availableXp = Number(ledger.rows[0].available);
        if (balance.availableXp < currentReward.costXp) {
          throw new AppException('REWARD_INSUFFICIENT_XP', undefined, {
            availableXp: balance.availableXp,
            requiredXp: currentReward.costXp,
          });
        }
        const stockUpdate = await client.query<{ stock_qty: number }>(
          `UPDATE reward_items
           SET stock_qty = stock_qty - 1, updated_at = $2
           WHERE id = $1 AND is_active = TRUE AND stock_qty > 0
           RETURNING stock_qty`,
          [currentReward.id, now],
        );
        if (!stockUpdate.rowCount) {
          throw new AppException('REWARD_OUT_OF_STOCK');
        }
        updatedReward.stockQty = Number(stockUpdate.rows[0].stock_qty);

        await client.query(
          `INSERT INTO reward_redemptions (
             id, learner_id, reward_id, spent_xp, voucher_code, status, redeemed_at
           ) VALUES ($1, $2, $3, $4, $5, 'ISSUED', $6)`,
          [
            redemption.id,
            redemption.learnerId,
            redemption.rewardId,
            redemption.spentXp,
            redemption.voucherCode,
            redemption.redeemedAt,
          ],
        );

        await client.query(
          `INSERT INTO xp_transactions (
             id, learner_id, org_id, points_delta, reason_code,
             reference_type, reference_id, description, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            transaction.id,
            transaction.learnerId,
            transaction.orgId,
            transaction.pointsDelta,
            transaction.reasonCode,
            transaction.referenceType,
            transaction.referenceId,
            transaction.description,
            transaction.createdAt,
          ],
        );

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    this.rewardItems[rewardIdx] = updatedReward;
    this.rewardRedemptions.unshift(redemption);
    this.xpTransactions.push(transaction);

    const remainingAvailableXp = Math.max(0, balance.availableXp - currentReward.costXp);

    return {
      reward: { ...updatedReward },
      redemption: { ...redemption },
      transaction: { ...transaction },
      remainingAvailableXp,
    };
  }

  // ===========================================================================
  // 2. OFFLINE MINING MODE: CONTENT PACKAGES & DEVICE LEASES (AES-256-GCM)
  // ===========================================================================

  public listOfflinePackages(onlyReady = true): StoredOfflineContentPackageRecord[] {
    return this.offlinePackages
      .filter((pkg) => !onlyReady || pkg.status === 'READY')
      .map((pkg) => ({
        ...pkg,
        manifestJson: this.cloneValue(pkg.manifestJson),
      }));
  }

  public getOfflinePackageById(
    id: string | null | undefined,
  ): StoredOfflineContentPackageRecord | undefined {
    if (!id) return undefined;
    const found = this.offlinePackages.find((pkg) => pkg.id === id);
    return found
      ? {
          ...found,
          manifestJson: this.cloneValue(found.manifestJson),
        }
      : undefined;
  }

  public listOfflineLeases(filter?: {
    learnerId?: string;
    packageId?: string;
    deviceId?: string;
  }): StoredOfflineDeviceLeaseRecord[] {
    return this.offlineLeases
      .filter((ls) => !filter?.learnerId || ls.learnerId === filter.learnerId)
      .filter((ls) => !filter?.packageId || ls.packageId === filter.packageId)
      .filter((ls) => !filter?.deviceId || ls.deviceId === filter.deviceId)
      .sort((a, b) => Date.parse(b.leasedAt) - Date.parse(a.leasedAt))
      .map((ls) => ({ ...ls }));
  }

  public getOfflineLeaseById(
    leaseId: string | null | undefined,
  ): StoredOfflineDeviceLeaseRecord | undefined {
    if (!leaseId) return undefined;
    const found = this.offlineLeases.find((ls) => ls.id === leaseId);
    return found ? { ...found } : undefined;
  }

  public async upsertOfflineDeviceLease(input: {
    packageId: string;
    learnerId: string;
    enrollmentId: string | null;
    deviceId: string;
    deviceName?: string | null;
    encryptedCek: string;
    leasedAt: string;
    expiresAt: string;
  }): Promise<StoredOfflineDeviceLeaseRecord> {
    const existingIdx = this.offlineLeases.findIndex(
      (ls) =>
        ls.packageId === input.packageId &&
        ls.learnerId === input.learnerId &&
        ls.deviceId === input.deviceId,
    );

    const record: StoredOfflineDeviceLeaseRecord = {
      id: existingIdx >= 0 ? this.offlineLeases[existingIdx].id : generateUuidV7(),
      packageId: input.packageId,
      learnerId: input.learnerId,
      enrollmentId: input.enrollmentId,
      deviceId: input.deviceId,
      deviceName: input.deviceName ?? null,
      encryptedCek: input.encryptedCek,
      leasedAt: input.leasedAt,
      expiresAt: input.expiresAt,
      lastSyncedAt: existingIdx >= 0 ? this.offlineLeases[existingIdx].lastSyncedAt : null,
      reviewSeconds: this.offlineLeases[existingIdx]?.reviewSeconds ?? {},
      revokedAt: null,
      revokedReason: null,
      status: 'ACTIVE',
    };

    if (this.activePool) {
      const res = await this.activePool.query<{ id: string }>(
        `INSERT INTO offline_device_leases (
           id, package_id, learner_id, enrollment_id, device_id, device_name,
           encrypted_cek, leased_at, expires_at, last_synced_at, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ACTIVE')
         ON CONFLICT (package_id, learner_id, device_id) DO UPDATE SET
           enrollment_id = EXCLUDED.enrollment_id,
           device_name   = EXCLUDED.device_name,
           encrypted_cek = EXCLUDED.encrypted_cek,
           leased_at     = EXCLUDED.leased_at,
           expires_at    = EXCLUDED.expires_at,
           status        = 'ACTIVE'
         RETURNING id`,
        [
          record.id,
          record.packageId,
          record.learnerId,
          record.enrollmentId,
          record.deviceId,
          record.deviceName,
          record.encryptedCek,
          record.leasedAt,
          record.expiresAt,
          record.lastSyncedAt,
        ],
      );
      record.id = String(res.rows[0].id);
    }

    if (existingIdx >= 0) {
      this.offlineLeases[existingIdx] = record;
    } else {
      this.offlineLeases.unshift(record);
    }
    return { ...record };
  }

  public async syncOfflineReview(
    lease: StoredOfflineDeviceLeaseRecord,
    seconds: Record<string, number>,
    syncedAt: string,
  ): Promise<void> {
    const current = this.offlineLeases.find((l) => l.id === lease.id);
    if (!current || current.status !== 'ACTIVE' || current.encryptedCek !== lease.encryptedCek) {
      throw new AppException('OFFLINE_LEASE_REVOKED');
    }
    let merged = { ...current.reviewSeconds };
    if (this.activePool) {
      // Gộp ngay trên dòng hiện hành để lần gửi lại không làm giảm tiến độ.
      const saved = await this.activePool.query(
        `UPDATE offline_device_leases AS l
         SET last_synced_at = GREATEST(last_synced_at, $2),
             review_seconds = review_seconds || (
               SELECT jsonb_object_agg(key, GREATEST(value::int, (l.review_seconds ->> key)::int))
               FROM jsonb_each_text($3::jsonb)
             )
         WHERE id = $1 AND status = 'ACTIVE' AND expires_at > NOW() AND encrypted_cek = $4
         RETURNING review_seconds, last_synced_at`,
        [lease.id, syncedAt, JSON.stringify(seconds), lease.encryptedCek],
      );
      if (!saved.rowCount) throw new AppException('OFFLINE_LEASE_REVOKED');
      merged = saved.rows[0].review_seconds;
      syncedAt = this.toIsoString(saved.rows[0].last_synced_at);
    } else {
      for (const [id, value] of Object.entries(seconds)) {
        merged[id] = Math.max(merged[id] ?? 0, value);
      }
    }
    current.reviewSeconds = merged;
    current.lastSyncedAt = syncedAt;
  }

  public async updateOfflineLeaseStatus(
    leaseId: string,
    patch: {
      status?: OfflineLeaseStatus;
      lastSyncedAt?: string | null;
      expiresAt?: string;
      revokedAt?: string | null;
      revokedReason?: string | null;
    },
  ): Promise<StoredOfflineDeviceLeaseRecord> {
    const idx = this.offlineLeases.findIndex((ls) => ls.id === leaseId);
    if (idx < 0) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        'Không tìm thấy giấy phép học liệu ngoại tuyến trên thiết bị.',
      );
    }

    const current = this.offlineLeases[idx];
    const updated: StoredOfflineDeviceLeaseRecord = {
      ...current,
      status: patch.status ?? current.status,
      lastSyncedAt: patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : current.lastSyncedAt,
      expiresAt: patch.expiresAt ?? current.expiresAt,
      revokedAt: patch.revokedAt !== undefined ? patch.revokedAt : current.revokedAt,
      revokedReason:
        patch.revokedReason !== undefined ? patch.revokedReason : current.revokedReason,
    };

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE offline_device_leases
         SET status = $2,
             last_synced_at = $3,
             expires_at = $4
         WHERE id = $1`,
        [updated.id, updated.status, updated.lastSyncedAt, updated.expiresAt],
      );
    }

    this.offlineLeases[idx] = updated;
    return { ...updated };
  }

  // ===========================================================================
  // 3. SAFETY RECERTIFICATION ALERTS (30 / 60 NGÀY)
  // ===========================================================================

  public listPhase3HistoricalCertificates(nowMs = Date.now()): StoredCertificateRecord[] {
    return this.historicalCertificates.map((c) => {
      let effectiveStatus = c.status;
      if (effectiveStatus !== 'REVOKED' && c.expiresAt) {
        const expMs = Date.parse(c.expiresAt);
        if (Number.isFinite(expMs) && expMs < nowMs) {
          effectiveStatus = 'EXPIRED';
        }
      }
      return {
        ...c,
        status: effectiveStatus,
        snapshotPayload: this.cloneValue(c.snapshotPayload),
      };
    });
  }

  public listRecertificationAlerts(filter?: {
    windowDays?: RecertAlertWindow;
    status?: RecertAlertStatus;
    orgId?: string;
    courseId?: string;
    learnerId?: string;
  }): StoredRecertificationAlertRecord[] {
    return this.recertificationAlerts
      .filter((al) => !filter?.windowDays || al.alertWindowDays === filter.windowDays)
      .filter((al) => !filter?.status || al.status === filter.status)
      .filter((al) => !filter?.orgId || al.orgId === filter.orgId)
      .filter((al) => !filter?.courseId || al.courseId === filter.courseId)
      .filter((al) => !filter?.learnerId || al.learnerId === filter.learnerId)
      .sort((a, b) => a.daysRemaining - b.daysRemaining || a.alertWindowDays - b.alertWindowDays)
      .map((al) => ({ ...al }));
  }

  public async upsertRecertificationAlert(input: {
    certificateId: string;
    learnerId: string;
    orgId: string;
    courseId: string;
    alertWindowDays: RecertAlertWindow;
    daysRemaining: number;
    suggestedClassId: string | null;
    status?: RecertAlertStatus;
    notifiedAt?: string | null;
  }): Promise<{ record: StoredRecertificationAlertRecord; isCreated: boolean }> {
    const now = new Date().toISOString();
    const existingIdx = this.recertificationAlerts.findIndex(
      (al) =>
        al.certificateId === input.certificateId &&
        al.alertWindowDays === input.alertWindowDays,
    );

    const isCreated = existingIdx < 0;
    const prev = existingIdx >= 0 ? this.recertificationAlerts[existingIdx] : undefined;

    const record: StoredRecertificationAlertRecord = {
      id: prev?.id ?? generateUuidV7(),
      certificateId: input.certificateId,
      learnerId: input.learnerId,
      orgId: input.orgId,
      courseId: input.courseId,
      alertWindowDays: input.alertWindowDays,
      daysRemaining: input.daysRemaining,
      suggestedClassId: input.suggestedClassId,
      status: input.status ?? prev?.status ?? 'PENDING',
      notifiedAt: input.notifiedAt !== undefined ? input.notifiedAt : (prev?.notifiedAt ?? null),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };

    if (this.activePool) {
      const res = await this.activePool.query<{ id: string; status: RecertAlertStatus; notified_at: Date | null }>(
        `INSERT INTO cert_recertification_alerts (
           id, certificate_id, learner_id, org_id, course_id,
           alert_window_days, days_remaining, suggested_class_id,
           status, notified_at, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (certificate_id, alert_window_days) DO UPDATE SET
           days_remaining     = EXCLUDED.days_remaining,
           suggested_class_id = EXCLUDED.suggested_class_id,
           org_id             = EXCLUDED.org_id,
           status             = CASE WHEN EXCLUDED.status = 'PENDING'
                                     THEN cert_recertification_alerts.status ELSE EXCLUDED.status END,
           notified_at        = COALESCE(EXCLUDED.notified_at, cert_recertification_alerts.notified_at),
           updated_at         = EXCLUDED.updated_at
         RETURNING id, status, notified_at`,
        [
          record.id,
          record.certificateId,
          record.learnerId,
          record.orgId,
          record.courseId,
          record.alertWindowDays,
          record.daysRemaining,
          record.suggestedClassId,
          record.status,
          record.notifiedAt,
          record.createdAt,
          record.updatedAt,
        ],
      );
      record.id = String(res.rows[0].id);
      record.status = res.rows[0].status;
      record.notifiedAt = this.toNullableIsoString(res.rows[0].notified_at);
    }

    if (existingIdx >= 0) {
      this.recertificationAlerts[existingIdx] = { ...record };
    } else {
      this.recertificationAlerts.push(record);
    }

    return { record: { ...record }, isCreated };
  }

  // ===========================================================================
  // 4. INTRANET RAG KNOWLEDGE CHUNKS & AI TUTOR INTERACTIONS
  // ===========================================================================

  public listAiKnowledgeChunks(filter?: {
    courseId?: string | null;
    topic?: string | null;
  }): StoredAiKnowledgeChunkRecord[] {
    return this.aiKnowledgeChunks
      .filter((ch) => !filter?.courseId || ch.courseId === filter.courseId)
      .filter(
        (ch) =>
          !filter?.topic ||
          ch.topic.toLowerCase().includes(filter.topic.trim().toLowerCase()),
      )
      .map((ch) => ({
        ...ch,
        keywords: [...ch.keywords],
      }));
  }

  public listAiTutorInteractions(userId?: string): StoredAiTutorInteractionRecord[] {
    return this.aiTutorInteractions
      .filter((it) => !userId || it.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((it) => ({
        ...it,
        responseJson: this.cloneValue(it.responseJson),
      }));
  }

  public async createAiTutorInteraction(input: {
    userId: string;
    courseId?: string | null;
    mode: AiInteractionMode;
    promptText: string;
    responseJson: Record<string, unknown>;
    providerMode: AiProviderMode;
  }): Promise<StoredAiTutorInteractionRecord> {
    const now = new Date().toISOString();
    const record: StoredAiTutorInteractionRecord = {
      id: generateUuidV7(),
      userId: input.userId,
      courseId: input.courseId ?? null,
      mode: input.mode,
      promptText: input.promptText.trim(),
      responseJson: this.cloneValue(input.responseJson),
      providerMode: input.providerMode,
      createdAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO ai_tutor_interactions (
           id, user_id, course_id, mode, prompt_text, response_json, provider_mode, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [
          record.id,
          record.userId,
          record.courseId,
          record.mode,
          record.promptText,
          JSON.stringify(record.responseJson),
          record.providerMode,
          record.createdAt,
        ],
      );
    }

    this.aiTutorInteractions.unshift(record);
    return {
      ...record,
      responseJson: this.cloneValue(record.responseJson),
    };
  }
}
