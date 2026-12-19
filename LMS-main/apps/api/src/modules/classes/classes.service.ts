import { Injectable } from '@nestjs/common';
import {
  ApproveEnrollmentsDto,
  ApproveEnrollmentsResponseDto,
  ApproveEnrollmentsSchema,
  ClassDetailDto,
  ClassDto,
  ClassEnrollmentDto,
  CompletionThresholdsDto,
  CompletionWeightsDto,
  CourseDto,
  CreateClassSchema,
  DEFAULT_COMPLETION_THRESHOLDS,
  DEFAULT_COMPLETION_WEIGHTS,
  EnrollClassResponseDto,
  EnrollClassSchema,
  EnrollmentSource,
  EnrollmentStatus,
  ImportEnrollmentRowDto,
  ImportEnrollmentsErrorItemDto,
  ImportEnrollmentsRequestSchema,
  ImportEnrollmentsResponseDto,
  ListClassEnrollmentsQuerySchema,
  ListClassesQuerySchema,
  UpdateClassSchema,
} from '@lms/shared-types';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, PaginatedResult } from '../../common/request-context.util';
import { AuditActorContext, AuditLogService } from '../audit/audit-log.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import {
  StoredClassEnrollmentRecord,
  StoredClassRecord,
  StoredCourseRecord,
} from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';

export interface UploadedImportFile {
  originalname?: string;
  mimetype?: string;
  buffer: Buffer;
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
  for (const h of haystacks) {
    if (!h) continue;
    if (h.toLowerCase().includes(qLower) || normalizeVietnameseSearch(h).includes(qNorm)) {
      return true;
    }
  }
  return false;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvRows(csvContent: string): ImportEnrollmentRowDto[] {
  const cleaned = csvContent.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/[\s_-]/g, ''));
  const hasHeader = firstCells.some((c) =>
    ['learnerid', 'username', 'employeecode', 'manv', 'email', 'ismandatory', 'batbuoc', 'note', 'ghichu'].includes(
      c,
    ),
  );

  const headerMap: Record<string, number> = {};
  if (hasHeader) {
    firstCells.forEach((h, idx) => {
      headerMap[h] = idx;
    });
  }

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const rows: ImportEnrollmentRowDto[] = [];

  for (const line of dataLines) {
    const cells = parseCsvLine(line);
    if (cells.every((c) => !c)) continue;

    if (hasHeader) {
      const getVal = (...keys: string[]): string | undefined => {
        for (const k of keys) {
          const idx = headerMap[k];
          if (idx !== undefined && cells[idx]) {
            return cells[idx].trim();
          }
        }
        return undefined;
      };
      const rawMandatory = getVal('ismandatory', 'mandatory', 'batbuoc');
      const isMandatory =
        rawMandatory !== undefined
          ? ['true', '1', 'yes', 'y', 'co', 'x'].includes(rawMandatory.toLowerCase())
          : undefined;
      rows.push({
        learnerId: getVal('learnerid', 'userid', 'id'),
        username: getVal('username', 'taikhoan', 'account'),
        employeeCode: getVal('employeecode', 'manv', 'manhanvien'),
        email: getVal('email'),
        isMandatory,
        note: getVal('note', 'ghichu') ?? null,
      });
    } else {
      // Không có header: cột 0 là định danh (username/email/employeeCode), cột 1 là isMandatory, cột 2 là note
      const identifier = cells[0];
      const rawMandatory = cells[1];
      const isMandatory =
        rawMandatory !== undefined && rawMandatory !== ''
          ? ['true', '1', 'yes', 'y', 'co', 'x'].includes(rawMandatory.toLowerCase())
          : undefined;
      rows.push({
        username: identifier,
        employeeCode: identifier,
        email: identifier.includes('@') ? identifier : undefined,
        isMandatory,
        note: cells[2] || null,
      });
    }
  }

  return rows;
}

@Injectable()
export class ClassesService {
  constructor(
    private readonly sprint2Store: Sprint2StoreService,
    private readonly lmsStore: LmsStoreService,
    private readonly auditLogService: AuditLogService,
  ) {}

  // =========================================================================
  // MAPPERS & VALIDATION HELPERS
  // =========================================================================

  private assertValidCompletionWeights(rawWeights: unknown): void {
    if (rawWeights === undefined || rawWeights === null) return;
    if (typeof rawWeights !== 'object') {
      throw new AppException('COMPLETION_WEIGHTS_INVALID');
    }
    const w = rawWeights as Record<string, unknown>;
    const content = Number(w.content);
    const attendance = Number(w.attendance);
    const quiz = Number(w.quiz);
    const finalExam = Number(w.finalExam);

    const nums = [content, attendance, quiz, finalExam];
    if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      throw new AppException(
        'COMPLETION_WEIGHTS_INVALID',
        'Mỗi trọng số tiêu chí hoàn thành phải nằm trong khoảng từ 0 đến 100%.',
        { completionWeights: rawWeights },
      );
    }

