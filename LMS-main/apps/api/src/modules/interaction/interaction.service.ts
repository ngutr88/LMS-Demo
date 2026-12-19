import { Injectable } from '@nestjs/common';
import {
  AnonymousFeedbackCommentDto,
  AttendanceRecordDto,
  AttendanceSessionDto,
  AttendanceStatus,
  BulkUpdateAttendanceRecordsSchema,
  CreateAttendanceSessionSchema,
  CreateDiscussionReplySchema,
  CreateDiscussionThreadSchema,
  DiscussionReplyDto,
  DiscussionThreadDto,
  FeedbackRelevanceLevel,
  FeedbackStarDistributionItemDto,
  FeedbackSurveySummaryDto,
  ListClassDiscussionsQuerySchema,
  QrCheckinResponseDto,
  QrCheckinSchema,
  RefreshAttendanceQrSchema,
  RoleCode,
  SubmitFeedbackSurveySchema,
  TogglePinDiscussionSchema,
} from '@lms/shared-types';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, PaginatedResult } from '../../common/request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import {
  StoredAttendanceRecord,
  StoredAttendanceSessionRecord,
  StoredCourseFeedbackSurveyRecord,
  StoredDiscussionReplyRecord,
  StoredDiscussionThreadRecord,
} from '../../storage/phase2-seed-data';
import { Phase2StoreService } from '../../storage/phase2-store.service';
import {
  StoredClassEnrollmentRecord,
  StoredClassRecord,
  StoredLessonRecord,
} from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import { GamificationService } from '../phase3/gamification.service';
import {
  computeAnonymousEnrollmentHash,
  computeCandidateEnrollmentHashes,
  generateQrTokenSecret,
  parseQrTokenUnverified,
  signAttendanceQrToken,
  verifyAttendanceQrToken,
} from './qr-token.util';

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function normalizeVietnameseSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function matchesSearch(haystacks: Array<string | null | undefined>, rawQuery: string): boolean {
  const qLower = rawQuery.trim().toLowerCase();
  const qNorm = normalizeVietnameseSearch(rawQuery);
  if (!qNorm) return true;
  for (const item of haystacks) {
    if (!item) continue;
    if (item.toLowerCase().includes(qLower) || normalizeVietnameseSearch(item).includes(qNorm)) {
      return true;
    }
  }
  return false;
}

function normalizeSessionDate(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const check = Date.parse(`${trimmed}T00:00:00.000Z`);
    if (Number.isNaN(check)) {
      throw new AppException('VALIDATION_ERROR', 'Ngày diễn ra buổi học không hợp lệ.');
    }
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppException('VALIDATION_ERROR', 'Ngày diễn ra buổi học không hợp lệ.');
  }
  return parsed.toISOString().slice(0, 10);
}

function normalizeSessionTimestamp(dateYmd: string, rawTime: string, fieldLabel: string): string {
  const trimmed = rawTime.trim();
  const hhmmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hhmmMatch) {
    const hh = Number(hhmmMatch[1]);
    const mm = Number(hhmmMatch[2]);
    const ss = hhmmMatch[3] ? Number(hhmmMatch[3]) : 0;
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
      throw new AppException('VALIDATION_ERROR', `${fieldLabel} không hợp lệ (định dạng HH:mm).`);
    }
    const isoCandidate = `${dateYmd}T${String(hh).padStart(2, '0')}:${String(mm).padStart(
      2,
      '0',
    )}:${String(ss).padStart(2, '0')}+07:00`;
    const parsed = new Date(isoCandidate);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppException('VALIDATION_ERROR', `${fieldLabel} không hợp lệ.`);
    }
    return parsed.toISOString();
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppException('VALIDATION_ERROR', `${fieldLabel} không hợp lệ.`);
  }
  return parsed.toISOString();
}

@Injectable()
export class InteractionService {
  constructor(
    private readonly phase2Store: Phase2StoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly lmsStore: LmsStoreService,
    private readonly auditLogService: AuditLogService,
    private readonly gamification: GamificationService,
  ) {}

  // ===========================================================================
  // ACCESS CONTROL & LOOKUP HELPERS (RBAC + DataScope Anti-IDOR)
  // ===========================================================================

  private requireClass(classId: string): StoredClassRecord {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    return cls;
  }

