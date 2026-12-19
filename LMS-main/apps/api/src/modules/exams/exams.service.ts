import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import {
  CreateExamQuestionSchema,
  CreateExamSessionSchema,
  ExamAttemptStatusSchema,
  GenerateExamPaperSchema,
  GradeExamEssaySchema,
  ListExamPapersQuerySchema,
  ListExamQuestionReportsQuerySchema,
  ListExamQuestionsQuerySchema,
  ListExamSessionsQuerySchema,
  ListLearnerExamSessionsQuerySchema,
  RecordExamViolationSchema,
  ReportExamQuestionSchema,
  ResolveExamQuestionReportSchema,
  SaveExamAnswersSchema,
  StartExamSchema,
  SubmitExamSchema,
  SuspendExamAttemptSchema,
  UpdateExamQuestionSchema,
  UpdateExamSessionSchema,
  type ExamAttemptDto,
  type ExamAttemptResultDetailDto,
  type ExamAttemptResultDto,
  type ExamChoiceDto,
  type ExamEssayGradingDetailDto,
  type ExamEssayGradingQuestionItemDto,
  type ExamMatrixRuleDto,
  type ExamPaperDto,
  type ExamQuestionDto,
  type ExamQuestionReportDto,
  type ExamRoomQuestionDto,
  type ExamSessionDto,
  type ExamSessionMonitorDto,
  type ExamSessionProctoringItemDto,
  type ExamStartDto,
  type GenerateExamPapersResponseDto,
  type LearnerExamResultSummaryDto,
  type LearnerExamSessionItemDto,
  type RecordExamViolationResponseDto,
  type SaveExamAnswersResponseDto,
} from '@lms/shared-types';
import type { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, type PaginatedResult } from '../../common/request-context.util';
import { AuditLogService, type AuditActorContext } from '../audit/audit-log.service';
import { GamificationService } from '../phase3/gamification.service';
import {
  ExamStoreService,
  type StoredExamAttempt,
  type StoredExamPaper,
  type StoredExamQuestion,
  type StoredExamQuestionReport,
  type StoredExamSession,
} from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import type { StoredClassRecord } from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { ownsExam } from './exam-shard';
import { ExamAnswerBufferService } from './exam-answer-buffer.service';
import { ExamAutoSubmitService } from './exam-auto-submit.service';
import { computeExamGradeRank, gradeExamAttemptQuestions } from './exam-grading.util';
import { ProctoringEventBus } from '../proctoring-ws/proctoring-event-bus.service';
import type {
  AttemptSuspendedPayload,
  ProctorCandidateEventKind,
  ProctorSuspendedBy,
} from '../proctoring-ws/proctoring-ws.types';

