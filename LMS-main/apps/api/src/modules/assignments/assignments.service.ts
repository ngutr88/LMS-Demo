import { Injectable } from '@nestjs/common';
import * as path from 'path';
import {
  ASSIGNMENT_MAX_FILE_SIZE_MB,
  ASSIGNMENT_DEFAULT_ALLOWED_EXTENSIONS,
  AssignmentAttachmentDto,
  AssignmentDto,
  AssignmentSubmissionDto,
  AssignmentSummaryDto,
  AssignmentUploadUrlResponseDto,
  generateUuidV7,
  isUuidV7,
  GradeAssignmentSchema,
  ListAssignmentsQuerySchema,
  ListAssignmentSubmissionsQuerySchema,
  RequestAssignmentUploadUrlSchema,
  SaveAssignmentDraftSchema,
  type SaveAssignmentDraftDto,
  SubmitAssignmentSchema,
} from '@lms/shared-types';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, PaginatedResult } from '../../common/request-context.util';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import {
  MinioStorageService,
  PRESIGNED_UPLOAD_TTL_SECONDS,
} from '../content/minio-storage.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import { StoredClassEnrollmentRecord, StoredClassRecord } from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import {
  StoredAssignmentAttachment,
  StoredAssignmentRecord,
  StoredAssignmentSubmissionRecord,
} from '../../storage/sprint3-seed-data';
import { Sprint3StoreService } from '../../storage/sprint3-store.service';

const BASE_ALLOWED_ASSIGNMENT_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.doc',
  '.xlsx',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]);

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
  for (const h of haystacks) {
    if (!h) continue;
    if (h.toLowerCase().includes(qLower) || normalizeVietnameseSearch(h).includes(qNorm)) {
      return true;
    }
  }
  return false;
}

function sanitizeFileName(rawName: string): string {
  const baseName = path.basename(rawName.replace(/\\/g, '/'));
  const safeName = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return safeName || 'attachment.bin';
}

