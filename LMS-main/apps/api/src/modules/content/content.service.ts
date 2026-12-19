import { Injectable } from '@nestjs/common';
import * as path from 'path';
import {
  ClassDto,
  CourseChapterDto,
  CourseDetailDto,
  CourseDto,
  CourseInstructorSummaryDto,
  CoursePrerequisiteDto,
  CreateCourseDto,
  CreateProgramDto,
  FinalizeMaterialDto,
  generateUuidV7,
  LearnerCourseFilterStatus,
  ListCoursesQueryDto,
  ListMaterialsQueryDto,
  ListProgramsQueryDto,
  MaterialDto,
  ProgramDto,
  RequestUploadUrlDto,
  UpdateCourseDto,
  UpdateMaterialDto,
  UpdateProgramDto,
  UploadUrlResponseDto,
} from '@lms/shared-types';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { paginated, PaginatedResult } from '../../common/request-context.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import {
  StoredClassRecord,
  StoredCourseRecord,
  StoredMaterialRecord,
  StoredProgramRecord,
} from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { MediaWorkerService } from './media-worker.service';
import { MinioStorageService, ScormStaticAsset } from './minio-storage.service';

function normalizeVi(text: string | null | undefined): string {
  return (text ?? '').toLocaleLowerCase('vi').trim();
}