function normalizeSearchVN(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function matchesSearchText(
  haystacks: Array<string | null | undefined>,
  rawQuery?: string,
): boolean {
  if (!rawQuery || !rawQuery.trim()) return true;
  const qLower = rawQuery.trim().toLowerCase();
  const qNorm = normalizeSearchVN(rawQuery);
  for (const h of haystacks) {
    if (!h) continue;
    if (h.toLowerCase().includes(qLower) || normalizeSearchVN(h).includes(qNorm)) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic PRNG (Mulberry32) để xáo trộn câu hỏi/phương án nhất quán cho cùng 1 attemptId
 * khi thí sinh F5 hoặc tải lại phòng thi (`GET /exams/attempts/:id`), đồng thời khác biệt giữa các lượt thi!
 */
function hashSeed32(seedText: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: readonly T[], seedText: string): T[] {
  return shuffleInPlace([...items], seedText);
}

function shuffleInPlace<T>(arr: T[], seedText: string): T[] {
  let state = hashSeed32(seedText) || 1;
  const nextRand = (): number => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

@Injectable()
export class ExamsService implements OnModuleInit {
  private readonly logger = new Logger(ExamsService.name);

  constructor(
    private readonly store: ExamStoreService,
    private readonly sprint2: Sprint2StoreService,
    private readonly lmsStore: LmsStoreService,
    private readonly answerBuffer: ExamAnswerBufferService,
    private readonly autoSubmit: ExamAutoSubmitService,
    private readonly auditLogService: AuditLogService,
    private readonly gamification: GamificationService,
    @Optional() private readonly proctoringBus?: ProctoringEventBus,
  ) {}

  /**
   * Gắn hook phát sự kiện realtime `/ws/proctoring` khi hệ thống tự thu bài hết giờ (AUTO_SUBMITTED).
   * ExamAutoSubmitService gọi `this.autoSubmitIfExpired` từ cả timer per-attempt lẫn sweep định kỳ,
   * nên bọc phương thức trên chính instance là đủ bao phủ mọi đường thu bài tự động.
   */
  onModuleInit(): void {
    if (!this.proctoringBus) return;
    const svc = this.autoSubmit as ExamAutoSubmitService & { __proctoringHooked?: boolean };
    if (svc.__proctoringHooked) return;
    svc.__proctoringHooked = true;

    const original = svc.autoSubmitIfExpired.bind(svc);
    svc.autoSubmitIfExpired = async (attemptId: string, nowMs?: number) => {
      const before = this.store.getAttempt(attemptId)?.status;
      const result = await original(attemptId, nowMs);
      if (before === 'IN_PROGRESS' && result?.status === 'AUTO_SUBMITTED') {
        this.publishProctoringEvent(attemptId, 'AUTO_SUBMITTED');
      }
      return result;
    };
  }

  // ===========================================================================
  // PHÁT SỰ KIỆN GIÁM SÁT THỜI GIAN THỰC (/ws/proctoring — FR-EXM-04)
  // ===========================================================================

  /**
   * Phát `proctor:session-update` cho phòng giám thị của ca thi và (khi đình chỉ) `attempt:suspended`
   * cho phòng của thí sinh. Không bao giờ làm hỏng luồng REST nếu tầng realtime gặp lỗi.
   */
  private publishProctoringEvent(
    source: string | {
      attempt: StoredExamAttempt;
      session: StoredExamSession;
      paper: StoredExamPaper;
      roomAttempt?: ExamAttemptDto;
    },
    kind: ProctorCandidateEventKind,
    suspension?: { reason: string; suspendedBy: ProctorSuspendedBy },
  ): void {
    if (!this.proctoringBus) return;
    // Sau khi ghi thành công, dùng bản ghi vừa trả về trong cùng yêu cầu.
    // Các sự kiện chỉ có mã lượt thi vẫn nạp lại trạng thái hiện hành.
    const snapshot = typeof source === 'string' ? undefined : source;
    const attemptId = typeof source === 'string' ? source : source.attempt.id;
    try {
      const attempt = snapshot?.attempt ?? this.store.getAttempt(attemptId);
      if (!attempt) return;
      const session = snapshot?.session ?? this.store.getSession(attempt.sessionId);
      if (!session) return;
      const paper = snapshot?.paper ?? this.store.getPaper(session.paperId);

      const item = this.mapProctoringItemDto(attempt, session, paper, snapshot?.roomAttempt);
      const nowIso = new Date().toISOString();
      const maxViolations = Math.max(1, session.maxViolations ?? 3);

      let suspended: AttemptSuspendedPayload | undefined;
      if (suspension) {
        suspended = {
          attemptId,
          sessionId: session.id,
          reason: suspension.reason,
          suspendedBy: suspension.suspendedBy,
          violationCount: attempt.violationCount,
          maxViolations,
          lastViolationType: item.lastViolationType ?? null,
          suspendedAt: nowIso,
        };
      }

      this.proctoringBus.publish({
        sessionId: session.id,
        attemptId,
        learnerId: attempt.learnerId,
        sessionUpdate: {
          sessionId: session.id,
          serverNow: nowIso,
          counters: this.store.getSessionCounters(session.id),
          candidateEvent: {
            kind,
            attemptId,
            learnerId: attempt.learnerId,
            learnerName: item.learnerFullName,
            unitName: item.learnerOrgName ?? null,
            employeeCode: item.learnerEmployeeCode ?? null,
            answeredCount: item.answeredCount,
            totalQuestions: item.totalQuestions,
            violationCount: item.violationCount,
            maxViolations,
            lastViolationType: item.lastViolationType ?? null,
            status: item.status,
            occurredAt: nowIso,
          },
          attempt: item,
        },
        suspended,
      });
    } catch (err) {
      this.logger.warn(
        `Không phát được sự kiện giám sát realtime cho lượt thi ${attemptId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  // ===========================================================================
  // VALIDATION & DATA SCOPE HELPERS
  // ===========================================================================

  private parse<T>(
    schema: {
      safeParse: (
        input: unknown,
      ) =>
        | { success: true; data: T }
        | {
            success: false;
            error: { issues: Array<{ path: Array<string | number>; message: string }> };
          };
    },
    body: unknown,
  ): T {
    const parsed = schema.safeParse(body ?? {});
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        first?.message ?? 'Dữ liệu đầu vào không hợp lệ.',
        {
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
      );
    }
    return parsed.data;
  }

  private canReadQuestion(
    question: StoredExamQuestion,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (scope.dataScope === 'A') return true;
    if (question.isShared) return true;
    if (!question.orgId) return true;
    if (question.createdBy && question.createdBy === auth.userId) return true;

    const org = this.lmsStore.getOrganizationById(question.orgId);
    if (!org) return question.orgId === scope.actorScopeOrgId;

    if (scope.dataScope === 'T') {
      return scope.canAccessOrg(org.id, org.materializedPath);
    }
    if (scope.dataScope === 'O') {
      return question.orgId === scope.actorScopeOrgId || question.orgId === auth.orgId;
    }
    return false;
  }

  private async assertCanMutateQuestion(
    question: StoredExamQuestion,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actionLabel: string,
  ): Promise<void> {
    if (scope.dataScope === 'A') return;
    if (question.createdBy && question.createdBy === auth.userId) return;

    if (!question.orgId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn không có quyền ${actionLabel.toLowerCase()} câu hỏi cấp hệ thống.`,
      );
    }

    const org = this.lmsStore.getOrganizationById(question.orgId);
    const orgPath = org?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        question.orgId,
        orgPath,
        `${actionLabel} câu hỏi '${question.id}' (${orgPath})`,
      );
      return;
    }

    if (scope.dataScope === 'O') {
      if (question.orgId === scope.actorScopeOrgId || question.orgId === auth.orgId) {
        return;
      }
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn chỉ được phép ${actionLabel.toLowerCase()} câu hỏi thuộc đơn vị mình hoặc do chính bạn biên soạn.`,
      );
    }

    throw new AppException('DATA_SCOPE_FORBIDDEN');
  }

  private canAccessClassInScope(
    cls: StoredClassRecord | undefined,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (!cls) return false;
    if (scope.dataScope === 'A') return true;

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '';

    if (scope.dataScope === 'T') {
      return scope.canAccessOrg(cls.hostOrgId, hostOrgPath);
    }
    if (scope.dataScope === 'O') {
      if (auth.activeRole === 'GV') {
        return (
          cls.instructorId === auth.userId ||
          cls.hostOrgId === scope.actorScopeOrgId ||
          cls.hostOrgId === auth.orgId
        );
      }
      return cls.hostOrgId === scope.actorScopeOrgId || cls.instructorId === auth.userId;
    }
    return false;
  }

  private async assertCanManageClassInScope(
    cls: StoredClassRecord | undefined,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actionLabel: string,
  ): Promise<StoredClassRecord> {
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học tổ chức ca thi.');
    }
    if (scope.dataScope === 'A') return cls;

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `${actionLabel} ca thi lớp ${cls.code} (${hostOrgPath})`,
      );
      return cls;
    }

    if (scope.dataScope === 'O') {
      if (this.canAccessClassInScope(cls, auth, scope)) {
        return cls;
      }
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Lớp học '${cls.code}' nằm ngoài phạm vi đơn vị / phân công giảng dạy của bạn.`,
      );
    }

    throw new AppException('DATA_SCOPE_FORBIDDEN');
  }

  // ===========================================================================
  // DTO MAPPERS (TUÂN THỦ PHÂN TÁCH BẢO MẬT ĐÁP ÁN ATTT CẤP ĐỘ 2)
  // ===========================================================================

  private mapBankQuestionDto(question: StoredExamQuestion): ExamQuestionDto {
    return {
      id: question.id,
      orgId: question.orgId,
      courseId: question.courseId,
      isShared: question.isShared,
      topic: question.topic,
      type: question.type,
      difficulty: question.difficulty,
      stem: question.stem,
      choices: question.choices.map((c) => ({ ...c })),
      matchingPairs: question.matchingPairs.map((m) => ({ ...m })),
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
      points: question.points,
      partialCredit: question.partialCredit,
      createdBy: question.createdBy,
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
    };
  }

  /**
   * BẢO MẬT ATTT CẤP ĐỘ 2:
   * Xây dựng DTO câu hỏi phát xuống phòng thi cho thí sinh (`ExamRoomQuestionDto`).
   * TUYỆT ĐỐI KHÔNG BAO GIỜ chứa `correctAnswer`, `explanation` hay `matchingPairs` nguyên cặp!
   * Đối với câu `MATCHING`, tách riêng cột trái (`matchingLeftItems`) và xáo trộn cột phải (`matchingRightOptions`).
   */
  private mapRoomQuestionDto(
    question: NonNullable<ReturnType<ExamStoreService['getRoomQuestion']>>,
    attemptId: string,
    shuffleChoices: boolean,
  ): ExamRoomQuestionDto {
    // getRoomQuestion đã tạo mảng lựa chọn riêng cho từng lần phát đề.
    const choices: ExamChoiceDto[] = question.choices;

    if (
      shuffleChoices &&
      (question.type === 'SINGLE' || question.type === 'MULTIPLE') &&
      choices.length > 1
    ) {
      shuffleInPlace(choices, `${attemptId}:${question.id}:choices`);
    }

    const dto: ExamRoomQuestionDto = {
      id: question.id,
      topic: question.topic,
      type: question.type,
      difficulty: question.difficulty,
      stem: question.stem,
      choices,
      points: question.points,
    };

    if (question.type === 'MATCHING' && question.matchingPairs.length > 0) {
      dto.matchingLeftItems = question.matchingPairs.map((pair) => ({
        id: pair.id,
        text: pair.left,
      }));
      const rightItems: ExamChoiceDto[] = question.matchingPairs.map((pair) => ({
        id: pair.right,
        text: pair.right,
      }));
      dto.matchingRightOptions =
        rightItems.length > 1
          ? shuffleInPlace(rightItems, `${attemptId}:${question.id}:matchingRight`)
          : rightItems;
    }

    return dto;
  }

  private mapPaperDto(paper: StoredExamPaper): ExamPaperDto {
    const questions = paper.questionIds
      .map((qid) => this.store.getQuestion(qid))
      .filter((q): q is StoredExamQuestion => Boolean(q))
      .map((q) => this.mapBankQuestionDto(q));

    const creator = paper.createdBy
      ? this.lmsStore.findUserRecordById(paper.createdBy)
      : undefined;

    return {
      id: paper.id,
      code: paper.code,
      title: paper.title,
      courseId: paper.courseId,
      orgId: creator?.orgId ?? null,
      questionIds: [...paper.questionIds],
      questions,
      totalPoints: paper.totalPoints,
      rules: paper.matrixRules.map((r) => ({ ...r })),
      shuffleQuestions: paper.shuffleQuestions,
      shuffleChoices: paper.shuffleChoices,
      createdBy: paper.createdBy ?? undefined,
      createdAt: paper.createdAt,
    };
  }

  private mapSessionDto(session: StoredExamSession, includeStats = true): ExamSessionDto {
    const cls = this.sprint2.getClassById(session.classId);
    const course = cls ? this.sprint2.getCourseById(cls.courseId) : undefined;
    const paper = this.store.getPaper(session.paperId);
    const effectiveStatus = this.store.resolveEffectiveSessionStatus(session);

    const dto: ExamSessionDto = {
      id: session.id,
      title: session.title,
      classId: session.classId,
      classCode: cls?.code,
      className: cls?.name,
      courseId: course?.id,
      courseTitle: course?.title,
      paperId: session.paperId,
      paperCode: paper?.code,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      durationMinutes: session.durationMinutes,
      passingScorePct: session.passingScorePct,
      allowReviewAnswers: session.allowReviewAnswers,
      maxAttempts: session.maxAttempts,
      maxViolations: session.maxViolations,
      proctoringMode: session.proctoringMode,
      status: effectiveStatus,
      createdBy: session.createdBy ?? undefined,
      createdAt: session.createdAt,
    };

    if (includeStats) {
      const attempts = this.store.listAttemptsBySession(session.id);
      const enrollments = this.sprint2
        .listEnrollmentsByClass(session.classId)
        .filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED');

      dto.stats = {
        totalCandidates: enrollments.length,
        inProgressCount: attempts.filter((a) => a.status === 'IN_PROGRESS').length,
        submittedCount: attempts.filter(
          (a) => a.status === 'SUBMITTED' || a.status === 'AUTO_SUBMITTED',
        ).length,
        suspendedCount: attempts.filter((a) => a.status === 'SUSPENDED').length,
        pendingGradingCount: attempts.filter(
          (a) =>
            (a.status === 'SUBMITTED' || a.status === 'AUTO_SUBMITTED') &&
            a.requiresManualGrading,
        ).length,
        passedCount: attempts.filter((a) => Boolean(a.result?.passed)).length,
      };
    }

    return dto;
  }

  private mapAttemptDto(
    attempt: StoredExamAttempt,
    session: StoredExamSession,
  ): ExamAttemptDto {
    const learner = this.lmsStore.findUserRecordById(attempt.learnerId);
    const learnerOrg = learner?.orgId
      ? this.lmsStore.getOrganizationById(learner.orgId)
      : undefined;
    const buffered = this.answerBuffer.getMergedSnapshot(
      attempt.id,
      attempt.answers,
      attempt.flaggedQuestionIds,
    );

    return {
      id: attempt.id,
      sessionId: attempt.sessionId,
      enrollmentId: attempt.enrollmentId,
      learnerId: attempt.learnerId,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      learnerOrgName: learnerOrg?.name ?? null,
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      status: attempt.status,
      violationCount: attempt.violationCount,
      maxViolations: session.maxViolations,
      flaggedQuestionIds: buffered.flaggedQuestionIds,
      answers: buffered.answers,
    };
  }

  private buildExamStartDto(
    attempt: StoredExamAttempt,
    session: StoredExamSession,
    paper: StoredExamPaper,
    resumed: boolean,
    roomAttempt = this.mapAttemptDto(attempt, session),
  ): ExamStartDto {
    const nowMs = Date.now();
    const serverNow = new Date(nowMs).toISOString();
    const remainingSeconds = Math.max(
      0,
      Math.floor((Date.parse(attempt.expiresAt) - nowMs) / 1000),
    );

    const orderedIds =
      attempt.paperQuestionOrder.length > 0
        ? attempt.paperQuestionOrder
        : paper.questionIds;

    const questions: ExamRoomQuestionDto[] = [];
    for (const qid of orderedIds) {
      const question = this.store.getRoomQuestion(qid);
      if (question) questions.push(this.mapRoomQuestionDto(question, attempt.id, paper.shuffleChoices));
    }

    // Phòng thi chỉ cần tên lớp và khóa học. Không đọc lại mã đề hoặc tính trạng thái ca.
    const cls = this.sprint2.getClassById(session.classId);
    const course = cls ? this.sprint2.getCourseById(cls.courseId) : undefined;

    return {
      attempt: roomAttempt,
      session: {
        id: session.id,
        title: session.title,
        classId: session.classId,
        classCode: cls?.code,
        className: cls?.name,
        courseTitle: course?.title,
        durationMinutes: session.durationMinutes,
        passingScorePct: session.passingScorePct,
        allowReviewAnswers: session.allowReviewAnswers,
        maxAttempts: session.maxAttempts,
        maxViolations: session.maxViolations,
        proctoringMode: session.proctoringMode,
      },
      serverNow,
      remainingSeconds,
      resumed,
      questions,
    };
  }

  /** Khôi phục ảnh chụp giám sát từ PostgreSQL cho từng phân vùng khi khởi động. */
  public async restoreRoomSnapshots(): Promise<void> {
    if (!this.proctoringBus || process.env.EXAM_WORKER_INDEX === undefined) return;
    for (const session of this.store.listSessions()) {
      if (session.status === 'CLOSED' || Date.parse(session.endsAt) < Date.now()) continue;
      const paper = this.store.getPaper(session.paperId);
      for (const attempt of this.store.listAttemptsBySession(session.id)) {
        if (ownsExam(attempt.learnerId)) {
          this.proctoringBus.seed(this.mapProctoringItemDto(attempt, session, paper));
        }
      }
    }
    await this.proctoringBus.drain();
  }

  private mapProctoringItemDto(
    attempt: StoredExamAttempt,
    session: StoredExamSession,
    paper: StoredExamPaper | undefined,
    roomAttempt?: ExamAttemptDto,
  ): ExamSessionProctoringItemDto {
    const learner = roomAttempt ? undefined : this.lmsStore.findUserRecordById(attempt.learnerId);
    const learnerOrg = learner?.orgId
      ? this.lmsStore.getOrganizationById(learner.orgId)
      : undefined;
    const answeredCount =
      roomAttempt || attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED'
        ? Object.keys(roomAttempt?.answers ?? attempt.answers).length
        : this.answerBuffer.getMergedSnapshot(
            attempt.id, attempt.answers, attempt.flaggedQuestionIds,
          ).answerCount;
    const lastViolation = attempt.violationCount > 0
      ? this.store.getLastViolationByAttempt(attempt.id)
      : undefined;
    const totalQuestions =
      attempt.paperQuestionOrder.length > 0
        ? attempt.paperQuestionOrder.length
        : (paper?.questionIds.length ?? 0);

    return {
      attemptId: attempt.id,
      sessionId: attempt.sessionId,
      enrollmentId: attempt.enrollmentId,
      learnerId: attempt.learnerId,
      learnerFullName: roomAttempt?.learnerFullName ?? learner?.fullName ?? 'Thí sinh',
      learnerEmployeeCode: roomAttempt?.learnerEmployeeCode ?? learner?.employeeCode ?? null,
      learnerOrgName: roomAttempt?.learnerOrgName ?? learnerOrg?.name ?? null,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      submittedAt: attempt.submittedAt,
      answeredCount,
      totalQuestions,
      violationCount: attempt.violationCount,
      maxViolations: session.maxViolations,
      lastViolationType: lastViolation?.violationType ?? null,
      requiresManualGrading: attempt.requiresManualGrading,
      score: attempt.result?.score ?? null,
      maxScore: attempt.result?.maxScore ?? null,
      percentage: attempt.result?.percentage ?? null,
      passed: attempt.result ? attempt.result.passed : null,
    };
  }

  private mapAttemptResultDto(
    attempt: StoredExamAttempt,
    session: StoredExamSession,
    forceFullPrivilegedView = false,
  ): ExamAttemptResultDto {
    if (!attempt.result) {
      throw new AppException('VALIDATION_ERROR', 'Bài thi chưa được nộp hoặc chưa có kết quả.');
    }

    const cls = this.sprint2.getClassById(session.classId);
    const course = cls ? this.sprint2.getCourseById(cls.courseId) : undefined;
    const learner = this.lmsStore.findUserRecordById(attempt.learnerId);

    const canSeeAnswerKeys = Boolean(session.allowReviewAnswers || forceFullPrivilegedView);

    const details: ExamAttemptResultDetailDto[] = attempt.result.details.map((d) => {
      // Chỉ lấy và sao chép đáp án đúng khi người xem có quyền xem lại.
      const review = canSeeAnswerKeys ? this.store.getQuestion(d.questionId) : undefined;
      const q = canSeeAnswerKeys ? review : this.store.getRoomQuestion(d.questionId);
      const learnerAnswer = attempt.answers[d.questionId];

      const baseDetail: ExamAttemptResultDetailDto = {
        questionId: d.questionId,
        type: q?.type,
        topic: q?.topic,
        stem: q?.stem,
        choices: q?.choices,
        learnerAnswer,
        points: d.points,
        earnedPoints: d.earnedPoints,
        correct: canSeeAnswerKeys ? d.correct : null,
        feedback: this.store.getAnswerFeedback(attempt.id, d.questionId) ?? d.feedback ?? null,
      };

      if (q?.type === 'MATCHING' && q.matchingPairs.length > 0) {
        baseDetail.matchingLeftItems = q.matchingPairs.map((p) => ({
          id: p.id,
          text: p.left,
        }));
        baseDetail.matchingRightOptions = q.matchingPairs.map((p) => ({
          id: p.right,
          text: p.right,
        }));
      }

      if (canSeeAnswerKeys) {
        baseDetail.correctAnswer = review?.correctAnswer;
        baseDetail.explanation = review?.explanation ?? d.explanation ?? null;
      }

      return baseDetail;
    });

    const requiresManualGrading = Boolean(
      attempt.requiresManualGrading || attempt.result.requiresManualGrading,
    );

    let objectiveScore = attempt.result.objectiveScore;
    let essayScore = attempt.result.essayScore;
    if (objectiveScore === undefined) {
      let obj = 0;
      let ess = 0;
      let hasEssay = false;
      for (const d of details) {
        if (d.type === 'ESSAY') {
          hasEssay = true;
          ess += d.earnedPoints;
        } else {
          obj += d.earnedPoints;
        }
      }
      objectiveScore = Math.round(obj * 100) / 100;
      essayScore = hasEssay ? (requiresManualGrading ? null : Math.round(ess * 100) / 100) : 0;
    }

    const durationSeconds =
      attempt.submittedAt && attempt.startedAt
        ? Math.max(
            0,
            Math.round((Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) / 1000),
          )
        : undefined;

    const passed = !requiresManualGrading && Boolean(attempt.result.passed);
    const gradeRank = computeExamGradeRank({
      percentage: attempt.result.percentage,
      passed,
      requiresManualGrading,
    });

    return {
      attemptId: attempt.id,
      sessionId: session.id,
      sessionTitle: session.title,
      classId: session.classId,
      classCode: cls?.code,
      className: cls?.name,
      courseTitle: course?.title,
      learnerId: attempt.learnerId,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      attemptNo: attempt.attemptNo,
      score: attempt.result.score,
      objectiveScore,
      essayScore,
      maxScore: attempt.result.maxScore,
      percentage: attempt.result.percentage,
      passingScorePct: session.passingScorePct,
      passed,
      gradeRank,
      status: attempt.status,
      requiresManualGrading,
      allowReviewAnswers: session.allowReviewAnswers,
      violationCount: attempt.violationCount,
      maxViolations: session.maxViolations,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      durationSeconds,
      gradedBy: attempt.gradedBy,
      gradedAt: attempt.gradedAt,
      details,
    };
  }

  private mapQuestionReportDto(report: StoredExamQuestionReport): ExamQuestionReportDto {
    const q = this.store.getQuestion(report.questionId);
    const reporter = this.lmsStore.findUserRecordById(report.reporterId);
    const resolver = report.resolvedBy
      ? this.lmsStore.findUserRecordById(report.resolvedBy)
      : undefined;

    return {
      id: report.id,
      questionId: report.questionId,
      questionStem: q?.stem,
      questionTopic: q?.topic,
      attemptId: report.attemptId,
      sessionId: report.sessionId,
      reportedBy: report.reporterId,
      reportedByName: reporter?.fullName,
      reason: report.reason,
      details: report.description,
      status: report.status,
      resolutionNote: report.resolvedNote,
      resolvedBy: report.resolvedBy,
      resolvedByName: resolver?.fullName ?? null,
      resolvedAt: report.resolvedAt,
      createdAt: report.createdAt,
    };
  }

  // ===========================================================================
  // 1. NGÂN HÀNG CÂU HỎI 5 ĐỊNH DẠNG (EXAM_MANAGE + DataScopeGuard)
  // ===========================================================================

  public listQuestions(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ExamQuestionDto[] | PaginatedResult<ExamQuestionDto> {
    const query = this.parse(ListExamQuestionsQuerySchema, rawQuery);
    const rawIsShared =
      rawQuery &&
      typeof rawQuery === 'object' &&
      (rawQuery as Record<string, unknown>).isShared !== undefined
        ? String((rawQuery as Record<string, unknown>).isShared).toLowerCase() === 'true'
        : undefined;

    const all = this.store
      .listAllQuestions({
        topic: query.topic,
        difficulty: query.difficulty,
        type: query.type,
        courseId: query.courseId,
        isShared: rawIsShared,
      })
      .filter((q) => this.canReadQuestion(q, auth, scope))
      .filter((q) => matchesSearchText([q.topic, q.stem, q.explanation], query.search));

    const mapped = all.map((q) => this.mapBankQuestionDto(q));

    if (query.page !== undefined || query.limit !== undefined) {
      const page = query.page ?? 1;
      const limit = query.limit ?? 50;
      const totalItems = mapped.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / limit));
      const start = (page - 1) * limit;
      return paginated(mapped.slice(start, start + limit), {
        page,
        limit,
        totalItems,
        totalPages,
      });
    }

    return mapped;
  }

  public getQuestion(
    id: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ExamQuestionDto {
    const question = this.store.getQuestion(id);
    if (!question) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
    }
    if (!this.canReadQuestion(question, auth, scope)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }
    return this.mapBankQuestionDto(question);
  }

  private validateQuestionSemantics(data: {
    type: StoredExamQuestion['type'];
    choices: ExamChoiceDto[];
    matchingPairs: StoredExamQuestion['matchingPairs'];
    correctAnswer?: unknown;
  }): {
    choices: ExamChoiceDto[];
    matchingPairs: StoredExamQuestion['matchingPairs'];
    correctAnswer: unknown;
  } {
    let choices = [...data.choices];
    const matchingPairs = [...data.matchingPairs];
    let correctAnswer = data.correctAnswer;

    if (data.type === 'TRUE_FALSE') {
      if (choices.length === 0) {
        choices = [
          { id: 'true', text: 'Đúng' },
          { id: 'false', text: 'Sai' },
        ];
      }
      if (typeof correctAnswer === 'boolean') {
        correctAnswer = correctAnswer ? 'true' : 'false';
      }
      const norm = String(correctAnswer ?? '').trim().toLowerCase();
      if (norm !== 'true' && norm !== 'false') {
        throw new AppException(
          'VALIDATION_ERROR',
          'Câu hỏi Đúng/Sai phải có đáp án đúng là "true" hoặc "false".',
        );
      }
      correctAnswer = norm;
    } else if (data.type === 'SINGLE') {
      if (choices.length < 2) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Câu hỏi một lựa chọn (SINGLE) phải có ít nhất 2 phương án.',
        );
      }
      const ans = String(correctAnswer ?? '').trim();
      if (!ans || !choices.some((c) => c.id === ans)) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Đáp án đúng của câu hỏi SINGLE phải khớp với một phương án trong choices.',
        );
      }
      correctAnswer = ans;
    } else if (data.type === 'MULTIPLE') {
      if (choices.length < 2) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Câu hỏi nhiều lựa chọn (MULTIPLE) phải có ít nhất 2 phương án.',
        );
      }
      if (!Array.isArray(correctAnswer) || correctAnswer.length === 0) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Câu hỏi MULTIPLE phải cung cấp mảng ít nhất 1 đáp án đúng.',
        );
      }
      const choiceIds = new Set(choices.map((c) => c.id));
      const cleanArr = Array.from(new Set(correctAnswer.map((v) => String(v).trim())));
      if (cleanArr.some((id) => !choiceIds.has(id))) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Mọi mã đáp án đúng của câu hỏi MULTIPLE phải thuộc danh sách choices.',
        );
      }
      correctAnswer = cleanArr;
    } else if (data.type === 'MATCHING') {
      if (matchingPairs.length < 2) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Câu hỏi ghép đôi (MATCHING) phải có ít nhất 2 cặp ghép (matchingPairs).',
        );
      }
      if (
        !correctAnswer ||
        typeof correctAnswer !== 'object' ||
        Array.isArray(correctAnswer) ||
        Object.keys(correctAnswer as Record<string, unknown>).length === 0
      ) {
        const autoMap: Record<string, string> = {};
        for (const pair of matchingPairs) {
          autoMap[pair.id] = pair.right;
        }
        correctAnswer = autoMap;
      }
    } else if (data.type === 'ESSAY') {
      correctAnswer = correctAnswer ?? null;
    }

    return { choices, matchingPairs, correctAnswer };
  }

  public async createQuestion(
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamQuestionDto> {
    const data = this.parse(CreateExamQuestionSchema, rawBody);

    const targetOrgId = data.orgId ?? auth.scopedOrgId ?? auth.orgId;
    if (targetOrgId && scope.dataScope !== 'A') {
      const targetOrg = this.lmsStore.getOrganizationById(targetOrgId);
      if (targetOrg) {
        if (scope.dataScope === 'T') {
          await scope.assertCanAccessOrg(
            targetOrg.id,
            targetOrg.materializedPath,
            'Tạo câu hỏi ngân hàng đề',
          );
        } else if (
          scope.dataScope === 'O' &&
          targetOrgId !== scope.actorScopeOrgId &&
          targetOrgId !== auth.orgId
        ) {
          throw new AppException('DATA_SCOPE_FORBIDDEN');
        }
      }
    }

    const validated = this.validateQuestionSemantics({
      type: data.type,
      choices: data.choices ?? [],
      matchingPairs: data.matchingPairs ?? [],
      correctAnswer: data.correctAnswer,
    });

    const created = await this.store.createQuestion({
      orgId: targetOrgId ?? null,
      courseId: data.courseId ?? null,
      topic: data.topic,
      type: data.type,
      difficulty: data.difficulty,
      stem: data.stem,
      choices: validated.choices,
      matchingPairs: validated.matchingPairs,
      correctAnswer: validated.correctAnswer,
      explanation: data.explanation ?? null,
      points: data.points ?? 1,
      isShared: data.isShared ?? false,
      partialCredit: data.partialCredit ?? true,
      createdBy: auth.userId,
    });

    return this.mapBankQuestionDto(created);
  }

  public async updateQuestion(
    id: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamQuestionDto> {
    const existing = this.store.getQuestion(id);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
    }
    await this.assertCanMutateQuestion(existing, auth, scope, 'Cập nhật');

    const patch = this.parse(UpdateExamQuestionSchema, rawBody);
    const mergedType = patch.type ?? existing.type;
    const mergedChoices = patch.choices ?? existing.choices;
    const mergedPairs = patch.matchingPairs ?? existing.matchingPairs;
    const mergedCorrect =
      patch.correctAnswer !== undefined ? patch.correctAnswer : existing.correctAnswer;

    const validated = this.validateQuestionSemantics({
      type: mergedType,
      choices: mergedChoices,
      matchingPairs: mergedPairs,
      correctAnswer: mergedCorrect,
    });

    const updated = await this.store.updateQuestion(id, {
      topic: patch.topic,
      type: patch.type,
      difficulty: patch.difficulty,
      stem: patch.stem,
      choices: validated.choices,
      matchingPairs: validated.matchingPairs,
      correctAnswer: validated.correctAnswer,
      explanation: patch.explanation,
      points: patch.points,
      courseId: patch.courseId,
      isShared: patch.isShared,
      partialCredit: patch.partialCredit,
    });

    return this.mapBankQuestionDto(updated);
  }

  public async deleteQuestion(
    id: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<{ deleted: boolean; id: string }> {
    const existing = this.store.getQuestion(id);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
    }
    await this.assertCanMutateQuestion(existing, auth, scope, 'Xóa');

    const deleted = await this.store.softDeleteQuestion(id);
    return { deleted, id };
  }

  // ===========================================================================
  // 2. MÃ ĐỀ & MA TRẬN SINH ĐỀ TỰ ĐỘNG (1..10 MÃ ĐỀ)
  // ===========================================================================

  public listPapers(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ExamPaperDto[] {
    const query = this.parse(ListExamPapersQuerySchema, rawQuery);
    const papers = this.store
      .listPapers({ courseId: query.courseId })
      .filter((p) => {
        if (scope.dataScope === 'A') return true;
        if (p.createdBy === auth.userId) return true;
        if (p.courseId) {
          const course = this.sprint2.getCourseById(p.courseId);
          if (course?.orgId) {
            const org = this.lmsStore.getOrganizationById(course.orgId);
            if (org && scope.canAccessOrg(org.id, org.materializedPath)) return true;
          }
        }
        // Mã đề dùng câu hỏi shared vẫn cho phép GV/CBQL tham khảo để gắn vào ca thi
        return p.questionIds.every((qid) => {
          const q = this.store.getQuestion(qid);
          return q ? this.canReadQuestion(q, auth, scope) : true;
        });
      })
      .filter((p) => matchesSearchText([p.code, p.title], query.search));

    return papers.map((p) => this.mapPaperDto(p));
  }

  public getPaper(
    paperId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ExamPaperDto {
    const paper = this.store.getPaper(paperId);
    if (!paper) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề thi.');
    }
    void auth;
    void scope;
    return this.mapPaperDto(paper);
  }

  public async generatePaper(
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<GenerateExamPapersResponseDto> {
    const data = this.parse(GenerateExamPaperSchema, rawBody);

    const accessiblePool = this.store
      .listAllQuestions({
        courseId: data.courseId ?? undefined,
      })
      .filter((q) => this.canReadQuestion(q, auth, scope));

    const effectiveRules: ExamMatrixRuleDto[] =
      data.rules && data.rules.length > 0
        ? data.rules.map((r) => ({
            topic: r.topic,
            difficulty: r.difficulty,
            type: r.type,
            count: r.count,
          }))
        : [
            {
              topic: data.topic,
              difficulty: data.difficulty,
              type: data.type,
              count: data.questionCount,
            },
          ];

    const paperCount = Math.min(10, Math.max(1, data.paperCount ?? 1));
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
    const batchSeed = `${Date.now()}-${auth.userId}`;
    const createdPapers: ExamPaperDto[] = [];

    for (let idx = 0; idx < paperCount; idx += 1) {
      const selectedIds: string[] = [];
      const selectedSet = new Set<string>();

      for (let ruleIdx = 0; ruleIdx < effectiveRules.length; ruleIdx += 1) {
        const rule = effectiveRules[ruleIdx];
        const matchingCandidates = accessiblePool.filter((q) => {
          if (selectedSet.has(q.id)) return false;
          if (rule.topic && q.topic !== rule.topic) return false;
          if (rule.difficulty && q.difficulty !== rule.difficulty) return false;
          if (rule.type && q.type !== rule.type) return false;
          return true;
        });

        if (matchingCandidates.length < rule.count) {
          throw new AppException(
            'EXAM_INSUFFICIENT_QUESTIONS',
            `Ngân hàng câu hỏi chỉ có ${matchingCandidates.length}/${rule.count} câu phù hợp cho quy tắc #${ruleIdx + 1}${
              rule.topic ? ` (chuyên đề "${rule.topic}")` : ''
            }${rule.difficulty ? ` [${rule.difficulty}]` : ''}${rule.type ? ` [${rule.type}]` : ''}.`,
            {
              ruleIndex: ruleIdx,
              rule,
              availableCount: matchingCandidates.length,
              requiredCount: rule.count,
            },
          );
        }

        const shuffledCandidates = deterministicShuffle(
          matchingCandidates,
          `${batchSeed}:paper-${idx}:rule-${ruleIdx}`,
        );
        const picked = shuffledCandidates.slice(0, rule.count);
        for (const q of picked) {
          selectedSet.add(q.id);
          selectedIds.push(q.id);
        }
      }

      const finalQuestionIds = data.shuffleQuestions
        ? deterministicShuffle(selectedIds, `${batchSeed}:paper-${idx}:finalOrder`)
        : selectedIds;

      const suffix = paperCount > 1 ? letters[idx] : undefined;
      const paperTitle = data.title
        ? paperCount > 1
          ? `${data.title} — Mã đề ${letters[idx]}`
          : data.title
        : null;

      const stored = await this.store.createPaper({
        questionIds: finalQuestionIds,
        title: paperTitle,
        courseId: data.courseId ?? null,
        matrixRules: effectiveRules,
        shuffleQuestions: data.shuffleQuestions,
        shuffleChoices: data.shuffleChoices,
        createdBy: auth.userId,
        codeSuffix: suffix,
      });

      createdPapers.push(this.mapPaperDto(stored));
    }

    const primary = createdPapers[0];
    return {
      ...primary,
      papers: createdPapers,
      paperCount: createdPapers.length,
    };
  }

  // ===========================================================================
  // 3. CA THI, TRANG HỌC VIÊN & GIÁM SÁT PROCTORING
  // ===========================================================================

  public listSessions(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ExamSessionDto[] | PaginatedResult<ExamSessionDto> {
    const query = this.parse(ListExamSessionsQuerySchema, rawQuery);
    const sessions = this.store
      .listSessions({
        classId: query.classId,
        status: query.status,
      })
      .filter((s) => {
        if (scope.dataScope === 'A') return true;
        const cls = this.sprint2.getClassById(s.classId);
        return this.canAccessClassInScope(cls, auth, scope);
      })
      .map((s) => this.mapSessionDto(s, true))
      .filter((dto) =>
        matchesSearchText(
          [dto.title, dto.classCode, dto.className, dto.courseTitle, dto.paperCode],
          query.search,
        ),
      );

    if (query.page !== undefined || query.limit !== undefined) {
      const page = query.page ?? 1;
      const limit = query.limit ?? 50;
      const totalItems = sessions.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / limit));
      const start = (page - 1) * limit;
      return paginated(sessions.slice(start, start + limit), {
        page,
        limit,
        totalItems,
        totalPages,
      });
    }

    return sessions;
  }

  public async getSession(
    sessionId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamSessionDto> {
    const session = this.store.getSession(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Xem chi tiết');
    return this.mapSessionDto(session, true);
  }

  public async createSession(
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamSessionDto> {
    const data = this.parse(CreateExamSessionSchema, rawBody);
    const cls = this.sprint2.getClassById(data.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Tạo');

    const created = await this.store.createSession({
      classId: data.classId,
      paperId: data.paperId,
      title: data.title,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      durationMinutes: data.durationMinutes,
      passingScorePct: data.passingScorePct,
      allowReviewAnswers: data.allowReviewAnswers,
      maxAttempts: data.maxAttempts,
      maxViolations: data.maxViolations,
      proctoringMode: data.proctoringMode,
      createdBy: auth.userId,
    });

    return this.mapSessionDto(created, true);
  }

  public async updateSession(
    sessionId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamSessionDto> {
    const existing = this.store.getSession(sessionId);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(existing.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Cập nhật');

    const patch = this.parse(UpdateExamSessionSchema, rawBody);
    const updated = await this.store.updateSession(sessionId, patch);
    return this.mapSessionDto(updated, true);
  }

  public async listLearnerSessions(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<LearnerExamSessionItemDto[]> {
    if (!ownsExam(auth.userId)) throw new AppException('DATA_SCOPE_FORBIDDEN');
    await this.autoSubmit.sweepExpiredAttempts();

    const query = this.parse(ListLearnerExamSessionsQuerySchema, rawQuery);
    const enrollments = this.sprint2
      .listEnrollmentsByLearner(auth.userId)
      .filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED')
      .filter((e) => !query.classId || e.classId === query.classId);

    const enrollmentByClass = new Map(enrollments.map((e) => [e.classId, e]));
    const classIds = Array.from(enrollmentByClass.keys());
    if (classIds.length === 0) return [];

    const sessions = this.store.listSessions({
      classIds,
      status: query.status,
    });

    const nowMs = Date.now();
    const items: LearnerExamSessionItemDto[] = [];

    for (const session of sessions) {
      const enrollment = enrollmentByClass.get(session.classId);
      if (!enrollment) continue;
      const cls = this.sprint2.getClassById(session.classId);
      if (!cls) continue;
      const course = this.sprint2.getCourseById(cls.courseId);
      const paper = this.store.getPaper(session.paperId);

      const effectiveStatus = this.store.resolveEffectiveSessionStatus(session, nowMs);
      const learnerAttempts = this.store.listAttemptsByLearner(auth.userId, session.id);

      const activeAttempt =
        learnerAttempts.find(
          (a) => a.status === 'IN_PROGRESS' && Date.parse(a.expiresAt) > nowMs,
        ) ?? null;

      const attemptsUsed = learnerAttempts.length;
      const remainingAttempts = Math.max(0, session.maxAttempts - attemptsUsed);

      const latestFinished =
        [...learnerAttempts]
          .reverse()
          .find((a) => a.status !== 'IN_PROGRESS') ?? null;

      let latestResultSummary: LearnerExamResultSummaryDto | null = null;
      if (latestFinished && latestFinished.result) {
        const requiresManual = Boolean(
          latestFinished.requiresManualGrading ||
            latestFinished.result.requiresManualGrading,
        );
        latestResultSummary = {
          attemptId: latestFinished.id,
          attemptNo: latestFinished.attemptNo,
          score: latestFinished.result.score,
          maxScore: latestFinished.result.maxScore,
          percentage: latestFinished.result.percentage,
          passed: !requiresManual && latestFinished.result.passed,
          status: latestFinished.status,
          requiresManualGrading: requiresManual,
          submittedAt: latestFinished.submittedAt,
        };
      }

      let canStart = false;
      let lockedReason: string | null = null;

      if (activeAttempt) {
        canStart = effectiveStatus === 'OPEN';
        if (!canStart) {
          lockedReason = 'Ca thi hiện đã đóng.';
        }
      } else if (effectiveStatus === 'SCHEDULED' || nowMs < Date.parse(session.startsAt)) {
        canStart = false;
        lockedReason = 'Ca thi chưa tới thời gian mở đề.';
      } else if (effectiveStatus === 'CLOSED' || nowMs > Date.parse(session.endsAt)) {
        canStart = false;
        lockedReason = 'Ca thi đã kết thúc thời gian làm bài.';
      } else if (remainingAttempts <= 0) {
        canStart = false;
        lockedReason = 'Bạn đã sử dụng hết số lượt thi tối đa của ca thi này.';
      } else {
        canStart = true;
      }

      const latestAttempt =
        learnerAttempts.length > 0 ? learnerAttempts[learnerAttempts.length - 1] : null;

      items.push({
        sessionId: session.id,
        id: session.id,
        title: session.title,
        classId: cls.id,
        classCode: cls.code,
        className: cls.name,
        courseId: course?.id,
        courseCode: course?.code,
        courseTitle: course?.title ?? '',
        enrollmentId: enrollment.id,
        paperId: session.paperId,
        paperCode: paper?.code,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        durationMinutes: session.durationMinutes,
        passingScorePct: session.passingScorePct,
        maxAttempts: session.maxAttempts,
        attemptsUsed,
        remainingAttempts,
        maxViolations: session.maxViolations,
        proctoringMode: session.proctoringMode,
        allowReviewAnswers: session.allowReviewAnswers,
        status: effectiveStatus,
        canStart,
        lockedReason,
        activeAttemptId: activeAttempt?.id ?? null,
        activeAttemptExpiresAt: activeAttempt?.expiresAt ?? null,
        latestAttemptId: latestAttempt?.id ?? null,
        latestResultSummary,
      });
    }

    return items;
  }

  public async listSessionAttempts(
    sessionId: string,
    rawQuery: Record<string, unknown>,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamSessionProctoringItemDto[]> {
    await this.autoSubmit.sweepExpiredAttempts();

    const session = this.store.getSession(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Giám sát');

    const statusFilter =
      typeof rawQuery?.status === 'string' && rawQuery.status.trim()
        ? this.parse(ExamAttemptStatusSchema, rawQuery.status.trim())
        : undefined;
    const requiresManualFilter =
      rawQuery?.requiresManualGrading !== undefined && rawQuery?.requiresManualGrading !== ''
        ? String(rawQuery.requiresManualGrading).toLowerCase() === 'true'
        : undefined;

    const paper = this.store.getPaper(session.paperId);
    const room = await this.proctoringBus?.readRoom?.(session.id);
    if (room) return room.attempts.filter((a) =>
      (!statusFilter || a.status === statusFilter) &&
      (requiresManualFilter === undefined || a.requiresManualGrading === requiresManualFilter));
    return this.store
      .listAttemptsBySession(session.id)
      .filter((a) => !statusFilter || a.status === statusFilter)
      .filter(
        (a) =>
          requiresManualFilter === undefined ||
          a.requiresManualGrading === requiresManualFilter,
      )
      .map((a) => this.mapProctoringItemDto(a, session, paper));
  }

  public async getSessionMonitor(
    sessionId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamSessionMonitorDto> {
    await this.autoSubmit.sweepExpiredAttempts();

    const session = this.store.getSession(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Giám sát phòng thi');

    const paper = this.store.getPaper(session.paperId);
    const room = await this.proctoringBus?.readRoom?.(session.id);
    if (room) {
      const dto = this.mapSessionDto(session, true);
      if (dto.stats) {
        dto.stats.inProgressCount = room.counters.inProgress;
        dto.stats.submittedCount = room.counters.submitted;
        dto.stats.suspendedCount = room.counters.suspended;
        dto.stats.pendingGradingCount = room.counters.pendingEssayGrading;
        dto.stats.passedCount = room.attempts.filter((a) => a.passed).length;
      }
      return { session: dto, serverNow: new Date().toISOString(), ...room };
    }
    const items = this.store
      .listAttemptsBySession(session.id)
      .map((a) => this.mapProctoringItemDto(a, session, paper));

    return {
      session: this.mapSessionDto(session, true),
      serverNow: new Date().toISOString(),
      counters: this.store.getSessionCounters(session.id),
      attempts: items,
    };
  }

  public async suspendAttempt(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<RecordExamViolationResponseDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    const session = this.store.getSession(attempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Đình chỉ lượt thi');

    if (!ownsExam(attempt.learnerId)) throw new AppException('DATA_SCOPE_FORBIDDEN');
    const body = this.parse(SuspendExamAttemptSchema, rawBody);
    if (attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED' ||
        this.store.isSubmitting(attemptId)) {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }

    await this.answerBuffer.flushAttempt(attempt.id, true);
    this.autoSubmit.cancelAttemptExpiry(attempt.id);

    const nowIso = new Date().toISOString();
    const suspended = await this.store.suspendAttemptManually({
      attemptId: attempt.id,
      suspendedAt: nowIso,
    });

    await this.auditLogService.append({
      ...actor,
      category: 'EXAM',
      action: 'REVOKE',
      targetType: 'EXAM_ATTEMPT',
      targetId: suspended.id,
      targetLabel: `Giám thị đình chỉ lượt thi #${suspended.attemptNo} của thí sinh ${suspended.learnerId}`,
      changesDiff: {
        summary: body.reason ?? 'Đình chỉ bài thi do vi phạm quy chế phòng thi.',
        before: { status: attempt.status, violationCount: attempt.violationCount },
        after: { status: 'SUSPENDED', violationCount: suspended.violationCount },
      },
      outcome: 'SUCCESS',
    });

    this.publishProctoringEvent(suspended.id, 'SUSPENDED', {
      reason: body.reason?.trim() || 'Giám thị đình chỉ bài thi do vi phạm quy chế phòng thi.',
      suspendedBy: 'PROCTOR',
    });

    const lastVio = this.store.getLastViolationByAttempt(suspended.id);
    return {
      attemptId: suspended.id,
      violationCount: suspended.violationCount,
      maxViolations: session.maxViolations,
      remainingBeforeSuspend: 0,
      status: suspended.status,
      suspended: true,
      lastViolationType: lastVio?.violationType,
      recordedAt: nowIso,
    };
  }

  // ===========================================================================
  // 4. PHÒNG THI TRỰC TUYẾN: START, RESUME, SAVE BUFFER, VIOLATIONS, SUBMIT, RESULT
  // ===========================================================================

  public async start(
    sessionId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<ExamStartDto> {
    if (!ownsExam(auth.userId)) throw new AppException('DATA_SCOPE_FORBIDDEN');
    const data = this.parse(StartExamSchema, rawBody);
    const session = this.store.getSession(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }

    const enrollment = this.sprint2.getEnrollmentById(data.enrollmentId);
    if (!enrollment) {
      throw new AppException('ENROLLMENT_NOT_ACTIVE');
    }
    if (enrollment.learnerId !== auth.userId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Hồ sơ ghi danh này không thuộc tài khoản của bạn.',
      );
    }
    if (
      enrollment.classId !== session.classId ||
      (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')
    ) {
      throw new AppException('ENROLLMENT_NOT_ACTIVE');
    }

    const nowMs = Date.now();
    // Quét auto-submit trước để những lượt IN_PROGRESS đã hết giờ của thí sinh này được chốt trạng thái
    const priorAttempts = this.store.listAttemptsByLearner(auth.userId, session.id);
    let refreshNeeded = false;
    for (const prior of priorAttempts) {
      if (prior.status === 'IN_PROGRESS' && Date.parse(prior.expiresAt) <= nowMs) {
        await this.autoSubmit.autoSubmitIfExpired(prior.id, nowMs);
        refreshNeeded = true;
      }
    }

    // Kiểm tra trạng thái mở của ca thi
    if (session.status === 'CLOSED') {
      throw new AppException('EXAM_SESSION_NOT_OPEN', 'Ca thi đã đóng.');
    }
    if (nowMs < Date.parse(session.startsAt)) {
      throw new AppException('EXAM_SESSION_NOT_OPEN', 'Ca thi hiện chưa tới giờ mở đề.');
    }
    if (nowMs > Date.parse(session.endsAt)) {
      throw new AppException(
        'EXAM_SESSION_NOT_OPEN',
        'Ca thi đã kết thúc thời gian dự thi.',
      );
    }

    const paper = this.store.getPaper(session.paperId);
    if (!paper) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề của ca thi.');
    }

    const refreshedAttempts = refreshNeeded
      ? this.store.listAttemptsByLearner(auth.userId, session.id)
      : priorAttempts;

    // 1. Hỗ trợ Resume lượt thi IN_PROGRESS còn hạn khi thí sinh F5 / đổi thiết bị / rớt mạng vào lại
    const resumable = refreshedAttempts.find(
      (a) => a.status === 'IN_PROGRESS' && Date.parse(a.expiresAt) > nowMs,
    );
    if (resumable) {
      this.autoSubmit.scheduleAttemptExpiry(resumable.id, resumable.expiresAt);
      return this.buildExamStartDto(resumable, session, paper, true);
    }

    // 2. Nếu không có lượt đang thi dở, kiểm tra giới hạn maxAttempts
    if (refreshedAttempts.length >= session.maxAttempts) {
      const latest = refreshedAttempts[refreshedAttempts.length - 1];
      if (latest?.status === 'SUSPENDED' && session.maxAttempts === 1) {
        throw new AppException('EXAM_ATTEMPT_SUSPENDED');
      }
      throw new AppException('EXAM_MAX_ATTEMPTS_REACHED');
    }

    // 3. Khởi tạo lượt thi mới với thứ tự câu hỏi đã xáo trộn riêng cho thí sinh
    const orderedQuestionIds = paper.shuffleQuestions
      ? deterministicShuffle(paper.questionIds, `${session.id}:${auth.userId}:${refreshedAttempts.length + 1}:${nowMs}`)
      : paper.questionIds;

    const created = await this.store.createAttempt({
      session,
      learnerId: auth.userId,
      enrollmentId: enrollment.id,
      paperQuestionOrder: orderedQuestionIds,
      nowMs,
    });

    this.autoSubmit.scheduleAttemptExpiry(created.id, created.expiresAt);
    const roomAttempt = this.mapAttemptDto(created, session);
    this.publishProctoringEvent({ attempt: created, session, paper, roomAttempt }, 'STARTED');
    return this.buildExamStartDto(created, session, paper, false, roomAttempt);
  }

  public async getAttempt(
    attemptId: string,
    auth: AuthenticatedUserContext,
  ): Promise<ExamStartDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.learnerId !== auth.userId || !ownsExam(attempt.learnerId)) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Bạn không được phép truy cập lượt làm bài thi của thí sinh khác.',
      );
    }

    const nowMs = Date.now();
    if (attempt.status === 'IN_PROGRESS' && Date.parse(attempt.expiresAt) <= nowMs) {
      await this.autoSubmit.autoSubmitIfExpired(attempt.id, nowMs);
    }

    const latestAttempt = this.store.getAttempt(attemptId)!;
    const session = this.store.getSession(latestAttempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const paper = this.store.getPaper(session.paperId);
    if (!paper) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề thi.');
    }

    return this.buildExamStartDto(latestAttempt, session, paper, true);
  }

  public async saveAnswers(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<SaveExamAnswersResponseDto> {
    const attempt = this.store.getAnswerSyncContext(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.learnerId !== auth.userId || !ownsExam(attempt.learnerId)) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Bạn không được phép gửi đáp án cho lượt thi của thí sinh khác.',
      );
    }

    if (attempt.status === 'SUSPENDED') {
      throw new AppException('EXAM_ATTEMPT_SUSPENDED');
    }
    if (attempt.status === 'SUBMITTED' || this.store.isSubmitting(attemptId)) {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }
    if (attempt.status === 'AUTO_SUBMITTED') {
      throw new AppException('EXAM_TIME_EXPIRED');
    }

    const nowMs = Date.now();
    const expiresMs = Date.parse(attempt.expiresAt);
    if (Number.isFinite(expiresMs) && nowMs > expiresMs) {
      // Hết giờ làm bài: tự động auto-submit phần đáp án hợp lệ đã lưu trước đó và trả 410 EXAM_TIME_EXPIRED!
      await this.autoSubmit.autoSubmitIfExpired(attempt.id, nowMs);
      throw new AppException('EXAM_TIME_EXPIRED');
    }

    const data = this.parse(SaveExamAnswersSchema, rawBody);

    // Chỉ nhận các questionId thuộc đề của lượt thi này để chống nhồi câu hỏi lạ
    const allowedQuestionIds = new Set(
      attempt.paperQuestionOrder.length > 0
        ? attempt.paperQuestionOrder
        : (this.store.getPaper(this.store.getSession(attempt.sessionId)?.paperId)?.questionIds ??
            []),
    );

    const sanitizedAnswers: Record<string, unknown> = {};
    for (const [qid, ansVal] of Object.entries(data.answers ?? {})) {
      if (allowedQuestionIds.size === 0 || allowedQuestionIds.has(qid)) {
        sanitizedAnswers[qid] = ansVal;
      }
    }

    const sanitizedFlags =
      data.flaggedQuestionIds !== undefined
        ? data.flaggedQuestionIds.filter(
            (qid) => allowedQuestionIds.size === 0 || allowedQuestionIds.has(qid),
          )
        : undefined;

    const serverNow = new Date(nowMs).toISOString();
    const buffered = this.answerBuffer.bufferAnswers({
      attemptId: attempt.id,
      existingFlaggedQuestionIds: attempt.flaggedQuestionIds,
      answers: sanitizedAnswers,
      flaggedQuestionIds: sanitizedFlags,
      syncSource: data.syncSource,
      savedAt: serverNow,
    });

    if (process.env.EXAM_CLUSTER_ID) await this.answerBuffer.confirmMirror(attempt.id);
    const remainingSeconds = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));

    return {
      attemptId: attempt.id,
      savedAt: buffered.savedAt,
      serverNow,
      expiresAt: attempt.expiresAt,
      remainingSeconds,
      answerCount: buffered.answerCount,
      flaggedQuestionIds: buffered.flaggedQuestionIds,
    };
  }

  public async recordViolation(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    actor: AuditActorContext,
  ): Promise<RecordExamViolationResponseDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.learnerId !== auth.userId || !ownsExam(attempt.learnerId)) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Không thể ghi nhận vi phạm cho lượt thi của thí sinh khác.',
      );
    }

    if (attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED' ||
        this.store.isSubmitting(attemptId)) {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }

    const session = this.store.getSession(attempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }

    if (attempt.status === 'SUSPENDED') {
      return {
        attemptId: attempt.id,
        violationCount: attempt.violationCount,
        maxViolations: session.maxViolations,
        remainingBeforeSuspend: 0,
        status: 'SUSPENDED',
        suspended: true,
      };
    }

    const data = this.parse(RecordExamViolationSchema, rawBody);
    const maxViolations = Math.max(1, session.maxViolations ?? 3);
    const autoSuspendThreshold =
      session.proctoringMode === 'BROWSER_GUARD' ? maxViolations : null;

    // Flush buffer trước phòng trường hợp chạm ngưỡng lần 3 bị đình chỉ ngay
    if (
      autoSuspendThreshold !== null &&
      attempt.violationCount + 1 >= autoSuspendThreshold
    ) {
      await this.answerBuffer.flushAttempt(attempt.id, true);
      this.autoSubmit.cancelAttemptExpiry(attempt.id);
    }

    const nowIso = new Date().toISOString();
    const recorded = await this.store.recordViolationAndMaybeSuspend({
      attemptId: attempt.id,
      learnerId: auth.userId,
      violationType: data.violationType,
      details: data.details ?? null,
      occurredAt: nowIso,
      autoSuspendThreshold,
    });

    if (recorded.newlySuspended) {
      await this.auditLogService.append({
        ...actor,
        category: 'EXAM',
        action: 'REVOKE',
        targetType: 'EXAM_ATTEMPT',
        targetId: attempt.id,
        targetLabel: `BROWSER_GUARD tự động đình chỉ bài thi (SUSPENDED) do vi phạm quy chế lần ${recorded.attempt.violationCount}/${maxViolations} (${data.violationType})`,
        changesDiff: {
          summary: 'Tự động đình chỉ lượt thi khi chạm ngưỡng vi phạm tối đa BROWSER_GUARD.',
          before: { status: 'IN_PROGRESS', violationCount: attempt.violationCount },
          after: {
            status: 'SUSPENDED',
            violationCount: recorded.attempt.violationCount,
            lastViolationType: data.violationType,
          },
        },
        outcome: 'SUCCESS',
      });
    }

    const isSuspended = recorded.attempt.status === 'SUSPENDED';
    if (recorded.newlySuspended) {
      this.publishProctoringEvent(recorded.attempt.id, 'SUSPENDED', {
        reason: `Vượt ngưỡng số lần vi phạm quy chế phòng thi (${recorded.attempt.violationCount}/${maxViolations} lần).`,
        suspendedBy: 'SYSTEM_AUTO',
      });
    } else {
      this.publishProctoringEvent(recorded.attempt.id, 'VIOLATION');
    }
    return {
      attemptId: recorded.attempt.id,
      violationCount: recorded.attempt.violationCount,
      maxViolations,
      remainingBeforeSuspend: isSuspended
        ? 0
        : Math.max(0, maxViolations - recorded.attempt.violationCount),
      status: recorded.attempt.status,
      suspended: isSuspended,
      lastViolationType: data.violationType,
      recordedAt: recorded.violation.occurredAt,
    };
  }

  public async submit(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<ExamAttemptResultDto> {
    const attempt = this.store.getAnswerSyncContext(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.learnerId !== auth.userId || !ownsExam(attempt.learnerId)) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Bạn không được phép nộp bài thi của thí sinh khác.',
      );
    }

    if (attempt.status === 'SUSPENDED') {
      throw new AppException('EXAM_ATTEMPT_SUSPENDED');
    }
    if (attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED' ||
        this.store.isSubmitting(attemptId)) {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }

    const session = this.store.getSession(attempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const paper = this.store.getPaper(session.paperId);
    if (!paper) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề thi.');
    }

    const nowMs = Date.now();
    const expiresMs = Date.parse(attempt.expiresAt);
    // Nếu thí sinh bấm nộp khi đã quá hạn expiresAt, không nhận thêm đáp án mới gửi kèm sau giờ
    // mà tự động auto-submit các đáp án đã lưu hợp lệ trong Buffer trước giờ hết hạn
    if (Number.isFinite(expiresMs) && nowMs > expiresMs) {
      await this.autoSubmit.autoSubmitIfExpired(attempt.id, nowMs);
      throw new AppException('EXAM_TIME_EXPIRED');
    }

    const body =
      rawBody !== undefined && rawBody !== null
        ? this.parse(SubmitExamSchema, rawBody)
        : {};

    if (
      (body.answers && Object.keys(body.answers).length > 0) ||
      body.flaggedQuestionIds !== undefined
    ) {
      const allowedQuestionIds = new Set(
        attempt.paperQuestionOrder.length ? attempt.paperQuestionOrder : paper.questionIds,
      );
      const cleanFinalAnswers: Record<string, unknown> = {};
      for (const [qid, val] of Object.entries(body.answers ?? {})) {
        if (allowedQuestionIds.has(qid)) {
          cleanFinalAnswers[qid] = val;
        }
      }
      const cleanFinalFlags = body.flaggedQuestionIds?.filter((qid) =>
        allowedQuestionIds.has(qid),
      );

      this.answerBuffer.bufferAnswers({
        attemptId: attempt.id,
        existingFlaggedQuestionIds: attempt.flaggedQuestionIds,
        answers: cleanFinalAnswers,
        flaggedQuestionIds: cleanFinalFlags,
        syncSource: 'REALTIME',
      });
    }

    this.autoSubmit.cancelAttemptExpiry(attempt.id);
    // Flush cưỡng bức 100% đáp án từ Buffer xuống Store trước khi chấm điểm
    await this.answerBuffer.flushAttempt(attempt.id, true);

    const finalized = await this.store.submit(attempt, paper, session.passingScorePct);

    // Phát bản ghi vừa chốt trước khi chờ trao XP, tránh đọc và sao chép lại toàn bộ bài.
    this.publishProctoringEvent({ attempt: finalized, session, paper }, 'SUBMITTED');
    await this.gamification.examGraded(finalized);
    return this.mapAttemptResultDto(finalized, session);
  }

  public async result(
    attemptId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamAttemptResultDto> {
    let attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }

    if (!ownsExam(attempt.learnerId)) throw new AppException('DATA_SCOPE_FORBIDDEN');
    if (attempt.status === 'IN_PROGRESS' && Date.parse(attempt.expiresAt) <= Date.now()) {
      await this.autoSubmit.autoSubmitIfExpired(attempt.id);
      attempt = this.store.getAttempt(attemptId)!;
    }

    const latestAttempt = attempt;
    const session = this.store.getSession(latestAttempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }

    const isOwnerLearner = latestAttempt.learnerId === auth.userId;
    let isPrivilegedViewer = false;

    if (!isOwnerLearner) {
      if (auth.activeRole === 'HV' || scope.dataScope === 'S') {
        throw new AppException(
          'DATA_SCOPE_FORBIDDEN',
          'Bạn không được phép xem kết quả bài thi của học viên khác.',
        );
      }
      const cls = this.sprint2.getClassById(session.classId);
      await this.assertCanManageClassInScope(cls, auth, scope, 'Xem kết quả bài thi');
      isPrivilegedViewer = true;
    }

    if (!latestAttempt.result) {
      if (latestAttempt.status === 'SUSPENDED') {
        throw new AppException('EXAM_ATTEMPT_SUSPENDED');
      }
      throw new AppException('VALIDATION_ERROR', 'Bài thi chưa được nộp.');
    }

    return this.mapAttemptResultDto(latestAttempt, session, isPrivilegedViewer);
  }

  // ===========================================================================
  // 5. BÁO LỖI CÂU HỎI TỪ PHÒNG THI & XỬ LÝ TẠI NGÂN HÀNG ĐỀ
  // ===========================================================================

  public async reportQuestionIssue(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<ExamQuestionReportDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.learnerId !== auth.userId || !ownsExam(attempt.learnerId)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }

    const data = this.parse(ReportExamQuestionSchema, rawBody);
    const validIds = attempt.paperQuestionOrder.length > 0
      ? attempt.paperQuestionOrder
      : this.store.getPaper(this.store.getSession(attempt.sessionId)?.paperId)?.questionIds;
    if (!validIds?.includes(data.questionId)) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Câu hỏi báo lỗi không nằm trong đề thi của lượt làm bài hiện tại.',
      );
    }

    if (!this.store.getQuestion(data.questionId)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi cần báo lỗi.');
    }
    const created = await this.store.createQuestionReport({
      questionId: data.questionId,
      attemptId: attempt.id,
      sessionId: attempt.sessionId,
      reporterId: auth.userId,
      reason: data.reason,
      description: data.details ?? null,
    });

    return this.mapQuestionReportDto(created);
  }

  private canAccessQuestionReport(
    report: StoredExamQuestionReport,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (scope.dataScope === 'A') return true;
    // Phản ánh chứa danh tính thí sinh và mã lượt thi. Quyền với câu hỏi
    // dùng chung không thay thế được quyền với lớp tổ chức ca thi.
    const session = this.store.getSession(report.sessionId);
    return !!session && this.canAccessClassInScope(
      this.sprint2.getClassById(session.classId), auth, scope,
    );
  }

  public async listQuestionReports(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamQuestionReportDto[]> {
    const query = this.parse(ListExamQuestionReportsQuerySchema, rawQuery);
    const reports = await this.store.listQuestionReports(query);
    return reports
      .filter((r) => this.canAccessQuestionReport(r, auth, scope))
      .map((r) => this.mapQuestionReportDto(r));
  }

  public async resolveQuestionReport(
    reportId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamQuestionReportDto> {
    const report = await this.store.getQuestionReport(reportId);
    if (!report) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy phản ánh báo lỗi câu hỏi.');
    }

    if (!this.canAccessQuestionReport(report, auth, scope)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN', 'Phản ánh nằm ngoài phạm vi lớp học được quản lý.');
    }

    const data = this.parse(ResolveExamQuestionReportSchema, rawBody);
    const resolved = await this.store.resolveQuestionReport(reportId, {
      status: data.status ?? 'RESOLVED',
      resolvedBy: auth.userId,
      resolvedNote: data.resolutionNote ?? null,
    });

    return this.mapQuestionReportDto(resolved);
  }

  // ===========================================================================
  // 6. CHẤM ĐIỂM CÂU HỎI TỰ LUẬN TRONG ĐỀ THI (ESSAY MANUAL GRADING)
  // ===========================================================================

  public async getAttemptForGrading(
    attemptId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamEssayGradingDetailDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.status === 'IN_PROGRESS' && Date.parse(attempt.expiresAt) <= Date.now()) {
      await this.autoSubmit.autoSubmitIfExpired(attempt.id);
    }

    const latestAttempt = this.store.getAttempt(attemptId)!;
    const session = this.store.getSession(latestAttempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    const checkedCls = await this.assertCanManageClassInScope(
      cls,
      auth,
      scope,
      'Chấm bài tự luận ca thi',
    );

    if (
      latestAttempt.status !== 'SUBMITTED' &&
      latestAttempt.status !== 'AUTO_SUBMITTED'
    ) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Chỉ có thể chấm tự luận cho bài thi đã nộp (SUBMITTED / AUTO_SUBMITTED).',
      );
    }

    const paper = this.store.getPaper(session.paperId);
    const orderedIds =
      latestAttempt.paperQuestionOrder.length > 0
        ? latestAttempt.paperQuestionOrder
        : (paper?.questionIds ?? []);

    const answerRecordsByQ = new Map(
      this.store.getAttemptAnswerRecords(latestAttempt.id).map((r) => [r.questionId, r]),
    );
    const detailByQ = new Map(
      (latestAttempt.result?.details ?? []).map((d) => [d.questionId, d]),
    );

    const essayQuestions: ExamEssayGradingQuestionItemDto[] = [];
    let objectiveScore = 0;
    let essayScore = 0;

    for (const qid of orderedIds) {
      const q = this.store.getQuestion(qid);
      if (!q) continue;
      const ansRec = answerRecordsByQ.get(qid);
      const resDetail = detailByQ.get(qid);

      if (q.type === 'ESSAY') {
        const earned =
          ansRec?.earnedPoints !== null && ansRec?.earnedPoints !== undefined
            ? ansRec.earnedPoints
            : !latestAttempt.requiresManualGrading && resDetail
              ? resDetail.earnedPoints
              : null;
        if (earned !== null) {
          essayScore += earned;
        }
        essayQuestions.push({
          questionId: q.id,
          topic: q.topic,
          type: q.type,
          stem: q.stem,
          points: q.points,
          learnerAnswer:
            latestAttempt.answers[q.id] !== undefined
              ? latestAttempt.answers[q.id]
              : (ansRec?.answer ?? ''),
          earnedPoints: earned,
          feedback: ansRec?.graderFeedback ?? resDetail?.feedback ?? null,
          explanation: q.explanation,
        });
      } else {
        objectiveScore += resDetail?.earnedPoints ?? ansRec?.earnedPoints ?? 0;
      }
    }

    const learner = this.lmsStore.findUserRecordById(latestAttempt.learnerId);

    return {
      attemptId: latestAttempt.id,
      sessionId: session.id,
      sessionTitle: session.title,
      classId: checkedCls.id,
      classCode: checkedCls.code,
      className: checkedCls.name,
      learnerId: latestAttempt.learnerId,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      status: latestAttempt.status,
      requiresManualGrading: latestAttempt.requiresManualGrading,
      objectiveScore: Math.round(objectiveScore * 100) / 100,
      essayScore: Math.round(essayScore * 100) / 100,
      score: latestAttempt.result?.score ?? Math.round((objectiveScore + essayScore) * 100) / 100,
      maxScore: latestAttempt.result?.maxScore ?? paper?.totalPoints ?? 10,
      submittedAt: latestAttempt.submittedAt,
      essayQuestions,
    };
  }

  public async gradeEssay(
    attemptId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ExamAttemptResultDto> {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (attempt.status === 'IN_PROGRESS' && Date.parse(attempt.expiresAt) <= Date.now()) {
      await this.autoSubmit.autoSubmitIfExpired(attempt.id);
    }

    const latestAttempt = this.store.getAttempt(attemptId)!;
    const session = this.store.getSession(latestAttempt.sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }
    const cls = this.sprint2.getClassById(session.classId);
    await this.assertCanManageClassInScope(cls, auth, scope, 'Chấm điểm câu hỏi tự luận');

    if (
      latestAttempt.status !== 'SUBMITTED' &&
      latestAttempt.status !== 'AUTO_SUBMITTED'
    ) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Chỉ có thể chấm tự luận cho bài thi đã nộp.',
      );
    }

    const data = this.parse(GradeExamEssaySchema, rawBody);
    const paper = this.store.getPaper(session.paperId);
    const orderedIds =
      latestAttempt.paperQuestionOrder.length > 0
        ? latestAttempt.paperQuestionOrder
        : (paper?.questionIds ?? []);

    const questions = orderedIds
      .map((qid) => this.store.getQuestion(qid))
      .filter((q): q is StoredExamQuestion => Boolean(q));
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    const essayGradesInput: Array<{
      questionId: string;
      earnedPoints: number;
      isCorrect: boolean;
      feedback: string | null;
    }> = [];

    for (const gradeItem of data.grades) {
      const q = questionMap.get(gradeItem.questionId);
      if (!q) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Câu hỏi '${gradeItem.questionId}' không thuộc đề thi của lượt làm bài này.`,
        );
      }
      if (q.type !== 'ESSAY') {
        throw new AppException(
          'VALIDATION_ERROR',
          `Câu hỏi '${gradeItem.questionId}' thuộc dạng '${q.type}', không phải câu tự luận (ESSAY).`,
        );
      }
      if (gradeItem.earnedPoints > q.points) {
        throw new AppException(
          'VALIDATION_ERROR',
          `Điểm chấm (${gradeItem.earnedPoints}) không được vượt quá thang điểm tối đa của câu hỏi (${q.points}).`,
        );
      }
      const roundedPts = Math.round(gradeItem.earnedPoints * 100) / 100;
      essayGradesInput.push({
        questionId: q.id,
        earnedPoints: roundedPts,
        isCorrect: roundedPts > 0,
        feedback: gradeItem.feedback?.trim() || null,
      });
    }

    const existingRecords = this.store.getAttemptAnswerRecords(latestAttempt.id);
    const mergedRecordsMap = new Map(existingRecords.map((r) => [r.questionId, { ...r }]));
    const nowIso = new Date().toISOString();

    for (const eg of essayGradesInput) {
      const prev = mergedRecordsMap.get(eg.questionId);
      mergedRecordsMap.set(eg.questionId, {
        attemptId: latestAttempt.id,
        questionId: eg.questionId,
        answer: prev?.answer ?? latestAttempt.answers[eg.questionId] ?? '',
        isFlagged: prev?.isFlagged ?? false,
        earnedPoints: eg.earnedPoints,
        isCorrect: eg.isCorrect,
        graderFeedback: eg.feedback,
        savedAt: prev?.savedAt ?? nowIso,
      });
    }

    const regraded = gradeExamAttemptQuestions({
      questions,
      answers: latestAttempt.answers,
      passingScorePct: session.passingScorePct,
      existingAnswerRecords: Array.from(mergedRecordsMap.values()),
    });

    const updatedAttempt = await this.store.updateAttemptEssayGrading({
      attemptId: latestAttempt.id,
      requiresManualGrading: regraded.requiresManualGrading,
      gradedBy: auth.userId,
      gradedAt: nowIso,
      result: regraded.result,
      essayGrades: essayGradesInput,
    });

    await this.gamification.examGraded(updatedAttempt);
    return this.mapAttemptResultDto(updatedAttempt, session, true);
  }
}