    const total = content + attendance + quiz + finalExam;
    if (total !== 100) {
      throw new AppException(
        'COMPLETION_WEIGHTS_INVALID',
        `Tổng trọng số tiêu chí hoàn thành hiện là ${total}%, bắt buộc phải bằng đúng 100%.`,
        {
          completionWeights: { content, attendance, quiz, finalExam },
          total,
        },
      );
    }
  }

  private mapCourseSummary(course: StoredCourseRecord): CourseDto {
    const program = course.programId
      ? this.sprint2Store.getProgramById(course.programId)
      : undefined;
    const org = course.orgId ? this.lmsStore.getOrganizationById(course.orgId) : undefined;
    const creator = course.createdBy
      ? this.lmsStore.findUserRecordById(course.createdBy)
      : undefined;

    return {
      id: course.id,
      code: course.code,
      programId: course.programId,
      programCode: program?.code ?? null,
      programName: program?.name ?? null,
      programCategory: program?.category ?? null,
      orgId: course.orgId,
      orgName: org?.name ?? null,
      title: course.title,
      description: course.description,
      objectives: [...course.objectives],
      coverImageUrl: course.coverImageUrl,
      estimatedHours: course.estimatedHours,
      defaultDeliveryMode: course.defaultDeliveryMode,
      hasCertificate: course.hasCertificate,
      certValidityMonths: course.certValidityMonths,
      preventFastForward: course.preventFastForward,
      isMandatory: course.isMandatory,
      status: course.status,
      createdBy: course.createdBy,
      createdByName: creator?.fullName ?? null,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
    };
  }

  private mapEnrollmentDto(
    record: StoredClassEnrollmentRecord,
    cls?: StoredClassRecord,
  ): ClassEnrollmentDto & { waitlistPosition?: number | null; rejectionReason?: string | null } {
    const learner = this.lmsStore.findUserRecordById(record.learnerId);
    const learnerOrg = learner ? this.lmsStore.getOrganizationById(learner.orgId) : undefined;
    const learnerPos = learner?.positionId
      ? this.lmsStore.getPositionById(learner.positionId)
      : undefined;
    const approver = record.approvedBy
      ? this.lmsStore.findUserRecordById(record.approvedBy)
      : undefined;

    return {
      id: record.id,
      classId: record.classId,
      classCode: cls?.code,
      className: cls?.name,
      learnerId: record.learnerId,
      learnerUsername: learner?.username,
      learnerFullName: learner?.fullName,
      learnerEmployeeCode: learner?.employeeCode ?? null,
      learnerEmail: learner?.email ?? null,
      learnerOrgId: learner?.orgId,
      learnerOrgName: learnerOrg?.name,
      learnerPositionName: learnerPos?.name ?? null,
      source: record.source,
      isMandatory: record.isMandatory,
      status: record.status,
      progressPct: record.progressPct,
      note: record.note,
      approvedBy: record.approvedBy,
      approvedByName: approver?.fullName ?? null,
      approvedAt: record.approvedAt,
      enrolledAt: record.enrolledAt,
      completedAt: record.completedAt,
      waitlistPosition: record.waitlistPosition,
      rejectionReason: record.rejectionReason,
    };
  }

  private mapClassDto(record: StoredClassRecord, viewerUserId?: string): ClassDto {
    const course = this.sprint2Store.getCourseById(record.courseId);
    const hostOrg = this.lmsStore.getOrganizationById(record.hostOrgId);
    const instructor = record.instructorId
      ? this.lmsStore.findUserRecordById(record.instructorId)
      : undefined;
    const counts = this.sprint2Store.countClassEnrollmentsByStatus(record.id);
    const myEnrollment = viewerUserId
      ? this.sprint2Store.getEnrollmentByClassAndLearner(record.id, viewerUserId)
      : undefined;

    return {
      id: record.id,
      code: record.code,
      courseId: record.courseId,
      courseCode: course?.code,
      courseTitle: course?.title,
      planItemId: record.planItemId,
      hostOrgId: record.hostOrgId,
      hostOrgCode: hostOrg?.code,
      hostOrgName: hostOrg?.name,
      hostOrgPath: hostOrg?.materializedPath,
      instructorId: record.instructorId,
      instructorName: instructor?.fullName ?? null,
      instructorEmail: instructor?.email ?? null,
      name: record.name,
      deliveryMode: record.deliveryMode,
      roomLocation: record.roomLocation,
      meetingUrl: record.meetingUrl,
      startDate: record.startDate,
      endDate: record.endDate,
      registrationDeadline: record.registrationDeadline,
      maxLearners: record.maxLearners,
      allowWaitlist: record.allowWaitlist,
      enrollmentApprovalRequired: record.enrollmentApprovalRequired,
      completionWeights: { ...record.completionWeights },
      completionThresholds: { ...record.completionThresholds },
      status: record.status,
      enrolledCount: counts.active + counts.completed,
      activeCount: counts.active,
      pendingApprovalCount: counts.pendingApproval,
      waitlistedCount: counts.waitlisted,
      completedCount: counts.completed,
      myEnrollmentStatus: myEnrollment?.status ?? null,
      createdBy: record.createdBy,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private mapClassDetailDto(
    record: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ClassDetailDto {
    const base = this.mapClassDto(record, auth.userId);
    const course = this.sprint2Store.getCourseById(record.courseId);
    const allEnrollments = this.sprint2Store.listEnrollmentsByClass(record.id);
    const visibleEnrollments =
      scope.dataScope === 'S'
        ? allEnrollments.filter((e) => e.learnerId === auth.userId)
        : allEnrollments;

    return {
      ...base,
      course: course ? this.mapCourseSummary(course) : undefined,
      enrollments: visibleEnrollments.map((e) => this.mapEnrollmentDto(e, record)),
    };
  }

  private canViewClass(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): boolean {
    if (scope.dataScope === 'A') return true;

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const hostOrgPath = hostOrg?.materializedPath ?? '';

    if (scope.dataScope === 'T') {
      return scope.canAccessOrg(cls.hostOrgId, hostOrgPath);
    }

    if (scope.dataScope === 'O') {
      return cls.instructorId === auth.userId || cls.hostOrgId === scope.actorScopeOrgId;
    }

    // Scope 'S' (HV): thấy lớp đang mở đăng ký hoặc lớp mình đã ghi danh
    const myEnrollment = this.sprint2Store.getEnrollmentByClassAndLearner(cls.id, auth.userId);
    return cls.status === 'OPEN_ENROLLMENT' || Boolean(myEnrollment);
  }

  private async assertCanManageOrViewClass(
    cls: StoredClassRecord,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    actionLabel: string,
  ): Promise<void> {
    if (scope.dataScope === 'A') return;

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
      if (cls.instructorId === auth.userId || cls.hostOrgId === scope.actorScopeOrgId) {
        return;
      }
      await scope.assertCanAccessOrg(
        cls.hostOrgId,
        hostOrgPath,
        `${actionLabel} lớp ${cls.code} ngoài phạm vi giảng viên/đơn vị`,
      );
      return;
    }

    // Scope 'S'
    if (!this.canViewClass(cls, auth, scope)) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        `Bạn không có quyền xem chi tiết lớp học '${cls.code}'.`,
      );
    }
  }

  // =========================================================================
  // 1. LIST & GET CLASSES
  // =========================================================================

  public listClasses(
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): PaginatedResult<ClassDto> {
    const parsed = ListClassesQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số lọc danh sách lớp học không hợp lệ.',
      );
    }

    const q = parsed.data;
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    let items = this.sprint2Store
      .listClasses()
      .filter((cls) => this.canViewClass(cls, auth, scope));

    if (q.courseId) {
      items = items.filter((c) => c.courseId === q.courseId);
    }
    if (q.hostOrgId) {
      items = items.filter((c) => c.hostOrgId === q.hostOrgId);
    }
    if (q.instructorId) {
      items = items.filter((c) => c.instructorId === q.instructorId);
    }
    if (q.deliveryMode) {
      items = items.filter((c) => c.deliveryMode === q.deliveryMode);
    }
    if (q.status) {
      items = items.filter((c) => c.status === q.status);
    }

    const mapped = items.map((c) => this.mapClassDto(c, auth.userId));
    const filtered = q.search
      ? mapped.filter((dto) =>
          matchesSearch(
            [
              dto.code,
              dto.name,
              dto.courseCode,
              dto.courseTitle,
              dto.hostOrgName,
              dto.hostOrgCode,
              dto.instructorName,
              dto.roomLocation,
            ],
            q.search!,
          ),
        )
      : mapped;

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;
    const pageItems = filtered.slice(start, start + limit);

    return paginated(pageItems, {
      page,
      limit,
      totalItems,
      totalPages,
    });
  }

  public async getClassDetail(
    classId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ClassDetailDto> {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }

    await this.assertCanManageOrViewClass(cls, auth, scope, 'Xem chi tiết');
    return this.mapClassDetailDto(cls, auth, scope);
  }

  // =========================================================================
  // 2. CREATE & UPDATE CLASS (CLASS_MANAGE + DataScope + Weights === 100)
  // =========================================================================

  public async createClass(
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<ClassDetailDto> {
    if (rawBody && typeof rawBody === 'object' && 'completionWeights' in rawBody) {
      this.assertValidCompletionWeights((rawBody as Record<string, unknown>).completionWeights);
    }

    const parsed = CreateClassSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const isWeightsError = parsed.error.issues.some((iss) => iss.path[0] === 'completionWeights');
      throw new AppException(
        isWeightsError ? 'COMPLETION_WEIGHTS_INVALID' : 'VALIDATION_ERROR',
        firstIssue?.message ?? 'Thông tin khởi tạo lớp học không hợp lệ.',
        {
          issues: parsed.error.issues.map((iss) => ({
            path: iss.path.join('.'),
            message: iss.message,
          })),
        },
      );
    }

    const input = parsed.data;
    const course = this.sprint2Store.getCourseById(input.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học gốc để mở lớp.');
    }

    const hostOrg = this.lmsStore.getOrganizationById(input.hostOrgId);
    if (!hostOrg) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị chủ trì tổ chức lớp.');
    }

    // Chặn IDOR: CBQL/GV không thể mở lớp cho đơn vị nằm ngoài phạm vi materialized_path
    await scope.assertCanAccessOrg(
      hostOrg.id,
      hostOrg.materializedPath,
      `Mở lớp học '${input.code}' tại đơn vị ${hostOrg.name} (${hostOrg.materializedPath})`,
    );

    if (input.instructorId) {
      const instructor = this.lmsStore.findUserRecordById(input.instructorId);
      if (!instructor) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy giảng viên được phân công.');
      }
    }

    const completionWeights: CompletionWeightsDto = input.completionWeights ?? {
      ...DEFAULT_COMPLETION_WEIGHTS,
    };
    const completionThresholds: CompletionThresholdsDto = {
      ...DEFAULT_COMPLETION_THRESHOLDS,
      ...(input.completionThresholds ?? {}),
    };

    const created = await this.sprint2Store.createClass({
      code: input.code,
      courseId: input.courseId,
      planItemId: input.planItemId ?? null,
      hostOrgId: input.hostOrgId,
      instructorId: input.instructorId ?? null,
      name: input.name,
      deliveryMode: input.deliveryMode,
      roomLocation: input.roomLocation ?? null,
      meetingUrl: input.meetingUrl ?? null,
      startDate: input.startDate,
      endDate: input.endDate,
      registrationDeadline: input.registrationDeadline ?? null,
      maxLearners: input.maxLearners,
      allowWaitlist: input.allowWaitlist,
      enrollmentApprovalRequired: input.enrollmentApprovalRequired,
      completionWeights,
      completionThresholds,
      status: input.status,
      createdBy: auth.userId,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'CLASS',
      targetId: created.id,
      targetLabel: `Mở lớp học ${created.code} — ${created.name} (${hostOrg.code})`,
      changesDiff: {
        summary: `Khởi tạo lớp học '${created.code}' thuộc khóa '${course.code}' tại đơn vị '${hostOrg.name}'.`,
        after: {
          code: created.code,
          courseId: created.courseId,
          hostOrgId: created.hostOrgId,
          deliveryMode: created.deliveryMode,
          maxLearners: created.maxLearners,
          allowWaitlist: created.allowWaitlist,
          enrollmentApprovalRequired: created.enrollmentApprovalRequired,
          completionWeights: created.completionWeights,
          status: created.status,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapClassDetailDto(created, auth, scope);
  }

  public async updateClass(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<ClassDetailDto> {
    if (rawBody && typeof rawBody === 'object' && 'completionWeights' in rawBody) {
      this.assertValidCompletionWeights((rawBody as Record<string, unknown>).completionWeights);
    }

    const parsed = UpdateClassSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const isWeightsError = parsed.error.issues.some((iss) => iss.path[0] === 'completionWeights');
      throw new AppException(
        isWeightsError ? 'COMPLETION_WEIGHTS_INVALID' : 'VALIDATION_ERROR',
        firstIssue?.message ?? 'Thông tin cập nhật lớp học không hợp lệ.',
        {
          issues: parsed.error.issues.map((iss) => ({
            path: iss.path.join('.'),
            message: iss.message,
          })),
        },
      );
    }

    const existing = this.sprint2Store.getClassById(classId);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học cần cập nhật.');
    }

    await this.assertCanManageOrViewClass(existing, auth, scope, 'Cập nhật');

    const input = parsed.data;

    if (input.hostOrgId && input.hostOrgId !== existing.hostOrgId) {
      const targetOrg = this.lmsStore.getOrganizationById(input.hostOrgId);
      if (!targetOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị chủ trì mới.');
      }
      await scope.assertCanAccessOrg(
        targetOrg.id,
        targetOrg.materializedPath,
        `Chuyển lớp ${existing.code} sang đơn vị ${targetOrg.name} (${targetOrg.materializedPath})`,
      );
    }

    if (input.instructorId) {
      const instructor = this.lmsStore.findUserRecordById(input.instructorId);
      if (!instructor) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy giảng viên được phân công.');
      }
    }

    const mergedStart = Date.parse(input.startDate ?? existing.startDate);
    const mergedEnd = Date.parse(input.endDate ?? existing.endDate);
    if (!Number.isNaN(mergedStart) && !Number.isNaN(mergedEnd) && mergedEnd < mergedStart) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Ngày kết thúc lớp học phải lớn hơn hoặc bằng ngày khai giảng.',
      );
    }

    const updated = await this.sprint2Store.updateClass(classId, {
      ...input,
      completionThresholds: input.completionThresholds
        ? { ...existing.completionThresholds, ...input.completionThresholds }
        : undefined,
    });

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'UPDATE',
      targetType: 'CLASS',
      targetId: updated.id,
      targetLabel: `Cập nhật lớp học ${updated.code} — ${updated.name}`,
      changesDiff: {
        summary: `Cập nhật cấu hình lớp học '${updated.code}'.`,
        before: {
          name: existing.name,
          hostOrgId: existing.hostOrgId,
          maxLearners: existing.maxLearners,
          status: existing.status,
          completionWeights: existing.completionWeights,
        },
        after: {
          name: updated.name,
          hostOrgId: updated.hostOrgId,
          maxLearners: updated.maxLearners,
          status: updated.status,
          completionWeights: updated.completionWeights,
        },
      },
      outcome: 'SUCCESS',
    });

    return this.mapClassDetailDto(updated, auth, scope);
  }

  // =========================================================================
  // 3. LEARNER SELF-ENROLLMENT (POST /classes/:id/enroll)
  // =========================================================================

  public async enrollSelf(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    auditActor: AuditActorContext,
  ): Promise<EnrollClassResponseDto> {
    const rawObj =
      rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
    // Tương thích cả acceptWaitlist (EnrollClassSchema) lẫn joinWaitlist
    const normalizedBody = {
      ...rawObj,
      acceptWaitlist:
        rawObj.acceptWaitlist !== undefined
          ? rawObj.acceptWaitlist
          : rawObj.joinWaitlist !== undefined
            ? rawObj.joinWaitlist
            : false,
    };

    const parsed = EnrollClassSchema.safeParse(normalizedBody);
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Thông tin đăng ký lớp học không hợp lệ.',
      );
    }

    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }

    // 1. Kiểm tra trạng thái mở đăng ký & hạn đăng ký
    if (cls.status !== 'OPEN_ENROLLMENT') {
      throw new AppException(
        'CLASS_ENROLLMENT_CLOSED',
        `Lớp học '${cls.code}' hiện không ở trạng thái Mở đăng ký (trạng thái hiện tại: ${cls.status}).`,
        { classId: cls.id, classCode: cls.code, status: cls.status },
      );
    }

    if (cls.registrationDeadline) {
      const deadlineMs = Date.parse(cls.registrationDeadline);
      if (!Number.isNaN(deadlineMs) && Date.now() > deadlineMs) {
        throw new AppException(
          'CLASS_ENROLLMENT_CLOSED',
          `Lớp học '${cls.code}' đã quá thời hạn đăng ký (${cls.registrationDeadline}).`,
          {
            classId: cls.id,
            classCode: cls.code,
            registrationDeadline: cls.registrationDeadline,
          },
        );
      }
    }

    // 2. Kiểm tra ghi danh trùng lặp
    const existing = this.sprint2Store.getEnrollmentByClassAndLearner(cls.id, auth.userId);
    if (
      existing &&
      (['ACTIVE', 'PENDING_APPROVAL', 'WAITLISTED', 'COMPLETED'] as EnrollmentStatus[]).includes(
        existing.status,
      )
    ) {
      throw new AppException(
        'CLASS_ENROLLMENT_ALREADY_EXISTS',
        `Bạn đã có hồ sơ ghi danh tại lớp '${cls.code}' (trạng thái: ${existing.status}).`,
        {
          classId: cls.id,
          enrollmentId: existing.id,
          status: existing.status,
        },
      );
    }

    // 3. Kiểm tra Khóa học Tiên quyết (course_prerequisites)
    const prereqs = this.sprint2Store.getCoursePrerequisites(cls.courseId);
    const missingPrerequisites: Array<{
      courseId: string;
      courseCode: string;
      courseTitle: string;
    }> = [];

    for (const prereq of prereqs) {
      if (!prereq.prereqCourseId) continue;
      const completed = this.sprint2Store.hasLearnerCompletedCourse(
        auth.userId,
        prereq.prereqCourseId,
      );
      if (!completed) {
        const reqCourse = this.sprint2Store.getCourseById(prereq.prereqCourseId);
        missingPrerequisites.push({
          courseId: prereq.prereqCourseId,
          courseCode: reqCourse?.code ?? prereq.prereqCourseId,
          courseTitle: reqCourse?.title ?? 'Khóa học tiên quyết',
        });
      }
    }

    if (missingPrerequisites.length > 0) {
      const firstMissing = missingPrerequisites[0];
      throw new AppException(
        'CLASS_PREREQ_NOT_MET',
        `Bạn cần hoàn thành khóa học tiên quyết '${firstMissing.courseTitle}' (${firstMissing.courseCode}) trước khi đăng ký lớp '${cls.code}'.`,
        {
          requiredCourseCode: firstMissing.courseCode,
          requiredCourseId: firstMissing.courseId,
          missingPrerequisites,
        },
      );
    }

    // 4. Kiểm tra sĩ số tối đa & Danh sách chờ (Waitlist)
    const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
    const occupiedSeats = counts.active + counts.completed;
    const isFull = occupiedSeats >= cls.maxLearners;
    const wantsWaitlist = parsed.data.acceptWaitlist === true;

    let targetStatus: EnrollmentStatus;
    let waitlistPosition: number | null = null;
    let message: string;

    if (isFull) {
      const nextPos = cls.allowWaitlist ? this.sprint2Store.getNextWaitlistPosition(cls.id) : null;
      if (!cls.allowWaitlist || !wantsWaitlist) {
        throw new AppException(
          'CLASS_CAPACITY_WAITLIST',
          cls.allowWaitlist
            ? `Lớp học '${cls.code}' đã đủ sĩ số (${occupiedSeats}/${cls.maxLearners}). Bạn có muốn đăng ký vào Danh sách chờ (vị trí #${nextPos}) không?`
            : `Lớp học '${cls.code}' đã đủ sĩ số tối đa (${occupiedSeats}/${cls.maxLearners}) và không mở danh sách chờ.`,
          {
            classId: cls.id,
            classCode: cls.code,
            maxLearners: cls.maxLearners,
            activeCount: counts.active,
            occupiedSeats,
            allowWaitlist: cls.allowWaitlist,
            nextWaitlistPosition: nextPos,
          },
        );
      }

      targetStatus = 'WAITLISTED';
      waitlistPosition = nextPos;
      message = `Đã ghi nhận vào Danh sách chờ (vị trí #${waitlistPosition}) của lớp '${cls.code}'.`;
    } else if (cls.enrollmentApprovalRequired) {
      targetStatus = 'PENDING_APPROVAL';
      message = `Đăng ký lớp '${cls.code}' thành công. Hồ sơ đang chờ Cán bộ Quản lý Đào tạo phê duyệt.`;
    } else {
      targetStatus = 'ACTIVE';
      message = `Đăng ký tham gia lớp '${cls.code}' thành công.`;
    }

    const course = this.sprint2Store.getCourseById(cls.courseId);
    const now = new Date().toISOString();
    let enrollmentRecord: StoredClassEnrollmentRecord;

    if (existing) {
      // Học viên từng bị REJECTED hoặc DROPPED -> đăng ký lại
      enrollmentRecord = await this.sprint2Store.updateEnrollment(existing.id, {
        status: targetStatus,
        waitlistPosition,
        note: parsed.data.note ?? existing.note,
        rejectionReason: null,
        approvedBy: targetStatus === 'ACTIVE' ? auth.userId : null,
        approvedAt: targetStatus === 'ACTIVE' ? now : null,
      });
    } else {
      enrollmentRecord = await this.sprint2Store.createEnrollment({
        classId: cls.id,
        learnerId: auth.userId,
        source: 'SELF_REGISTERED',
        isMandatory: course?.isMandatory ?? false,
        status: targetStatus,
        waitlistPosition,
        note: parsed.data.note ?? null,
        approvedBy: targetStatus === 'ACTIVE' ? auth.userId : null,
        approvedAt: targetStatus === 'ACTIVE' ? now : null,
      });
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'CREATE',
      targetType: 'CLASS_ENROLLMENT',
      targetId: enrollmentRecord.id,
      targetLabel: `Học viên ${auth.fullName} tự đăng ký lớp ${cls.code} (${targetStatus})`,
      changesDiff: {
        summary: message,
        after: {
          classId: cls.id,
          classCode: cls.code,
          learnerId: auth.userId,
          status: targetStatus,
          waitlistPosition,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      enrollment: this.mapEnrollmentDto(enrollmentRecord, cls),
      waitlisted: targetStatus === 'WAITLISTED',
      pendingApproval: targetStatus === 'PENDING_APPROVAL',
      message,
    };
  }

  // =========================================================================
  // 4. LIST CLASS ENROLLMENTS (GET /classes/:id/enrollments)
  // =========================================================================

  public async listClassEnrollments(
    classId: string,
    rawQuery: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<PaginatedResult<ClassEnrollmentDto>> {
    const parsed = ListClassEnrollmentsQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số lọc danh sách ghi danh không hợp lệ.',
      );
    }

    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }

    await this.assertCanManageOrViewClass(cls, auth, scope, 'Xem danh sách ghi danh');

    const q = parsed.data;
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;

    let records = this.sprint2Store.listEnrollmentsByClass(cls.id);
    if (scope.dataScope === 'S') {
      records = records.filter((e) => e.learnerId === auth.userId);
    }
    if (q.status) {
      records = records.filter((e) => e.status === q.status);
    }
    if (q.source) {
      records = records.filter((e) => e.source === q.source);
    }
    if (q.isMandatory !== undefined) {
      records = records.filter((e) => e.isMandatory === q.isMandatory);
    }

    const mapped = records.map((e) => this.mapEnrollmentDto(e, cls));
    const filtered = q.search
      ? mapped.filter((dto) =>
          matchesSearch(
            [
              dto.learnerFullName,
              dto.learnerUsername,
              dto.learnerEmployeeCode,
              dto.learnerEmail,
              dto.learnerOrgName,
            ],
            q.search!,
          ),
        )
      : mapped;

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const start = (page - 1) * limit;

    return paginated(filtered.slice(start, start + limit), {
      page,
      limit,
      totalItems,
      totalPages,
    });
  }

  // =========================================================================
  // 5. BULK IMPORT / ASSIGN ENROLLMENTS (POST /classes/:id/enrollments/import)
  // =========================================================================

  public async importClassEnrollments(
    classId: string,
    rawBody: unknown,
    file: UploadedImportFile | undefined,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<ImportEnrollmentsResponseDto> {
    // Chỉ CBQL (Scope T) và AD (Scope A) được ghi danh hàng loạt
    if (scope.dataScope !== 'A' && scope.dataScope !== 'T') {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Vai trò '${auth.activeRole}' không được phép ghi danh hàng loạt học viên vào lớp.`,
      );
    }

    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    await scope.assertCanAccessOrg(
      cls.hostOrgId,
      hostOrg?.materializedPath ?? '/UNKNOWN/',
      `Ghi danh hàng loạt vào lớp ${cls.code}`,
    );

    const parsed = ImportEnrollmentsRequestSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu nhập danh sách học viên không hợp lệ.',
      );
    }

    const input = parsed.data;
    let rows: ImportEnrollmentRowDto[] = [...(input.rows ?? [])];
    let enrollSource: EnrollmentSource = 'ASSIGNED';

    if (file?.buffer && file.buffer.length > 0) {
      enrollSource = 'IMPORTED';
      rows = [...rows, ...parseCsvRows(file.buffer.toString('utf8'))];
    } else if (input.csvContent && input.csvContent.trim().length > 0) {
      enrollSource = 'IMPORTED';
      rows = [...rows, ...parseCsvRows(input.csvContent)];
    } else if (input.fileBase64 && input.fileBase64.trim().length > 0) {
      enrollSource = 'IMPORTED';
      const decoded = Buffer.from(input.fileBase64, 'base64').toString('utf8');
      rows = [...rows, ...parseCsvRows(decoded)];
    }

    if (rows.length === 0) {
      throw new AppException(
        'VALIDATION_ERROR',
        'Không có dòng học viên nào để ghi danh (cần cung cấp rows, csvContent hoặc file CSV).',
      );
    }

    const errors: ImportEnrollmentsErrorItemDto[] = [];
    const createdOrUpdated: ClassEnrollmentDto[] = [];
    let enrolledCount = 0;
    let waitlistedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const now = new Date().toISOString();

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const rowNum = index + 1;
      const identifier = row.learnerId || row.username || row.employeeCode || row.email || '';

      const learner =
        (row.learnerId ? this.lmsStore.findUserRecordById(row.learnerId) : undefined) ??
        (row.username ? this.lmsStore.findUserRecordByUsername(row.username) : undefined) ??
        (row.employeeCode
          ? this.lmsStore.findUserRecordByEmployeeCode(row.employeeCode)
          : undefined) ??
        (row.email ? this.lmsStore.findUserRecordByEmail(row.email) : undefined) ??
        (identifier ? this.lmsStore.findUserRecordByIdentifier(identifier) : undefined);

      if (!learner) {
        failedCount += 1;
        errors.push({
          row: rowNum,
          identifier,
          code: 'RESOURCE_NOT_FOUND',
          message: `Không tìm thấy học viên '${identifier}' trong hệ thống.`,
        });
        continue;
      }

      // Chặn IDOR theo từng học viên: CBQL chỉ được ghi danh nhân sự thuộc cây đơn vị của mình
      const learnerOrg = this.lmsStore.getOrganizationById(learner.orgId);
      const learnerOrgPath = learnerOrg?.materializedPath ?? '/UNKNOWN/';
      if (!scope.canAccessUser(learner.id, learner.orgId, learnerOrgPath)) {
        failedCount += 1;
        errors.push({
          row: rowNum,
          identifier: learner.username,
          code: 'DATA_SCOPE_FORBIDDEN',
          message: `Học viên '${learner.fullName}' thuộc đơn vị '${learnerOrg?.name ?? learnerOrgPath}' nằm ngoài phạm vi quản lý (${scope.actorScopeOrgPath}).`,
        });
        continue;
      }

      const existing = this.sprint2Store.getEnrollmentByClassAndLearner(cls.id, learner.id);
      if (
        existing &&
        (['ACTIVE', 'PENDING_APPROVAL', 'WAITLISTED', 'COMPLETED'] as EnrollmentStatus[]).includes(
          existing.status,
        )
      ) {
        skippedCount += 1;
        continue;
      }

      const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
      const occupiedSeats = counts.active + counts.completed;
      const isFull = occupiedSeats >= cls.maxLearners;

      let status: EnrollmentStatus;
      let waitlistPosition: number | null = null;

      if (isFull) {
        if (cls.allowWaitlist) {
          status = 'WAITLISTED';
          waitlistPosition = this.sprint2Store.getNextWaitlistPosition(cls.id);
        } else {
          failedCount += 1;
          errors.push({
            row: rowNum,
            identifier: learner.username,
            code: 'CLASS_CAPACITY_WAITLIST',
            message: `Lớp '${cls.code}' đã đủ sĩ số tối đa (${cls.maxLearners}) và không mở danh sách chờ.`,
          });
          continue;
        }
      } else {
        status = input.autoApprove ? 'ACTIVE' : 'PENDING_APPROVAL';
      }

      const isMandatory = row.isMandatory ?? input.isMandatory;
      const record = existing
        ? await this.sprint2Store.updateEnrollment(existing.id, {
            status,
            isMandatory,
            waitlistPosition,
            note: row.note ?? existing.note,
            rejectionReason: null,
            approvedBy: status === 'ACTIVE' ? auth.userId : null,
            approvedAt: status === 'ACTIVE' ? now : null,
          })
        : await this.sprint2Store.createEnrollment({
            classId: cls.id,
            learnerId: learner.id,
            source: enrollSource,
            isMandatory,
            status,
            waitlistPosition,
            note: row.note ?? null,
            approvedBy: status === 'ACTIVE' ? auth.userId : null,
            approvedAt: status === 'ACTIVE' ? now : null,
          });

      if (status === 'WAITLISTED') {
        waitlistedCount += 1;
      } else {
        enrolledCount += 1;
      }
      createdOrUpdated.push(this.mapEnrollmentDto(record, cls));
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: 'IMPORT',
      targetType: 'CLASS_ENROLLMENT',
      targetId: cls.id,
      targetLabel: `Ghi danh hàng loạt vào lớp ${cls.code} (${enrolledCount} thành công, ${waitlistedCount} chờ, ${failedCount} lỗi)`,
      changesDiff: {
        summary: `Nhập ${rows.length} dòng ghi danh cho lớp '${cls.code}'.`,
        after: {
          classId: cls.id,
          totalRows: rows.length,
          enrolledCount,
          waitlistedCount,
          skippedCount,
          failedCount,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      totalRows: rows.length,
      enrolledCount,
      waitlistedCount,
      skippedCount,
      failedCount,
      errors,
      enrollments: createdOrUpdated,
    };
  }

  // =========================================================================
  // 6. APPROVE / REJECT ENROLLMENTS + WAITLIST PROMOTION
  // =========================================================================

  private async promoteWaitlistedIfAvailable(
    cls: StoredClassRecord,
    approverId: string,
  ): Promise<StoredClassEnrollmentRecord[]> {
    const promoted: StoredClassEnrollmentRecord[] = [];
    const now = new Date().toISOString();

    while (true) {
      const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
      if (counts.active + counts.completed >= cls.maxLearners) {
        break;
      }

      const waitlisted = this.sprint2Store
        .listEnrollmentsByClass(cls.id)
        .filter((e) => e.status === 'WAITLISTED')
        .sort((a, b) => {
          const posDiff = (a.waitlistPosition ?? Number.MAX_SAFE_INTEGER) -
            (b.waitlistPosition ?? Number.MAX_SAFE_INTEGER);
          if (posDiff !== 0) return posDiff;
          return Date.parse(a.enrolledAt) - Date.parse(b.enrolledAt);
        });

      const nextInLine = waitlisted[0];
      if (!nextInLine) break;

      const nextStatus: EnrollmentStatus = 'ACTIVE';
      const updated = await this.sprint2Store.updateEnrollment(nextInLine.id, {
        status: nextStatus,
        waitlistPosition: null,
        approvedBy: approverId,
        approvedAt: now,
      });
      promoted.push(updated);

      // Cập nhật lại thứ tự waitlistPosition cho các học viên còn lại
      for (let i = 1; i < waitlisted.length; i += 1) {
        await this.sprint2Store.updateEnrollment(waitlisted[i].id, {
          waitlistPosition: i,
        });
      }
    }

    return promoted;
  }

  public async approveOrRejectEnrollments(
    classId: string,
    rawBody: unknown,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
    auditActor: AuditActorContext,
  ): Promise<ApproveEnrollmentsResponseDto> {
    // Chỉ CBQL (Scope T) và AD (Scope A) được duyệt / từ chối ghi danh
    if (scope.dataScope !== 'A' && scope.dataScope !== 'T') {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Vai trò '${auth.activeRole}' không được phép phê duyệt ghi danh lớp học.`,
      );
    }

    const parsed = ApproveEnrollmentsSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new AppException(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu phê duyệt ghi danh không hợp lệ.',
      );
    }

    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }

    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    await scope.assertCanAccessOrg(
      cls.hostOrgId,
      hostOrg?.materializedPath ?? '/UNKNOWN/',
      `Phê duyệt ghi danh lớp ${cls.code}`,
    );

    const input: ApproveEnrollmentsDto = parsed.data;
    const now = new Date().toISOString();
    let approvedCount = 0;
    let rejectedCount = 0;
    let waitlistedCount = 0;
    const processedEnrollments: ClassEnrollmentDto[] = [];
    const promotedWaitlistIds: string[] = [];

    for (const enrollmentId of input.enrollmentIds) {
      const record = this.sprint2Store.getEnrollmentById(enrollmentId);
      if (!record || record.classId !== cls.id) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy yêu cầu ghi danh '${enrollmentId}' trong lớp '${cls.code}'.`,
        );
      }

      if (input.decision === 'APPROVE') {
        const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
        const occupiedSeats = counts.active + counts.completed;

        if (record.status === 'ACTIVE' || record.status === 'COMPLETED') {
          processedEnrollments.push(this.mapEnrollmentDto(record, cls));
          continue;
        }

        if (occupiedSeats >= cls.maxLearners) {
          if (cls.allowWaitlist) {
            const nextPos = this.sprint2Store.getNextWaitlistPosition(cls.id);
            const waitlisted = await this.sprint2Store.updateEnrollment(record.id, {
              status: 'WAITLISTED',
              waitlistPosition: nextPos,
            });
            waitlistedCount += 1;
            processedEnrollments.push(this.mapEnrollmentDto(waitlisted, cls));
            continue;
          }
          throw new AppException(
            'CLASS_CAPACITY_WAITLIST',
            `Lớp học '${cls.code}' đã đủ sĩ số tối đa (${occupiedSeats}/${cls.maxLearners}), không thể phê duyệt thêm học viên.`,
            {
              classId: cls.id,
              enrollmentId: record.id,
              maxLearners: cls.maxLearners,
              occupiedSeats,
            },
          );
        }

        const approved = await this.sprint2Store.updateEnrollment(record.id, {
          status: 'ACTIVE',
          waitlistPosition: null,
          rejectionReason: null,
          approvedBy: auth.userId,
          approvedAt: now,
        });
        approvedCount += 1;
        processedEnrollments.push(this.mapEnrollmentDto(approved, cls));
      } else {
        // REJECT
        const wasActive = record.status === 'ACTIVE';
        const rejected = await this.sprint2Store.updateEnrollment(record.id, {
          status: 'REJECTED',
          waitlistPosition: null,
          rejectionReason: input.reason ?? 'Từ chối bởi Cán bộ Quản lý Đào tạo.',
          approvedBy: auth.userId,
          approvedAt: now,
        });
        rejectedCount += 1;
        processedEnrollments.push(this.mapEnrollmentDto(rejected, cls));

        // Khi rút/từ chối học viên đang chiếm chỗ và còn danh sách chờ -> tự động đôn waitlist #1 lên
        if (wasActive) {
          const promoted = await this.promoteWaitlistedIfAvailable(cls, auth.userId);
          for (const p of promoted) {
            promotedWaitlistIds.push(p.id);
            processedEnrollments.push(this.mapEnrollmentDto(p, cls));
          }
        }
      }
    }

    await this.auditLogService.append({
      ...auditActor,
      category: 'CLASS',
      action: input.decision === 'APPROVE' ? 'APPROVE' : 'REVOKE',
      targetType: 'CLASS_ENROLLMENT',
      targetId: cls.id,
      targetLabel: `${input.decision === 'APPROVE' ? 'Phê duyệt' : 'Từ chối'} ${input.enrollmentIds.length} yêu cầu ghi danh lớp ${cls.code}`,
      changesDiff: {
        summary: `Xử lý quyết định '${input.decision}' cho ${input.enrollmentIds.length} hồ sơ ghi danh lớp '${cls.code}'.`,
        after: {
          classId: cls.id,
          decision: input.decision,
          enrollmentIds: input.enrollmentIds,
          reason: input.reason ?? null,
          approvedCount,
          rejectedCount,
          waitlistedCount,
          promotedWaitlistIds,
        },
      },
      outcome: 'SUCCESS',
    });

    return {
      processedCount: approvedCount + rejectedCount + waitlistedCount,
      approvedCount,
      rejectedCount,
      waitlistedCount,
      enrollments: processedEnrollments,
    };
  }
}
