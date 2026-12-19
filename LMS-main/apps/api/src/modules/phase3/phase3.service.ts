import * as crypto from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  AskAiTutorSchema,
  type AiCourseDto,
  CreateOfflineLeaseSchema,
  GenerateAiQuizSchema,
  isOrgPathInTree,
  LeaderboardQuerySchema,
  ListOfflinePackagesQuerySchema,
  ListRecertificationAlertsQuerySchema,
  RedeemRewardSchema,
  RevokeOfflineLeaseSchema,
  RunRecertificationScanSchema,
  SyncOfflineProgressBatchSchema,
  XP_REASON_CODE_LABELS_VN,
  type AiCitationDto,
  type AiProviderMode,
  type AskAiTutorResponseDto,
  type BadgeDto,
  type GenerateAiQuizResponseDto,
  type GeneratedAiQuestionDraftDto,
  type LeaderboardPeriod,
  type LeaderboardScope,
  type LeaderboardUnitRankEntryDto,
  type LearnerLeaderboardOverviewDto,
  type OfflineDeviceLeaseDto,
  type OfflineLeaseStatus,
  type OfflineLessonBundleItemDto,
  type OfflinePackageDto,
  type OrganizationDto,
  type RecertAlertStatus,
  type RecertAlertWindow,
  type RecertificationAlertDto,
  type RedeemRewardResponseDto,
  type RewardItemDto,
  type RewardRedemptionDto,
  type RunRecertificationScanResponseDto,
  type SyncOfflineProgressBatchResponseDto,
  type XpTransactionDto,
} from '@lms/shared-types';
import type { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { ExamStoreService } from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import { GamificationService } from './gamification.service';
import {
  Phase3StoreService,
  type StoredOfflineContentPackageRecord,
  type StoredOfflineDeviceLeaseRecord,
  type StoredRecertificationAlertRecord,
  type StoredRewardItemRecord,
} from '../../storage/phase3-store.service';
import type {
  StoredClassEnrollmentRecord,
  StoredClassRecord,
} from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import type { StoredCertificateRecord } from '../../storage/sprint5-seed-data';
import { Sprint5StoreService } from '../../storage/sprint5-store.service';
import { AuditLogService, type AuditActorContext } from '../audit/audit-log.service';
import {
  answerQuestionWithLocalRag,
  generateQuizDraftsFromSourceText,
  stripVietnameseDiacritics,
  validateIntranetDrafts,
} from './intranet-rag.util';

// =============================================================================
// MẬT MÃ HỌC NGOẠI TUYẾN VÙNG MỎ AES-256-GCM (DEVICE-BOUND CEK WRAPPING)
// =============================================================================

const developmentVaultKey = crypto.randomBytes(32);

function resolveOfflineVaultMasterKey(): Buffer {
  const raw = process.env.OFFLINE_CONTENT_MASTER_KEY?.trim();
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  if (raw || process.env.NODE_ENV === 'production') {
    throw new AppException('INTERNAL_SERVER_ERROR', 'Kho ngoại tuyến chưa được cấu hình khóa hợp lệ.');
  }
  return developmentVaultKey;
}

function deriveDeviceBoundKek(params: {
  learnerId: string;
  deviceId: string;
  packageId: string;
}): Buffer {
  const masterKey = resolveOfflineVaultMasterKey();
  return crypto
    .createHmac('sha256', masterKey)
    .update(
      `vbs-tkv-offline-kek:v1|${params.learnerId}|${params.deviceId}|${params.packageId}`,
      'utf8',
    )
    .digest();
}

export function wrapOfflineDeviceCek(params: {
  cek: Buffer;
  learnerId: string;
  deviceId: string;
  packageId: string;
}): string {
  const kek = deriveDeviceBoundKek(params);
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(
    `${params.learnerId}|${params.deviceId}|${params.packageId}`,
    'utf8',
  );
  const cipher = crypto.createCipheriv('aes-256-gcm', kek, iv);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(params.cek), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `aes256gcm:cek:v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function unwrapOfflineDeviceCek(params: {
  encryptedCek: string;
  learnerId: string;
  deviceId: string;
  packageId: string;
}): Buffer {
  const parts = params.encryptedCek.split(':');
  if (
    parts.length !== 6 ||
    parts[0] !== 'aes256gcm' ||
    parts[1] !== 'cek' ||
    parts[2] !== 'v1'
  ) {
    throw new Error('Định dạng khóa CEK ngoại tuyến không hợp lệ.');
  }
  const iv = Buffer.from(parts[3], 'base64');
  const authTag = Buffer.from(parts[4], 'base64');
  const ciphertext = Buffer.from(parts[5], 'base64');
  const kek = deriveDeviceBoundKek(params);
  const aad = Buffer.from(
    `${params.learnerId}|${params.deviceId}|${params.packageId}`,
    'utf8',
  );
  const decipher = crypto.createDecipheriv('aes-256-gcm', kek, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptOfflineLessonPayload(params: {
  cek: Buffer;
  packageId: string;
  lessonId: string;
  plainPayload: Record<string, unknown>;
}): {
  encryptedPayloadBase64: string;
  ivBase64: string;
  authTagBase64: string;
  sha256Checksum: string;
} {
  const iv = crypto.randomBytes(12);
  const aad = Buffer.from(`${params.packageId}|${params.lessonId}`, 'utf8');
  const cipher = crypto.createCipheriv('aes-256-gcm', params.cek, iv);
  cipher.setAAD(aad);
  const plaintextBuf = Buffer.from(JSON.stringify(params.plainPayload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const sha256Checksum = crypto.createHash('sha256').update(encrypted).digest('hex');

  return {
    encryptedPayloadBase64: encrypted.toString('base64'),
    ivBase64: iv.toString('base64'),
    authTagBase64: authTag.toString('base64'),
    sha256Checksum,
  };
}

export function decryptOfflineLessonPayload(params: {
  cek: Buffer;
  packageId: string;
  item: Pick<
    OfflineLessonBundleItemDto,
    'lessonId' | 'encryptedPayloadBase64' | 'ivBase64' | 'authTagBase64' | 'sha256Checksum'
  >;
}): Record<string, unknown> {
  if (!params.item.ivBase64 || !params.item.authTagBase64) {
    throw new Error('Thiếu IV hoặc AuthTag AES-256-GCM trên gói bài học ngoại tuyến.');
  }
  const ciphertext = Buffer.from(params.item.encryptedPayloadBase64, 'base64');
  const actualSha = crypto.createHash('sha256').update(ciphertext).digest('hex');
  if (actualSha !== params.item.sha256Checksum) {
    throw new Error('Mã kiểm toàn vẹn SHA-256 của gói bài học không khớp.');
  }
  const iv = Buffer.from(params.item.ivBase64, 'base64');
  const authTag = Buffer.from(params.item.authTagBase64, 'base64');
  const aad = Buffer.from(`${params.packageId}|${params.item.lessonId}`, 'utf8');
  const decipher = crypto.createDecipheriv('aes-256-gcm', params.cek, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(authTag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plain.toString('utf8')) as Record<string, unknown>;
}

// =============================================================================
// PHASE 3 ORCHESTRATION SERVICE
// =============================================================================

@Injectable()
export class Phase3Service {
  private readonly logger = new Logger(Phase3Service.name);

  constructor(
    private readonly phase3Store: Phase3StoreService,
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly examStore: ExamStoreService,
    private readonly sprint5Store: Sprint5StoreService,
    private readonly gamification: GamificationService,
    private readonly auditLogService: AuditLogService,
  ) {}

  private assertLearner(user: AuthenticatedUserContext): void {
    if (user.activeRole !== 'HV') throw new AppException('RBAC_PERMISSION_DENIED');
  }

  private parseZod<T>(
    schema: {
      safeParse: (
        data: unknown,
      ) =>
        | { success: true; data: T }
        | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } };
    },
    input: unknown,
  ): T {
    const parsed = schema.safeParse(input ?? {});
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        first?.message || 'Dữ liệu đầu vào không hợp lệ.',
        {
          issues: parsed.error.issues.map((iss) => ({
            path: iss.path.join('.'),
            message: iss.message,
          })),
        },
      );
    }
    return parsed.data;
  }

  private toRewardDto(item: StoredRewardItemRecord, availableXp: number): RewardItemDto {
    return {
      id: item.id,
      code: item.code,
      name: item.title,
      description: item.description,
      category: item.category,
      xpCost: item.costXp,
      stockQuantity: item.stockQty,
      isActive: item.isActive,
      canRedeem: item.isActive && item.stockQty > 0 && availableXp >= item.costXp,
      imageKey: null,
    };
  }

  // ===========================================================================
  // 1. GAMIFICATION: LEADERBOARD, XP LEDGER, BADGES & REWARD REDEMPTION
  // ===========================================================================

  public getLearnerLeaderboard(
    rawQuery: Record<string, unknown>,
    user: AuthenticatedUserContext,
  ): LearnerLeaderboardOverviewDto {
    this.assertLearner(user);
    const query = this.parseZod(LeaderboardQuerySchema, rawQuery);
    const period: LeaderboardPeriod = query.period ?? 'ALL_TIME';
    const scope: LeaderboardScope = query.scope ?? 'UNIT';
    const limit = query.limit ?? 50;
    const {
      callerMemberUnit, targetUnitOrg, fullRankings, allUsers, allOrgs, badgesByUser,
      allTimeEarnedByUser, periodEarnedByUser, redeemedByUser,
    } = this.gamification.unitRanking(user, period, query.orgId);

    const myEntry = fullRankings.find((r) => r.userId === user.userId);
    const myRank = myEntry ? myEntry.rank : null;
    const rankings = scope === 'TKV' ? [] : fullRankings.slice(0, limit);

    // Bảng xếp hạng Đơn vị thành viên TKV (quy tụ theo đơn vị cấp 2)
    const unitStatsMap = new Map<
      string,
      {
        org: OrganizationDto;
        totalXp: number;
        learners: Set<string>;
        badgesEarnedCount: number;
      }
    >();

    for (const u of allUsers) {
      if (u.status !== 'ACTIVE') continue;
      const periodXp = periodEarnedByUser.get(u.id) ?? 0;
      const totalXp = allTimeEarnedByUser.get(u.id) ?? 0;
      const bCount = badgesByUser.get(u.id)?.size ?? 0;
      if (periodXp === 0 && totalXp === 0 && bCount === 0) continue;

      const memberUnit = this.gamification.resolveMemberUnitOrg(u.orgId) ?? allOrgs.get(u.orgId);
      if (!memberUnit) continue;

      let agg = unitStatsMap.get(memberUnit.id);
      if (!agg) {
        agg = {
          org: memberUnit,
          totalXp: 0,
          learners: new Set(),
          badgesEarnedCount: 0,
        };
        unitStatsMap.set(memberUnit.id, agg);
      }
      agg.totalXp += periodXp;
      agg.learners.add(u.id);
      agg.badgesEarnedCount += bCount;
    }

    const sortedUnits = Array.from(unitStatsMap.values()).sort(
      (a, b) =>
        b.totalXp - a.totalXp ||
        b.badgesEarnedCount - a.badgesEarnedCount ||
        a.org.name.localeCompare(b.org.name, 'vi'),
    );

    const unitRankings: LeaderboardUnitRankEntryDto[] = sortedUnits.map((u, idx) => {
      const activeLearnersCount = Math.max(1, u.learners.size);
      return {
        rank: idx + 1,
        orgId: u.org.id,
        orgCode: u.org.code,
        orgName: u.org.name,
        totalXp: u.totalXp,
        avgXpPerLearner: Math.round(u.totalXp / activeLearnersCount),
        activeLearnersCount,
        badgesEarnedCount: u.badgesEarnedCount,
        isCurrentUserUnit: callerMemberUnit ? u.org.id === callerMemberUnit.id : false,
      };
    });

    const myUnitRank =
      unitRankings.find((ur) => ur.isCurrentUserUnit)?.rank ?? null;

    // Số dư sổ cái XP của người dùng hiện tại
    const totalEarnedXp = allTimeEarnedByUser.get(user.userId) ?? 0;
    const redeemedXp = redeemedByUser.get(user.userId) ?? 0;
    const availableXp = Math.max(0, totalEarnedXp - redeemedXp);
    const myPeriodXp = periodEarnedByUser.get(user.userId) ?? 0;

    const myAwardedMap = badgesByUser.get(user.userId) ?? new Map<string, string>();
    const badges: BadgeDto[] = this.phase3Store.listBadges().map((b) => {
      const awardedAt = myAwardedMap.get(b.id) ?? null;
      const isEarned = awardedAt !== null;
      let progressCurrent = this.gamification.progress(user.userId, b.criteriaType);

      if (isEarned && progressCurrent < b.thresholdValue) {
        progressCurrent = b.thresholdValue;
      }

      const progressPct = isEarned
        ? 100
        : Math.min(
            100,
            Math.max(0, Math.round((progressCurrent / Math.max(1, b.thresholdValue)) * 100)),
          );

      return {
        id: b.id,
        code: b.code,
        name: b.name,
        description: b.description ?? '',
        iconKey: b.iconKey,
        criteriaType: b.criteriaType,
        criteriaThreshold: b.thresholdValue,
        bonusXp: b.xpBonus,
        isEarned,
        awardedAt,
        progressCurrent,
        progressPct,
      };
    });

    const earnedBadgesCount = badges.filter((b) => b.isEarned).length;

    // Sổ cái XP gần đây của người dùng (kèm số dư lũy kế balanceAfter)
    const myChronologicalTxs = this.phase3Store.listXpTransactions({
      learnerId: user.userId,
    });
    let runningBalance = 0;
    const enrichedTxs: XpTransactionDto[] = myChronologicalTxs.map((tx) => {
      runningBalance += tx.pointsDelta;
      return {
        id: tx.id,
        userId: tx.learnerId,
        amount: tx.pointsDelta,
        balanceAfter: Math.max(0, runningBalance),
        reasonCode: tx.reasonCode,
        reasonLabel: XP_REASON_CODE_LABELS_VN[tx.reasonCode] ?? tx.reasonCode,
        refType: tx.referenceType,
        refId: tx.referenceId,
        description:
          tx.description ?? XP_REASON_CODE_LABELS_VN[tx.reasonCode] ?? tx.reasonCode,
        createdAt: tx.createdAt,
      };
    });
    const recentTransactions = enrichedTxs.slice().reverse().slice(0, 20);

    // Danh mục quà đổi điểm & lịch sử đổi quà của người dùng
    const rewardRecords = this.phase3Store.listRewardItems(false);
    const rewardById = new Map(rewardRecords.map((r) => [r.id, r]));
    const rewards: RewardItemDto[] = rewardRecords.map((r) =>
      this.toRewardDto(r, availableXp),
    );

    const myRedemptions: RewardRedemptionDto[] = this.phase3Store
      .listRewardRedemptions(user.userId)
      .map((rr) => {
        const item = rewardById.get(rr.rewardId);
        return {
          id: rr.id,
          rewardId: rr.rewardId,
          rewardCode: item?.code ?? 'RWD-UNKNOWN',
          rewardName: item?.title ?? 'Phần thưởng học tập VBS–TKV',
          category: item?.category ?? 'LEARNING_MATERIAL',
          userId: rr.learnerId,
          xpSpent: rr.spentXp,
          voucherCode: rr.voucherCode,
          status: rr.status,
          note: rr.note ?? null,
          redeemedAt: rr.redeemedAt,
        };
      });

    const nextRewardCost = rewards
      .filter((r) => r.isActive && r.stockQuantity > 0 && r.xpCost > availableXp)
      .map((r) => r.xpCost)
      .sort((a, b) => a - b)[0];

    return {
      period,
      scope,
      orgId: targetUnitOrg.id,
      orgName: targetUnitOrg.name,
      myRank,
      myUnitRank,
      myPeriodXp,
      totalEarnedXp,
      redeemedXp,
      availableXp,
      earnedBadgesCount,
      totalBadgesCount: badges.length,
      nextMilestoneXp: nextRewardCost
        ? redeemedXp + nextRewardCost
        : Math.ceil((totalEarnedXp + 1) / 500) * 500,
      rankings,
      unitRankings,
      badges,
      recentTransactions,
      rewards,
      myRedemptions,
    };
  }

  public async redeemReward(
    rewardId: string,
    rawBody: unknown,
    user: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<RedeemRewardResponseDto> {
    this.assertLearner(user);
    const dto = this.parseZod(RedeemRewardSchema, rawBody ?? {});
    const outcome = await this.phase3Store.redeemRewardAtomic({
      rewardId,
      learnerId: user.userId,
      orgId: user.orgId,
      note: dto.note ?? null,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'REWARD_REDEMPTION',
      targetId: outcome.redemption.id,
      targetLabel: `Đổi ${outcome.redemption.spentXp} XP nhận "${outcome.reward.title}" (${outcome.redemption.voucherCode})`,
      changesDiff: {
        summary: 'Học viên quy đổi điểm XP tích lũy sang phần thưởng / voucher VBS–TKV.',
        after: {
          rewardId: outcome.reward.id,
          rewardCode: outcome.reward.code,
          spentXp: outcome.redemption.spentXp,
          voucherCode: outcome.redemption.voucherCode,
          remainingAvailableXp: outcome.remainingAvailableXp,
          remainingStockQty: outcome.reward.stockQty,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      redemption: {
        id: outcome.redemption.id,
        rewardId: outcome.reward.id,
        rewardCode: outcome.reward.code,
        rewardName: outcome.reward.title,
        category: outcome.reward.category,
        userId: user.userId,
        xpSpent: outcome.redemption.spentXp,
        voucherCode: outcome.redemption.voucherCode,
        status: outcome.redemption.status,
        note: outcome.redemption.note ?? null,
        redeemedAt: outcome.redemption.redeemedAt,
      },
      transaction: {
        id: outcome.transaction.id,
        userId: user.userId,
        amount: outcome.transaction.pointsDelta,
        balanceAfter: outcome.remainingAvailableXp,
        reasonCode: outcome.transaction.reasonCode,
        reasonLabel: XP_REASON_CODE_LABELS_VN[outcome.transaction.reasonCode],
        refType: outcome.transaction.referenceType,
        refId: outcome.transaction.referenceId,
        description:
          outcome.transaction.description ??
          XP_REASON_CODE_LABELS_VN[outcome.transaction.reasonCode],
        createdAt: outcome.transaction.createdAt,
      },
      remainingAvailableXp: outcome.remainingAvailableXp,
      updatedReward: this.toRewardDto(outcome.reward, outcome.remainingAvailableXp),
    };
  }

  // ===========================================================================
  // 2. HỌC NGOẠI TUYẾN VÙNG MỎ MÃ HÓA AES-256-GCM (LEASE, REVOKE, SYNC)
  // ===========================================================================

  private listActiveOrCompletedEnrollments(learnerId: string): Array<{
    enrollment: StoredClassEnrollmentRecord;
    cls: StoredClassRecord;
  }> {
    const enrollments = this.sprint2Store.listEnrollmentsByLearner(learnerId);
    const out: Array<{ enrollment: StoredClassEnrollmentRecord; cls: StoredClassRecord }> = [];
    for (const enr of enrollments) {
      if (enr.status !== 'ACTIVE' && enr.status !== 'COMPLETED') continue;
      const cls = this.sprint2Store.getClassById(enr.classId);
      if (!cls) continue;
      if (cls.status === 'CANCELLED' || cls.status === 'DRAFT') continue;
      out.push({ enrollment: enr, cls });
    }
    return out;
  }

  private findEligibleEnrollmentForPackage(
    learnerId: string,
    pkg: StoredOfflineContentPackageRecord,
  ): { enrollment: StoredClassEnrollmentRecord; cls: StoredClassRecord } | undefined {
    const eligible = this.listActiveOrCompletedEnrollments(learnerId);
    return eligible.find(({ cls }) =>
      cls.courseId === pkg.courseId && (!pkg.classId || cls.id === pkg.classId),
    );
  }

  private resolveEffectiveLeaseStatus(
    lease: StoredOfflineDeviceLeaseRecord,
    nowMs = Date.now(),
  ): OfflineLeaseStatus {
    if (lease.status === 'REVOKED') return 'REVOKED';
    if (lease.status === 'EXPIRED' || Date.parse(lease.expiresAt) <= nowMs) {
      return 'EXPIRED';
    }
    return 'ACTIVE';
  }

  private computePackageSha256(pkg: StoredOfflineContentPackageRecord): string {
    const canonical = [
      pkg.packageCode,
      pkg.version,
      ...pkg.manifestJson.bundleItems.map((i) => `${i.lessonId}:${i.sha256Checksum}`),
    ].join('|');
    return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  }

  public listOfflinePackages(
    rawQuery: Record<string, unknown>,
    user: AuthenticatedUserContext,
  ): OfflinePackageDto[] {
    this.assertLearner(user);
    const query = this.parseZod(ListOfflinePackagesQuerySchema, rawQuery);
    const eligibleEnrollments = this.listActiveOrCompletedEnrollments(user.userId);

    if (query.classId) {
      const hasClassEnrollment = eligibleEnrollments.some(
        (item) => item.enrollment.classId === query.classId,
      );
      if (!hasClassEnrollment) {
        throw new AppException(
          'ENROLLMENT_NOT_ACTIVE',
          'Bạn chưa có ghi danh đang học (ACTIVE) hoặc đã hoàn thành (COMPLETED) tại lớp học này để tải gói ngoại tuyến.',
        );
      }
    } else if (eligibleEnrollments.length === 0) {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        'Bạn chưa có khóa học nào ở trạng thái đang học (ACTIVE) hoặc hoàn thành (COMPLETED) để tải gói học liệu ngoại tuyến.',
      );
    }

    const packages = this.phase3Store.listOfflinePackages(true);
    const userLeases = this.phase3Store.listOfflineLeases({
      learnerId: user.userId,
      ...(query.deviceId ? { deviceId: query.deviceId } : {}),
    });

    const out: OfflinePackageDto[] = [];

    for (const pkg of packages) {
      const matched = this.findEligibleEnrollmentForPackage(user.userId, pkg);
      if (!matched) continue;

      if (
        query.classId &&
        pkg.classId !== query.classId &&
        matched.enrollment.classId !== query.classId
      ) {
        continue;
      }

      const course = this.sprint2Store.getCourseById(pkg.courseId);
      const program = course?.programId
        ? this.sprint2Store.getProgramById(course.programId)
        : undefined;
      const cls = pkg.classId ? this.sprint2Store.getClassById(pkg.classId) : matched.cls;

      const items = pkg.manifestJson.bundleItems;
      const totalDurationSeconds = items.reduce(
        (sum, item) => sum + Math.max(0, Number(item.durationSeconds || 0)),
        0,
      );

      const latestLease = userLeases.find((ls) => ls.packageId === pkg.id);
      const effectiveLeaseStatus = latestLease
        ? this.resolveEffectiveLeaseStatus(latestLease)
        : null;

      out.push({
        packageId: pkg.id,
        packageCode: pkg.packageCode,
        title: pkg.title,
        enrollmentId: matched.enrollment.id,
        classId: cls?.id ?? pkg.classId,
        classCode: cls?.code ?? null,
        className: cls?.name ?? null,
        courseId: pkg.courseId,
        courseCode: course?.code ?? 'CRS',
        courseTitle: course?.title ?? pkg.title,
        programCategory: program?.category ?? null,
        isMandatorySafety: course?.isMandatory ?? true,
        version: pkg.version,
        encryptionAlgo: 'AES-256-GCM',
        keyFingerprint: pkg.keyFingerprint,
        lessonsCount: items.length,
        totalDurationSeconds,
        estimatedSizeBytes: pkg.totalSizeBytes,
        totalSizeBytes: pkg.totalSizeBytes,
        leaseTtlHours: pkg.leaseDurationHours,
        leaseDurationHours: pkg.leaseDurationHours,
        packageSha256: this.computePackageSha256(pkg),
        status: pkg.status,
        activeLeaseId: effectiveLeaseStatus === 'ACTIVE' ? latestLease!.id : null,
        activeLeaseExpiresAt:
          effectiveLeaseStatus === 'ACTIVE' ? latestLease!.expiresAt : null,
        activeLeaseStatus: effectiveLeaseStatus,
        updatedAt: pkg.updatedAt,
      });
    }

    return out;
  }

  public async leaseOfflinePackage(
    packageId: string,
    rawBody: unknown,
    user: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<OfflineDeviceLeaseDto> {
    this.assertLearner(user);
    const dto = this.parseZod(CreateOfflineLeaseSchema, rawBody);
    const pkg = this.phase3Store.getOfflinePackageById(packageId);
    if (!pkg || pkg.status !== 'READY') {
      throw new AppException('OFFLINE_PACKAGE_NOT_FOUND');
    }

    const matched = this.findEligibleEnrollmentForPackage(user.userId, pkg);
    if (!matched) {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        'Chỉ học viên có ghi danh ACTIVE hoặc COMPLETED của khóa học này mới được cấp giấy phép học liệu ngoại tuyến.',
      );
    }

    const course = this.sprint2Store.getCourseById(pkg.courseId);
    const syllabus = this.sprint2Store.getCourseChaptersWithLessons(pkg.courseId);
    const lessonMetaMap = new Map<
      string,
      { chapterTitle: string; lessonOrder: number; materialId: string | null }
    >();
    for (const ch of syllabus) {
      for (const les of ch.lessons) {
        lessonMetaMap.set(les.id, {
          chapterTitle: ch.title,
          lessonOrder: les.lessonOrder,
          materialId: les.materials[0]?.materialId ?? null,
        });
      }
    }

    const ttlHours = Math.min(dto.ttlHours ?? pkg.leaseDurationHours, pkg.leaseDurationHours);
    const leasedAtMs = Date.now();
    const leasedAt = new Date(leasedAtMs).toISOString();
    const expiresAt = new Date(leasedAtMs + ttlHours * 3600_000).toISOString();

    // Sinh khóa CEK phiên 256-bit ngẫu nhiên và bọc mã hóa AES-256-GCM gắn với deviceId + learnerId
    const sessionCek = crypto.randomBytes(32);
    const keyFingerprint = `sha256:${crypto.createHash('sha256').update(sessionCek).digest('hex')}`;
    const encryptedCek = wrapOfflineDeviceCek({
      cek: sessionCek,
      learnerId: user.userId,
      deviceId: dto.deviceId,
      packageId: pkg.id,
    });

    const encryptedBundleItems: OfflineLessonBundleItemDto[] =
      pkg.manifestJson.bundleItems.map((rawItem, idx) => {
        const meta = lessonMetaMap.get(rawItem.lessonId);
        const enc = encryptOfflineLessonPayload({
          cek: sessionCek,
          packageId: pkg.id,
          lessonId: rawItem.lessonId,
          plainPayload: {
            packageId: pkg.id,
            packageCode: pkg.packageCode,
            courseId: pkg.courseId,
            courseCode: course?.code ?? 'ATLD',
            enrollmentId: matched.enrollment.id,
            lessonId: rawItem.lessonId,
            title: rawItem.title,
            materialType: rawItem.materialType,
            durationSeconds: rawItem.durationSeconds,
            summaryText: rawItem.summaryText,
            keySafetyPoints: rawItem.keySafetyPoints,
            leasedToUserId: user.userId,
            deviceId: dto.deviceId,
            leasedAt,
            expiresAt,
          },
        });

        return {
          lessonId: rawItem.lessonId,
          chapterTitle: meta?.chapterTitle ?? rawItem.chapterTitle ?? null,
          lessonOrder: meta?.lessonOrder ?? rawItem.lessonOrder ?? idx + 1,
          title: rawItem.title,
          materialId: meta?.materialId ?? rawItem.materialId ?? null,
          materialType: rawItem.materialType,
          durationSeconds: rawItem.durationSeconds,
          summaryText: rawItem.summaryText,
          keySafetyPoints: [...rawItem.keySafetyPoints],
          encryptedPayloadBase64: enc.encryptedPayloadBase64,
          ivBase64: enc.ivBase64,
          authTagBase64: enc.authTagBase64,
          sha256Checksum: enc.sha256Checksum,
        };
      });

    const savedLease = await this.phase3Store.upsertOfflineDeviceLease({
      packageId: pkg.id,
      learnerId: user.userId,
      enrollmentId: matched.enrollment.id,
      deviceId: dto.deviceId,
      deviceName: dto.deviceName ?? null,
      encryptedCek,
      leasedAt,
      expiresAt,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CONTENT',
      action: 'CREATE',
      targetType: 'OFFLINE_DEVICE_LEASE',
      targetId: savedLease.id,
      targetLabel: `Cấp khóa AES-256-GCM gói ngoại tuyến ${pkg.packageCode} cho thiết bị ${dto.deviceId}`,
      changesDiff: {
        summary: 'Cấp phát giấy phép giải mã học liệu ngoại tuyến vùng mỏ gắn định danh thiết bị.',
        after: {
          leaseId: savedLease.id,
          packageCode: pkg.packageCode,
          deviceId: dto.deviceId,
          ttlHours,
          expiresAt,
          keyFingerprint,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      leaseId: savedLease.id,
      packageId: pkg.id,
      packageCode: pkg.packageCode,
      enrollmentId: matched.enrollment.id,
      classId: matched.cls.id,
      courseId: pkg.courseId,
      courseTitle: course?.title ?? pkg.title,
      userId: user.userId,
      deviceId: savedLease.deviceId,
      deviceName: savedLease.deviceName,
      encryptionAlgo: 'AES-256-GCM',
      encryptedCek: savedLease.encryptedCek,
      keyFingerprint,
      leasedAt: savedLease.leasedAt,
      expiresAt: savedLease.expiresAt,
      lastSyncedAt: savedLease.lastSyncedAt,
      revokedAt: null,
      status: 'ACTIVE',
      bundleItems: encryptedBundleItems,
    };
  }

  public async revokeOfflineLease(
    leaseId: string,
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<OfflineDeviceLeaseDto> {
    const dto = this.parseZod(RevokeOfflineLeaseSchema, rawBody ?? {});
    const lease = this.phase3Store.getOfflineLeaseById(leaseId);
    if (!lease) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        'Không tìm thấy giấy phép học liệu ngoại tuyến cần thu hồi.',
      );
    }

    if (lease.learnerId !== user.userId) {
      const owner = this.lmsStore.findUserRecordById(lease.learnerId);
      const ownerOrg = owner ? this.lmsStore.getOrganizationById(owner.orgId) : undefined;
      if (!owner || !ownerOrg) {
        throw new AppException('DATA_SCOPE_FORBIDDEN');
      }
      await scope.assertCanAccessUser(owner.id, owner.orgId, ownerOrg.materializedPath);
    }

    const pkg = this.phase3Store.getOfflinePackageById(lease.packageId);
    const course = pkg ? this.sprint2Store.getCourseById(pkg.courseId) : undefined;
    const revokedAt = new Date().toISOString();
    const reason =
      dto.reason?.trim() || 'Thu hồi giấy phép thiết bị ngoại tuyến theo chính sách bảo mật ATTT';

    const updated = await this.phase3Store.updateOfflineLeaseStatus(lease.id, {
      status: 'REVOKED',
      revokedAt,
      revokedReason: reason,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CONTENT',
      action: 'REVOKE',
      targetType: 'OFFLINE_DEVICE_LEASE',
      targetId: updated.id,
      targetLabel: `Thu hồi giấy phép ngoại tuyến thiết bị ${updated.deviceId} (${pkg?.packageCode ?? updated.packageId})`,
      changesDiff: {
        summary: reason,
        before: { status: lease.status },
        after: { status: 'REVOKED', revokedAt, deviceId: updated.deviceId },
      },
      outcome: 'SUCCESS',
    });

    return {
      leaseId: updated.id,
      packageId: updated.packageId,
      packageCode: pkg?.packageCode,
      enrollmentId: updated.enrollmentId,
      classId: pkg?.classId ?? null,
      courseId: pkg?.courseId,
      courseTitle: course?.title ?? pkg?.title,
      userId: updated.learnerId,
      deviceId: updated.deviceId,
      deviceName: updated.deviceName,
      encryptionAlgo: 'AES-256-GCM',
      encryptedCek: '',
      keyFingerprint: pkg?.keyFingerprint ?? '',
      leasedAt: updated.leasedAt,
      expiresAt: updated.expiresAt,
      lastSyncedAt: updated.lastSyncedAt,
      revokedAt,
      status: 'REVOKED',
      bundleItems: [],
    };
  }

  public async syncOfflineProgressBatch(
    rawBody: unknown,
    user: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<SyncOfflineProgressBatchResponseDto> {
    this.assertLearner(user);
    const dto = this.parseZod(SyncOfflineProgressBatchSchema, rawBody);
    const lease = this.phase3Store.getOfflineLeaseById(dto.leaseId);
    if (!lease) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        'Không tìm thấy giấy phép học liệu ngoại tuyến tương ứng.',
      );
    }

    if (lease.learnerId !== user.userId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Giấy phép ngoại tuyến không thuộc về tài khoản đang đăng nhập.',
      );
    }

    if (lease.deviceId !== dto.deviceId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Mã định danh thiết bị (deviceId) không khớp với giấy phép ngoại tuyến đã cấp phát.',
      );
    }

    if (lease.status === 'REVOKED') {
      throw new AppException('OFFLINE_LEASE_REVOKED');
    }

    if (lease.status === 'EXPIRED' || Date.parse(lease.expiresAt) <= Date.now()) {
      if (lease.status !== 'EXPIRED') {
        await this.phase3Store.updateOfflineLeaseStatus(lease.id, { status: 'EXPIRED' });
      }
      throw new AppException('OFFLINE_LEASE_EXPIRED');
    }

    const pkg = this.phase3Store.getOfflinePackageById(lease.packageId);
    if (!pkg || pkg.status !== 'READY') {
      throw new AppException('OFFLINE_PACKAGE_NOT_FOUND');
    }
    const matched = this.listActiveOrCompletedEnrollments(user.userId).find(
      ({ enrollment, cls }) => enrollment.id === lease.enrollmentId &&
        cls.courseId === pkg.courseId && (!pkg.classId || pkg.classId === cls.id),
    );
    if (!matched) throw new AppException('ENROLLMENT_NOT_ACTIVE');

    // Các gói hiện tại chỉ chứa tóm tắt. Không chuyển thời gian đọc thành
    // watched_intervals, kết quả CMI hay hoàn thành học liệu chính thức.
    const bundle = new Map(pkg.manifestJson.bundleItems.map((i) => [i.lessonId, i]));
    const lessons = this.sprint2Store.getCourseChaptersWithLessons(pkg.courseId)
      .flatMap((chapter) => chapter.lessons);
    const inCourse = new Set(lessons.map((lesson) => lesson.id));
    const reviewSeconds: Record<string, number> = {};
    const syncedAt = new Date().toISOString();
    for (const item of dto.items) {
      const entry = bundle.get(item.lessonId);
      if (item.enrollmentId !== matched.enrollment.id || !entry || !inCourse.has(item.lessonId)) {
        throw new AppException('DATA_SCOPE_FORBIDDEN', 'Bài học hoặc ghi danh nằm ngoài giấy phép.');
      }
      if (item.durationSeconds !== entry.durationSeconds || entry.durationSeconds <= 0 ||
          item.watchedSeconds > entry.durationSeconds || !Number.isFinite(Date.parse(item.completedOfflineAt))) {
        throw new AppException('VALIDATION_ERROR', 'Thời lượng hoặc thời điểm ôn tập không hợp lệ.');
      }
      reviewSeconds[item.lessonId] = Math.max(
        reviewSeconds[item.lessonId] ?? 0, Math.floor(item.watchedSeconds),
      );
    }

    await this.phase3Store.syncOfflineReview(lease, reviewSeconds, syncedAt);

    await this.auditLogService.append({
      ...auditActor,
      category: 'CONTENT',
      action: 'SYNC',
      targetType: 'OFFLINE_PROGRESS_BATCH',
      targetId: lease.id,
      targetLabel: `Đồng bộ bù ${dto.items.length} bài học ngoại tuyến từ thiết bị ${dto.deviceId} (ôn tập)`,
      changesDiff: {
        summary: 'Đồng bộ thời gian đọc tóm tắt ngoại tuyến.',
        after: {
          leaseId: lease.id,
          deviceId: dto.deviceId,
          syncedCount: dto.items.length,
          reviewSeconds,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      leaseId: lease.id,
      deviceId: dto.deviceId,
      syncedCount: dto.items.length,
      completedLessonsCount: 0,
      earnedXp: 0,
      syncedAt,
    };
  }

  // ===========================================================================
  // 3. NHẮC HẠN TÁI SÁT HẠCH CHỨNG CHỈ ATLĐ (30 / 60 NGÀY)
  // ===========================================================================

  private getMergedCertificateMap(nowMs = Date.now()): Map<string, StoredCertificateRecord> {
    const map = new Map<string, StoredCertificateRecord>();
    if (this.sprint5Store.getStorageMode() === 'in-memory') {
      for (const c of this.phase3Store.listPhase3HistoricalCertificates(nowMs)) {
        map.set(c.id, c);
      }
    }
    for (const c of this.sprint5Store.listAllCertificates(nowMs)) {
      map.set(c.id, c);
    }
    return map;
  }

  private canAccessRecertRecord(params: {
    learnerId: string;
    orgId: string;
    classId: string;
    user: AuthenticatedUserContext;
    scope: ScopeContext;
  }): boolean {
    const { learnerId, orgId, classId, user, scope } = params;
    if (scope.dataScope === 'A') return true;
    const org = this.lmsStore.getOrganizationById(orgId);
    if (!org) return false;

    if (scope.dataScope === 'T') {
      return scope.canAccessOrg(org.id, org.materializedPath);
    }
    if (scope.dataScope === 'O') {
      return org.id === scope.actorScopeOrgId ||
        this.sprint2Store.getClassById(classId)?.instructorId === user.userId;
    }
    return learnerId === user.userId;
  }

  private findSuggestedRenewalClass(courseId: string, referenceMs: number): StoredClassRecord | undefined {
    const candidates = this.sprint2Store
      .getClassesByCourseId(courseId)
      // Mirror the status and deadline checks in ClassesService for self-registration.
      .filter((c) => c.status === 'OPEN_ENROLLMENT' && Date.parse(c.endDate) >= referenceMs
        && (!c.registrationDeadline || Date.parse(c.registrationDeadline) >= referenceMs))
      .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
    return candidates[0];
  }

  private hasLearnerRenewalEnrollment(
    learnerId: string,
    courseId: string,
    certIssuedAt: string,
  ): boolean {
    const openClassIds = new Set(
      this.sprint2Store
        .getClassesByCourseId(courseId)
        .filter((c) => c.status === 'OPEN_ENROLLMENT' || c.status === 'IN_PROGRESS')
        .map((c) => c.id),
    );
    if (openClassIds.size === 0) return false;
    const issuedMs = Date.parse(certIssuedAt);
    return this.sprint2Store
      .listEnrollmentsByLearner(learnerId)
      .some(
        (e) =>
          openClassIds.has(e.classId) &&
          (e.status === 'ACTIVE' || e.status === 'PENDING_APPROVAL') &&
          Date.parse(e.enrolledAt) > issuedMs,
      );
  }

  private toRecertificationAlertDto(
    alert: StoredRecertificationAlertRecord,
    certMap: Map<string, StoredCertificateRecord>,
    referenceMs = Date.now(),
  ): RecertificationAlertDto {
    const cert = certMap.get(alert.certificateId);
    const learner = this.lmsStore.findUserRecordById(alert.learnerId);
    const org = this.lmsStore.getOrganizationById(alert.orgId);
    const pos = learner?.positionId
      ? this.lmsStore.getPositionById(learner.positionId)
      : undefined;
    const course = this.sprint2Store.getCourseById(alert.courseId);
    const program = course?.programId
      ? this.sprint2Store.getProgramById(course.programId)
      : undefined;
    const suggestedClass = this.findSuggestedRenewalClass(alert.courseId, referenceMs);

    return {
      id: alert.id,
      certificateId: alert.certificateId,
      certCode: cert?.certCode ?? 'VBS-CERT',
      issuedAt: cert?.issuedAt ?? alert.createdAt,
      expiresAt: cert?.expiresAt ?? alert.createdAt,
      learnerId: alert.learnerId,
      learnerFullName:
        learner?.fullName ?? cert?.snapshotPayload?.holderFullName ?? 'Học viên TKV',
      learnerEmployeeCode:
        learner?.employeeCode ?? cert?.snapshotPayload?.holderEmployeeCode ?? null,
      orgId: alert.orgId,
      orgCode: org?.code ?? cert?.snapshotPayload?.orgCode ?? null,
      orgName: org?.name ?? cert?.snapshotPayload?.orgName ?? 'Đơn vị TKV',
      positionName: pos?.name ?? cert?.snapshotPayload?.positionName ?? null,
      courseId: alert.courseId,
      courseCode: course?.code ?? cert?.snapshotPayload?.courseCode ?? 'ATLD',
      courseTitle:
        course?.title ??
        cert?.snapshotPayload?.courseTitle ??
        'Khóa huấn luyện An toàn vệ sinh lao động',
      programCategory:
        program?.category ?? cert?.snapshotPayload?.programCategory ?? 'An toàn & Kỹ thuật mỏ',
      daysRemaining: alert.daysRemaining,
      alertWindowDays: alert.alertWindowDays,
      suggestedClassId: suggestedClass?.id ?? null,
      suggestedClassCode: suggestedClass?.code ?? null,
      suggestedClassName: suggestedClass?.name ?? null,
      suggestedClassStartDate: suggestedClass?.startDate ?? null,
      status: alert.status,
      notifiedAt: alert.notifiedAt,
      createdAt: alert.createdAt,
      updatedAt: alert.updatedAt,
    };
  }

  public async listRecertificationAlerts(
    rawQuery: Record<string, unknown>,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<RecertificationAlertDto[]> {
    const query = this.parseZod(ListRecertificationAlertsQuerySchema, rawQuery);

    let filterOrg: OrganizationDto | undefined;
    if (query.orgId) {
      filterOrg = this.lmsStore.getOrganizationById(query.orgId);
      if (!filterOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị cần tra cứu.');
      }
      await scope.assertCanAccessOrg(filterOrg.id, filterOrg.materializedPath);
    }

    const certMap = this.getMergedCertificateMap();
    const rawAlerts = this.phase3Store.listRecertificationAlerts({
      windowDays: query.windowDays,
      status: query.status,
      courseId: query.courseId,
      learnerId: query.learnerId,
    });

    const searchNorm = query.search
      ? stripVietnameseDiacritics(query.search).toLowerCase().trim()
      : '';

    const dtos: RecertificationAlertDto[] = [];
    for (const al of rawAlerts) {
      const cert = certMap.get(al.certificateId);
      if (!cert || cert.status !== 'VALID') continue;
      if (
        !this.canAccessRecertRecord({
          learnerId: al.learnerId,
          orgId: al.orgId,
          classId: cert.classId,
          user,
          scope,
        })
      ) {
        continue;
      }

      if (filterOrg) {
        const alOrg = this.lmsStore.getOrganizationById(al.orgId);
        if (!alOrg || !isOrgPathInTree(filterOrg.materializedPath, alOrg.materializedPath)) {
          continue;
        }
      }

      const dto = this.toRecertificationAlertDto(al, certMap);
      if (searchNorm) {
        const haystack = stripVietnameseDiacritics(
          [
            dto.certCode,
            dto.learnerFullName,
            dto.learnerEmployeeCode ?? '',
            dto.orgName,
            dto.orgCode ?? '',
            dto.courseCode,
            dto.courseTitle,
            dto.suggestedClassCode ?? '',
          ].join(' '),
        ).toLowerCase();
        if (!haystack.includes(searchNorm)) {
          continue;
        }
      }
      dtos.push(dto);
    }

    dtos.sort(
      (a, b) => a.daysRemaining - b.daysRemaining || a.alertWindowDays - b.alertWindowDays,
    );

    if (query.page || query.limit) {
      const page = query.page ?? 1;
      const limit = query.limit ?? 50;
      const start = (page - 1) * limit;
      return dtos.slice(start, start + limit);
    }

    return dtos;
  }

  public async runRecertificationScan(
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<RunRecertificationScanResponseDto> {
    return this.scanCertificates(rawBody, { user, scope }, auditActor);
  }

  public runScheduledRecertificationScan(now = new Date()) {
    return this.scanCertificates(
      { referenceDate: now.toISOString(), windowDays: 60, sendNotifications: true },
      null,
      {
        actorId: null, actorUsername: 'system.recertification', actorOrgId: null,
        ipAddress: '127.0.0.1', userAgent: 'LMS Recertification Scheduler',
      },
    );
  }

  private pendingScan: Promise<void> = Promise.resolve();

  private scanCertificates(
    rawBody: unknown,
    access: { user: AuthenticatedUserContext; scope: ScopeContext } | null,
    auditActor: AuditActorContext,
  ): Promise<RunRecertificationScanResponseDto> {
    const scan = this.pendingScan.then(() => this.executeScan(rawBody, access, auditActor));
    this.pendingScan = scan.then(() => undefined, () => undefined);
    return scan;
  }

  private async executeScan(
    rawBody: unknown,
    access: { user: AuthenticatedUserContext; scope: ScopeContext } | null,
    auditActor: AuditActorContext,
  ): Promise<RunRecertificationScanResponseDto> {
    const dto = this.parseZod(RunRecertificationScanSchema, rawBody ?? {});
    const refDate = dto.referenceDate ? new Date(dto.referenceDate) : new Date();
    if (Number.isNaN(refDate.getTime())) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Ngày tham chiếu quét chứng chỉ (referenceDate) không đúng định dạng ISO-8601.',
      );
    }

    const refMs = refDate.getTime();
    const certMap = this.getMergedCertificateMap(refMs);
    const items: RecertificationAlertDto[] = [];
    const remindersEnabled = dto.sendNotifications && this.lmsStore.getSettings().notifications
      .find((item) => item.eventKey === 'EXAM_REMINDER')?.inAppEnabled !== false;
    const notified60 = new Set(this.phase3Store
      .listRecertificationAlerts({ windowDays: 60, status: 'NOTIFIED' })
      .map((alert) => alert.certificateId));

    let scannedCertificates = 0;
    let newNotificationsSent = 0;

    for (const cert of certMap.values()) {
      if (cert.status !== 'VALID' || Date.parse(cert.issuedAt) > refMs) continue;
      const codes = [cert.snapshotPayload?.programCode, cert.snapshotPayload?.templateCode,
        cert.snapshotPayload?.courseCode, this.sprint2Store.getCourseById(cert.courseId)?.code];
      if (!codes.some((code) => code && /(^|-)ATLD(-|$)/i.test(code))) continue;

      const learner = this.lmsStore.findUserRecordById(cert.learnerId);
      const learnerOrgId = learner?.orgId ?? cert.snapshotPayload?.orgId;
      if (!learnerOrgId) continue;

      if (
        access && !this.canAccessRecertRecord({
          learnerId: cert.learnerId,
          orgId: learnerOrgId,
          classId: cert.classId,
          ...access,
        })
      ) {
        continue;
      }

      scannedCertificates += 1;

      if (!cert.expiresAt) continue;
      const expMs = Date.parse(cert.expiresAt);
      if (!Number.isFinite(expMs) || expMs <= refMs) continue;

      const daysRemaining = Math.max(0, Math.ceil((expMs - refMs) / 86_400_000));
      if (daysRemaining > dto.windowDays) continue;

      const suggestedClass = this.findSuggestedRenewalClass(cert.courseId, refMs);
      const isRenewalEnrolled = this.hasLearnerRenewalEnrollment(
        cert.learnerId,
        cert.courseId,
        cert.issuedAt,
      );

      // Khi quét bù chỉ phát thông báo ở mốc gần nhất. Giữ lịch sử mốc đã gửi.
      const currentWindow: RecertAlertWindow = daysRemaining <= 30 ? 30 : 60;
      const applicableWindows: RecertAlertWindow[] = [currentWindow];
      if (currentWindow === 30 && dto.windowDays >= 60 && notified60.has(cert.id)) {
        applicableWindows.push(60);
      }

      for (const win of applicableWindows) {
        let upserted = await this.phase3Store.upsertRecertificationAlert({
          certificateId: cert.id,
          learnerId: cert.learnerId,
          orgId: learnerOrgId,
          courseId: cert.courseId,
          alertWindowDays: win,
          daysRemaining,
          suggestedClassId: suggestedClass?.id ?? null,
          ...(isRenewalEnrolled ? { status: 'ENROLLED_RENEWAL' as RecertAlertStatus } : {}),
        });

        // A manual search may extend beyond 60 days. Do not consume the reminder early.
        if (win === currentWindow && daysRemaining <= win && remindersEnabled && upserted.record.status === 'PENDING') {
          const course = this.sprint2Store.getCourseById(cert.courseId);
          const courseTitle =
            course?.title ?? cert.snapshotPayload?.courseTitle ?? 'Huấn luyện ATVSLĐ';
          const expiresDateLabel = new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
          }).format(expMs);
          const classHint = suggestedClass
            ? ` Lớp tái đào tạo gợi ý đang mở: ${suggestedClass.code} (${suggestedClass.name}).`
            : ' Vui lòng liên hệ CBQL Đào tạo đơn vị để đăng ký đợt tái sát hạch gần nhất.';

          const alertId = upserted.record.id;
          let notification = this.sprint5Store.getNotificationById(alertId);
          if (!notification) {
            notification = await this.sprint5Store.createNotification({
              id: alertId,
              recipientId: cert.learnerId,
              category: 'CERTIFICATE',
              type: 'EXAM_REMINDER',
              title: `Nhắc hạn tái sát hạch ATVSLĐ (mốc ${win} ngày): ${cert.certCode} còn ${daysRemaining} ngày`,
              body: `Chứng nhận "${courseTitle}" (mã ${cert.certCode}) của bạn sẽ hết hiệu lực vào ngày ${expiresDateLabel} (còn ${daysRemaining} ngày).${classHint}`,
              actionUrl: suggestedClass ? '/learner/courses' : '/learner/certificates',
              metadata: {
                certificateId: cert.id,
                certCode: cert.certCode,
                alertId: upserted.record.id,
                alertWindowDays: win,
                daysRemaining,
                suggestedClassId: suggestedClass?.id ?? null,
                suggestedClassCode: suggestedClass?.code ?? null,
              },
            });
            newNotificationsSent += 1;
          }

          upserted = await this.phase3Store.upsertRecertificationAlert({
            certificateId: cert.id,
            learnerId: cert.learnerId,
            orgId: learnerOrgId,
            courseId: cert.courseId,
            alertWindowDays: win,
            daysRemaining,
            suggestedClassId: suggestedClass?.id ?? null,
            status: 'NOTIFIED',
            notifiedAt: notification.createdAt,
          });
        }
        items.push(this.toRecertificationAlertDto(upserted.record, certMap, refMs));
      }
    }

    items.sort((a, b) => a.daysRemaining - b.daysRemaining || a.alertWindowDays - b.alertWindowDays);
    const alerts30Days = items.filter((item) => item.alertWindowDays === 30).length;
    const alerts60Days = items.filter((item) => item.alertWindowDays === 60).length;

    await this.auditLogService.append({
      ...auditActor,
      category: 'CERTIFICATE',
      action: 'SYNC',
      targetType: 'CERT_RECERTIFICATION_SCAN',
      targetId: access?.scope.actorScopeOrgId ?? 'SYSTEM',
      targetLabel: `Quét chứng chỉ ATLĐ sắp hết hạn (${dto.windowDays} ngày): ${scannedCertificates} chứng chỉ, ${newNotificationsSent} thông báo mới`,
      changesDiff: {
        summary: 'Thực thi quét nhắc hạn tái sát hạch chứng chỉ ATVSLĐ định kỳ.',
        after: {
          referenceDate: refDate.toISOString(),
          windowDays: dto.windowDays,
          scannedCertificates,
          alerts30Days,
          alerts60Days,
          newNotificationsSent,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      referenceDate: refDate.toISOString(),
      scannedCertificates,
      alerts30Days,
      alerts60Days,
      newNotificationsSent,
      items,
    };
  }

  // ===========================================================================
  // 4. AI TRỢ GIẢNG NỘI BỘ & SINH CÂU HỎI TỪ GIÁO TRÌNH (0 INTERNET CALLS)
  // ===========================================================================

  /**
   * Chỉ gọi cổng LLM nội bộ Tập đoàn khi quản trị viên cấu hình tường minh `INTRANET_LLM_URL`.
   * Mặc định (`INTRANET_LLM_URL` trống) chạy 100% `LOCAL_RAG` thuần TypeScript, không phát sinh bất kỳ kết nối mạng nào.
   */
  private async tryInvokeIntranetLlmJson<T>(payload: {
    task: 'TUTOR_QA' | 'QUIZ_GEN';
    prompt: string;
    contextChunks?: Array<{ sectionRef: string; contentText: string }>;
  }): Promise<T | null> {
    const rawUrl = process.env.INTRANET_LLM_URL?.trim();
    if (!rawUrl) {
      return null;
    }

    try {
      const response = await fetch(rawUrl, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.INTRANET_LLM_API_KEY
            ? { Authorization: `Bearer ${process.env.INTRANET_LLM_API_KEY}` }
            : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) {
        this.logger.warn(
          `Cổng INTRANET_LLM_URL trả mã HTTP ${response.status} — tự động chuyển về LOCAL_RAG nội bộ.`,
        );
        return null;
      }
      return (await response.json()) as T;
    } catch (err) {
      this.logger.warn(
        `Không kết nối được INTRANET_LLM_URL (${err instanceof Error ? err.message : String(err)}) — tự động chuyển về LOCAL_RAG nội bộ.`,
      );
      return null;
    }
  }

  public listAiCourses(user: AuthenticatedUserContext, scope: ScopeContext): AiCourseDto[] {
    const enrolled = new Set(this.listActiveOrCompletedEnrollments(user.userId).map(({ cls }) => cls.courseId));
    const teaching = new Set(this.sprint2Store.listClasses()
      .filter((cls) => cls.instructorId === user.userId && cls.status !== 'CANCELLED')
      .map((cls) => cls.courseId));
    return this.sprint2Store.listCourses().filter((course) => {
      if (scope.dataScope === 'A') return true;
      if (scope.activeRole === 'HV') {
        return enrolled.has(course.id) && course.status === 'PUBLISHED';
      }
      if (scope.activeRole === 'GV' && teaching.has(course.id)) return true;
      const org = course.orgId && this.lmsStore.getOrganizationById(course.orgId);
      return org && (scope.dataScope === 'O'
        ? org.id === scope.actorScopeOrgId
        : scope.dataScope === 'T' && scope.canAccessOrg(org.id, org.materializedPath));
    }).map(({ id, code, title }) => ({ id, code, title }));
  }

  private scopedKnowledge(
    user: AuthenticatedUserContext, scope: ScopeContext,
    courseId?: string | null, lessonId?: string | null,
  ) {
    const courses = this.listAiCourses(user, scope).filter((c) => !courseId || c.id === courseId);
    if (courseId && courses.length === 0) throw new AppException('DATA_SCOPE_FORBIDDEN');

    // Course metadata alone cannot authorize a stale or unrelated material link.
    const materialsByCourse = new Map<string, Set<string>>();
    for (const course of courses) {
      const lessons = this.sprint2Store.getCourseChaptersWithLessons(course.id)
        .flatMap((chapter) => chapter.lessons)
        .filter((lesson) => !lessonId || lesson.id === lessonId);
      if (lessonId && !lessons.length) continue;
      materialsByCourse.set(course.id, new Set(lessons.flatMap((lesson) =>
        lesson.materials.map((link) => link.materialId))));
    }
    if (lessonId && !materialsByCourse.size) throw new AppException('DATA_SCOPE_FORBIDDEN');

    return this.phase3Store.listAiKnowledgeChunks().filter((chunk) => {
      if (!chunk.courseId || !materialsByCourse.has(chunk.courseId)) return false;
      if (!chunk.materialId) return !lessonId;
      return materialsByCourse.get(chunk.courseId)?.has(chunk.materialId)
        && this.sprint2Store.getMaterialById(chunk.materialId);
    });
  }

  public async askAiTutor(
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<AskAiTutorResponseDto> {
    const startedMs = Date.now();
    const dto = this.parseZod(AskAiTutorSchema, rawBody);
    const allChunks = this.scopedKnowledge(user, scope, dto.courseId, dto.lessonId);

    const localRagResult = answerQuestionWithLocalRag({
      question: dto.question,
      chunks: allChunks,
      courseId: dto.courseId ?? null,
      topic: dto.topic ?? null,
    });

    let answerMarkdown = localRagResult.answerMarkdown;
    const followUpSuggestions = localRagResult.followUpSuggestions;
    let providerMode: AiProviderMode = 'LOCAL_RAG';

    // Only an exact retrieved excerpt may replace the local answer.
    const { citations } = localRagResult;
    if (citations.length) {
      const response = await this.tryInvokeIntranetLlmJson<{ answerMarkdown?: string }>({
        task: 'TUTOR_QA',
        prompt: dto.question,
        contextChunks: citations.map((c) => ({ sectionRef: c.sectionRef, contentText: c.excerpt })),
      });
      const match = citations.find((c) => c.excerpt === response?.answerMarkdown);
      if (match) {
        // Đưa nguồn của câu trả lời lên đầu, kể cả khi mô hình chọn trích đoạn xếp thứ hai.
        citations.splice(citations.indexOf(match), 1);
        citations.unshift(match);
        answerMarkdown = match.excerpt;
        providerMode = 'INTRANET_LLM';
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedMs);
    const interaction = await this.phase3Store.createAiTutorInteraction({
      userId: user.userId,
      courseId: dto.courseId ?? null,
      mode: 'TUTOR_QA',
      promptText: dto.question,
      responseJson: {
        answerMarkdown,
        citations: localRagResult.citations,
        followUpSuggestions,
        latencyMs,
      },
      providerMode,
    });

    return {
      interactionId: interaction.id,
      mode: 'TUTOR_QA',
      question: dto.question,
      answerMarkdown,
      citations: localRagResult.citations,
      followUpSuggestions,
      providerMode,
      latencyMs,
      answeredAt: interaction.createdAt,
    };
  }

  public async generateAiQuestions(
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<GenerateAiQuizResponseDto> {
    const dto = this.parseZod(GenerateAiQuizSchema, rawBody);
    const allChunks = this.scopedKnowledge(user, scope, dto.courseId);

    let providerMode: AiProviderMode = 'LOCAL_RAG';
    let drafts = generateQuizDraftsFromSourceText(dto);
    if (!drafts.length) throw new AppException('VALIDATION_ERROR', 'Cần thêm văn bản có nghĩa để soạn câu hỏi.');

    const intranetOverride = await this.tryInvokeIntranetLlmJson<{
      drafts?: GeneratedAiQuestionDraftDto[];
    }>({
      task: 'QUIZ_GEN',
      prompt: `Topic: ${dto.topic}\nDifficulty: ${dto.difficulty}\nCount: ${dto.questionCount}\nSource:\n${dto.sourceText}`,
    });

    if (Array.isArray(intranetOverride?.drafts)) {
      const validDrafts = validateIntranetDrafts(dto, intranetOverride.drafts);
      if (validDrafts.length) {
        drafts = validDrafts;
        providerMode = 'INTRANET_LLM';
      }
    }
    // Bản nháp lấy từ văn bản GV cung cấp. Trùng chủ đề không đủ căn cứ gán nguồn.
    const citations: AiCitationDto[] = [];
    for (const { sourceExcerpt } of drafts) {
      if (!sourceExcerpt) continue;
      const source = allChunks.find((chunk) => chunk.contentText.includes(sourceExcerpt));
      if (!source || citations.some((c) => c.chunkId === source.id)) continue;
      citations.push({
        chunkId: source.id,
        courseId: source.courseId,
        sourceTitle: source.sourceTitle,
        sectionRef: source.sectionRef,
        excerpt: sourceExcerpt,
        relevanceScore: 1,
      });
      if (citations.length === 2) break;
    }

    const savedQuestionIds: string[] = [];
    const interaction = await this.phase3Store.createAiTutorInteraction({
      userId: user.userId,
      courseId: dto.courseId ?? null,
      mode: 'QUIZ_GEN',
      promptText: dto.sourceText,
      responseJson: {
        topic: dto.topic,
        difficulty: dto.difficulty,
        generatedCount: drafts.length,
        savedToBank: dto.saveToBank,
        savedQuestionIds,
        drafts,
        citations,
      },
      providerMode,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'EXAM',
      action: 'CREATE',
      targetType: 'AI_QUESTION_AUTHORING',
      targetId: interaction.id,
      targetLabel: 'Tạo bản nháp câu hỏi từ giáo trình nội bộ',
      changesDiff: {
        summary: 'Bản nháp cần được giảng viên duyệt trước khi lưu vào ngân hàng đề.',
        after: { interactionId: interaction.id, generatedCount: drafts.length, providerMode },
      },
      outcome: 'SUCCESS',
    });

    return {
      interactionId: interaction.id,
      topic: dto.topic,
      generatedCount: drafts.length,
      savedToBank: dto.saveToBank,
      savedQuestionIds,
      drafts,
      citations,
      providerMode,
      generatedAt: interaction.createdAt,
    };
  }
}