  private findLessonInCourse(courseId: string, lessonId: string): StoredLessonRecord | undefined {
    const chapters = this.sprint2Store.getCourseChaptersWithLessons(courseId);
    for (const ch of chapters) {
      const found = ch.lessons.find((l) => l.id === lessonId);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  private getLearnerActiveOrCompletedEnrollment(
    classId: string,
    userId: string,
  ): StoredClassEnrollmentRecord | undefined {
    const enrollment = this.sprint2Store.getEnrollmentByClassAndLearner(classId, userId);
    if (!enrollment) return undefined;
    if (enrollment.status === 'ACTIVE' || enrollment.status === 'COMPLETED') {
      return enrollment;
    }
    return undefined;
  }

  /**
   * Kiểm tra quyền quản lý điểm danh lớp học (`ATTENDANCE_GRADE` + `DataScope`):
   * - `AD` (`A`): Toàn hệ thống
   * - `CBQL` (`T`): Thuộc cây đơn vị chủ trì lớp (`hostOrgPath`)
   * - `GV` (`O`): Chỉ lớp học mình được phân công giảng dạy (`cls.instructorId === auth.userId`)
   */
  private async assertCanManageClassAttendance(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actionLabel: string,
  ): Promise<void> {
    if (scope.dataScope === 'A') {
      return;
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `${actionLabel} lớp ${cls.code} (${hostOrgPath})`,
      );
      return;
    }

    if (scope.dataScope === 'O') {
      if (cls.instructorId === auth.userId) {
        return;
      }
      if (!cls.instructorId && cls.hostOrgId === scope.actorScopeOrgId) {
        return;
      }
      await this.auditLogService.append({
        actorId: auth.userId,
        actorUsername: auth.username,
        actorFullName: auth.fullName,
        actorOrgId: auth.orgId,
        actorOrgName: auth.orgName,
        ipAddress: '127.0.0.1',
        userAgent: null,
        category: 'RBAC',
        action: 'ACCESS_DENIED',
        targetType: 'ATTENDANCE_CLASS_SCOPE',
        targetId: cls.id,
        targetLabel: `Chặn ${actionLabel} lớp '${cls.code}' ngoài phân công giảng dạy của GV '${auth.username}'`,
        changesDiff: {
          summary: 'Chặn truy cập điểm danh lớp không thuộc giảng viên phụ trách.',
          after: {
            classId: cls.id,
            classCode: cls.code,
            classInstructorId: cls.instructorId,
            actorId: auth.userId,
            activeRole: auth.activeRole,
          },
        },
        outcome: 'FAILURE',
      });
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn không phải Giảng viên phụ trách lớp '${cls.code}' nên không có quyền quản lý điểm danh.`,
      );
    }

    throw new AppException(
      'RBAC_PERMISSION_DENIED',
      'Vai trò hiện tại không có quyền quản lý buổi điểm danh lớp học.',
    );
  }

  /**
   * Kiểm tra quyền tham gia / xem diễn đàn thảo luận lớp học:
   * - Học viên đã ghi danh `ACTIVE` hoặc `COMPLETED` trong lớp
   * - Hoặc `GV` phụ trách lớp (`O`), `CBQL`/`LD` trong `DataScope` cây đơn vị (`T`), `AD` (`A`)
   */
  private async assertCanAccessClassDiscussion(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actionLabel: string,
  ): Promise<void> {
    const enrolled = this.getLearnerActiveOrCompletedEnrollment(cls.id, auth.userId);
    if (enrolled) {
      return;
    }

    if (scope.dataScope === 'A') {
      return;
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `${actionLabel} thảo luận lớp ${cls.code} (${hostOrgPath})`,
      );
      return;
    }

    if (scope.dataScope === 'O') {
      if (cls.instructorId === auth.userId) {
        return;
      }
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Lớp '${cls.code}' nằm ngoài phạm vi giảng dạy hoặc ghi danh của bạn.`,
      );
    }

    throw new AppException(
      'DATA_SCOPE_FORBIDDEN',
      `Bạn chưa ghi danh học tập tại lớp '${cls.code}' nên không được phép truy cập diễn đàn thảo luận của lớp.`,
    );
  }

  /**
   * Chỉ `GV` phụ trách lớp / `CBQL` trong DataScope / `AD` mới được phép ghim chủ đề thảo luận.
   */
  private async assertCanPinDiscussion(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<void> {
    if (auth.activeRole === 'AD' || scope.dataScope === 'A') {
      return;
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (auth.activeRole === 'CBQL') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `Ghim chủ đề thảo luận lớp ${cls.code} (${hostOrgPath})`,
      );
      return;
    }

    if (auth.activeRole === 'GV') {
      if (cls.instructorId === auth.userId) {
        return;
      }
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Chỉ Giảng viên phụ trách lớp '${cls.code}' mới có quyền ghim chủ đề thảo luận.`,
      );
    }

    throw new AppException(
      'RBAC_PERMISSION_DENIED',
      'Chỉ Giảng viên phụ trách lớp, CBQL Đào tạo hoặc Quản trị hệ thống mới được ghim chủ đề thảo luận.',
    );
  }

  private async assertCanViewFeedbackSummary(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<void> {
    const enrolled = this.getLearnerActiveOrCompletedEnrollment(cls.id, auth.userId);
    if (enrolled) {
      return;
    }

    if (scope.dataScope === 'A') {
      return;
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `Xem tổng hợp khảo sát sau đào tạo lớp ${cls.code} (${hostOrgPath})`,
      );
      return;
    }

    if (scope.dataScope === 'O') {
      if (cls.instructorId === auth.userId) {
        return;
      }
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn không có quyền xem thống kê khảo sát của lớp '${cls.code}'.`,
      );
    }

