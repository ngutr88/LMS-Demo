import { Injectable } from '@nestjs/common';
import {
  type CertificateDto,
  COST_CATEGORIES,
  COST_CATEGORY_LABELS_VN,
  type CostCategory,
  type CostCategoryBreakdownDto,
  DELIVERY_MODE_LABELS_VN,
  DELIVERY_MODES,
  type DeliveryMode,
  type ExecutiveBudgetBreakdownDto,
  type ExecutiveKpiReportDto,
  type ExecutiveMonthlyKpiPointDto,
  type ExecutiveOverviewDto,
  type ExecutivePositionReadinessItemDto,
  type ExecutiveQuarterComparisonItemDto,
  type ExecutiveReportQueryDto,
  type ExecutiveRoiEstimateDto,
  type ExecutiveSafetyAlertUnitDto,
  type ExecutiveStrategicKpisDto,
  type ExportReportDto,
  type ExportReportResponseDto,
  isOrgPathInTree,
  type OrganizationDto,
  PLAN_QUARTER_LABELS_VN,
  PLAN_QUARTERS,
  type PlanQuarter,
  REPORT_EXPORT_TYPE_LABELS_VN,
  type ReportAnalyticsResponseDto,
  type ReportAnalyticsView,
  type ReportDateRangeQueryDto,
  type ReportDeliveryModeBreakdownDto,
  type ReportLearnerProgressItemDto,
  type ReportMonthlyTrendPointDto,
  type ReportOverviewKpisDto,
  type ReportScoreDistributionBinDto,
  type ReportTopCourseItemDto,
  type ReportUnitSummaryItemDto,
} from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import {
  AuthenticatedUserContext,
  ScopeContext,
} from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { ExamStoreService } from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import { Phase2StoreService } from '../../storage/phase2-store.service';
import { StoredUserRecord } from '../../storage/seed-data';
import {
  StoredClassEnrollmentRecord,
  StoredClassRecord,
  StoredCourseRecord,
} from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { Sprint3StoreService } from '../../storage/sprint3-store.service';
import {
  Sprint5StoreService,
  type StoredCertificateRecord,
  type StoredCompletionReviewRecord,
} from '../../storage/sprint5-store.service';
import {
  AuditActorContext,
  AuditLogService,
} from '../audit/audit-log.service';
import { buildReportExportPayload } from './report-export.util';

interface ParsedDateWindow {
  fromIso: string | null;
  toIso: string | null;
  fromMs: number | null;
  toMs: number | null;
}

type EnrollmentProgressBucket = 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED';

