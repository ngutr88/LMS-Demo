import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { z } from 'zod';
import { examPoolLimits, postgresConnectionTimeout, warmExamPool } from './postgres-config';
import {
  DEFAULT_EXAM_DURATION_MINUTES,
  DEFAULT_EXAM_MAX_ATTEMPTS,
  DEFAULT_EXAM_MAX_VIOLATIONS,
  DEFAULT_EXAM_PASSING_SCORE_PCT,
  DEFAULT_EXAM_PROCTORING_MODE,
  generateUuidV7,
  type ExamAttemptStatus,
  type ExamChoiceDto,
  type ExamDifficulty,
  type ExamMatrixRuleDto,
  type ExamProctoringMode,
  type ExamQuestionType,
  type ExamSessionStatus,
  type ExamViolationType,
  type MatchingPairDto,
  type QuestionReportStatus,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import { gradeExamAttemptQuestions } from '../modules/exams/exam-grading.util';
import { startExamTiming } from '../modules/exams/exam-timing';
import {
  createSprint4SeedSnapshot,
  type StoredExamAttemptAnswerRecord,
  type StoredExamAttemptRecord,
  type StoredExamAttemptResult,
  type StoredExamPaperRecord,
  type StoredExamQuestionRecord,
  type StoredExamQuestionReportRecord,
  type StoredExamSessionRecord,
  type StoredExamViolationRecord,
} from './sprint4-seed-data';

export type StoredExamQuestion = StoredExamQuestionRecord;
export type StoredExamPaper = StoredExamPaperRecord;
export type StoredExamSession = StoredExamSessionRecord;
export type StoredExamAttempt = StoredExamAttemptRecord & {
  answers: Record<string, unknown>;
};
export type StoredExamAttemptAnswer = StoredExamAttemptAnswerRecord;
export type StoredExamViolation = StoredExamViolationRecord;
export type StoredExamQuestionReport = StoredExamQuestionReportRecord;

const reportUuid = z.string().uuid();
const reportColumns = `id, question_id, attempt_id, session_id, reporter_id, reason,
  description, status, resolved_by, resolved_note, created_at, resolved_at`;

export interface BatchUpsertExamAnswerItem {
  attemptId: string;
  questionId: string;
  answer: unknown;
  isFlagged?: boolean;
  earnedPoints?: number | null;
  isCorrect?: boolean | null;
  graderFeedback?: string | null;
  savedAt?: string;
}

type Submission = {
  attemptId: string;
  status: 'SUBMITTED' | 'AUTO_SUBMITTED';
  submittedAt: string;
  requiresManualGrading: boolean;
  result: StoredExamAttemptResult;
  gradedBy?: string | null;
  gradedAt?: string | null;
  gradedAnswers?: Array<{
    questionId: string;
    earnedPoints: number | null;
    isCorrect: boolean | null;
    graderFeedback?: string | null;
  }>;
};

type PendingSubmission = {
  input: Submission;
  endQueue?: () => void;
  resolve: () => void;
  reject: (reason: unknown) => void;
};

type PendingStart = {
  record: StoredExamAttemptRecord;
  endQueue?: () => void;
  resolve: () => void;
  reject: (reason: unknown) => void;
};

// Tách lô do lỗi ràng buộc chỉ phát sinh truy vấn mới, không xếp hàng lại.
function dequeueBatch<T extends PendingStart | PendingSubmission>(queue: T[], limit = queue.length) {
  const batch = queue.splice(0, limit);
  for (const item of batch) item.endQueue?.();
  return batch;
}

function timedPg<T>(name: string, run: () => Promise<T>): Promise<T> {
  const end = startExamTiming(name);
  if (!end) return run();
  try {
    return run().finally(end);
  } catch (error) {
    end();
    throw error;
  }
}

// Đo từ lúc gọi pg, sau khi đã dựng tham số. Pool.query gồm cả chờ kết nối.
function timedQuery<T extends QueryResultRow = QueryResultRow>(
  db: Pool | PoolClient, name: string, sql: string, params?: unknown[],
) {
  return timedPg(name, () => params ? db.query<T>(sql, params) : db.query<T>(sql));
}

@Injectable()
export class ExamStoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExamStoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private questionsById = new Map<string, StoredExamQuestionRecord>();
  private questions: StoredExamQuestionRecord[] = [];
  private papers: StoredExamPaperRecord[] = [];
  private papersById = new Map<string, StoredExamPaperRecord>();
  private sessionsById = new Map<string, StoredExamSessionRecord>();
  private sessions: StoredExamSessionRecord[] = [];
  private attempts: StoredExamAttemptRecord[] = [];
  private readonly attemptById = new Map<string, StoredExamAttemptRecord>();
  private readonly pendingSubmissions = new Set<string>();
  private readonly starts: PendingStart[] = [];
  private readonly attemptsByCandidate = new Map<string, StoredExamAttemptRecord[]>();
  private readonly attemptsBySession = new Map<string, StoredExamAttemptRecord[]>();
  private attemptAnswers = new Map<string, Map<string, StoredExamAttemptAnswerRecord>>();
  private violations: StoredExamViolationRecord[] = [];
  private questionReports: StoredExamQuestionReportRecord[] = [];

  constructor() {
    this.resetToSeed();
  }

  private get activePool(): Pool | null {
    return this.storageMode === 'postgres' ? this.pgPool : null;
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  private iso(value: unknown, fallback?: string): string {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
    }
    return fallback ?? new Date().toISOString();
  }

  private nullableIso(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
    }
    return null;
  }

  private cloneValue<T>(value: T): T {
    if (value === null || value === undefined || typeof value !== 'object') {
      return value;
    }
    // Dạng phổ biến là mảng mã lựa chọn hoặc ánh xạ các cặp ghép.
    if (Array.isArray(value)) return value.map((item) => this.cloneValue(item)) as T;
    const copy = { ...value };
    for (const key of Object.keys(copy) as Array<keyof T>) {
      const item = copy[key];
      if (item && typeof item === 'object') copy[key] = this.cloneValue(item);
    }
    return copy;
  }

  private cloneResult(value: StoredExamAttemptResult): StoredExamAttemptResult {
    return { ...value, details: value.details.map((detail) => ({ ...detail })) };
  }

  private cloneQuestion(q: StoredExamQuestionRecord): StoredExamQuestionRecord {
    return {
      ...q,
      choices: q.choices.map((c) => ({ ...c })),
      matchingPairs: q.matchingPairs.map((m) => ({ ...m })),
      correctAnswer: this.cloneValue(q.correctAnswer),
    };
  }

  private clonePaper(p: StoredExamPaperRecord): StoredExamPaperRecord {
    return {
      ...p,
      questionIds: [...p.questionIds],
      matrixRules: p.matrixRules.map((r) => ({ ...r })),
    };
  }

  private cloneSession(s: StoredExamSessionRecord): StoredExamSessionRecord {
    return { ...s };
  }

  private buildAttemptWithAnswers(a: StoredExamAttemptRecord): StoredExamAttempt {
    const answerMap = this.attemptAnswers.get(a.id);
    const answers: Record<string, unknown> = {};
    if (answerMap) {
      for (const [qid, rec] of answerMap.entries()) {
        answers[qid] = this.cloneValue(rec.answer);
      }
    }
    return {
      ...a,
      paperQuestionOrder: [...a.paperQuestionOrder],
      flaggedQuestionIds: [...a.flaggedQuestionIds],
      result: a.result ? this.cloneResult(a.result) : null,
      answers,
    };
  }

  public resetToSeed(): void {
    const snap = createSprint4SeedSnapshot();
    this.questions = snap.questions.map((q) => this.cloneQuestion(q));
    this.papers = snap.papers.map((p) => this.clonePaper(p));
    this.sessions = snap.sessions.map((s) => this.cloneSession(s));
    this.attempts = snap.attempts.map((a) => ({
      ...a,
      paperQuestionOrder: [...a.paperQuestionOrder],
      flaggedQuestionIds: [...a.flaggedQuestionIds],
      result: a.result ? this.cloneResult(a.result) : null,
    }));
    this.questionsById = new Map(this.questions.map((q) => [q.id, q]));
    this.papersById = new Map(this.papers.map((p) => [p.id, p]));
    this.sessionsById = new Map(this.sessions.map((s) => [s.id, s]));
    this.reindexAttempts();
    this.attemptAnswers = new Map();
    for (const ans of snap.attemptAnswers) {
      let byQ = this.attemptAnswers.get(ans.attemptId);
      if (!byQ) {
        byQ = new Map();
        this.attemptAnswers.set(ans.attemptId, byQ);
      }
      byQ.set(ans.questionId, {
        ...ans,
        answer: this.cloneValue(ans.answer),
      });
    }
    this.violations = snap.violations.map((v) => ({ ...v }));
    this.questionReports = snap.questionReports.map((r) => ({ ...r }));
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const required = process.env.STORAGE_MODE === 'postgres';
    const memory =
      process.env.STORAGE_MODE === 'in-memory' ||
      (process.env.NODE_ENV === 'test' && !required);

    if (required && !dbUrl) {
      throw new Error('STORAGE_MODE=postgres requires DATABASE_URL');
    }

    if (!dbUrl || memory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo ExamStore ở chế độ In-Memory Seeded (${this.questions.length} câu hỏi, ${this.papers.length} mã đề, ${this.sessions.length} ca thi, ${this.attempts.length} lượt thi).`,
      );
      return;
    }

    const limits = examPoolLimits(15);
    const pool = new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: postgresConnectionTimeout(),
      idleTimeoutMillis: 10000,
      ...limits,
    });

    try {
      await warmExamPool(pool, limits.min);
      await this.hydrateFromPostgres(pool);
      this.pgPool = pool;
      this.storageMode = 'postgres';
      this.logger.log(
        `Đã đồng bộ 7 bảng Khảo thí Sprint 4 từ PostgreSQL (${this.questions.length} câu hỏi, ${this.papers.length} mã đề, ${this.sessions.length} ca thi, ${this.attempts.length} lượt thi).`,
      );
    } catch (error) {
      await pool.end().catch(() => undefined);
      if (required) throw error;
      this.resetToSeed();
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho ExamStore — dùng In-Memory Seeded Persistence (${this.questions.length} câu hỏi, ${this.sessions.length} ca thi).`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end().catch(() => undefined);
      this.pgPool = null;
    }
  }

  private normalizeChoices(raw: unknown): ExamChoiceDto[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: String(item.id ?? ''),
        text: String(item.text ?? ''),
      }))
      .filter((item) => item.id.length > 0);
  }

  private normalizeMatchingPairs(raw: unknown): MatchingPairDto[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: String(item.id ?? ''),
        left: String(item.left ?? ''),
        right: String(item.right ?? ''),
      }))
      .filter((item) => item.id.length > 0);
  }

  private normalizeMatrixRules(raw: unknown): ExamMatrixRuleDto[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        topic: item.topic ? String(item.topic) : undefined,
        difficulty: item.difficulty ? (String(item.difficulty) as ExamDifficulty) : undefined,
        type: item.type ? (String(item.type) as ExamQuestionType) : undefined,
        count: Number(item.count ?? 0),
      }))
      .filter((r) => r.count > 0);
  }

  private async hydrateFromPostgres(pool: Pool): Promise<void> {
    const [qRes, pRes, sRes, aRes, ansRes, vRes, rRes] = await Promise.all([
      pool.query(
        `SELECT id, org_id, course_id, topic, question_type, difficulty, stem, choices,
                matching_pairs, correct_answer, explanation, points, is_shared,
                created_by, created_at, updated_at, deleted_at
         FROM exam_questions
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, code, title, course_id, question_ids, matrix_rules, total_points,
                shuffle_questions, shuffle_choices, created_by, created_at
         FROM exam_papers
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, class_id, paper_id, title, starts_at, ends_at, duration_minutes,
                passing_score_pct, allow_review_answers, max_attempts, max_violations,
                proctoring_mode, status, created_by, created_at, updated_at
         FROM exam_sessions
         ORDER BY starts_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, session_id, learner_id, enrollment_id, attempt_no,
                paper_question_order, flagged_question_ids, violation_count,
                started_at, expires_at, last_synced_at, submitted_at, status,
                requires_manual_grading, graded_by, graded_at, result, created_at
         FROM exam_attempts
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT attempt_id, question_id, answer, is_flagged, earned_points,
                is_correct, grader_feedback, saved_at
         FROM exam_attempt_answers`,
      ),
      pool.query(
        `SELECT id, attempt_id, learner_id, violation_type, details, occurred_at
         FROM exam_violations
         ORDER BY occurred_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT ${reportColumns}
         FROM exam_question_reports
         ORDER BY created_at DESC, id ASC`,
      ),
    ]);

    this.questions = qRes.rows.map((r) => ({
      id: String(r.id),
      orgId: r.org_id ? String(r.org_id) : null,
      courseId: r.course_id ? String(r.course_id) : null,
      topic: String(r.topic),
      type: r.question_type as ExamQuestionType,
      difficulty: r.difficulty as ExamDifficulty,
      stem: String(r.stem),
      choices: this.normalizeChoices(r.choices),
      matchingPairs: this.normalizeMatchingPairs(r.matching_pairs),
      correctAnswer: r.correct_answer ?? null,
      explanation: r.explanation !== null && r.explanation !== undefined ? String(r.explanation) : null,
      points: Number(r.points ?? 1),
      isShared: r.is_shared !== undefined ? Boolean(r.is_shared) : true,
      partialCredit: true,
      createdBy: r.created_by ? String(r.created_by) : '',
      createdAt: this.iso(r.created_at),
      updatedAt: this.iso(r.updated_at ?? r.created_at),
      deletedAt: this.nullableIso(r.deleted_at),
    }));

    this.papers = pRes.rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      title: r.title ? String(r.title) : null,
      courseId: r.course_id ? String(r.course_id) : null,
      questionIds: Array.isArray(r.question_ids) ? r.question_ids.map(String) : [],
      matrixRules: this.normalizeMatrixRules(r.matrix_rules),
      totalPoints: Number(r.total_points ?? 10),
      shuffleQuestions: r.shuffle_questions !== undefined ? Boolean(r.shuffle_questions) : true,
      shuffleChoices: r.shuffle_choices !== undefined ? Boolean(r.shuffle_choices) : true,
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: this.iso(r.created_at),
    }));

    this.sessions = sRes.rows.map((r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      paperId: String(r.paper_id),
      title: r.title ? String(r.title) : 'Ca thi cuối khóa',
      startsAt: this.iso(r.starts_at),
      endsAt: this.iso(r.ends_at),
      durationMinutes: Number(r.duration_minutes ?? DEFAULT_EXAM_DURATION_MINUTES),
      passingScorePct: Number(r.passing_score_pct ?? DEFAULT_EXAM_PASSING_SCORE_PCT),
      allowReviewAnswers: Boolean(r.allow_review_answers),
      maxAttempts: Number(r.max_attempts ?? DEFAULT_EXAM_MAX_ATTEMPTS),
      maxViolations: Number(r.max_violations ?? DEFAULT_EXAM_MAX_VIOLATIONS),
      proctoringMode: (r.proctoring_mode as ExamProctoringMode) ?? DEFAULT_EXAM_PROCTORING_MODE,
      status: (r.status as ExamSessionStatus) ?? 'SCHEDULED',
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: this.iso(r.created_at),
      updatedAt: this.iso(r.updated_at ?? r.created_at),
    }));

    this.attempts = aRes.rows.map((r) => ({
      id: String(r.id),
      sessionId: String(r.session_id),
      learnerId: String(r.learner_id),
      enrollmentId: String(r.enrollment_id),
      attemptNo: Number(r.attempt_no),
      paperQuestionOrder: Array.isArray(r.paper_question_order)
        ? r.paper_question_order.map(String)
        : [],
      flaggedQuestionIds: Array.isArray(r.flagged_question_ids)
        ? r.flagged_question_ids.map(String)
        : [],
      violationCount: Number(r.violation_count ?? 0),
      startedAt: this.iso(r.started_at),
      expiresAt: this.iso(r.expires_at),
      lastSyncedAt: this.nullableIso(r.last_synced_at),
      submittedAt: this.nullableIso(r.submitted_at),
      status: (r.status as ExamAttemptStatus) ?? 'IN_PROGRESS',
      requiresManualGrading: Boolean(r.requires_manual_grading),
      gradedBy: r.graded_by ? String(r.graded_by) : null,
      gradedAt: this.nullableIso(r.graded_at),
      result: (r.result as StoredExamAttemptResult | null) ?? null,
      createdAt: this.iso(r.created_at),
    }));

    this.questionsById = new Map(this.questions.map((q) => [q.id, q]));
    this.papersById = new Map(this.papers.map((p) => [p.id, p]));
    this.sessionsById = new Map(this.sessions.map((s) => [s.id, s]));
    this.reindexAttempts();
    this.attemptAnswers = new Map();
    for (const r of ansRes.rows) {
      const attemptId = String(r.attempt_id);
      const questionId = String(r.question_id);
      let byQ = this.attemptAnswers.get(attemptId);
      if (!byQ) {
        byQ = new Map();
        this.attemptAnswers.set(attemptId, byQ);
      }
      byQ.set(questionId, {
        attemptId,
        questionId,
        answer: r.answer,
        isFlagged: Boolean(r.is_flagged),
        earnedPoints:
          r.earned_points !== null && r.earned_points !== undefined
            ? Number(r.earned_points)
            : null,
        isCorrect:
          r.is_correct !== null && r.is_correct !== undefined ? Boolean(r.is_correct) : null,
        graderFeedback: r.grader_feedback ? String(r.grader_feedback) : null,
        savedAt: this.iso(r.saved_at),
      });
    }

    this.violations = vRes.rows.map((r) => ({
      id: String(r.id),
      attemptId: String(r.attempt_id),
      learnerId: String(r.learner_id),
      violationType: r.violation_type as ExamViolationType,
      details: r.details ? String(r.details) : null,
      occurredAt: this.iso(r.occurred_at),
    }));

    this.questionReports = rRes.rows.map((r) => this.mapQuestionReport(r));
  }

  private mapQuestionReport(r: QueryResultRow): StoredExamQuestionReportRecord {
    return {
      id: String(r.id),
      questionId: String(r.question_id),
      attemptId: r.attempt_id ? String(r.attempt_id) : null,
      sessionId: r.session_id ? String(r.session_id) : null,
      reporterId: String(r.reporter_id),
      reason: String(r.reason),
      description: r.description ? String(r.description) : null,
      status: (r.status as QuestionReportStatus) ?? 'OPEN',
      resolvedBy: r.resolved_by ? String(r.resolved_by) : null,
      resolvedNote: r.resolved_note ? String(r.resolved_note) : null,
      createdAt: this.iso(r.created_at),
      resolvedAt: this.nullableIso(r.resolved_at),
    };
  }

  // ===========================================================================
  // 1. EXAM QUESTIONS (exam_questions)
  // ===========================================================================

  public listAllQuestions(filter?: {
    topic?: string;
    difficulty?: ExamDifficulty;
    type?: ExamQuestionType;
    courseId?: string;
    isShared?: boolean;
  }): StoredExamQuestionRecord[] {
    return this.questions
      .filter((q) => !q.deletedAt)
      .filter((q) => !filter?.topic || q.topic === filter.topic)
      .filter((q) => !filter?.difficulty || q.difficulty === filter.difficulty)
      .filter((q) => !filter?.type || q.type === filter.type)
      .filter((q) => !filter?.courseId || q.courseId === filter.courseId)
      .filter((q) => filter?.isShared === undefined || q.isShared === filter.isShared)
      .map((q) => this.cloneQuestion(q));
  }

  public getQuestion(id: string | null | undefined): StoredExamQuestionRecord | undefined {
    if (!id) return undefined;
    const found = this.questionsById.get(id);
    return found && !found.deletedAt ? this.cloneQuestion(found) : undefined;
  }

  // Chỉ chiếu dữ liệu phát đề, tránh sao chép đáp án và lời giải khi cả phòng vào thi.
  public getRoomQuestion(id: string) {
    const q = this.questionsById.get(id);
    if (!q || q.deletedAt) return undefined;
    const { topic, type, difficulty, stem, points } = q;
    return {
      id, topic, type, difficulty, stem, points,
      choices: q.choices.map(({ id, text }) => ({ id, text })),
      matchingPairs: q.matchingPairs.map((pair) => ({ ...pair })),
    };
  }

  public async createQuestion(input: {
    orgId?: string | null;
    courseId?: string | null;
    topic: string;
    type: ExamQuestionType;
    difficulty: ExamDifficulty;
    stem: string;
    choices?: ExamChoiceDto[];
    matchingPairs?: MatchingPairDto[];
    correctAnswer?: unknown;
    explanation?: string | null;
    points?: number;
    isShared?: boolean;
    partialCredit?: boolean;
    createdBy: string;
  }): Promise<StoredExamQuestionRecord> {
    const now = new Date().toISOString();
    const record: StoredExamQuestionRecord = {
      id: generateUuidV7(),
      orgId: input.orgId ?? null,
      courseId: input.courseId ?? null,
      topic: input.topic,
      type: input.type,
      difficulty: input.difficulty,
      stem: input.stem,
      choices: (input.choices ?? []).map((c) => ({ ...c })),
      matchingPairs: (input.matchingPairs ?? []).map((m) => ({ ...m })),
      correctAnswer:
        input.correctAnswer === undefined ? null : this.cloneValue(input.correctAnswer),
      explanation: input.explanation ?? null,
      points: Number(input.points ?? 1),
      isShared: input.isShared ?? false,
      partialCredit: input.partialCredit ?? true,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO exam_questions (
           id, org_id, course_id, topic, question_type, difficulty, stem,
           choices, matching_pairs, correct_answer, explanation, points,
           is_shared, created_by, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16)`,
        [
          record.id,
          record.orgId,
          record.courseId,
          record.topic,
          record.type,
          record.difficulty,
          record.stem,
          JSON.stringify(record.choices),
          JSON.stringify(record.matchingPairs),
          record.correctAnswer === null || record.correctAnswer === undefined
            ? null
            : JSON.stringify(record.correctAnswer),
          record.explanation,
          record.points,
          record.isShared,
          record.createdBy || null,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.questions.push(record);
    this.questionsById.set(record.id, record);
    return this.cloneQuestion(record);
  }

  public async updateQuestion(
    id: string,
    patch: Partial<{
      topic: string;
      type: ExamQuestionType;
      difficulty: ExamDifficulty;
      stem: string;
      choices: ExamChoiceDto[];
      matchingPairs: MatchingPairDto[];
      correctAnswer: unknown;
      explanation: string | null;
      points: number;
      courseId: string | null;
      isShared: boolean;
      partialCredit: boolean;
    }>,
  ): Promise<StoredExamQuestionRecord> {
    const idx = this.questions.findIndex((q) => q.id === id && !q.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
    }

    const current = this.cloneQuestion(this.questions[idx]);
    if (patch.topic !== undefined) current.topic = patch.topic;
    if (patch.type !== undefined) current.type = patch.type;
    if (patch.difficulty !== undefined) current.difficulty = patch.difficulty;
    if (patch.stem !== undefined) current.stem = patch.stem;
    if (patch.choices !== undefined) current.choices = patch.choices.map((c) => ({ ...c }));
    if (patch.matchingPairs !== undefined) {
      current.matchingPairs = patch.matchingPairs.map((m) => ({ ...m }));
    }
    if (patch.correctAnswer !== undefined) {
      current.correctAnswer = this.cloneValue(patch.correctAnswer);
    }
    if (patch.explanation !== undefined) current.explanation = patch.explanation;
    if (patch.points !== undefined) current.points = Number(patch.points);
    if (patch.courseId !== undefined) current.courseId = patch.courseId;
    if (patch.isShared !== undefined) current.isShared = patch.isShared;
    if (patch.partialCredit !== undefined) current.partialCredit = patch.partialCredit;
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      const res = await pool.query(
        `UPDATE exam_questions
         SET topic = $2,
             question_type = $3,
             difficulty = $4,
             stem = $5,
             choices = $6::jsonb,
             matching_pairs = $7::jsonb,
             correct_answer = $8::jsonb,
             explanation = $9,
             points = $10,
             course_id = $11,
             is_shared = $12,
             updated_at = $13
         WHERE id = $1 AND deleted_at IS NULL`,
        [
          current.id,
          current.topic,
          current.type,
          current.difficulty,
          current.stem,
          JSON.stringify(current.choices),
          JSON.stringify(current.matchingPairs),
          current.correctAnswer === null || current.correctAnswer === undefined
            ? null
            : JSON.stringify(current.correctAnswer),
          current.explanation,
          current.points,
          current.courseId,
          current.isShared,
          current.updatedAt,
        ],
      );
      if (!res.rowCount) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
      }
    }

    this.questions[idx] = current;
    this.questionsById.set(current.id, current);
    return this.cloneQuestion(current);
  }

  public async softDeleteQuestion(id: string): Promise<boolean> {
    const idx = this.questions.findIndex((q) => q.id === id && !q.deletedAt);
    if (idx < 0) return false;

    const now = new Date().toISOString();
    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE exam_questions SET deleted_at = $2, updated_at = $2 WHERE id = $1 AND deleted_at IS NULL`,
        [id, now],
      );
    }

    this.questions[idx].deletedAt = now;
    this.questions[idx].updatedAt = now;
    return true;
  }

  // ===========================================================================
  // 2. EXAM PAPERS (exam_papers)
  // ===========================================================================

  private generateNextPaperCode(suffixTag?: string): string {
    const year = new Date().getFullYear();
    let seq = this.papers.length + 1;
    while (true) {
      const base = suffixTag
        ? `VBS-${year}-${String(seq).padStart(4, '0')}-${suffixTag}`
        : `VBS-${year}-${String(seq).padStart(4, '0')}`;
      if (!this.papers.some((p) => p.code.toUpperCase() === base.toUpperCase())) {
        return base;
      }
      seq += 1;
    }
  }

  public async createPaper(
    inputOrIds:
      | string[]
      | {
          questionIds: string[];
          code?: string;
          title?: string | null;
          courseId?: string | null;
          matrixRules?: ExamMatrixRuleDto[];
          shuffleQuestions?: boolean;
          shuffleChoices?: boolean;
          createdBy?: string | null;
          codeSuffix?: string;
        },
  ): Promise<StoredExamPaperRecord> {
    const input = Array.isArray(inputOrIds) ? { questionIds: inputOrIds } : inputOrIds;
    if (input.questionIds.length === 0) {
      throw new AppException('VALIDATION_ERROR', 'Đề thi phải có ít nhất 1 câu hỏi.');
    }
    const questions = input.questionIds.map((qid) => this.getQuestion(qid));
    if (questions.some((q) => !q)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy câu hỏi trong ngân hàng đề.');
    }

    const totalPoints =
      Math.round(
        questions.reduce((sum, q) => sum + (q?.points ?? 0), 0) * 100,
      ) / 100;

    const now = new Date().toISOString();
    const record: StoredExamPaperRecord = {
      id: generateUuidV7(),
      code: input.code?.trim() || this.generateNextPaperCode(input.codeSuffix),
      title: input.title ?? null,
      courseId: input.courseId ?? null,
      questionIds: [...input.questionIds],
      matrixRules: (input.matrixRules ?? []).map((r) => ({ ...r })),
      totalPoints: Math.max(0.01, totalPoints),
      shuffleQuestions: input.shuffleQuestions ?? true,
      shuffleChoices: input.shuffleChoices ?? true,
      createdBy: input.createdBy ?? null,
      createdAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO exam_papers (
           id, code, title, course_id, question_ids, matrix_rules, total_points,
           shuffle_questions, shuffle_choices, created_by, created_at
         )
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11)`,
        [
          record.id,
          record.code,
          record.title,
          record.courseId,
          JSON.stringify(record.questionIds),
          JSON.stringify(record.matrixRules),
          record.totalPoints,
          record.shuffleQuestions,
          record.shuffleChoices,
          record.createdBy,
          record.createdAt,
        ],
      );
    }

    this.papers.push(record);
    this.papersById.set(record.id, record);
    return this.clonePaper(record);
  }

  public getPaper(id: string | null | undefined): StoredExamPaperRecord | undefined {
    if (!id) return undefined;
    const found = this.papersById.get(id);
    return found ? this.clonePaper(found) : undefined;
  }

  public listPapers(filter?: { courseId?: string }): StoredExamPaperRecord[] {
    return this.papers
      .filter((p) => !filter?.courseId || p.courseId === filter.courseId)
      .map((p) => this.clonePaper(p));
  }

  // ===========================================================================
  // 3. EXAM SESSIONS (exam_sessions)
  // ===========================================================================

  public resolveEffectiveSessionStatus(
    session: StoredExamSessionRecord,
    nowMs = Date.now(),
  ): ExamSessionStatus {
    if (session.status === 'CLOSED') return 'CLOSED';
    const startMs = Date.parse(session.startsAt);
    const endMs = Date.parse(session.endsAt);
    if (Number.isFinite(endMs) && nowMs > endMs) return 'CLOSED';
    if (session.status === 'OPEN') {
      if (Number.isFinite(startMs) && nowMs < startMs) return 'SCHEDULED';
      return 'OPEN';
    }
    // SCHEDULED nhưng đã vào khung giờ thi -> tự động coi là OPEN
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && nowMs >= startMs && nowMs <= endMs) {
      return 'OPEN';
    }
    return session.status;
  }

  public async createSession(input: {
    classId: string;
    paperId: string;
    title?: string;
    startsAt: string;
    endsAt: string;
    durationMinutes?: number;
    passingScorePct?: number;
    allowReviewAnswers?: boolean;
    maxAttempts?: number;
    maxViolations?: number;
    proctoringMode?: ExamProctoringMode;
    status?: ExamSessionStatus;
    createdBy?: string | null;
  }): Promise<StoredExamSessionRecord> {
    if (!this.getPaper(input.paperId)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề thi.');
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const startsMs = Date.parse(input.startsAt);
    const endsMs = Date.parse(input.endsAt);

    let initialStatus: ExamSessionStatus = input.status ?? 'SCHEDULED';
    if (!input.status) {
      if (nowMs > endsMs) initialStatus = 'CLOSED';
      else if (nowMs >= startsMs && nowMs <= endsMs) initialStatus = 'OPEN';
      else initialStatus = 'SCHEDULED';
    }

    // Clamp durationMinutes <= 300 for PG constraint compatibility while allowing up to 480 in memory if needed
    const durationMinutes = input.durationMinutes ?? DEFAULT_EXAM_DURATION_MINUTES;
    const pgDurationMinutes = Math.min(300, Math.max(1, durationMinutes));
    const maxAttempts = input.maxAttempts ?? DEFAULT_EXAM_MAX_ATTEMPTS;
    const pgMaxAttempts = Math.min(5, Math.max(1, maxAttempts));

    const record: StoredExamSessionRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      paperId: input.paperId,
      title: input.title?.trim() || 'Ca thi cuối khóa',
      startsAt: this.iso(input.startsAt),
      endsAt: this.iso(input.endsAt),
      durationMinutes,
      passingScorePct: input.passingScorePct ?? DEFAULT_EXAM_PASSING_SCORE_PCT,
      allowReviewAnswers: input.allowReviewAnswers ?? false,
      maxAttempts,
      maxViolations: input.maxViolations ?? DEFAULT_EXAM_MAX_VIOLATIONS,
      proctoringMode: input.proctoringMode ?? DEFAULT_EXAM_PROCTORING_MODE,
      status: initialStatus,
      createdBy: input.createdBy ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO exam_sessions (
           id, class_id, paper_id, title, starts_at, ends_at, duration_minutes,
           passing_score_pct, allow_review_answers, max_attempts, max_violations,
           proctoring_mode, status, created_by, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          record.id,
          record.classId,
          record.paperId,
          record.title,
          record.startsAt,
          record.endsAt,
          pgDurationMinutes,
          record.passingScorePct,
          record.allowReviewAnswers,
          pgMaxAttempts,
          record.maxViolations,
          record.proctoringMode,
          record.status,
          record.createdBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.sessions.push(record);
    this.sessionsById.set(record.id, record);
    return this.cloneSession(record);
  }

  public async startAttempt(
    session: StoredExamSessionRecord,
    learnerId: string,
    enrollmentId: string,
  ): Promise<StoredExamAttempt> {
    const paper = this.getPaper(session.paperId);
    return this.createAttempt({
      session,
      learnerId,
      enrollmentId,
      paperQuestionOrder: paper?.questionIds ?? [],
    });
  }

  public async saveAnswers(
    attempt: StoredExamAttempt,
    answers: Record<string, unknown>,
  ): Promise<StoredExamAttempt> {
    if (attempt.status === 'SUSPENDED') {
      throw new AppException('EXAM_ATTEMPT_SUSPENDED');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }
    if (Date.now() > Date.parse(attempt.expiresAt)) {
      throw new AppException('EXAM_TIME_EXPIRED');
    }
    const nowIso = new Date().toISOString();
    const items: BatchUpsertExamAnswerItem[] = Object.entries(answers).map(
      ([questionId, answer]) => ({
        attemptId: attempt.id,
        questionId,
        answer,
        savedAt: nowIso,
      }),
    );
    await this.batchUpsertAttemptAnswers(items, [
      { attemptId: attempt.id, lastSyncedAt: nowIso },
    ]);
    return this.getAttempt(attempt.id)!;
  }

  public async submit(
    attempt: Pick<StoredExamAttempt, 'id'>,
    paper: StoredExamPaperRecord,
    passingScorePct?: number,
  ): Promise<StoredExamAttempt> {
    const latest = this.attemptById.get(attempt.id);
    if (!latest) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (latest.status === 'SUSPENDED') {
      throw new AppException('EXAM_ATTEMPT_SUSPENDED');
    }
    if (latest.status !== 'IN_PROGRESS') {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }
    const orderedIds =
      latest.paperQuestionOrder.length > 0 ? latest.paperQuestionOrder : paper.questionIds;
    // Chấm đồng bộ trong store, không sao chép cả đề và đáp án rồi mới chấm.
    const questions: StoredExamQuestionRecord[] = [];
    for (const id of orderedIds) {
      const question = this.questionsById.get(id);
      if (question && !question.deletedAt) questions.push(question);
    }
    const records = this.attemptAnswers.get(latest.id);
    const graded = gradeExamAttemptQuestions({
      questions,
      answers: {},
      passingScorePct: passingScorePct ?? this.getSession(latest.sessionId)?.passingScorePct ?? DEFAULT_EXAM_PASSING_SCORE_PCT,
      existingAnswerRecords: records,
    });
    return this.finalizeAttemptSubmission({
      attemptId: latest.id,
      status: 'SUBMITTED',
      submittedAt: new Date().toISOString(),
      requiresManualGrading: graded.requiresManualGrading,
      result: graded.result,
      gradedAnswers: graded.gradedAnswers,
    });
  }

  public async updateSession(
    id: string,
    patch: Partial<{
      title: string;
      paperId: string;
      startsAt: string;
      endsAt: string;
      durationMinutes: number;
      passingScorePct: number;
      allowReviewAnswers: boolean;
      maxAttempts: number;
      maxViolations: number;
      proctoringMode: ExamProctoringMode;
      status: ExamSessionStatus;
    }>,
  ): Promise<StoredExamSessionRecord> {
    const idx = this.sessions.findIndex((s) => s.id === id);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ca thi.');
    }

    if (patch.paperId && !this.getPaper(patch.paperId)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy mã đề thi.');
    }

    const current = this.cloneSession(this.sessions[idx]);
    if (patch.title !== undefined) current.title = patch.title.trim();
    if (patch.paperId !== undefined) current.paperId = patch.paperId;
    if (patch.startsAt !== undefined) current.startsAt = this.iso(patch.startsAt);
    if (patch.endsAt !== undefined) current.endsAt = this.iso(patch.endsAt);
    if (patch.durationMinutes !== undefined) current.durationMinutes = patch.durationMinutes;
    if (patch.passingScorePct !== undefined) current.passingScorePct = patch.passingScorePct;
    if (patch.allowReviewAnswers !== undefined) {
      current.allowReviewAnswers = patch.allowReviewAnswers;
    }
    if (patch.maxAttempts !== undefined) current.maxAttempts = patch.maxAttempts;
    if (patch.maxViolations !== undefined) current.maxViolations = patch.maxViolations;
    if (patch.proctoringMode !== undefined) current.proctoringMode = patch.proctoringMode;
    if (patch.status !== undefined) current.status = patch.status;
    current.updatedAt = new Date().toISOString();

    if (Date.parse(current.endsAt) <= Date.parse(current.startsAt)) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Thời điểm kết thúc ca thi phải sau thời điểm bắt đầu.',
      );
    }

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE exam_sessions
         SET title = $2,
             paper_id = $3,
             starts_at = $4,
             ends_at = $5,
             duration_minutes = $6,
             passing_score_pct = $7,
             allow_review_answers = $8,
             max_attempts = $9,
             max_violations = $10,
             proctoring_mode = $11,
             status = $12,
             updated_at = $13
         WHERE id = $1`,
        [
          current.id,
          current.title,
          current.paperId,
          current.startsAt,
          current.endsAt,
          Math.min(300, Math.max(1, current.durationMinutes)),
          current.passingScorePct,
          current.allowReviewAnswers,
          Math.min(5, Math.max(1, current.maxAttempts)),
          current.maxViolations,
          current.proctoringMode,
          current.status,
          current.updatedAt,
        ],
      );
    }

    this.sessions[idx] = current;
    this.sessionsById.set(current.id, current);
    return this.cloneSession(current);
  }

  public getSession(id: string | null | undefined): StoredExamSessionRecord | undefined {
    if (!id) return undefined;
    const found = this.sessionsById.get(id);
    return found ? this.cloneSession(found) : undefined;
  }

  public listSessions(filter?: {
    classId?: string;
    classIds?: string[];
    status?: ExamSessionStatus;
  }): StoredExamSessionRecord[] {
    const classIdSet = filter?.classIds ? new Set(filter.classIds) : null;
    return this.sessions
      .filter((s) => !filter?.classId || s.classId === filter.classId)
      .filter((s) => !classIdSet || classIdSet.has(s.classId))
      .filter((s) => !filter?.status || this.resolveEffectiveSessionStatus(s) === filter.status)
      .map((s) => this.cloneSession(s));
  }

  // ===========================================================================
  // 4. EXAM ATTEMPTS & 5. EXAM ATTEMPT ANSWERS (Batch Upsert Write-Behind)
  // ===========================================================================

  private indexAttempt(record: StoredExamAttemptRecord): void {
    this.adjustCounters(record, 1);
    this.attemptById.set(record.id, record);
    const key = record.sessionId + ':' + record.learnerId;
    const prior = this.attemptsByCandidate.get(key);
    if (prior) prior.push(record);
    else this.attemptsByCandidate.set(key, [record]);
    const group = this.attemptsBySession.get(record.sessionId);
    if (group) group.push(record);
    else this.attemptsBySession.set(record.sessionId, [record]);
  }

  private reindexAttempts(): void {
    this.pendingSubmissions.clear();
    this.attemptById.clear();
    this.attemptsByCandidate.clear();
    this.attemptsBySession.clear();
    this.sessionCounts.clear();
    for (const record of this.attempts) this.indexAttempt(record);
  }

  // Sự kiện giám thị chỉ cần bộ đếm của ca và dữ liệu riêng của thí sinh vừa thay đổi.
  private readonly sessionCounts = new Map<string, ReturnType<ExamStoreService['emptyCounts']>>();

  private emptyCounts() {
    return { totalAttempts: 0, inProgress: 0, submitted: 0, suspended: 0, warned: 0, pendingEssayGrading: 0 };
  }

  private adjustCounters(a: StoredExamAttemptRecord, delta: 1 | -1) {
    const counts = this.sessionCounts.get(a.sessionId) ?? this.emptyCounts();
    counts.totalAttempts += delta;
    if (a.status === 'IN_PROGRESS') counts.inProgress += delta;
    if (a.status === 'SUSPENDED') counts.suspended += delta;
    else if (a.violationCount > 0) counts.warned += delta;
    if (a.status === 'SUBMITTED' || a.status === 'AUTO_SUBMITTED') {
      counts.submitted += delta;
      if (a.requiresManualGrading) counts.pendingEssayGrading += delta;
    }
    this.sessionCounts.set(a.sessionId, counts);
  }

  public getSessionCounters(sessionId: string) {
    return { ...(this.sessionCounts.get(sessionId) ?? this.emptyCounts()) };
  }

  public isSubmitting(id: string): boolean {
    return this.pendingSubmissions.has(id);
  }

  /** Chỉ lấy thông tin xác thực lượt lưu. Buffer nạp đáp án đúng một lần khi khởi tạo. */
  public getAnswerSyncContext(id: string) {
    const attempt = this.attemptById.get(id);
    if (!attempt) return undefined;
    return {
      id, learnerId: attempt.learnerId, sessionId: attempt.sessionId,
      status: attempt.status, expiresAt: attempt.expiresAt,
      paperQuestionOrder: [...attempt.paperQuestionOrder],
      flaggedQuestionIds: [...attempt.flaggedQuestionIds],
    };
  }

  public getAttempt(id: string | null | undefined): StoredExamAttempt | undefined {
    if (!id) return undefined;
    const found = this.attemptById.get(id);
    return found ? this.buildAttemptWithAnswers(found) : undefined;
  }

  public listAttemptsBySession(sessionId: string): StoredExamAttempt[] {
    return (this.attemptsBySession.get(sessionId) ?? []).map((a) => this.buildAttemptWithAnswers(a));
  }

  public listAttemptsByLearner(
    learnerId: string,
    sessionId?: string,
  ): StoredExamAttempt[] {
    const candidates = sessionId ? this.attemptsByCandidate.get(sessionId + ':' + learnerId) ?? [] : this.attempts;
    return candidates
      .filter((a) => a.learnerId === learnerId)
      .sort((a, b) => a.attemptNo - b.attemptNo)
      .map((a) => this.buildAttemptWithAnswers(a));
  }

  public listInProgressAttempts(): StoredExamAttempt[] {
    return this.attempts
      .filter((a) => a.status === 'IN_PROGRESS')
      .map((a) => this.buildAttemptWithAnswers(a));
  }

  public listExpiredInProgressAttempts(nowMs = Date.now()): StoredExamAttempt[] {
    return this.attempts
      .filter((a) => a.status === 'IN_PROGRESS' && Date.parse(a.expiresAt) <= nowMs)
      .map((a) => this.buildAttemptWithAnswers(a));
  }

  public getAnswerFeedback(attemptId: string, questionId: string): string | null | undefined {
    return this.attemptAnswers.get(attemptId)?.get(questionId)?.graderFeedback;
  }

  public getAttemptAnswerRecords(attemptId: string): StoredExamAttemptAnswerRecord[] {
    const byQ = this.attemptAnswers.get(attemptId);
    if (!byQ) return [];
    return Array.from(byQ.values()).map((r) => ({
      ...r,
      answer: this.cloneValue(r.answer),
    }));
  }

  // Mỗi worker chỉ nhận một phần phòng. Phát lô nhỏ hơn để PostgreSQL
  // bắt đầu ghi trong khi Node vẫn đang nhận các lượt vào phòng khác.
  private readonly startBatchSize = process.env.EXAM_WORKER_INDEX !== undefined ? 32 : 128;
  private startFlushScheduled = false;

  private enqueueStart(pool: Pool, record: StoredExamAttemptRecord): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.starts.push({ record, resolve, reject, endQueue: startExamTiming('pg.start.queue') });
      // Phát lô đầy ngay để PostgreSQL ghi song song trong khi Node còn đọc yêu cầu.
      if (this.starts.length >= this.startBatchSize) {
        void this.insertStarts(pool, dequeueBatch(this.starts, this.startBatchSize));
      } else if (!this.startFlushScheduled) {
        this.startFlushScheduled = true;
        setImmediate(() => {
          this.startFlushScheduled = false;
          if (this.starts.length) void this.insertStarts(pool, dequeueBatch(this.starts));
        });
      }
    });
  }

  private async insertStarts(pool: Pool, batch: PendingStart[]): Promise<void> {
    try {
      // Ghi lượt và mở ca trong một giao dịch. Chỉ công bố các ID đã commit.
      const { rows } = await timedQuery<{ id: string }>(pool, 'pg.start.query',
        `WITH created AS (
           INSERT INTO exam_attempts (
             id, session_id, learner_id, enrollment_id, attempt_no,
             paper_question_order, started_at, expires_at, created_at
           )
           SELECT id, "sessionId", "learnerId", "enrollmentId", "attemptNo",
                  "paperQuestionOrder", "startedAt", "expiresAt", "startedAt"
           FROM jsonb_to_recordset($1::jsonb) AS r(
             id uuid, "sessionId" uuid, "learnerId" uuid, "enrollmentId" uuid,
             "attemptNo" smallint, "paperQuestionOrder" jsonb,
             "startedAt" timestamptz, "expiresAt" timestamptz
           )
           ON CONFLICT (session_id, learner_id, attempt_no) DO NOTHING
           RETURNING id, session_id, started_at
         ), opened AS (
           UPDATE exam_sessions s SET status = 'OPEN', updated_at = c.first_start
           FROM (SELECT session_id, min(started_at) AS first_start FROM created GROUP BY session_id) c
           WHERE s.id = c.session_id AND s.status = 'SCHEDULED'
         )
         SELECT id FROM created`,
        [JSON.stringify(batch.map(({ record: r }) => ({
          id: r.id, sessionId: r.sessionId, learnerId: r.learnerId, enrollmentId: r.enrollmentId,
          attemptNo: r.attemptNo, paperQuestionOrder: r.paperQuestionOrder,
          startedAt: r.startedAt, expiresAt: r.expiresAt,
        })))],
      );
      const inserted = new Set(rows.map((row) => row.id));
      for (const item of batch) {
        if (inserted.has(item.record.id)) item.resolve();
        else item.reject(new AppException('EXAM_MAX_ATTEMPTS_REACHED'));
      }
    } catch (error) {
      // Tách bản ghi vi phạm ràng buộc sau rollback. Không thử lại khi mất kết nối.
      const code = (error as { code?: string })?.code;
      if (batch.length > 1 && code?.startsWith('23')) {
        const middle = Math.floor(batch.length / 2);
        await Promise.all([
          this.insertStarts(pool, batch.slice(0, middle)),
          this.insertStarts(pool, batch.slice(middle)),
        ]);
        return;
      }
      for (const item of batch) item.reject(error);
    }
  }

  public async createAttempt(input: {
    session: StoredExamSessionRecord;
    learnerId: string;
    enrollmentId: string;
    paperQuestionOrder: string[];
    nowMs?: number;
  }): Promise<StoredExamAttempt> {
    const now = input.nowMs ?? Date.now();
    const existingForLearner = this.attemptsByCandidate.get(input.session.id + ':' + input.learnerId) ?? [];
    if (existingForLearner.length >= input.session.maxAttempts) {
      throw new AppException('EXAM_MAX_ATTEMPTS_REACHED');
    }

    const attemptNo =
      existingForLearner.reduce((maxNo, a) => Math.max(maxNo, a.attemptNo), 0) + 1;
    const durationMs = Math.max(1, input.session.durationMinutes) * 60 * 1000;
    const sessionEndMs = Date.parse(input.session.endsAt);
    const expiresMs = Math.max(
      now + 1000,
      Math.min(sessionEndMs, now + durationMs),
    );
    const startedAt = new Date(now).toISOString();
    const expiresAt = new Date(expiresMs).toISOString();

    const record: StoredExamAttemptRecord = {
      id: generateUuidV7(),
      sessionId: input.session.id,
      learnerId: input.learnerId,
      enrollmentId: input.enrollmentId,
      attemptNo,
      paperQuestionOrder: [...input.paperQuestionOrder],
      flaggedQuestionIds: [],
      violationCount: 0,
      startedAt,
      expiresAt,
      lastSyncedAt: null,
      submittedAt: null,
      status: 'IN_PROGRESS',
      requiresManualGrading: false,
      gradedBy: null,
      gradedAt: null,
      result: null,
      createdAt: startedAt,
    };

    const pool = this.activePool;
    if (pool) await this.enqueueStart(pool, record);

    this.attempts.push(record);
    this.indexAttempt(record);
    this.attemptAnswers.set(record.id, new Map());

    // Tự động chuyển session sang OPEN nếu đang SCHEDULED và đã tới giờ
    const session = this.sessionsById.get(input.session.id);
    if (session?.status === 'SCHEDULED') {
      session.status = 'OPEN';
      session.updatedAt = startedAt;
    }

    return this.buildAttemptWithAnswers(record);
  }

  /**
   * Batch Upsert nhiều đáp án từ ExamAnswerBufferService (Write-Behind) xuống CSDL trong 1 câu lệnh SQL.
   */
  public async batchUpsertAttemptAnswers(
    items: BatchUpsertExamAnswerItem[],
    attemptMetaUpdates?: Array<{
      attemptId: string;
      flaggedQuestionIds?: string[];
      lastSyncedAt: string;
    }>,
  ): Promise<void> {
    if (items.length === 0 && (!attemptMetaUpdates || attemptMetaUpdates.length === 0)) {
      return;
    }

    const nowIso = new Date().toISOString();

    // 1. Cập nhật In-Memory tức thời
    for (const item of items) {
      let byQ = this.attemptAnswers.get(item.attemptId);
      if (!byQ) {
        byQ = new Map();
        this.attemptAnswers.set(item.attemptId, byQ);
      }
      const prev = byQ.get(item.questionId);
      byQ.set(item.questionId, {
        attemptId: item.attemptId,
        questionId: item.questionId,
        answer: this.cloneValue(item.answer),
        isFlagged: item.isFlagged ?? prev?.isFlagged ?? false,
        earnedPoints:
          item.earnedPoints !== undefined ? item.earnedPoints : (prev?.earnedPoints ?? null),
        isCorrect:
          item.isCorrect !== undefined ? item.isCorrect : (prev?.isCorrect ?? null),
        graderFeedback:
          item.graderFeedback !== undefined
            ? item.graderFeedback
            : (prev?.graderFeedback ?? null),
        savedAt: item.savedAt ?? nowIso,
      });
    }

    if (attemptMetaUpdates) {
      for (const meta of attemptMetaUpdates) {
        const attempt = this.attemptById.get(meta.attemptId);
        if (!attempt) continue;
        attempt.lastSyncedAt = meta.lastSyncedAt;
        if (meta.flaggedQuestionIds !== undefined) {
          attempt.flaggedQuestionIds = [...meta.flaggedQuestionIds];
          const flaggedSet = new Set(meta.flaggedQuestionIds);
          const byQ = this.attemptAnswers.get(meta.attemptId);
          if (byQ) {
            for (const rec of byQ.values()) {
              rec.isFlagged = flaggedSet.has(rec.questionId);
            }
          }
        }
      }
    }

    // 2. Đồng bộ Batch xuống PostgreSQL trong 1 transaction gọn nhẹ
    const pool = this.activePool;
    if (!pool) return;

    const client = await timedPg('pg.answers.connect', () => pool.connect());
    const endTransaction = startExamTiming('pg.answers.transaction');
    try {
      await timedQuery(client, 'pg.answers.begin', 'BEGIN');

      if (items.length > 0) {
        // Deduplicate theo (attemptId, questionId) trước khi multi-row VALUES
        const deduped = new Map<string, BatchUpsertExamAnswerItem>();
        for (const item of items) {
          deduped.set(`${item.attemptId}::${item.questionId}`, item);
        }
        const uniqueItems = Array.from(deduped.values());

        const chunkSize = 250;
        for (let offset = 0; offset < uniqueItems.length; offset += chunkSize) {
          const chunk = uniqueItems.slice(offset, offset + chunkSize);
          const valuesSql: string[] = [];
          const params: unknown[] = [];
          chunk.forEach((it, i) => {
            const base = i * 8;
            valuesSql.push(
              `($${base + 1}, $${base + 2}, $${base + 3}::jsonb, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`,
            );
            const rec = this.attemptAnswers.get(it.attemptId)?.get(it.questionId);
            params.push(
              it.attemptId,
              it.questionId,
              JSON.stringify(it.answer === undefined ? null : it.answer),
              rec?.isFlagged ?? it.isFlagged ?? false,
              rec?.earnedPoints ?? it.earnedPoints ?? null,
              rec?.isCorrect ?? it.isCorrect ?? null,
              rec?.graderFeedback ?? it.graderFeedback ?? null,
              rec?.savedAt ?? it.savedAt ?? nowIso,
            );
          });

          await timedQuery(client, 'pg.answers.upsert',
            `INSERT INTO exam_attempt_answers (
               attempt_id, question_id, answer, is_flagged,
               earned_points, is_correct, grader_feedback, saved_at
             )
             VALUES ${valuesSql.join(', ')}
             ON CONFLICT (attempt_id, question_id) DO UPDATE SET
               answer          = EXCLUDED.answer,
               is_flagged      = EXCLUDED.is_flagged,
               earned_points   = COALESCE(EXCLUDED.earned_points, exam_attempt_answers.earned_points),
               is_correct      = COALESCE(EXCLUDED.is_correct, exam_attempt_answers.is_correct),
               grader_feedback = COALESCE(EXCLUDED.grader_feedback, exam_attempt_answers.grader_feedback),
               saved_at        = EXCLUDED.saved_at`,
            params,
          );
        }
      }

      if (attemptMetaUpdates && attemptMetaUpdates.length > 0) {
        await timedQuery(client, 'pg.answers.meta',
          `UPDATE exam_attempts a
           SET flagged_question_ids = COALESCE(m."flaggedQuestionIds", a.flagged_question_ids),
               last_synced_at = m."lastSyncedAt"
           FROM jsonb_to_recordset($1::jsonb) AS m(
             "attemptId" uuid, "flaggedQuestionIds" jsonb, "lastSyncedAt" timestamptz
           )
           WHERE a.id = m."attemptId"`,
          [JSON.stringify(attemptMetaUpdates)],
        );
      }

      await timedQuery(client, 'pg.answers.commit', 'COMMIT');
    } catch (error) {
      await timedQuery(client, 'pg.answers.rollback', 'ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      endTransaction?.();
      client.release();
    }
  }

  private readonly submissions: PendingSubmission[] = [];
  private submissionFlushScheduled = false;

  private enqueueSubmission(pool: Pool, input: Submission): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.submissions.push({ input, resolve, reject, endQueue: startExamTiming('pg.submit.queue') });
      if (this.submissions.length >= 64) {
        void this.saveSubmissions(pool, dequeueBatch(this.submissions, 64));
      } else if (!this.submissionFlushScheduled) {
        this.submissionFlushScheduled = true;
        const flush = () => {
          this.submissionFlushScheduled = false;
          if (this.submissions.length) void this.saveSubmissions(pool, dequeueBatch(this.submissions));
        };
        // Khi phân tải, yêu cầu đến trên nhiều vòng I/O. Chờ ngắn để gom các lô nhỏ.
        if (process.env.EXAM_CLUSTER_ID) setTimeout(flush, 3);
        else setImmediate(flush);
      }
    });
  }

  private async saveSubmissions(pool: Pool, batch: PendingSubmission[]): Promise<void> {
    try {
      // Chỉ cập nhật điểm của đúng lượt vừa chuyển trạng thái trong cùng câu lệnh.
      const { rows } = await timedQuery<{ id: string }>(pool, 'pg.submit.query',
        `WITH submitted AS (
           UPDATE exam_attempts t
           SET status = b.status, submitted_at = COALESCE(t.submitted_at, b."submittedAt"),
               requires_manual_grading = b."requiresManualGrading", graded_by = b."gradedBy",
               graded_at = b."gradedAt", result = b.result
           FROM jsonb_to_recordset($1::jsonb) AS b(
             "attemptId" uuid, status text, "submittedAt" timestamptz,
             "requiresManualGrading" boolean, "gradedBy" uuid, "gradedAt" timestamptz,
             result jsonb, "gradedAnswers" jsonb
           )
           WHERE t.id = b."attemptId" AND t.status = 'IN_PROGRESS'
           RETURNING t.id, b."gradedAnswers" AS grades
         ), graded AS (
           UPDATE exam_attempt_answers a
           SET earned_points = g."earnedPoints", is_correct = g."isCorrect",
               grader_feedback = COALESCE(g."graderFeedback", a.grader_feedback)
           FROM submitted s CROSS JOIN LATERAL jsonb_to_recordset(s.grades) AS g(
             "questionId" uuid, "earnedPoints" numeric, "isCorrect" boolean, "graderFeedback" text
           )
           WHERE a.attempt_id = ANY($2::uuid[])
             AND a.attempt_id = s.id AND a.question_id = g."questionId"
             AND (a.earned_points, a.is_correct, a.grader_feedback) IS DISTINCT FROM
                 (g."earnedPoints", g."isCorrect", COALESCE(g."graderFeedback", a.grader_feedback))
         )
         SELECT id FROM submitted`,
        // Giới hạn phần bảng đáp án cần đọc bằng tiền tố khóa chính của lô.
        [JSON.stringify(batch.map(({ input }) => input)), batch.map(({ input }) => input.attemptId)],
      );
      const saved = new Set(rows.map((row) => row.id));
      for (const item of batch) {
        if (saved.has(item.input.attemptId)) item.resolve();
        else item.reject(new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED'));
      }
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (batch.length > 1 && code?.startsWith('23')) {
        const middle = Math.floor(batch.length / 2);
        await Promise.all([
          this.saveSubmissions(pool, batch.slice(0, middle)),
          this.saveSubmissions(pool, batch.slice(middle)),
        ]);
        return;
      }
      for (const item of batch) item.reject(error);
    }
  }

  public async finalizeAttemptSubmission(input: Submission): Promise<StoredExamAttempt> {
    const current = this.attemptById.get(input.attemptId);
    if (!current) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }
    if (current.status === 'SUSPENDED') throw new AppException('EXAM_ATTEMPT_SUSPENDED');
    if (current.status !== 'IN_PROGRESS' || this.pendingSubmissions.has(current.id)) {
      throw new AppException('EXAM_ATTEMPT_ALREADY_SUBMITTED');
    }

    const pool = this.activePool;
    if (pool) {
      this.pendingSubmissions.add(current.id);
      try {
        await this.enqueueSubmission(pool, {
          ...input,
          gradedBy: input.gradedBy === undefined ? current.gradedBy : input.gradedBy,
          gradedAt: input.gradedAt === undefined ? current.gradedAt : input.gradedAt,
          gradedAnswers: input.gradedAnswers ?? [],
        });
      } finally {
        this.pendingSubmissions.delete(current.id);
      }
    }

    // Chỉ công bố kết quả sau khi PostgreSQL xác nhận để có thể thử lại khi ghi lỗi.
    this.adjustCounters(current, -1);
    current.status = input.status;
    current.submittedAt = current.submittedAt ?? input.submittedAt;
    current.requiresManualGrading = input.requiresManualGrading;
    this.adjustCounters(current, 1);
    current.result = this.cloneResult(input.result);
    if (input.gradedBy !== undefined) current.gradedBy = input.gradedBy;
    if (input.gradedAt !== undefined) current.gradedAt = input.gradedAt;

    const byQ = this.attemptAnswers.get(input.attemptId);
    if (byQ && input.gradedAnswers) {
      for (const ga of input.gradedAnswers) {
        const existing = byQ.get(ga.questionId);
        if (existing) {
          existing.earnedPoints = ga.earnedPoints;
          existing.isCorrect = ga.isCorrect;
          if (ga.graderFeedback !== undefined) {
            existing.graderFeedback = ga.graderFeedback;
          }
        }
      }
    }

    return this.buildAttemptWithAnswers(current);
  }

  public async updateAttemptEssayGrading(input: {
    attemptId: string;
    requiresManualGrading: boolean;
    gradedBy: string;
    gradedAt: string;
    result: StoredExamAttemptResult;
    essayGrades: Array<{
      questionId: string;
      earnedPoints: number;
      isCorrect: boolean;
      feedback: string | null;
    }>;
  }): Promise<StoredExamAttempt> {
    const idx = this.attempts.findIndex((a) => a.id === input.attemptId);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }

    const current = this.attempts[idx];
    const pool = this.activePool;
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE exam_attempts
           SET requires_manual_grading = $2,
               graded_by = $3,
               graded_at = $4,
               result = $5::jsonb
           WHERE id = $1`,
          [
            current.id,
            input.requiresManualGrading,
            input.gradedBy,
            input.gradedAt,
            JSON.stringify(input.result),
          ],
        );

        for (const eg of input.essayGrades) {
          const rec = this.attemptAnswers.get(input.attemptId)?.get(eg.questionId);
          await client.query(
            `INSERT INTO exam_attempt_answers (
               attempt_id, question_id, answer, is_flagged,
               earned_points, is_correct, grader_feedback, saved_at
             )
             VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8)
             ON CONFLICT (attempt_id, question_id) DO UPDATE SET
               earned_points   = EXCLUDED.earned_points,
               is_correct      = EXCLUDED.is_correct,
               grader_feedback = EXCLUDED.grader_feedback`,
            [
              current.id,
              eg.questionId,
              JSON.stringify(rec?.answer ?? ''),
              rec?.isFlagged ?? false,
              eg.earnedPoints,
              eg.isCorrect,
              eg.feedback,
              rec?.savedAt ?? input.gradedAt,
            ],
          );
        }

        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    // Chỉ công bố điểm mới cho xét thưởng và lần chấm kế tiếp sau khi lưu thành công.
    this.adjustCounters(current, -1);
    current.requiresManualGrading = input.requiresManualGrading;
    this.adjustCounters(current, 1);
    current.gradedBy = input.gradedBy;
    current.gradedAt = input.gradedAt;
    current.result = this.cloneResult(input.result);

    let byQ = this.attemptAnswers.get(input.attemptId);
    if (!byQ) {
      byQ = new Map();
      this.attemptAnswers.set(input.attemptId, byQ);
    }
    for (const eg of input.essayGrades) {
      const existing = byQ.get(eg.questionId);
      if (existing) {
        existing.earnedPoints = eg.earnedPoints;
        existing.isCorrect = eg.isCorrect;
        existing.graderFeedback = eg.feedback;
      } else {
        byQ.set(eg.questionId, {
          attemptId: input.attemptId,
          questionId: eg.questionId,
          answer: '',
          isFlagged: false,
          earnedPoints: eg.earnedPoints,
          isCorrect: eg.isCorrect,
          graderFeedback: eg.feedback,
          savedAt: input.gradedAt,
        });
      }
    }

    return this.buildAttemptWithAnswers(current);
  }

  // ===========================================================================
  // 6. EXAM VIOLATIONS & PROCTORING SUSPENSION (exam_violations)
  // ===========================================================================

  public listViolationsByAttempt(attemptId: string): StoredExamViolationRecord[] {
    return this.violations
      .filter((v) => v.attemptId === attemptId)
      .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
      .map((v) => ({ ...v }));
  }

  public getLastViolationByAttempt(attemptId: string): StoredExamViolationRecord | undefined {
    const list = this.listViolationsByAttempt(attemptId);
    return list.length > 0 ? list[list.length - 1] : undefined;
  }

  public async recordViolationAndMaybeSuspend(input: {
    attemptId: string;
    learnerId: string;
    violationType: ExamViolationType;
    details?: string | null;
    occurredAt?: string;
    autoSuspendThreshold: number | null;
  }): Promise<{
    violation: StoredExamViolationRecord;
    attempt: StoredExamAttempt;
    newlySuspended: boolean;
  }> {
    const idx = this.attempts.findIndex((a) => a.id === input.attemptId);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }

    const current = this.attempts[idx];
    const nowIso = input.occurredAt ?? new Date().toISOString();

    const violation: StoredExamViolationRecord = {
      id: generateUuidV7(),
      attemptId: input.attemptId,
      learnerId: input.learnerId,
      violationType: input.violationType,
      details: input.details ?? null,
      occurredAt: nowIso,
    };

    this.adjustCounters(current, -1);
    current.violationCount += 1;
    let newlySuspended = false;
    if (
      input.autoSuspendThreshold !== null &&
      current.status === 'IN_PROGRESS' &&
      current.violationCount >= input.autoSuspendThreshold
    ) {
      current.status = 'SUSPENDED';
      current.submittedAt = current.submittedAt ?? nowIso;
      newlySuspended = true;
    }
    this.adjustCounters(current, 1);

    const pool = this.activePool;
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO exam_violations (id, attempt_id, learner_id, violation_type, details, occurred_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            violation.id,
            violation.attemptId,
            violation.learnerId,
            violation.violationType,
            violation.details,
            violation.occurredAt,
          ],
        );
        await client.query(
          `UPDATE exam_attempts
           SET violation_count = $2,
               status = $3,
               submitted_at = $4
           WHERE id = $1`,
          [current.id, current.violationCount, current.status, current.submittedAt],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }

    this.violations.push(violation);
    return {
      violation: { ...violation },
      attempt: this.buildAttemptWithAnswers(current),
      newlySuspended,
    };
  }

  public async suspendAttemptManually(input: {
    attemptId: string;
    suspendedAt?: string;
  }): Promise<StoredExamAttempt> {
    const idx = this.attempts.findIndex((a) => a.id === input.attemptId);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lượt làm bài thi.');
    }

    const current = this.attempts[idx];
    const nowIso = input.suspendedAt ?? new Date().toISOString();
    this.adjustCounters(current, -1);
    current.status = 'SUSPENDED';
    this.adjustCounters(current, 1);
    current.submittedAt = current.submittedAt ?? nowIso;

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE exam_attempts SET status = 'SUSPENDED', submitted_at = $2 WHERE id = $1`,
        [current.id, current.submittedAt],
      );
    }

    return this.buildAttemptWithAnswers(current);
  }

  // ===========================================================================
  // 7. EXAM QUESTION REPORTS (exam_question_reports)
  // ===========================================================================

  // Worker tạo phản ánh sau khi cổng đã nạp dữ liệu. Đọc trực tiếp ở cổng,
  // không trộn với bản trong bộ nhớ có thể cũ hoặc đã được xử lý.
  private get reportPool(): Pool | null {
    return process.env.EXAM_CLUSTER_ID && process.env.EXAM_WORKER_INDEX === undefined
      ? this.activePool : null;
  }

  public async listQuestionReports(filter?: {
    status?: QuestionReportStatus;
    questionId?: string;
    sessionId?: string;
  }): Promise<StoredExamQuestionReportRecord[]> {
    const pool = this.reportPool;
    if (pool) {
      if ((filter?.questionId && !reportUuid.safeParse(filter.questionId).success) ||
          (filter?.sessionId && !reportUuid.safeParse(filter.sessionId).success)) return [];
      const { rows } = await pool.query(
        `SELECT ${reportColumns} FROM exam_question_reports
         WHERE ($1::varchar IS NULL OR status = $1)
           AND ($2::uuid IS NULL OR question_id = $2)
           AND ($3::uuid IS NULL OR session_id = $3)
         ORDER BY created_at DESC, id ASC`,
        [filter?.status ?? null, filter?.questionId || null, filter?.sessionId || null],
      );
      return rows.map((r) => this.mapQuestionReport(r));
    }
    return this.questionReports
      .filter((r) => !filter?.status || r.status === filter.status)
      .filter((r) => !filter?.questionId || r.questionId === filter.questionId)
      .filter((r) => !filter?.sessionId || r.sessionId === filter.sessionId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((r) => ({ ...r }));
  }

  public async getQuestionReport(id: string | null | undefined): Promise<StoredExamQuestionReportRecord | undefined> {
    if (!id) return undefined;
    const pool = this.reportPool;
    if (pool) {
      if (!reportUuid.safeParse(id).success) return undefined;
      const { rows } = await pool.query(`SELECT ${reportColumns} FROM exam_question_reports WHERE id = $1`, [id]);
      return rows[0] && this.mapQuestionReport(rows[0]);
    }
    const found = this.questionReports.find((r) => r.id === id);
    return found ? { ...found } : undefined;
  }

  public async createQuestionReport(input: {
    questionId: string;
    attemptId: string | null;
    sessionId: string | null;
    reporterId: string;
    reason: string;
    description?: string | null;
  }): Promise<StoredExamQuestionReportRecord> {
    const now = new Date().toISOString();

    const record: StoredExamQuestionReportRecord = {
      id: generateUuidV7(),
      questionId: input.questionId,
      attemptId: input.attemptId,
      sessionId: input.sessionId,
      reporterId: input.reporterId,
      reason: input.reason.trim(),
      description: input.description?.trim() || null,
      status: 'OPEN',
      resolvedBy: null,
      resolvedNote: null,
      createdAt: now,
      resolvedAt: null,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO exam_question_reports (
           id, question_id, attempt_id, session_id, reporter_id,
           reason, description, status, created_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          record.id,
          record.questionId,
          record.attemptId,
          record.sessionId,
          record.reporterId,
          record.reason,
          record.description,
          record.status,
          record.createdAt,
        ],
      );
    }

    this.questionReports.push(record);
    return { ...record };
  }

  public async resolveQuestionReport(
    reportId: string,
    input: {
      status: QuestionReportStatus;
      resolvedBy: string;
      resolvedNote?: string | null;
    },
  ): Promise<StoredExamQuestionReportRecord> {
    const gateway = this.reportPool;
    if (gateway) {
      // Hai quản trị viên cùng xử lý: chỉ lần đổi trạng thái đầu tiên được ghi.
      const resolved = input.status === 'RESOLVED';
      const { rows } = await gateway.query(
        `UPDATE exam_question_reports
         SET status = $2, resolved_by = $3, resolved_note = COALESCE($4, resolved_note), resolved_at = $5
         WHERE id = $1 AND status <> $2
         RETURNING ${reportColumns}`,
        [reportId, input.status, resolved ? input.resolvedBy : null,
          input.resolvedNote ?? null, resolved ? new Date().toISOString() : null],
      );
      if (!rows[0]) {
        throw new AppException('RESOURCE_CONFLICT', 'Trạng thái phản ánh đã thay đổi. Vui lòng tải lại danh sách.');
      }
      return this.mapQuestionReport(rows[0]);
    }
    const idx = this.questionReports.findIndex((r) => r.id === reportId);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy phản ánh báo lỗi câu hỏi.');
    }

    const current = { ...this.questionReports[idx] };
    const now = new Date().toISOString();
    current.status = input.status;
    current.resolvedNote = input.resolvedNote ?? current.resolvedNote;
    if (input.status === 'RESOLVED') {
      current.resolvedBy = input.resolvedBy;
      current.resolvedAt = now;
    } else {
      current.resolvedBy = null;
      current.resolvedAt = null;
    }

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE exam_question_reports
         SET status = $2,
             resolved_by = $3,
             resolved_note = $4,
             resolved_at = $5
         WHERE id = $1`,
        [
          current.id,
          current.status,
          current.resolvedBy,
          current.resolvedNote,
          current.resolvedAt,
        ],
      );
    }

    this.questionReports[idx] = current;
    return { ...current };
  }
}