    throw new AppException(
      'DATA_SCOPE_FORBIDDEN',
      `Bạn không thuộc danh sách lớp '${cls.code}' nên không thể xem khảo sát đánh giá của lớp này.`,
    );
  }

  // ===========================================================================
  // DTO MAPPERS
  // ===========================================================================

  private mapAttendanceRecordDto(record: StoredAttendanceRecord): AttendanceRecordDto {
    const enrollment = this.sprint2Store.getEnrollmentById(record.enrollmentId);
    const learner = enrollment
      ? this.lmsStore.findUserRecordById(enrollment.learnerId)
      : undefined;
    const learnerOrg = learner ? this.lmsStore.getOrganizationById(learner.orgId) : undefined;

    return {
      id: record.id,
      sessionId: record.sessionId,
      enrollmentId: record.enrollmentId,
      learnerId: learner?.id ?? enrollment?.learnerId,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      orgId: learner?.orgId ?? null,
      orgName: learnerOrg?.name ?? null,
      status: record.status,
      checkinMethod: record.checkinMethod,
      checkedAt: record.checkedAt,
      note: record.note,
    };
  }

  private mapAttendanceSessionDto(
    session: StoredAttendanceSessionRecord,
    cls: StoredClassRecord,
  ): AttendanceSessionDto {
    const records = this.phase2Store
      .listAttendanceRecordsBySession(session.id)
      .map((r) => this.mapAttendanceRecordDto(r));

    const expiresMs = Date.parse(session.qrExpiresAt);
    const isQrActive = !Number.isNaN(expiresMs) && expiresMs > Date.now();
    const qrPayload = signAttendanceQrToken({
      sessionId: session.id,
      classId: session.classId,
      qrTokenSecret: session.qrTokenSecret,
      qrExpiresAt: session.qrExpiresAt,
    });

    const enrollmentCounts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
    const totalEnrolledCount = enrollmentCounts.active + enrollmentCounts.completed;

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let excusedCount = 0;

    for (const rec of records) {
      if (rec.status === 'PRESENT') presentCount += 1;
      else if (rec.status === 'LATE') lateCount += 1;
      else if (rec.status === 'ABSENT') absentCount += 1;
      else if (rec.status === 'EXCUSED') excusedCount += 1;
    }

    return {
      id: session.id,
      classId: session.classId,
      classCode: cls.code,
      className: cls.name,
      sessionTitle: session.sessionTitle,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      endTime: session.endTime,
      qrPayload,
      qrExpiresAt: session.qrExpiresAt,
      isQrActive,
      totalEnrolledCount,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      records,
      createdBy: session.createdBy,
      createdAt: session.createdAt,
    };
  }

  private computeEnrollmentAttendancePct(classId: string, enrollmentId: string): number {
    const sessions = this.phase2Store.listAttendanceSessionsByClass(classId);
    if (sessions.length === 0) {
      return 100;
    }
    let attendedCount = 0;
    for (const ses of sessions) {
      const rec = this.phase2Store
        .listAttendanceRecordsBySession(ses.id)
        .find((r) => r.enrollmentId === enrollmentId);
      if (rec && (rec.status === 'PRESENT' || rec.status === 'LATE' || rec.status === 'EXCUSED')) {
        attendedCount += 1;
      }
    }
    return round2((attendedCount / sessions.length) * 100);
  }

  private resolveAuthorDisplayRole(
    authorId: string,
    cls: StoredClassRecord,
    preferInstructorBadge = false,
  ): RoleCode | null {
    if (cls.instructorId === authorId) {
      return 'GV';
    }
    const user = this.lmsStore.findUserRecordById(authorId);
    if (!user || user.roleAssignments.length === 0) {
      return null;
    }
    const roles = user.roleAssignments.map((r) => r.role);
    if (preferInstructorBadge) {
      if (roles.includes('GV')) return 'GV';
      if (roles.includes('CBQL')) return 'CBQL';
      if (roles.includes('AD')) return 'AD';
    }
    const enrolled = this.getLearnerActiveOrCompletedEnrollment(cls.id, authorId);
    if (enrolled && roles.includes('HV')) {
      return 'HV';
    }
    return roles[0] ?? null;
  }

  private mapDiscussionReplyDto(
    reply: StoredDiscussionReplyRecord,
    cls: StoredClassRecord,
  ): DiscussionReplyDto {
    const author = this.lmsStore.findUserRecordById(reply.authorId);
    const authorOrg = author ? this.lmsStore.getOrganizationById(author.orgId) : undefined;

    return {
      id: reply.id,
      threadId: reply.threadId,
      authorId: reply.authorId,
      authorFullName: author?.fullName ?? 'Người dùng VBS',
      authorRole: this.resolveAuthorDisplayRole(
        reply.authorId,
        cls,
        reply.isInstructorAnswer,
      ),
      authorOrgName: authorOrg?.name ?? null,
      authorAvatarUrl: author?.avatarUrl ?? null,
      isInstructorAnswer: reply.isInstructorAnswer,
      body: reply.body,
      likesCount: reply.likesCount,
      createdAt: reply.createdAt,
    };
  }

  private mapDiscussionThreadDto(
    thread: StoredDiscussionThreadRecord,
    cls: StoredClassRecord,
    viewerUserId: string,
  ): DiscussionThreadDto {
    const author = this.lmsStore.findUserRecordById(thread.authorId);
    const authorOrg = author ? this.lmsStore.getOrganizationById(author.orgId) : undefined;
    const lesson = thread.lessonId
      ? this.findLessonInCourse(cls.courseId, thread.lessonId)
      : undefined;

    const replies = this.phase2Store
      .listDiscussionRepliesByThread(thread.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      .map((r) => this.mapDiscussionReplyDto(r, cls));

    const hasInstructorAnswer = replies.some((r) => r.isInstructorAnswer);

    return {
      id: thread.id,
      classId: thread.classId,
      classCode: cls.code,
      className: cls.name,
      lessonId: thread.lessonId,
      lessonTitle: lesson?.title ?? null,
      authorId: thread.authorId,
      authorFullName: author?.fullName ?? 'Học viên VBS',
      authorRole: this.resolveAuthorDisplayRole(thread.authorId, cls, false),
      authorOrgName: authorOrg?.name ?? null,
      authorAvatarUrl: author?.avatarUrl ?? null,
      title: thread.title,
      body: thread.body,
      tags: [...thread.tags],
      likesCount: thread.likedUserIds.length,
      repliesCount: replies.length,
      isPinned: thread.isPinned,
      hasInstructorAnswer,
      isLikedByCurrentUser: thread.likedUserIds.includes(viewerUserId),
      replies,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
    };
  }

  // ===========================================================================
  // 1. ĐIỂM DANH MÃ QR ĐỘNG & ĐIỂM DANH THỦ CÔNG (FR-CLS-04)
  // ===========================================================================

  public async listClassAttendanceSessions(
    classId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<AttendanceSessionDto[]> {
    const cls = this.requireClass(classId);
    await this.assertCanManageClassAttendance(cls, auth, scope, 'Xem danh sách buổi điểm danh');

    const sessions = this.phase2Store
      .listAttendanceSessionsByClass(cls.id)
      .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));

    return sessions.map((ses) => this.mapAttendanceSessionDto(ses, cls));
  }

  public async createClassAttendanceSession(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<AttendanceSessionDto> {
    const cls = this.requireClass(classId);
    await this.assertCanManageClassAttendance(cls, auth, scope, 'Tạo buổi điểm danh QR');

    const parsed = CreateAttendanceSessionSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Thông tin tạo buổi điểm danh không hợp lệ.',
      );
    }

    const input = parsed.data;
    const sessionDate = normalizeSessionDate(input.sessionDate);
    const startTime = normalizeSessionTimestamp(sessionDate, input.startTime, 'Giờ bắt đầu buổi học');
    const endTime = normalizeSessionTimestamp(sessionDate, input.endTime, 'Giờ kết thúc buổi học');

    if (Date.parse(endTime) <= Date.parse(startTime)) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Giờ kết thúc buổi học phải lớn hơn giờ bắt đầu buổi học.',
      );
    }

    const qrTtlMinutes = input.qrTtlMinutes ?? 15;
    const qrTokenSecret = generateQrTokenSecret();
    const qrExpiresAt = new Date(Date.now() + qrTtlMinutes * 60_000).toISOString();

    const created = await this.phase2Store.createAttendanceSession({
      classId: cls.id,
      sessionTitle: input.sessionTitle,
      sessionDate,
      startTime,
      endTime,
      roomLocation: cls.roomLocation ?? null,
      qrTokenSecret,
      qrExpiresAt,
      createdBy: auth.userId,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'ATTENDANCE_SESSION',
      targetId: created.id,
      targetLabel: `Tạo buổi điểm danh QR '${created.sessionTitle}' cho lớp ${cls.code}`,
      changesDiff: {
        summary: `Khởi tạo buổi điểm danh mã QR động (hiệu lực ${qrTtlMinutes} phút) cho lớp '${cls.code}'.`,
        after: {
          sessionId: created.id,
          classId: cls.id,
          classCode: cls.code,
          sessionTitle: created.sessionTitle,
          sessionDate: created.sessionDate,
          qrExpiresAt: created.qrExpiresAt,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapAttendanceSessionDto(created, cls);
  }

  public async refreshAttendanceSessionQr(
    sessionId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<AttendanceSessionDto> {
    const session = this.phase2Store.findAttendanceSessionById(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy buổi điểm danh yêu cầu.');
    }

    const cls = this.requireClass(session.classId);
    await this.assertCanManageClassAttendance(cls, auth, scope, 'Làm mới mã QR điểm danh');

    const parsed = RefreshAttendanceQrSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số gia hạn mã QR không hợp lệ.',
      );
    }

    const qrTtlMinutes = parsed.data.qrTtlMinutes ?? 15;
    const nextSecret = generateQrTokenSecret();
    const nextExpiresAt = new Date(Date.now() + qrTtlMinutes * 60_000).toISOString();

    const updated = await this.phase2Store.refreshAttendanceSessionQr(session.id, {
      qrTokenSecret: nextSecret,
      qrExpiresAt: nextExpiresAt,
    });
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy buổi điểm danh yêu cầu.');
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'UPDATE',
      targetType: 'ATTENDANCE_SESSION_QR',
      targetId: updated.id,
      targetLabel: `Xoay mới mã QR động buổi '${updated.sessionTitle}' (${cls.code})`,
      changesDiff: {
        summary: `Xoay khóa bí mật HMAC-SHA256 và gia hạn mã QR thêm ${qrTtlMinutes} phút, vô hiệu hóa mã QR cũ.`,
        before: { qrExpiresAt: session.qrExpiresAt },
        after: { qrExpiresAt: updated.qrExpiresAt },
      },
      outcome: 'SUCCESS',
    });

    return this.mapAttendanceSessionDto(updated, cls);
  }

  public async qrCheckinAttendance(
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<QrCheckinResponseDto> {
    if (
      !rawBody ||
      typeof rawBody !== 'object' ||
      typeof (rawBody as Record<string, unknown>).qrToken !== 'string' ||
      !(rawBody as { qrToken: string }).qrToken.trim()
    ) {
      const schemaCheck = QrCheckinSchema.safeParse(rawBody ?? {});
      throw new AppException(
        'VALIDATION_ERROR',
        schemaCheck.success
          ? 'Vui lòng quét hoặc nhập mã QR điểm danh.'
          : (schemaCheck.error.issues[0]?.message ?? 'Vui lòng quét hoặc nhập mã QR điểm danh.'),
      );
    }

    const qrToken = (rawBody as { qrToken: string }).qrToken.trim();
    const parsedSchema = QrCheckinSchema.safeParse({ qrToken });
    if (!parsedSchema.success) {
      throw new AppException('ATTENDANCE_QR_INVALID');
    }

    // Bước 1: Giải mã cấu trúc vbsqr.<payload>.<hmac> để lấy sessionId
    const unverified = parseQrTokenUnverified(qrToken);
    if (!unverified) {
      throw new AppException('ATTENDANCE_QR_INVALID');
    }

    // Bước 2: Đối chiếu buổi điểm danh thực tế và khóa bí mật phiên hiện hành
    const session = this.phase2Store.findAttendanceSessionById(unverified.payload.sessionId);
    if (!session || session.classId !== unverified.payload.classId) {
      throw new AppException('ATTENDANCE_QR_INVALID');
    }

    const verified = verifyAttendanceQrToken({
      qrToken,
      qrTokenSecret: session.qrTokenSecret,
      sessionExpiresAt: session.qrExpiresAt,
    });

    if (!verified.valid) {
      if (verified.reason === 'EXPIRED') {
        throw new AppException('ATTENDANCE_QR_EXPIRED');
      }
      throw new AppException(
        'ATTENDANCE_QR_INVALID',
        'Mã QR điểm danh không hợp lệ hoặc đã bị vô hiệu hóa khi giảng viên xoay mã QR mới.',
      );
    }

    // Bước 3: Kiểm tra lớp học & trạng thái ghi danh ACTIVE của học viên
    const cls = this.requireClass(session.classId);
    const enrollment = this.sprint2Store.getEnrollmentByClassAndLearner(cls.id, auth.userId);
    if (!enrollment || enrollment.status !== 'ACTIVE') {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        `Bạn chưa có hồ sơ ghi danh đang học (ACTIVE) tại lớp '${cls.code}' nên không thể điểm danh QR buổi học này.`,
      );
    }

    // Bước 4: Ghi nhận điểm danh PRESENT với checkinMethod = 'QR'
    const checkedAt = new Date().toISOString();
    const saved = await this.phase2Store.upsertAttendanceRecord({
      sessionId: session.id,
      enrollmentId: enrollment.id,
      status: 'PRESENT',
      checkinMethod: 'QR',
      checkedAt,
      note: 'Điểm danh thành công bằng mã QR động VBS.',
      updatedBy: null,
    });
    await this.gamification.attendanceSaved(saved, session.sessionTitle);

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'ATTENDANCE_QR_CHECKIN',
      targetId: saved.id,
      targetLabel: `Học viên '${auth.fullName}' điểm danh QR buổi '${session.sessionTitle}' (${cls.code})`,
      changesDiff: {
        summary: `Điểm danh QR hợp lệ cho lớp '${cls.code}'.`,
        after: {
          sessionId: session.id,
          classId: cls.id,
          enrollmentId: enrollment.id,
          status: saved.status,
          checkinMethod: saved.checkinMethod,
          checkedAt: saved.checkedAt,
        },
      },
      outcome: 'SUCCESS',
    });

    const baseRecordDto = this.mapAttendanceRecordDto(saved);
    const attendancePct = this.computeEnrollmentAttendancePct(cls.id, enrollment.id);

    return {
      ...baseRecordDto,
      classId: cls.id,
      classCode: cls.code,
      className: cls.name,
      sessionTitle: session.sessionTitle,
      sessionDate: session.sessionDate,
      attendancePct,
    };
  }

  public async updateAttendanceSessionRecords(
    sessionId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<AttendanceSessionDto> {
    const session = this.phase2Store.findAttendanceSessionById(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy buổi điểm danh cần cập nhật.');
    }

    const cls = this.requireClass(session.classId);
    await this.assertCanManageClassAttendance(
      cls,
      auth,
      scope,
      'Cập nhật điểm danh thủ công',
    );

    const parsed = BulkUpdateAttendanceRecordsSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Danh sách cập nhật điểm danh không hợp lệ.',
      );
    }

    // Không cấp XP cho trạng thái tạm nếu cùng một lượt lưu vừa báo có mặt vừa báo vắng.
    const seenEnrollments = new Set<string>();
    for (const item of parsed.data.records) {
      if (seenEnrollments.has(item.enrollmentId)) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Mỗi học viên chỉ được có một trạng thái điểm danh trong một lần cập nhật.',
        );
      }
      seenEnrollments.add(item.enrollmentId);
      const enrollment = this.sprint2Store.getEnrollmentById(item.enrollmentId);
      if (!enrollment || enrollment.classId !== cls.id) {
        throw new AppException(
          'VALIDATION_ERROR',
          `Mã ghi danh '${item.enrollmentId}' không thuộc lớp học '${cls.code}'.`,
        );
      }
    }

    const checkedAt = new Date().toISOString();
    const summaryCounts: Record<AttendanceStatus, number> = {
      PRESENT: 0,
      LATE: 0,
      ABSENT: 0,
      EXCUSED: 0,
    };

    for (const item of parsed.data.records) {
      summaryCounts[item.status] += 1;
      const saved = await this.phase2Store.upsertAttendanceRecord({
        sessionId: session.id,
        enrollmentId: item.enrollmentId,
        status: item.status,
        checkinMethod: 'MANUAL',
        checkedAt,
        note: item.note ?? null,
        updatedBy: auth.userId,
      });
      await this.gamification.attendanceSaved(saved, session.sessionTitle);
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'GRADING',
      action: 'UPDATE',
      targetType: 'ATTENDANCE_RECORD',
      targetId: session.id,
      targetLabel: `Cập nhật điểm danh thủ công (${parsed.data.records.length} học viên) buổi '${session.sessionTitle}' — Lớp ${cls.code}`,
      changesDiff: {
        summary: `Cập nhật thủ công ${parsed.data.records.length} bản ghi điểm danh tại lớp '${cls.code}'.`,
        after: {
          sessionId: session.id,
          classId: cls.id,
          updatedCount: parsed.data.records.length,
          breakdown: summaryCounts,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapAttendanceSessionDto(session, cls);
  }

  // ===========================================================================
  // 2. DIỄN ĐÀN THẢO LUẬN & HỎI ĐÁP LỚP HỌC (FR-LRN-06)
  // ===========================================================================

  public async listClassDiscussions(
    classId: string,
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<PaginatedResult<DiscussionThreadDto>> {
    const cls = this.requireClass(classId);
    await this.assertCanAccessClassDiscussion(cls, auth, scope, 'Xem danh sách');

    const parsed = ListClassDiscussionsQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số lọc chủ đề thảo luận không hợp lệ.',
      );
    }

    const q = parsed.data;
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;

    let mapped = this.phase2Store
      .listDiscussionThreadsByClass(cls.id)
      .map((thread) => this.mapDiscussionThreadDto(thread, cls, auth.userId));

    if (q.lessonId) {
      mapped = mapped.filter((t) => t.lessonId === q.lessonId);
    }
    if (q.tag) {
      const targetTag = q.tag.toLowerCase();
      mapped = mapped.filter((t) => t.tags.some((tag) => tag.toLowerCase() === targetTag));
    }
    if (q.pinnedOnly) {
      mapped = mapped.filter((t) => t.isPinned);
    }
    if (q.unansweredOnly) {
      mapped = mapped.filter((t) => !t.hasInstructorAnswer);
    }
    if (q.search) {
      mapped = mapped.filter((t) =>
        matchesSearch(
          [
            t.title,
            t.body,
            t.authorFullName,
            t.lessonTitle,
            ...t.tags,
            ...(t.replies ?? []).map((r) => r.body),
          ],
          q.search!,
        ),
      );
    }

    mapped.sort((a, b) => {
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    const totalItems = mapped.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;
    const pageItems = mapped.slice(start, start + limit);

    return paginated(pageItems, {
      page,
      limit,
      totalItems,
      totalPages,
    });
  }

  public async createClassDiscussion(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<DiscussionThreadDto> {
    const cls = this.requireClass(classId);
    await this.assertCanAccessClassDiscussion(cls, auth, scope, 'Tạo chủ đề');

    const parsed = CreateDiscussionThreadSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Nội dung chủ đề thảo luận không hợp lệ.',
      );
    }

    const input = parsed.data;
    if (input.lessonId) {
      const lesson = this.findLessonInCourse(cls.courseId, input.lessonId);
      if (!lesson) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          'Bài giảng đính kèm không tồn tại trong đề cương khóa học của lớp này.',
        );
      }
    }

    const cleanTags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim().replace(/^#+/, '')).filter(Boolean)),
    );

    const created = await this.phase2Store.createDiscussionThread({
      classId: cls.id,
      lessonId: input.lessonId ?? null,
      authorId: auth.userId,
      title: input.title,
      body: input.body,
      tags: cleanTags,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'DISCUSSION_THREAD',
      targetId: created.id,
      targetLabel: `Tạo chủ đề thảo luận '${created.title}' tại lớp ${cls.code}`,
      changesDiff: {
        summary: `Đăng câu hỏi / chủ đề thảo luận mới tại lớp '${cls.code}'.`,
        after: {
          threadId: created.id,
          classId: cls.id,
          lessonId: created.lessonId,
          title: created.title,
          tags: created.tags,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapDiscussionThreadDto(created, cls, auth.userId);
  }

  public async replyDiscussion(
    threadId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<DiscussionReplyDto> {
    const thread = this.phase2Store.findDiscussionThreadById(threadId);
    if (!thread) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chủ đề thảo luận yêu cầu.');
    }

    const cls = this.requireClass(thread.classId);
    await this.assertCanAccessClassDiscussion(cls, auth, scope, 'Phản hồi');

    const parsed = CreateDiscussionReplySchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Nội dung phản hồi thảo luận không hợp lệ.',
      );
    }

    // Tự động gắn cờ isInstructorAnswer = true nếu người trả lời là GV phụ trách lớp hoặc CBQL / AD
    const isInstructorAnswer =
      cls.instructorId === auth.userId ||
      auth.activeRole === 'CBQL' ||
      auth.activeRole === 'AD';

    const reply = await this.phase2Store.createDiscussionReply({
      threadId: thread.id,
      authorId: auth.userId,
      isInstructorAnswer,
      body: parsed.data.body,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'DISCUSSION_REPLY',
      targetId: reply.id,
      targetLabel: `Phản hồi chủ đề thảo luận '${thread.title}' (${cls.code})`,
      changesDiff: {
        summary: isInstructorAnswer
          ? `Giảng viên / Cán bộ quản lý giải đáp chuyên môn tại lớp '${cls.code}'.`
          : `Học viên gửi phản hồi trao đổi tại lớp '${cls.code}'.`,
        after: {
          replyId: reply.id,
          threadId: thread.id,
          classId: cls.id,
          isInstructorAnswer,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapDiscussionReplyDto(reply, cls);
  }

  public async togglePinDiscussion(
    threadId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<DiscussionThreadDto> {
    const thread = this.phase2Store.findDiscussionThreadById(threadId);
    if (!thread) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chủ đề thảo luận cần ghim.');
    }

    const cls = this.requireClass(thread.classId);
    await this.assertCanPinDiscussion(cls, auth, scope);

    const parsed = TogglePinDiscussionSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu ghim chủ đề thảo luận không hợp lệ.',
      );
    }

    const nextPinned =
      parsed.data.isPinned !== undefined ? parsed.data.isPinned : !thread.isPinned;

    const updated = await this.phase2Store.togglePinDiscussionThread(thread.id, nextPinned);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chủ đề thảo luận cần ghim.');
    }
    if (updated.isPinned && updated.authorId !== auth.userId) {
      await this.gamification.achievementSaved(updated.authorId, 'FORUM_CONTRIBUTOR');
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'UPDATE',
      targetType: 'DISCUSSION_THREAD_PIN',
      targetId: updated.id,
      targetLabel: `${nextPinned ? 'Ghim' : 'Bỏ ghim'} chủ đề '${updated.title}' (${cls.code})`,
      changesDiff: {
        summary: `${nextPinned ? 'Ghim' : 'Bỏ ghim'} chủ đề thảo luận tại lớp '${cls.code}'.`,
        before: { isPinned: thread.isPinned },
        after: { isPinned: updated.isPinned },
      },
      outcome: 'SUCCESS',
    });

    return this.mapDiscussionThreadDto(updated, cls, auth.userId);
  }

  public async likeDiscussion(
    threadId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<DiscussionThreadDto> {
    const thread = this.phase2Store.findDiscussionThreadById(threadId);
    if (!thread) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chủ đề thảo luận yêu cầu.');
    }

    const cls = this.requireClass(thread.classId);
    await this.assertCanAccessClassDiscussion(cls, auth, scope, 'Tương tác thích');

    const toggled = await this.phase2Store.toggleLikeDiscussionThread(thread.id, auth.userId);
    if (!toggled) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chủ đề thảo luận yêu cầu.');
    }
    return this.mapDiscussionThreadDto(toggled.thread, cls, auth.userId);
  }

  // ===========================================================================
  // 3. KHẢO SÁT ẨN DANH SAU ĐÀO TẠO — ZERO-IDENTITY-LEAK (FR-LRN-06)
  // ===========================================================================

  private buildFeedbackSummaryDto(
    cls: StoredClassRecord,
    surveys: StoredCourseFeedbackSurveyRecord[],
    viewerUserId: string,
  ): FeedbackSurveySummaryDto {
    const course = this.sprint2Store.getCourseById(cls.courseId);
    const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
    const totalEligibleLearners = counts.active + counts.completed;
    const totalResponses = surveys.length;
    const responseRatePct =
      totalEligibleLearners > 0
        ? Math.min(100, round2((totalResponses / totalEligibleLearners) * 100))
        : 0;

    let sumCourseStars = 0;
    let sumInstructorStars = 0;
    const starBuckets: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const relevanceBreakdown: Record<FeedbackRelevanceLevel, number> = {
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
    };

    for (const s of surveys) {
      sumCourseStars += s.ratingStars;
      sumInstructorStars += s.instructorRating;
      if (starBuckets[s.ratingStars] !== undefined) {
        starBuckets[s.ratingStars] += 1;
      }
      if (relevanceBreakdown[s.relevanceLevel] !== undefined) {
        relevanceBreakdown[s.relevanceLevel] += 1;
      }
    }

    const avgRatingStars = totalResponses > 0 ? round2(sumCourseStars / totalResponses) : 0;
    const avgInstructorRating =
      totalResponses > 0 ? round2(sumInstructorStars / totalResponses) : 0;

    const starDistribution: FeedbackStarDistributionItemDto[] = [5, 4, 3, 2, 1].map((stars) => {
      const count = starBuckets[stars] ?? 0;
      const percentage = totalResponses > 0 ? round2((count / totalResponses) * 100) : 0;
      return {
        stars,
        count,
        percentage,
      };
    });

    // Nhận xét ẩn danh tuyệt đối — TUYỆT ĐỐI KHÔNG chứa learnerId, enrollmentId, enrollmentHash hay tên học viên
    const anonymousComments: AnonymousFeedbackCommentDto[] = surveys
      .filter((s) => typeof s.comment === 'string' && s.comment.trim().length > 0)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((s) => ({
        id: s.id,
        ratingStars: s.ratingStars,
        relevanceLevel: s.relevanceLevel,
        instructorRating: s.instructorRating,
        comment: s.comment!.trim(),
        createdAt: s.createdAt,
      }));

    // Đối chiếu trạng thái đã gửi của người dùng hiện tại qua băm một chiều SHA-256 / HMAC-SHA256
    let hasCurrentUserSubmitted = false;
    const viewerEnrollment = this.sprint2Store.getEnrollmentByClassAndLearner(
      cls.id,
      viewerUserId,
    );
    if (viewerEnrollment) {
      const candidateHashes = [
        ...computeCandidateEnrollmentHashes(viewerEnrollment.id, cls.id),
        this.phase2Store.computeFeedbackEnrollmentHash(viewerEnrollment.id),
      ];
      const existingHashes = new Set(surveys.map((s) => s.enrollmentHash));
      hasCurrentUserSubmitted = candidateHashes.some((h) => existingHashes.has(h));
    }

    return {
      classId: cls.id,
      classCode: cls.code,
      className: cls.name,
      courseTitle: course?.title ?? null,
      totalResponses,
      totalEligibleLearners,
      responseRatePct,
      avgRatingStars,
      avgInstructorRating,
      starDistribution,
      relevanceBreakdown,
      anonymousComments,
      hasCurrentUserSubmitted,
    };
  }

  public async getClassFeedbackSummary(
    classId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<FeedbackSurveySummaryDto> {
    const cls = this.requireClass(classId);
    await this.assertCanViewFeedbackSummary(cls, auth, scope);

    const surveys = this.phase2Store.listFeedbackSurveysByClass(cls.id);
    return this.buildFeedbackSummaryDto(cls, surveys, auth.userId);
  }

  public async submitClassFeedbackSurvey(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<FeedbackSurveySummaryDto> {
    const cls = this.requireClass(classId);

    const enrollment = this.getLearnerActiveOrCompletedEnrollment(cls.id, auth.userId);
    if (!enrollment) {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        `Chỉ học viên đang học (ACTIVE) hoặc đã hoàn thành (COMPLETED) lớp '${cls.code}' mới được gửi khảo sát đánh giá sau đào tạo.`,
      );
    }

    const parsed = SubmitFeedbackSurveySchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu phiếu khảo sát đánh giá không hợp lệ.',
      );
    }

    const candidateHashes = [
      ...computeCandidateEnrollmentHashes(enrollment.id, cls.id),
      this.phase2Store.computeFeedbackEnrollmentHash(enrollment.id),
    ];
    for (const candidateHash of candidateHashes) {
      if (this.phase2Store.hasFeedbackSurveyByHash(candidateHash)) {
        throw new AppException('SURVEY_ALREADY_SUBMITTED');
      }
    }

    // Lưu phiếu khảo sát ẩn danh chỉ chứa băm một chiều HMAC-SHA256, 0 gắn learnerId / enrollmentId
    const enrollmentHash = computeAnonymousEnrollmentHash(enrollment.id, cls.id);
    await this.phase2Store.createFeedbackSurvey({
      classId: cls.id,
      enrollmentHash,
      ratingStars: parsed.data.ratingStars,
      instructorRating: parsed.data.instructorRating,
      relevanceLevel: parsed.data.relevanceLevel,
      comment: parsed.data.comment ?? null,
    });

    const surveys = this.phase2Store.listFeedbackSurveysByClass(cls.id);
    return this.buildFeedbackSummaryDto(cls, surveys, auth.userId);
  }
}