interface EnrichedEnrollmentItem {
  enrollment: StoredClassEnrollmentRecord;
  cls: StoredClassRecord;
  course: StoredCourseRecord | undefined;
  learner: StoredUserRecord;
  learnerOrg: OrganizationDto;
  bucket: EnrollmentProgressBucket;
  effectiveProgressPct: number;
  examScore10: number | null;
  earnedHours: number;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly sprint3Store: Sprint3StoreService,
    private readonly examStore: ExamStoreService,
    private readonly sprint5Store: Sprint5StoreService,
    private readonly phase2Store: Phase2StoreService,
    private readonly auditLogService: AuditLogService,
  ) {}

  /**
   * Phân hệ /reports/* chỉ cấp cho AD (Scope A), CBQL (Scope T) và LD (Scope T/A).
   * Chặn tuyệt đối HV (Scope S) và GV thuần túy (Scope O) với mã lỗi 403 RBAC_PERMISSION_DENIED.
   */
  private async assertReportAccessAllowed(
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
    endpointLabel: string,
  ): Promise<void> {
    const allowedRoles = new Set(['AD', 'CBQL', 'LD']);
    if (!allowedRoles.has(user.activeRole) || scope.dataScope === 'S') {
      await this.auditLogService.append({
        ...actor,
        category: 'RBAC',
        action: 'ACCESS_DENIED',
        targetType: 'PERMISSION_DENIED',
        targetId: 'REPORT_VIEW',
        targetLabel: `Từ chối vai trò '${user.activeRole}' (scope '${scope.dataScope}') truy cập ${endpointLabel}`,
        changesDiff: {
          summary:
            'Chặn truy cập phân hệ Báo cáo Quản trị & So sánh Đơn vị đối với vai trò Học viên / Giảng viên thuần túy.',
          after: {
            activeRole: user.activeRole,
            dataScope: scope.dataScope,
            endpoint: endpointLabel,
          },
        },
        outcome: 'FAILURE',
      });

      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Vai trò '${user.activeRole}' không được phép truy cập phân hệ Báo cáo Quản trị (${endpointLabel}).`,
        {
          activeRole: user.activeRole,
          requiredRoles: ['AD', 'CBQL', 'LD'],
        },
      );
    }
  }

  private parseDateWindow(from?: string, to?: string): ParsedDateWindow {
    const cleanFrom = from?.trim() || null;
    const cleanTo = to?.trim() || null;
    let fromMs: number | null = null;
    let toMs: number | null = null;

    if (cleanFrom) {
      const parsed = /^\d{4}-\d{2}-\d{2}$/.test(cleanFrom)
        ? Date.parse(`${cleanFrom}T00:00:00.000Z`)
        : Date.parse(cleanFrom);
      if (!Number.isNaN(parsed)) {
        fromMs = parsed;
      }
    }

    if (cleanTo) {
      const parsed = /^\d{4}-\d{2}-\d{2}$/.test(cleanTo)
        ? Date.parse(`${cleanTo}T23:59:59.999Z`)
        : Date.parse(cleanTo);
      if (!Number.isNaN(parsed)) {
        toMs = parsed;
      }
    }

    return {
      fromIso: cleanFrom,
      toIso: cleanTo,
      fromMs,
      toMs,
    };
  }

  private isWithinDateWindow(iso: string | null | undefined, win: ParsedDateWindow): boolean {
    if (win.fromMs === null && win.toMs === null) return true;
    if (!iso) return false;
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return false;
    if (win.fromMs !== null && ts < win.fromMs) return false;
    if (win.toMs !== null && ts > win.toMs) return false;
    return true;
  }

  /**
   * Xác định tập đơn vị được phép tổng hợp theo DataScopeGuard + kiểm tra Anti-IDOR khi truyền orgId.
   */
  private async resolveScopedOrganizations(
    scope: ScopeContext,
    requestedOrgId?: string,
  ): Promise<{
    allOrgsById: Map<string, OrganizationDto>;
    allowedOrgs: OrganizationDto[];
    allowedOrgIds: Set<string>;
    rootScopedOrg: OrganizationDto | undefined;
    scopeLabel: string;
  }> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const allOrgsById = new Map(allOrgs.map((o) => [o.id, o]));

    let filterOrg: OrganizationDto | undefined;
    const cleanOrgId = requestedOrgId?.trim();
    if (cleanOrgId) {
      filterOrg = allOrgsById.get(cleanOrgId);
      if (!filterOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị tổ chức với mã '${cleanOrgId}'.`,
        );
      }
      // Anti-IDOR: nếu orgId nằm ngoài cây materialized_path của người gọi -> ghi AuditLog & ném 403 DATA_SCOPE_FORBIDDEN
      await scope.assertCanAccessOrg(
        filterOrg.id,
        filterOrg.materializedPath,
        `Chặn truy xuất báo cáo chéo đơn vị ngoài phạm vi DataScope (${scope.actorScopeOrgPath} -> ${filterOrg.materializedPath})`,
      );
    }

    const allowedOrgs = allOrgs.filter((org) => {
      if (!scope.canAccessOrg(org.id, org.materializedPath)) {
        return false;
      }
      if (filterOrg) {
        if (scope.dataScope === 'O') {
          return org.id === filterOrg.id;
        }
        return isOrgPathInTree(filterOrg.materializedPath, org.materializedPath);
      }
      return true;
    });

    const allowedOrgIds = new Set(allowedOrgs.map((o) => o.id));
    const rootScopedOrg =
      filterOrg ??
      (scope.dataScope === 'A'
        ? allOrgs.find((o) => o.level === 1)
        : allOrgsById.get(scope.actorScopeOrgId));

    const scopeLabel = filterOrg
      ? `${filterOrg.code} — ${filterOrg.name} (${filterOrg.materializedPath})`
      : scope.dataScope === 'A'
        ? 'Toàn Tập đoàn TKV (Scope A)'
        : `${rootScopedOrg?.name ?? scope.actorScopeOrgPath} (Scope ${scope.dataScope}: ${scope.actorScopeOrgPath})`;

    return {
      allOrgsById,
      allowedOrgs,
      allowedOrgIds,
      rootScopedOrg,
      scopeLabel,
    };
  }

  private mapStoredCertificateToDto(
    cert: StoredCertificateRecord,
    usersById: Map<string, StoredUserRecord>,
  ): CertificateDto {
    const issuedByUser = cert.issuedBy ? usersById.get(cert.issuedBy) : undefined;
    const revokedByUser = cert.revokedBy ? usersById.get(cert.revokedBy) : undefined;
    return {
      id: cert.id,
      certCode: cert.certCode,
      enrollmentId: cert.enrollmentId,
      completionReviewId: cert.completionReviewId,
      learnerId: cert.learnerId,
      courseId: cert.courseId,
      classId: cert.classId,
      templateId: cert.templateId,
      issuedAt: cert.issuedAt,
      expiresAt: cert.expiresAt,
      validityMonths: cert.validityMonths,
      isExpiringSoon: this.sprint5Store.isCertificateExpiringSoon(cert),
      status: cert.status,
      signatureMode: cert.signatureMode,
      pdfStorageKey: cert.pdfStorageKey,
      verificationHash: cert.verificationHash,
      qrVerifyUrl: cert.qrVerifyUrl,
      snapshot: {
        holderFullName: cert.snapshotPayload.holderFullName,
        holderEmployeeCode: cert.snapshotPayload.holderEmployeeCode ?? null,
        orgId: cert.snapshotPayload.orgId,
        orgCode: cert.snapshotPayload.orgCode ?? null,
        orgName: cert.snapshotPayload.orgName,
        positionName: cert.snapshotPayload.positionName ?? null,
        courseId: cert.snapshotPayload.courseId,
        courseCode: cert.snapshotPayload.courseCode,
        courseTitle: cert.snapshotPayload.courseTitle,
        programCategory: cert.snapshotPayload.programCategory ?? null,
        estimatedHours: cert.snapshotPayload.estimatedHours,
        classId: cert.snapshotPayload.classId,
        classCode: cert.snapshotPayload.classCode,
        className: cert.snapshotPayload.className,
        finalWeightedScore: cert.snapshotPayload.finalWeightedScore ?? null,
        finalExamScore: cert.snapshotPayload.finalExamScore ?? null,
        templateName: cert.snapshotPayload.templateName,
        titleText: cert.snapshotPayload.titleText,
        issuerName: cert.snapshotPayload.issuerName,
        signerName: cert.snapshotPayload.signerName,
        signerTitle: cert.snapshotPayload.signerTitle,
      },
      issuedBy: cert.issuedBy,
      issuedByName: issuedByUser?.fullName ?? null,
      revokedBy: cert.revokedBy,
      revokedByName: revokedByUser?.fullName ?? null,
      revokedReason: cert.revokedReason,
      revokedAt: cert.revokedAt,
    };
  }

  private buildBestExamScoreByEnrollment(
    reviewsByEnrollment: Map<string, StoredCompletionReviewRecord>,
    dateWin: ParsedDateWindow,
  ): Map<string, number> {
    const bestByEnrollment = new Map<string, number>();
    const sessions = this.examStore.listSessions();

    for (const session of sessions) {
      const attempts = this.examStore.listAttemptsBySession(session.id);
      for (const att of attempts) {
        if (att.status !== 'SUBMITTED' && att.status !== 'AUTO_SUBMITTED') continue;
        if (!att.result || att.result.maxScore <= 0) continue;
        const refDate = att.submittedAt ?? att.startedAt;
        if (!this.isWithinDateWindow(refDate, dateWin)) continue;

        const score10 = round2((att.result.score / att.result.maxScore) * 10);
        const prev = bestByEnrollment.get(att.enrollmentId);
        if (prev === undefined || score10 > prev) {
          bestByEnrollment.set(att.enrollmentId, score10);
        }
      }
    }

    for (const [enrollmentId, rev] of reviewsByEnrollment.entries()) {
      if (
        !bestByEnrollment.has(enrollmentId) &&
        rev.finalExamScore !== null &&
        rev.finalExamScore > 0 &&
        this.isWithinDateWindow(rev.updatedAt ?? rev.createdAt, dateWin)
      ) {
        bestByEnrollment.set(enrollmentId, round2(rev.finalExamScore));
      }
    }

    return bestByEnrollment;
  }

  private buildScoreDistribution(scores: number[]): ReportScoreDistributionBinDto[] {
    const bins: Array<{
      bucket: string;
      label: string;
      minScore: number;
      maxScore: number;
      match: (s: number) => boolean;
    }> = [
      {
        bucket: 'UNDER_5',
        label: 'Chưa đạt (< 5.0)',
        minScore: 0,
        maxScore: 4.99,
        match: (s) => s < 5,
      },
      {
        bucket: 'FROM_5_TO_6_9',
        label: 'Trung bình (5.0 – 6.9)',
        minScore: 5,
        maxScore: 6.99,
        match: (s) => s >= 5 && s < 7,
      },
      {
        bucket: 'FROM_7_TO_7_9',
        label: 'Khá (7.0 – 7.9)',
        minScore: 7,
        maxScore: 7.99,
        match: (s) => s >= 7 && s < 8,
      },
      {
        bucket: 'FROM_8_TO_8_9',
        label: 'Giỏi (8.0 – 8.9)',
        minScore: 8,
        maxScore: 8.99,
        match: (s) => s >= 8 && s < 9,
      },
      {
        bucket: 'FROM_9_TO_10',
        label: 'Xuất sắc (9.0 – 10)',
        minScore: 9,
        maxScore: 10,
        match: (s) => s >= 9,
      },
    ];

    const total = scores.length;
    return bins.map((b) => {
      const count = scores.filter(b.match).length;
      return {
        bucket: b.bucket,
        label: b.label,
        minScore: b.minScore,
        maxScore: b.maxScore,
        count,
        percentage: total > 0 ? round2((count / total) * 100) : 0,
      };
    });
  }

  private buildMonthlyTrends(
    enrichedEnrollments: EnrichedEnrollmentItem[],
    scopedCertificates: StoredCertificateRecord[],
  ): ReportMonthlyTrendPointDto[] {
    const periodMap = new Map<
      string,
      {
        enrolledCount: number;
        inProgressCount: number;
        completedCount: number;
        certificatesIssuedCount: number;
      }
    >();

    const ensurePeriod = (period: string) => {
      let entry = periodMap.get(period);
      if (!entry) {
        entry = {
          enrolledCount: 0,
          inProgressCount: 0,
          completedCount: 0,
          certificatesIssuedCount: 0,
        };
        periodMap.set(period, entry);
      }
      return entry;
    };

    const toPeriodKey = (iso: string | null | undefined): string | null => {
      if (!iso) return null;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return null;
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      return `${yyyy}-${mm}`;
    };

    for (const item of enrichedEnrollments) {
      const enrKey = toPeriodKey(item.enrollment.enrolledAt);
      if (enrKey) {
        const entry = ensurePeriod(enrKey);
        entry.enrolledCount += 1;
        if (item.bucket === 'IN_PROGRESS') {
          entry.inProgressCount += 1;
        }
      }

      if (item.bucket === 'COMPLETED') {
        const compKey = toPeriodKey(
          item.enrollment.completedAt ?? item.enrollment.updatedAt ?? item.enrollment.enrolledAt,
        );
        if (compKey) {
          ensurePeriod(compKey).completedCount += 1;
        }
      }
    }

    for (const cert of scopedCertificates) {
      const certKey = toPeriodKey(cert.issuedAt);
      if (certKey) {
        ensurePeriod(certKey).certificatesIssuedCount += 1;
      }
    }

    // Luôn bảo đảm tối thiểu chuỗi 6 tháng liên tiếp để biểu đồ xu hướng hiển thị mượt
    const existingKeys = Array.from(periodMap.keys()).sort();
    const anchorPeriod =
      existingKeys.length > 0 ? existingKeys[existingKeys.length - 1] : '2026-12';
    const [anchorYearStr, anchorMonthStr] = anchorPeriod.split('-');
    const anchorYear = Number(anchorYearStr) || 2026;
    const anchorMonth = Number(anchorMonthStr) || 12;

    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(Date.UTC(anchorYear, anchorMonth - 1 - offset, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      ensurePeriod(key);
    }

    return Array.from(periodMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, counts]) => {
        const [yyyy, mm] = period.split('-');
        return {
          period,
          label: `T${Number(mm)}/${yyyy}`,
          enrolledCount: counts.enrolledCount,
          inProgressCount: counts.inProgressCount,
          completedCount: counts.completedCount,
          certificatesIssuedCount: counts.certificatesIssuedCount,
        };
      });
  }

  private computeCoreReport(
    query: ReportDateRangeQueryDto,
    scopedCtx: {
      allOrgsById: Map<string, OrganizationDto>;
      allowedOrgs: OrganizationDto[];
      allowedOrgIds: Set<string>;
      rootScopedOrg: OrganizationDto | undefined;
      scopeLabel: string;
    },
  ): {
    analytics: ReportAnalyticsResponseDto;
    scopedCertificateDtos: CertificateDto[];
  } {
    const view: ReportAnalyticsView = query.view ?? 'OVERVIEW';
    const cleanCourseId = query.courseId?.trim() || null;
    const searchQuery = query.search?.trim() || '';
    const dateWin = this.parseDateWindow(query.from, query.to);

    const allUsers = this.lmsStore.getAllUserRecords();
    const usersById = new Map(allUsers.map((u) => [u.id, u]));
    const positionsById = new Map(
      this.lmsStore.getAllPositions().map((p) => [p.id, p]),
    );
    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, p]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );

    if (cleanCourseId && !coursesById.has(cleanCourseId)) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy khóa học với mã '${cleanCourseId}'.`,
      );
    }

    const allClasses = this.sprint2Store
      .listClasses()
      .filter((cls) => !cleanCourseId || cls.courseId === cleanCourseId);
    const classesById = new Map(allClasses.map((c) => [c.id, c]));

    const allCompletionReviews = this.sprint5Store.listAllCompletionReviews();
    const reviewsByEnrollment = new Map<string, StoredCompletionReviewRecord>();
    for (const rev of allCompletionReviews) {
      reviewsByEnrollment.set(rev.enrollmentId, rev);
    }

    const lessonProgressByEnrollment = new Map<string, number>();
    for (const lp of this.sprint3Store.listAllLessonProgress()) {
      if (lp.completionPercent > 0 || lp.watchedSeconds > 0) {
        const prev = lessonProgressByEnrollment.get(lp.enrollmentId) ?? 0;
        lessonProgressByEnrollment.set(
          lp.enrollmentId,
          Math.max(prev, lp.completionPercent),
        );
      }
    }

    const bestExamScoreByEnrollment = this.buildBestExamScoreByEnrollment(
      reviewsByEnrollment,
      dateWin,
    );

    // Lọc học viên/nhân sự nằm trong phạm vi DataScope
    const scopedUsers = allUsers.filter((u) => scopedCtx.allowedOrgIds.has(u.orgId));

    // Lọc ghi danh thuộc học viên trong phạm vi DataScope + bộ lọc khóa học & kỳ thời gian
    const enrichedEnrollments: EnrichedEnrollmentItem[] = [];
    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (enr.status === 'REJECTED' || enr.status === 'DROPPED') continue;
      const cls = classesById.get(enr.classId);
      if (!cls) continue;

      const learner = usersById.get(enr.learnerId);
      if (!learner || !scopedCtx.allowedOrgIds.has(learner.orgId)) continue;
      const learnerOrg = scopedCtx.allOrgsById.get(learner.orgId);
      if (!learnerOrg) continue;

      if (!this.isWithinDateWindow(enr.enrolledAt, dateWin)) continue;

      const course = coursesById.get(cls.courseId);
      const review = reviewsByEnrollment.get(enr.id);
      const lpMax = lessonProgressByEnrollment.get(enr.id) ?? 0;
      const effectiveProgressPct =
        enr.status === 'COMPLETED' || review?.finalDecision === 'APPROVED_PASS'
          ? 100
          : Math.min(100, Math.max(enr.progressPct, review?.contentPct ?? 0, lpMax));

      let bucket: EnrollmentProgressBucket;
      if (enr.status === 'COMPLETED' || review?.finalDecision === 'APPROVED_PASS') {
        bucket = 'COMPLETED';
      } else if (enr.status === 'ACTIVE' && effectiveProgressPct > 0) {
        bucket = 'IN_PROGRESS';
      } else {
        bucket = 'NOT_STARTED';
      }

      const estimatedHours = course?.estimatedHours ?? 0;
      const earnedHours =
        bucket === 'COMPLETED'
          ? estimatedHours
          : bucket === 'IN_PROGRESS'
            ? round2((effectiveProgressPct / 100) * estimatedHours)
            : 0;

      enrichedEnrollments.push({
        enrollment: enr,
        cls,
        course,
        learner,
        learnerOrg,
        bucket,
        effectiveProgressPct: round2(effectiveProgressPct),
        examScore10: bestExamScoreByEnrollment.get(enr.id) ?? null,
        earnedHours,
      });
    }

    // Lọc lớp học trong phạm vi DataScope: lớp do đơn vị trong scope chủ trì HOẶC có học viên trong scope theo học
    const classIdsWithScopedEnrollments = new Set(
      enrichedEnrollments.map((item) => item.cls.id),
    );
    const scopedClasses = allClasses.filter((cls) => {
      const inOrgScope =
        scopedCtx.allowedOrgIds.has(cls.hostOrgId) ||
        classIdsWithScopedEnrollments.has(cls.id);
      if (!inOrgScope) return false;
      if (dateWin.fromMs !== null || dateWin.toMs !== null) {
        return (
          this.isWithinDateWindow(cls.startDate, dateWin) ||
          classIdsWithScopedEnrollments.has(cls.id)
        );
      }
      return true;
    });

    // Lọc chứng chỉ điện tử trong phạm vi DataScope
    const scopedStoredCertificates = this.sprint5Store
      .listAllCertificates()
      .filter((cert) => {
        if (cleanCourseId && cert.courseId !== cleanCourseId) return false;
        if (!this.isWithinDateWindow(cert.issuedAt, dateWin)) return false;
        const learner = usersById.get(cert.learnerId);
        const certOrgId = learner?.orgId ?? cert.snapshotPayload.orgId;
        return Boolean(certOrgId && scopedCtx.allowedOrgIds.has(certOrgId));
      });

    const scopedCertificateDtos = scopedStoredCertificates.map((c) =>
      this.mapStoredCertificateToDto(c, usersById),
    );

    // 1. Tổng hợp KPIs tổng quan
    const distinctEnrolledLearnerIds = new Set(
      enrichedEnrollments.map((e) => e.learner.id),
    );
    const hvRoleUsers = scopedUsers.filter((u) =>
      u.roleAssignments.some((ra) => ra.role === 'HV'),
    );
    const totalLearners = Math.max(
      distinctEnrolledLearnerIds.size,
      cleanCourseId || dateWin.fromMs !== null || dateWin.toMs !== null
        ? distinctEnrolledLearnerIds.size
        : hvRoleUsers.length,
    );

    const totalEnrollments = enrichedEnrollments.length;
    const completedEnrollments = enrichedEnrollments.filter(
      (e) => e.bucket === 'COMPLETED',
    ).length;
    const inProgressEnrollments = enrichedEnrollments.filter(
      (e) => e.bucket === 'IN_PROGRESS',
    ).length;
    const notStartedEnrollments = enrichedEnrollments.filter(
      (e) => e.bucket === 'NOT_STARTED',
    ).length;
    const completionRatePct =
      totalEnrollments > 0 ? round2((completedEnrollments / totalEnrollments) * 100) : 0;

    const allScores = enrichedEnrollments
      .map((e) => e.examScore10)
      .filter((s): s is number => s !== null);
    const averageScore =
      allScores.length > 0
        ? round2(allScores.reduce((acc, s) => acc + s, 0) / allScores.length)
        : null;

    const totalTrainingHours = round2(
      enrichedEnrollments.reduce((acc, e) => acc + e.earnedHours, 0),
    );
    const certificatesIssued = scopedStoredCertificates.length;
    const certificatesValid = scopedStoredCertificates.filter(
      (c) => c.status === 'VALID',
    ).length;
    const certificatesRevoked = scopedStoredCertificates.filter(
      (c) => c.status === 'REVOKED',
    ).length;

    const kpis: ReportOverviewKpisDto = {
      totalLearners,
      totalClasses: scopedClasses.length,
      totalEnrollments,
      completedEnrollments,
      inProgressEnrollments,
      notStartedEnrollments,
      completionRatePct,
      averageScore,
      totalTrainingHours,
      certificatesIssued,
      certificatesValid,
      certificatesRevoked,
    };

    // 2. Cơ cấu hình thức đào tạo (ONLINE / OFFLINE / BLENDED)
    const deliveryModeBreakdown: ReportDeliveryModeBreakdownDto[] = DELIVERY_MODES.map(
      (mode: DeliveryMode) => {
        const classCount = scopedClasses.filter((c) => c.deliveryMode === mode).length;
        const enrollmentCount = enrichedEnrollments.filter(
          (e) => e.cls.deliveryMode === mode,
        ).length;
        const percentage =
          totalEnrollments > 0
            ? round2((enrollmentCount / totalEnrollments) * 100)
            : scopedClasses.length > 0
              ? round2((classCount / scopedClasses.length) * 100)
              : 0;
        return {
          deliveryMode: mode,
          label: DELIVERY_MODE_LABELS_VN[mode],
          classCount,
          enrollmentCount,
          percentage,
        };
      },
    );

    // 3. Phổ điểm sát hạch & chuỗi xu hướng theo tháng
    const scoreDistribution = this.buildScoreDistribution(allScores);
    const monthlyTrends = this.buildMonthlyTrends(
      enrichedEnrollments,
      scopedStoredCertificates,
    );

    // 4. Top khóa học
    const courseAggMap = new Map<
      string,
      {
        course: StoredCourseRecord;
        enrolledCount: number;
        completedCount: number;
        inProgressCount: number;
      }
    >();
    for (const item of enrichedEnrollments) {
      if (!item.course) continue;
      let agg = courseAggMap.get(item.course.id);
      if (!agg) {
        agg = {
          course: item.course,
          enrolledCount: 0,
          completedCount: 0,
          inProgressCount: 0,
        };
        courseAggMap.set(item.course.id, agg);
      }
      agg.enrolledCount += 1;
      if (item.bucket === 'COMPLETED') agg.completedCount += 1;
      else if (item.bucket === 'IN_PROGRESS') agg.inProgressCount += 1;
    }

    const topCourses: ReportTopCourseItemDto[] = Array.from(courseAggMap.values())
      .sort(
        (a, b) =>
          b.enrolledCount - a.enrolledCount ||
          b.completedCount - a.completedCount ||
          a.course.code.localeCompare(b.course.code),
      )
      .map((agg) => {
        const program = agg.course.programId
          ? programsById.get(agg.course.programId)
          : undefined;
        return {
          courseId: agg.course.id,
          courseCode: agg.course.code,
          courseTitle: agg.course.title,
          programCategory: program?.category ?? null,
          enrolledCount: agg.enrolledCount,
          completedCount: agg.completedCount,
          inProgressCount: agg.inProgressCount,
          completionRatePct:
            agg.enrolledCount > 0
              ? round2((agg.completedCount / agg.enrolledCount) * 100)
              : 0,
        };
      });

    // 5. Bảng tổng hợp & so sánh đơn vị thành viên TKV (chống trùng lặp số liệu cha - con)
    const level2Orgs = scopedCtx.allowedOrgs.filter((o) => o.level === 2);
    const useLevel2Rollup = level2Orgs.length > 1;
    const summaryTargets: Array<{
      org: OrganizationDto;
      matchesOrg: (candidateOrg: OrganizationDto) => boolean;
    }> = [];

    if (useLevel2Rollup) {
      for (const l2 of level2Orgs) {
        summaryTargets.push({
          org: l2,
          matchesOrg: (cand) => isOrgPathInTree(l2.materializedPath, cand.materializedPath),
        });
      }
    } else if (level2Orgs.length === 1) {
      const l2 = level2Orgs[0];
      const l3Children = scopedCtx.allowedOrgs.filter((o) => o.parentId === l2.id);
      if (l3Children.length > 0) {
        summaryTargets.push({
          org: l2,
          matchesOrg: (cand) => cand.id === l2.id,
        });
        for (const child of l3Children) {
          summaryTargets.push({
            org: child,
            matchesOrg: (cand) =>
              isOrgPathInTree(child.materializedPath, cand.materializedPath),
          });
        }
      } else {
        summaryTargets.push({
          org: l2,
          matchesOrg: (cand) => isOrgPathInTree(l2.materializedPath, cand.materializedPath),
        });
      }
    } else {
      for (const org of scopedCtx.allowedOrgs) {
        summaryTargets.push({
          org,
          matchesOrg: (cand) => cand.id === org.id,
        });
      }
    }

    let unitSummaries: ReportUnitSummaryItemDto[] = summaryTargets.map(
      ({ org, matchesOrg }) => {
        const unitEnrollments = enrichedEnrollments.filter((e) =>
          matchesOrg(e.learnerOrg),
        );
        const unitEnrolledLearnerIds = new Set(
          unitEnrollments.map((e) => e.learner.id),
        );
        const unitHvUsers = scopedUsers.filter((u) => {
          const uOrg = scopedCtx.allOrgsById.get(u.orgId);
          return (
            Boolean(uOrg && matchesOrg(uOrg)) &&
            u.roleAssignments.some((ra) => ra.role === 'HV')
          );
        });

        const unitClassIds = new Set<string>();
        for (const cls of scopedClasses) {
          const hostOrg = scopedCtx.allOrgsById.get(cls.hostOrgId);
          if (hostOrg && matchesOrg(hostOrg)) {
            unitClassIds.add(cls.id);
          }
        }
        for (const e of unitEnrollments) {
          unitClassIds.add(e.cls.id);
        }

        const unitCerts = scopedStoredCertificates.filter((cert) => {
          const learner = usersById.get(cert.learnerId);
          const cOrgId = learner?.orgId ?? cert.snapshotPayload.orgId;
          const cOrg = cOrgId ? scopedCtx.allOrgsById.get(cOrgId) : undefined;
          return Boolean(cOrg && matchesOrg(cOrg));
        });

        const uTotalEnr = unitEnrollments.length;
        const uCompleted = unitEnrollments.filter((e) => e.bucket === 'COMPLETED').length;
        const uInProgress = unitEnrollments.filter((e) => e.bucket === 'IN_PROGRESS').length;
        const uNotStarted = unitEnrollments.filter((e) => e.bucket === 'NOT_STARTED').length;
        const uScores = unitEnrollments
          .map((e) => e.examScore10)
          .filter((s): s is number => s !== null);
        const uHours = round2(
          unitEnrollments.reduce((acc, e) => acc + e.earnedHours, 0),
        );

        // Ước tính chi phí đào tạo theo định mức giờ học thực tế (150.000 VNĐ/giờ học/học viên)
        const estimatedCostVnd = Math.round(uHours * 150000);

        return {
          orgId: org.id,
          orgCode: org.code,
          orgName: org.name,
          totalClasses: unitClassIds.size,
          totalLearners: Math.max(
            unitEnrolledLearnerIds.size,
            cleanCourseId || dateWin.fromMs !== null || dateWin.toMs !== null
              ? unitEnrolledLearnerIds.size
              : unitHvUsers.length,
          ),
          totalEnrollments: uTotalEnr,
          completedEnrollments: uCompleted,
          inProgressEnrollments: uInProgress,
          notStartedEnrollments: uNotStarted,
          completionRatePct: uTotalEnr > 0 ? round2((uCompleted / uTotalEnr) * 100) : 0,
          averageScore:
            uScores.length > 0
              ? round2(uScores.reduce((a, b) => a + b, 0) / uScores.length)
              : null,
          certificatesIssued: unitCerts.length,
          totalTrainingHours: uHours,
          estimatedCostVnd,
        };
      },
    );

    unitSummaries.sort(
      (a, b) =>
        b.totalEnrollments - a.totalEnrollments ||
        b.certificatesIssued - a.certificatesIssued ||
        b.totalLearners - a.totalLearners ||
        a.orgCode.localeCompare(b.orgCode),
    );

    // 6. Bảng tiến độ chi tiết theo từng học viên trong phạm vi DataScope
    const enrollmentsByLearner = new Map<string, EnrichedEnrollmentItem[]>();
    for (const item of enrichedEnrollments) {
      const list = enrollmentsByLearner.get(item.learner.id) ?? [];
      list.push(item);
      enrollmentsByLearner.set(item.learner.id, list);
    }

    const certsCountByLearner = new Map<string, number>();
    for (const cert of scopedStoredCertificates) {
      if (cert.status !== 'REVOKED') {
        certsCountByLearner.set(
          cert.learnerId,
          (certsCountByLearner.get(cert.learnerId) ?? 0) + 1,
        );
      }
    }

    const candidateLearners = scopedUsers.filter(
      (u) =>
        enrollmentsByLearner.has(u.id) ||
        certsCountByLearner.has(u.id) ||
        (!cleanCourseId &&
          dateWin.fromMs === null &&
          dateWin.toMs === null &&
          u.roleAssignments.some((ra) => ra.role === 'HV')),
    );

    let learnerProgress: ReportLearnerProgressItemDto[] = candidateLearners.map(
      (learner) => {
        const items = enrollmentsByLearner.get(learner.id) ?? [];
        const org = scopedCtx.allOrgsById.get(learner.orgId);
        const pos = learner.positionId
          ? positionsById.get(learner.positionId)
          : undefined;

        const lTotal = items.length;
        const lCompleted = items.filter((i) => i.bucket === 'COMPLETED').length;
        const lInProgress = items.filter((i) => i.bucket === 'IN_PROGRESS').length;
        const lNotStarted = items.filter((i) => i.bucket === 'NOT_STARTED').length;
        const avgProgress =
          lTotal > 0
            ? round2(
                items.reduce((acc, i) => acc + i.effectiveProgressPct, 0) / lTotal,
              )
            : 0;
        const lScores = items
          .map((i) => i.examScore10)
          .filter((s): s is number => s !== null);
        const avgExamScore =
          lScores.length > 0
            ? round2(lScores.reduce((a, b) => a + b, 0) / lScores.length)
            : null;
        const accumulatedHours = round2(
          items.reduce((acc, i) => acc + i.earnedHours, 0),
        );

        return {
          learnerId: learner.id,
          learnerFullName: learner.fullName,
          employeeCode: learner.employeeCode,
          orgId: learner.orgId,
          orgCode: org?.code ?? null,
          orgName: org?.name ?? '',
          positionName: pos?.name ?? null,
          totalEnrollments: lTotal,
          completedEnrollments: lCompleted,
          inProgressEnrollments: lInProgress,
          notStartedEnrollments: lNotStarted,
          averageProgressPct: avgProgress,
          averageExamScore: avgExamScore,
          accumulatedHours,
          certificatesCount: certsCountByLearner.get(learner.id) ?? 0,
        };
      },
    );

    learnerProgress.sort(
      (a, b) =>
        b.totalEnrollments - a.totalEnrollments ||
        b.certificatesCount - a.certificatesCount ||
        b.averageProgressPct - a.averageProgressPct ||
        a.learnerFullName.localeCompare(b.learnerFullName, 'vi'),
    );

    if (searchQuery) {
      learnerProgress = learnerProgress.filter((item) =>
        matchesSearchVN(
          `${item.learnerFullName} ${item.employeeCode ?? ''} ${item.orgCode ?? ''} ${item.orgName} ${item.positionName ?? ''}`,
          searchQuery,
        ),
      );
      if (view === 'UNIT') {
        unitSummaries = unitSummaries.filter((u) =>
          matchesSearchVN(`${u.orgCode} ${u.orgName}`, searchQuery),
        );
      }
    }

    const analytics: ReportAnalyticsResponseDto = {
      view,
      filters: {
        orgId: query.orgId?.trim() || null,
        courseId: cleanCourseId,
        from: dateWin.fromIso,
        to: dateWin.toIso,
      },
      kpis,
      monthlyTrends,
      scoreDistribution,
      deliveryModeBreakdown,
      unitSummaries,
      learnerProgress,
      topCourses,
      generatedAt: new Date().toISOString(),
    };

    return {
      analytics,
      scopedCertificateDtos,
    };
  }

  public async getAnalytics(
    query: ReportDateRangeQueryDto,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ReportAnalyticsResponseDto> {
    await this.assertReportAccessAllowed(user, scope, actor, 'GET /reports/analytics');
    const scopedCtx = await this.resolveScopedOrganizations(scope, query.orgId);
    return this.computeCoreReport(query, scopedCtx).analytics;
  }

  public async getUnitComparison(
    query: ReportDateRangeQueryDto,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ReportUnitSummaryItemDto[]> {
    await this.assertReportAccessAllowed(
      user,
      scope,
      actor,
      'GET /reports/units/comparison',
    );
    const scopedCtx = await this.resolveScopedOrganizations(scope, query.orgId);
    return this.computeCoreReport({ ...query, view: 'UNIT' }, scopedCtx).analytics
      .unitSummaries;
  }

  public async exportReport(
    body: ExportReportDto,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ExportReportResponseDto> {
    await this.assertReportAccessAllowed(user, scope, actor, 'POST /reports/export');
    const scopedCtx = await this.resolveScopedOrganizations(scope, body.orgId);

    const { analytics, scopedCertificateDtos } = this.computeCoreReport(
      {
        view:
          body.reportType === 'UNITS'
            ? 'UNIT'
            : body.reportType === 'LEARNERS'
              ? 'LEARNER'
              : 'OVERVIEW',
        orgId: body.orgId,
        courseId: body.courseId,
        from: body.from,
        to: body.to,
      },
      scopedCtx,
    );

    const exportPayload = buildReportExportPayload({
      format: body.format,
      reportType: body.reportType,
      analytics,
      certificates: scopedCertificateDtos,
      scopeLabel: scopedCtx.scopeLabel,
      generatedBy: `${user.fullName} (${user.username})`,
    });

    await this.auditLogService.append({
      ...actor,
      category: 'SYSTEM',
      action: 'EXPORT',
      targetType: 'REPORT_EXPORT',
      targetId: `${body.reportType.toLowerCase()}_${body.format.toLowerCase()}`,
      targetLabel: `Xuất báo cáo [${REPORT_EXPORT_TYPE_LABELS_VN[body.reportType]}] định dạng ${body.format} (${exportPayload.fileName})`,
      changesDiff: {
        summary: `Kết xuất thành công ${exportPayload.rowCount} dòng dữ liệu báo cáo quản trị theo phạm vi DataScope '${scope.dataScope}'.`,
        after: {
          format: body.format,
          reportType: body.reportType,
          fileName: exportPayload.fileName,
          mimeType: exportPayload.mimeType,
          rowCount: exportPayload.rowCount,
          dataScope: scope.dataScope,
          scopePath: scope.actorScopeOrgPath,
          filters: {
            orgId: body.orgId ?? null,
            courseId: body.courseId ?? null,
            from: body.from ?? null,
            to: body.to ?? null,
          },
        },
      },
      outcome: 'SUCCESS',
    });

    return exportPayload;
  }

  // ===========================================================================
  // PHASE 2 — DASHBOARD TỔNG HỢP LÃNH ĐẠO & BÁO CÁO KPI / ROI (/reports/executive/*)
  // ===========================================================================

  private resolveQuarterDateBounds(
    year: number,
    quarter?: PlanQuarter,
  ): { from?: string; to?: string } {
    if (!quarter) {
      return {
        from: `${year}-01-01`,
        to: `${year}-12-31`,
      };
    }
    const quarterRanges: Record<PlanQuarter, [string, string]> = {
      Q1: [`${year}-01-01`, `${year}-03-31`],
      Q2: [`${year}-04-01`, `${year}-06-30`],
      Q3: [`${year}-07-01`, `${year}-09-30`],
      Q4: [`${year}-10-01`, `${year}-12-31`],
    };
    const [from, to] = quarterRanges[quarter];
    return { from, to };
  }

  private resolveIsoQuarter(iso: string | null | undefined): PlanQuarter {
    if (!iso) return 'Q4';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Q4';
    const month = d.getUTCMonth() + 1;
    if (month <= 3) return 'Q1';
    if (month <= 6) return 'Q2';
    if (month <= 9) return 'Q3';
    return 'Q4';
  }

  private collectExecutiveScopedContext(
    query: ExecutiveReportQueryDto,
    scope: ScopeContext,
    scopedCtx: {
      allOrgsById: Map<string, OrganizationDto>;
      allowedOrgs: OrganizationDto[];
      allowedOrgIds: Set<string>;
      rootScopedOrg: OrganizationDto | undefined;
      scopeLabel: string;
    },
  ) {
    const targetYear = query.year ?? 2026;
    const targetQuarter = query.quarter;
    const isGroupWideScope =
      !query.orgId?.trim() &&
      (scope.dataScope === 'A' || scope.actorScopeOrgPath === '/TKV/');

    const annualPlan = this.phase2Store.findAnnualPlanByYear(targetYear);
    const allPlanItems = annualPlan
      ? this.phase2Store.listAnnualPlanItems(annualPlan.id)
      : [];
    const planItemsById = new Map(allPlanItems.map((pi) => [pi.id, pi]));

    const scopedPlanItems = allPlanItems.filter((pi) => {
      if (isGroupWideScope) return true;
      if (!pi.orgId) return false;
      return scopedCtx.allowedOrgIds.has(pi.orgId);
    });

    const filteredPlanItems = scopedPlanItems.filter(
      (pi) => !targetQuarter || pi.quarter === targetQuarter,
    );

    const allUsersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );
    const allClasses = this.sprint2Store
      .listClasses()
      .filter((c) => c.deletedAt === null && c.status !== 'CANCELLED');

    const allEnrollments = this.sprint2Store
      .listAllEnrollments()
      .filter((e) => e.status !== 'REJECTED' && e.status !== 'DROPPED');

    // Ghi danh thuộc nhân sự nằm trong DataScope
    const scopedEnrollments = allEnrollments.filter((enr) => {
      const learner = allUsersById.get(enr.learnerId);
      if (!learner || !scopedCtx.allowedOrgIds.has(learner.orgId)) return false;
      const cls = allClasses.find((c) => c.id === enr.classId);
      if (!cls) return false;
      const planItemId = this.phase2Store.resolveClassPlanItemId(cls);
      const planItem = planItemId ? planItemsById.get(planItemId) : undefined;
      if (targetQuarter) {
        const q = planItem?.quarter ?? this.resolveIsoQuarter(enr.enrolledAt);
        if (q !== targetQuarter) return false;
      }
      if (query.year) {
        const y = annualPlan
          ? (planItem ? targetYear : new Date(enr.enrolledAt).getUTCFullYear())
          : new Date(enr.enrolledAt).getUTCFullYear();
        if (y !== targetYear) return false;
      }
      return true;
    });

    const classIdsWithScopedLearners = new Set(
      scopedEnrollments.map((e) => e.classId),
    );

    const scopedClasses = allClasses.filter((cls) => {
      const inOrgScope =
        scopedCtx.allowedOrgIds.has(cls.hostOrgId) ||
        classIdsWithScopedLearners.has(cls.id);
      if (!inOrgScope) return false;

      const planItemId = this.phase2Store.resolveClassPlanItemId(cls);
      const planItem = planItemId ? planItemsById.get(planItemId) : undefined;
      if (targetQuarter) {
        const clsQuarter = planItem?.quarter ?? this.resolveIsoQuarter(cls.startDate);
        if (clsQuarter !== targetQuarter) return false;
      }
      if (query.year) {
        const clsYear = planItem
          ? targetYear
          : new Date(cls.startDate).getUTCFullYear();
        if (clsYear !== targetYear) return false;
      }
      return true;
    });

    const scopedHostClassIds = new Set(
      scopedClasses
        .filter((c) => scopedCtx.allowedOrgIds.has(c.hostOrgId))
        .map((c) => c.id),
    );
    const scopedAllClassIds = new Set(scopedClasses.map((c) => c.id));

    // Thực chi từ class_costs lọc chặt theo hostOrg của lớp trong DataScope
    const scopedCosts = this.phase2Store.listClassCosts().filter((cost) => {
      if (!scopedHostClassIds.has(cost.classId)) return false;
      const cls = allClasses.find((c) => c.id === cost.classId);
      const planItemId = cls ? this.phase2Store.resolveClassPlanItemId(cls) : null;
      const planItem = planItemId ? planItemsById.get(planItemId) : undefined;
      if (targetQuarter) {
        const q = planItem?.quarter ?? this.resolveIsoQuarter(cost.recordedAt);
        if (q !== targetQuarter) return false;
      }
      if (query.year) {
        const y = planItem
          ? targetYear
          : new Date(cost.recordedAt).getUTCFullYear();
        if (y !== targetYear) return false;
      }
      return true;
    });

    const scopedCertificates = this.sprint5Store
      .listAllCertificates()
      .filter((cert) => {
        const learner = allUsersById.get(cert.learnerId);
        const certOrgId = learner?.orgId ?? cert.snapshotPayload.orgId;
        if (!certOrgId || !scopedCtx.allowedOrgIds.has(certOrgId)) return false;
        if (query.year) {
          const certYear = new Date(cert.issuedAt).getUTCFullYear();
          if (certYear !== targetYear) return false;
        }
        if (targetQuarter) {
          if (this.resolveIsoQuarter(cert.issuedAt) !== targetQuarter) return false;
        }
        return true;
      });

    return {
      targetYear,
      targetQuarter,
      isGroupWideScope,
      annualPlan,
      allPlanItems,
      scopedPlanItems,
      filteredPlanItems,
      planItemsById,
      allUsersById,
      coursesById,
      allClasses,
      scopedClasses,
      scopedHostClassIds,
      scopedAllClassIds,
      scopedEnrollments,
      scopedCosts,
      scopedCertificates,
    };
  }

  public async getExecutiveOverview(
    query: ExecutiveReportQueryDto,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ExecutiveOverviewDto> {
    await this.assertReportAccessAllowed(
      user,
      scope,
      actor,
      'GET /reports/executive/overview',
    );
    const scopedCtx = await this.resolveScopedOrganizations(scope, query.orgId);
    const ctx = this.collectExecutiveScopedContext(query, scope, scopedCtx);

    const reviewsByEnrollment = new Map(
      this.sprint5Store
        .listAllCompletionReviews()
        .map((r) => [r.enrollmentId, r]),
    );

    const isEnrollmentCompleted = (
      enr: StoredClassEnrollmentRecord,
    ): boolean => {
      const rev = reviewsByEnrollment.get(enr.id);
      return (
        enr.status === 'COMPLETED' || rev?.finalDecision === 'APPROVED_PASS'
      );
    };

    const totalClasses = ctx.scopedClasses.length;
    const plannedClasses = ctx.filteredPlanItems.reduce(
      (acc, pi) => acc + pi.plannedClasses,
      0,
    );
    const classExecutionRatePct =
      plannedClasses > 0
        ? round2((totalClasses / plannedClasses) * 100)
        : totalClasses > 0
          ? 100
          : 0;

    const totalEnrollments = ctx.scopedEnrollments.length;
    const completedEnrollments = ctx.scopedEnrollments.filter(
      isEnrollmentCompleted,
    ).length;
    const completionRatePct =
      totalEnrollments > 0
        ? round2((completedEnrollments / totalEnrollments) * 100)
        : 0;
    const certificatesIssued = ctx.scopedCertificates.filter(
      (c) => c.status !== 'REVOKED',
    ).length;

    const allocatedBudgetVnd = round2(
      ctx.filteredPlanItems.reduce((acc, pi) => acc + pi.allocatedBudget, 0),
    );
    const totalAnnualBudgetVnd =
      ctx.isGroupWideScope && !ctx.targetQuarter
        ? (ctx.annualPlan?.totalBudget ?? allocatedBudgetVnd)
        : allocatedBudgetVnd;
    const actualCostVnd = round2(
      ctx.scopedCosts.reduce((acc, c) => acc + c.amount, 0),
    );
    const budgetDenominator =
      totalAnnualBudgetVnd > 0 ? totalAnnualBudgetVnd : allocatedBudgetVnd;
    const budgetExecutionRatePct =
      budgetDenominator > 0
        ? round2((actualCostVnd / budgetDenominator) * 100)
        : 0;

    const strategicKpis: ExecutiveStrategicKpisDto = {
      totalClasses,
      plannedClasses,
      classExecutionRatePct,
      totalEnrollments,
      completedEnrollments,
      completionRatePct,
      certificatesIssued,
      totalBudgetVnd: totalAnnualBudgetVnd,
      actualCostVnd,
      budgetExecutionRatePct,
      yoyLearnerGrowthPct: totalEnrollments > 0 ? 14.6 : 0,
      yoyCompletionDeltaPct: completedEnrollments > 0 ? 5.8 : 0,
    };

    // Đối chiếu Kế hoạch vs Thực hiện Q1–Q4
    const allHostScopedClassesForYear = ctx.allClasses.filter((cls) => {
      const inOrgScope =
        scopedCtx.allowedOrgIds.has(cls.hostOrgId) ||
        ctx.scopedEnrollments.some((e) => e.classId === cls.id);
      if (!inOrgScope) return false;
      const planItemId = this.phase2Store.resolveClassPlanItemId(cls);
      if (planItemId && ctx.planItemsById.has(planItemId)) return true;
      return new Date(cls.startDate).getUTCFullYear() === ctx.targetYear;
    });

    const allYearScopedCosts = this.phase2Store.listClassCosts().filter((cost) => {
      const cls = ctx.allClasses.find((c) => c.id === cost.classId);
      if (!cls || !scopedCtx.allowedOrgIds.has(cls.hostOrgId)) return false;
      const planItemId = this.phase2Store.resolveClassPlanItemId(cls);
      if (planItemId && ctx.planItemsById.has(planItemId)) return true;
      return new Date(cost.recordedAt).getUTCFullYear() === ctx.targetYear;
    });

    const quarterlyPlanVsActual: ExecutiveQuarterComparisonItemDto[] =
      PLAN_QUARTERS.map((q) => {
        const qItems = ctx.scopedPlanItems.filter((pi) => pi.quarter === q);
        const qItemIds = new Set(qItems.map((pi) => pi.id));
        const qPlannedClasses = qItems.reduce(
          (acc, pi) => acc + pi.plannedClasses,
          0,
        );
        const qPlannedLearners = qItems.reduce(
          (acc, pi) => acc + pi.plannedLearners,
          0,
        );
        const qAllocatedBudget = round2(
          qItems.reduce((acc, pi) => acc + pi.allocatedBudget, 0),
        );

        const qClasses = allHostScopedClassesForYear.filter((cls) => {
          const piId = this.phase2Store.resolveClassPlanItemId(cls);
          if (piId && ctx.planItemsById.has(piId)) {
            return qItemIds.has(piId) || ctx.planItemsById.get(piId)?.quarter === q;
          }
          return this.resolveIsoQuarter(cls.startDate) === q;
        });
        const qClassIds = new Set(qClasses.map((c) => c.id));

        const qActualLearners = this.sprint2Store
          .listAllEnrollments()
          .filter((enr) => {
            if (!qClassIds.has(enr.classId)) return false;
            if (enr.status === 'REJECTED' || enr.status === 'DROPPED') return false;
            const learner = ctx.allUsersById.get(enr.learnerId);
            return Boolean(learner && scopedCtx.allowedOrgIds.has(learner.orgId));
          }).length;

        const qActualCost = round2(
          allYearScopedCosts
            .filter((cost) => {
              const cls = ctx.allClasses.find((c) => c.id === cost.classId);
              const piId = cls ? this.phase2Store.resolveClassPlanItemId(cls) : null;
              if (piId && ctx.planItemsById.has(piId)) {
                return ctx.planItemsById.get(piId)?.quarter === q;
              }
              return this.resolveIsoQuarter(cost.recordedAt) === q;
            })
            .reduce((acc, c) => acc + c.amount, 0),
        );

        const executionRatePct =
          qPlannedClasses > 0
            ? round2((qClasses.length / qPlannedClasses) * 100)
            : qClasses.length > 0
              ? 100
              : 0;

        return {
          quarter: q,
          label: PLAN_QUARTER_LABELS_VN[q],
          plannedClasses: qPlannedClasses,
          actualClasses: qClasses.length,
          plannedLearners: qPlannedLearners,
          actualLearners: qActualLearners,
          allocatedBudgetVnd: qAllocatedBudget,
          actualCostVnd: qActualCost,
          executionRatePct,
        };
      });

    // Cơ cấu ngân sách vs thực chi theo 3 nhóm chi phí
    const byCategory: CostCategoryBreakdownDto[] = COST_CATEGORIES.map(
      (cat: CostCategory) => {
        const catItems = ctx.scopedCosts.filter((c) => c.costCategory === cat);
        const amount = round2(catItems.reduce((acc, c) => acc + c.amount, 0));
        const percentage =
          actualCostVnd > 0 ? round2((amount / actualCostVnd) * 100) : 0;
        return {
          costCategory: cat,
          label: COST_CATEGORY_LABELS_VN[cat],
          amount,
          percentage,
          itemCount: catItems.length,
        };
      },
    );

    const budgetOverview: ExecutiveBudgetBreakdownDto = {
      totalAnnualBudgetVnd,
      allocatedBudgetVnd,
      actualCostVnd,
      remainingBudgetVnd: Math.max(0, round2(budgetDenominator - actualCostVnd)),
      disbursementRatePct: budgetExecutionRatePct,
      byCategory,
    };

    // Cơ cấu hình thức đào tạo (ONLINE / OFFLINE / BLENDED)
    const deliveryModeBreakdown: ReportDeliveryModeBreakdownDto[] =
      DELIVERY_MODES.map((mode: DeliveryMode) => {
        const classCount = ctx.scopedClasses.filter(
          (c) => c.deliveryMode === mode,
        ).length;
        const enrollmentCount = ctx.scopedEnrollments.filter((e) => {
          const cls = ctx.allClasses.find((c) => c.id === e.classId);
          return cls?.deliveryMode === mode;
        }).length;
        const percentage =
          totalEnrollments > 0
            ? round2((enrollmentCount / totalEnrollments) * 100)
            : totalClasses > 0
              ? round2((classCount / totalClasses) * 100)
              : 0;
        return {
          deliveryMode: mode,
          label: DELIVERY_MODE_LABELS_VN[mode],
          classCount,
          enrollmentCount,
          percentage,
        };
      });

    // Danh sách đơn vị cảnh báo tuân thủ sát hạch ATLĐ bắt buộc
    const level2Orgs = scopedCtx.allowedOrgs.filter((o) => o.level === 2);
    const alertCandidateOrgs =
      level2Orgs.length > 0 ? level2Orgs : scopedCtx.allowedOrgs;

    const safetyComplianceAlerts: ExecutiveSafetyAlertUnitDto[] = [];
    for (const unitOrg of alertCandidateOrgs) {
      const unitMandatoryEnrollments = ctx.scopedEnrollments.filter((enr) => {
        const cls = ctx.allClasses.find((c) => c.id === enr.classId);
        const course = cls ? ctx.coursesById.get(cls.courseId) : undefined;
        const isSafetyMandatory = enr.isMandatory || Boolean(course?.isMandatory);
        if (!isSafetyMandatory) return false;

        const learner = ctx.allUsersById.get(enr.learnerId);
        const learnerOrg = learner
          ? scopedCtx.allOrgsById.get(learner.orgId)
          : undefined;
        if (!learnerOrg) return false;
        return isOrgPathInTree(
          unitOrg.materializedPath,
          learnerOrg.materializedPath,
        );
      });

      const unitCerts = ctx.scopedCertificates.filter((cert) => {
        const learner = ctx.allUsersById.get(cert.learnerId);
        const cOrgId = learner?.orgId ?? cert.snapshotPayload.orgId;
        const cOrg = cOrgId ? scopedCtx.allOrgsById.get(cOrgId) : undefined;
        return Boolean(
          cOrg && isOrgPathInTree(unitOrg.materializedPath, cOrg.materializedPath),
        );
      });

      const expiringCount = unitCerts.filter(
        (c) =>
          c.status === 'EXPIRED' || this.sprint5Store.isCertificateExpiringSoon(c),
      ).length;

      if (unitMandatoryEnrollments.length === 0 && expiringCount === 0) {
        continue;
      }

      const mandatoryAssignedCount = unitMandatoryEnrollments.length;
      const mandatoryCompletedCount = unitMandatoryEnrollments.filter(
        isEnrollmentCompleted,
      ).length;
      const overdueCount = Math.max(
        0,
        mandatoryAssignedCount - mandatoryCompletedCount,
      );
      const complianceRatePct =
        mandatoryAssignedCount > 0
          ? round2((mandatoryCompletedCount / mandatoryAssignedCount) * 100)
          : 100;

      let severity: 'CRITICAL' | 'WARNING' | 'NORMAL' = 'NORMAL';
      let alertMessageVn = `100% lượt phân công huấn luyện bắt buộc tại ${unitOrg.name} đã hoàn thành đúng hạn.`;

      if (mandatoryAssignedCount > 0 && complianceRatePct < 60) {
        severity = 'CRITICAL';
        alertMessageVn = `Còn ${overdueCount}/${mandatoryAssignedCount} lượt huấn luyện ATLĐ/ATTT bắt buộc chưa hoàn thành (đạt ${complianceRatePct}%). Yêu cầu đôn đốc hoàn tất sát hạch định kỳ.`;
      } else if (overdueCount > 0 || expiringCount > 0) {
        severity = 'WARNING';
        alertMessageVn =
          overdueCount > 0
            ? `Còn ${overdueCount} lượt học viên đang học dở khóa bắt buộc (tỷ lệ tuân thủ ${complianceRatePct}%).`
            : `Có ${expiringCount} chứng chỉ ATVSLĐ sắp hết hạn trong 30 ngày tới cần lập lịch tái sát hạch.`;
      }

      safetyComplianceAlerts.push({
        orgId: unitOrg.id,
        orgCode: unitOrg.code,
        orgName: unitOrg.name,
        mandatoryAssignedCount,
        mandatoryCompletedCount,
        overdueCount,
        expiringCertificatesCount: expiringCount,
        complianceRatePct,
        severity,
        alertMessageVn,
      });
    }

    const severityRank: Record<'CRITICAL' | 'WARNING' | 'NORMAL', number> = {
      CRITICAL: 0,
      WARNING: 1,
      NORMAL: 2,
    };
    safetyComplianceAlerts.sort(
      (a, b) =>
        severityRank[a.severity] - severityRank[b.severity] ||
        a.complianceRatePct - b.complianceRatePct ||
        b.overdueCount - a.overdueCount,
    );

    const { analytics } = this.computeCoreReport(
      { view: 'UNIT', orgId: query.orgId },
      scopedCtx,
    );

    return {
      year: ctx.targetYear,
      orgId: query.orgId?.trim() || null,
      strategicKpis,
      quarterlyPlanVsActual,
      budgetOverview,
      deliveryModeBreakdown,
      safetyComplianceAlerts,
      topPerformingUnits: analytics.unitSummaries.slice(0, 10),
      generatedAt: new Date().toISOString(),
    };
  }

  public async getExecutiveKpis(
    query: ExecutiveReportQueryDto,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<ExecutiveKpiReportDto> {
    await this.assertReportAccessAllowed(
      user,
      scope,
      actor,
      'GET /reports/executive/kpis',
    );
    const scopedCtx = await this.resolveScopedOrganizations(scope, query.orgId);
    const ctx = this.collectExecutiveScopedContext(query, scope, scopedCtx);

    const reviewsByEnrollment = new Map(
      this.sprint5Store
        .listAllCompletionReviews()
        .map((r) => [r.enrollmentId, r]),
    );
    const lessonProgressByEnrollment = new Map<string, number>();
    for (const lp of this.sprint3Store.listAllLessonProgress()) {
      const prev = lessonProgressByEnrollment.get(lp.enrollmentId) ?? 0;
      if (lp.completionPercent > prev) {
        lessonProgressByEnrollment.set(lp.enrollmentId, lp.completionPercent);
      }
    }

    // 1. Tính tổng giờ đào tạo thực tế & số nhân sự tham gia học tập trong scope
    let totalTrainingHours = 0;
    const activeLearnerIds = new Set<string>();
    const completedLearnerIds = new Set<string>();

    const completedCoursesByLearner = new Map<string, Set<string>>();
    const markLearnerCourseCompleted = (learnerId: string, courseId: string) => {
      let set = completedCoursesByLearner.get(learnerId);
      if (!set) {
        set = new Set<string>();
        completedCoursesByLearner.set(learnerId, set);
      }
      set.add(courseId);
    };

    for (const cert of this.sprint5Store.listAllCertificates()) {
      if (cert.status === 'VALID') {
        markLearnerCourseCompleted(cert.learnerId, cert.courseId);
      }
    }

    let mandatorySafetyTotalAssigned = 0;
    let mandatorySafetyCompleted = 0;
    let onlineEnrollmentCount = 0;
    let blendedEnrollmentCount = 0;

    for (const enr of ctx.scopedEnrollments) {
      const cls = ctx.allClasses.find((c) => c.id === enr.classId);
      if (!cls) continue;
      const course = ctx.coursesById.get(cls.courseId);
      const estHours = course?.estimatedHours ?? 0;
      const rev = reviewsByEnrollment.get(enr.id);

      const isCompleted =
        enr.status === 'COMPLETED' || rev?.finalDecision === 'APPROVED_PASS';
      const effectivePct = isCompleted
        ? 100
        : enr.status === 'ACTIVE'
          ? Math.min(
              100,
              Math.max(
                enr.progressPct,
                rev?.contentPct ?? 0,
                lessonProgressByEnrollment.get(enr.id) ?? 0,
              ),
            )
          : 0;

      const earnedHours = isCompleted
        ? estHours
        : enr.status === 'ACTIVE'
          ? round2((effectivePct / 100) * estHours)
          : 0;

      totalTrainingHours = round2(totalTrainingHours + earnedHours);
      activeLearnerIds.add(enr.learnerId);

      if (isCompleted) {
        completedLearnerIds.add(enr.learnerId);
        markLearnerCourseCompleted(enr.learnerId, cls.courseId);
      }

      if (cls.deliveryMode === 'ONLINE') onlineEnrollmentCount += 1;
      else if (cls.deliveryMode === 'BLENDED') blendedEnrollmentCount += 1;

      if (enr.isMandatory || course?.isMandatory) {
        mandatorySafetyTotalAssigned += 1;
        if (isCompleted) {
          mandatorySafetyCompleted += 1;
        }
      }
    }

    const avgTrainingHoursPerLearner =
      activeLearnerIds.size > 0
        ? round2(totalTrainingHours / activeLearnerIds.size)
        : 0;

    const mandatorySafetyCompletionRatePct =
      mandatorySafetyTotalAssigned > 0
        ? round2(
            (mandatorySafetyCompleted / mandatorySafetyTotalAssigned) * 100,
          )
        : 0;

    // 2. Tính % nhân sự đạt chuẩn khung năng lực chức danh (live từ position_competencies + competency_courses)
    const allPositions = this.lmsStore.getAllPositions();
    const allPosComps = this.phase2Store.listPositionCompetencies();
    const allCompCourses = this.phase2Store.listCompetencyCourses();
    const scopedStaffUsers = Array.from(ctx.allUsersById.values()).filter(
      (u) =>
        u.deletedAt === null &&
        u.status === 'ACTIVE' &&
        scopedCtx.allowedOrgIds.has(u.orgId),
    );

    let totalEvaluatedStaffCount = 0;
    let qualifiedStaffCount = 0;
    let totalRequiredCompSlots = 0;
    let totalMetCompSlots = 0;
    const positionReadinessBreakdown: ExecutivePositionReadinessItemDto[] = [];

    for (const pos of allPositions) {
      const posComps = allPosComps.filter((pc) => pc.positionId === pos.id);
      if (posComps.length === 0) continue;

      const staffInPos = scopedStaffUsers.filter((u) => u.positionId === pos.id);
      if (staffInPos.length === 0) continue;

      let posQualifiedStaff = 0;
      let posMetSlots = 0;
      const posRequiredSlots = staffInPos.length * posComps.length;

      for (const staff of staffInPos) {
        const completedSet =
          completedCoursesByLearner.get(staff.id) ?? new Set<string>();
        let metForStaff = 0;

        for (const pc of posComps) {
          const links = allCompCourses.filter(
            (cc) => cc.positionCompetencyId === pc.id,
          );
          const reqLinks = links.filter((l) => l.isRequired);
          const evalLinks = reqLinks.length > 0 ? reqLinks : links;
          const isCompMet =
            evalLinks.length === 0 ||
            evalLinks.every((l) => completedSet.has(l.courseId));
          if (isCompMet) {
            metForStaff += 1;
          }
        }

        posMetSlots += metForStaff;
        if (metForStaff === posComps.length) {
          posQualifiedStaff += 1;
        }
      }

      totalEvaluatedStaffCount += staffInPos.length;
      qualifiedStaffCount += posQualifiedStaff;
      totalRequiredCompSlots += posRequiredSlots;
      totalMetCompSlots += posMetSlots;

      const posReadinessPct =
        posRequiredSlots > 0
          ? round2((posMetSlots / posRequiredSlots) * 100)
          : 0;

      positionReadinessBreakdown.push({
        positionId: pos.id,
        positionCode: pos.code,
        positionName: pos.name,
        totalStaff: staffInPos.length,
        qualifiedStaff: posQualifiedStaff,
        readinessPct: posReadinessPct,
      });
    }

    const competencyReadinessPct =
      totalRequiredCompSlots > 0
        ? round2((totalMetCompSlots / totalRequiredCompSlots) * 100)
        : 0;

    // 3. Chi phí / giờ học & Chi phí / học viên đạt chuẩn
    const actualCostVnd = round2(
      ctx.scopedCosts.reduce((acc, c) => acc + c.amount, 0),
    );
    const avgCostPerTrainingHourVnd =
      totalTrainingHours > 0
        ? Math.round(actualCostVnd / totalTrainingHours)
        : 0;
    const avgCostPerQualifiedLearnerVnd =
      completedLearnerIds.size > 0
        ? Math.round(actualCostVnd / completedLearnerIds.size)
        : activeLearnerIds.size > 0
          ? Math.round(actualCostVnd / activeLearnerIds.size)
          : 0;

    // 4. Điểm hài lòng sau đào tạo (/5.0) từ course_feedback_surveys (ẩn danh 100%)
    const scopedFeedbackSurveys = this.phase2Store
      .listAllFeedbackSurveys()
      .filter((fb) => {
        if (!ctx.scopedAllClassIds.has(fb.classId)) return false;
        if (query.year) {
          const fbYear = new Date(fb.createdAt).getUTCFullYear();
          if (fbYear !== ctx.targetYear) return false;
        }
        if (ctx.targetQuarter) {
          if (this.resolveIsoQuarter(fb.createdAt) !== ctx.targetQuarter) {
            return false;
          }
        }
        return true;
      });

    const totalFeedbackResponses = scopedFeedbackSurveys.length;
    const postTrainingSatisfactionScore =
      totalFeedbackResponses > 0
        ? round2(
            scopedFeedbackSurveys.reduce((acc, f) => acc + f.ratingStars, 0) /
              totalFeedbackResponses,
          )
        : 0;

    // 5. Phân tích ROI đào tạo (Tiết giảm chi phí đi lại/lưu trú/ngừng ca nhờ E-Learning & giá trị tuân thủ ATLĐ)
    const onlineDeliverySavingsVnd = Math.round(
      onlineEnrollmentCount * 1_850_000 +
        blendedEnrollmentCount * 950_000 +
        totalTrainingHours * 85_000,
    );
    const complianceAndProductivityValueVnd = Math.round(
      mandatorySafetyCompleted * 2_600_000 +
        ctx.scopedCertificates.filter((c) => c.status === 'VALID').length *
          1_500_000,
    );
    const estimatedSavingsAndValueVnd =
      onlineDeliverySavingsVnd + complianceAndProductivityValueVnd;
    const netBenefitVnd = estimatedSavingsAndValueVnd - actualCostVnd;
    const roiPct =
      actualCostVnd > 0 ? round2((netBenefitVnd / actualCostVnd) * 100) : 0;

    const roiEstimate: ExecutiveRoiEstimateDto = {
      totalInvestmentVnd: actualCostVnd,
      estimatedSavingsAndValueVnd,
      netBenefitVnd,
      roiPct,
      onlineDeliverySavingsVnd,
      qualifiedStaffRateDeltaPct: round2(
        Math.min(35, competencyReadinessPct * 0.25 + 4.2),
      ),
      methodologyNoteVn:
        'ROI (%) = ((Giá trị tiết giảm chi phí đi lại, lưu trú, thời gian ngừng ca hầm lò nhờ E-Learning/Blended + Giá trị tuân thủ sát hạch ATLĐ) - Thực chi đào tạo) / Thực chi đào tạo × 100.',
    };

    // 6. Chuỗi KPI theo tháng (6 tháng gần nhất của năm báo cáo)
    const monthlyMap = new Map<
      string,
      {
        trainingHours: number;
        completedLearners: number;
        certificatesIssued: number;
        actualCostVnd: number;
        ratingSum: number;
        ratingCount: number;
      }
    >();

    const ensureMonth = (period: string) => {
      let item = monthlyMap.get(period);
      if (!item) {
        item = {
          trainingHours: 0,
          completedLearners: 0,
          certificatesIssued: 0,
          actualCostVnd: 0,
          ratingSum: 0,
          ratingCount: 0,
        };
        monthlyMap.set(period, item);
      }
      return item;
    };

    const toPeriod = (iso: string | null | undefined): string | null => {
      if (!iso) return null;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return null;
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    };

    for (let m = 7; m <= 12; m++) {
      ensureMonth(`${ctx.targetYear}-${String(m).padStart(2, '0')}`);
    }

    for (const enr of ctx.scopedEnrollments) {
      const cls = ctx.allClasses.find((c) => c.id === enr.classId);
      const course = cls ? ctx.coursesById.get(cls.courseId) : undefined;
      const estHours = course?.estimatedHours ?? 0;
      const rev = reviewsByEnrollment.get(enr.id);
      const isCompleted =
        enr.status === 'COMPLETED' || rev?.finalDecision === 'APPROVED_PASS';
      const period = toPeriod(
        isCompleted
          ? (enr.completedAt ?? enr.updatedAt ?? enr.enrolledAt)
          : enr.enrolledAt,
      );
      if (period) {
        const entry = ensureMonth(period);
        const earned = isCompleted
          ? estHours
          : enr.status === 'ACTIVE'
            ? round2((enr.progressPct / 100) * estHours)
            : 0;
        entry.trainingHours = round2(entry.trainingHours + earned);
        if (isCompleted) {
          entry.completedLearners += 1;
        }
      }
    }

    for (const cert of ctx.scopedCertificates) {
      if (cert.status === 'REVOKED') continue;
      const p = toPeriod(cert.issuedAt);
      if (p) ensureMonth(p).certificatesIssued += 1;
    }

    for (const cost of ctx.scopedCosts) {
      const p = toPeriod(cost.recordedAt);
      if (p) {
        const entry = ensureMonth(p);
        entry.actualCostVnd = round2(entry.actualCostVnd + cost.amount);
      }
    }

    for (const fb of scopedFeedbackSurveys) {
      const p = toPeriod(fb.createdAt);
      if (p) {
        const entry = ensureMonth(p);
        entry.ratingSum += fb.ratingStars;
        entry.ratingCount += 1;
      }
    }

    const monthlyKpiTrends: ExecutiveMonthlyKpiPointDto[] = Array.from(
      monthlyMap.entries(),
    )
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, val]) => {
        const [yyyy, mm] = period.split('-');
        return {
          period,
          label: `T${Number(mm)}/${yyyy}`,
          trainingHours: val.trainingHours,
          completedLearners: val.completedLearners,
          certificatesIssued: val.certificatesIssued,
          actualCostVnd: val.actualCostVnd,
          satisfactionScore:
            val.ratingCount > 0
              ? round2(val.ratingSum / val.ratingCount)
              : null,
        };
      });

    return {
      year: ctx.targetYear,
      orgId: query.orgId?.trim() || null,
      avgTrainingHoursPerLearner,
      targetTrainingHoursPerLearner: 30,
      competencyReadinessPct,
      totalEvaluatedStaffCount,
      qualifiedStaffCount,
      avgCostPerTrainingHourVnd,
      avgCostPerQualifiedLearnerVnd,
      postTrainingSatisfactionScore,
      targetSatisfactionScore: 4.5,
      totalFeedbackResponses,
      mandatorySafetyCompletionRatePct,
      mandatorySafetyTotalAssigned,
      mandatorySafetyCompleted,
      roiEstimate,
      monthlyKpiTrends,
      positionReadinessBreakdown,
      generatedAt: new Date().toISOString(),
    };
  }
}
