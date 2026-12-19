import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { postgresConnectionTimeout } from './postgres-config';
import {
  generateUuidV7,
  type AnnualPlanItemStatus,
  type AnnualPlanStatus,
  type AttendanceMethod,
  type AttendanceStatus,
  type CompetencyGroup,
  type CostCategory,
  type DeliveryMode,
  type FeedbackRelevanceLevel,
  type InstructorType,
  type NeedRequestStatus,
  type NeedSurveyAnswerItemDto,
  type NeedSurveyProposedTopicDto,
  type NeedSurveyQuestionDto,
  type NeedSurveyStatus,
  type PlanQuarter,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import {
  computeAnonymousEnrollmentHash,
  createPhase2SeedSnapshot,
  SEED_CLASS_PLAN_ITEM_LINKS,
  type StoredAnnualPlanItemRecord,
  type StoredAnnualPlanRecord,
  type StoredAttendanceRecord,
  type StoredAttendanceSessionRecord,
  type StoredClassCostRecord,
  type StoredCompetencyCourseRecord,
  type StoredCompetencyRecord,
  type StoredCourseFeedbackSurveyRecord,
  type StoredDiscussionReplyRecord,
  type StoredDiscussionThreadRecord,
  type StoredInstructorProfileRecord,
  type StoredNeedSurveyRecord,
  type StoredNeedSurveyResponseRecord,
  type StoredPositionCompetencyRecord,
  type StoredTrainingNeedRequestRecord,
} from './phase2-seed-data';
import type { StoredClassRecord } from './sprint2-seed-data';

export type {
  StoredAnnualPlanItemRecord,
  StoredAnnualPlanRecord,
  StoredAttendanceRecord,
  StoredAttendanceSessionRecord,
  StoredClassCostRecord,
  StoredCompetencyCourseRecord,
  StoredCompetencyRecord,
  StoredCourseFeedbackSurveyRecord,
  StoredDiscussionReplyRecord,
  StoredDiscussionThreadRecord,
  StoredInstructorProfileRecord,
  StoredNeedSurveyRecord,
  StoredNeedSurveyResponseRecord,
  StoredPositionCompetencyRecord,
  StoredTrainingNeedRequestRecord,
};

@Injectable()
export class Phase2StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Phase2StoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private competencies: StoredCompetencyRecord[] = [];
  private positionCompetencies: StoredPositionCompetencyRecord[] = [];
  private competencyCourses: StoredCompetencyCourseRecord[] = [];
  private needSurveys: StoredNeedSurveyRecord[] = [];
  private needSurveyResponses: StoredNeedSurveyResponseRecord[] = [];
  private annualPlans: StoredAnnualPlanRecord[] = [];
  private annualPlanItems: StoredAnnualPlanItemRecord[] = [];
  private trainingNeedRequests: StoredTrainingNeedRequestRecord[] = [];
  private instructorProfiles: StoredInstructorProfileRecord[] = [];
  private classCosts: StoredClassCostRecord[] = [];
  private attendanceSessions: StoredAttendanceSessionRecord[] = [];
  private attendanceRecords: StoredAttendanceRecord[] = [];
  private discussionThreads: StoredDiscussionThreadRecord[] = [];
  private discussionReplies: StoredDiscussionReplyRecord[] = [];
  private courseFeedbackSurveys: StoredCourseFeedbackSurveyRecord[] = [];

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

  private toDateOnlyString(value: unknown, fallback = '2026-12-16'): string {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === 'string' && value.trim()) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime())
        ? value.trim().slice(0, 10)
        : parsed.toISOString().slice(0, 10);
    }
    return fallback;
  }

  public resetToSeed(): void {
    const snap = createPhase2SeedSnapshot();
    this.competencies = snap.competencies.map((r) => ({ ...r }));
    this.positionCompetencies = snap.positionCompetencies.map((r) => ({ ...r }));
    this.competencyCourses = snap.competencyCourses.map((r) => ({ ...r }));
    this.needSurveys = snap.needSurveys.map((r) => ({
      ...r,
      questionsSchema: this.cloneValue(r.questionsSchema),
      targetOrgIds: [...r.targetOrgIds],
    }));
    this.needSurveyResponses = snap.needSurveyResponses.map((r) => ({
      ...r,
      answers: this.cloneValue(r.answers),
      proposedTopics: this.cloneValue(r.proposedTopics),
    }));
    this.annualPlans = snap.annualPlans.map((r) => ({ ...r }));
    this.annualPlanItems = snap.annualPlanItems.map((r) => ({ ...r }));
    this.trainingNeedRequests = snap.trainingNeedRequests.map((r) => ({ ...r }));
    this.instructorProfiles = snap.instructorProfiles.map((r) => ({
      ...r,
      certifications: [...r.certifications],
    }));
    this.classCosts = snap.classCosts.map((r) => ({ ...r }));
    this.attendanceSessions = snap.attendanceSessions.map((r) => ({ ...r }));
    this.attendanceRecords = snap.attendanceRecords.map((r) => ({ ...r }));
    this.discussionThreads = snap.discussionThreads.map((r) => ({
      ...r,
      tags: [...r.tags],
      likedUserIds: [...r.likedUserIds],
    }));
    this.discussionReplies = snap.discussionReplies.map((r) => ({ ...r }));
    this.courseFeedbackSurveys = snap.courseFeedbackSurveys.map((r) => ({ ...r }));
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
        `Khởi tạo Phase2Store ở chế độ In-Memory Seeded (${this.competencies.length} năng lực, ${this.annualPlans.length} kế hoạch năm, ${this.classCosts.length} chi phí, ${this.attendanceSessions.length} buổi điểm danh QR, ${this.discussionThreads.length} thảo luận, ${this.courseFeedbackSurveys.length} khảo sát ẩn danh).`,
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
        `Đã đồng bộ 15 bảng Phase 2 từ PostgreSQL 16 (${this.competencies.length} năng lực, ${this.annualPlans.length} kế hoạch năm, ${this.classCosts.length} chi phí, ${this.attendanceSessions.length} buổi điểm danh, ${this.courseFeedbackSurveys.length} khảo sát ẩn danh).`,
      );
    } catch (error) {
      await candidatePool.end().catch(() => undefined);
      if (requirePostgres) throw error;
      this.resetToSeed();
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho Phase 2 — dùng In-Memory Seeded Persistence (${this.competencies.length} năng lực, ${this.classCosts.length} chi phí).`,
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
      compRes,
      posCompRes,
      compCourseRes,
      survRes,
      survRespRes,
      planRes,
      planItemRes,
      needReqRes,
      instrRes,
      costRes,
      attSessRes,
      attRecRes,
      threadRes,
      replyRes,
      feedbackRes,
    ] = await Promise.all([
      pool.query(
        `SELECT id, code, name, group_type, description, max_level, status,
                created_by, created_at, updated_at, deleted_at
         FROM competencies
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC, code ASC`,
      ),
      pool.query(
        `SELECT id, position_id, competency_id, required_level, is_mandatory,
                sort_order, note, created_at, updated_at
         FROM position_competencies
         ORDER BY position_id ASC, sort_order ASC`,
      ),
      pool.query(
        `SELECT position_competency_id, course_id, step_order, is_required, created_at
         FROM competency_courses
         ORDER BY position_competency_id ASC, step_order ASC`,
      ),
      pool.query(
        `SELECT id, code, title, survey_year, description, questions_schema,
                target_org_ids, deadline, status, created_by, created_at, updated_at
         FROM need_surveys
         ORDER BY created_at DESC`,
      ),
      pool.query(
        `SELECT id, survey_id, org_id, submitted_by, answers, proposed_topics,
                note, submitted_at, updated_at
         FROM need_survey_responses
         ORDER BY submitted_at DESC`,
      ),
      pool.query(
        `SELECT id, year, title, description, total_budget, status,
                submitted_by, submitted_at, approved_by, approved_at, approval_note,
                created_by, created_at, updated_at
         FROM annual_plans
         ORDER BY year DESC`,
      ),
      pool.query(
        `SELECT id, plan_id, program_id, course_id, org_id, quarter, topic_title,
                delivery_mode, planned_classes, planned_learners, allocated_budget,
                status, note, created_at, updated_at
         FROM annual_plan_items
         ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, org_id, program_id, course_id, topic_name, reason,
                target_positions, expected_learners, preferred_quarter,
                estimated_budget, status, requested_by, reviewed_by, reviewed_at,
                decision_note, created_at, updated_at
         FROM training_need_requests
         ORDER BY created_at DESC`,
      ),
      pool.query(
        `SELECT user_id, instructor_type, academic_title, specialty, bio,
                certifications, hourly_rate, avg_rating, total_reviews,
                is_active, created_at, updated_at
         FROM instructor_profiles
         ORDER BY avg_rating DESC, user_id ASC`,
      ),
      pool.query(
        `SELECT id, class_id, cost_category, title, amount, currency,
                invoice_ref, note, recorded_by, recorded_at, created_at, updated_at
         FROM class_costs
         ORDER BY recorded_at DESC`,
      ),
      pool.query(
        `SELECT id, class_id, session_title, session_date, start_time, end_time,
                room_location, qr_token_secret, qr_expires_at,
                qr_rotation_seconds, late_after_minutes, created_by, created_at, updated_at
         FROM attendance_sessions
         ORDER BY session_date DESC, start_time DESC`,
      ),
      pool.query(
        `SELECT id, session_id, enrollment_id, status, checkin_method,
                checked_at, note, updated_by, created_at, updated_at
         FROM attendance_records
         ORDER BY checked_at ASC`,
      ),
      pool.query(
        `SELECT id, class_id, lesson_id, author_id, title, body, tags,
                likes_count, liked_user_ids, replies_count, is_pinned, is_resolved,
                created_at, updated_at, deleted_at
         FROM discussion_threads
         WHERE deleted_at IS NULL
         ORDER BY is_pinned DESC, created_at DESC`,
      ),
      pool.query(
        `SELECT id, thread_id, author_id, is_instructor_answer, body,
                likes_count, created_at, updated_at, deleted_at
         FROM discussion_replies
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC`,
      ),
      pool.query(
        `SELECT id, class_id, enrollment_hash, rating_stars, instructor_rating,
                relevance_level, comment, created_at
         FROM course_feedback_surveys
         ORDER BY created_at DESC`,
      ),
    ]);

    this.competencies = compRes.rows.map((row) => ({
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      groupType: row.group_type as CompetencyGroup,
      description: row.description ? String(row.description) : null,
      maxLevel: Number(row.max_level ?? 5),
      status: (row.status as 'ACTIVE' | 'INACTIVE') ?? 'ACTIVE',
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
      deletedAt: this.toNullableIsoString(row.deleted_at),
    }));

    this.positionCompetencies = posCompRes.rows.map((row) => ({
      id: String(row.id),
      positionId: String(row.position_id),
      competencyId: String(row.competency_id),
      requiredLevel: Number(row.required_level ?? 3),
      isMandatory: Boolean(row.is_mandatory),
      sortOrder: Number(row.sort_order ?? 1),
      note: row.note ? String(row.note) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.competencyCourses = compCourseRes.rows.map((row) => ({
      positionCompetencyId: String(row.position_competency_id),
      courseId: String(row.course_id),
      stepOrder: Number(row.step_order ?? 1),
      isRequired: Boolean(row.is_required),
      createdAt: this.toIsoString(row.created_at),
    }));

    this.needSurveys = survRes.rows.map((row) => ({
      id: String(row.id),
      code: row.code ? String(row.code) : null,
      title: String(row.title),
      surveyYear: Number(row.survey_year ?? 2027),
      description: row.description ? String(row.description) : null,
      questionsSchema: Array.isArray(row.questions_schema)
        ? (row.questions_schema as NeedSurveyQuestionDto[])
        : [],
      targetOrgIds: Array.isArray(row.target_org_ids)
        ? row.target_org_ids.map((id: unknown) => String(id))
        : [],
      deadline: this.toIsoString(row.deadline),
      status: row.status as NeedSurveyStatus,
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.needSurveyResponses = survRespRes.rows.map((row) => ({
      id: String(row.id),
      surveyId: String(row.survey_id),
      orgId: String(row.org_id),
      submittedBy: row.submitted_by ? String(row.submitted_by) : null,
      answers: (row.answers as NeedSurveyAnswerItemDto[] | Record<string, unknown>) ?? [],
      proposedTopics: Array.isArray(row.proposed_topics)
        ? (row.proposed_topics as NeedSurveyProposedTopicDto[])
        : [],
      note: row.note ? String(row.note) : null,
      submittedAt: this.toIsoString(row.submitted_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.annualPlans = planRes.rows.map((row) => ({
      id: String(row.id),
      year: Number(row.year),
      title: String(row.title),
      description: row.description ? String(row.description) : null,
      totalBudget: Number(row.total_budget ?? 0),
      status: row.status as AnnualPlanStatus,
      submittedBy: row.submitted_by ? String(row.submitted_by) : null,
      submittedAt: this.toNullableIsoString(row.submitted_at),
      approvedBy: row.approved_by ? String(row.approved_by) : null,
      approvedAt: this.toNullableIsoString(row.approved_at),
      approvalNote: row.approval_note ? String(row.approval_note) : null,
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.annualPlanItems = planItemRes.rows.map((row) => ({
      id: String(row.id),
      planId: String(row.plan_id),
      programId: String(row.program_id),
      courseId: row.course_id ? String(row.course_id) : null,
      orgId: row.org_id ? String(row.org_id) : null,
      quarter: row.quarter as PlanQuarter,
      topicTitle: row.topic_title ? String(row.topic_title) : null,
      deliveryMode: (row.delivery_mode as DeliveryMode) ?? 'BLENDED',
      plannedClasses: Number(row.planned_classes ?? 1),
      plannedLearners: Number(row.planned_learners ?? 0),
      allocatedBudget: Number(row.allocated_budget ?? 0),
      status: String(row.status ?? 'NOT_STARTED'),
      note: row.note ? String(row.note) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.trainingNeedRequests = needReqRes.rows.map((row) => ({
      id: String(row.id),
      orgId: String(row.org_id),
      programId: row.program_id ? String(row.program_id) : null,
      courseId: row.course_id ? String(row.course_id) : null,
      topicName: String(row.topic_name),
      reason: row.reason ? String(row.reason) : null,
      targetPositions: row.target_positions ? String(row.target_positions) : null,
      expectedLearners: Number(row.expected_learners ?? 1),
      preferredQuarter: row.preferred_quarter as PlanQuarter,
      estimatedBudget:
        row.estimated_budget !== null && row.estimated_budget !== undefined
          ? Number(row.estimated_budget)
          : null,
      status: row.status as NeedRequestStatus,
      requestedBy: row.requested_by ? String(row.requested_by) : null,
      reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
      reviewedAt: this.toNullableIsoString(row.reviewed_at),
      decisionNote: row.decision_note ? String(row.decision_note) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.instructorProfiles = instrRes.rows.map((row) => ({
      userId: String(row.user_id),
      instructorType: row.instructor_type as InstructorType,
      academicTitle: row.academic_title ? String(row.academic_title) : null,
      specialty: String(row.specialty),
      bio: row.bio ? String(row.bio) : null,
      certifications: Array.isArray(row.certifications)
        ? row.certifications.map((item: unknown) => String(item))
        : [],
      hourlyRate: Number(row.hourly_rate ?? 0),
      avgRating: Number(row.avg_rating ?? 0),
      totalReviews: Number(row.total_reviews ?? 0),
      isActive: Boolean(row.is_active),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.classCosts = costRes.rows.map((row) => ({
      id: String(row.id),
      classId: String(row.class_id),
      costCategory: row.cost_category as CostCategory,
      title: row.title ? String(row.title) : null,
      amount: Number(row.amount ?? 0),
      currency: row.currency ? String(row.currency) : 'VND',
      invoiceRef: row.invoice_ref ? String(row.invoice_ref) : null,
      note: row.note ? String(row.note) : null,
      recordedBy: row.recorded_by ? String(row.recorded_by) : null,
      recordedAt: this.toIsoString(row.recorded_at),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.attendanceSessions = attSessRes.rows.map((row) => ({
      id: String(row.id),
      classId: String(row.class_id),
      sessionTitle: String(row.session_title),
      sessionDate: this.toDateOnlyString(row.session_date),
      startTime: this.toIsoString(row.start_time),
      endTime: this.toIsoString(row.end_time),
      roomLocation: row.room_location ? String(row.room_location) : null,
      qrTokenSecret: String(row.qr_token_secret),
      qrExpiresAt: this.toIsoString(row.qr_expires_at),
      qrRotationSeconds: Number(row.qr_rotation_seconds ?? 120),
      lateAfterMinutes: Number(row.late_after_minutes ?? 15),
      createdBy: row.created_by ? String(row.created_by) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.attendanceRecords = attRecRes.rows.map((row) => ({
      id: String(row.id),
      sessionId: String(row.session_id),
      enrollmentId: String(row.enrollment_id),
      status: row.status as AttendanceStatus,
      checkinMethod: row.checkin_method as AttendanceMethod,
      checkedAt: this.toIsoString(row.checked_at),
      note: row.note ? String(row.note) : null,
      updatedBy: row.updated_by ? String(row.updated_by) : null,
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
    }));

    this.discussionThreads = threadRes.rows.map((row) => ({
      id: String(row.id),
      classId: String(row.class_id),
      lessonId: row.lesson_id ? String(row.lesson_id) : null,
      authorId: String(row.author_id),
      title: String(row.title),
      body: String(row.body),
      tags: Array.isArray(row.tags) ? row.tags.map((t: unknown) => String(t)) : [],
      likesCount: Number(row.likes_count ?? 0),
      likedUserIds: Array.isArray(row.liked_user_ids)
        ? row.liked_user_ids.map((id: unknown) => String(id))
        : [],
      repliesCount: Number(row.replies_count ?? 0),
      isPinned: Boolean(row.is_pinned),
      isResolved: Boolean(row.is_resolved),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
      deletedAt: this.toNullableIsoString(row.deleted_at),
    }));

    this.discussionReplies = replyRes.rows.map((row) => ({
      id: String(row.id),
      threadId: String(row.thread_id),
      authorId: String(row.author_id),
      isInstructorAnswer: Boolean(row.is_instructor_answer),
      body: String(row.body),
      likesCount: Number(row.likes_count ?? 0),
      createdAt: this.toIsoString(row.created_at),
      updatedAt: this.toIsoString(row.updated_at),
      deletedAt: this.toNullableIsoString(row.deleted_at),
    }));

    this.courseFeedbackSurveys = feedbackRes.rows.map((row) => ({
      id: String(row.id),
      classId: String(row.class_id),
      enrollmentHash: String(row.enrollment_hash),
      ratingStars: Number(row.rating_stars),
      instructorRating: Number(row.instructor_rating ?? 5),
      relevanceLevel: row.relevance_level as FeedbackRelevanceLevel,
      comment: row.comment ? String(row.comment) : null,
      createdAt: this.toIsoString(row.created_at),
    }));
  }

  /**
   * Trả về planItemId thực tế của lớp học (hỗ trợ cả cột plan_item_id từ Postgres và ánh xạ seed In-Memory)
   */
  public resolveClassPlanItemId(cls: Pick<StoredClassRecord, 'id' | 'planItemId'>): string | null {
    return cls.planItemId ?? SEED_CLASS_PLAN_ITEM_LINKS[cls.id] ?? null;
  }

  // ===========================================================================
  // 1. COMPETENCIES, POSITION_COMPETENCIES & COMPETENCY_COURSES (Bảng 1..3)
  // ===========================================================================

  public listCompetencies(): StoredCompetencyRecord[] {
    return this.competencies
      .filter((c) => c.deletedAt === null)
      .map((c) => ({ ...c }));
  }

  public findCompetencyById(id: string): StoredCompetencyRecord | undefined {
    const found = this.competencies.find((c) => c.id === id && c.deletedAt === null);
    return found ? { ...found } : undefined;
  }

  public findCompetencyByCode(code: string): StoredCompetencyRecord | undefined {
    const clean = code.trim().toUpperCase();
    const found = this.competencies.find(
      (c) => c.deletedAt === null && c.code.trim().toUpperCase() === clean,
    );
    return found ? { ...found } : undefined;
  }

  public async createCompetency(input: {
    code: string;
    name: string;
    groupType: CompetencyGroup;
    description?: string | null;
    maxLevel?: number;
    createdBy?: string | null;
  }): Promise<StoredCompetencyRecord> {
    const normalizedCode = input.code.trim().toUpperCase();
    if (this.findCompetencyByCode(normalizedCode)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã năng lực '${normalizedCode}' đã tồn tại trong Từ điển năng lực.`,
      );
    }

    const now = new Date().toISOString();
    const record: StoredCompetencyRecord = {
      id: generateUuidV7(),
      code: normalizedCode,
      name: input.name.trim(),
      groupType: input.groupType,
      description: input.description?.trim() || null,
      maxLevel: input.maxLevel ?? 5,
      status: 'ACTIVE',
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO competencies (
           id, code, name, group_type, description, max_level, status, created_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, $8, $9)`,
        [
          record.id,
          record.code,
          record.name,
          record.groupType,
          record.description,
          record.maxLevel,
          record.createdBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.competencies.push(record);
    return { ...record };
  }

  public listPositionCompetencies(positionId?: string): StoredPositionCompetencyRecord[] {
    return this.positionCompetencies
      .filter((pc) => !positionId || pc.positionId === positionId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
      .map((pc) => ({ ...pc }));
  }

  public listCompetencyCourses(
    positionCompetencyId?: string,
  ): StoredCompetencyCourseRecord[] {
    return this.competencyCourses
      .filter(
        (cc) =>
          !positionCompetencyId || cc.positionCompetencyId === positionCompetencyId,
      )
      .sort((a, b) => a.stepOrder - b.stepOrder)
      .map((cc) => ({ ...cc }));
  }

  public async replacePositionCompetencies(
    positionId: string,
    items: Array<{
      competencyId: string;
      requiredLevel: number;
      isMandatory: boolean;
      sortOrder: number;
      note?: string | null;
      courses: Array<{ courseId: string; stepOrder: number; isRequired?: boolean }>;
    }>,
  ): Promise<{
    positionCompetencies: StoredPositionCompetencyRecord[];
    competencyCourses: StoredCompetencyCourseRecord[];
  }> {
    const now = new Date().toISOString();
    const newPosComps: StoredPositionCompetencyRecord[] = [];
    const newCompCourses: StoredCompetencyCourseRecord[] = [];

    const seenCompetencies = new Set<string>();
    for (const item of items) {
      if (seenCompetencies.has(item.competencyId)) {
        continue;
      }
      seenCompetencies.add(item.competencyId);

      const existing = this.positionCompetencies.find(
        (pc) => pc.positionId === positionId && pc.competencyId === item.competencyId,
      );
      const posCompId = existing?.id ?? generateUuidV7();

      newPosComps.push({
        id: posCompId,
        positionId,
        competencyId: item.competencyId,
        requiredLevel: item.requiredLevel,
        isMandatory: item.isMandatory,
        sortOrder: item.sortOrder,
        note: item.note ?? existing?.note ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });

      const seenCourses = new Set<string>();
      for (const c of item.courses) {
        if (seenCourses.has(c.courseId)) continue;
        seenCourses.add(c.courseId);
        newCompCourses.push({
          positionCompetencyId: posCompId,
          courseId: c.courseId,
          stepOrder: c.stepOrder,
          isRequired: c.isRequired ?? true,
          createdAt: now,
        });
      }
    }

    if (this.activePool) {
      const client = await this.activePool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `DELETE FROM position_competencies WHERE position_id = $1`,
          [positionId],
        );
        for (const pc of newPosComps) {
          await client.query(
            `INSERT INTO position_competencies (
               id, position_id, competency_id, required_level, is_mandatory, sort_order, note, created_at, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              pc.id,
              pc.positionId,
              pc.competencyId,
              pc.requiredLevel,
              pc.isMandatory,
              pc.sortOrder,
              pc.note,
              pc.createdAt,
              pc.updatedAt,
            ],
          );
        }
        for (const cc of newCompCourses) {
          await client.query(
            `INSERT INTO competency_courses (
               position_competency_id, course_id, step_order, is_required, created_at
             ) VALUES ($1, $2, $3, $4, $5)`,
            [
              cc.positionCompetencyId,
              cc.courseId,
              cc.stepOrder,
              cc.isRequired,
              cc.createdAt,
            ],
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    const oldIds = new Set(
      this.positionCompetencies
        .filter((pc) => pc.positionId === positionId)
        .map((pc) => pc.id),
    );
    this.competencyCourses = [
      ...this.competencyCourses.filter((cc) => !oldIds.has(cc.positionCompetencyId)),
      ...newCompCourses,
    ];
    this.positionCompetencies = [
      ...this.positionCompetencies.filter((pc) => pc.positionId !== positionId),
      ...newPosComps,
    ];

    return {
      positionCompetencies: newPosComps.map((r) => ({ ...r })),
      competencyCourses: newCompCourses.map((r) => ({ ...r })),
    };
  }

  // ===========================================================================
  // 2. NEED_SURVEYS & NEED_SURVEY_RESPONSES (Bảng 4..5)
  // ===========================================================================

  public listNeedSurveys(): StoredNeedSurveyRecord[] {
    return this.needSurveys.map((s) => ({
      ...s,
      questionsSchema: this.cloneValue(s.questionsSchema),
      targetOrgIds: [...s.targetOrgIds],
    }));
  }

  public findNeedSurveyById(id: string): StoredNeedSurveyRecord | undefined {
    const found = this.needSurveys.find((s) => s.id === id);
    if (!found) return undefined;
    return {
      ...found,
      questionsSchema: this.cloneValue(found.questionsSchema),
      targetOrgIds: [...found.targetOrgIds],
    };
  }

  public async createNeedSurvey(input: {
    code?: string | null;
    title: string;
    surveyYear: number;
    description?: string | null;
    questionsSchema: NeedSurveyQuestionDto[];
    targetOrgIds: string[];
    deadline: string;
    status: NeedSurveyStatus;
    createdBy?: string | null;
  }): Promise<StoredNeedSurveyRecord> {
    const now = new Date().toISOString();
    const record: StoredNeedSurveyRecord = {
      id: generateUuidV7(),
      code: input.code ?? null,
      title: input.title.trim(),
      surveyYear: input.surveyYear,
      description: input.description?.trim() || null,
      questionsSchema: this.cloneValue(input.questionsSchema),
      targetOrgIds: [...input.targetOrgIds],
      deadline: this.toIsoString(input.deadline),
      status: input.status,
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO need_surveys (
           id, code, title, survey_year, description, questions_schema,
           target_org_ids, deadline, status, created_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::uuid[], $8, $9, $10, $11, $12)`,
        [
          record.id,
          record.code,
          record.title,
          record.surveyYear,
          record.description,
          JSON.stringify(record.questionsSchema),
          record.targetOrgIds,
          record.deadline,
          record.status,
          record.createdBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.needSurveys.unshift(record);
    return {
      ...record,
      questionsSchema: this.cloneValue(record.questionsSchema),
      targetOrgIds: [...record.targetOrgIds],
    };
  }

  public async updateNeedSurveyStatus(
    surveyId: string,
    status: NeedSurveyStatus,
  ): Promise<StoredNeedSurveyRecord | undefined> {
    const target = this.needSurveys.find((s) => s.id === surveyId);
    if (!target) return undefined;
    const now = new Date().toISOString();
    target.status = status;
    target.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE need_surveys SET status = $2, updated_at = $3 WHERE id = $1`,
        [surveyId, status, now],
      );
    }
    return this.findNeedSurveyById(surveyId);
  }

  public listNeedSurveyResponses(surveyId?: string): StoredNeedSurveyResponseRecord[] {
    return this.needSurveyResponses
      .filter((r) => !surveyId || r.surveyId === surveyId)
      .map((r) => ({
        ...r,
        answers: this.cloneValue(r.answers),
        proposedTopics: this.cloneValue(r.proposedTopics),
      }));
  }

  public async upsertNeedSurveyResponse(input: {
    surveyId: string;
    orgId: string;
    submittedBy: string | null;
    answers: NeedSurveyAnswerItemDto[] | Record<string, unknown>;
    proposedTopics?: NeedSurveyProposedTopicDto[];
    note?: string | null;
  }): Promise<StoredNeedSurveyResponseRecord> {
    const now = new Date().toISOString();
    const existingIdx = this.needSurveyResponses.findIndex(
      (r) => r.surveyId === input.surveyId && r.orgId === input.orgId,
    );

    const record: StoredNeedSurveyResponseRecord = {
      id: existingIdx >= 0 ? this.needSurveyResponses[existingIdx].id : generateUuidV7(),
      surveyId: input.surveyId,
      orgId: input.orgId,
      submittedBy: input.submittedBy,
      answers: this.cloneValue(input.answers),
      proposedTopics: this.cloneValue(input.proposedTopics ?? []),
      note: input.note?.trim() || null,
      submittedAt: now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO need_survey_responses (
           id, survey_id, org_id, submitted_by, answers, proposed_topics, note, submitted_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)
         ON CONFLICT (survey_id, org_id) DO UPDATE SET
           submitted_by = EXCLUDED.submitted_by,
           answers = EXCLUDED.answers,
           proposed_topics = EXCLUDED.proposed_topics,
           note = EXCLUDED.note,
           submitted_at = EXCLUDED.submitted_at,
           updated_at = EXCLUDED.updated_at`,
        [
          record.id,
          record.surveyId,
          record.orgId,
          record.submittedBy,
          JSON.stringify(record.answers),
          JSON.stringify(record.proposedTopics),
          record.note,
          record.submittedAt,
          record.updatedAt,
        ],
      );
    }

    if (existingIdx >= 0) {
      this.needSurveyResponses[existingIdx] = record;
    } else {
      this.needSurveyResponses.unshift(record);
    }

    return {
      ...record,
      answers: this.cloneValue(record.answers),
      proposedTopics: this.cloneValue(record.proposedTopics),
    };
  }

  // ===========================================================================
  // 3. ANNUAL_PLANS & ANNUAL_PLAN_ITEMS (Bảng 6..7)
  // ===========================================================================

  public listAnnualPlans(): StoredAnnualPlanRecord[] {
    return [...this.annualPlans]
      .sort((a, b) => b.year - a.year)
      .map((p) => ({ ...p }));
  }

  public findAnnualPlanById(id: string): StoredAnnualPlanRecord | undefined {
    const found = this.annualPlans.find((p) => p.id === id);
    return found ? { ...found } : undefined;
  }

  public findAnnualPlanByYear(year: number): StoredAnnualPlanRecord | undefined {
    const found = this.annualPlans.find((p) => p.year === year);
    return found ? { ...found } : undefined;
  }

  public listAnnualPlanItems(planId?: string): StoredAnnualPlanItemRecord[] {
    const quarterOrder: Record<PlanQuarter, number> = { Q1: 1, Q2: 2, Q3: 3, Q4: 4 };
    return this.annualPlanItems
      .filter((item) => !planId || item.planId === planId)
      .sort(
        (a, b) =>
          (quarterOrder[a.quarter] ?? 9) - (quarterOrder[b.quarter] ?? 9) ||
          a.createdAt.localeCompare(b.createdAt),
      )
      .map((item) => ({ ...item }));
  }

  public async createAnnualPlan(input: {
    year: number;
    title: string;
    description?: string | null;
    totalBudget: number;
    status: AnnualPlanStatus;
    createdBy?: string | null;
    items?: Array<{
      programId: string;
      courseId?: string | null;
      orgId?: string | null;
      quarter: PlanQuarter;
      topicTitle?: string | null;
      deliveryMode?: DeliveryMode;
      plannedClasses: number;
      plannedLearners?: number;
      allocatedBudget: number;
      status?: AnnualPlanItemStatus | string;
      note?: string | null;
    }>;
  }): Promise<{
    plan: StoredAnnualPlanRecord;
    items: StoredAnnualPlanItemRecord[];
  }> {
    if (this.findAnnualPlanByYear(input.year)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Kế hoạch đào tạo năm ${input.year} đã tồn tại trong hệ thống.`,
      );
    }

    const now = new Date().toISOString();
    const plan: StoredAnnualPlanRecord = {
      id: generateUuidV7(),
      year: input.year,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      totalBudget: input.totalBudget,
      status: input.status,
      submittedBy: input.status === 'PENDING_APPROVAL' ? (input.createdBy ?? null) : null,
      submittedAt: input.status === 'PENDING_APPROVAL' ? now : null,
      approvedBy: input.status === 'APPROVED' ? (input.createdBy ?? null) : null,
      approvedAt: input.status === 'APPROVED' ? now : null,
      approvalNote: input.description?.trim() || null,
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const createdItems: StoredAnnualPlanItemRecord[] = (input.items ?? []).map((it) => ({
      id: generateUuidV7(),
      planId: plan.id,
      programId: it.programId,
      courseId: it.courseId ?? null,
      orgId: it.orgId ?? null,
      quarter: it.quarter,
      topicTitle: it.topicTitle?.trim() || null,
      deliveryMode: it.deliveryMode ?? 'BLENDED',
      plannedClasses: it.plannedClasses,
      plannedLearners: it.plannedLearners ?? 0,
      allocatedBudget: it.allocatedBudget,
      status: it.status ?? 'NOT_STARTED',
      note: it.note?.trim() || null,
      createdAt: now,
      updatedAt: now,
    }));

    if (this.activePool) {
      const client = await this.activePool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO annual_plans (
             id, year, title, description, total_budget, status,
             submitted_by, submitted_at, approved_by, approved_at, approval_note,
             created_by, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            plan.id,
            plan.year,
            plan.title,
            plan.description,
            plan.totalBudget,
            plan.status,
            plan.submittedBy,
            plan.submittedAt,
            plan.approvedBy,
            plan.approvedAt,
            plan.approvalNote,
            plan.createdBy,
            plan.createdAt,
            plan.updatedAt,
          ],
        );
        for (const item of createdItems) {
          await client.query(
            `INSERT INTO annual_plan_items (
               id, plan_id, program_id, course_id, org_id, quarter, topic_title,
               delivery_mode, planned_classes, planned_learners, allocated_budget,
               status, note, created_at, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
            [
              item.id,
              item.planId,
              item.programId,
              item.courseId,
              item.orgId,
              item.quarter,
              item.topicTitle,
              item.deliveryMode,
              item.plannedClasses,
              item.plannedLearners,
              item.allocatedBudget,
              item.status,
              item.note,
              item.createdAt,
              item.updatedAt,
            ],
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    this.annualPlans.unshift(plan);
    this.annualPlanItems.push(...createdItems);
    return {
      plan: { ...plan },
      items: createdItems.map((i) => ({ ...i })),
    };
  }

  public async upsertAnnualPlanItem(
    planId: string,
    input: {
      id?: string;
      programId: string;
      courseId?: string | null;
      orgId?: string | null;
      quarter: PlanQuarter;
      topicTitle?: string | null;
      deliveryMode?: DeliveryMode;
      plannedClasses: number;
      plannedLearners?: number | null;
      allocatedBudget: number;
      status?: AnnualPlanItemStatus | string;
      note?: string | null;
    },
  ): Promise<StoredAnnualPlanItemRecord> {
    const now = new Date().toISOString();
    const existingIdx = input.id
      ? this.annualPlanItems.findIndex((i) => i.id === input.id && i.planId === planId)
      : -1;

    const record: StoredAnnualPlanItemRecord = {
      id: existingIdx >= 0 ? this.annualPlanItems[existingIdx].id : generateUuidV7(),
      planId,
      programId: input.programId,
      courseId: input.courseId ?? (existingIdx >= 0 ? this.annualPlanItems[existingIdx].courseId : null),
      orgId: input.orgId ?? null,
      quarter: input.quarter,
      topicTitle:
        input.topicTitle?.trim() ||
        (existingIdx >= 0 ? this.annualPlanItems[existingIdx].topicTitle : null),
      deliveryMode:
        input.deliveryMode ??
        (existingIdx >= 0 ? this.annualPlanItems[existingIdx].deliveryMode : 'BLENDED'),
      plannedClasses: input.plannedClasses,
      plannedLearners: input.plannedLearners ?? 0,
      allocatedBudget: input.allocatedBudget,
      status: input.status ?? 'NOT_STARTED',
      note: input.note?.trim() || null,
      createdAt: existingIdx >= 0 ? this.annualPlanItems[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (this.activePool) {
      if (existingIdx >= 0) {
        await this.activePool.query(
          `UPDATE annual_plan_items
           SET program_id = $2, org_id = $3, quarter = $4, planned_classes = $5,
               planned_learners = $6, allocated_budget = $7, status = $8, note = $9, updated_at = $10
           WHERE id = $1`,
          [
            record.id,
            record.programId,
            record.orgId,
            record.quarter,
            record.plannedClasses,
            record.plannedLearners,
            record.allocatedBudget,
            record.status,
            record.note,
            record.updatedAt,
          ],
        );
      } else {
        await this.activePool.query(
          `INSERT INTO annual_plan_items (
             id, plan_id, program_id, course_id, org_id, quarter, topic_title,
             delivery_mode, planned_classes, planned_learners, allocated_budget,
             status, note, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            record.id,
            record.planId,
            record.programId,
            record.courseId,
            record.orgId,
            record.quarter,
            record.topicTitle,
            record.deliveryMode,
            record.plannedClasses,
            record.plannedLearners,
            record.allocatedBudget,
            record.status,
            record.note,
            record.createdAt,
            record.updatedAt,
          ],
        );
      }
    }

    if (existingIdx >= 0) {
      this.annualPlanItems[existingIdx] = record;
    } else {
      this.annualPlanItems.push(record);
    }

    return { ...record };
  }

  public async updateAnnualPlanApproval(
    planId: string,
    params: {
      status: AnnualPlanStatus;
      submittedBy?: string | null;
      submittedAt?: string | null;
      approvedBy?: string | null;
      approvedAt?: string | null;
      approvalNote?: string | null;
    },
  ): Promise<StoredAnnualPlanRecord | undefined> {
    const plan = this.annualPlans.find((p) => p.id === planId);
    if (!plan) return undefined;

    const now = new Date().toISOString();
    plan.status = params.status;
    if (params.submittedBy !== undefined) plan.submittedBy = params.submittedBy;
    if (params.submittedAt !== undefined) plan.submittedAt = params.submittedAt;
    if (params.approvedBy !== undefined) plan.approvedBy = params.approvedBy;
    if (params.approvedAt !== undefined) plan.approvedAt = params.approvedAt;
    if (params.approvalNote !== undefined) plan.approvalNote = params.approvalNote;
    plan.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE annual_plans
         SET status = $2, submitted_by = $3, submitted_at = $4,
             approved_by = $5, approved_at = $6, approval_note = $7, updated_at = $8
         WHERE id = $1`,
        [
          plan.id,
          plan.status,
          plan.submittedBy,
          plan.submittedAt,
          plan.approvedBy,
          plan.approvedAt,
          plan.approvalNote,
          plan.updatedAt,
        ],
      );
    }

    return { ...plan };
  }

  // ===========================================================================
  // 4. TRAINING_NEED_REQUESTS (Bảng 8)
  // ===========================================================================

  public listTrainingNeedRequests(): StoredTrainingNeedRequestRecord[] {
    return [...this.trainingNeedRequests]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r }));
  }

  public findTrainingNeedRequestById(
    id: string,
  ): StoredTrainingNeedRequestRecord | undefined {
    const found = this.trainingNeedRequests.find((r) => r.id === id);
    return found ? { ...found } : undefined;
  }

  public async createTrainingNeedRequest(input: {
    orgId: string;
    programId?: string | null;
    courseId?: string | null;
    topicName: string;
    reason?: string | null;
    targetPositions?: string | null;
    expectedLearners: number;
    preferredQuarter: PlanQuarter;
    estimatedBudget?: number | null;
    requestedBy?: string | null;
  }): Promise<StoredTrainingNeedRequestRecord> {
    const now = new Date().toISOString();
    const record: StoredTrainingNeedRequestRecord = {
      id: generateUuidV7(),
      orgId: input.orgId,
      programId: input.programId ?? null,
      courseId: input.courseId ?? null,
      topicName: input.topicName.trim(),
      reason: input.reason?.trim() || null,
      targetPositions: input.targetPositions?.trim() || null,
      expectedLearners: input.expectedLearners,
      preferredQuarter: input.preferredQuarter,
      estimatedBudget: input.estimatedBudget ?? null,
      status: 'PENDING',
      requestedBy: input.requestedBy ?? null,
      reviewedBy: null,
      reviewedAt: null,
      decisionNote: null,
      createdAt: now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO training_need_requests (
           id, org_id, program_id, course_id, topic_name, reason, target_positions,
           expected_learners, preferred_quarter, estimated_budget, status,
           requested_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', $11, $12, $13)`,
        [
          record.id,
          record.orgId,
          record.programId,
          record.courseId,
          record.topicName,
          record.reason,
          record.targetPositions,
          record.expectedLearners,
          record.preferredQuarter,
          record.estimatedBudget,
          record.requestedBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.trainingNeedRequests.unshift(record);
    return { ...record };
  }

  public async decideTrainingNeedRequest(
    requestId: string,
    params: {
      status: 'APPROVED' | 'REJECTED';
      reviewedBy: string;
      decisionNote?: string | null;
    },
  ): Promise<StoredTrainingNeedRequestRecord | undefined> {
    const req = this.trainingNeedRequests.find((r) => r.id === requestId);
    if (!req) return undefined;

    const now = new Date().toISOString();
    req.status = params.status;
    req.reviewedBy = params.reviewedBy;
    req.reviewedAt = now;
    req.decisionNote = params.decisionNote?.trim() || null;
    req.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE training_need_requests
         SET status = $2, reviewed_by = $3, reviewed_at = $4, decision_note = $5, updated_at = $6
         WHERE id = $1`,
        [
          req.id,
          req.status,
          req.reviewedBy,
          req.reviewedAt,
          req.decisionNote,
          req.updatedAt,
        ],
      );
    }

    return { ...req };
  }

  // ===========================================================================
  // 5. INSTRUCTOR_PROFILES & CLASS_COSTS (Bảng 9..10)
  // ===========================================================================

  public listInstructorProfiles(): StoredInstructorProfileRecord[] {
    return this.instructorProfiles
      .filter((p) => p.isActive)
      .map((p) => ({ ...p, certifications: [...p.certifications] }));
  }

  public findInstructorProfileByUserId(
    userId: string,
  ): StoredInstructorProfileRecord | undefined {
    const found = this.instructorProfiles.find((p) => p.userId === userId);
    return found
      ? { ...found, certifications: [...found.certifications] }
      : undefined;
  }

  public async upsertInstructorProfile(input: {
    userId: string;
    instructorType: InstructorType;
    specialty: string;
    bio?: string | null;
    hourlyRate: number;
    academicTitle?: string | null;
  }): Promise<StoredInstructorProfileRecord> {
    const now = new Date().toISOString();
    const existingIdx = this.instructorProfiles.findIndex(
      (p) => p.userId === input.userId,
    );
    const prev = existingIdx >= 0 ? this.instructorProfiles[existingIdx] : undefined;

    const record: StoredInstructorProfileRecord = {
      userId: input.userId,
      instructorType: input.instructorType,
      academicTitle: input.academicTitle ?? prev?.academicTitle ?? null,
      specialty: input.specialty.trim(),
      bio: input.bio !== undefined ? (input.bio?.trim() || null) : (prev?.bio ?? null),
      certifications: prev ? [...prev.certifications] : [],
      hourlyRate: input.hourlyRate,
      avgRating: prev?.avgRating ?? 4.8,
      totalReviews: prev?.totalReviews ?? 0,
      isActive: true,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO instructor_profiles (
           user_id, instructor_type, academic_title, specialty, bio,
           certifications, hourly_rate, avg_rating, total_reviews, is_active, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, TRUE, $10, $11)
         ON CONFLICT (user_id) DO UPDATE SET
           instructor_type = EXCLUDED.instructor_type,
           specialty = EXCLUDED.specialty,
           bio = EXCLUDED.bio,
           hourly_rate = EXCLUDED.hourly_rate,
           is_active = TRUE,
           updated_at = EXCLUDED.updated_at`,
        [
          record.userId,
          record.instructorType,
          record.academicTitle,
          record.specialty,
          record.bio,
          JSON.stringify(record.certifications),
          record.hourlyRate,
          record.avgRating,
          record.totalReviews,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    if (existingIdx >= 0) {
      this.instructorProfiles[existingIdx] = record;
    } else {
      this.instructorProfiles.push(record);
    }

    return { ...record, certifications: [...record.certifications] };
  }

  public listClassCosts(classId?: string): StoredClassCostRecord[] {
    return this.classCosts
      .filter((c) => !classId || c.classId === classId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .map((c) => ({ ...c }));
  }

  public async createClassCost(input: {
    classId: string;
    costCategory: CostCategory;
    amount: number;
    title?: string | null;
    invoiceRef?: string | null;
    note?: string | null;
    recordedBy: string | null;
    recordedAt?: string;
  }): Promise<StoredClassCostRecord> {
    const now = new Date().toISOString();
    const recordedAt = input.recordedAt ? this.toIsoString(input.recordedAt, now) : now;
    const record: StoredClassCostRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      costCategory: input.costCategory,
      title: input.title?.trim() || null,
      amount: input.amount,
      currency: 'VND',
      invoiceRef: input.invoiceRef?.trim() || null,
      note: input.note?.trim() || null,
      recordedBy: input.recordedBy,
      recordedAt,
      createdAt: now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO class_costs (
           id, class_id, cost_category, title, amount, currency,
           invoice_ref, note, recorded_by, recorded_at, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, 'VND', $6, $7, $8, $9, $10, $11)`,
        [
          record.id,
          record.classId,
          record.costCategory,
          record.title,
          record.amount,
          record.invoiceRef,
          record.note,
          record.recordedBy,
          record.recordedAt,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.classCosts.unshift(record);
    return { ...record };
  }

  // ===========================================================================
  // 6. ATTENDANCE_SESSIONS & ATTENDANCE_RECORDS (Bảng 11..12 — phục vụ @p2-be-interaction)
  // ===========================================================================

  public listAttendanceSessionsByClass(classId: string): StoredAttendanceSessionRecord[] {
    return this.attendanceSessions
      .filter((s) => s.classId === classId)
      .sort(
        (a, b) =>
          b.sessionDate.localeCompare(a.sessionDate) ||
          b.startTime.localeCompare(a.startTime),
      )
      .map((s) => ({ ...s }));
  }

  public listAllAttendanceSessions(): StoredAttendanceSessionRecord[] {
    return this.attendanceSessions.map((s) => ({ ...s }));
  }

  public findAttendanceSessionById(
    sessionId: string,
  ): StoredAttendanceSessionRecord | undefined {
    const found = this.attendanceSessions.find((s) => s.id === sessionId);
    return found ? { ...found } : undefined;
  }

  public async createAttendanceSession(input: {
    id?: string;
    classId: string;
    sessionTitle: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    roomLocation?: string | null;
    qrTokenSecret: string;
    qrExpiresAt: string;
    qrRotationSeconds?: number;
    lateAfterMinutes?: number;
    createdBy?: string | null;
  }): Promise<StoredAttendanceSessionRecord> {
    const now = new Date().toISOString();
    const cleanDate = this.toDateOnlyString(input.sessionDate);
    const normalizeSessionTime = (raw: string): string => {
      const trimmed = raw.trim();
      if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
        const hhmmss = trimmed.length === 5 ? `${trimmed}:00` : trimmed;
        return new Date(`${cleanDate}T${hhmmss}Z`).toISOString();
      }
      return this.toIsoString(trimmed, now);
    };

    const startTimeIso = normalizeSessionTime(input.startTime);
    let endTimeIso = normalizeSessionTime(input.endTime);
    if (Date.parse(endTimeIso) <= Date.parse(startTimeIso)) {
      endTimeIso = new Date(Date.parse(startTimeIso) + 2 * 3600 * 1000).toISOString();
    }

    const record: StoredAttendanceSessionRecord = {
      id: input.id ?? generateUuidV7(),
      classId: input.classId,
      sessionTitle: input.sessionTitle.trim(),
      sessionDate: cleanDate,
      startTime: startTimeIso,
      endTime: endTimeIso,
      roomLocation: input.roomLocation?.trim() || null,
      qrTokenSecret: input.qrTokenSecret,
      qrExpiresAt: this.toIsoString(input.qrExpiresAt, now),
      qrRotationSeconds: input.qrRotationSeconds ?? 120,
      lateAfterMinutes: input.lateAfterMinutes ?? 15,
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO attendance_sessions (
           id, class_id, session_title, session_date, start_time, end_time,
           room_location, qr_token_secret, qr_expires_at,
           qr_rotation_seconds, late_after_minutes, created_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          record.id,
          record.classId,
          record.sessionTitle,
          record.sessionDate,
          record.startTime,
          record.endTime,
          record.roomLocation,
          record.qrTokenSecret,
          record.qrExpiresAt,
          record.qrRotationSeconds,
          record.lateAfterMinutes,
          record.createdBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.attendanceSessions.unshift(record);
    return { ...record };
  }

  public async refreshAttendanceSessionQr(
    sessionId: string,
    params: { qrTokenSecret: string; qrExpiresAt: string },
  ): Promise<StoredAttendanceSessionRecord | undefined> {
    const session = this.attendanceSessions.find((s) => s.id === sessionId);
    if (!session) return undefined;

    const now = new Date().toISOString();
    session.qrTokenSecret = params.qrTokenSecret;
    session.qrExpiresAt = this.toIsoString(params.qrExpiresAt, now);
    session.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE attendance_sessions
         SET qr_token_secret = $2, qr_expires_at = $3, updated_at = $4
         WHERE id = $1`,
        [session.id, session.qrTokenSecret, session.qrExpiresAt, session.updatedAt],
      );
    }

    return { ...session };
  }

  public listAttendanceRecordsBySession(sessionId: string): StoredAttendanceRecord[] {
    return this.attendanceRecords
      .filter((r) => r.sessionId === sessionId)
      .sort((a, b) => a.checkedAt.localeCompare(b.checkedAt))
      .map((r) => ({ ...r }));
  }

  public listAttendanceRecordsByEnrollment(
    enrollmentId: string,
  ): StoredAttendanceRecord[] {
    return this.attendanceRecords
      .filter((r) => r.enrollmentId === enrollmentId)
      .map((r) => ({ ...r }));
  }

  public findAttendanceRecord(
    sessionId: string,
    enrollmentId: string,
  ): StoredAttendanceRecord | undefined {
    const found = this.attendanceRecords.find(
      (r) => r.sessionId === sessionId && r.enrollmentId === enrollmentId,
    );
    return found ? { ...found } : undefined;
  }

  public async upsertAttendanceRecord(input: {
    sessionId: string;
    enrollmentId: string;
    status: AttendanceStatus;
    checkinMethod: AttendanceMethod;
    checkedAt?: string;
    note?: string | null;
    updatedBy?: string | null;
  }): Promise<StoredAttendanceRecord> {
    const now = new Date().toISOString();
    const checkedAt = input.checkedAt ? this.toIsoString(input.checkedAt, now) : now;
    const findIndex = () => this.attendanceRecords.findIndex(
      (r) =>
        r.sessionId === input.sessionId && r.enrollmentId === input.enrollmentId,
    );
    let existingIdx = findIndex();

    const record: StoredAttendanceRecord = {
      id: existingIdx >= 0 ? this.attendanceRecords[existingIdx].id : generateUuidV7(),
      sessionId: input.sessionId,
      enrollmentId: input.enrollmentId,
      status: input.status,
      checkinMethod: input.checkinMethod,
      checkedAt,
      note: input.note !== undefined ? (input.note?.trim() || null) : null,
      updatedBy: input.updatedBy ?? null,
      createdAt: existingIdx >= 0 ? this.attendanceRecords[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (this.activePool) {
      const saved = await this.activePool.query(
        `INSERT INTO attendance_records (
           id, session_id, enrollment_id, status, checkin_method,
           checked_at, note, updated_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (session_id, enrollment_id) DO UPDATE SET
           status = EXCLUDED.status,
           checkin_method = EXCLUDED.checkin_method,
           checked_at = EXCLUDED.checked_at,
           note = EXCLUDED.note,
           updated_by = EXCLUDED.updated_by,
           updated_at = EXCLUDED.updated_at
         RETURNING id, created_at`,
        [
          record.id,
          record.sessionId,
          record.enrollmentId,
          record.status,
          record.checkinMethod,
          record.checkedAt,
          record.note,
          record.updatedBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
      // QR và điểm danh thủ công có thể cùng khởi tạo bản ghi trước khi truy vấn đầu trả về.
      record.id = saved.rows[0].id;
      record.createdAt = this.toIsoString(saved.rows[0].created_at, now);
      existingIdx = findIndex();
    }

    if (existingIdx >= 0) {
      this.attendanceRecords[existingIdx] = record;
    } else {
      this.attendanceRecords.push(record);
    }

    return { ...record };
  }

  public async bulkUpsertAttendanceRecords(
    sessionId: string,
    items: Array<{
      enrollmentId: string;
      status: AttendanceStatus;
      checkinMethod?: AttendanceMethod;
      checkedAt?: string;
      note?: string | null;
      updatedBy?: string | null;
    }>,
  ): Promise<StoredAttendanceRecord[]> {
    const saved: StoredAttendanceRecord[] = [];
    for (const item of items) {
      const rec = await this.upsertAttendanceRecord({
        sessionId,
        enrollmentId: item.enrollmentId,
        status: item.status,
        checkinMethod: item.checkinMethod ?? 'MANUAL',
        checkedAt: item.checkedAt,
        note: item.note,
        updatedBy: item.updatedBy,
      });
      saved.push(rec);
    }
    return saved;
  }

  // ===========================================================================
  // 7. DISCUSSION_THREADS & DISCUSSION_REPLIES (Bảng 13..14 — phục vụ @p2-be-interaction)
  // ===========================================================================

  public listDiscussionThreadsByClass(classId: string): StoredDiscussionThreadRecord[] {
    return this.discussionThreads
      .filter((t) => t.classId === classId && t.deletedAt === null)
      .sort(
        (a, b) =>
          Number(b.isPinned) - Number(a.isPinned) ||
          b.createdAt.localeCompare(a.createdAt),
      )
      .map((t) => ({
        ...t,
        tags: [...t.tags],
        likedUserIds: [...t.likedUserIds],
      }));
  }

  public listAllDiscussionThreads(): StoredDiscussionThreadRecord[] {
    return this.discussionThreads
      .filter((t) => t.deletedAt === null)
      .map((t) => ({
        ...t,
        tags: [...t.tags],
        likedUserIds: [...t.likedUserIds],
      }));
  }

  public findDiscussionThreadById(
    threadId: string,
  ): StoredDiscussionThreadRecord | undefined {
    const found = this.discussionThreads.find(
      (t) => t.id === threadId && t.deletedAt === null,
    );
    if (!found) return undefined;
    return {
      ...found,
      tags: [...found.tags],
      likedUserIds: [...found.likedUserIds],
    };
  }

  public async createDiscussionThread(input: {
    classId: string;
    lessonId?: string | null;
    authorId: string;
    title: string;
    body: string;
    tags?: string[];
  }): Promise<StoredDiscussionThreadRecord> {
    const now = new Date().toISOString();
    const record: StoredDiscussionThreadRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      lessonId: input.lessonId ?? null,
      authorId: input.authorId,
      title: input.title.trim(),
      body: input.body.trim(),
      tags: [...(input.tags ?? [])],
      likesCount: 0,
      likedUserIds: [],
      repliesCount: 0,
      isPinned: false,
      isResolved: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO discussion_threads (
           id, class_id, lesson_id, author_id, title, body, tags,
           likes_count, liked_user_ids, replies_count, is_pinned, is_resolved,
           created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7::text[], 0, '{}'::uuid[], 0, FALSE, FALSE, $8, $9)`,
        [
          record.id,
          record.classId,
          record.lessonId,
          record.authorId,
          record.title,
          record.body,
          record.tags,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.discussionThreads.unshift(record);
    return {
      ...record,
      tags: [...record.tags],
      likedUserIds: [...record.likedUserIds],
    };
  }

  public async togglePinDiscussionThread(
    threadId: string,
    isPinned?: boolean,
  ): Promise<StoredDiscussionThreadRecord | undefined> {
    const thread = this.discussionThreads.find(
      (t) => t.id === threadId && t.deletedAt === null,
    );
    if (!thread) return undefined;

    const now = new Date().toISOString();
    thread.isPinned = isPinned !== undefined ? isPinned : !thread.isPinned;
    thread.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE discussion_threads SET is_pinned = $2, updated_at = $3 WHERE id = $1`,
        [thread.id, thread.isPinned, thread.updatedAt],
      );
    }

    return this.findDiscussionThreadById(threadId);
  }

  public async toggleLikeDiscussionThread(
    threadId: string,
    userId: string,
  ): Promise<{ thread: StoredDiscussionThreadRecord; isLiked: boolean } | undefined> {
    const thread = this.discussionThreads.find(
      (t) => t.id === threadId && t.deletedAt === null,
    );
    if (!thread) return undefined;

    const now = new Date().toISOString();
    const idx = thread.likedUserIds.indexOf(userId);
    let isLiked: boolean;
    if (idx >= 0) {
      thread.likedUserIds.splice(idx, 1);
      isLiked = false;
    } else {
      thread.likedUserIds.push(userId);
      isLiked = true;
    }
    thread.likesCount = thread.likedUserIds.length;
    thread.updatedAt = now;

    if (this.activePool) {
      await this.activePool.query(
        `UPDATE discussion_threads
         SET likes_count = $2, liked_user_ids = $3::uuid[], updated_at = $4
         WHERE id = $1`,
        [thread.id, thread.likesCount, thread.likedUserIds, thread.updatedAt],
      );
    }

    return {
      thread: this.findDiscussionThreadById(threadId)!,
      isLiked,
    };
  }

  public listDiscussionRepliesByThread(threadId: string): StoredDiscussionReplyRecord[] {
    return this.discussionReplies
      .filter((r) => r.threadId === threadId && r.deletedAt === null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => ({ ...r }));
  }

  public async createDiscussionReply(input: {
    threadId: string;
    authorId: string;
    isInstructorAnswer: boolean;
    body: string;
  }): Promise<StoredDiscussionReplyRecord> {
    const thread = this.discussionThreads.find(
      (t) => t.id === input.threadId && t.deletedAt === null,
    );
    if (!thread) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy chủ đề thảo luận '${input.threadId}'.`,
      );
    }

    const now = new Date().toISOString();
    const reply: StoredDiscussionReplyRecord = {
      id: generateUuidV7(),
      threadId: input.threadId,
      authorId: input.authorId,
      isInstructorAnswer: input.isInstructorAnswer,
      body: input.body.trim(),
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    thread.repliesCount += 1;
    if (input.isInstructorAnswer) {
      thread.isResolved = true;
    }
    thread.updatedAt = now;

    if (this.activePool) {
      const client = await this.activePool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO discussion_replies (
             id, thread_id, author_id, is_instructor_answer, body, likes_count, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, 0, $6, $7)`,
          [
            reply.id,
            reply.threadId,
            reply.authorId,
            reply.isInstructorAnswer,
            reply.body,
            reply.createdAt,
            reply.updatedAt,
          ],
        );
        await client.query(
          `UPDATE discussion_threads
           SET replies_count = $2, is_resolved = $3, updated_at = $4
           WHERE id = $1`,
          [thread.id, thread.repliesCount, thread.isResolved, thread.updatedAt],
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    this.discussionReplies.push(reply);
    return { ...reply };
  }

  // ===========================================================================
  // 8. COURSE_FEEDBACK_SURVEYS — ẨN DANH TUYỆT ĐỐI (Bảng 15 — phục vụ @p2-be-interaction & KPI)
  // ===========================================================================

  /**
   * Băm một chiều SHA-256('vbs-feedback-anon-v1|' + enrollmentId) khớp 100% seed PostgreSQL 16 (14-seed-phase2-vbs-tkv.sql)
   */
  public computeFeedbackEnrollmentHash(enrollmentId: string): string {
    return computeAnonymousEnrollmentHash(enrollmentId);
  }

  public listFeedbackSurveysByClass(classId: string): StoredCourseFeedbackSurveyRecord[] {
    return this.courseFeedbackSurveys
      .filter((f) => f.classId === classId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => ({ ...f }));
  }

  public listAllFeedbackSurveys(): StoredCourseFeedbackSurveyRecord[] {
    return this.courseFeedbackSurveys
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => ({ ...f }));
  }

  public hasFeedbackSurveyByHash(enrollmentHash: string): boolean {
    return this.courseFeedbackSurveys.some((f) => f.enrollmentHash === enrollmentHash);
  }

  public findFeedbackSurveyByHash(
    enrollmentHash: string,
  ): StoredCourseFeedbackSurveyRecord | undefined {
    const found = this.courseFeedbackSurveys.find(
      (f) => f.enrollmentHash === enrollmentHash,
    );
    return found ? { ...found } : undefined;
  }

  public async createFeedbackSurvey(input: {
    classId: string;
    enrollmentHash: string;
    ratingStars: number;
    instructorRating: number;
    relevanceLevel: FeedbackRelevanceLevel;
    comment?: string | null;
  }): Promise<StoredCourseFeedbackSurveyRecord> {
    if (this.hasFeedbackSurveyByHash(input.enrollmentHash)) {
      throw new AppException('SURVEY_ALREADY_SUBMITTED');
    }

    const now = new Date().toISOString();
    const record: StoredCourseFeedbackSurveyRecord = {
      id: generateUuidV7(),
      classId: input.classId,
      enrollmentHash: input.enrollmentHash,
      ratingStars: input.ratingStars,
      instructorRating: input.instructorRating,
      relevanceLevel: input.relevanceLevel,
      comment: input.comment?.trim() || null,
      createdAt: now,
    };

    if (this.activePool) {
      await this.activePool.query(
        `INSERT INTO course_feedback_surveys (
           id, class_id, enrollment_hash, rating_stars, instructor_rating,
           relevance_level, comment, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          record.id,
          record.classId,
          record.enrollmentHash,
          record.ratingStars,
          record.instructorRating,
          record.relevanceLevel,
          record.comment,
          record.createdAt,
        ],
      );
    }

    this.courseFeedbackSurveys.unshift(record);
    return { ...record };
  }
}