@Injectable()
export class ContentService {
  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly minioStorage: MinioStorageService,
    private readonly mediaWorker: MediaWorkerService,
  ) {}

  // ===========================================================================
  // 1. PROGRAMS (/planning/programs)
  // ===========================================================================

  private mapProgramDto(record: StoredProgramRecord): ProgramDto {
    const org = record.orgId ? this.lmsStore.getOrganizationById(record.orgId) : undefined;
    const courseCount = this.sprint2Store
      .listCourses()
      .filter((c) => c.programId === record.id).length;

    return {
      id: record.id,
      code: record.code,
      name: record.name,
      category: record.category,
      programType: record.programType,
      description: record.description,
      orgId: record.orgId,
      orgName: org?.name ?? null,
      status: record.status,
      courseCount,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  public listPrograms(query: ListProgramsQueryDto): PaginatedResult<ProgramDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const searchNorm = normalizeVi(query.search);
    const catNorm = normalizeVi(query.category);
    const typeNorm = normalizeVi(query.programType);

    let items = this.sprint2Store.listPrograms();

    if (query.status) {
      items = items.filter((p) => p.status === query.status);
    }
    if (catNorm) {
      items = items.filter((p) => normalizeVi(p.category).includes(catNorm));
    }
    if (typeNorm) {
      items = items.filter((p) => normalizeVi(p.programType).includes(typeNorm));
    }
    if (searchNorm) {
      items = items.filter(
        (p) =>
          normalizeVi(p.code).includes(searchNorm) ||
          normalizeVi(p.name).includes(searchNorm) ||
          normalizeVi(p.category).includes(searchNorm) ||
          normalizeVi(p.description).includes(searchNorm),
      );
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = items.slice((page - 1) * limit, page * limit).map((p) => this.mapProgramDto(p));

    return paginated(sliced, { page, limit, totalItems: total, totalPages });
  }

  public async createProgram(
    dto: CreateProgramDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ProgramDto> {
    const targetOrgId = dto.orgId ?? auth.scopedOrgId;
    if (targetOrgId) {
      const org = this.lmsStore.getOrganizationById(targetOrgId);
      if (!org) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị quản lý chương trình.');
      }
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Tạo chương trình đào tạo thuộc đơn vị ${org.code}`,
      );
    }

    const created = await this.sprint2Store.createProgram({
      code: dto.code,
      name: dto.name,
      category: dto.category,
      programType: dto.programType ?? 'Bồi dưỡng',
      description: dto.description ?? null,
      orgId: targetOrgId ?? null,
      status: dto.status ?? 'ACTIVE',
      createdBy: auth.userId,
    });

    return this.mapProgramDto(created);
  }

  public async updateProgram(
    id: string,
    dto: UpdateProgramDto,
    scope: ScopeContext,
  ): Promise<ProgramDto> {
    const existing = this.sprint2Store.getProgramById(id);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chương trình đào tạo.');
    }

    if (existing.orgId) {
      const existingOrg = this.lmsStore.getOrganizationById(existing.orgId);
      if (existingOrg) {
        await scope.assertCanAccessOrg(
          existingOrg.id,
          existingOrg.materializedPath,
          `Cập nhật chương trình ${existing.code}`,
        );
      }
    }

    if (dto.orgId) {
      const targetOrg = this.lmsStore.getOrganizationById(dto.orgId);
      if (!targetOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị đích.');
      }
      await scope.assertCanAccessOrg(
        targetOrg.id,
        targetOrg.materializedPath,
        `Chuyển chương trình ${existing.code} sang đơn vị ${targetOrg.code}`,
      );
    }

    const updated = await this.sprint2Store.updateProgram(id, {
      code: dto.code,
      name: dto.name,
      category: dto.category,
      programType: dto.programType,
      description: dto.description,
      orgId: dto.orgId,
      status: dto.status,
    });

    return this.mapProgramDto(updated);
  }

  // ===========================================================================
  // 2. MATERIALS (/materials)
  // ===========================================================================

  private mapMaterialDto(record: StoredMaterialRecord): MaterialDto {
    const org = this.lmsStore.getOrganizationById(record.orgId);
    const creator = record.createdBy ? this.lmsStore.findUserRecordById(record.createdBy) : undefined;

    return {
      id: record.id,
      orgId: record.orgId,
      orgCode: org?.code,
      orgName: org?.name,
      title: record.title,
      description: record.description,
      materialType: record.materialType,
      fileName: record.originalFilename,
      mimeType: record.mimeType,
      storageKey: record.storageKey,
      hlsManifestKey: record.hlsManifestKey,
      scormLaunchUrl: record.scormLaunchUrl,
      durationSeconds: record.durationSeconds,
      pageCount: record.pageCount,
      fileSizeBytes: record.fileSizeBytes,
      isShared: record.isShared,
      transcodeStatus: record.transcodeStatus,
      transcodeError: record.transcodeError,
      tags: [...record.tags],
      createdBy: record.createdBy,
      createdByName: creator?.fullName ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  public async requestUploadUrl(
    dto: RequestUploadUrlDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<UploadUrlResponseDto> {
    const targetOrgId = dto.orgId ?? auth.scopedOrgId;
    const org = this.lmsStore.getOrganizationById(targetOrgId);
    if (!org) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị sở hữu học liệu.');
    }

    await scope.assertCanAccessOrg(
      org.id,
      org.materializedPath,
      `Tải lên học liệu cho đơn vị ${org.code}`,
    );

    // Chặn phần mở rộng thực thi & kiểm tra dung lượng (2GB video/SCORM, 20MB PDF/Slide)
    this.minioStorage.validateUploadMetadata(dto.fileName, dto.materialType, dto.fileSizeBytes);

    const materialId = generateUuidV7();
    const storageKey = this.minioStorage.buildStorageKey(
      materialId,
      dto.materialType,
      dto.fileName,
    );

    const created = await this.sprint2Store.createMaterial({
      id: materialId,
      orgId: org.id,
      title: dto.title,
      description: dto.description ?? null,
      materialType: dto.materialType,
      storageKey,
      mimeType: dto.mimeType,
      originalFilename: dto.fileName,
      fileSizeBytes: dto.fileSizeBytes,
      isShared: dto.isShared ?? false,
      transcodeStatus: 'PENDING',
      tags: dto.tags ?? [],
      createdBy: auth.userId,
    });

    const presigned = this.minioStorage.generatePresignedUploadUrl(storageKey, dto.mimeType);

    return {
      materialId: created.id,
      uploadUrl: presigned.url,
      storageKey: created.storageKey,
      expiresInSeconds: presigned.expiresInSeconds,
      method: 'PUT',
      headers: presigned.headers,
      material: this.mapMaterialDto(created),
    };
  }

  public async finalizeMaterial(
    id: string,
    dto: FinalizeMaterialDto,
    scope: ScopeContext,
  ): Promise<MaterialDto> {
    const existing = this.sprint2Store.getMaterialById(id);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu cần hoàn tất tải lên.');
    }

    const org = this.lmsStore.getOrganizationById(existing.orgId);
    if (org) {
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Hoàn tất tải lên học liệu ${existing.title}`,
      );
    }

    if (dto.fileSizeBytes !== undefined) {
      this.minioStorage.assertFileSizeWithinLimit(existing.materialType, dto.fileSizeBytes);
    }

    if (dto.magicBytesHex) {
      this.minioStorage.validateMagicBytesHex(
        dto.magicBytesHex,
        existing.originalFilename ?? 'material.bin',
        existing.materialType,
      );
    }

    await this.sprint2Store.updateMaterial(id, {
      fileSizeBytes: dto.fileSizeBytes ?? existing.fileSizeBytes,
      durationSeconds: dto.durationSeconds !== undefined ? dto.durationSeconds : existing.durationSeconds,
      pageCount: dto.pageCount !== undefined ? dto.pageCount : existing.pageCount,
      metadata: {
        ...existing.metadata,
        ...(dto.checksumSha256 ? { checksumSha256: dto.checksumSha256 } : {}),
        finalizedAt: new Date().toISOString(),
      },
    });

    if (existing.materialType === 'VIDEO_HLS') {
      await this.mediaWorker.enqueueVideoTranscode(id, { awaitCompletion: true });
    } else if (existing.materialType === 'SCORM_12' || existing.materialType === 'SCORM_2004') {
      try {
        const zipBuffer = await this.minioStorage.downloadObject(existing.storageKey);
        const extraction = this.mediaWorker.validateAndExtractScormZip(zipBuffer, id);
        await this.sprint2Store.updateMaterial(id, {
          scormLaunchUrl: extraction.scormLaunchUrl,
          transcodeStatus: 'READY',
          transcodeError: null,
          metadata: {
            ...existing.metadata,
            zipSlipChecked: true,
            scormVersion: extraction.scormVersion,
            manifestTitle: extraction.manifestTitle,
            scormFileCount: extraction.fileCount,
            scormUncompressedBytes: extraction.totalUncompressedBytes,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.sprint2Store.updateMaterial(id, {
          transcodeStatus: 'FAILED',
          transcodeError: message,
          metadata: {
            ...existing.metadata,
            zipSlipChecked: false,
          },
        });
        throw error;
      }
    } else {
      await this.sprint2Store.updateMaterial(id, {
        transcodeStatus: 'READY',
        transcodeError: null,
      });
    }

    const updated = this.sprint2Store.getMaterialById(id)!;
    return this.mapMaterialDto(updated);
  }

  public listMaterials(
    query: ListMaterialsQueryDto,
    scope: ScopeContext,
  ): PaginatedResult<MaterialDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const searchNorm = normalizeVi(query.search);

    let items = this.sprint2Store.listMaterials().filter((m) => {
      if (m.isShared) return true;
      const org = this.lmsStore.getOrganizationById(m.orgId);
      if (!org) return false;
      return scope.canAccessOrg(org.id, org.materializedPath);
    });

    if (query.materialType) {
      items = items.filter((m) => m.materialType === query.materialType);
    }
    if (query.transcodeStatus) {
      items = items.filter((m) => m.transcodeStatus === query.transcodeStatus);
    }
    if (query.isShared !== undefined) {
      items = items.filter((m) => m.isShared === query.isShared);
    }
    if (query.orgId) {
      items = items.filter((m) => m.orgId === query.orgId);
    }
    if (searchNorm) {
      items = items.filter(
        (m) =>
          normalizeVi(m.title).includes(searchNorm) ||
          normalizeVi(m.description).includes(searchNorm) ||
          normalizeVi(m.originalFilename).includes(searchNorm) ||
          m.tags.some((t) => normalizeVi(t).includes(searchNorm)),
      );
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = items.slice((page - 1) * limit, page * limit).map((m) => this.mapMaterialDto(m));

    return paginated(sliced, { page, limit, totalItems: total, totalPages });
  }

  public async getMaterial(id: string, scope: ScopeContext): Promise<MaterialDto> {
    const material = this.sprint2Store.getMaterialById(id);
    if (!material) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu.');
    }

    if (!material.isShared) {
      const org = this.lmsStore.getOrganizationById(material.orgId);
      if (org) {
        await scope.assertCanAccessOrg(
          org.id,
          org.materializedPath,
          `Xem chi tiết học liệu nội bộ ${material.title}`,
        );
      }
    }

    return this.mapMaterialDto(material);
  }

  public async updateMaterial(
    id: string,
    dto: UpdateMaterialDto,
    scope: ScopeContext,
  ): Promise<MaterialDto> {
    const material = this.sprint2Store.getMaterialById(id);
    if (!material) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu.');
    }

    const org = this.lmsStore.getOrganizationById(material.orgId);
    if (org) {
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Cập nhật học liệu ${material.title}`,
      );
    }

    const updated = await this.sprint2Store.updateMaterial(id, {
      title: dto.title,
      description: dto.description,
      isShared: dto.isShared,
      tags: dto.tags,
    });
    return this.mapMaterialDto(updated);
  }

  public async deleteMaterial(
    id: string,
    scope: ScopeContext,
  ): Promise<{ deleted: boolean; id: string }> {
    const material = this.sprint2Store.getMaterialById(id);
    if (!material) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu.');
    }

    const org = this.lmsStore.getOrganizationById(material.orgId);
    if (org) {
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Xóa học liệu ${material.title}`,
      );
    }

    if (this.sprint2Store.isMaterialReferencedByAnyLesson(id)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        'Không thể xóa học liệu đang được gắn vào bài giảng của khóa học.',
      );
    }

    await this.sprint2Store.deleteMaterial(id);
    return { deleted: true, id };
  }

  // ===========================================================================
  // 3. SCORM SANDBOX STATIC SERVING (/scorm-sandbox/:materialId/*)
  // ===========================================================================

  public getScormSandboxAsset(materialId: string, wildcardPath: string): ScormStaticAsset {
    const rawPath = (wildcardPath || '').trim();
    if (
      !rawPath ||
      rawPath.includes('\0') ||
      rawPath.includes('\\') ||
      rawPath.startsWith('/') ||
      rawPath.split('/').some((seg) => seg === '..')
    ) {
      throw new AppException(
        'SCORM_ZIP_SLIP_DETECTED',
        'Đường dẫn tài nguyên SCORM không hợp lệ hoặc chứa ký tự vượt thư mục cô lập.',
      );
    }

    const material = this.sprint2Store.getMaterialById(materialId);
    if (!material) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy gói học liệu SCORM.');
    }

    const normalized = path.posix.normalize(rawPath).replace(/^\/+/, '');
    if (normalized.startsWith('..')) {
      throw new AppException(
        'SCORM_ZIP_SLIP_DETECTED',
        'Phát hiện truy cập vượt thư mục SCORM Sandbox.',
      );
    }

    const asset = this.minioStorage.getScormAsset(materialId, normalized);
    if (!asset) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy tài nguyên '${normalized}' trong gói SCORM.`,
      );
    }
    return asset;
  }

  // ===========================================================================
  // 4. COURSES (/courses)
  // ===========================================================================

  private evaluateLearnerCourseState(
    course: StoredCourseRecord,
    learnerId: string,
    courseClasses: StoredClassRecord[],
  ): {
    learnerStatus: LearnerCourseFilterStatus;
    learnerProgressPct: number;
    hasMandatoryEnrollment: boolean;
    hasOpenEnrollmentClass: boolean;
    isCompleted: boolean;
    isOverdue: boolean;
    isInProgress: boolean;
  } {
    const classMap = new Map(courseClasses.map((c) => [c.id, c]));
    const enrollments = this.sprint2Store
      .listEnrollmentsByLearner(learnerId)
      .filter((e) => classMap.has(e.classId) && e.status !== 'REJECTED' && e.status !== 'DROPPED');

    const nowMs = Date.now();
    const hasOpenEnrollmentClass = courseClasses.some((c) => c.status === 'OPEN_ENROLLMENT');
    const isCompleted = enrollments.some((e) => e.status === 'COMPLETED');
    const hasMandatoryEnrollment = enrollments.some((e) => e.isMandatory);

    const activeOrPending = enrollments.filter(
      (e) => e.status === 'ACTIVE' || e.status === 'PENDING_APPROVAL' || e.status === 'WAITLISTED',
    );

    const isOverdue =
      !isCompleted &&
      activeOrPending.some((e) => {
        const cls = classMap.get(e.classId);
        if (!cls) return false;
        const endMs = Date.parse(cls.endDate);
        return !Number.isNaN(endMs) && endMs < nowMs;
      });

    const isInProgress = !isCompleted && !isOverdue && activeOrPending.length > 0;

    let learnerProgressPct = 0;
    if (isCompleted) {
      learnerProgressPct = 100;
    } else if (enrollments.length > 0) {
      learnerProgressPct = Math.max(...enrollments.map((e) => e.progressPct));
    }

    let learnerStatus: LearnerCourseFilterStatus;
    if (isCompleted) {
      learnerStatus = 'COMPLETED';
    } else if (isOverdue) {
      learnerStatus = 'OVERDUE';
    } else if (isInProgress) {
      learnerStatus = 'IN_PROGRESS';
    } else if (course.isMandatory || hasMandatoryEnrollment) {
      learnerStatus = 'MANDATORY';
    } else if (hasOpenEnrollmentClass) {
      learnerStatus = 'OPEN_ENROLLMENT';
    } else {
      learnerStatus = 'NOT_ENROLLED';
    }

    return {
      learnerStatus,
      learnerProgressPct,
      hasMandatoryEnrollment,
      hasOpenEnrollmentClass,
      isCompleted,
      isOverdue,
      isInProgress,
    };
  }

  private mapClassSummaryDto(cls: StoredClassRecord, learnerId?: string): ClassDto {
    const course = this.sprint2Store.getCourseById(cls.courseId);
    const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
    const instructor = cls.instructorId
      ? this.lmsStore.findUserRecordById(cls.instructorId)
      : undefined;
    const counts = this.sprint2Store.countClassEnrollmentsByStatus(cls.id);
    const myEnrollment = learnerId
      ? this.sprint2Store.getEnrollmentByClassAndLearner(cls.id, learnerId)
      : undefined;

    return {
      id: cls.id,
      code: cls.code,
      courseId: cls.courseId,
      courseCode: course?.code,
      courseTitle: course?.title,
      planItemId: cls.planItemId,
      hostOrgId: cls.hostOrgId,
      hostOrgCode: hostOrg?.code,
      hostOrgName: hostOrg?.name,
      hostOrgPath: hostOrg?.materializedPath,
      instructorId: cls.instructorId,
      instructorName: instructor?.fullName ?? null,
      instructorEmail: instructor?.email ?? null,
      name: cls.name,
      deliveryMode: cls.deliveryMode,
      roomLocation: cls.roomLocation,
      meetingUrl: cls.meetingUrl,
      startDate: cls.startDate,
      endDate: cls.endDate,
      registrationDeadline: cls.registrationDeadline,
      maxLearners: cls.maxLearners,
      allowWaitlist: cls.allowWaitlist,
      enrollmentApprovalRequired: cls.enrollmentApprovalRequired,
      completionWeights: { ...cls.completionWeights },
      completionThresholds: { ...cls.completionThresholds },
      status: cls.status,
      enrolledCount: counts.active + counts.completed,
      activeCount: counts.active,
      pendingApprovalCount: counts.pendingApproval,
      waitlistedCount: counts.waitlisted,
      completedCount: counts.completed,
      myEnrollmentStatus: myEnrollment?.status ?? null,
      createdBy: cls.createdBy,
      createdAt: cls.createdAt,
      updatedAt: cls.updatedAt,
    };
  }

  private mapCourseDto(record: StoredCourseRecord, auth: AuthenticatedUserContext): CourseDto {
    const program = record.programId ? this.sprint2Store.getProgramById(record.programId) : undefined;
    const org = record.orgId ? this.lmsStore.getOrganizationById(record.orgId) : undefined;
    const creator = record.createdBy ? this.lmsStore.findUserRecordById(record.createdBy) : undefined;
    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(record.id);
    const lessonCount = chaptersTree.reduce((sum, ch) => sum + ch.lessons.length, 0);
    const courseClasses = this.sprint2Store.getClassesByCourseId(record.id);
    const openClassCount = courseClasses.filter((c) => c.status === 'OPEN_ENROLLMENT').length;
    const enrolledCount = courseClasses.reduce((sum, c) => {
      const counts = this.sprint2Store.countClassEnrollmentsByStatus(c.id);
      return sum + counts.active + counts.completed;
    }, 0);

    const learnerEval = this.evaluateLearnerCourseState(record, auth.userId, courseClasses);

    return {
      id: record.id,
      code: record.code,
      programId: record.programId,
      programCode: program?.code ?? null,
      programName: program?.name ?? null,
      programCategory: program?.category ?? null,
      orgId: record.orgId,
      orgName: org?.name ?? null,
      title: record.title,
      description: record.description,
      objectives: [...record.objectives],
      coverImageUrl: record.coverImageUrl,
      estimatedHours: record.estimatedHours,
      defaultDeliveryMode: record.defaultDeliveryMode,
      hasCertificate: record.hasCertificate,
      certValidityMonths: record.certValidityMonths,
      preventFastForward: record.preventFastForward,
      isMandatory: record.isMandatory,
      status: record.status,
      chapterCount: chaptersTree.length,
      lessonCount,
      openClassCount,
      enrolledCount,
      learnerStatus: learnerEval.learnerStatus,
      learnerProgressPct: learnerEval.learnerProgressPct,
      createdBy: record.createdBy,
      createdByName: creator?.fullName ?? null,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private mapCourseDetailDto(
    record: StoredCourseRecord,
    auth: AuthenticatedUserContext,
  ): CourseDetailDto {
    const base = this.mapCourseDto(record, auth);
    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(record.id);

    const chapters: CourseChapterDto[] = chaptersTree.map((ch) => ({
      id: ch.id,
      courseId: ch.courseId,
      chapterOrder: ch.chapterOrder,
      title: ch.title,
      unlockSequentially: ch.unlockSequentially,
      lessons: ch.lessons.map((les) => ({
        id: les.id,
        chapterId: les.chapterId,
        lessonOrder: les.lessonOrder,
        title: les.title,
        summaryHtml: les.summaryHtml,
        durationMinutes: les.durationMinutes,
        isMandatory: les.isMandatory,
        materials: les.materials.map((lm) => {
          const mat = this.sprint2Store.getMaterialById(lm.materialId);
          return {
            id: lm.id,
            lessonId: lm.lessonId,
            materialId: lm.materialId,
            sortOrder: lm.sortOrder,
            isRequired: lm.isRequired,
            material: mat
              ? {
                  id: mat.id,
                  title: mat.title,
                  materialType: mat.materialType,
                  durationSeconds: mat.durationSeconds,
                  pageCount: mat.pageCount,
                  fileSizeBytes: mat.fileSizeBytes,
                  transcodeStatus: mat.transcodeStatus,
                  hlsManifestKey: mat.hlsManifestKey,
                  scormLaunchUrl: mat.scormLaunchUrl,
                }
              : undefined,
          };
        }),
      })),
    }));

    const prerequisites: CoursePrerequisiteDto[] = this.sprint2Store
      .getCoursePrerequisites(record.id)
      .map((p) => {
        const prereqCourse = p.prereqCourseId
          ? this.sprint2Store.getCourseById(p.prereqCourseId)
          : undefined;
        return {
          id: p.id,
          courseId: p.courseId,
          prereqCourseId: p.prereqCourseId,
          prereqCourseCode: prereqCourse?.code ?? null,
          prereqCourseTitle: prereqCourse?.title ?? null,
          prereqCompetencyId: p.prereqCompetencyId,
          prereqCompetencyName: null,
          minCompetencyLevel: p.minCompetencyLevel,
        };
      });

    const courseClasses = this.sprint2Store.getClassesByCourseId(record.id);
    const openClasses = courseClasses
      .filter((c) => c.status === 'OPEN_ENROLLMENT' || c.status === 'IN_PROGRESS')
      .map((c) => this.mapClassSummaryDto(c, auth.userId));

    const instructorIds = new Set<string>();
    for (const c of courseClasses) {
      if (c.instructorId) instructorIds.add(c.instructorId);
    }
    if (record.createdBy && instructorIds.size === 0) {
      instructorIds.add(record.createdBy);
    }

    const instructors: CourseInstructorSummaryDto[] = [];
    for (const uid of instructorIds) {
      const user = this.lmsStore.findUserRecordById(uid);
      if (!user) continue;
      const pos = user.positionId ? this.lmsStore.getPositionById(user.positionId) : undefined;
      const org = this.lmsStore.getOrganizationById(user.orgId);
      instructors.push({
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        positionName: pos?.name ?? null,
        orgName: org?.name ?? null,
        avatarUrl: user.avatarUrl,
      });
    }

    return {
      ...base,
      chapters,
      prerequisites,
      openClasses,
      instructors,
    };
  }

  public listCourses(
    query: ListCoursesQueryDto,
    auth: AuthenticatedUserContext,
  ): PaginatedResult<CourseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const searchNorm = normalizeVi(query.search);

    let courses = this.sprint2Store.listCourses();

    // Học viên mặc định chỉ thấy các khóa PUBLISHED (trừ khi filter rõ status khác)
    if (query.status) {
      courses = courses.filter((c) => c.status === query.status);
    } else if (auth.activeRole === 'HV') {
      courses = courses.filter((c) => c.status === 'PUBLISHED');
    }

    if (query.programId) {
      courses = courses.filter((c) => c.programId === query.programId);
    }
    if (query.deliveryMode) {
      courses = courses.filter((c) => c.defaultDeliveryMode === query.deliveryMode);
    }
    if (query.hasCertificate !== undefined) {
      courses = courses.filter((c) => c.hasCertificate === query.hasCertificate);
    }

    if (query.learnerStatus) {
      courses = courses.filter((c) => {
        const courseClasses = this.sprint2Store.getClassesByCourseId(c.id);
        const evalState = this.evaluateLearnerCourseState(c, auth.userId, courseClasses);
        switch (query.learnerStatus) {
          case 'IN_PROGRESS':
            return evalState.isInProgress;
          case 'COMPLETED':
            return evalState.isCompleted;
          case 'OPEN_ENROLLMENT':
            return !evalState.isCompleted && !evalState.isInProgress && evalState.hasOpenEnrollmentClass;
          case 'NOT_ENROLLED':
            return !evalState.isCompleted && !evalState.isInProgress && !evalState.isOverdue;
          case 'MANDATORY':
            return (c.isMandatory || evalState.hasMandatoryEnrollment) && !evalState.isCompleted;
          case 'OVERDUE':
            return evalState.isOverdue;
          default:
            return true;
        }
      });
    }

    if (searchNorm) {
      courses = courses.filter((c) => {
        const program = c.programId ? this.sprint2Store.getProgramById(c.programId) : undefined;
        return (
          normalizeVi(c.code).includes(searchNorm) ||
          normalizeVi(c.title).includes(searchNorm) ||
          normalizeVi(c.description).includes(searchNorm) ||
          c.objectives.some((obj) => normalizeVi(obj).includes(searchNorm)) ||
          normalizeVi(program?.name).includes(searchNorm) ||
          normalizeVi(program?.category).includes(searchNorm)
        );
      });
    }

    const total = courses.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = courses
      .slice((page - 1) * limit, page * limit)
      .map((c) => this.mapCourseDto(c, auth));

    return paginated(sliced, { page, limit, totalItems: total, totalPages });
  }

  public getCourseDetail(id: string, auth: AuthenticatedUserContext): CourseDetailDto {
    const course = this.sprint2Store.getCourseById(id);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }
    return this.mapCourseDetailDto(course, auth);
  }

  public async createCourse(
    dto: CreateCourseDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<CourseDetailDto> {
    const targetOrgId = dto.orgId ?? auth.scopedOrgId;
    if (targetOrgId) {
      const org = this.lmsStore.getOrganizationById(targetOrgId);
      if (!org) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị sở hữu khóa học.');
      }
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Tạo khóa học ${dto.code} cho đơn vị ${org.code}`,
      );
    }

    if (dto.programId) {
      const prog = this.sprint2Store.getProgramById(dto.programId);
      if (!prog) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chương trình đào tạo.');
      }
    }

    this.validateSyllabusMaterialReferences(dto.chapters);

    const created = await this.sprint2Store.createCourse({
      code: dto.code,
      programId: dto.programId ?? null,
      orgId: targetOrgId ?? null,
      title: dto.title,
      description: dto.description ?? null,
      objectives: dto.objectives ?? [],
      coverImageUrl: dto.coverImageUrl ?? null,
      estimatedHours: dto.estimatedHours ?? 4,
      defaultDeliveryMode: dto.defaultDeliveryMode ?? 'ONLINE',
      hasCertificate: dto.hasCertificate ?? true,
      certValidityMonths: dto.certValidityMonths ?? null,
      preventFastForward: dto.preventFastForward ?? false,
      isMandatory: dto.isMandatory ?? false,
      status: dto.status ?? 'DRAFT',
      createdBy: auth.userId,
    });

    if (dto.prerequisites && dto.prerequisites.length > 0) {
      this.validatePrerequisiteCourseReferences(created.id, dto.prerequisites);
      await this.sprint2Store.replaceCoursePrerequisites(created.id, dto.prerequisites);
    }

    if (dto.chapters && dto.chapters.length > 0) {
      await this.sprint2Store.replaceCourseSyllabus(
        created.id,
        dto.chapters.map((ch, idx) => ({
          id: ch.id,
          chapterOrder: ch.chapterOrder ?? idx + 1,
          title: ch.title,
          unlockSequentially: ch.unlockSequentially ?? true,
          lessons: (ch.lessons ?? []).map((les, lIdx) => ({
            id: les.id,
            lessonOrder: les.lessonOrder ?? lIdx + 1,
            title: les.title,
            summaryHtml: les.summaryHtml ?? null,
            durationMinutes: les.durationMinutes ?? null,
            isMandatory: les.isMandatory ?? true,
            materials: (les.materials ?? []).map((m, mIdx) => ({
              id: m.id,
              materialId: m.materialId,
              sortOrder: m.sortOrder ?? mIdx + 1,
              isRequired: m.isRequired ?? true,
            })),
          })),
        })),
      );
    }

    return this.mapCourseDetailDto(created, auth);
  }

  public async updateCourse(
    id: string,
    dto: UpdateCourseDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<CourseDetailDto> {
    const existing = this.sprint2Store.getCourseById(id);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học.');
    }

    if (existing.orgId) {
      const existingOrg = this.lmsStore.getOrganizationById(existing.orgId);
      if (existingOrg) {
        await scope.assertCanAccessOrg(
          existingOrg.id,
          existingOrg.materializedPath,
          `Cập nhật khóa học ${existing.code}`,
        );
      }
    }

    if (dto.orgId) {
      const targetOrg = this.lmsStore.getOrganizationById(dto.orgId);
      if (!targetOrg) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy đơn vị đích.');
      }
      await scope.assertCanAccessOrg(
        targetOrg.id,
        targetOrg.materializedPath,
        `Chuyển khóa học ${existing.code} sang đơn vị ${targetOrg.code}`,
      );
    }

    if (dto.programId) {
      const prog = this.sprint2Store.getProgramById(dto.programId);
      if (!prog) {
        throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy chương trình đào tạo.');
      }
    }

    this.validateSyllabusMaterialReferences(dto.chapters);

    const updated = await this.sprint2Store.updateCourse(id, {
      code: dto.code,
      programId: dto.programId,
      orgId: dto.orgId,
      title: dto.title,
      description: dto.description,
      objectives: dto.objectives,
      coverImageUrl: dto.coverImageUrl,
      estimatedHours: dto.estimatedHours,
      defaultDeliveryMode: dto.defaultDeliveryMode,
      hasCertificate: dto.hasCertificate,
      certValidityMonths: dto.certValidityMonths,
      preventFastForward: dto.preventFastForward,
      isMandatory: dto.isMandatory,
      status: dto.status,
    });

    if (dto.prerequisites !== undefined) {
      this.validatePrerequisiteCourseReferences(id, dto.prerequisites);
      await this.sprint2Store.replaceCoursePrerequisites(id, dto.prerequisites);
    }

    if (dto.chapters !== undefined) {
      await this.sprint2Store.replaceCourseSyllabus(
        id,
        dto.chapters.map((ch, idx) => ({
          id: ch.id,
          chapterOrder: ch.chapterOrder ?? idx + 1,
          title: ch.title,
          unlockSequentially: ch.unlockSequentially ?? true,
          lessons: (ch.lessons ?? []).map((les, lIdx) => ({
            id: les.id,
            lessonOrder: les.lessonOrder ?? lIdx + 1,
            title: les.title,
            summaryHtml: les.summaryHtml ?? null,
            durationMinutes: les.durationMinutes ?? null,
            isMandatory: les.isMandatory ?? true,
            materials: (les.materials ?? []).map((m, mIdx) => ({
              id: m.id,
              materialId: m.materialId,
              sortOrder: m.sortOrder ?? mIdx + 1,
              isRequired: m.isRequired ?? true,
            })),
          })),
        })),
      );
    }

    return this.mapCourseDetailDto(updated, auth);
  }

  private validatePrerequisiteCourseReferences(
    courseId: string,
    prerequisites: Array<{ prereqCourseId?: string | null }>,
  ): void {
    for (const p of prerequisites) {
      if (!p.prereqCourseId) continue;
      if (p.prereqCourseId === courseId) {
        throw new AppException(
          'VALIDATION_ERROR',
          'Khóa học không thể chọn chính nó làm điều kiện tiên quyết.',
        );
      }
      if (!this.sprint2Store.getCourseById(p.prereqCourseId)) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy khóa học tiên quyết (${p.prereqCourseId}).`,
        );
      }
    }
  }

  private validateSyllabusMaterialReferences(
    chapters?: CreateCourseDto['chapters'],
  ): void {
    if (!chapters) return;
    for (const ch of chapters) {
      for (const les of ch.lessons ?? []) {
        for (const m of les.materials ?? []) {
          if (!this.sprint2Store.getMaterialById(m.materialId)) {
            throw new AppException(
              'RESOURCE_NOT_FOUND',
              `Không tìm thấy học liệu (${m.materialId}) gắn trong bài '${les.title}'.`,
            );
          }
        }
      }
    }
  }
}
