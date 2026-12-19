import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { postgresConnectionTimeout } from './postgres-config';
import {
  ClassStatus,
  CompletionThresholdsDto,
  CompletionWeightsDto,
  CourseStatus,
  DEFAULT_COMPLETION_THRESHOLDS,
  DEFAULT_COMPLETION_WEIGHTS,
  DeliveryMode,
  EnrollmentSource,
  EnrollmentStatus,
  generateUuidV7,
  MaterialType,
  ProgramStatus,
  TranscodeStatus,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import {
  createSprint2SeedSnapshot,
  StoredClassEnrollmentRecord,
  StoredClassRecord,
  StoredCourseChapterRecord,
  StoredCoursePrerequisiteRecord,
  StoredCourseRecord,
  StoredLessonMaterialRecord,
  StoredLessonRecord,
  StoredMaterialRecord,
  StoredProgramRecord,
} from './sprint2-seed-data';

export interface ChapterWithLessonsTree extends StoredCourseChapterRecord {
  lessons: Array<
    StoredLessonRecord & {
      materials: StoredLessonMaterialRecord[];
    }
  >;
}

export interface ReplaceSyllabusChapterInput {
  id?: string;
  chapterOrder: number;
  title: string;
  unlockSequentially: boolean;
  lessons: Array<{
    id?: string;
    lessonOrder: number;
    title: string;
    summaryHtml?: string | null;
    durationMinutes?: number | null;
    isMandatory: boolean;
    materials: Array<{
      id?: string;
      materialId: string;
      sortOrder: number;
      isRequired: boolean;
    }>;
  }>;
}

export interface ClassEnrollmentCounts {
  total: number;
  active: number;
  pendingApproval: number;
  waitlisted: number;
  completed: number;
  rejected: number;
  dropped: number;
}

@Injectable()
export class Sprint2StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Sprint2StoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private programs: StoredProgramRecord[] = [];
  private materials: StoredMaterialRecord[] = [];
  private courses: StoredCourseRecord[] = [];
  private coursePrerequisites: StoredCoursePrerequisiteRecord[] = [];
  private courseChapters: StoredCourseChapterRecord[] = [];
  private lessons: StoredLessonRecord[] = [];
  private lessonMaterials: StoredLessonMaterialRecord[] = [];
  private classes: StoredClassRecord[] = [];
  private enrollmentsById = new Map<string, StoredClassEnrollmentRecord>();
  private classEnrollments: StoredClassEnrollmentRecord[] = [];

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

  private normalizeWeights(raw: unknown): CompletionWeightsDto {
    if (raw && typeof raw === 'object') {
      const r = raw as Record<string, unknown>;
      return {
        content: Number(r.content ?? DEFAULT_COMPLETION_WEIGHTS.content),
        attendance: Number(r.attendance ?? DEFAULT_COMPLETION_WEIGHTS.attendance),
        quiz: Number(r.quiz ?? DEFAULT_COMPLETION_WEIGHTS.quiz),
        finalExam: Number(r.finalExam ?? r.final_exam ?? DEFAULT_COMPLETION_WEIGHTS.finalExam),
      };
    }
    return { ...DEFAULT_COMPLETION_WEIGHTS };
  }

  private normalizeThresholds(raw: unknown): CompletionThresholdsDto {
    if (raw && typeof raw === 'object') {
      const r = raw as Record<string, unknown>;
      return {
        minContentPct: Number(
          r.minContentPct ?? r.min_content_pct ?? DEFAULT_COMPLETION_THRESHOLDS.minContentPct,
        ),
        minAttendancePct: Number(
          r.minAttendancePct ??
            r.min_attendance_pct ??
            DEFAULT_COMPLETION_THRESHOLDS.minAttendancePct,
        ),
        minQuizScore:
          r.minQuizScore !== undefined
            ? Number(r.minQuizScore)
            : r.min_quiz_score !== undefined
              ? Number(r.min_quiz_score)
              : undefined,
        minFinalScore: Number(
          r.minFinalScore ??
            r.min_exam_score ??
            r.min_final_score ??
            DEFAULT_COMPLETION_THRESHOLDS.minFinalScore,
        ),
      };
    }
    return { ...DEFAULT_COMPLETION_THRESHOLDS };
  }

  private toPgThresholdsJson(t: CompletionThresholdsDto): Record<string, unknown> {
    return {
      min_content_pct: t.minContentPct ?? DEFAULT_COMPLETION_THRESHOLDS.minContentPct,
      min_attendance_pct: t.minAttendancePct ?? DEFAULT_COMPLETION_THRESHOLDS.minAttendancePct,
      min_exam_score: t.minFinalScore ?? DEFAULT_COMPLETION_THRESHOLDS.minFinalScore,
      ...(t.minQuizScore !== undefined ? { min_quiz_score: t.minQuizScore } : {}),
    };
  }

  private normalizeClassStatus(raw: string): ClassStatus {
    if (raw === 'OPEN') return 'OPEN_ENROLLMENT';
    if (raw === 'CLOSED') return 'COMPLETED';
    return (raw as ClassStatus) || 'DRAFT';
  }

  private normalizeProgramStatus(raw: string): ProgramStatus {
    if (raw === 'INACTIVE') return 'ARCHIVED';
    return (raw as ProgramStatus) || 'ACTIVE';
  }

  private normalizeEnrollmentStatus(raw: string): EnrollmentStatus {
    if (raw === 'CANCELLED') return 'DROPPED';
    if (raw === 'FAILED') return 'DROPPED';
    return (raw as EnrollmentStatus) || 'ACTIVE';
  }

  public resetToSeed(): void {
    const snap = createSprint2SeedSnapshot();
    this.programs = snap.programs.map((p) => ({ ...p }));
    this.materials = snap.materials.map((m) => ({
      ...m,
      tags: [...m.tags],
      metadata: { ...m.metadata },
    }));
    this.courses = snap.courses.map((c) => ({ ...c, objectives: [...c.objectives] }));
    this.coursePrerequisites = snap.coursePrerequisites.map((p) => ({ ...p }));
    this.courseChapters = snap.courseChapters.map((c) => ({ ...c }));
    this.lessons = snap.lessons.map((l) => ({ ...l }));
    this.lessonMaterials = snap.lessonMaterials.map((lm) => ({ ...lm }));
    this.classes = snap.classes.map((c) => ({
      ...c,
      completionWeights: { ...c.completionWeights },
      completionThresholds: { ...c.completionThresholds },
    }));
    this.classEnrollments = snap.classEnrollments.map((e) => ({ ...e }));
    this.enrollmentsById = new Map(this.classEnrollments.map((e) => [e.id, e]));
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const forceMemory =
      process.env.STORAGE_MODE === 'in-memory' || process.env.NODE_ENV === 'test';

    if (!dbUrl || forceMemory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo Sprint2Store ở chế độ In-Memory Seeded (${this.programs.length} chương trình, ${this.materials.length} học liệu, ${this.courses.length} khóa học, ${this.classes.length} lớp học).`,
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
      const probe = await candidatePool.query(`SELECT COUNT(*)::int AS cnt FROM programs`);
      if (probe.rows.length > 0) {
        this.pgPool = candidatePool;
        this.storageMode = 'postgres';
        await this.hydrateFromPostgres(candidatePool);
        this.logger.log(
          `Đã đồng bộ 9 bảng Sprint 2 từ PostgreSQL (${this.programs.length} chương trình, ${this.materials.length} học liệu, ${this.courses.length} khóa học, ${this.classes.length} lớp học, ${this.classEnrollments.length} ghi danh).`,
        );
        return;
      }
      await candidatePool.end().catch(() => undefined);
    } catch {
      await candidatePool.end().catch(() => undefined);
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho Sprint 2 — dùng In-Memory Seeded Persistence (${this.courses.length} khóa học, ${this.classes.length} lớp học).`,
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
      prgRes,
      matRes,
      crsRes,
      preRes,
      chpRes,
      lesRes,
      lmRes,
      clsRes,
      enrRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, code, name, category, program_type, description, status, created_by, created_at, updated_at, deleted_at
         FROM programs WHERE deleted_at IS NULL ORDER BY code ASC`,
      ),
      pool.query(
        `SELECT id, org_id, title, description, material_type, storage_key, hls_manifest_key, scorm_launch_url,
                mime_type, original_filename, duration_seconds, page_count, file_size_bytes, is_shared,
                transcode_status, transcode_error, metadata, created_by, created_at, updated_at, deleted_at
         FROM materials WHERE deleted_at IS NULL ORDER BY created_at DESC`,
      ),
      pool.query(
        `SELECT id, code, program_id, org_id, title, description, objectives, cover_image_url, estimated_hours,
                default_delivery_mode, has_certificate, cert_validity_months, prevent_fast_forward, status,
                created_by, created_at, updated_at, deleted_at
         FROM courses WHERE deleted_at IS NULL ORDER BY code ASC`,
      ),
      pool.query(
        `SELECT id, course_id, prereq_course_id, prereq_competency_id, min_competency_level, created_at
         FROM course_prerequisites ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, course_id, chapter_order, title, unlock_sequentially, created_at, updated_at
         FROM course_chapters ORDER BY course_id ASC, chapter_order ASC`,
      ),
      pool.query(
        `SELECT id, chapter_id, lesson_order, title, summary_html, is_mandatory, created_at, updated_at
         FROM lessons ORDER BY chapter_id ASC, lesson_order ASC`,
      ),
      pool.query(
        `SELECT id, lesson_id, material_id, sort_order, is_required, created_at
         FROM lesson_materials ORDER BY lesson_id ASC, sort_order ASC`,
      ),
      pool.query(
        `SELECT id, code, course_id, plan_item_id, host_org_id, instructor_id, name, delivery_mode, room_location,
                start_date, end_date, registration_deadline, max_learners, allow_waitlist,
                enrollment_approval_required, completion_weights, completion_thresholds, status,
                created_by, created_at, updated_at, deleted_at
         FROM classes WHERE deleted_at IS NULL ORDER BY start_date DESC`,
      ),
      pool.query(
        `SELECT id, class_id, learner_id, enroll_type, is_mandatory, status, progress_pct,
                waitlist_position, approved_by, approved_at, rejection_reason, enrolled_at, updated_at
         FROM class_enrollments ORDER BY enrolled_at ASC`,
      ),
    ]);

    if (prgRes.rows.length > 0) {
      this.programs = prgRes.rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        category: String(r.category),
        programType: String(r.program_type ?? 'Bồi dưỡng'),
        description: r.description ? String(r.description) : null,
        orgId: null,
        status: this.normalizeProgramStatus(String(r.status)),
        createdBy: r.created_by ? String(r.created_by) : null,
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at),
        deletedAt: this.toNullableIsoString(r.deleted_at),
      }));
    }

    if (matRes.rows.length > 0) {
      this.materials = matRes.rows.map((r) => {
        const meta =
          r.metadata && typeof r.metadata === 'object'
            ? (r.metadata as Record<string, unknown>)
            : {};
        const tags = Array.isArray(meta.tags) ? meta.tags.map((t) => String(t)) : [];
        return {
          id: String(r.id),
          orgId: String(r.org_id),
          title: String(r.title),
          description: r.description ? String(r.description) : null,
          materialType: String(r.material_type) as MaterialType,
          storageKey: String(r.storage_key),
          hlsManifestKey: r.hls_manifest_key ? String(r.hls_manifest_key) : null,
          scormLaunchUrl: r.scorm_launch_url ? String(r.scorm_launch_url) : null,
          mimeType: r.mime_type ? String(r.mime_type) : null,
          originalFilename: r.original_filename ? String(r.original_filename) : null,
          durationSeconds: r.duration_seconds !== null ? Number(r.duration_seconds) : null,
          pageCount: r.page_count !== null ? Number(r.page_count) : null,
          fileSizeBytes: Number(r.file_size_bytes ?? 0),
          isShared: Boolean(r.is_shared),
          transcodeStatus: String(r.transcode_status) as TranscodeStatus,
          transcodeError: r.transcode_error ? String(r.transcode_error) : null,
          tags,
          metadata: meta,
          createdBy: r.created_by ? String(r.created_by) : '',
          createdAt: this.toIsoString(r.created_at),
          updatedAt: this.toIsoString(r.updated_at),
          deletedAt: this.toNullableIsoString(r.deleted_at),
        };
      });
    }

    if (crsRes.rows.length > 0) {
      this.courses = crsRes.rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        programId: r.program_id ? String(r.program_id) : null,
        orgId: r.org_id ? String(r.org_id) : null,
        title: String(r.title),
        description: r.description ? String(r.description) : null,
        objectives: Array.isArray(r.objectives) ? r.objectives.map((o) => String(o)) : [],
        coverImageUrl: r.cover_image_url ? String(r.cover_image_url) : null,
        estimatedHours: Number(r.estimated_hours ?? 0),
        defaultDeliveryMode: (String(r.default_delivery_mode) as DeliveryMode) || 'ONLINE',
        hasCertificate: Boolean(r.has_certificate),
        certValidityMonths:
          r.cert_validity_months !== null ? Number(r.cert_validity_months) : null,
        preventFastForward: Boolean(r.prevent_fast_forward),
        isMandatory: Boolean(r.prevent_fast_forward),
        status: (String(r.status) as CourseStatus) || 'DRAFT',
        createdBy: r.created_by ? String(r.created_by) : null,
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at),
        deletedAt: this.toNullableIsoString(r.deleted_at),
      }));
    }

    if (preRes.rows.length > 0) {
      this.coursePrerequisites = preRes.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        prereqCourseId: r.prereq_course_id ? String(r.prereq_course_id) : null,
        prereqCompetencyId: r.prereq_competency_id ? String(r.prereq_competency_id) : null,
        minCompetencyLevel:
          r.min_competency_level !== null ? Number(r.min_competency_level) : null,
        createdAt: this.toIsoString(r.created_at),
      }));
    }

    if (chpRes.rows.length > 0) {
      this.courseChapters = chpRes.rows.map((r) => ({
        id: String(r.id),
        courseId: String(r.course_id),
        chapterOrder: Number(r.chapter_order),
        title: String(r.title),
        unlockSequentially: Boolean(r.unlock_sequentially),
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at),
      }));
    }

    if (lesRes.rows.length > 0) {
      this.lessons = lesRes.rows.map((r) => ({
        id: String(r.id),
        chapterId: String(r.chapter_id),
        lessonOrder: Number(r.lesson_order),
        title: String(r.title),
        summaryHtml: r.summary_html ? String(r.summary_html) : null,
        durationMinutes: null,
        isMandatory: Boolean(r.is_mandatory),
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at),
      }));
    }

    if (lmRes.rows.length > 0) {
      this.lessonMaterials = lmRes.rows.map((r) => ({
        id: String(r.id),
        lessonId: String(r.lesson_id),
        materialId: String(r.material_id),
        sortOrder: Number(r.sort_order),
        isRequired: Boolean(r.is_required),
        createdAt: this.toIsoString(r.created_at),
      }));
    }

    if (clsRes.rows.length > 0) {
      this.classes = clsRes.rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        courseId: String(r.course_id),
        planItemId: r.plan_item_id ? String(r.plan_item_id) : null,
        hostOrgId: String(r.host_org_id),
        instructorId: r.instructor_id ? String(r.instructor_id) : null,
        name: String(r.name),
        deliveryMode: (String(r.delivery_mode) as DeliveryMode) || 'ONLINE',
        roomLocation: r.room_location ? String(r.room_location) : null,
        meetingUrl: null,
        startDate: this.toIsoString(r.start_date),
        endDate: this.toIsoString(r.end_date),
        registrationDeadline: this.toNullableIsoString(r.registration_deadline),
        maxLearners: Number(r.max_learners ?? 50),
        allowWaitlist: Boolean(r.allow_waitlist),
        enrollmentApprovalRequired: Boolean(r.enrollment_approval_required),
        completionWeights: this.normalizeWeights(r.completion_weights),
        completionThresholds: this.normalizeThresholds(r.completion_thresholds),
        status: this.normalizeClassStatus(String(r.status)),
        createdBy: r.created_by ? String(r.created_by) : null,
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at),
        deletedAt: this.toNullableIsoString(r.deleted_at),
      }));
    }

    if (enrRes.rows.length > 0) {
      this.classEnrollments = enrRes.rows.map((r) => ({
        id: String(r.id),
        classId: String(r.class_id),
        learnerId: String(r.learner_id),
        source: (String(r.enroll_type) as EnrollmentSource) || 'SELF_REGISTERED',
        isMandatory: Boolean(r.is_mandatory),
        status: this.normalizeEnrollmentStatus(String(r.status)),
        progressPct: Number(r.progress_pct ?? 0),
        waitlistPosition: r.waitlist_position !== null ? Number(r.waitlist_position) : null,
        note: null,
        rejectionReason: r.rejection_reason ? String(r.rejection_reason) : null,
        approvedBy: r.approved_by ? String(r.approved_by) : null,
        approvedAt: this.toNullableIsoString(r.approved_at),
        enrolledAt: this.toIsoString(r.enrolled_at),
        completedAt:
          String(r.status) === 'COMPLETED' ? this.toIsoString(r.updated_at) : null,
        updatedAt: this.toIsoString(r.updated_at),
      }));
      this.enrollmentsById = new Map(this.classEnrollments.map((e) => [e.id, e]));
    }
  }

  // ===========================================================================
  // 1. PROGRAMS
  // ===========================================================================

  public listPrograms(): StoredProgramRecord[] {
    return this.programs.filter((p) => !p.deletedAt).map((p) => ({ ...p }));
  }

  public getProgramById(id: string | null | undefined): StoredProgramRecord | undefined {
    if (!id) return undefined;
    const found = this.programs.find((p) => p.id === id && !p.deletedAt);
    return found ? { ...found } : undefined;
  }

  public getProgramByCode(code: string | null | undefined): StoredProgramRecord | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.programs.find((p) => !p.deletedAt && p.code.toUpperCase() === upper);
    return found ? { ...found } : undefined;
  }

  public async createProgram(input: {
    code: string;
    name: string;
    category: string;
    programType: string;
    description?: string | null;
    orgId?: string | null;
    status: ProgramStatus;
    createdBy: string | null;
  }): Promise<StoredProgramRecord> {
    const cleanCode = input.code.trim().toUpperCase();
    if (this.getProgramByCode(cleanCode)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã chương trình đào tạo '${cleanCode}' đã tồn tại.`,
      );
    }

    const now = new Date().toISOString();
    const record: StoredProgramRecord = {
      id: generateUuidV7(),
      code: cleanCode,
      name: input.name.trim(),
      category: input.category.trim(),
      programType: input.programType.trim(),
      description: input.description ?? null,
      orgId: input.orgId ?? null,
      status: input.status,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.programs.push(record);

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `INSERT INTO programs (id, code, name, category, program_type, description, status, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            record.id,
            record.code,
            record.name,
            record.category,
            record.programType,
            record.description,
            record.status,
            record.createdBy,
          ],
        )
        .catch((err) => this.logger.warn(`PG insert program failed: ${err.message}`));
    }
    return { ...record };
  }

  public async updateProgram(
    id: string,
    patch: Partial<
      Pick<
        StoredProgramRecord,
        'code' | 'name' | 'category' | 'programType' | 'description' | 'orgId' | 'status'
      >
    >,
  ): Promise<StoredProgramRecord> {
    const idx = this.programs.findIndex((p) => p.id === id && !p.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chương trình đào tạo.');
    }

    const current = this.programs[idx];
    if (patch.code !== undefined) {
      const cleanCode = patch.code.trim().toUpperCase();
      const dup = this.programs.find(
        (p) => !p.deletedAt && p.id !== id && p.code.toUpperCase() === cleanCode,
      );
      if (dup) {
        throw new AppException(
          'RESOURCE_CONFLICT',
          `Mã chương trình đào tạo '${cleanCode}' đã thuộc về chương trình khác.`,
        );
      }
      current.code = cleanCode;
    }
    if (patch.name !== undefined) current.name = patch.name.trim();
    if (patch.category !== undefined) current.category = patch.category.trim();
    if (patch.programType !== undefined) current.programType = patch.programType.trim();
    if (patch.description !== undefined) current.description = patch.description;
    if (patch.orgId !== undefined) current.orgId = patch.orgId;
    if (patch.status !== undefined) current.status = patch.status;
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `UPDATE programs
           SET code = $2, name = $3, category = $4, program_type = $5, description = $6, status = $7
           WHERE id = $1`,
          [
            current.id,
            current.code,
            current.name,
            current.category,
            current.programType,
            current.description,
            current.status,
          ],
        )
        .catch((err) => this.logger.warn(`PG update program failed: ${err.message}`));
    }
    return { ...current };
  }

  // ===========================================================================
  // 2. MATERIALS
  // ===========================================================================

  public listMaterials(): StoredMaterialRecord[] {
    return this.materials
      .filter((m) => !m.deletedAt)
      .map((m) => ({ ...m, tags: [...m.tags], metadata: { ...m.metadata } }));
  }

  public getMaterialById(id: string | null | undefined): StoredMaterialRecord | undefined {
    if (!id) return undefined;
    const found = this.materials.find((m) => m.id === id && !m.deletedAt);
    return found ? { ...found, tags: [...found.tags], metadata: { ...found.metadata } } : undefined;
  }

  public async createMaterial(input: {
    id?: string;
    orgId: string;
    title: string;
    description?: string | null;
    materialType: MaterialType;
    storageKey: string;
    hlsManifestKey?: string | null;
    scormLaunchUrl?: string | null;
    mimeType?: string | null;
    originalFilename?: string | null;
    durationSeconds?: number | null;
    pageCount?: number | null;
    fileSizeBytes: number;
    isShared: boolean;
    transcodeStatus?: TranscodeStatus;
    tags?: string[];
    metadata?: Record<string, unknown>;
    createdBy: string;
  }): Promise<StoredMaterialRecord> {
    const now = new Date().toISOString();
    const record: StoredMaterialRecord = {
      id: input.id ?? generateUuidV7(),
      orgId: input.orgId,
      title: input.title.trim(),
      description: input.description ?? null,
      materialType: input.materialType,
      storageKey: input.storageKey,
      hlsManifestKey: input.hlsManifestKey ?? null,
      scormLaunchUrl: input.scormLaunchUrl ?? null,
      mimeType: input.mimeType ?? null,
      originalFilename: input.originalFilename ?? null,
      durationSeconds: input.durationSeconds ?? null,
      pageCount: input.pageCount ?? null,
      fileSizeBytes: input.fileSizeBytes,
      isShared: input.isShared,
      transcodeStatus: input.transcodeStatus ?? 'PENDING',
      transcodeError: null,
      tags: input.tags ? [...input.tags] : [],
      metadata: { ...(input.metadata ?? {}), tags: input.tags ?? [] },
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.materials.unshift(record);

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `INSERT INTO materials (
             id, org_id, title, description, material_type, storage_key, hls_manifest_key, scorm_launch_url,
             mime_type, original_filename, duration_seconds, page_count, file_size_bytes,
             is_shared, transcode_status, transcode_error, metadata, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18)`,
          [
            record.id,
            record.orgId,
            record.title,
            record.description,
            record.materialType,
            record.storageKey,
            record.hlsManifestKey,
            record.scormLaunchUrl,
            record.mimeType,
            record.originalFilename,
            record.durationSeconds,
            record.pageCount,
            record.fileSizeBytes,
            record.isShared,
            record.transcodeStatus,
            record.transcodeError,
            JSON.stringify(record.metadata),
            record.createdBy || null,
          ],
        )
        .catch((err) => this.logger.warn(`PG insert material failed: ${err.message}`));
    }

    return { ...record, tags: [...record.tags], metadata: { ...record.metadata } };
  }

  public async updateMaterial(
    id: string,
    patch: Partial<
      Pick<
        StoredMaterialRecord,
        | 'title'
        | 'description'
        | 'materialType'
        | 'hlsManifestKey'
        | 'scormLaunchUrl'
        | 'durationSeconds'
        | 'pageCount'
        | 'fileSizeBytes'
        | 'isShared'
        | 'transcodeStatus'
        | 'transcodeError'
        | 'tags'
        | 'metadata'
      >
    >,
  ): Promise<StoredMaterialRecord> {
    const idx = this.materials.findIndex((m) => m.id === id && !m.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu.');
    }
    const current = this.materials[idx];
    if (patch.title !== undefined) current.title = patch.title.trim();
    if (patch.description !== undefined) current.description = patch.description;
    if (patch.materialType !== undefined) current.materialType = patch.materialType;
    if (patch.hlsManifestKey !== undefined) current.hlsManifestKey = patch.hlsManifestKey;
    if (patch.scormLaunchUrl !== undefined) current.scormLaunchUrl = patch.scormLaunchUrl;
    if (patch.durationSeconds !== undefined) current.durationSeconds = patch.durationSeconds;
    if (patch.pageCount !== undefined) current.pageCount = patch.pageCount;
    if (patch.fileSizeBytes !== undefined) current.fileSizeBytes = patch.fileSizeBytes;
    if (patch.isShared !== undefined) current.isShared = patch.isShared;
    if (patch.transcodeStatus !== undefined) current.transcodeStatus = patch.transcodeStatus;
    if (patch.transcodeError !== undefined) current.transcodeError = patch.transcodeError;
    if (patch.tags !== undefined) {
      current.tags = [...patch.tags];
      current.metadata = { ...current.metadata, tags: [...patch.tags] };
    }
    if (patch.metadata !== undefined) {
      current.metadata = { ...current.metadata, ...patch.metadata };
    }
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `UPDATE materials
           SET title = $2, description = $3, material_type = $4, hls_manifest_key = $5,
               scorm_launch_url = $6, duration_seconds = $7, page_count = $8,
               file_size_bytes = $9, is_shared = $10, transcode_status = $11,
               transcode_error = $12, metadata = $13::jsonb
           WHERE id = $1`,
          [
            current.id,
            current.title,
            current.description,
            current.materialType,
            current.hlsManifestKey,
            current.scormLaunchUrl,
            current.durationSeconds,
            current.pageCount,
            current.fileSizeBytes,
            current.isShared,
            current.transcodeStatus,
            current.transcodeError,
            JSON.stringify(current.metadata),
          ],
        )
        .catch((err) => this.logger.warn(`PG update material failed: ${err.message}`));
    }
    return { ...current, tags: [...current.tags], metadata: { ...current.metadata } };
  }

  public isMaterialReferencedByAnyLesson(materialId: string): boolean {
    return this.lessonMaterials.some((lm) => lm.materialId === materialId);
  }

  public async deleteMaterial(id: string): Promise<boolean> {
    const idx = this.materials.findIndex((m) => m.id === id && !m.deletedAt);
    if (idx < 0) return false;
    const now = new Date().toISOString();
    this.materials[idx].deletedAt = now;
    this.materials[idx].updatedAt = now;

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(`UPDATE materials SET deleted_at = NOW() WHERE id = $1`, [id])
        .catch((err) => this.logger.warn(`PG soft-delete material failed: ${err.message}`));
    }
    return true;
  }

  // ===========================================================================
  // 3. COURSES, PREREQUISITES & SYLLABUS (CHAPTERS / LESSONS / LESSON_MATERIALS)
  // ===========================================================================

  public listCourses(): StoredCourseRecord[] {
    return this.courses
      .filter((c) => !c.deletedAt)
      .map((c) => ({ ...c, objectives: [...c.objectives] }));
  }

  public getCourseById(id: string | null | undefined): StoredCourseRecord | undefined {
    if (!id) return undefined;
    const found = this.courses.find((c) => c.id === id && !c.deletedAt);
    return found ? { ...found, objectives: [...found.objectives] } : undefined;
  }

  public getCourseByCode(code: string | null | undefined): StoredCourseRecord | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.courses.find((c) => !c.deletedAt && c.code.toUpperCase() === upper);
    return found ? { ...found, objectives: [...found.objectives] } : undefined;
  }

  public async createCourse(input: {
    code: string;
    programId: string | null;
    orgId: string | null;
    title: string;
    description?: string | null;
    objectives?: string[];
    coverImageUrl?: string | null;
    estimatedHours: number;
    defaultDeliveryMode: DeliveryMode;
    hasCertificate: boolean;
    certValidityMonths?: number | null;
    preventFastForward: boolean;
    isMandatory: boolean;
    status: CourseStatus;
    createdBy: string | null;
  }): Promise<StoredCourseRecord> {
    const cleanCode = input.code.trim().toUpperCase();
    if (this.getCourseByCode(cleanCode)) {
      throw new AppException('RESOURCE_CONFLICT', `Mã khóa học '${cleanCode}' đã tồn tại.`);
    }

    const now = new Date().toISOString();
    const record: StoredCourseRecord = {
      id: generateUuidV7(),
      code: cleanCode,
      programId: input.programId,
      orgId: input.orgId,
      title: input.title.trim(),
      description: input.description ?? null,
      objectives: input.objectives ? [...input.objectives] : [],
      coverImageUrl: input.coverImageUrl ?? null,
      estimatedHours: input.estimatedHours,
      defaultDeliveryMode: input.defaultDeliveryMode,
      hasCertificate: input.hasCertificate,
      certValidityMonths: input.certValidityMonths ?? null,
      preventFastForward: input.preventFastForward,
      isMandatory: input.isMandatory,
      status: input.status,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.courses.push(record);

    const pool = this.activePool;
    if (pool && record.programId) {
      await pool
        .query(
          `INSERT INTO courses (
             id, code, program_id, org_id, title, description, objectives, cover_image_url,
             estimated_hours, default_delivery_mode, has_certificate, cert_validity_months,
             prevent_fast_forward, status, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            record.id,
            record.code,
            record.programId,
            record.orgId,
            record.title,
            record.description,
            JSON.stringify(record.objectives),
            record.coverImageUrl,
            record.estimatedHours,
            record.defaultDeliveryMode,
            record.hasCertificate,
            record.certValidityMonths,
            record.preventFastForward,
            record.status,
            record.createdBy,
          ],
        )
        .catch((err) => this.logger.warn(`PG insert course failed: ${err.message}`));
    }
    return { ...record, objectives: [...record.objectives] };
  }

  public async updateCourse(
    id: string,
    patch: Partial<
      Pick<
        StoredCourseRecord,
        | 'code'
        | 'programId'
        | 'orgId'
        | 'title'
        | 'description'
        | 'objectives'
        | 'coverImageUrl'
        | 'estimatedHours'
        | 'defaultDeliveryMode'
        | 'hasCertificate'
        | 'certValidityMonths'
        | 'preventFastForward'
        | 'isMandatory'
        | 'status'
      >
    >,
  ): Promise<StoredCourseRecord> {
    const idx = this.courses.findIndex((c) => c.id === id && !c.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    const current = this.courses[idx];

    if (patch.code !== undefined) {
      const cleanCode = patch.code.trim().toUpperCase();
      const dup = this.courses.find(
        (c) => !c.deletedAt && c.id !== id && c.code.toUpperCase() === cleanCode,
      );
      if (dup) {
        throw new AppException(
          'RESOURCE_CONFLICT',
          `Mã khóa học '${cleanCode}' đã thuộc về khóa học khác.`,
        );
      }
      current.code = cleanCode;
    }
    if (patch.programId !== undefined) current.programId = patch.programId;
    if (patch.orgId !== undefined) current.orgId = patch.orgId;
    if (patch.title !== undefined) current.title = patch.title.trim();
    if (patch.description !== undefined) current.description = patch.description;
    if (patch.objectives !== undefined) current.objectives = [...patch.objectives];
    if (patch.coverImageUrl !== undefined) current.coverImageUrl = patch.coverImageUrl;
    if (patch.estimatedHours !== undefined) current.estimatedHours = patch.estimatedHours;
    if (patch.defaultDeliveryMode !== undefined) {
      current.defaultDeliveryMode = patch.defaultDeliveryMode;
    }
    if (patch.hasCertificate !== undefined) current.hasCertificate = patch.hasCertificate;
    if (patch.certValidityMonths !== undefined) {
      current.certValidityMonths = patch.certValidityMonths;
    }
    if (patch.preventFastForward !== undefined) {
      current.preventFastForward = patch.preventFastForward;
    }
    if (patch.isMandatory !== undefined) current.isMandatory = patch.isMandatory;
    if (patch.status !== undefined) current.status = patch.status;
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `UPDATE courses
           SET code = $2, program_id = COALESCE($3, program_id), org_id = $4, title = $5,
               description = $6, objectives = $7::jsonb, cover_image_url = $8,
               estimated_hours = $9, default_delivery_mode = $10, has_certificate = $11,
               cert_validity_months = $12, prevent_fast_forward = $13, status = $14
           WHERE id = $1`,
          [
            current.id,
            current.code,
            current.programId,
            current.orgId,
            current.title,
            current.description,
            JSON.stringify(current.objectives),
            current.coverImageUrl,
            current.estimatedHours,
            current.defaultDeliveryMode,
            current.hasCertificate,
            current.certValidityMonths,
            current.preventFastForward,
            current.status,
          ],
        )
        .catch((err) => this.logger.warn(`PG update course failed: ${err.message}`));
    }
    return { ...current, objectives: [...current.objectives] };
  }

  public getCoursePrerequisites(courseId: string): StoredCoursePrerequisiteRecord[] {
    return this.coursePrerequisites
      .filter((p) => p.courseId === courseId)
      .map((p) => ({ ...p }));
  }

  public async replaceCoursePrerequisites(
    courseId: string,
    prereqs: Array<{
      prereqCourseId?: string | null;
      prereqCompetencyId?: string | null;
      minCompetencyLevel?: number | null;
    }>,
  ): Promise<StoredCoursePrerequisiteRecord[]> {
    for (const item of prereqs) {
      if (item.prereqCourseId && item.prereqCourseId === courseId) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Khóa học không thể chọn chính nó làm điều kiện tiên quyết.',
        );
      }
    }

    const now = new Date().toISOString();
    const created: StoredCoursePrerequisiteRecord[] = prereqs.map((item) => ({
      id: generateUuidV7(),
      courseId,
      prereqCourseId: item.prereqCourseId ?? null,
      prereqCompetencyId: item.prereqCompetencyId ?? null,
      minCompetencyLevel: item.minCompetencyLevel ?? null,
      createdAt: now,
    }));

    this.coursePrerequisites = [
      ...this.coursePrerequisites.filter((p) => p.courseId !== courseId),
      ...created,
    ];

    const pool = this.activePool;
    if (pool) {
      const client = await pool.connect().catch(() => null);
      if (client) {
        try {
          await client.query('BEGIN');
          await client.query(`DELETE FROM course_prerequisites WHERE course_id = $1`, [courseId]);
          for (const p of created) {
            await client.query(
              `INSERT INTO course_prerequisites (id, course_id, prereq_course_id, prereq_competency_id, min_competency_level)
               VALUES ($1, $2, $3, $4, $5)`,
              [p.id, p.courseId, p.prereqCourseId, p.prereqCompetencyId, p.minCompetencyLevel],
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          this.logger.warn(
            `PG replace course_prerequisites failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        } finally {
          client.release();
        }
      }
    }

    return created.map((p) => ({ ...p }));
  }

  public getCourseChaptersWithLessons(courseId: string): ChapterWithLessonsTree[] {
    const chapters = this.courseChapters
      .filter((c) => c.courseId === courseId)
      .sort((a, b) => a.chapterOrder - b.chapterOrder);

    return chapters.map((ch) => {
      const chLessons = this.lessons
        .filter((l) => l.chapterId === ch.id)
        .sort((a, b) => a.lessonOrder - b.lessonOrder)
        .map((les) => ({
          ...les,
          materials: this.lessonMaterials
            .filter((lm) => lm.lessonId === les.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((lm) => ({ ...lm })),
        }));
      return {
        ...ch,
        lessons: chLessons,
      };
    });
  }

  public async replaceCourseSyllabus(
    courseId: string,
    chaptersInput: ReplaceSyllabusChapterInput[],
  ): Promise<ChapterWithLessonsTree[]> {
    const now = new Date().toISOString();
    const oldChapterIds = new Set(
      this.courseChapters.filter((c) => c.courseId === courseId).map((c) => c.id),
    );
    const oldLessonIds = new Set(
      this.lessons.filter((l) => oldChapterIds.has(l.chapterId)).map((l) => l.id),
    );

    const nextChapters: StoredCourseChapterRecord[] = [];
    const nextLessons: StoredLessonRecord[] = [];
    const nextLessonMaterials: StoredLessonMaterialRecord[] = [];

    chaptersInput.forEach((chIn, chIdx) => {
      const chId = chIn.id && chIn.id.trim() ? chIn.id.trim() : generateUuidV7();
      nextChapters.push({
        id: chId,
        courseId,
        chapterOrder: chIn.chapterOrder || chIdx + 1,
        title: chIn.title.trim(),
        unlockSequentially: chIn.unlockSequentially,
        createdAt: now,
        updatedAt: now,
      });

      (chIn.lessons ?? []).forEach((lesIn, lesIdx) => {
        const lesId = lesIn.id && lesIn.id.trim() ? lesIn.id.trim() : generateUuidV7();
        nextLessons.push({
          id: lesId,
          chapterId: chId,
          lessonOrder: lesIn.lessonOrder || lesIdx + 1,
          title: lesIn.title.trim(),
          summaryHtml: lesIn.summaryHtml ?? null,
          durationMinutes: lesIn.durationMinutes ?? null,
          isMandatory: lesIn.isMandatory,
          createdAt: now,
          updatedAt: now,
        });

        const seenMatIds = new Set<string>();
        (lesIn.materials ?? []).forEach((matIn, matIdx) => {
          if (seenMatIds.has(matIn.materialId)) return;
          seenMatIds.add(matIn.materialId);
          nextLessonMaterials.push({
            id: matIn.id && matIn.id.trim() ? matIn.id.trim() : generateUuidV7(),
            lessonId: lesId,
            materialId: matIn.materialId,
            sortOrder: matIn.sortOrder > 0 ? matIn.sortOrder : matIdx + 1,
            isRequired: matIn.isRequired,
            createdAt: now,
          });
        });
      });
    });

    this.courseChapters = [
      ...this.courseChapters.filter((c) => !oldChapterIds.has(c.id)),
      ...nextChapters,
    ];
    this.lessons = [...this.lessons.filter((l) => !oldLessonIds.has(l.id)), ...nextLessons];
    this.lessonMaterials = [
      ...this.lessonMaterials.filter((lm) => !oldLessonIds.has(lm.lessonId)),
      ...nextLessonMaterials,
    ];

    const pool = this.activePool;
    if (pool) {
      const client = await pool.connect().catch(() => null);
      if (client) {
        try {
          await client.query('BEGIN');
          await client.query(`DELETE FROM course_chapters WHERE course_id = $1`, [courseId]);
          for (const ch of nextChapters) {
            await client.query(
              `INSERT INTO course_chapters (id, course_id, chapter_order, title, unlock_sequentially)
               VALUES ($1, $2, $3, $4, $5)`,
              [ch.id, ch.courseId, ch.chapterOrder, ch.title, ch.unlockSequentially],
            );
          }
          for (const les of nextLessons) {
            await client.query(
              `INSERT INTO lessons (id, chapter_id, lesson_order, title, summary_html, is_mandatory)
               VALUES ($1, $2, $3, $4, $5, $6)`,
              [les.id, les.chapterId, les.lessonOrder, les.title, les.summaryHtml, les.isMandatory],
            );
          }
          for (const lm of nextLessonMaterials) {
            await client.query(
              `INSERT INTO lesson_materials (id, lesson_id, material_id, sort_order, is_required)
               VALUES ($1, $2, $3, $4, $5)`,
              [lm.id, lm.lessonId, lm.materialId, lm.sortOrder, lm.isRequired],
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          this.logger.warn(
            `PG replace syllabus failed: ${err instanceof Error ? err.message : String(err)}`,
          );
        } finally {
          client.release();
        }
      }
    }

    return this.getCourseChaptersWithLessons(courseId);
  }

  // ===========================================================================
  // 4. CLASSES (Phục vụ cả ContentService & ClassesModule của @s2-be-classes)
  // ===========================================================================

  public listClasses(): StoredClassRecord[] {
    return this.classes
      .filter((c) => !c.deletedAt)
      .map((c) => ({
        ...c,
        completionWeights: { ...c.completionWeights },
        completionThresholds: { ...c.completionThresholds },
      }));
  }

  public getClassById(id: string | null | undefined): StoredClassRecord | undefined {
    if (!id) return undefined;
    const found = this.classes.find((c) => c.id === id && !c.deletedAt);
    return found
      ? {
          ...found,
          completionWeights: { ...found.completionWeights },
          completionThresholds: { ...found.completionThresholds },
        }
      : undefined;
  }

  public getClassByCode(code: string | null | undefined): StoredClassRecord | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.classes.find((c) => !c.deletedAt && c.code.toUpperCase() === upper);
    return found
      ? {
          ...found,
          completionWeights: { ...found.completionWeights },
          completionThresholds: { ...found.completionThresholds },
        }
      : undefined;
  }

  public getClassesByCourseId(courseId: string): StoredClassRecord[] {
    return this.classes
      .filter((c) => !c.deletedAt && c.courseId === courseId)
      .map((c) => ({
        ...c,
        completionWeights: { ...c.completionWeights },
        completionThresholds: { ...c.completionThresholds },
      }));
  }

  public async createClass(input: {
    code: string;
    courseId: string;
    planItemId?: string | null;
    hostOrgId: string;
    instructorId?: string | null;
    name: string;
    deliveryMode: DeliveryMode;
    roomLocation?: string | null;
    meetingUrl?: string | null;
    startDate: string;
    endDate: string;
    registrationDeadline?: string | null;
    maxLearners: number;
    allowWaitlist: boolean;
    enrollmentApprovalRequired: boolean;
    completionWeights: CompletionWeightsDto;
    completionThresholds: CompletionThresholdsDto;
    status: ClassStatus;
    createdBy: string | null;
  }): Promise<StoredClassRecord> {
    const cleanCode = input.code.trim().toUpperCase();
    if (this.getClassByCode(cleanCode)) {
      throw new AppException('RESOURCE_CONFLICT', `Mã lớp học '${cleanCode}' đã tồn tại.`);
    }

    const now = new Date().toISOString();
    const record: StoredClassRecord = {
      id: generateUuidV7(),
      code: cleanCode,
      courseId: input.courseId,
      planItemId: input.planItemId ?? null,
      hostOrgId: input.hostOrgId,
      instructorId: input.instructorId ?? null,
      name: input.name.trim(),
      deliveryMode: input.deliveryMode,
      roomLocation: input.roomLocation ?? null,
      meetingUrl: input.meetingUrl ?? null,
      startDate: input.startDate,
      endDate: input.endDate,
      registrationDeadline: input.registrationDeadline ?? null,
      maxLearners: input.maxLearners,
      allowWaitlist: input.allowWaitlist,
      enrollmentApprovalRequired: input.enrollmentApprovalRequired,
      completionWeights: { ...input.completionWeights },
      completionThresholds: { ...input.completionThresholds },
      status: input.status,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.classes.unshift(record);

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `INSERT INTO classes (
             id, code, course_id, plan_item_id, host_org_id, instructor_id, name, delivery_mode,
             room_location, start_date, end_date, registration_deadline, max_learners,
             allow_waitlist, enrollment_approval_required, completion_weights, completion_thresholds,
             status, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19)`,
          [
            record.id,
            record.code,
            record.courseId,
            record.planItemId,
            record.hostOrgId,
            record.instructorId,
            record.name,
            record.deliveryMode,
            record.roomLocation,
            record.startDate,
            record.endDate,
            record.registrationDeadline,
            record.maxLearners,
            record.allowWaitlist,
            record.enrollmentApprovalRequired,
            JSON.stringify(record.completionWeights),
            JSON.stringify(this.toPgThresholdsJson(record.completionThresholds)),
            record.status,
            record.createdBy,
          ],
        )
        .catch((err) => this.logger.warn(`PG insert class failed: ${err.message}`));
    }

    return {
      ...record,
      completionWeights: { ...record.completionWeights },
      completionThresholds: { ...record.completionThresholds },
    };
  }

  public async updateClass(
    id: string,
    patch: Partial<
      Pick<
        StoredClassRecord,
        | 'code'
        | 'planItemId'
        | 'hostOrgId'
        | 'instructorId'
        | 'name'
        | 'deliveryMode'
        | 'roomLocation'
        | 'meetingUrl'
        | 'startDate'
        | 'endDate'
        | 'registrationDeadline'
        | 'maxLearners'
        | 'allowWaitlist'
        | 'enrollmentApprovalRequired'
        | 'completionWeights'
        | 'completionThresholds'
        | 'status'
      >
    >,
  ): Promise<StoredClassRecord> {
    const idx = this.classes.findIndex((c) => c.id === id && !c.deletedAt);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học.');
    }
    const current = this.classes[idx];

    if (patch.code !== undefined) {
      const cleanCode = patch.code.trim().toUpperCase();
      const dup = this.classes.find(
        (c) => !c.deletedAt && c.id !== id && c.code.toUpperCase() === cleanCode,
      );
      if (dup) {
        throw new AppException(
          'RESOURCE_CONFLICT',
          `Mã lớp học '${cleanCode}' đã thuộc về lớp học khác.`,
        );
      }
      current.code = cleanCode;
    }
    if (patch.planItemId !== undefined) current.planItemId = patch.planItemId;
    if (patch.hostOrgId !== undefined) current.hostOrgId = patch.hostOrgId;
    if (patch.instructorId !== undefined) current.instructorId = patch.instructorId;
    if (patch.name !== undefined) current.name = patch.name.trim();
    if (patch.deliveryMode !== undefined) current.deliveryMode = patch.deliveryMode;
    if (patch.roomLocation !== undefined) current.roomLocation = patch.roomLocation;
    if (patch.meetingUrl !== undefined) current.meetingUrl = patch.meetingUrl;
    if (patch.startDate !== undefined) current.startDate = patch.startDate;
    if (patch.endDate !== undefined) current.endDate = patch.endDate;
    if (patch.registrationDeadline !== undefined) {
      current.registrationDeadline = patch.registrationDeadline;
    }
    if (patch.maxLearners !== undefined) current.maxLearners = patch.maxLearners;
    if (patch.allowWaitlist !== undefined) current.allowWaitlist = patch.allowWaitlist;
    if (patch.enrollmentApprovalRequired !== undefined) {
      current.enrollmentApprovalRequired = patch.enrollmentApprovalRequired;
    }
    if (patch.completionWeights !== undefined) {
      current.completionWeights = { ...patch.completionWeights };
    }
    if (patch.completionThresholds !== undefined) {
      current.completionThresholds = { ...patch.completionThresholds };
    }
    if (patch.status !== undefined) current.status = patch.status;
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `UPDATE classes
           SET code = $2, plan_item_id = $3, host_org_id = $4, instructor_id = $5, name = $6,
               delivery_mode = $7, room_location = $8, start_date = $9, end_date = $10,
               registration_deadline = $11, max_learners = $12, allow_waitlist = $13,
               enrollment_approval_required = $14, completion_weights = $15::jsonb,
               completion_thresholds = $16::jsonb, status = $17
           WHERE id = $1`,
          [
            current.id,
            current.code,
            current.planItemId,
            current.hostOrgId,
            current.instructorId,
            current.name,
            current.deliveryMode,
            current.roomLocation,
            current.startDate,
            current.endDate,
            current.registrationDeadline,
            current.maxLearners,
            current.allowWaitlist,
            current.enrollmentApprovalRequired,
            JSON.stringify(current.completionWeights),
            JSON.stringify(this.toPgThresholdsJson(current.completionThresholds)),
            current.status,
          ],
        )
        .catch((err) => this.logger.warn(`PG update class failed: ${err.message}`));
    }

    return {
      ...current,
      completionWeights: { ...current.completionWeights },
      completionThresholds: { ...current.completionThresholds },
    };
  }

  public async softDeleteClass(id: string): Promise<boolean> {
    const idx = this.classes.findIndex((c) => c.id === id && !c.deletedAt);
    if (idx < 0) return false;
    const now = new Date().toISOString();
    this.classes[idx].deletedAt = now;
    this.classes[idx].updatedAt = now;

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(`UPDATE classes SET deleted_at = NOW() WHERE id = $1`, [id])
        .catch((err) => this.logger.warn(`PG soft-delete class failed: ${err.message}`));
    }
    return true;
  }

  // ===========================================================================
  // 5. CLASS ENROLLMENTS (Phục vụ ClassesModule & Course Catalog learnerStatus)
  // ===========================================================================

  public listAllEnrollments(): StoredClassEnrollmentRecord[] {
    return this.classEnrollments.map((e) => ({ ...e }));
  }

  public listEnrollmentsByClass(classId: string): StoredClassEnrollmentRecord[] {
    return this.classEnrollments
      .filter((e) => e.classId === classId)
      .map((e) => ({ ...e }));
  }

  public listEnrollmentsByLearner(learnerId: string): StoredClassEnrollmentRecord[] {
    return this.classEnrollments
      .filter((e) => e.learnerId === learnerId)
      .map((e) => ({ ...e }));
  }

  public getEnrollmentById(id: string | null | undefined): StoredClassEnrollmentRecord | undefined {
    if (!id) return undefined;
    const found = this.enrollmentsById.get(id);
    return found ? { ...found } : undefined;
  }

  public getEnrollmentByClassAndLearner(
    classId: string,
    learnerId: string,
  ): StoredClassEnrollmentRecord | undefined {
    const found = this.classEnrollments.find(
      (e) => e.classId === classId && e.learnerId === learnerId,
    );
    return found ? { ...found } : undefined;
  }

  public countClassEnrollmentsByStatus(classId: string): ClassEnrollmentCounts {
    const counts: ClassEnrollmentCounts = {
      total: 0,
      active: 0,
      pendingApproval: 0,
      waitlisted: 0,
      completed: 0,
      rejected: 0,
      dropped: 0,
    };
    for (const e of this.classEnrollments) {
      if (e.classId !== classId) continue;
      counts.total += 1;
      switch (e.status) {
        case 'ACTIVE':
          counts.active += 1;
          break;
        case 'PENDING_APPROVAL':
          counts.pendingApproval += 1;
          break;
        case 'WAITLISTED':
          counts.waitlisted += 1;
          break;
        case 'COMPLETED':
          counts.completed += 1;
          break;
        case 'REJECTED':
          counts.rejected += 1;
          break;
        case 'DROPPED':
          counts.dropped += 1;
          break;
      }
    }
    return counts;
  }

  public getNextWaitlistPosition(classId: string): number {
    let maxPos = 0;
    for (const e of this.classEnrollments) {
      if (e.classId === classId && e.status === 'WAITLISTED') {
        maxPos = Math.max(maxPos, e.waitlistPosition ?? 0);
      }
    }
    return maxPos + 1;
  }

  public hasLearnerCompletedCourse(learnerId: string, courseId: string): boolean {
    const classIdsOfCourse = new Set(
      this.classes.filter((c) => !c.deletedAt && c.courseId === courseId).map((c) => c.id),
    );
    return this.classEnrollments.some(
      (e) =>
        e.learnerId === learnerId &&
        classIdsOfCourse.has(e.classId) &&
        e.status === 'COMPLETED',
    );
  }

  public async createEnrollment(input: {
    classId: string;
    learnerId: string;
    source: EnrollmentSource;
    isMandatory: boolean;
    status: EnrollmentStatus;
    progressPct?: number;
    waitlistPosition?: number | null;
    note?: string | null;
    approvedBy?: string | null;
    approvedAt?: string | null;
  }): Promise<StoredClassEnrollmentRecord> {
    const existing = this.getEnrollmentByClassAndLearner(input.classId, input.learnerId);
    if (existing) {
      throw new AppException(
        'CLASS_ENROLLMENT_ALREADY_EXISTS',
        'Học viên đã có hồ sơ ghi danh trong lớp học này.',
      );
    }

    const now = new Date().toISOString();
    const record: StoredClassEnrollmentRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      learnerId: input.learnerId,
      source: input.source,
      isMandatory: input.isMandatory,
      status: input.status,
      progressPct: input.progressPct ?? 0,
      waitlistPosition: input.waitlistPosition ?? null,
      note: input.note ?? null,
      rejectionReason: null,
      approvedBy: input.approvedBy ?? null,
      approvedAt: input.approvedAt ?? null,
      enrolledAt: now,
      completedAt: input.status === 'COMPLETED' ? now : null,
      updatedAt: now,
    };
    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `INSERT INTO class_enrollments (
             id, class_id, learner_id, enroll_type, is_mandatory, status,
             progress_pct, waitlist_position, approved_by, approved_at, rejection_reason, enrolled_at
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            record.id,
            record.classId,
            record.learnerId,
            record.source,
            record.isMandatory,
            record.status,
            record.progressPct,
            record.waitlistPosition,
            record.approvedBy,
            record.approvedAt,
            record.rejectionReason,
            record.enrolledAt,
          ],
        );
    }
    this.classEnrollments.push(record);
    this.enrollmentsById.set(record.id, record);

    return { ...record };
  }

  public async updateEnrollment(
    id: string,
    patch: Partial<
      Pick<
        StoredClassEnrollmentRecord,
        | 'status'
        | 'isMandatory'
        | 'progressPct'
        | 'waitlistPosition'
        | 'note'
        | 'rejectionReason'
        | 'approvedBy'
        | 'approvedAt'
        | 'completedAt'
      >
    >,
  ): Promise<StoredClassEnrollmentRecord> {
    const idx = this.classEnrollments.findIndex((e) => e.id === id);
    if (idx < 0) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bản ghi ghi danh.');
    }
    const current = this.classEnrollments[idx];
    if (patch.status !== undefined) current.status = patch.status;
    if (patch.isMandatory !== undefined) current.isMandatory = patch.isMandatory;
    if (patch.progressPct !== undefined) current.progressPct = patch.progressPct;
    if (patch.waitlistPosition !== undefined) current.waitlistPosition = patch.waitlistPosition;
    if (patch.note !== undefined) current.note = patch.note;
    if (patch.rejectionReason !== undefined) current.rejectionReason = patch.rejectionReason;
    if (patch.approvedBy !== undefined) current.approvedBy = patch.approvedBy;
    if (patch.approvedAt !== undefined) current.approvedAt = patch.approvedAt;
    if (patch.completedAt !== undefined) current.completedAt = patch.completedAt;
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(
          `UPDATE class_enrollments
           SET status = $2, is_mandatory = $3, progress_pct = $4, waitlist_position = $5,
               approved_by = $6, approved_at = $7, rejection_reason = $8
           WHERE id = $1`,
          [
            current.id,
            current.status,
            current.isMandatory,
            current.progressPct,
            current.waitlistPosition,
            current.approvedBy,
            current.approvedAt,
            current.rejectionReason,
          ],
        )
        .catch((err) => this.logger.warn(`PG update class_enrollment failed: ${err.message}`));
    }
    return { ...current };
  }

  public async deleteEnrollment(id: string): Promise<boolean> {
    const idx = this.classEnrollments.findIndex((e) => e.id === id);
    if (idx < 0) return false;
    this.classEnrollments.splice(idx, 1);
    this.enrollmentsById.delete(id);

    const pool = this.activePool;
    if (pool) {
      await pool
        .query(`DELETE FROM class_enrollments WHERE id = $1`, [id])
        .catch((err) => this.logger.warn(`PG delete class_enrollment failed: ${err.message}`));
    }
    return true;
  }
}