function extractExtension(filename: string): string {
  const base = path.posix.basename(filename.trim().toLowerCase().replace(/\\/g, '/'));
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx);
}

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly sprint3Store: Sprint3StoreService,
    private readonly minioStorage: MinioStorageService,
    private readonly auditLogService: AuditLogService,
  ) {}

  // =========================================================================
  // HELPERS: CLASS RESOLUTION, DATA SCOPE & ANTI-IDOR
  // =========================================================================

  private assignmentClasses(assignment: StoredAssignmentRecord): StoredClassRecord[] {
    if (assignment.classId) {
      const cls = this.sprint2Store.getClassById(assignment.classId);
      return cls?.courseId === assignment.courseId ? [cls] : [];
    }
    return this.sprint2Store.getClassesByCourseId(assignment.courseId);
  }

  private submissionClass(assignment: StoredAssignmentRecord, submission: StoredAssignmentSubmissionRecord) {
    const enrollment = this.sprint2Store.getEnrollmentById(submission.enrollmentId);
    if (!enrollment || enrollment.learnerId !== submission.learnerId) return undefined;
    const cls = this.sprint2Store.getClassById(enrollment.classId);
    return cls?.courseId === assignment.courseId && (!assignment.classId || cls.id === assignment.classId)
      ? cls
      : undefined;
  }

  private resolveLessonTitle(courseId: string, lessonId: string | null): string | null {
    if (!lessonId) return null;
    const chapters = this.sprint2Store.getCourseChaptersWithLessons(courseId);
    for (const ch of chapters) {
      for (const les of ch.lessons) {
        if (les.id === lessonId) {
          return les.title;
        }
      }
    }
    return null;
  }

  private resolveLearnerEnrollment(
    assignment: StoredAssignmentRecord,
    learnerId: string,
    explicitEnrollmentId?: string,
  ): StoredClassEnrollmentRecord | undefined {
    const matchesAssignment = (enrollment: StoredClassEnrollmentRecord) =>
      enrollment.learnerId === learnerId &&
      (!assignment.classId || assignment.classId === enrollment.classId) &&
      this.sprint2Store.getClassById(enrollment.classId)?.courseId === assignment.courseId;
    if (explicitEnrollmentId) {
      const byId = this.sprint2Store.getEnrollmentById(explicitEnrollmentId);
      return byId && matchesAssignment(byId) ? byId : undefined;
    }

    if (assignment.classId) {
      return this.sprint2Store.getEnrollmentByClassAndLearner(assignment.classId, learnerId);
    }

    const enrollments = this.sprint2Store.listEnrollmentsByLearner(learnerId);
    return enrollments.find((enr) =>
      (enr.status === 'ACTIVE' || enr.status === 'COMPLETED') && matchesAssignment(enr),
    );
  }

  private requireActiveLearnerEnrollment(
    assignment: StoredAssignmentRecord,
    learnerId: string,
    explicitEnrollmentId?: string,
  ): StoredClassEnrollmentRecord {
    const enrollment = this.resolveLearnerEnrollment(assignment, learnerId, explicitEnrollmentId);
    if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        'Bạn chưa được kích hoạt ghi danh (ACTIVE) trong lớp học của bài tự luận này.',
        {
          assignmentId: assignment.id,
          classId: assignment.classId,
          enrollmentStatus: enrollment?.status ?? null,
        },
      );
    }
    return enrollment;
  }

  private canManageAssignmentClass(
    cls: StoredClassRecord | undefined,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (scope.dataScope === 'A') return true;
    if (!cls) return false;

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '';

    if (scope.dataScope === 'T') {
      return scope.canAccessOrg(cls.hostOrgId, hostOrgPath);
    }

    if (scope.dataScope === 'O') {
      if (auth.activeRole === 'GV') {
        return cls.instructorId === auth.userId;
      }
      return cls.instructorId === auth.userId || cls.hostOrgId === scope.actorScopeOrgId;
    }

    return false;
  }

  private async assertCanManageAssignment(
    assignment: StoredAssignmentRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext | null,
    actionLabel: string,
    submission?: StoredAssignmentSubmissionRecord,
  ): Promise<StoredClassRecord | undefined> {
    const classes = this.assignmentClasses(assignment);
    const cls = submission
      ? this.submissionClass(assignment, submission)
      : classes.find((candidate) => this.canManageAssignmentClass(candidate, auth, scope)) ?? classes[0];

    if (scope.dataScope === 'A') {
      return cls;
    }

    if (!cls) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Không xác định được lớp học thuộc phạm vi quản lý cho bài tự luận này.',
      );
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '/UNKNOWN/';

    if (scope.dataScope === 'T') {
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `${actionLabel} bài tự luận '${assignment.title}' thuộc lớp ${cls.code} (${hostOrgPath})`,
      );
      return cls;
    }

    if (scope.dataScope === 'O') {
      const allowed =
        auth.activeRole === 'GV'
          ? cls.instructorId === auth.userId
          : cls.instructorId === auth.userId || cls.hostOrgId === scope.actorScopeOrgId;

      if (allowed) {
        return cls;
      }

      if (actor) {
        await this.auditLogService.append({
          ...actor,
          category: 'RBAC',
          action: 'ACCESS_DENIED',
          targetType: 'ASSIGNMENT_CLASS_SCOPE',
          targetId: assignment.id,
          targetLabel: `${actionLabel} bài tự luận '${assignment.title}' thuộc lớp ${cls.code} ngoài phạm vi giảng viên phụ trách`,
          changesDiff: {
            summary: 'Chặn lỗ hổng IDOR: Giảng viên chỉ được phép chấm/xem bài lớp mình phụ trách.',
            after: {
              activeRole: auth.activeRole,
              actorId: auth.userId,
              classId: cls.id,
              classCode: cls.code,
              classInstructorId: cls.instructorId,
            },
          },
          outcome: 'FAILURE',
        });
      }

      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn chỉ được phép ${actionLabel.toLowerCase()} đối với các lớp học do mình trực tiếp phụ trách (lớp '${cls.code}' không thuộc phân công của bạn).`,
        {
          classId: cls.id,
          classCode: cls.code,
        },
      );
    }

    throw new AppException(
      'DATA_SCOPE_FORBIDDEN',
      `Vai trò '${auth.activeRole}' không có quyền ${actionLabel.toLowerCase()} bài tự luận.`,
    );
  }

  private getAllowedExtensionsSet(assignment: StoredAssignmentRecord): Set<string> {
    const allowed = new Set<string>();
    const configured = assignment.allowedExtensions?.length
      ? assignment.allowedExtensions
      : ASSIGNMENT_DEFAULT_ALLOWED_EXTENSIONS;
    for (const rawExt of configured) {
      const cleaned = rawExt.trim().toLowerCase();
      const extension = cleaned.startsWith('.') ? cleaned : `.${cleaned}`;
      if (BASE_ALLOWED_ASSIGNMENT_EXTENSIONS.has(extension)) allowed.add(extension);
    }
    return allowed;
  }

  private getMaxFileSizeBytes(assignment: StoredAssignmentRecord): number {
    const mb = Math.min(
      assignment.maxFileSizeMb > 0 ? assignment.maxFileSizeMb : ASSIGNMENT_MAX_FILE_SIZE_MB,
      ASSIGNMENT_MAX_FILE_SIZE_MB,
    );
    return mb * 1024 * 1024;
  }

  private validateAttachmentFile(
    assignment: StoredAssignmentRecord,
    fileName: string,
    fileSizeBytes: number,
  ): void {
    const maxBytes = this.getMaxFileSizeBytes(assignment);
    if (fileSizeBytes > maxBytes) {
      throw new AppException(
        'ASSIGNMENT_FILE_TOO_LARGE',
        `Dung lượng tệp '${fileName}' (${fileSizeBytes} bytes) vượt quá giới hạn tối đa ${Math.round(
          maxBytes / (1024 * 1024),
        )}MB cho phép của bài tự luận.`,
        {
          fileName,
          fileSizeBytes,
          maxBytes,
        },
      );
    }

    // Chặn tuyệt đối tệp thực thi & double-extension nguy hiểm theo ATTT Cấp độ 2
    this.minioStorage.assertSafeExtension(fileName);

    const ext = extractExtension(fileName);
    const allowedSet = this.getAllowedExtensionsSet(assignment);
    if (!ext || !allowedSet.has(ext)) {
      throw new AppException(
        'MATERIAL_UNSAFE_EXTENSION',
        `Định dạng tệp '${ext || fileName}' không nằm trong danh sách phần mở rộng được phép tải lên (${Array.from(allowedSet).join(', ')}).`,
        {
          fileName,
          extension: ext,
          allowedExtensions: Array.from(allowedSet),
        },
      );
    }
  }

  // =========================================================================
  // MAPPERS
  // =========================================================================

  private assertEditable(submission?: StoredAssignmentSubmissionRecord): void {
    if (submission?.status === 'GRADED') {
      throw new AppException('ASSIGNMENT_ALREADY_GRADED');
    }
    if (submission?.status === 'SUBMITTED') {
      throw new AppException('RESOURCE_CONFLICT', 'Bài đã nộp và đang chờ giảng viên chấm điểm.');
    }
  }

  private prepareAttachments(
    assignment: StoredAssignmentRecord,
    learnerId: string,
    inputs: SaveAssignmentDraftDto['attachments'],
    existing?: StoredAssignmentSubmissionRecord,
  ): StoredAssignmentAttachment[] | undefined {
    return inputs?.map((input) => {
      const saved = existing?.attachments.find((file) => file.objectKey === input.storageKey);
      if (saved) return saved;

      this.validateAttachmentFile(assignment, input.fileName, input.fileSizeBytes);
      const fileId = path.posix.basename(input.storageKey).slice(0, 36);
      const suffix = `${assignment.id}/${learnerId}/${fileId}-${sanitizeFileName(input.fileName)}`;
      if (!isUuidV7(fileId) || ![`submissions/v2/${suffix}`, `submissions/${suffix}`].includes(input.storageKey)) {
        throw new AppException('VALIDATION_ERROR', 'Đường dẫn tệp không hợp lệ cho bài làm này.');
      }
      return {
        id: fileId,
        objectKey: input.storageKey,
        fileName: input.fileName,
        sizeBytes: input.fileSizeBytes,
        mimeType: input.mimeType,
        uploadedAt: new Date().toISOString(),
      };
    });
  }

  private resolveContent(
    input: SaveAssignmentDraftDto,
    existing?: StoredAssignmentSubmissionRecord,
  ) {
    if (input.contentHtml !== undefined) return input.contentHtml ?? '';
    if (input.answersHtml !== undefined) return Object.values(input.answersHtml).join('\n');
    return existing?.contentHtml ?? '';
  }

  private mapAttachmentDto(att: StoredAssignmentAttachment): AssignmentAttachmentDto {
    const readPresigned = this.minioStorage.generatePresignedReadUrl(att.objectKey);
    return {
      id: att.id,
      storageKey: att.objectKey,
      fileName: att.fileName,
      mimeType: att.mimeType,
      fileSizeBytes: att.sizeBytes,
      downloadUrl: readPresigned.url,
      uploadedAt: att.uploadedAt,
    };
  }

  private mapSubmissionDto(
    record: StoredAssignmentSubmissionRecord,
    assignment?: StoredAssignmentRecord,
    cls?: StoredClassRecord,
  ): AssignmentSubmissionDto {
    const learner = this.lmsStore.findUserRecordById(record.learnerId);
    const learnerOrg = learner ? this.lmsStore.getOrganizationById(learner.orgId) : undefined;
    const grader = record.gradedBy ? this.lmsStore.findUserRecordById(record.gradedBy) : undefined;

    return {
      id: record.id,
      assignmentId: record.assignmentId,
      assignmentTitle: assignment?.title,
      classId: cls?.id ?? assignment?.classId ?? undefined,
      classCode: cls?.code,
      className: cls?.name,
      enrollmentId: record.enrollmentId,
      learnerId: record.learnerId,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      learnerOrgName: learnerOrg?.name ?? null,
      answersHtml: { ...record.answersHtml },
      contentHtml: record.contentHtml,
      attachments: record.attachments.map((att) => this.mapAttachmentDto(att)),
      status: record.status,
      lastAutosavedAt: record.updatedAt,
      submittedAt: record.submittedAt,
      score: record.score,
      maxScore: assignment?.maxScore,
      teacherFeedback: record.feedback,
      gradedBy: record.gradedBy,
      gradedByName: grader?.fullName ?? null,
      gradedAt: record.gradedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private visibleSubmissions(
    assignment: StoredAssignmentRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    status?: StoredAssignmentSubmissionRecord['status'],
  ) {
    return this.sprint3Store.listSubmissionsByAssignment(assignment.id, status)
      .filter((sub) => this.canManageAssignmentClass(this.submissionClass(assignment, sub), auth, scope));
  }

  private computeSubmissionStats(
    submissions: StoredAssignmentSubmissionRecord[],
    classes: StoredClassRecord[],
  ) {
    const totalEnrolled = classes.reduce((total, cls) => {
      const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
      return total + counts.active + counts.completed;
    }, 0);
    const pendingGradeCount = submissions.filter((s) => s.status === 'SUBMITTED').length;
    const gradedCount = submissions.filter((s) => s.status === 'GRADED').length;
    const submittedCount = submissions.filter(
      (s) => s.status === 'SUBMITTED' || s.status === 'GRADED' || s.status === 'RETURNED',
    ).length;

    return {
      totalEnrolled,
      submittedCount,
      gradedCount,
      pendingGradeCount,
    };
  }

  private mapAssignmentSummary(
    assignment: StoredAssignmentRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): AssignmentSummaryDto {
    const managedClasses = this.assignmentClasses(assignment)
      .filter((item) => this.canManageAssignmentClass(item, auth, scope));
    const enrollment = scope.dataScope === 'S' ? this.resolveLearnerEnrollment(assignment, auth.userId) : undefined;
    const cls = enrollment ? this.sprint2Store.getClassById(enrollment.classId)
      : managedClasses.length === 1 ? managedClasses[0] : undefined;
    const course = this.sprint2Store.getCourseById(assignment.courseId);
    const lessonTitle = this.resolveLessonTitle(assignment.courseId, assignment.lessonId);

    const base: AssignmentSummaryDto = {
      id: assignment.id,
      classId: assignment.classId ?? cls?.id ?? '',
      classCode: cls?.code,
      className: cls?.name,
      courseId: assignment.courseId,
      courseTitle: course?.title,
      lessonId: assignment.lessonId,
      lessonTitle,
      title: assignment.title,
      descriptionHtml: assignment.instructions,
      dueAt: assignment.dueAt,
      maxScore: assignment.maxScore,
      maxFileSizeMb: assignment.maxFileSizeMb,
      allowedExtensions: [...this.getAllowedExtensionsSet(assignment)],
      questionCount: 1,
    };

    if (scope.dataScope === 'S') {
      const mySub = this.sprint3Store.getSubmissionByAssignmentAndLearner(
        assignment.id,
        auth.userId,
      );
      base.mySubmission = mySub
        ? {
            id: mySub.id,
            status: mySub.status,
            score: mySub.score,
            submittedAt: mySub.submittedAt,
            gradedAt: mySub.gradedAt,
            lastAutosavedAt: mySub.updatedAt,
          }
        : null;
    } else {
      base.submissionStats = this.computeSubmissionStats(this.visibleSubmissions(assignment, auth, scope), managedClasses);
    }

    return base;
  }

  private mapAssignmentDetail(
    assignment: StoredAssignmentRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): AssignmentDto {
    const summary = this.mapAssignmentSummary(assignment, auth, scope);
    const { mySubmission: _ignoredSummarySub, ...rest } = summary;

    const mySubRecord =
      scope.dataScope === 'S'
        ? this.sprint3Store.getSubmissionByAssignmentAndLearner(assignment.id, auth.userId)
        : undefined;

    return {
      ...rest,
      instructionsHtml: assignment.instructions,
      questions: [
        {
          id: 'q1',
          order: 1,
          promptHtml: assignment.instructions,
          maxPoints: assignment.maxScore,
          rubricHint: `Điểm đạt tối thiểu: ${assignment.passingScore}/${assignment.maxScore}`,
        },
      ],
      mySubmission:
        scope.dataScope === 'S'
          ? mySubRecord
            ? this.mapSubmissionDto(mySubRecord, assignment, this.submissionClass(assignment, mySubRecord))
            : null
          : undefined,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
    };
  }

  // =========================================================================
  // 1. GET /learning/assignments
  // =========================================================================

  public listAssignments(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): PaginatedResult<AssignmentSummaryDto> {
    const parsed = ListAssignmentsQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số lọc danh sách bài tự luận không hợp lệ.',
      );
    }

    const q = parsed.data;
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    let assignments = this.sprint3Store.listAssignments({
      courseId: q.courseId,
      classId: q.classId,
    });

    if (scope.dataScope === 'S') {
      const enrollments = this.sprint2Store
        .listEnrollmentsByLearner(auth.userId)
        .filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED');
      const enrolledClassIds = new Set(enrollments.map((e) => e.classId));
      const enrolledCourseIds = new Set(
        enrollments
          .map((e) => this.sprint2Store.getClassById(e.classId)?.courseId)
          .filter((cid): cid is string => Boolean(cid)),
      );

      assignments = assignments.filter((a) => {
        if (a.classId) return enrolledClassIds.has(a.classId);
        return enrolledCourseIds.has(a.courseId);
      });
    } else {
      assignments = assignments.filter((a) => {
        return scope.dataScope === 'A' || this.assignmentClasses(a)
          .some((cls) => this.canManageAssignmentClass(cls, auth, scope));
      });
    }

    let mapped = assignments.map((a) => this.mapAssignmentSummary(a, auth, scope));

    if (q.status) {
      if (scope.dataScope === 'S') {
        mapped = mapped.filter((item) => item.mySubmission?.status === q.status);
      } else {
        mapped = mapped.filter((item) => {
          const assignment = this.sprint3Store.getAssignmentById(item.id)!;
          const subs = this.visibleSubmissions(assignment, auth, scope, q.status);
          return subs.length > 0;
        });
      }
    }

    if (q.search) {
      mapped = mapped.filter((item) =>
        matchesSearch([item.title, item.classCode, item.className, item.courseTitle], q.search!),
      );
    }

    // Sắp xếp ưu tiên hạn nộp gần nhất lên trước
    mapped.sort((a, b) => {
      const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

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

  // =========================================================================
  // 2. GET /learning/assignments/:id
  // =========================================================================

  public async getAssignmentDetail(
    assignmentId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<AssignmentDto> {
    const assignment = this.sprint3Store.getAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }

    if (scope.dataScope === 'S') {
      this.requireActiveLearnerEnrollment(assignment, auth.userId);
    } else {
      await this.assertCanManageAssignment(
        assignment,
        auth,
        scope,
        actor,
        'Xem chi tiết bài tự luận',
      );
    }

    return this.mapAssignmentDetail(assignment, auth, scope);
  }

  // =========================================================================
  // 3. PUT /learning/assignments/:id/draft (Auto-save nháp — không ghi AuditLog)
  // =========================================================================

  public async saveDraft(
    assignmentId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<AssignmentSubmissionDto> {
    const parsed = SaveAssignmentDraftSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu lưu nháp bài tự luận không hợp lệ.',
      );
    }

    const assignment = this.sprint3Store.getAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }

    const enrollment = this.requireActiveLearnerEnrollment(
      assignment,
      auth.userId,
      parsed.data.enrollmentId,
    );

    const existing = this.sprint3Store.getSubmissionByAssignmentAndLearner(
      assignment.id,
      auth.userId,
    );
    this.assertEditable(existing);
    const storedAttachments = this.prepareAttachments(assignment, auth.userId, parsed.data.attachments, existing);

    const answersHtml = parsed.data.answersHtml ?? existing?.answersHtml ?? {};
    const resolvedContentHtml = this.resolveContent(parsed.data, existing);

    const saved = await this.sprint3Store.upsertSubmission({
      assignmentId: assignment.id,
      enrollmentId: enrollment.id,
      learnerId: auth.userId,
      status: 'DRAFT',
      contentHtml: resolvedContentHtml,
      answersHtml,
      attachments: storedAttachments,
    });

    const cls = this.sprint2Store.getClassById(enrollment.classId);
    return this.mapSubmissionDto(saved, assignment, cls);
  }

  // =========================================================================
  // 4. POST /learning/assignments/:id/upload-url (Presigned PUT <= 20MB)
  // =========================================================================

  public async requestUploadUrl(
    assignmentId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<AssignmentUploadUrlResponseDto> {
    const normalizedBody =
      rawBody && typeof rawBody === 'object'
        ? {
            ...(rawBody as Record<string, unknown>),
            fileSizeBytes:
              (rawBody as Record<string, unknown>).fileSizeBytes ??
              (rawBody as Record<string, unknown>).sizeBytes,
          }
        : rawBody;

    const parsed = RequestAssignmentUploadUrlSchema.safeParse(normalizedBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Thông tin tệp đính kèm không hợp lệ.',
      );
    }

    const assignment = this.sprint3Store.getAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }

    this.requireActiveLearnerEnrollment(assignment, auth.userId);

    const existing = this.sprint3Store.getSubmissionByAssignmentAndLearner(
      assignment.id,
      auth.userId,
    );
    this.assertEditable(existing);

    const { fileName, mimeType, fileSizeBytes } = parsed.data;
    this.validateAttachmentFile(assignment, fileName, fileSizeBytes);

    const safeName = sanitizeFileName(fileName);
    const storageKey = `submissions/v2/${assignment.id}/${auth.userId}/${generateUuidV7()}-${safeName}`;
    const presigned = this.minioStorage.generatePresignedUploadUrl(
      storageKey,
      mimeType,
      PRESIGNED_UPLOAD_TTL_SECONDS,
    );

    return {
      uploadUrl: presigned.url,
      storageKey,
      fileName,
      mimeType,
      fileSizeBytes,
      expiresInSeconds: presigned.expiresInSeconds,
      method: 'PUT',
      headers: presigned.headers,
    };
  }

  // =========================================================================
  // 5. POST /learning/assignments/:id/submit (Nộp bài chính thức + AuditLog)
  // =========================================================================

  public async submitAssignment(
    assignmentId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    actor: AuditActorContext,
  ): Promise<AssignmentSubmissionDto> {
    const parsed = SubmitAssignmentSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu nộp bài tự luận không hợp lệ.',
      );
    }

    const assignment = this.sprint3Store.getAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }

    const enrollment = this.requireActiveLearnerEnrollment(
      assignment,
      auth.userId,
      parsed.data.enrollmentId,
    );

    const existing = this.sprint3Store.getSubmissionByAssignmentAndLearner(
      assignment.id,
      auth.userId,
    );
    this.assertEditable(existing);

    if (assignment.dueAt && !assignment.allowLateSubmission) {
      const dueMs = new Date(assignment.dueAt).getTime();
      if (!Number.isNaN(dueMs) && Date.now() > dueMs) {
        throw new AppException(
          'ASSIGNMENT_DEADLINE_PASSED',
          `Đã quá hạn nộp bài tự luận (${assignment.dueAt}) và bài tập không cho phép nộp muộn.`,
          { assignmentId: assignment.id, dueAt: assignment.dueAt },
        );
      }
    }

    const now = new Date().toISOString();
    const storedAttachments = this.prepareAttachments(assignment, auth.userId, parsed.data.attachments, existing);

    const answersHtml = parsed.data.answersHtml ?? existing?.answersHtml ?? {};
    const resolvedContentHtml = this.resolveContent(parsed.data, existing);

    await Promise.all((storedAttachments ?? existing?.attachments ?? []).map((file) =>
      this.minioStorage.verifySubmissionFile(file.objectKey, file.sizeBytes),
    ));
    const submitted = await this.sprint3Store.upsertSubmission({
      assignmentId: assignment.id,
      enrollmentId: enrollment.id,
      learnerId: auth.userId,
      status: 'SUBMITTED',
      contentHtml: resolvedContentHtml,
      answersHtml,
      attachments: storedAttachments,
      submittedAt: now,
    });

    await this.auditLogService.append({
      ...actor,
      category: 'GRADING',
      action: 'CREATE',
      targetType: 'ASSIGNMENT_SUBMISSION',
      targetId: submitted.id,
      targetLabel: `Học viên nộp bài tự luận '${assignment.title}'`,
      changesDiff: {
        summary: 'Nộp bài tự luận chính thức (chuyển trạng thái SUBMITTED).',
        before: existing ? { status: existing.status, submittedAt: existing.submittedAt } : null,
        after: {
          assignmentId: assignment.id,
          submissionId: submitted.id,
          status: submitted.status,
          attachmentsCount: submitted.attachments.length,
          submittedAt: submitted.submittedAt,
        },
      },
      outcome: 'SUCCESS',
    });

    const cls = this.sprint2Store.getClassById(enrollment.classId);
    return this.mapSubmissionDto(submitted, assignment, cls);
  }

  // =========================================================================
  // 6. GET /learning/assignments/:id/submissions (GV/CBQL/AD + DataScope)
  // =========================================================================

  public async listSubmissions(
    assignmentId: string,
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<PaginatedResult<AssignmentSubmissionDto>> {
    const parsed = ListAssignmentSubmissionsQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số lọc danh sách bài nộp không hợp lệ.',
      );
    }

    const assignment = this.sprint3Store.getAssignmentById(assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài tự luận yêu cầu.');
    }

    await this.assertCanManageAssignment(
      assignment,
      auth,
      scope,
      actor,
      'Xem danh sách bài nộp',
    );

    const q = parsed.data;
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    let items = this.visibleSubmissions(assignment, auth, scope, q.status)
      .map((sub) => this.mapSubmissionDto(sub, assignment, this.submissionClass(assignment, sub)));

    if (q.search) {
      items = items.filter((s) =>
        matchesSearch([s.learnerFullName, s.learnerEmployeeCode, s.learnerOrgName], q.search!),
      );
    }

    // Ưu tiên bài SUBMITTED (chờ chấm) lên trước, sau đó theo thời gian nộp mới nhất
    const statusPriority: Record<string, number> = {
      SUBMITTED: 0,
      RETURNED: 1,
      DRAFT: 2,
      GRADED: 3,
    };
    items.sort((a, b) => {
      const pDiff = (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
      if (pDiff !== 0) return pDiff;
      const aTime = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const bTime = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return bTime - aTime;
    });

    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;
    return paginated(items.slice(start, start + limit), {
      page,
      limit,
      totalItems,
      totalPages,
    });
  }

  // =========================================================================
  // 7. POST /learning/submissions/:id/grade (GV/CBQL/AD + Anti-IDOR + AuditLog)
  // =========================================================================

  public async gradeSubmission(
    submissionId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actor: AuditActorContext,
  ): Promise<AssignmentSubmissionDto> {
    const normalizedBody =
      rawBody && typeof rawBody === 'object'
        ? {
            ...(rawBody as Record<string, unknown>),
            teacherFeedback:
              (rawBody as Record<string, unknown>).teacherFeedback !== undefined
                ? (rawBody as Record<string, unknown>).teacherFeedback
                : (rawBody as Record<string, unknown>).feedback,
            returnForRevision:
              (rawBody as Record<string, unknown>).returnForRevision !== undefined
                ? (rawBody as Record<string, unknown>).returnForRevision
                : (rawBody as Record<string, unknown>).status === 'RETURNED',
          }
        : rawBody;

    const parsed = GradeAssignmentSchema.safeParse(normalizedBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu chấm điểm bài tự luận không hợp lệ.',
      );
    }

    const submission = this.sprint3Store.getSubmissionById(submissionId);
    if (!submission) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài nộp tự luận để chấm điểm.');
    }

    const assignment = this.sprint3Store.getAssignmentById(submission.assignmentId);
    if (!assignment) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đề bài tự luận tương ứng.');
    }

    const cls = await this.assertCanManageAssignment(
      assignment,
      auth,
      scope,
      actor,
      'Chấm điểm bài tự luận',
      submission,
    );

    if (submission.status !== 'SUBMITTED' && submission.status !== 'GRADED') {
      throw new AppException('RESOURCE_CONFLICT', 'Học viên cần nộp bài trước khi chấm điểm.');
    }

    const { score, teacherFeedback, returnForRevision } = parsed.data;
    if (score < 0 || score > assignment.maxScore) {
      throw new AppException(
        'VALIDATION_ERROR',
        `Điểm chấm (${score}) phải nằm trong khoảng từ 0 đến ${assignment.maxScore}.`,
        { score, maxScore: assignment.maxScore },
      );
    }

    const nextStatus: 'GRADED' | 'RETURNED' = returnForRevision ? 'RETURNED' : 'GRADED';
    const updated = await this.sprint3Store.gradeSubmission(submission.id, {
      status: nextStatus,
      score,
      feedback: teacherFeedback ?? null,
      gradedBy: auth.userId,
    });

    const learner = this.lmsStore.findUserRecordById(submission.learnerId);
    await this.auditLogService.append({
      ...actor,
      category: 'GRADING',
      action: 'APPROVE',
      targetType: 'ASSIGNMENT_SUBMISSION',
      targetId: updated.id,
      targetLabel: `Chấm điểm bài tự luận '${assignment.title}' của học viên ${learner?.fullName ?? submission.learnerId} (${updated.score}/${assignment.maxScore} — ${nextStatus})`,
      changesDiff: {
        summary:
          nextStatus === 'RETURNED'
            ? 'Trả bài tự luận yêu cầu học viên chỉnh sửa bổ sung.'
            : 'Hoàn tất chấm điểm bài tự luận và khóa bài nộp.',
        before: {
          status: submission.status,
          score: submission.score,
          feedback: submission.feedback,
          gradedBy: submission.gradedBy,
        },
        after: {
          status: updated.status,
          score: updated.score,
          feedback: updated.feedback,
          gradedBy: updated.gradedBy,
          gradedAt: updated.gradedAt,
          assignmentId: assignment.id,
          learnerId: submission.learnerId,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapSubmissionDto(updated, assignment, cls);
  }
}
