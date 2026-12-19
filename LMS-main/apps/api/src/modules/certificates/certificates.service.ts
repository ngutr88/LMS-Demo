import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import {
  ApproveClassCompletionResponseDto,
  ApproveClassCompletionSchema,
  CertificateDto,
  CertificatePdfDownloadDto,
  CertificateSignatureMode,
  CertificateStatus,
  CertificateTemplateDto,
  ClassCompletionOverviewDto,
  ClassCompletionStatsDto,
  CompletionProposal,
  CompletionReviewItemDto,
  CreateCertificateTemplateSchema,
  DEFAULT_COMPLETION_THRESHOLDS,
  DEFAULT_COMPLETION_WEIGHTS,
  DEFAULT_SAFETY_CERT_VALIDITY_MONTHS,
  EvaluateClassCompletionSchema,
  ListCertificatesQuerySchema,
  PublicCertificateVerificationDto,
  RevokeCertificateSchema,
  UpdateCertificateTemplateSchema,
} from '@lms/shared-types';
import { z, ZodType, ZodTypeDef } from 'zod';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, PaginatedResult } from '../../common/request-context.util';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import { isSafetyCourse } from './is-safety-course';
import { GamificationService } from '../phase3/gamification.service';
import { ExamStoreService } from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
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
  StoredCertificateRecord,
  StoredCertificateSnapshotPayload,
  StoredCertificateTemplateRecord,
  StoredCompletionReviewRecord,
} from '../../storage/sprint5-store.service';
import { generateCertificatePdfFromRecord } from './certificate-pdf.util';

function normalizeVnSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function matchesSearchQuery(
  haystacks: Array<string | null | undefined>,
  rawQuery: string,
): boolean {
  const qLower = rawQuery.trim().toLowerCase();
  const qNorm = normalizeVnSearch(rawQuery);
  if (!qNorm) return true;
  for (const item of haystacks) {
    if (!item) continue;
    if (item.toLowerCase().includes(qLower) || normalizeVnSearch(item).includes(qNorm)) {
      return true;
    }
  }
  return false;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function addMonthsUtc(isoDate: string, months: number): string {
  const base = new Date(isoDate);
  const target = new Date(base.getTime());
  target.setUTCMonth(target.getUTCMonth() + months);
  return target.toISOString();
}

function computeGradeRankVn(weightedScore100: number): string {
  if (weightedScore100 >= 90) return 'Xuất sắc';
  if (weightedScore100 >= 80) return 'Giỏi';
  if (weightedScore100 >= 70) return 'Khá';
  if (weightedScore100 >= 50) return 'Đạt';
  return 'Chưa đạt';
}

export function maskEmployeeCode(code: string | null | undefined): string | null {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  const len = trimmed.length;
  if (len <= 2) {
    return `${trimmed[0]}*`;
  }
  if (len <= 4) {
    return `${trimmed[0]}${'*'.repeat(len - 2)}${trimmed[len - 1]}`;
  }
  if (len <= 7) {
    return `${trimmed.slice(0, 2)}${'*'.repeat(len - 3)}${trimmed.slice(-1)}`;
  }
  const prefixLen = Math.min(3, Math.floor(len / 3));
  const suffixLen = 2;
  const maskedCount = Math.max(2, len - prefixLen - suffixLen);
  return `${trimmed.slice(0, prefixLen)}${'*'.repeat(maskedCount)}${trimmed.slice(-suffixLen)}`;
}

export function computeCertificateVerificationSha256(params: {
  certCode: string;
  learnerId: string;
  employeeCode: string | null;
  courseCode: string;
  classCode: string;
  issuedAt: string;
  expiresAt: string | null;
}): string {
  const canonical = [
    params.certCode.trim().toUpperCase(),
    params.learnerId.trim(),
    (params.employeeCode ?? '').trim(),
    params.courseCode.trim().toUpperCase(),
    params.classCode.trim().toUpperCase(),
    params.issuedAt,
    params.expiresAt ?? 'PERMANENT',
  ].join('|');
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

interface ComputedEnrollmentEvaluation {
  contentPct: number;
  attendancePct: number;
  quizScore: number | null;
  finalExamScore: number | null;
  assignmentScore: number | null;
  finalWeightedScore: number;
  systemProposal: CompletionProposal;
  proposalReasons: string[];
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly sprint3Store: Sprint3StoreService,
    private readonly examStore: ExamStoreService,
    private readonly sprint5Store: Sprint5StoreService,
    private readonly auditLogService: AuditLogService,
    private readonly gamification: GamificationService,
  ) {}

  private parseWithZod<TSchema extends ZodType<unknown, ZodTypeDef, unknown>>(
    schema: TSchema,
    payload: unknown,
  ): z.output<TSchema> {
    const parsed = schema.safeParse(payload ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Dữ liệu đầu vào không hợp lệ.',
        {
          issues: parsed.error.issues.map((iss) => ({
            path: iss.path.join('.'),
            message: iss.message,
          })),
        },
      );
    }
    return parsed.data as z.output<TSchema>;
  }

  private resolvePublicWebUrl(): string {
    const raw = process.env.PUBLIC_WEB_URL || 'https://lms.vbs.edu.vn';
    return raw.trim().replace(/\/+$/, '');
  }

  private resolveDefaultSignatureMode(): CertificateSignatureMode {
    const driver = (process.env.CERT_SIGN_DRIVER || 'qr-seal').trim().toLowerCase();
    if (driver === 'pkcs11-hsm' || driver === 'pkcs11_hsm' || driver === 'remote-ca') {
      return 'PKCS11_HSM';
    }
    return 'QR_SEAL';
  }

  private isSafetyCourse(course: StoredCourseRecord): boolean {
    return isSafetyCourse(course, this.sprint2Store);
  }

  private async assertCanManageClassCompletion(
    cls: StoredClassRecord,
    scope: ScopeContext,
  ): Promise<void> {
    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/TKV/';
    await scope.assertCanAccessOrg(
      cls.hostOrgId,
      hostOrgPath,
      `Chặn xét hoàn thành / phê duyệt lớp '${cls.code}' ngoài phạm vi đơn vị quản lý`,
    );
  }

  private canViewCertificate(
    cert: StoredCertificateRecord,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (user.activeRole === 'HV' || scope.dataScope === 'S') {
      return cert.learnerId === user.userId;
    }
    if (scope.dataScope === 'A') {
      return true;
    }

    const learner = this.lmsStore.findUserRecordById(cert.learnerId);
    const learnerOrg = learner
      ? this.lmsStore.getOrganizationById(learner.orgId)
      : this.lmsStore.getOrganizationById(cert.snapshotPayload.orgId);
    if (learnerOrg && scope.canAccessOrg(learnerOrg.id, learnerOrg.materializedPath)) {
      return true;
    }

    const cls = this.sprint2Store.getClassById(cert.classId);
    if (cls) {
      const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
      if (hostOrg && scope.canAccessOrg(hostOrg.id, hostOrg.materializedPath)) {
        return true;
      }
    }

    return cert.learnerId === user.userId;
  }

  private async assertCanViewCertificate(
    cert: StoredCertificateRecord,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<void> {
    if (this.canViewCertificate(cert, user, scope)) {
      return;
    }

    const learner = this.lmsStore.findUserRecordById(cert.learnerId);
    const learnerOrg = learner
      ? this.lmsStore.getOrganizationById(learner.orgId)
      : this.lmsStore.getOrganizationById(cert.snapshotPayload.orgId);

    if (user.activeRole === 'HV' || scope.dataScope === 'S') {
      await scope.assertCanAccessUser(
        cert.learnerId,
        learnerOrg?.id ?? cert.snapshotPayload.orgId,
        learnerOrg?.materializedPath ?? '/TKV/',
        `Chặn Học viên truy cập chứng chỉ '${cert.certCode}' của người dùng khác (Anti-IDOR)`,
      );
    }

    await scope.assertCanAccessOrg(
      learnerOrg?.id ?? cert.snapshotPayload.orgId,
      learnerOrg?.materializedPath ?? '/TKV/',
      `Chặn truy cập chứng chỉ '${cert.certCode}' ngoài phạm vi đơn vị`,
    );
  }

  // ===========================================================================
  // ENGINE TÍNH ĐIỂM TRỌNG SỐ & ĐỀ XUẤT TỰ ĐỘNG PASS / REVIEW / FAIL
  // ===========================================================================

  private evaluateSingleEnrollment(
    cls: StoredClassRecord,
    course: StoredCourseRecord,
    enrollment: StoredClassEnrollmentRecord,
    existingReview?: StoredCompletionReviewRecord,
  ): ComputedEnrollmentEvaluation {
    const weights = cls.completionWeights ?? DEFAULT_COMPLETION_WEIGHTS;
    const thresholds = cls.completionThresholds ?? DEFAULT_COMPLETION_THRESHOLDS;

    // 1. Tiến độ học liệu (contentPct: 0..100)
    const chapters = this.sprint2Store.getCourseChaptersWithLessons(course.id);
    const allLessons = chapters.flatMap((ch) => ch.lessons);
    const mandatoryLessons = allLessons.filter((l) => l.isMandatory);
    const targetLessons = mandatoryLessons.length > 0 ? mandatoryLessons : allLessons;

    const progressRecords = this.sprint3Store.listLessonProgressByEnrollment(enrollment.id);
    const progressByLesson = new Map(progressRecords.map((p) => [p.lessonId, p]));

    let contentPct: number;
    if (targetLessons.length > 0 && progressRecords.length > 0) {
      const totalPct = targetLessons.reduce((sum, lesson) => {
        const p = progressByLesson.get(lesson.id);
        if (!p) return sum;
        if (p.status === 'COMPLETED') return sum + 100;
        return sum + Math.min(100, Math.max(0, p.completionPercent));
      }, 0);
      contentPct = round2(totalPct / targetLessons.length);
    } else if (progressRecords.length > 0) {
      const totalPct = progressRecords.reduce(
        (sum, p) => sum + (p.status === 'COMPLETED' ? 100 : p.completionPercent),
        0,
      );
      contentPct = round2(totalPct / progressRecords.length);
    } else {
      contentPct = round2(Math.min(100, Math.max(0, enrollment.progressPct)));
    }

    if (enrollment.status === 'COMPLETED' && contentPct < 100 && progressRecords.length === 0) {
      contentPct = 100;
    }

    // 2. Chuyên cần (attendancePct: 0..100)
    let attendancePct = 100;
    if (
      cls.deliveryMode !== 'ONLINE' &&
      (weights.attendance > 0 || (thresholds.minAttendancePct ?? 0) > 0)
    ) {
      if (existingReview && Number.isFinite(existingReview.attendancePct)) {
        attendancePct = round2(existingReview.attendancePct);
      } else {
        attendancePct = contentPct > 0 || enrollment.status === 'COMPLETED' ? 100 : 0;
      }
    }

    // 3. Điểm bài tập tự luận (assignmentScore: thang 10)
    const classAssignments = this.sprint3Store
      .listAssignments({ courseId: course.id })
      .filter((a) => !a.classId || a.classId === cls.id);

    const learnerSubmissions = this.sprint3Store
      .listSubmissionsByLearner(enrollment.learnerId)
      .filter(
        (sub) =>
          (sub.enrollmentId === enrollment.id ||
            classAssignments.some((a) => a.id === sub.assignmentId)) &&
          classAssignments.some((a) => a.id === sub.assignmentId),
      );

    let assignmentScore: number | null = null;
    let hasPendingAssignmentGrading = false;
    const gradedAssignmentScores10: number[] = [];

    for (const sub of learnerSubmissions) {
      if (sub.status === 'SUBMITTED') {
        hasPendingAssignmentGrading = true;
      } else if (sub.status === 'GRADED' && sub.score !== null) {
        const assignment = classAssignments.find((a) => a.id === sub.assignmentId);
        const maxScore = assignment && assignment.maxScore > 0 ? assignment.maxScore : 10;
        gradedAssignmentScores10.push(round2((sub.score / maxScore) * 10));
      }
    }
    if (gradedAssignmentScores10.length > 0) {
      assignmentScore = round2(
        gradedAssignmentScores10.reduce((a, b) => a + b, 0) / gradedAssignmentScores10.length,
      );
    }

    // 4. Điểm Quiz / SCORM (quizScore: thang 10)
    const scormScores10: number[] = [];
    for (const p of progressRecords) {
      if (p.scormScoreRaw !== null && p.scormScoreRaw !== undefined) {
        const normalized10 = p.scormScoreRaw > 10 ? p.scormScoreRaw / 10 : p.scormScoreRaw;
        scormScores10.push(round2(Math.min(10, Math.max(0, normalized10))));
      }
    }

    let quizScore: number | null = null;
    if (scormScores10.length > 0 && assignmentScore !== null) {
      const scormAvg = scormScores10.reduce((a, b) => a + b, 0) / scormScores10.length;
      quizScore = round2((scormAvg + assignmentScore) / 2);
    } else if (scormScores10.length > 0) {
      quizScore = round2(scormScores10.reduce((a, b) => a + b, 0) / scormScores10.length);
    } else if (assignmentScore !== null) {
      quizScore = assignmentScore;
    }

    const courseHasScormOrAssignment =
      classAssignments.length > 0 ||
      allLessons.some((l) =>
        l.materials.some((lm) => {
          const mat = this.sprint2Store.getMaterialById(lm.materialId);
          return mat?.materialType === 'SCORM_12' || mat?.materialType === 'SCORM_2004';
        }),
      );

    // 5. Điểm thi cuối khóa (finalExamScore: thang 10)
    const classSessions = this.examStore.listSessions({ classId: cls.id });
    const sessionIdSet = new Set(classSessions.map((s) => s.id));
    const learnerAttempts = this.examStore
      .listAttemptsByLearner(enrollment.learnerId)
      .filter((att) => sessionIdSet.has(att.sessionId) || att.enrollmentId === enrollment.id);

    let finalExamScore: number | null = null;
    let hasPendingExamEssayGrading = false;
    let hasSuspendedAttempt = false;
    let maxViolationOnBestAttempt = 0;

    for (const att of learnerAttempts) {
      if (att.status === 'SUSPENDED') {
        hasSuspendedAttempt = true;
        continue;
      }
      if (att.status === 'SUBMITTED' || att.status === 'AUTO_SUBMITTED') {
        if (att.requiresManualGrading || att.result?.requiresManualGrading) {
          hasPendingExamEssayGrading = true;
        }
        if (att.result) {
          const maxScore = att.result.maxScore > 0 ? att.result.maxScore : 10;
          const score10 = round2((att.result.score / maxScore) * 10);
          if (finalExamScore === null || score10 > finalExamScore) {
            finalExamScore = score10;
            maxViolationOnBestAttempt = att.violationCount;
          }
        }
      }
    }

    // 6. Điểm tổng kết trọng số (finalWeightedScore: thang 100)
    const effectiveQuizPct =
      quizScore !== null
        ? quizScore * 10
        : !courseHasScormOrAssignment && contentPct >= (thresholds.minContentPct ?? 0)
          ? 100
          : 0;
    const effectiveExamPct = finalExamScore !== null ? finalExamScore * 10 : 0;

    const finalWeightedScore = round2(
      (contentPct * weights.content +
        attendancePct * weights.attendance +
        effectiveQuizPct * weights.quiz +
        effectiveExamPct * weights.finalExam) /
        100,
    );

    // 7. Đối chiếu ngưỡng & sinh đề xuất PASS / REVIEW / FAIL kèm lý do Tiếng Việt
    const minContentPct = thresholds.minContentPct ?? 0;
    const minAttendancePct = weights.attendance > 0 ? (thresholds.minAttendancePct ?? 0) : 0;
    const minQuizScore = thresholds.minQuizScore ?? 0;
    const minFinalScore = weights.finalExam > 0 ? (thresholds.minFinalScore ?? 0) : 0;

    const contentOk = contentPct >= minContentPct;
    const contentNear = !contentOk && contentPct >= Math.max(0, minContentPct - 5);

    const attendanceOk = attendancePct >= minAttendancePct;
    const attendanceNear = !attendanceOk && attendancePct >= Math.max(0, minAttendancePct - 5);

    const quizRequired = minQuizScore > 0 && weights.quiz > 0;
    const quizOk = !quizRequired || (quizScore !== null && quizScore >= minQuizScore);
    const quizNear =
      quizRequired && !quizOk && quizScore !== null && quizScore >= Math.max(0, minQuizScore - 0.5);

    const examRequired = minFinalScore > 0 || weights.finalExam > 0;
    const examTaken = finalExamScore !== null;
    const examOk = !examRequired || (examTaken && (finalExamScore ?? 0) >= minFinalScore);
    const examNear =
      examRequired &&
      !examOk &&
      examTaken &&
      (finalExamScore ?? 0) >= Math.max(0, minFinalScore - 0.5);

    const reasons: string[] = [];
    let systemProposal: CompletionProposal;

    if (hasSuspendedAttempt && !examOk) {
      systemProposal = 'FAIL';
      reasons.push(
        'Lượt thi cuối khóa đã bị đình chỉ. Vui lòng đối chiếu lý do trong biên bản giám sát.',
      );
      if (!contentOk) {
        reasons.push(
          `Tiến độ học liệu đạt ${contentPct}% (chưa đạt ngưỡng tối thiểu ${minContentPct}%).`,
        );
      }
    } else if (
      (hasPendingExamEssayGrading || hasPendingAssignmentGrading) &&
      (contentOk || contentNear) &&
      (attendanceOk || attendanceNear)
    ) {
      systemProposal = 'REVIEW';
      if (hasPendingExamEssayGrading) {
        reasons.push(
          `Bài thi cuối khóa có câu tự luận đang chờ chấm/đối soát điểm cuối (điểm hiện tại ${
            finalExamScore !== null ? `${finalExamScore}/10` : 'chờ chấm'
          }, ngưỡng ${minFinalScore}/10).`,
        );
      }
      if (hasPendingAssignmentGrading) {
        reasons.push('Bài tập tự luận đã nộp đang chờ giảng viên chấm điểm.');
      }
      reasons.push('Đề xuất CBQL kiểm tra và xem xét phê duyệt kết quả xét hoàn thành.');
    } else if (contentOk && attendanceOk && quizOk && examOk) {
      if (maxViolationOnBestAttempt >= 2) {
        systemProposal = 'REVIEW';
        reasons.push(
          `Đạt các ngưỡng điểm & tiến độ (${finalWeightedScore}/100), nhưng lượt thi ghi nhận ${maxViolationOnBestAttempt} cảnh báo giám sát trình duyệt — đề xuất CBQL hậu kiểm trước khi cấp chứng chỉ.`,
        );
      } else {
        systemProposal = 'PASS';
        reasons.push(
          `Hoàn thành ${contentPct}% học liệu (đạt ngưỡng >= ${minContentPct}%).`,
        );
        if (minAttendancePct > 0) {
          reasons.push(
            `Tỷ lệ chuyên cần đạt ${attendancePct}% (đạt ngưỡng >= ${minAttendancePct}%).`,
          );
        }
        if (examRequired && finalExamScore !== null) {
          reasons.push(
            `Bài thi cuối khóa đạt ${finalExamScore}/10 (đạt ngưỡng >= ${minFinalScore}/10).`,
          );
        }
        reasons.push(
          `Điểm tổng kết trọng số đạt ${finalWeightedScore}/100 (${computeGradeRankVn(finalWeightedScore)}).`,
        );
      }
    } else if (
      (contentOk || contentNear) &&
      (attendanceOk || attendanceNear) &&
      (quizOk || quizNear) &&
      (examOk || examNear) &&
      (!examRequired || examTaken)
    ) {
      systemProposal = 'REVIEW';
      if (contentNear) {
        reasons.push(
          `Tiến độ học liệu đạt ${contentPct}% sát ngưỡng quy định (${minContentPct}%).`,
        );
      }
      if (attendanceNear) {
        reasons.push(
          `Tỷ lệ chuyên cần đạt ${attendancePct}% sát ngưỡng quy định (${minAttendancePct}%).`,
        );
      }
      if (examNear) {
        reasons.push(
          `Điểm thi cuối khóa đạt ${finalExamScore}/10 sát ngưỡng tối thiểu (${minFinalScore}/10).`,
        );
      }
      if (quizNear) {
        reasons.push(
          `Điểm kiểm tra đạt ${quizScore}/10 sát ngưỡng tối thiểu (${minQuizScore}/10).`,
        );
      }
      reasons.push('Kết quả sát ngưỡng tiêu chí — đề xuất CBQL xem xét quyết định.');
    } else {
      systemProposal = 'FAIL';
      if (!contentOk) {
        reasons.push(
          `Tiến độ học liệu đạt ${contentPct}% (chưa đạt ngưỡng tối thiểu ${minContentPct}%).`,
        );
      }
      if (!attendanceOk) {
        reasons.push(
          `Tỷ lệ chuyên cần đạt ${attendancePct}% (chưa đạt ngưỡng tối thiểu ${minAttendancePct}%).`,
        );
      }
      if (!quizOk) {
        reasons.push(
          quizScore === null
            ? `Chưa hoàn thành bài kiểm tra / bài tập quá trình (ngưỡng tối thiểu ${minQuizScore}/10).`
            : `Điểm kiểm tra đạt ${quizScore}/10 (chưa đạt ngưỡng tối thiểu ${minQuizScore}/10).`,
        );
      }
      if (!examOk) {
        reasons.push(
          !examTaken
            ? `Chưa tham dự hoặc chưa nộp bài thi sát hạch cuối khóa (ngưỡng tối thiểu ${minFinalScore}/10).`
            : `Điểm thi cuối khóa đạt ${finalExamScore}/10 (chưa đạt ngưỡng tối thiểu ${minFinalScore}/10).`,
        );
      }
    }

    return {
      contentPct,
      attendancePct,
      quizScore,
      finalExamScore,
      assignmentScore,
      finalWeightedScore,
      systemProposal,
      proposalReasons: reasons,
    };
  }

  // ===========================================================================
  // MAPPING HELPERS -> DTOs
  // ===========================================================================

  private toTemplateDto(record: StoredCertificateTemplateRecord): CertificateTemplateDto {
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      description: record.description,
      titleText: record.titleText,
      issuerName: record.issuerName,
      signerName: record.signerName,
      signerTitle: record.signerTitle,
      layoutHtml: record.layoutHtml,
      backgroundKey: record.backgroundKey,
      accentColor: record.accentColor,
      dynamicFields: [...record.dynamicFields],
      defaultValidityMonths: record.defaultValidityMonths,
      signatureMode: record.signatureMode,
      isDefault: record.isDefault,
      isActive: record.isActive,
      issuedCount: this.sprint5Store.countCertificatesByTemplateId(record.id),
      createdBy: record.createdBy,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private toCertificateDto(
    record: StoredCertificateRecord,
    nowMs = Date.now(),
  ): CertificateDto {
    const effectiveStatus = this.sprint5Store.resolveEffectiveCertificateStatus(record, nowMs);
    const issuedByUser = record.issuedBy
      ? this.lmsStore.findUserRecordById(record.issuedBy)
      : undefined;
    const revokedByUser = record.revokedBy
      ? this.lmsStore.findUserRecordById(record.revokedBy)
      : undefined;
    const snap = record.snapshotPayload;

    return {
      id: record.id,
      certCode: record.certCode,
      enrollmentId: record.enrollmentId,
      completionReviewId: record.completionReviewId,
      learnerId: record.learnerId,
      courseId: record.courseId,
      classId: record.classId,
      templateId: record.templateId,
      issuedAt: record.issuedAt,
      expiresAt: record.expiresAt,
      validityMonths: record.validityMonths,
      isExpiringSoon: this.sprint5Store.isCertificateExpiringSoon(record, nowMs),
      status: effectiveStatus,
      signatureMode: record.signatureMode,
      pdfStorageKey: record.pdfStorageKey,
      verificationHash: record.verificationHash,
      qrVerifyUrl: record.qrVerifyUrl,
      snapshot: {
        holderFullName: snap.holderFullName,
        holderEmployeeCode: snap.holderEmployeeCode,
        orgId: snap.orgId,
        orgCode: snap.orgCode ?? null,
        orgName: snap.orgName,
        positionName: snap.positionName ?? null,
        courseId: snap.courseId,
        courseCode: snap.courseCode,
        courseTitle: snap.courseTitle,
        programCategory: snap.programCategory ?? null,
        estimatedHours: snap.estimatedHours,
        classId: snap.classId,
        classCode: snap.classCode,
        className: snap.className,
        finalWeightedScore: snap.finalWeightedScore ?? null,
        finalExamScore: snap.finalExamScore ?? null,
        templateName: snap.templateName,
        titleText: snap.titleText,
        issuerName: snap.issuerName,
        signerName: snap.signerName,
        signerTitle: snap.signerTitle,
      },
      issuedBy: record.issuedBy,
      issuedByName: issuedByUser?.fullName ?? null,
      revokedBy: record.revokedBy,
      revokedByName: revokedByUser?.fullName ?? null,
      revokedReason: record.revokedReason,
      revokedAt: record.revokedAt,
    };
  }

  private toCompletionReviewItemDto(
    review: StoredCompletionReviewRecord,
    cls: StoredClassRecord,
    enrollment: StoredClassEnrollmentRecord | undefined,
    learner: StoredUserRecord | undefined,
  ): CompletionReviewItemDto {
    const org = learner ? this.lmsStore.getOrganizationById(learner.orgId) : undefined;
    const pos =
      learner?.positionId ? this.lmsStore.getPositionById(learner.positionId) : undefined;
    const reviewer = review.reviewedBy
      ? this.lmsStore.findUserRecordById(review.reviewedBy)
      : undefined;
    const cert = this.sprint5Store.getCertificateByEnrollment(review.enrollmentId);

    return {
      id: review.id,
      classId: review.classId,
      enrollmentId: review.enrollmentId,
      learnerId: review.learnerId,
      learnerUsername: learner?.username,
      learnerFullName: learner?.fullName ?? 'Học viên',
      learnerEmployeeCode: learner?.employeeCode ?? null,
      orgId: org?.id ?? learner?.orgId ?? cls.hostOrgId,
      orgCode: org?.code ?? null,
      orgName: org?.name ?? 'Tập đoàn TKV',
      positionName: pos?.name ?? null,
      enrollmentStatus: enrollment?.status,
      contentPct: review.contentPct,
      attendancePct: review.attendancePct,
      quizScore: review.quizScore,
      finalExamScore: review.finalExamScore,
      assignmentScore: review.assignmentScore,
      finalWeightedScore: review.finalWeightedScore,
      weights: { ...cls.completionWeights },
      thresholds: { ...cls.completionThresholds },
      systemProposal: review.systemProposal,
      proposalReasons:
        review.proposalReasons.length > 0
          ? [...review.proposalReasons]
          : review.note
            ? [review.note]
            : [],
      finalDecision: review.finalDecision,
      reviewedBy: review.reviewedBy,
      reviewedByName: reviewer?.fullName ?? null,
      reviewedAt: review.reviewedAt,
      note: review.note,
      certificateId: cert?.id ?? null,
      certCode: cert?.certCode ?? null,
      certificateStatus: cert ? cert.status : null,
      evaluatedAt: review.updatedAt,
      updatedAt: review.updatedAt,
    };
  }

  private resolveRecommendedTemplateForCourse(
    course: StoredCourseRecord,
  ): StoredCertificateTemplateRecord | undefined {
    const activeTemplates = this.sprint5Store.listCertificateTemplates({ activeOnly: true });
    if (activeTemplates.length === 0) {
      return this.sprint5Store.getDefaultCertificateTemplate();
    }
    if (!this.isSafetyCourse(course) && course.certValidityMonths === null) {
      const permanentTpl = activeTemplates.find((t) => t.defaultValidityMonths === null);
      if (permanentTpl) return permanentTpl;
    }
    return this.sprint5Store.getDefaultCertificateTemplate() ?? activeTemplates[0];
  }

  private async buildClassCompletionOverviewInternal(
    cls: StoredClassRecord,
    course: StoredCourseRecord,
  ): Promise<ClassCompletionOverviewDto> {
    const allClassEnrollments = this.sprint2Store.listEnrollmentsByClass(cls.id);
    const eligibleEnrollments = allClassEnrollments.filter(
      (e) =>
        e.status === 'ACTIVE' ||
        e.status === 'COMPLETED' ||
        Boolean(this.sprint5Store.getCompletionReviewByEnrollment(e.id)),
    );

    // Tự động khởi tạo bản đối chiếu cho các ghi danh ACTIVE/COMPLETED chưa có hồ sơ xét HT
    for (const enrollment of eligibleEnrollments) {
      const existing = this.sprint5Store.getCompletionReviewByEnrollment(enrollment.id);
      if (!existing) {
        const computed = this.evaluateSingleEnrollment(cls, course, enrollment);
        await this.sprint5Store.upsertCompletionReviewEvaluation({
          enrollmentId: enrollment.id,
          classId: cls.id,
          learnerId: enrollment.learnerId,
          ...computed,
        });
      }
    }

    const reviews = this.sprint5Store.listCompletionReviewsByClass(cls.id);
    const enrollmentMap = new Map(allClassEnrollments.map((e) => [e.id, e]));

    const items: CompletionReviewItemDto[] = reviews.map((rev) => {
      const enrollment = enrollmentMap.get(rev.enrollmentId);
      const learner = this.lmsStore.findUserRecordById(rev.learnerId);
      return this.toCompletionReviewItemDto(rev, cls, enrollment, learner);
    });

    items.sort((a, b) => a.learnerFullName.localeCompare(b.learnerFullName, 'vi'));

    const stats: ClassCompletionStatsDto = {
      totalEnrolled: items.length,
      proposedPassCount: items.filter((i) => i.systemProposal === 'PASS').length,
      proposedFailCount: items.filter((i) => i.systemProposal === 'FAIL').length,
      proposedReviewCount: items.filter((i) => i.systemProposal === 'REVIEW').length,
      pendingDecisionCount: items.filter((i) => i.finalDecision === 'PENDING').length,
      approvedPassCount: items.filter((i) => i.finalDecision === 'APPROVED_PASS').length,
      approvedFailCount: items.filter((i) => i.finalDecision === 'APPROVED_FAIL').length,
      certificatesIssuedCount: items.filter((i) => Boolean(i.certificateId)).length,
    };

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const instructor = cls.instructorId
      ? this.lmsStore.findUserRecordById(cls.instructorId)
      : undefined;
    const defaultTpl = this.resolveRecommendedTemplateForCourse(course);

    let lastEvaluatedAt: string | null = null;
    for (const rev of reviews) {
      if (!lastEvaluatedAt || rev.updatedAt > lastEvaluatedAt) {
        lastEvaluatedAt = rev.updatedAt;
      }
    }

    const effectiveCertValidityMonths =
      course.certValidityMonths !== null
        ? course.certValidityMonths
        : this.isSafetyCourse(course)
          ? DEFAULT_SAFETY_CERT_VALIDITY_MONTHS
          : (defaultTpl?.defaultValidityMonths ?? null);

    return {
      classId: cls.id,
      classCode: cls.code,
      className: cls.name,
      classStatus: cls.status,
      deliveryMode: cls.deliveryMode,
      courseId: course.id,
      courseCode: course.code,
      courseTitle: course.title,
      hasCertificate: course.hasCertificate,
      certValidityMonths: effectiveCertValidityMonths,
      hostOrgId: cls.hostOrgId,
      hostOrgName: hostOrg?.name ?? 'Trường Quản trị Kinh doanh - Vinacomin (VBS)',
      instructorName: instructor?.fullName ?? null,
      startDate: cls.startDate,
      endDate: cls.endDate,
      weights: { ...cls.completionWeights },
      thresholds: { ...cls.completionThresholds },
      stats,
      defaultTemplateId: defaultTpl?.id ?? null,
      lastEvaluatedAt,
      items,
    };
  }

  // ===========================================================================
  // 1. ENDPOINTS XÉT HOÀN THÀNH & PHÊ DUYỆT CẤP CHỨNG CHỈ (/classes/:id/completion)
  // ===========================================================================

  public async getClassCompletionOverview(
    classId: string,
    _user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ClassCompletionOverviewDto> {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    await this.assertCanManageClassCompletion(cls, scope);

    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    return this.buildClassCompletionOverviewInternal(cls, course);
  }

  public async evaluateClassCompletion(
    classId: string,
    rawBody: unknown,
    _user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ClassCompletionOverviewDto> {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    await this.assertCanManageClassCompletion(cls, scope);

    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    const dto = this.parseWithZod(EvaluateClassCompletionSchema, rawBody);
    const allClassEnrollments = this.sprint2Store.listEnrollmentsByClass(cls.id);
    const filterIdSet =
      dto.enrollmentIds && dto.enrollmentIds.length > 0 ? new Set(dto.enrollmentIds) : null;

    if (filterIdSet) {
      for (const requestedId of filterIdSet) {
        const found = allClassEnrollments.find((e) => e.id === requestedId);
        if (!found) {
          throw new AppException(
            'COMPLETION_REVIEW_NOT_FOUND',
            `Hồ sơ ghi danh '${requestedId}' không thuộc lớp học '${cls.code}'.`,
          );
        }
      }
    }

    const targetEnrollments = allClassEnrollments.filter((e) => {
      if (filterIdSet) return filterIdSet.has(e.id);
      return (
        e.status === 'ACTIVE' ||
        e.status === 'COMPLETED' ||
        Boolean(this.sprint5Store.getCompletionReviewByEnrollment(e.id))
      );
    });

    for (const enrollment of targetEnrollments) {
      const existing = this.sprint5Store.getCompletionReviewByEnrollment(enrollment.id);
      if (existing && existing.finalDecision !== 'PENDING' && !dto.recalculateApproved) {
        continue;
      }

      const computed = this.evaluateSingleEnrollment(cls, course, enrollment, existing);
      await this.sprint5Store.upsertCompletionReviewEvaluation({
        enrollmentId: enrollment.id,
        classId: cls.id,
        learnerId: enrollment.learnerId,
        ...computed,
        resetDecisionToPending: Boolean(dto.recalculateApproved && existing?.finalDecision !== 'PENDING'),
        note: computed.proposalReasons.join(' '),
      });
    }

    return this.buildClassCompletionOverviewInternal(cls, course);
  }

  public async approveClassCompletion(
    classId: string,
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<ApproveClassCompletionResponseDto> {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    await this.assertCanManageClassCompletion(cls, scope);

    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    const dto = this.parseWithZod(ApproveClassCompletionSchema, rawBody);

    // Xác định mẫu chứng chỉ áp dụng
    let selectedTemplate: StoredCertificateTemplateRecord | undefined;
    if (dto.templateId) {
      selectedTemplate = this.sprint5Store.getCertificateTemplateById(dto.templateId);
      if (!selectedTemplate) {
        throw new AppException('CERTIFICATE_TEMPLATE_NOT_FOUND');
      }
    } else {
      selectedTemplate = this.resolveRecommendedTemplateForCourse(course);
    }

    const shouldIssueCertificates =
      dto.issueCertificates !== false && course.hasCertificate !== false;
    if (shouldIssueCertificates && !selectedTemplate) {
      throw new AppException(
        'CERTIFICATE_TEMPLATE_NOT_FOUND',
        'Hệ thống chưa có mẫu chứng chỉ đang hoạt động để phát hành.',
      );
    }

    // Kiểm tra toàn bộ enrollmentId hợp lệ & thuộc đúng lớp học (chống IDOR chéo lớp / chéo đơn vị)
    const classEnrollments = this.sprint2Store.listEnrollmentsByClass(cls.id);
    const enrollmentMap = new Map(classEnrollments.map((e) => [e.id, e]));

    for (const item of dto.decisions) {
      if (!enrollmentMap.has(item.enrollmentId)) {
        const foreignEnrollment = this.sprint2Store.getEnrollmentById(item.enrollmentId);
        if (foreignEnrollment) {
          const foreignClass = this.sprint2Store.getClassById(foreignEnrollment.classId);
          if (foreignClass) {
            const foreignHostOrg = this.lmsStore.getOrganizationById(foreignClass.hostOrgId);
            await scope.assertCanAccessOrg(
              foreignClass.hostOrgId,
              foreignHostOrg?.materializedPath ?? '/TKV/',
              `Chặn phê duyệt hồ sơ ghi danh chéo lớp / chéo đơn vị TKV (Anti-IDOR)`,
            );
          }
        }
        throw new AppException(
          'COMPLETION_REVIEW_NOT_FOUND',
          `Hồ sơ ghi danh '${item.enrollmentId}' không thuộc lớp học '${cls.code}'.`,
        );
      }
    }

    const nowIso = new Date().toISOString();
    const currentYear = new Date(nowIso).getUTCFullYear();
    const program = course.programId
      ? this.sprint2Store.getProgramById(course.programId)
      : undefined;

    let approvedPassCount = 0;
    let approvedFailCount = 0;
    const issuedCertificates: CertificateDto[] = [];

    for (const item of dto.decisions) {
      const enrollment = enrollmentMap.get(item.enrollmentId)!;
      let review = this.sprint5Store.getCompletionReviewByEnrollment(enrollment.id);
      if (!review) {
        const computed = this.evaluateSingleEnrollment(cls, course, enrollment);
        review = await this.sprint5Store.upsertCompletionReviewEvaluation({
          enrollmentId: enrollment.id,
          classId: cls.id,
          learnerId: enrollment.learnerId,
          ...computed,
        });
      }

      review = await this.sprint5Store.recordCompletionApprovalDecision({
        enrollmentId: enrollment.id,
        decision: item.decision,
        reviewedBy: user.userId,
        reviewedAt: nowIso,
        note: item.note !== undefined ? item.note : review.note,
      });

      const learner = this.lmsStore.findUserRecordById(enrollment.learnerId);
      const learnerOrg = learner ? this.lmsStore.getOrganizationById(learner.orgId) : undefined;
      const parentOrg = learnerOrg?.parentId
        ? this.lmsStore.getOrganizationById(learnerOrg.parentId)
        : undefined;
      const position = learner?.positionId
        ? this.lmsStore.getPositionById(learner.positionId)
        : undefined;

      if (item.decision === 'APPROVED_FAIL') {
        approvedFailCount += 1;
        if (learner) {
          await this.sprint5Store.createNotification({
            recipientId: learner.id,
            category: 'CERTIFICATE',
            type: 'COMPLETION_APPROVED',
            title: `Kết quả xét hoàn thành lớp ${cls.code}: Chưa đạt`,
            body:
              item.note?.trim() ||
              `Hồ sơ xét hoàn thành khóa "${course.title}" (${cls.code}) của bạn chưa đủ điều kiện phê duyệt Đạt. Vui lòng hoàn thiện nội dung học tập hoặc liên hệ CBQL Đào tạo.`,
            actionUrl: `/my-classes/${cls.id}`,
            metadata: {
              classId: cls.id,
              classCode: cls.code,
              enrollmentId: enrollment.id,
              decision: 'APPROVED_FAIL',
            },
          });
        }
        continue;
      }

      // APPROVED_PASS
      approvedPassCount += 1;
      await this.sprint2Store.updateEnrollment(enrollment.id, {
        status: 'COMPLETED',
        progressPct: Math.max(enrollment.progressPct, Math.round(review.contentPct)),
        completedAt: enrollment.completedAt ?? nowIso,
      });
      await this.gamification.achievementSaved(enrollment.learnerId, 'COURSES_COMPLETED');

      if (!shouldIssueCertificates || !selectedTemplate) {
        if (learner) {
          await this.sprint5Store.createNotification({
            recipientId: learner.id,
            category: 'CERTIFICATE',
            type: 'COMPLETION_APPROVED',
            title: `Đã phê duyệt hoàn thành khóa học ${course.title} (${cls.code})`,
            body: `Chúc mừng bạn đã được phê duyệt hoàn thành lớp ${cls.code} với điểm tổng kết ${review.finalWeightedScore}/100.`,
            actionUrl: `/my-classes/${cls.id}`,
            metadata: {
              classId: cls.id,
              classCode: cls.code,
              enrollmentId: enrollment.id,
              decision: 'APPROVED_PASS',
              finalWeightedScore: review.finalWeightedScore,
            },
          });
        }
        continue;
      }

      // Nếu học viên đã được cấp chứng chỉ cho enrollment này trước đó và chưa thu hồi -> giữ nguyên
      const existingCert = this.sprint5Store.getCertificateByEnrollment(enrollment.id);
      if (existingCert) {
        issuedCertificates.push(this.toCertificateDto(existingCert));
        continue;
      }

      // Xác định thời hạn hiệu lực chứng chỉ (mặc định 24 tháng cho ATLĐ; mẫu Vô thời hạn áp dụng cho khóa Quản trị khi chọn tường minh)
      let validityMonths: number | null;
      if (this.isSafetyCourse(course)) {
        validityMonths =
          (typeof course.certValidityMonths === 'number' && course.certValidityMonths > 0
            ? course.certValidityMonths
            : null) ??
          selectedTemplate.defaultValidityMonths ??
          DEFAULT_SAFETY_CERT_VALIDITY_MONTHS;
      } else if (dto.templateId) {
        validityMonths = selectedTemplate.defaultValidityMonths;
      } else {
        validityMonths =
          course.certValidityMonths ?? selectedTemplate.defaultValidityMonths ?? null;
      }

      const expiresAt =
        validityMonths && validityMonths > 0 ? addMonthsUtc(nowIso, validityMonths) : null;

      const serial = await this.sprint5Store.allocateNextCertificateSerial(currentYear);
      const qrVerifyUrl = `${this.resolvePublicWebUrl()}/xac-thuc/${serial.certCode}`;
      const signatureMode = selectedTemplate.signatureMode ?? this.resolveDefaultSignatureMode();

      const verificationHash = computeCertificateVerificationSha256({
        certCode: serial.certCode,
        learnerId: enrollment.learnerId,
        employeeCode: learner?.employeeCode ?? null,
        courseCode: course.code,
        classCode: cls.code,
        issuedAt: nowIso,
        expiresAt,
      });

      const snapshotPayload: StoredCertificateSnapshotPayload = {
        certCode: serial.certCode,
        holderFullName: learner?.fullName ?? 'Học viên VBS',
        holderEmployeeCode: learner?.employeeCode ?? null,
        holderEmployeeCodeMasked: maskEmployeeCode(learner?.employeeCode ?? null),
        positionName: position?.name ?? null,
        orgId: learnerOrg?.id ?? learner?.orgId ?? cls.hostOrgId,
        orgCode: learnerOrg?.code ?? null,
        orgName: learnerOrg?.name ?? 'Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam',
        parentOrgCode: parentOrg?.code ?? null,
        parentOrgName: parentOrg?.name ?? null,
        programCode: program?.code ?? null,
        programName: program?.name ?? null,
        programCategory: program?.category ?? null,
        courseId: course.id,
        courseCode: course.code,
        courseTitle: course.title,
        estimatedHours: course.estimatedHours,
        classId: cls.id,
        classCode: cls.code,
        className: cls.name,
        finalWeightedScore: review.finalWeightedScore,
        finalExamScore: review.finalExamScore,
        gradeRank: computeGradeRankVn(review.finalWeightedScore),
        validityMonths,
        issuedAt: nowIso,
        expiresAt,
        templateCode: selectedTemplate.code,
        templateName: selectedTemplate.name,
        titleText: selectedTemplate.titleText,
        issuerName: selectedTemplate.issuerName,
        signerName: selectedTemplate.signerName,
        signerTitle: selectedTemplate.signerTitle,
        issuerOrganization: selectedTemplate.issuerName,
      };

      const createdCert = await this.sprint5Store.createCertificate({
        certCode: serial.certCode,
        serialYear: serial.serialYear,
        serialNumber: serial.serialNumber,
        enrollmentId: enrollment.id,
        completionReviewId: review.id,
        learnerId: enrollment.learnerId,
        courseId: course.id,
        classId: cls.id,
        templateId: selectedTemplate.id,
        issuedAt: nowIso,
        expiresAt,
        validityMonths,
        pdfStorageKey: `certificates/${serial.serialYear}/${serial.certCode}.pdf`,
        verificationHash,
        signatureMode,
        qrVerifyUrl,
        snapshotPayload,
        issuedBy: user.userId,
      });

      issuedCertificates.push(this.toCertificateDto(createdCert));
      if (this.isSafetyCourse(course)) {
        await this.gamification.achievementSaved(enrollment.learnerId, 'SAFETY_CHAMPION');
      }

      if (learner) {
        const validityText = validityMonths
          ? `hiệu lực ${validityMonths} tháng`
          : 'hiệu lực vô thời hạn';
        await this.sprint5Store.createNotification({
          recipientId: learner.id,
          category: 'CERTIFICATE',
          type: 'CERT_ISSUED',
          title: `Đã cấp chứng chỉ điện tử mã ${createdCert.certCode}`,
          body: `Chúc mừng bạn đã hoàn thành khóa học "${course.title}" (lớp ${cls.code}, điểm tổng kết ${review.finalWeightedScore}/100) và được cấp chứng chỉ điện tử ${createdCert.certCode} (${validityText}). Bạn có thể tải tệp PDF kèm mã QR xác thực ngay trên hệ thống.`,
          actionUrl: '/certificates',
          metadata: {
            certificateId: createdCert.id,
            certCode: createdCert.certCode,
            classId: cls.id,
            classCode: cls.code,
            courseCode: course.code,
            validityMonths,
            verificationHash: createdCert.verificationHash,
          },
        });
      }
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CERTIFICATE',
      action: 'APPROVE',
      targetType: 'CLASS_COMPLETION',
      targetId: cls.id,
      targetLabel: `Phê duyệt xét hoàn thành lớp ${cls.code} (Đạt: ${approvedPassCount}, Chưa đạt: ${approvedFailCount}, Cấp chứng chỉ: ${issuedCertificates.length})`,
      changesDiff: {
        summary: `CBQL/AD phê duyệt kết quả xét hoàn thành lớp ${cls.code}.`,
        after: {
          classId: cls.id,
          classCode: cls.code,
          approvedPassCount,
          approvedFailCount,
          issuedCertCodes: issuedCertificates.map((c) => c.certCode),
        },
      },
      outcome: 'SUCCESS',
    });

    const overview = await this.buildClassCompletionOverviewInternal(cls, course);

    return {
      classId: cls.id,
      approvedPassCount,
      approvedFailCount,
      issuedCertificatesCount: issuedCertificates.length,
      issuedCertificates,
      overview,
    };
  }

  // ===========================================================================
  // 2. QUẢN LÝ MẪU CHỨNG CHỈ (/certificates/templates)
  // ===========================================================================

  public listCertificateTemplates(): CertificateTemplateDto[] {
    return this.sprint5Store
      .listCertificateTemplates()
      .map((tpl) => this.toTemplateDto(tpl));
  }

  public async createCertificateTemplate(
    rawBody: unknown,
    user: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<CertificateTemplateDto> {
    const dto = this.parseWithZod(CreateCertificateTemplateSchema, rawBody);
    const created = await this.sprint5Store.createCertificateTemplate({
      ...dto,
      createdBy: user.userId,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CERTIFICATE',
      action: 'CREATE',
      targetType: 'CERTIFICATE_TEMPLATE',
      targetId: created.id,
      targetLabel: `Tạo mẫu phôi chứng chỉ mới '${created.code}' — ${created.name}`,
      changesDiff: {
        after: {
          code: created.code,
          name: created.name,
          defaultValidityMonths: created.defaultValidityMonths,
          signatureMode: created.signatureMode,
          isDefault: created.isDefault,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.toTemplateDto(created);
  }

  public async updateCertificateTemplate(
    id: string,
    rawBody: unknown,
    auditActor: AuditActorContext,
  ): Promise<CertificateTemplateDto> {
    const before = this.sprint5Store.getCertificateTemplateById(id);
    if (!before) {
      throw new AppException('CERTIFICATE_TEMPLATE_NOT_FOUND');
    }

    const dto = this.parseWithZod(UpdateCertificateTemplateSchema, rawBody);
    const updated = await this.sprint5Store.updateCertificateTemplate(id, dto);

    await this.auditLogService.append({
      ...auditActor,
      category: 'CERTIFICATE',
      action: 'UPDATE',
      targetType: 'CERTIFICATE_TEMPLATE',
      targetId: updated.id,
      targetLabel: `Cập nhật mẫu phôi chứng chỉ '${updated.code}'`,
      changesDiff: {
        before: {
          name: before.name,
          defaultValidityMonths: before.defaultValidityMonths,
          isDefault: before.isDefault,
          isActive: before.isActive,
        },
        after: {
          name: updated.name,
          defaultValidityMonths: updated.defaultValidityMonths,
          isDefault: updated.isDefault,
          isActive: updated.isActive,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.toTemplateDto(updated);
  }

  // ===========================================================================
  // 3. QUẢN LÝ CHỨNG CHỈ, TẢI PDF, THU HỒI & XÁC THỰC QR CÔNG KHAI (/certificates)
  // ===========================================================================

  public async listCertificates(
    rawQuery: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<PaginatedResult<CertificateDto>> {
    const query = this.parseWithZod(ListCertificatesQuerySchema, rawQuery);
    const nowMs = Date.now();

    if (query.orgId && user.activeRole !== 'HV' && scope.dataScope !== 'A') {
      const targetOrg = this.lmsStore.getOrganizationById(query.orgId);
      if (targetOrg) {
        await scope.assertCanAccessOrg(
          targetOrg.id,
          targetOrg.materializedPath,
          `Chặn lọc danh sách chứng chỉ đơn vị ngoài phạm vi DataScope (Anti-IDOR)`,
        );
      }
    }

    const rawRecords = this.sprint5Store.listCertificates(
      {
        status: query.status,
        expiringSoon: query.expiringSoon,
        courseId: query.courseId,
        classId: query.classId,
        learnerId:
          user.activeRole === 'HV' || scope.dataScope === 'S'
            ? user.userId
            : query.learnerId,
      },
      nowMs,
    );

    const searchKeyword = (query.search || query.q || '').trim();
    const targetOrgFilter = query.orgId ? this.lmsStore.getOrganizationById(query.orgId) : undefined;

    const visibleRecords = rawRecords
      .filter((cert) => this.canViewCertificate(cert, user, scope))
      .filter((cert) => {
        if (!query.orgId) return true;
        if (cert.snapshotPayload.orgId === query.orgId) return true;
        if (targetOrgFilter) {
          const certOrg = this.lmsStore.getOrganizationById(cert.snapshotPayload.orgId);
          if (
            certOrg &&
            certOrg.materializedPath.startsWith(targetOrgFilter.materializedPath)
          ) {
            return true;
          }
        }
        return false;
      })
      .filter((cert) => {
        if (!searchKeyword) return true;
        const snap = cert.snapshotPayload;
        return matchesSearchQuery(
          [
            cert.certCode,
            snap.holderFullName,
            snap.holderEmployeeCode,
            snap.orgName,
            snap.courseCode,
            snap.courseTitle,
            snap.classCode,
          ],
          searchKeyword,
        );
      });

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const total = visibleRecords.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const pagedDtos = visibleRecords
      .slice(start, start + limit)
      .map((cert) => this.toCertificateDto(cert, nowMs));

    return paginated(pagedDtos, {
      page,
      limit,
      totalItems: total,
      totalPages,
    });
  }

  public async getCertificateDetail(
    id: string,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<CertificateDto> {
    const cert =
      this.sprint5Store.getCertificateById(id) ??
      this.sprint5Store.getCertificateByCode(id);
    if (!cert) {
      throw new AppException('CERTIFICATE_NOT_FOUND');
    }

    await this.assertCanViewCertificate(cert, user, scope);
    return this.toCertificateDto(cert);
  }

  public async downloadCertificatePdf(
    id: string,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<CertificatePdfDownloadDto> {
    const cert =
      this.sprint5Store.getCertificateById(id) ??
      this.sprint5Store.getCertificateByCode(id);
    if (!cert) {
      throw new AppException('CERTIFICATE_NOT_FOUND');
    }

    await this.assertCanViewCertificate(cert, user, scope);

    if (cert.status === 'REVOKED') {
      throw new AppException('CERTIFICATE_REVOKED_DOWNLOAD_BLOCKED');
    }

    const template = this.sprint5Store.getCertificateTemplateById(cert.templateId);
    const pdfBuffer = generateCertificatePdfFromRecord(cert, template?.accentColor);

    return {
      certCode: cert.certCode,
      fileName: `${cert.certCode}.pdf`,
      mimeType: 'application/pdf',
      pdfBase64: pdfBuffer.toString('base64'),
      sizeBytes: pdfBuffer.byteLength,
      verificationHash: cert.verificationHash,
      qrVerifyUrl: cert.qrVerifyUrl,
    };
  }

  public async revokeCertificate(
    id: string,
    rawBody: unknown,
    user: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<CertificateDto> {
    const cert =
      this.sprint5Store.getCertificateById(id) ??
      this.sprint5Store.getCertificateByCode(id);
    if (!cert) {
      throw new AppException('CERTIFICATE_NOT_FOUND');
    }

    // Kiểm tra DataScope chống IDOR chéo đơn vị TKV trước khi thu hồi
    const cls = this.sprint2Store.getClassById(cert.classId);
    if (cls) {
      const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrg?.materializedPath ?? '/TKV/',
        `Chặn thu hồi chứng chỉ '${cert.certCode}' thuộc lớp '${cls.code}' ngoài phạm vi đơn vị quản lý`,
      );
    } else {
      const learnerOrg = this.lmsStore.getOrganizationById(cert.snapshotPayload.orgId);
      await scope.assertCanAccessOrg(
        cert.snapshotPayload.orgId,
        learnerOrg?.materializedPath ?? '/TKV/',
        `Chặn thu hồi chứng chỉ '${cert.certCode}' ngoài phạm vi đơn vị quản lý`,
      );
    }

    const dto = this.parseWithZod(RevokeCertificateSchema, rawBody);
    const previousStatus = cert.status;

    const revoked = await this.sprint5Store.revokeCertificate({
      id: cert.id,
      revokedBy: user.userId,
      reason: dto.reason,
    });

    // Đẩy thông báo CERT_REVOKED tức thời tới học viên
    await this.sprint5Store.createNotification({
      recipientId: revoked.learnerId,
      category: 'CERTIFICATE',
      type: 'CERT_REVOKED',
      title: `Thông báo thu hồi chứng chỉ điện tử ${revoked.certCode}`,
      body: `Chứng chỉ điện tử ${revoked.certCode} (khóa "${revoked.snapshotPayload.courseTitle}") đã bị thu hồi. Lý do: ${revoked.revokedReason}. Mọi thao tác tải PDF và tra cứu QR đã được cập nhật trạng thái Thu hồi.`,
      actionUrl: '/certificates',
      metadata: {
        certificateId: revoked.id,
        certCode: revoked.certCode,
        revokedReason: revoked.revokedReason,
        revokedAt: revoked.revokedAt,
      },
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CERTIFICATE',
      action: 'REVOKE',
      targetType: 'CERTIFICATE',
      targetId: revoked.id,
      targetLabel: `Thu hồi chứng chỉ điện tử '${revoked.certCode}' của ${revoked.snapshotPayload.holderFullName}`,
      changesDiff: {
        summary: `Thu hồi chứng chỉ ${revoked.certCode}: ${revoked.revokedReason}`,
        before: {
          certCode: revoked.certCode,
          status: previousStatus,
          revokedAt: null,
          revokedReason: null,
        },
        after: {
          certCode: revoked.certCode,
          status: 'REVOKED',
          revokedBy: user.userId,
          revokedAt: revoked.revokedAt,
          revokedReason: revoked.revokedReason,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.toCertificateDto(revoked);
  }

  public verifyCertificatePublic(rawCertCode: string): PublicCertificateVerificationDto {
    const cleanCode = (rawCertCode ?? '').trim().toUpperCase();
    const nowMs = Date.now();
    const cert = this.sprint5Store.getCertificateByCode(cleanCode, nowMs);

    if (!cert) {
      return {
        found: false,
        certCode: cleanCode,
        status: null,
        isValid: false,
        statusMessageVn: `Không tìm thấy chứng chỉ điện tử mang số hiệu "${cleanCode}" trên hệ thống xác thực Trường VBS — Tập đoàn TKV.`,
        holderFullName: null,
        holderEmployeeCodeMasked: null,
        orgName: null,
        courseCode: null,
        courseTitle: null,
        classCode: null,
        issuedAt: null,
        expiresAt: null,
        signatureMode: null,
        signerName: null,
        signerTitle: null,
        verificationHash: null,
        revokedAt: null,
        revokedReason: null,
      };
    }

    const effectiveStatus: CertificateStatus = this.sprint5Store.resolveEffectiveCertificateStatus(
      cert,
      nowMs,
    );
    const snap = cert.snapshotPayload;

    let statusMessageVn: string;
    if (effectiveStatus === 'REVOKED') {
      statusMessageVn = `CẢNH BÁO: Chứng chỉ điện tử ${cert.certCode} ĐÃ BỊ THU HỒI${
        cert.revokedReason ? ` (Lý do: ${cert.revokedReason})` : ''
      } và không còn giá trị pháp lý.`;
    } else if (effectiveStatus === 'EXPIRED') {
      statusMessageVn = `Chứng chỉ điện tử ${cert.certCode} đã HẾT HIỆU LỰC (hết hạn ngày ${
        cert.expiresAt ? cert.expiresAt.slice(0, 10) : ''
      }). Học viên cần tham gia tái sát hạch định kỳ.`;
    } else {
      statusMessageVn = `Chứng chỉ điện tử ${cert.certCode} HỢP LỆ & CÒN HIỆU LỰC — được xác thực bởi Trường Quản trị Kinh doanh Vinacomin (VBS).`;
    }

    return {
      found: true,
      certCode: cert.certCode,
      status: effectiveStatus,
      isValid: effectiveStatus === 'VALID',
      statusMessageVn,
      holderFullName: snap.holderFullName,
      holderEmployeeCodeMasked: maskEmployeeCode(snap.holderEmployeeCode),
      orgName: snap.orgName,
      courseCode: snap.courseCode,
      courseTitle: snap.courseTitle,
      classCode: snap.classCode,
      issuedAt: cert.issuedAt,
      expiresAt: cert.expiresAt,
      signatureMode: cert.signatureMode,
      signerName: snap.signerName,
      signerTitle: snap.signerTitle,
      verificationHash: cert.verificationHash,
      revokedAt: cert.revokedAt,
      revokedReason: cert.revokedReason,
    };
  }
}
