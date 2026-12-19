import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { postgresConnectionTimeout } from './postgres-config';
import {
  AssignmentSubmissionStatus,
  generateUuidV7,
  LessonProgressStatus,
  ScheduleEventType,
  WatchedInterval,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import {
  createSprint3SeedSnapshot,
  StoredAssignmentAttachment,
  StoredAssignmentRecord,
  StoredAssignmentSubmissionRecord,
  StoredClassSessionRecord,
  StoredLessonNoteRecord,
  StoredLessonProgressRecord,
} from './sprint3-seed-data';

@Injectable()
export class Sprint3StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Sprint3StoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private lessonProgress: StoredLessonProgressRecord[] = [];
  private lessonNotes: StoredLessonNoteRecord[] = [];
  private assignments: StoredAssignmentRecord[] = [];
  private assignmentSubmissions: StoredAssignmentSubmissionRecord[] = [];
  private classSessions: StoredClassSessionRecord[] = [];

  constructor() {
    this.resetToSeed();
  }

  private get activePool(): Pool | null {
    return this.storageMode === 'postgres' ? this.pgPool : null;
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

  private normalizeIntervals(raw: unknown): WatchedInterval[] {
    if (!Array.isArray(raw)) return [];
    const out: WatchedInterval[] = [];
    for (const item of raw) {
      if (Array.isArray(item) && item.length >= 2) {
        const start = Number(item[0]);
        const end = Number(item[1]);
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start && start >= 0) {
          out.push([start, end]);
        }
      }
    }
    return out;
  }

  private normalizeAttachments(raw: unknown): StoredAssignmentAttachment[] {
    if (!Array.isArray(raw)) return [];
    const out: StoredAssignmentAttachment[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      out.push({
        id: String(obj.id ?? generateUuidV7()),
        fileName: String(obj.fileName ?? ''),
        objectKey: String(obj.objectKey ?? obj.storageKey ?? ''),
        sizeBytes: Number(obj.sizeBytes ?? obj.fileSizeBytes ?? 0),
        mimeType: String(obj.mimeType ?? 'application/octet-stream'),
        uploadedAt: this.toIsoString(obj.uploadedAt),
      });
    }
    return out;
  }

  private cloneProgress(p: StoredLessonProgressRecord): StoredLessonProgressRecord {
    return {
      ...p,
      watchedIntervals: p.watchedIntervals.map(([s, e]) => [s, e]),
      scormCmiData: { ...p.scormCmiData },
    };
  }

  private cloneAssignment(a: StoredAssignmentRecord): StoredAssignmentRecord {
    return {
      ...a,
      allowedExtensions: [...a.allowedExtensions],
    };
  }

  private cloneSubmission(s: StoredAssignmentSubmissionRecord): StoredAssignmentSubmissionRecord {
    return {
      ...s,
      answersHtml: { ...s.answersHtml },
      attachments: s.attachments.map((att) => ({ ...att })),
    };
  }

  public resetToSeed(): void {
    const snap = createSprint3SeedSnapshot();
    this.lessonProgress = snap.lessonProgress.map((p) => this.cloneProgress(p));
    this.lessonNotes = snap.lessonNotes.map((n) => ({ ...n }));
    this.assignments = snap.assignments.map((a) => this.cloneAssignment(a));
    this.assignmentSubmissions = snap.assignmentSubmissions.map((s) => this.cloneSubmission(s));
    this.classSessions = snap.classSessions.map((cs) => ({ ...cs }));
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const requirePostgres = process.env.STORAGE_MODE === 'postgres';
    const forceMemory = process.env.STORAGE_MODE === 'in-memory' ||
      (process.env.NODE_ENV === 'test' && !requirePostgres);
    if (requirePostgres && !dbUrl) throw new Error('STORAGE_MODE=postgres requires DATABASE_URL');

    if (!dbUrl || forceMemory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo Sprint3Store ở chế độ In-Memory Seeded (${this.lessonProgress.length} tiến độ, ${this.lessonNotes.length} ghi chú, ${this.assignments.length} bài tự luận, ${this.assignmentSubmissions.length} bài nộp, ${this.classSessions.length} buổi lịch).`,
      );
      return;
    }

    const candidatePool = new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: postgresConnectionTimeout(),
      idleTimeoutMillis: 10000,
      max: process.env.EXAM_WORKER_INDEX === undefined ? 10 : 1,
    });

    try {
      await this.hydrateFromPostgres(candidatePool);
      this.pgPool = candidatePool;
      this.storageMode = 'postgres';
      this.logger.log(
        `Đã đồng bộ 5 bảng Sprint 3 từ PostgreSQL (${this.lessonProgress.length} tiến độ, ${this.lessonNotes.length} ghi chú, ${this.assignments.length} bài tự luận, ${this.assignmentSubmissions.length} bài nộp, ${this.classSessions.length} buổi lịch).`,
      );
    } catch (err) {
      await candidatePool.end().catch(() => undefined);
      if (requirePostgres) throw err;
      this.resetToSeed();
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho Sprint 3 — dùng In-Memory Seeded Persistence (${this.assignments.length} bài tự luận, ${this.classSessions.length} buổi lịch).`,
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
    const [lpRes, lnRes, asgRes, subRes, sesRes] = await Promise.all([
      pool.query(
        `SELECT id, enrollment_id, lesson_id, status, watched_intervals, watched_seconds,
                duration_seconds, completion_percent, last_position_seconds, max_reached_seconds,
                scorm_cmi_data, scorm_lesson_status, scorm_score_raw, completed_at, created_at, updated_at
         FROM lesson_progress ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, enrollment_id, lesson_id, learner_id, timestamp_seconds, content, created_at, updated_at
         FROM lesson_notes ORDER BY timestamp_seconds ASC, created_at ASC`,
      ),
      pool.query(
        `SELECT id, course_id, class_id, lesson_id, title, instructions, max_score, passing_score,
                due_at, allow_late_submission, max_file_size_mb, allowed_extensions, created_by,
                created_at, updated_at, deleted_at
         FROM assignments WHERE deleted_at IS NULL ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, assignment_id, enrollment_id, learner_id, status, content_html, answers_html, attachments,
                submitted_at, score, feedback, graded_by, graded_at, created_at, updated_at
         FROM assignment_submissions ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, class_id, title, session_type, start_at, end_at, location_or_url,
                instructor_id, description, created_at, updated_at
         FROM class_sessions ORDER BY start_at ASC`,
      ),
    ]);

    this.lessonProgress = lpRes.rows.map((r) => ({
      id: String(r.id),
      enrollmentId: String(r.enrollment_id),
      lessonId: String(r.lesson_id),
      status: (r.status as LessonProgressStatus) || 'NOT_STARTED',
      watchedIntervals: this.normalizeIntervals(r.watched_intervals),
      watchedSeconds: Number(r.watched_seconds ?? 0),
      durationSeconds: Number(r.duration_seconds ?? 0),
      completionPercent: Number(r.completion_percent ?? 0),
      lastPositionSeconds: Number(r.last_position_seconds ?? 0),
      maxReachedSeconds: Number(r.max_reached_seconds ?? 0),
      scormCmiData:
        r.scorm_cmi_data && typeof r.scorm_cmi_data === 'object'
          ? (r.scorm_cmi_data as Record<string, unknown>)
          : {},
      scormLessonStatus: r.scorm_lesson_status ? String(r.scorm_lesson_status) : null,
      scormScoreRaw: r.scorm_score_raw !== null && r.scorm_score_raw !== undefined ? Number(r.scorm_score_raw) : null,
      completedAt: this.toNullableIsoString(r.completed_at),
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.lessonNotes = lnRes.rows.map((r) => ({
      id: String(r.id),
      enrollmentId: String(r.enrollment_id),
      lessonId: String(r.lesson_id),
      learnerId: String(r.learner_id),
      timestampSeconds: Number(r.timestamp_seconds ?? 0),
      content: String(r.content ?? ''),
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.assignments = asgRes.rows.map((r) => ({
      id: String(r.id),
      courseId: String(r.course_id),
      classId: r.class_id ? String(r.class_id) : null,
      lessonId: r.lesson_id ? String(r.lesson_id) : null,
      title: String(r.title),
      instructions: String(r.instructions ?? ''),
      maxScore: Number(r.max_score ?? 10),
      passingScore: Number(r.passing_score ?? 5),
      dueAt: this.toNullableIsoString(r.due_at),
      allowLateSubmission: Boolean(r.allow_late_submission),
      maxFileSizeMb: Number(r.max_file_size_mb ?? 20),
      allowedExtensions: Array.isArray(r.allowed_extensions)
        ? r.allowed_extensions.map((ext: unknown) => String(ext))
        : ['.pdf', '.doc', '.docx'],
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
      deletedAt: this.toNullableIsoString(r.deleted_at),
    }));

    this.assignmentSubmissions = subRes.rows.map((r) => ({
      id: String(r.id),
      assignmentId: String(r.assignment_id),
      enrollmentId: String(r.enrollment_id),
      learnerId: String(r.learner_id),
      status: (r.status as AssignmentSubmissionStatus) || 'DRAFT',
      contentHtml: String(r.content_html ?? ''),
      answersHtml:
        r.answers_html && typeof r.answers_html === 'object'
          ? (r.answers_html as Record<string, string>)
          : {},
      attachments: this.normalizeAttachments(r.attachments),
      submittedAt: this.toNullableIsoString(r.submitted_at),
      score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
      feedback: r.feedback ? String(r.feedback) : null,
      gradedBy: r.graded_by ? String(r.graded_by) : null,
      gradedAt: this.toNullableIsoString(r.graded_at),
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));

    this.classSessions = sesRes.rows.map((r) => ({
      id: String(r.id),
      classId: String(r.class_id),
      title: String(r.title),
      sessionType: (r.session_type as ScheduleEventType) || 'ONLINE_LIVE',
      startAt: this.toIsoString(r.start_at),
      endAt: this.toIsoString(r.end_at),
      locationOrUrl: r.location_or_url ? String(r.location_or_url) : null,
      instructorId: r.instructor_id ? String(r.instructor_id) : null,
      description: r.description ? String(r.description) : null,
      createdAt: this.toIsoString(r.created_at),
      updatedAt: this.toIsoString(r.updated_at),
    }));
  }

  // ===========================================================================
  // 1. LESSON PROGRESS (Video Anti-Skip & SCORM 1.2/2004 CMI)
  // ===========================================================================

  public listAllLessonProgress(): StoredLessonProgressRecord[] {
    return this.lessonProgress.map((p) => this.cloneProgress(p));
  }

  public listLessonProgressByEnrollment(enrollmentId: string): StoredLessonProgressRecord[] {
    return this.lessonProgress
      .filter((p) => p.enrollmentId === enrollmentId)
      .map((p) => this.cloneProgress(p));
  }

  public getLessonProgress(
    enrollmentId: string,
    lessonId: string,
  ): StoredLessonProgressRecord | undefined {
    const found = this.lessonProgress.find(
      (p) => p.enrollmentId === enrollmentId && p.lessonId === lessonId,
    );
    return found ? this.cloneProgress(found) : undefined;
  }

  public async upsertLessonProgress(input: {
    enrollmentId: string;
    lessonId: string;
    status: LessonProgressStatus;
    watchedIntervals: WatchedInterval[];
    watchedSeconds: number;
    durationSeconds: number;
    completionPercent: number;
    lastPositionSeconds: number;
    maxReachedSeconds: number;
    scormCmiData?: Record<string, unknown>;
    scormLessonStatus?: string | null;
    scormScoreRaw?: number | null;
    completedAt?: string | null;
  }): Promise<StoredLessonProgressRecord> {
    const now = new Date().toISOString();
    const existingIdx = this.lessonProgress.findIndex(
      (p) => p.enrollmentId === input.enrollmentId && p.lessonId === input.lessonId,
    );

    let record: StoredLessonProgressRecord;
    if (existingIdx >= 0) {
      const current = this.lessonProgress[existingIdx];
      record = {
        ...current,
        status: input.status,
        watchedIntervals: input.watchedIntervals.map(([s, e]) => [s, e]),
        watchedSeconds: Math.max(0, Math.round(input.watchedSeconds)),
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        completionPercent: Math.min(100, Math.max(0, Number(input.completionPercent.toFixed(2)))),
        lastPositionSeconds: Math.max(0, Math.round(input.lastPositionSeconds)),
        maxReachedSeconds: Math.max(0, Math.round(input.maxReachedSeconds)),
        scormCmiData:
          input.scormCmiData !== undefined ? { ...input.scormCmiData } : { ...current.scormCmiData },
        scormLessonStatus:
          input.scormLessonStatus !== undefined
            ? input.scormLessonStatus
            : current.scormLessonStatus,
        scormScoreRaw:
          input.scormScoreRaw !== undefined ? input.scormScoreRaw : current.scormScoreRaw,
        completedAt:
          input.completedAt !== undefined
            ? input.completedAt
            : input.status === 'COMPLETED'
              ? (current.completedAt ?? now)
              : current.completedAt,
        updatedAt: now,
      };
    } else {
      record = {
        id: generateUuidV7(),
        enrollmentId: input.enrollmentId,
        lessonId: input.lessonId,
        status: input.status,
        watchedIntervals: input.watchedIntervals.map(([s, e]) => [s, e]),
        watchedSeconds: Math.max(0, Math.round(input.watchedSeconds)),
        durationSeconds: Math.max(0, Math.round(input.durationSeconds)),
        completionPercent: Math.min(100, Math.max(0, Number(input.completionPercent.toFixed(2)))),
        lastPositionSeconds: Math.max(0, Math.round(input.lastPositionSeconds)),
        maxReachedSeconds: Math.max(0, Math.round(input.maxReachedSeconds)),
        scormCmiData: input.scormCmiData ? { ...input.scormCmiData } : {},
        scormLessonStatus: input.scormLessonStatus ?? null,
        scormScoreRaw: input.scormScoreRaw ?? null,
        completedAt:
          input.completedAt !== undefined
            ? input.completedAt
            : input.status === 'COMPLETED'
              ? now
              : null,
        createdAt: now,
        updatedAt: now,
      };
    }

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query<{ id: string }>(
        `INSERT INTO lesson_progress (
           id, enrollment_id, lesson_id, status, watched_intervals, watched_seconds,
           duration_seconds, completion_percent, last_position_seconds, max_reached_seconds,
           scorm_cmi_data, scorm_lesson_status, scorm_score_raw, completed_at
         )
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14)
         ON CONFLICT (enrollment_id, lesson_id) DO UPDATE SET
           status                = EXCLUDED.status,
           watched_intervals     = EXCLUDED.watched_intervals,
           watched_seconds       = EXCLUDED.watched_seconds,
           duration_seconds      = EXCLUDED.duration_seconds,
           completion_percent    = EXCLUDED.completion_percent,
           last_position_seconds = EXCLUDED.last_position_seconds,
           max_reached_seconds   = EXCLUDED.max_reached_seconds,
           scorm_cmi_data        = EXCLUDED.scorm_cmi_data,
           scorm_lesson_status   = EXCLUDED.scorm_lesson_status,
           scorm_score_raw       = EXCLUDED.scorm_score_raw,
           completed_at          = EXCLUDED.completed_at
         RETURNING id`,
        [
          record.id,
          record.enrollmentId,
          record.lessonId,
          record.status,
          JSON.stringify(record.watchedIntervals),
          record.watchedSeconds,
          record.durationSeconds,
          record.completionPercent,
          record.lastPositionSeconds,
          record.maxReachedSeconds,
          JSON.stringify(record.scormCmiData),
          record.scormLessonStatus,
          record.scormScoreRaw,
          record.completedAt,
        ],
      );
      record.id = saved.rows[0].id;
    }

    const index = this.lessonProgress.findIndex((p) => p.id === record.id);
    if (index < 0) this.lessonProgress.push(record);
    else this.lessonProgress[index] = record;
    return this.cloneProgress(record);
  }

  // ===========================================================================
  // 2. LESSON NOTES (Ghi chú bài giảng cá nhân)
  // ===========================================================================

  public listLessonNotes(enrollmentId: string, lessonId: string): StoredLessonNoteRecord[] {
    return this.lessonNotes
      .filter((n) => n.enrollmentId === enrollmentId && n.lessonId === lessonId)
      .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.createdAt.localeCompare(b.createdAt))
      .map((n) => ({ ...n }));
  }

  public listLessonNotesByLearner(learnerId: string): StoredLessonNoteRecord[] {
    return this.lessonNotes
      .filter((n) => n.learnerId === learnerId)
      .map((n) => ({ ...n }));
  }

  public getLessonNoteById(id: string): StoredLessonNoteRecord | undefined {
    const found = this.lessonNotes.find((n) => n.id === id);
    return found ? { ...found } : undefined;
  }

  public async createLessonNote(input: {
    enrollmentId: string;
    lessonId: string;
    learnerId: string;
    timestampSeconds: number;
    content: string;
  }): Promise<StoredLessonNoteRecord> {
    const now = new Date().toISOString();
    const record: StoredLessonNoteRecord = {
      id: generateUuidV7(),
      enrollmentId: input.enrollmentId,
      lessonId: input.lessonId,
      learnerId: input.learnerId,
      timestampSeconds: Math.max(0, Math.round(input.timestampSeconds)),
      content: input.content,
      createdAt: now,
      updatedAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO lesson_notes (id, enrollment_id, lesson_id, learner_id, timestamp_seconds, content)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          record.id,
          record.enrollmentId,
          record.lessonId,
          record.learnerId,
          record.timestampSeconds,
          record.content,
        ],
      );
    }

    this.lessonNotes.push(record);
    return { ...record };
  }

  public async updateLessonNote(
    id: string,
    patch: { timestampSeconds?: number; content?: string },
  ): Promise<StoredLessonNoteRecord> {
    const idx = this.lessonNotes.findIndex((n) => n.id === id);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ghi chú bài học.');
    }
    const current = { ...this.lessonNotes[idx] };
    if (patch.timestampSeconds !== undefined) {
      current.timestampSeconds = Math.max(0, Math.round(patch.timestampSeconds));
    }
    if (patch.content !== undefined) {
      current.content = patch.content;
    }
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query(
        `UPDATE lesson_notes SET timestamp_seconds = $2, content = $3 WHERE id = $1`,
        [current.id, current.timestampSeconds, current.content],
      );
      if (!saved.rowCount) throw new AppException('RESOURCE_NOT_FOUND');
    }

    const index = this.lessonNotes.findIndex((n) => n.id === id);
    if (index >= 0) this.lessonNotes[index] = current;
    return { ...current };
  }

  public async deleteLessonNote(id: string): Promise<boolean> {
    const idx = this.lessonNotes.findIndex((n) => n.id === id);
    if (idx < 0) return false;

    const pool = this.activePool;
    if (pool) {
      const removed = await pool.query(`DELETE FROM lesson_notes WHERE id = $1`, [id]);
      this.lessonNotes = this.lessonNotes.filter((n) => n.id !== id);
      return removed.rowCount === 1;
    }
    this.lessonNotes.splice(idx, 1);
    return true;
  }

  // ===========================================================================
  // 3. ASSIGNMENTS (Đề bài tập tự luận — Dùng chung cho Learning & Assignments)
  // ===========================================================================

  public listAssignments(filter?: {
    courseId?: string;
    classId?: string;
    lessonId?: string;
  }): StoredAssignmentRecord[] {
    return this.assignments
      .filter((a) => !a.deletedAt)
      .filter((a) => !filter?.courseId || a.courseId === filter.courseId)
      .filter((a) => !filter?.classId || a.classId === filter.classId)
      .filter((a) => !filter?.lessonId || a.lessonId === filter.lessonId)
      .map((a) => this.cloneAssignment(a));
  }

  public getAssignmentById(id: string | null | undefined): StoredAssignmentRecord | undefined {
    if (!id) return undefined;
    const found = this.assignments.find((a) => a.id === id && !a.deletedAt);
    return found ? this.cloneAssignment(found) : undefined;
  }

  public async createAssignment(input: {
    courseId: string;
    classId?: string | null;
    lessonId?: string | null;
    title: string;
    instructions: string;
    maxScore?: number;
    passingScore?: number;
    dueAt?: string | null;
    allowLateSubmission?: boolean;
    maxFileSizeMb?: number;
    allowedExtensions?: string[];
    createdBy?: string | null;
  }): Promise<StoredAssignmentRecord> {
    const now = new Date().toISOString();
    const record: StoredAssignmentRecord = {
      id: generateUuidV7(),
      courseId: input.courseId,
      classId: input.classId ?? null,
      lessonId: input.lessonId ?? null,
      title: input.title,
      instructions: input.instructions,
      maxScore: input.maxScore ?? 10,
      passingScore: input.passingScore ?? 5,
      dueAt: input.dueAt ?? null,
      allowLateSubmission: input.allowLateSubmission ?? false,
      maxFileSizeMb: input.maxFileSizeMb ?? 20,
      allowedExtensions: input.allowedExtensions ? [...input.allowedExtensions] : ['.pdf', '.doc', '.docx'],
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO assignments (
           id, course_id, class_id, lesson_id, title, instructions, max_score, passing_score,
           due_at, allow_late_submission, max_file_size_mb, allowed_extensions, created_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13)`,
        [
          record.id,
          record.courseId,
          record.classId,
          record.lessonId,
          record.title,
          record.instructions,
          record.maxScore,
          record.passingScore,
          record.dueAt,
          record.allowLateSubmission,
          record.maxFileSizeMb,
          JSON.stringify(record.allowedExtensions),
          record.createdBy,
        ],
      );
    }

    this.assignments.push(record);
    return this.cloneAssignment(record);
  }

  public async updateAssignment(
    id: string,
    patch: Partial<
      Pick<
        StoredAssignmentRecord,
        | 'title'
        | 'instructions'
        | 'maxScore'
        | 'passingScore'
        | 'dueAt'
        | 'allowLateSubmission'
        | 'maxFileSizeMb'
        | 'allowedExtensions'
      >
    >,
  ): Promise<StoredAssignmentRecord> {
    const idx = this.assignments.findIndex((a) => a.id === id && !a.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }
    const current = { ...this.assignments[idx] };
    if (patch.title !== undefined) current.title = patch.title;
    if (patch.instructions !== undefined) current.instructions = patch.instructions;
    if (patch.maxScore !== undefined) current.maxScore = patch.maxScore;
    if (patch.passingScore !== undefined) current.passingScore = patch.passingScore;
    if (patch.dueAt !== undefined) current.dueAt = patch.dueAt;
    if (patch.allowLateSubmission !== undefined)
      current.allowLateSubmission = patch.allowLateSubmission;
    if (patch.maxFileSizeMb !== undefined) current.maxFileSizeMb = patch.maxFileSizeMb;
    if (patch.allowedExtensions !== undefined)
      current.allowedExtensions = [...patch.allowedExtensions];
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query(
        `UPDATE assignments
         SET title = $2, instructions = $3, max_score = $4, passing_score = $5,
             due_at = $6, allow_late_submission = $7, max_file_size_mb = $8, allowed_extensions = $9::jsonb
         WHERE id = $1 AND deleted_at IS NULL`,
        [
          current.id,
          current.title,
          current.instructions,
          current.maxScore,
          current.passingScore,
          current.dueAt,
          current.allowLateSubmission,
          current.maxFileSizeMb,
          JSON.stringify(current.allowedExtensions),
        ],
      );
      if (!saved.rowCount) throw new AppException('RESOURCE_NOT_FOUND');
    }

    this.assignments[idx] = current;
    return this.cloneAssignment(current);
  }

  public async softDeleteAssignment(id: string): Promise<boolean> {
    const idx = this.assignments.findIndex((a) => a.id === id && !a.deletedAt);
    if (idx < 0) return false;
    const now = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      const removed = await pool.query(
        'UPDATE assignments SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL', [id],
      );
      if (!removed.rowCount) {
        this.assignments[idx].deletedAt = now;
        return false;
      }
    }
    this.assignments[idx].deletedAt = now;
    this.assignments[idx].updatedAt = now;
    return true;
  }

  // ===========================================================================
  // 4. ASSIGNMENT SUBMISSIONS (Auto-save Draft, Nộp bài & Chấm điểm)
  // ===========================================================================

  public listAllSubmissions(): StoredAssignmentSubmissionRecord[] {
    return this.assignmentSubmissions.map((s) => this.cloneSubmission(s));
  }

  public listSubmissionsByAssignment(
    assignmentId: string,
    status?: AssignmentSubmissionStatus,
  ): StoredAssignmentSubmissionRecord[] {
    return this.assignmentSubmissions
      .filter((s) => s.assignmentId === assignmentId)
      .filter((s) => !status || s.status === status)
      .map((s) => this.cloneSubmission(s));
  }

  public listSubmissionsByLearner(learnerId: string): StoredAssignmentSubmissionRecord[] {
    return this.assignmentSubmissions
      .filter((s) => s.learnerId === learnerId)
      .map((s) => this.cloneSubmission(s));
  }

  public getSubmissionById(
    id: string | null | undefined,
  ): StoredAssignmentSubmissionRecord | undefined {
    if (!id) return undefined;
    const found = this.assignmentSubmissions.find((s) => s.id === id);
    return found ? this.cloneSubmission(found) : undefined;
  }

  public getSubmissionByAssignmentAndLearner(
    assignmentId: string,
    learnerId: string,
  ): StoredAssignmentSubmissionRecord | undefined {
    const found = this.assignmentSubmissions.find(
      (s) => s.assignmentId === assignmentId && s.learnerId === learnerId,
    );
    return found ? this.cloneSubmission(found) : undefined;
  }

  public async upsertSubmission(input: {
    assignmentId: string;
    enrollmentId: string;
    learnerId: string;
    status: AssignmentSubmissionStatus;
    contentHtml?: string;
    answersHtml?: Record<string, string>;
    attachments?: StoredAssignmentAttachment[];
    submittedAt?: string | null;
  }): Promise<StoredAssignmentSubmissionRecord> {
    const now = new Date().toISOString();
    const existingIdx = this.assignmentSubmissions.findIndex(
      (s) => s.assignmentId === input.assignmentId && s.learnerId === input.learnerId,
    );

    let record: StoredAssignmentSubmissionRecord;
    if (existingIdx >= 0) {
      const current = this.assignmentSubmissions[existingIdx];
      if (!this.activePool && current.status === 'GRADED') throw new AppException('ASSIGNMENT_ALREADY_GRADED');
      if (!this.activePool && current.status === 'SUBMITTED') throw new AppException('RESOURCE_CONFLICT');
      record = {
        ...current,
        enrollmentId: input.enrollmentId || current.enrollmentId,
        status: input.status,
        contentHtml: input.contentHtml !== undefined ? input.contentHtml : current.contentHtml,
        answersHtml:
          input.answersHtml !== undefined ? { ...input.answersHtml } : { ...current.answersHtml },
        attachments:
          input.attachments !== undefined
            ? input.attachments.map((att) => ({ ...att }))
            : current.attachments.map((att) => ({ ...att })),
        submittedAt: input.submittedAt !== undefined ? input.submittedAt : current.submittedAt,
        updatedAt: now,
      };
    } else {
      record = {
        id: generateUuidV7(),
        assignmentId: input.assignmentId,
        enrollmentId: input.enrollmentId,
        learnerId: input.learnerId,
        status: input.status,
        contentHtml: input.contentHtml ?? '',
        answersHtml: input.answersHtml ? { ...input.answersHtml } : {},
        attachments: input.attachments ? input.attachments.map((att) => ({ ...att })) : [],
        submittedAt: input.submittedAt ?? null,
        score: null,
        feedback: null,
        gradedBy: null,
        gradedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    }

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query<{ id: string }>(
        `INSERT INTO assignment_submissions (
           id, assignment_id, enrollment_id, learner_id, status, content_html, answers_html, attachments, submitted_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9)
         ON CONFLICT (assignment_id, learner_id) DO UPDATE SET
           status       = EXCLUDED.status,
           content_html = EXCLUDED.content_html,
           answers_html = EXCLUDED.answers_html,
           attachments  = EXCLUDED.attachments,
           submitted_at = EXCLUDED.submitted_at
         WHERE assignment_submissions.status IN ('DRAFT', 'RETURNED')
         RETURNING id`,
        [
          record.id,
          record.assignmentId,
          record.enrollmentId,
          record.learnerId,
          record.status,
          record.contentHtml,
          JSON.stringify(record.answersHtml),
          JSON.stringify(record.attachments),
          record.submittedAt,
        ],
      );
      if (!saved.rowCount) {
        const status = await pool.query<{ status: AssignmentSubmissionStatus }>(
          'SELECT status FROM assignment_submissions WHERE assignment_id = $1 AND learner_id = $2',
          [record.assignmentId, record.learnerId],
        );
        throw new AppException(status.rows[0]?.status === 'GRADED' ? 'ASSIGNMENT_ALREADY_GRADED' : 'RESOURCE_CONFLICT');
      }
      record.id = saved.rows[0].id;
    }

    const index = this.assignmentSubmissions.findIndex(
      (submission) =>
        submission.assignmentId === record.assignmentId &&
        submission.learnerId === record.learnerId,
    );
    if (index < 0) this.assignmentSubmissions.push(record);
    else this.assignmentSubmissions[index] = record;
    return this.cloneSubmission(record);
  }

  public async gradeSubmission(
    id: string,
    input: {
      status: 'GRADED' | 'RETURNED';
      score: number;
      feedback: string | null;
      gradedBy: string;
      gradedAt?: string;
    },
  ): Promise<StoredAssignmentSubmissionRecord> {
    const idx = this.assignmentSubmissions.findIndex((s) => s.id === id);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài nộp tự luận để chấm điểm.');
    }
    const now = new Date().toISOString();
    const current = { ...this.assignmentSubmissions[idx] };
    if (!this.activePool && current.status !== 'SUBMITTED' && current.status !== 'GRADED') {
      throw new AppException('RESOURCE_CONFLICT');
    }
    current.status = input.status;
    current.score = Number(input.score.toFixed(2));
    current.feedback = input.feedback;
    current.gradedBy = input.gradedBy;
    current.gradedAt = input.gradedAt ?? now;
    current.updatedAt = now;

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query(
        `UPDATE assignment_submissions
         SET status = $2, score = $3, feedback = $4, graded_by = $5, graded_at = $6
         WHERE id = $1 AND status IN ('SUBMITTED', 'GRADED')`,
        [
          current.id,
          current.status,
          current.score,
          current.feedback,
          current.gradedBy,
          current.gradedAt,
        ],
      );
      if (!saved.rowCount) throw new AppException('RESOURCE_CONFLICT');
    }

    this.assignmentSubmissions[idx] = current;
    return this.cloneSubmission(current);
  }

  // ===========================================================================
  // 5. CLASS SESSIONS (Lịch buổi học, nhắc thi & hạn nộp bài)
  // ===========================================================================

  public listClassSessions(filter?: {
    classIds?: string[];
    from?: string;
    to?: string;
    sessionType?: ScheduleEventType;
  }): StoredClassSessionRecord[] {
    const classIdSet = filter?.classIds ? new Set(filter.classIds) : null;
    const fromMs = filter?.from ? Date.parse(filter.from) : NaN;
    const toMs = filter?.to ? Date.parse(filter.to) : NaN;

    return this.classSessions
      .filter((s) => !classIdSet || classIdSet.has(s.classId))
      .filter((s) => !filter?.sessionType || s.sessionType === filter.sessionType)
      .filter((s) => {
        const startMs = Date.parse(s.startAt);
        const endMs = Date.parse(s.endAt);
        if (Number.isFinite(fromMs) && endMs < fromMs) return false;
        if (Number.isFinite(toMs) && startMs > toMs) return false;
        return true;
      })
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))
      .map((s) => ({ ...s }));
  }

  public async createClassSession(input: {
    classId: string;
    title: string;
    sessionType: ScheduleEventType;
    startAt: string;
    endAt: string;
    locationOrUrl?: string | null;
    instructorId?: string | null;
    description?: string | null;
  }): Promise<StoredClassSessionRecord> {
    const now = new Date().toISOString();
    const record: StoredClassSessionRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      title: input.title,
      sessionType: input.sessionType,
      startAt: input.startAt,
      endAt: input.endAt,
      locationOrUrl: input.locationOrUrl ?? null,
      instructorId: input.instructorId ?? null,
      description: input.description ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO class_sessions (
           id, class_id, title, session_type, start_at, end_at, location_or_url, instructor_id, description
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          record.id,
          record.classId,
          record.title,
          record.sessionType,
          record.startAt,
          record.endAt,
          record.locationOrUrl,
          record.instructorId,
          record.description,
        ],
      );
    }

    this.classSessions.push(record);
    return { ...record };
  }
}
