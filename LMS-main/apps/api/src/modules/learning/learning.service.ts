import { Injectable } from '@nestjs/common';
import {
  AssignmentSummaryDto,
  CourseLearningStateDto,
  CreateLessonNoteDto,
  CreateLessonNoteSchema,
  LearnerDashboardDto,
  LearnerRecentCourseDto,
  LearnerUpcomingAssignmentDto,
  LearningChapterDto,
  LearningLessonDto,
  LearningLessonMaterialDto,
  LessonNoteDto,
  LessonProgressDto,
  ListScheduleQuerySchema,
  MANDATORY_VIDEO_COMPLETION_MIN_PCT,
  MANDATORY_VIDEO_MAX_PLAYBACK_RATE,
  MarkLessonCompletedDto,
  MarkLessonCompletedResponseDto,
  MarkLessonCompletedSchema,
  OpsDashboardDto,
  OpsPendingEnrollmentItemDto,
  OpsPendingGradingItemDto,
  OpsRecentClassDto,
  ScheduleEventDto,
  ScormAttemptStateDto,
  ScormCommitDto,
  ScormCommitResponseDto,
  ScormCommitSchema,
  ScormStateQuerySchema,
  ScormStateQueryDto,
  ScormVersion,
  UpdateLessonNoteDto,
  UpdateLessonNoteSchema,
  VideoHeartbeatDto,
  VideoHeartbeatResponseDto,
  VideoHeartbeatSchema,
} from '@lms/shared-types';
import { AuthenticatedUserContext, ScopeContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { GamificationService } from '../phase3/gamification.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import {
  StoredClassEnrollmentRecord,
  StoredClassRecord,
  StoredMaterialRecord,
} from '../../storage/sprint2-seed-data';
import { ChapterWithLessonsTree, Sprint2StoreService } from '../../storage/sprint2-store.service';
import {
  StoredLessonNoteRecord,
  StoredLessonProgressRecord,
} from '../../storage/sprint3-seed-data';
import { Sprint3StoreService } from '../../storage/sprint3-store.service';
import {
  MAX_FAST_FORWARD_LEAD_SECONDS,
  MAX_HEARTBEAT_SEGMENT_SECONDS,
  mergeWatchedIntervals,
  NORMAL_VIDEO_COMPLETION_MIN_PCT,
} from './video-progress.util';

interface FlattenedLessonEntry {
  chapterIndex: number;
  lessonIndex: number;
  chapterId: string;
  chapterUnlockSequentially: boolean;
  lessonId: string;
  lessonTitle: string;
  isMandatory: boolean;
  durationMinutes: number | null;
  materialIds: string[];
}

const VALID_SCORM_STATUSES = new Set([
  'not attempted',
  'incomplete',
  'completed',
  'passed',
  'failed',
  'browsed',
  'unknown',
]);

type StoredScormAttempt = Pick<ScormAttemptStateDto, 'cmiData' | 'lessonStatus' | 'scoreRaw' | 'updatedAt'>;

function scormAttemptsByMaterial(record: StoredLessonProgressRecord | undefined) {
  const data = record?.scormCmiData;
  if (data?.format === 'by-material-v1' && data.byMaterial && typeof data.byMaterial === 'object') {
    return data.byMaterial as Record<string, StoredScormAttempt>;
  }
  return null;
}

@Injectable()
export class LearningService {
  private readonly pendingScormCommits = new Map<string, Promise<ScormCommitResponseDto>>();

  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly sprint3Store: Sprint3StoreService,
    private readonly gamification: GamificationService,
  ) {}

  private async awardCompletedLesson(
    progress: StoredLessonProgressRecord,
    lesson: FlattenedLessonEntry,
    auth: AuthenticatedUserContext,
  ): Promise<number> {
    if (progress.status === 'COMPLETED') {
      return this.gamification.lessonCompleted({
        learnerId: auth.userId,
        orgId: auth.orgId,
        lessonId: lesson.lessonId,
        title: lesson.lessonTitle,
      });
    }
    return 0;
  }

  // ===========================================================================
  // Helpers nội bộ
  // ===========================================================================

  private parseWithZod<T>(
    schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ path: Array<string | number>; message: string }> } } },
    payload: unknown,
  ): T {
    const parsed = schema.safeParse(payload ?? {});
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppException(
        'VALIDATION_ERROR',
        first?.message || 'Dữ liệu đầu vào không hợp lệ.',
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

  private resolveHlsManifestUrl(material: StoredMaterialRecord): string | null {
    if (!material.hlsManifestKey) return null;
    if (/^https?:\/\//i.test(material.hlsManifestKey) || material.hlsManifestKey.startsWith('/')) {
      return material.hlsManifestKey;
    }
    const base = (process.env.MEDIA_PUBLIC_BASE_URL || '/media').replace(/\/+$/, '');
    return `${base}/${material.hlsManifestKey.replace(/^\/+/, '')}`;
  }

  private resolveDownloadUrl(material: StoredMaterialRecord): string | null {
    if (!material.storageKey) return null;
    if (/^https?:\/\//i.test(material.storageKey) || material.storageKey.startsWith('/')) {
      return material.storageKey;
    }
    const base = (process.env.MEDIA_PUBLIC_BASE_URL || '/media').replace(/\/+$/, '');
    return `${base}/${material.storageKey.replace(/^\/+/, '')}`;
  }

  private resolveScormVersion(material: StoredMaterialRecord): ScormVersion | null {
    if (material.materialType === 'SCORM_12') return 'SCORM_12';
    if (material.materialType === 'SCORM_2004') return 'SCORM_2004';
    return null;
  }

  private mapLessonProgressDto(
    enrollmentId: string,
    lessonId: string,
    primaryMaterialId: string | null,
    record: StoredLessonProgressRecord | undefined,
    fallbackDurationSeconds: number | null,
  ): LessonProgressDto {
    if (!record) {
      return {
        enrollmentId,
        lessonId,
        materialId: primaryMaterialId,
        status: 'NOT_STARTED',
        progressPct: 0,
        watchedSeconds: 0,
        watchedIntervals: [],
        maxWatchedSecond: 0,
        lastPositionSec: 0,
        durationSeconds: fallbackDurationSeconds,
        isCompleted: false,
        completedAt: null,
        updatedAt: null,
      };
    }

    return {
      id: record.id,
      enrollmentId: record.enrollmentId,
      lessonId: record.lessonId,
      materialId: primaryMaterialId,
      status: record.status,
      progressPct: record.completionPercent,
      watchedSeconds: record.watchedSeconds,
      watchedIntervals: record.watchedIntervals.map(([s, e]) => [s, e]),
      maxWatchedSecond: record.maxReachedSeconds,
      lastPositionSec: record.lastPositionSeconds,
      durationSeconds: record.durationSeconds || fallbackDurationSeconds,
      isCompleted: record.status === 'COMPLETED',
      completedAt: record.completedAt,
      updatedAt: record.updatedAt,
    };
  }

  private mapScormAttemptStateDto(
    enrollmentId: string,
    lessonId: string,
    materialId: string,
    scormVersion: ScormVersion,
    record: StoredLessonProgressRecord | undefined,
    legacyMaterialId: string | undefined,
  ): ScormAttemptStateDto | null {
    if (!record) return null;
    let cmi = record.scormCmiData ?? {};
    let lessonStatus = record.scormLessonStatus;
    let scoreRaw = record.scormScoreRaw;
    let updatedAt = record.updatedAt;
    const byMaterial = scormAttemptsByMaterial(record);
    if (byMaterial) {
      const saved = byMaterial[materialId];
      if (!saved) return null;
      cmi = saved.cmiData;
      lessonStatus = saved.lessonStatus;
      scoreRaw = saved.scoreRaw;
      updatedAt = saved.updatedAt ?? record.updatedAt;
    } else if (legacyMaterialId !== materialId ||
      (Object.keys(cmi).length === 0 && lessonStatus === null && scoreRaw === null)) {
      return null;
    }
    const location = cmi[scormVersion === 'SCORM_12' ? 'cmi.core.lesson_location' : 'cmi.location'];
    const lessonLocation = typeof location === 'string' ? location : null;

    const suspendData =
      typeof cmi['cmi.suspend_data'] === 'string' ? cmi['cmi.suspend_data'] : null;

    return {
      id: record.id,
      enrollmentId,
      lessonId,
      materialId,
      scormVersion,
      attemptNo: 1,
      lessonStatus,
      lessonLocation,
      scoreRaw,
      suspendData,
      cmiData: { ...cmi },
      updatedAt,
    };
  }

  private mapLessonNoteDto(record: StoredLessonNoteRecord): LessonNoteDto {
    return {
      id: record.id,
      enrollmentId: record.enrollmentId,
      lessonId: record.lessonId,
      videoTimestampSec: record.timestampSeconds,
      content: record.content,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  private flattenCourseLessons(chapters: ChapterWithLessonsTree[]): FlattenedLessonEntry[] {
    const flat: FlattenedLessonEntry[] = [];
    chapters.forEach((chapter, chapterIndex) => {
      chapter.lessons.forEach((lesson, lessonIndex) => {
        flat.push({
          chapterIndex,
          lessonIndex,
          chapterId: chapter.id,
          chapterUnlockSequentially: chapter.unlockSequentially,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          isMandatory: lesson.isMandatory,
          durationMinutes: lesson.durationMinutes,
          materialIds: lesson.materials.map((m) => m.materialId),
        });
      });
    });
    return flat;
  }

  /**
   * Tính trạng thái mở khóa tuần tự cho từng bài học trong khóa học.
   * Bài đầu tiên luôn mở; bài thứ i mở khi chương không bật `unlockSequentially`
   * HOẶC bài i-1 đã `COMPLETED` (hoặc chính bài i đã `COMPLETED`).
   */
  private computeLessonUnlockMap(
    flatLessons: FlattenedLessonEntry[],
    progressByLessonId: Map<string, StoredLessonProgressRecord>,
  ): Map<string, boolean> {
    const unlockMap = new Map<string, boolean>();
    let prevCompleted = true;

    for (let i = 0; i < flatLessons.length; i += 1) {
      const entry = flatLessons[i];
      const prog = progressByLessonId.get(entry.lessonId);
      const isCompleted = prog?.status === 'COMPLETED';
      const isUnlocked =
        i === 0 || !entry.chapterUnlockSequentially || prevCompleted || isCompleted;
      unlockMap.set(entry.lessonId, isUnlocked);
      prevCompleted = isCompleted;
    }

    return unlockMap;
  }

  public resolveOfflineLesson(enrollmentId: string, lessonId: string, auth: AuthenticatedUserContext) {
    const enrollment = this.assertActiveEnrollmentForLearner(
      this.sprint2Store.getEnrollmentById(enrollmentId), auth,
    );
    const cls = this.sprint2Store.getClassById(enrollment.classId);
    if (!cls || cls.status === 'DRAFT' || cls.status === 'CANCELLED') {
      throw new AppException('ENROLLMENT_NOT_ACTIVE');
    }
    const lessons = this.flattenCourseLessons(this.sprint2Store.getCourseChaptersWithLessons(cls.courseId));
    const lesson = lessons.find((item) => item.lessonId === lessonId);
    if (!lesson) throw new AppException('RESOURCE_NOT_FOUND');
    const progress = new Map(this.sprint3Store.listLessonProgressByEnrollment(enrollmentId)
      .map((entry) => [entry.lessonId, entry]));
    if (!this.computeLessonUnlockMap(lessons, progress).get(lessonId)) {
      throw new AppException('LESSON_LOCKED_SEQUENTIAL');
    }
    return { cls, lesson, progress: progress.get(lessonId) };
  }

  private findNextLessonId(flatLessons: FlattenedLessonEntry[], currentLessonId: string): string | null {
    const idx = flatLessons.findIndex((l) => l.lessonId === currentLessonId);
    if (idx < 0 || idx + 1 >= flatLessons.length) return null;
    return flatLessons[idx + 1].lessonId;
  }

  private async recalculateEnrollmentProgress(
    enrollment: StoredClassEnrollmentRecord,
    courseId: string,
  ): Promise<number> {
    const chapters = this.sprint2Store.getCourseChaptersWithLessons(courseId);
    const flatLessons = this.flattenCourseLessons(chapters);
    if (flatLessons.length === 0) return enrollment.progressPct;

    const progressList = this.sprint3Store.listLessonProgressByEnrollment(enrollment.id);
    const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));

    let totalPct = 0;
    for (const les of flatLessons) {
      const p = progressByLesson.get(les.lessonId);
      if (p) {
        totalPct += p.status === 'COMPLETED' ? 100 : Math.min(100, Math.max(0, p.completionPercent));
      }
    }

    const avgPct = Math.min(100, Math.max(0, Math.round((totalPct / flatLessons.length) * 100) / 100));
    await this.sprint2Store.updateEnrollment(enrollment.id, {
      progressPct: avgPct,
    });
    return avgPct;
  }

  private assertActiveEnrollmentForLearner(
    enrollment: StoredClassEnrollmentRecord | undefined,
    auth: AuthenticatedUserContext,
  ): StoredClassEnrollmentRecord {
    if (!enrollment) {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        'Bạn chưa ghi danh hoặc hồ sơ ghi danh chưa được kích hoạt cho lớp học này.',
      );
    }
    if (enrollment.learnerId !== auth.userId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Hồ sơ ghi danh này thuộc về học viên khác. Bạn không có quyền truy cập.',
      );
    }
    if (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED') {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        `Hồ sơ ghi danh hiện đang ở trạng thái '${enrollment.status}', chưa được kích hoạt học tập (ACTIVE).`,
      );
    }
    return enrollment;
  }

  private getVisibleClassesForOps(
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): StoredClassRecord[] {
    const allClasses = this.sprint2Store.listClasses();
    if (scope.dataScope === 'A') {
      return allClasses;
    }
    if (scope.dataScope === 'T') {
      return allClasses.filter((cls) => {
        const org = this.lmsStore.getOrganizationById(cls.hostOrgId);
        return org ? scope.canAccessOrg(org.id, org.materializedPath) : false;
      });
    }
    if (scope.dataScope === 'O') {
      if (auth.activeRole === 'GV') {
        return allClasses.filter((cls) => cls.instructorId === auth.userId);
      }
      return allClasses.filter((cls) => cls.hostOrgId === auth.scopedOrgId);
    }
    return [];
  }

  private buildScheduleEventsForClasses(
    classIds: string[],
    filters?: { from?: string; to?: string; eventType?: ScheduleEventDto['eventType'] },
  ): ScheduleEventDto[] {
    if (classIds.length === 0) return [];
    const visibleClasses = classIds.map((id) => this.sprint2Store.getClassById(id))
      .filter((cls): cls is StoredClassRecord => Boolean(cls));
    const classesById = new Map(visibleClasses.map((cls) => [cls.id, cls]));
    const classesByCourse = new Map(visibleClasses.map((cls) => [cls.courseId, cls]));
    const events: ScheduleEventDto[] = [];
    const coveredAssignmentIds = new Set<string>();

    // 1. Lấy các buổi học / lịch từ bảng class_sessions
    const sessions = this.sprint3Store.listClassSessions({
      classIds,
      from: filters?.from,
      to: filters?.to,
      sessionType: filters?.eventType,
    });

    for (const s of sessions) {
      const cls = classesById.get(s.classId);
      const course = cls ? this.sprint2Store.getCourseById(cls.courseId) : undefined;
      const instructor = s.instructorId
        ? this.lmsStore.findUserRecordById(s.instructorId)
        : cls?.instructorId
          ? this.lmsStore.findUserRecordById(cls.instructorId)
          : undefined;

      const isUrl = Boolean(s.locationOrUrl && /^https?:\/\//i.test(s.locationOrUrl));
      const isAppRoute = Boolean(s.locationOrUrl && s.locationOrUrl.startsWith('/'));

      let linkedAssignmentId: string | null = null;
      if (s.sessionType === 'ASSIGNMENT_DEADLINE' && s.locationOrUrl) {
        const match = s.locationOrUrl.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
        if (match) {
          linkedAssignmentId = match[1];
          coveredAssignmentIds.add(linkedAssignmentId);
        }
      }

      events.push({
        id: s.id,
        eventType: s.sessionType,
        title: s.title,
        description: s.description,
        startAt: s.startAt,
        endAt: s.endAt,
        allDay: false,
        classId: s.classId,
        classCode: cls?.code ?? null,
        className: cls?.name ?? null,
        courseId: course?.id ?? null,
        courseTitle: course?.title ?? null,
        assignmentId: linkedAssignmentId,
        examSessionId: null,
        roomLocation: !isUrl && !isAppRoute ? s.locationOrUrl : null,
        meetingUrl: isUrl ? s.locationOrUrl : null,
        instructorName: instructor?.fullName ?? null,
        actionUrl: linkedAssignmentId
          ? `/learner/assignments/${linkedAssignmentId}`
          : isAppRoute || isUrl
          ? s.locationOrUrl
          : cls ? `/learner/courses/${cls.courseId}/learn?classId=${cls.id}` : null,
        status: cls?.status ?? null,
      });
    }

    // 2. Bổ sung deadline bài tự luận chưa có trong class_sessions
    if (!filters?.eventType || filters.eventType === 'ASSIGNMENT_DEADLINE') {
      const fromMs = filters?.from ? Date.parse(filters.from) : NaN;
      const toMs = filters?.to ? Date.parse(filters.to) : NaN;

      const allAssignments = this.sprint3Store.listAssignments();
      for (const asg of allAssignments) {
        const cls = asg.classId ? classesById.get(asg.classId) : classesByCourse.get(asg.courseId);
        if (!cls || !asg.dueAt || coveredAssignmentIds.has(asg.id)) continue;

        const dueMs = Date.parse(asg.dueAt);
        if (Number.isFinite(fromMs) && dueMs < fromMs) continue;
        if (Number.isFinite(toMs) && dueMs > toMs) continue;

        const course = this.sprint2Store.getCourseById(asg.courseId);
        const instructor = cls?.instructorId
          ? this.lmsStore.findUserRecordById(cls.instructorId)
          : undefined;

        events.push({
          id: `asg-deadline-${asg.id}`,
          eventType: 'ASSIGNMENT_DEADLINE',
          title: `Hạn nộp: ${asg.title}`,
          description: null,
          startAt: asg.dueAt,
          endAt: asg.dueAt,
          allDay: false,
          classId: cls.id,
          classCode: cls.code,
          className: cls.name,
          courseId: asg.courseId,
          courseTitle: course?.title ?? null,
          assignmentId: asg.id,
          examSessionId: null,
          roomLocation: null,
          meetingUrl: null,
          instructorName: instructor?.fullName ?? null,
          actionUrl: `/learner/assignments/${asg.id}`,
          status: cls?.status ?? null,
        });
      }
    }

    events.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
    return events;
  }

  // ===========================================================================
  // 1. GET /learning/dashboard (Học viên)
  // ===========================================================================

  public getLearnerDashboard(auth: AuthenticatedUserContext): LearnerDashboardDto {
    const enrollments = this.sprint2Store.listEnrollmentsByLearner(auth.userId);
    const activeOrCompleted = enrollments.filter(
      (e) => e.status === 'ACTIVE' || e.status === 'COMPLETED',
    );

    const inProgressCount = enrollments.filter((e) => e.status === 'ACTIVE').length;
    const completedCount = enrollments.filter((e) => e.status === 'COMPLETED').length;

    let totalWatchedSeconds = 0;
    let mandatoryCount = 0;
    let mandatoryPendingCount = 0;
    let mandatoryProgressSum = 0;
    let allProgressSum = 0;

    const recentCourses: LearnerRecentCourseDto[] = [];
    const enrolledClassIds: string[] = [];

    for (const enr of activeOrCompleted) {
      const cls = this.sprint2Store.getClassById(enr.classId);
      if (!cls) continue;
      const course = this.sprint2Store.getCourseById(cls.courseId);
      if (!course) continue;

      enrolledClassIds.push(cls.id);

      const chapters = this.sprint2Store.getCourseChaptersWithLessons(course.id);
      const flatLessons = this.flattenCourseLessons(chapters);
      const progressList = this.sprint3Store.listLessonProgressByEnrollment(enr.id);
      const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));

      let enrollmentWatchedSec = 0;
      let latestAccessedAt: string | null = null;

      for (const p of progressList) {
        enrollmentWatchedSec += p.watchedSeconds;
        if (!latestAccessedAt || p.updatedAt > latestAccessedAt) {
          latestAccessedAt = p.updatedAt;
        }
      }

      if (enrollmentWatchedSec > 0) {
        totalWatchedSeconds += enrollmentWatchedSec;
      } else if (enr.progressPct > 0 && course.estimatedHours > 0) {
        totalWatchedSeconds += Math.round(course.estimatedHours * 3600 * (enr.progressPct / 100));
      }

      const completedLessonsCount = flatLessons.filter(
        (l) => progressByLesson.get(l.lessonId)?.status === 'COMPLETED',
      ).length;

      const isMandatory = enr.isMandatory || course.isMandatory;
      if (isMandatory) {
        mandatoryCount += 1;
        mandatoryProgressSum += enr.status === 'COMPLETED' ? 100 : enr.progressPct;
        if (enr.status !== 'COMPLETED') {
          mandatoryPendingCount += 1;
        }
      }
      allProgressSum += enr.status === 'COMPLETED' ? 100 : enr.progressPct;

      let resumeLesson: FlattenedLessonEntry | null = null;
      if (enr.status === 'ACTIVE') {
        const unlocked = this.computeLessonUnlockMap(flatLessons, progressByLesson);
        const remaining = flatLessons.filter((lesson) =>
          unlocked.get(lesson.lessonId) && progressByLesson.get(lesson.lessonId)?.status !== 'COMPLETED',
        );
        if (remaining.length > 0) {
          // Ưu tiên bài đang học dở gần nhất, sau đó chọn bài chưa học đầu tiên đã mở khóa.
          resumeLesson = remaining.reduce((current, lesson) => {
            const progress = progressByLesson.get(lesson.lessonId);
            const currentProgress = progressByLesson.get(current.lessonId);
            return progress?.status === 'IN_PROGRESS' &&
              (currentProgress?.status !== 'IN_PROGRESS' || progress.updatedAt > currentProgress.updatedAt)
              ? lesson : current;
          });
        }
      }

      recentCourses.push({
        enrollmentId: enr.id,
        classId: cls.id,
        classCode: cls.code,
        className: cls.name,
        courseId: course.id,
        courseCode: course.code,
        courseTitle: course.title,
        coverImageUrl: course.coverImageUrl,
        deliveryMode: cls.deliveryMode,
        isMandatory,
        preventFastForward: course.preventFastForward,
        progressPct: enr.progressPct,
        completedLessonsCount,
        totalLessonsCount: flatLessons.length,
        lastLessonId: resumeLesson?.lessonId ?? null,
        lastLessonTitle: resumeLesson?.lessonTitle ?? null,
        lastAccessedAt: latestAccessedAt ?? enr.enrolledAt,
        endDate: cls.endDate,
      });
    }

    recentCourses.sort((a, b) =>
      (b.lastAccessedAt ?? '').localeCompare(a.lastAccessedAt ?? ''),
    );

    const accumulatedHours = Math.round((totalWatchedSeconds / 3600) * 10) / 10;
    const competencyCompliancePct =
      mandatoryCount > 0
        ? Math.round(mandatoryProgressSum / mandatoryCount)
        : activeOrCompleted.length > 0
          ? Math.round(allProgressSum / activeOrCompleted.length)
          : 0;

    const activeClasses = enrollments
      .filter((enrollment) => enrollment.status === 'ACTIVE')
      .map((enrollment) => this.sprint2Store.getClassById(enrollment.classId))
      .filter((cls): cls is StoredClassRecord => Boolean(cls));
    const classesById = new Map(activeClasses.map((cls) => [cls.id, cls]));
    const classesByCourse = new Map(activeClasses.map((cls) => [cls.courseId, cls]));
    const submissionsByAsgId = new Map(
      this.sprint3Store
        .listSubmissionsByLearner(auth.userId)
        .map((s) => [s.assignmentId, s]),
    );
    const nowMs = Date.now();

    const upcomingAssignments: LearnerUpcomingAssignmentDto[] = this.sprint3Store
      .listAssignments()
      .flatMap((a) => {
        const cls = a.classId ? classesById.get(a.classId) : classesByCourse.get(a.courseId);
        const sub = submissionsByAsgId.get(a.id);
        if (!cls || !a.dueAt || Date.parse(a.dueAt) < nowMs ||
            sub?.status === 'SUBMITTED' || sub?.status === 'GRADED') return [];
        const course = this.sprint2Store.getCourseById(a.courseId);
        return [{
          id: a.id,
          classId: cls.id,
          classCode: cls.code,
          className: cls.name,
          courseTitle: course?.title ?? '',
          lessonId: a.lessonId,
          title: a.title,
          dueAt: a.dueAt,
          submissionStatus: sub?.status ?? null,
          score: sub?.score ?? null,
          maxScore: a.maxScore,
          isOverdue: false,
        }];
      })
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

    const upcomingSchedule = this.buildScheduleEventsForClasses(enrolledClassIds, {
      from: new Date(nowMs).toISOString(),
    });

    return {
      kpis: {
        inProgressCount,
        completedCount,
        accumulatedHours,
        competencyCompliancePct,
        averageProgressPct: activeOrCompleted.length ? Math.round(allProgressSum / activeOrCompleted.length) : 0,
        upcomingExamsCount: upcomingSchedule.filter((event) => event.eventType === 'EXAM_REMINDER').length,
        mandatoryPendingCount,
        upcomingAssignmentsCount: upcomingAssignments.length,
        upcomingEventsCount: upcomingSchedule.length,
      },
      recentCourses,
      upcomingAssignments,
      upcomingSchedule: upcomingSchedule.slice(0, 10),
      generatedAt: new Date().toISOString(),
    };
  }

  // ===========================================================================
  // 2. GET /learning/ops-dashboard (GV / CBQL / AD theo DataScopeGuard)
  // ===========================================================================

  public getOpsDashboard(
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): OpsDashboardDto {
    const visibleClasses = this.getVisibleClassesForOps(auth, scope);
    const visibleClassIds = new Set(visibleClasses.map((c) => c.id));

    const allAssignments = this.sprint3Store.listAssignments();
    const assignmentById = new Map(allAssignments.map((a) => [a.id, a]));
    const allSubmissions = this.sprint3Store.listAllSubmissions();

    const activeClassesCount = visibleClasses.filter(
      (c) => c.status === 'OPEN_ENROLLMENT' || c.status === 'IN_PROGRESS',
    ).length;

    const uniqueLearnerIds = new Set<string>();
    const pendingEnrollments: OpsPendingEnrollmentItemDto[] = [];
    const pendingGradingSubmissions: OpsPendingGradingItemDto[] = [];
    const recentClasses: OpsRecentClassDto[] = [];

    let totalProgressSum = 0;
    let totalProgressCount = 0;

    // Thu thập các bài nộp đang chờ chấm (status === 'SUBMITTED') thuộc lớp trong phạm vi
    const pendingGradingCountByClass = new Map<string, number>();
    for (const sub of allSubmissions) {
      if (sub.status !== 'SUBMITTED') continue;
      const asg = assignmentById.get(sub.assignmentId);
      if (!asg || !asg.classId || !visibleClassIds.has(asg.classId)) continue;

      pendingGradingCountByClass.set(
        asg.classId,
        (pendingGradingCountByClass.get(asg.classId) ?? 0) + 1,
      );

      const cls = this.sprint2Store.getClassById(asg.classId);
      const learner = this.lmsStore.findUserRecordById(sub.learnerId);
      const learnerOrg = learner?.orgId
        ? this.lmsStore.getOrganizationById(learner.orgId)
        : undefined;

      pendingGradingSubmissions.push({
        submissionId: sub.id,
        assignmentId: asg.id,
        assignmentTitle: asg.title,
        classId: asg.classId,
        classCode: cls?.code ?? '',
        className: cls?.name ?? '',
        enrollmentId: sub.enrollmentId,
        learnerId: sub.learnerId,
        learnerFullName: learner?.fullName ?? 'Học viên',
        learnerEmployeeCode: learner?.employeeCode ?? null,
        learnerOrgName: learnerOrg?.name ?? null,
        submittedAt: sub.submittedAt ?? sub.updatedAt,
        dueAt: asg.dueAt,
        maxScore: asg.maxScore,
        status: sub.status,
      });
    }

    pendingGradingSubmissions.sort(
      (a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt),
    );

    for (const cls of visibleClasses) {
      const course = this.sprint2Store.getCourseById(cls.courseId);
      const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
      const instructor = cls.instructorId
        ? this.lmsStore.findUserRecordById(cls.instructorId)
        : undefined;
      const enrollments = this.sprint2Store.listEnrollmentsByClass(cls.id);

      let activeCount = 0;
      let pendingApprovalCount = 0;
      let classProgressSum = 0;
      let classProgressDenom = 0;

      for (const enr of enrollments) {
        if (enr.status === 'ACTIVE' || enr.status === 'COMPLETED') {
          uniqueLearnerIds.add(enr.learnerId);
          activeCount += 1;
          const pct = enr.status === 'COMPLETED' ? 100 : enr.progressPct;
          classProgressSum += pct;
          classProgressDenom += 1;
          totalProgressSum += pct;
          totalProgressCount += 1;
        } else if (enr.status === 'PENDING_APPROVAL') {
          pendingApprovalCount += 1;
          const learner = this.lmsStore.findUserRecordById(enr.learnerId);
          const learnerOrg = learner?.orgId
            ? this.lmsStore.getOrganizationById(learner.orgId)
            : undefined;

          pendingEnrollments.push({
            enrollmentId: enr.id,
            classId: cls.id,
            classCode: cls.code,
            className: cls.name,
            learnerId: enr.learnerId,
            learnerFullName: learner?.fullName ?? 'Học viên',
            learnerEmployeeCode: learner?.employeeCode ?? null,
            learnerOrgName: learnerOrg?.name ?? null,
            source: enr.source,
            isMandatory: enr.isMandatory,
            note: enr.note,
            enrolledAt: enr.enrolledAt,
          });
        }
      }

      recentClasses.push({
        id: cls.id,
        code: cls.code,
        name: cls.name,
        courseId: cls.courseId,
        courseCode: course?.code ?? '',
        courseTitle: course?.title ?? '',
        hostOrgId: cls.hostOrgId,
        hostOrgName: hostOrg?.name ?? '',
        instructorId: cls.instructorId,
        instructorName: instructor?.fullName ?? null,
        deliveryMode: cls.deliveryMode,
        status: cls.status,
        startDate: cls.startDate,
        endDate: cls.endDate,
        enrolledCount: enrollments.length,
        activeCount,
        maxLearners: cls.maxLearners,
        pendingApprovalCount,
        pendingGradingCount: pendingGradingCountByClass.get(cls.id) ?? 0,
        averageProgressPct:
          classProgressDenom > 0 ? Math.round(classProgressSum / classProgressDenom) : 0,
      });
    }

    recentClasses.sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate));
    pendingEnrollments.sort((a, b) => Date.parse(a.enrolledAt) - Date.parse(b.enrolledAt));

    return {
      kpis: {
        activeClassesCount,
        totalLearnersCount: uniqueLearnerIds.size,
        pendingEnrollmentsCount: pendingEnrollments.length,
        pendingGradingCount: pendingGradingSubmissions.length,
        averageCompletionPct:
          totalProgressCount > 0 ? Math.round(totalProgressSum / totalProgressCount) : 0,
      },
      recentClasses,
      pendingGradingSubmissions,
      pendingEnrollments,
      generatedAt: new Date().toISOString(),
    };
  }

  // ===========================================================================
  // 3. GET /learning/classes/:classId/curriculum (Course Player State)
  // ===========================================================================

  public getCourseLearningState(
    classId: string,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): CourseLearningStateDto {
    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học gắn với lớp học.');
    }

    const enrollment = this.sprint2Store.getEnrollmentByClassAndLearner(classId, auth.userId);
    let effectiveEnrollment: StoredClassEnrollmentRecord | null = null;

    if (enrollment && (enrollment.status === 'ACTIVE' || enrollment.status === 'COMPLETED')) {
      effectiveEnrollment = enrollment;
    } else if (auth.activeRole === 'HV') {
      throw new AppException(
        'ENROLLMENT_NOT_ACTIVE',
        'Bạn chưa ghi danh hoặc hồ sơ ghi danh chưa ở trạng thái Đang học (ACTIVE) cho lớp học này.',
      );
    } else {
      // GV / CBQL / AD / LD xem trước giáo trình lớp trong phạm vi DataScope
      const hostOrg = this.lmsStore.getOrganizationById(cls.hostOrgId);
      const canPreview =
        scope.dataScope === 'A' ||
        (scope.dataScope === 'T' &&
          hostOrg &&
          scope.canAccessOrg(hostOrg.id, hostOrg.materializedPath)) ||
        (scope.dataScope === 'O' &&
          (cls.instructorId === auth.userId || cls.hostOrgId === auth.scopedOrgId));

      if (!canPreview) {
        throw new AppException(
          'ENROLLMENT_NOT_ACTIVE',
          'Bạn không có quyền truy cập nội dung học tập của lớp học này.',
        );
      }
    }

    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(course.id);
    const flatLessons = this.flattenCourseLessons(chaptersTree);
    const progressList = effectiveEnrollment
      ? this.sprint3Store.listLessonProgressByEnrollment(effectiveEnrollment.id)
      : [];
    const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));
    const unlockMap = effectiveEnrollment
      ? this.computeLessonUnlockMap(flatLessons, progressByLesson)
      : new Map(flatLessons.map((l) => [l.lessonId, true]));

    let totalLessonsCount = 0;
    let completedLessonsCount = 0;
    let currentLessonId: string | null = null;

    const chapters: LearningChapterDto[] = chaptersTree.map((ch) => {
      let chapterCompleted = 0;

      const lessons: LearningLessonDto[] = ch.lessons.map((les) => {
        totalLessonsCount += 1;
        const isUnlocked = unlockMap.get(les.id) ?? true;
        const progRecord = progressByLesson.get(les.id);
        if (progRecord?.status === 'COMPLETED') {
          completedLessonsCount += 1;
          chapterCompleted += 1;
        } else if (isUnlocked && !currentLessonId) {
          currentLessonId = les.id;
        }

        const firstScormMaterialId = les.materials.find(({ materialId }) => {
          const material = this.sprint2Store.getMaterialById(materialId);
          return material && this.resolveScormVersion(material);
        })?.materialId;
        const materials: LearningLessonMaterialDto[] = les.materials
          .map((lm) => {
            const mat = this.sprint2Store.getMaterialById(lm.materialId);
            if (!mat) return null;
            const scormVersion = this.resolveScormVersion(mat);
            return {
              id: lm.id,
              lessonId: les.id,
              materialId: mat.id,
              sortOrder: lm.sortOrder,
              isRequired: lm.isRequired,
              title: mat.title,
              materialType: mat.materialType,
              durationSeconds: mat.durationSeconds,
              pageCount: mat.pageCount,
              fileSizeBytes: mat.fileSizeBytes,
              transcodeStatus: mat.transcodeStatus,
              hlsManifestUrl: this.resolveHlsManifestUrl(mat),
              scormLaunchUrl: mat.scormLaunchUrl,
              downloadUrl: this.resolveDownloadUrl(mat),
              scormVersion,
              scormState:
                scormVersion && effectiveEnrollment
                  ? this.mapScormAttemptStateDto(
                      effectiveEnrollment.id,
                      les.id,
                      mat.id,
                      scormVersion,
                      progRecord,
                      firstScormMaterialId,
                    )
                  : null,
            } as LearningLessonMaterialDto;
          })
          .filter((item): item is LearningLessonMaterialDto => item !== null);

        const primaryMat = materials[0] ?? null;
        const fallbackDurationSec =
          primaryMat?.durationSeconds ?? (les.durationMinutes ? les.durationMinutes * 60 : null);

        return {
          id: les.id,
          chapterId: ch.id,
          lessonOrder: les.lessonOrder,
          title: les.title,
          summaryHtml: les.summaryHtml,
          durationMinutes: les.durationMinutes,
          isMandatory: les.isMandatory,
          isUnlocked,
          lockedReason: isUnlocked
            ? null
            : 'Vui lòng hoàn thành bài học trước đó theo lộ trình tuần tự.',
          progress: this.mapLessonProgressDto(
            effectiveEnrollment?.id ?? 'preview',
            les.id,
            primaryMat?.materialId ?? null,
            progRecord,
            fallbackDurationSec,
          ),
          materials,
          primaryMaterialType: primaryMat?.materialType ?? null,
          hlsManifestUrl: primaryMat?.hlsManifestUrl ?? null,
          scormLaunchUrl: primaryMat?.scormLaunchUrl ?? null,
        };
      });

      const isChapterUnlocked = lessons.length === 0 ? true : lessons.some((l) => l.isUnlocked);

      return {
        id: ch.id,
        courseId: ch.courseId,
        chapterOrder: ch.chapterOrder,
        title: ch.title,
        unlockSequentially: ch.unlockSequentially,
        isUnlocked: isChapterUnlocked,
        completedLessonsCount: chapterCompleted,
        totalLessonsCount: lessons.length,
        lessons,
      };
    });

    if (!currentLessonId && flatLessons.length > 0) {
      currentLessonId = flatLessons[flatLessons.length - 1].lessonId;
    }

    const instructor = cls.instructorId
      ? this.lmsStore.findUserRecordById(cls.instructorId)
      : undefined;

    // Bài tự luận của lớp / khóa học
    const classAssignments = this.sprint3Store
      .listAssignments()
      .filter((a) => a.classId === cls.id || (a.classId === null && a.courseId === course.id));

    const assignments: AssignmentSummaryDto[] = classAssignments.map((a) => {
      const mySub = this.sprint3Store.getSubmissionByAssignmentAndLearner(a.id, auth.userId);
      const linkedLesson = a.lessonId
        ? flatLessons.find((l) => l.lessonId === a.lessonId)
        : undefined;

      return {
        id: a.id,
        classId: a.classId ?? cls.id,
        classCode: cls.code,
        className: cls.name,
        courseId: a.courseId,
        courseTitle: course.title,
        lessonId: a.lessonId,
        lessonTitle: linkedLesson?.lessonTitle ?? null,
        title: a.title,
        descriptionHtml: a.instructions,
        dueAt: a.dueAt,
        maxScore: a.maxScore,
        maxFileSizeMb: a.maxFileSizeMb,
        allowedExtensions: [...a.allowedExtensions],
        mySubmission: mySub
          ? {
              id: mySub.id,
              status: mySub.status,
              score: mySub.score,
              submittedAt: mySub.submittedAt,
              gradedAt: mySub.gradedAt,
              lastAutosavedAt: mySub.updatedAt,
            }
          : null,
      };
    });

    return {
      classId: cls.id,
      classCode: cls.code,
      className: cls.name,
      classStatus: cls.status,
      deliveryMode: cls.deliveryMode,
      startDate: cls.startDate,
      endDate: cls.endDate,
      instructorName: instructor?.fullName ?? null,
      course: {
        id: course.id,
        code: course.code,
        title: course.title,
        description: course.description,
        coverImageUrl: course.coverImageUrl,
        estimatedHours: course.estimatedHours,
        hasCertificate: course.hasCertificate,
        preventFastForward: course.preventFastForward,
        isMandatory: course.isMandatory,
      },
      enrollment: effectiveEnrollment
        ? {
            id: effectiveEnrollment.id,
            status: effectiveEnrollment.status,
            progressPct: effectiveEnrollment.progressPct,
            isMandatory: effectiveEnrollment.isMandatory,
            enrolledAt: effectiveEnrollment.enrolledAt,
            completedAt: effectiveEnrollment.completedAt,
          }
        : {
            id: 'preview',
            status: 'ACTIVE',
            progressPct: 0,
            isMandatory: course.isMandatory,
            enrolledAt: cls.startDate,
            completedAt: null,
          },
      preventFastForward: course.preventFastForward,
      unlockSequentially: chapters.some((c) => c.unlockSequentially),
      mandatoryVideoMinPct: MANDATORY_VIDEO_COMPLETION_MIN_PCT,
      mandatoryMaxPlaybackRate: MANDATORY_VIDEO_MAX_PLAYBACK_RATE,
      completedLessonsCount,
      totalLessonsCount,
      currentLessonId,
      chapters,
      assignments,
    };
  }

  // ===========================================================================
  // 4. POST /learning/progress/heartbeat (Video Anti-Skip & Watched Intervals)
  // ===========================================================================

  public async recordVideoHeartbeat(
    rawPayload: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<VideoHeartbeatResponseDto> {
    const dto = this.parseWithZod<VideoHeartbeatDto>(VideoHeartbeatSchema, rawPayload);
    return this.saveVideoProgress(dto, auth);
  }

  public recordOfflineVideo(
    input: { enrollmentId: string; lessonId: string; materialId: string; durationSeconds: number;
      intervals: [number, number][]; maxWatchedSeconds: number },
    auth: AuthenticatedUserContext,
  ) {
    const { intervals, maxWatchedSeconds, ...target } = input;
    const [segmentStart, segmentEnd] = intervals[intervals.length - 1];
    return this.saveVideoProgress(
      { ...target, segmentStart, segmentEnd, currentPosition: segmentEnd, playbackRate: 1 },
      auth, { intervals, maxWatchedSeconds },
    );
  }

  private async saveVideoProgress(
    dto: VideoHeartbeatDto,
    auth: AuthenticatedUserContext,
    offline?: { intervals: [number, number][]; maxWatchedSeconds: number },
  ): Promise<VideoHeartbeatResponseDto & { earnedXp: number }> {
    const playbackRate = dto.playbackRate ?? 1;

    const enrollment = this.assertActiveEnrollmentForLearner(
      this.sprint2Store.getEnrollmentById(dto.enrollmentId),
      auth,
    );

    const cls = this.sprint2Store.getClassById(enrollment.classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học tương ứng với ghi danh.');
    }
    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(course.id);
    const flatLessons = this.flattenCourseLessons(chaptersTree);
    const targetLesson = flatLessons.find((l) => l.lessonId === dto.lessonId);
    if (!targetLesson) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài học trong đề cương khóa học.');
    }

    const progressList = this.sprint3Store.listLessonProgressByEnrollment(enrollment.id);
    const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));
    const unlockMap = this.computeLessonUnlockMap(flatLessons, progressByLesson);

    if (!unlockMap.get(dto.lessonId)) {
      throw new AppException('LESSON_LOCKED_SEQUENTIAL');
    }

    const videoId = dto.materialId ?? targetLesson.materialIds[0];
    if (!targetLesson.materialIds.includes(videoId) ||
      this.sprint2Store.getMaterialById(videoId)?.materialType !== 'VIDEO_HLS') {
      throw new AppException('VALIDATION_ERROR', 'Tiến độ xem video phải gắn với học liệu video của bài.');
    }
    const existing = progressByLesson.get(dto.lessonId);
    const existingMaxReached = existing?.maxReachedSeconds ?? 0;

    // Chính sách chống tua nhanh & giới hạn tốc độ 1.0x cho khóa học bắt buộc (P0.4 §2.4)
    if (offline) {
      let reached = existingMaxReached;
      let previousEnd = 0;
      for (const [start, end] of offline.intervals) {
        if (start < previousEnd || end <= start || end > dto.durationSeconds ||
            start > reached + MAX_FAST_FORWARD_LEAD_SECONDS) {
          throw new AppException('VIDEO_FAST_FORWARD_BLOCKED');
        }
        previousEnd = end;
        reached = Math.max(reached, end);
      }
    } else if (course.preventFastForward) {
      if (playbackRate > MANDATORY_VIDEO_MAX_PLAYBACK_RATE) {
        throw new AppException('VIDEO_PLAYBACK_RATE_EXCEEDED', undefined, {
          playbackRate,
          maxAllowedPlaybackRate: MANDATORY_VIDEO_MAX_PLAYBACK_RATE,
        });
      }

      const segmentLength = dto.segmentEnd - dto.segmentStart;
      const isAbnormalSegmentLength = segmentLength > MAX_HEARTBEAT_SEGMENT_SECONDS;
      const isSkippedStart = dto.segmentStart > existingMaxReached + MAX_FAST_FORWARD_LEAD_SECONDS;
      const isSkippedPosition =
        dto.currentPosition > Math.max(existingMaxReached, dto.segmentEnd) + MAX_FAST_FORWARD_LEAD_SECONDS;

      if (isAbnormalSegmentLength || isSkippedStart || isSkippedPosition) {
        throw new AppException('VIDEO_FAST_FORWARD_BLOCKED', undefined, {
          fastForwardRejected: true,
          allowedMaxPosition: existingMaxReached,
          attemptedSegment: [dto.segmentStart, dto.segmentEnd],
          attemptedPosition: dto.currentPosition,
        });
      }
    }

    const merged = mergeWatchedIntervals(
      [...(existing?.watchedIntervals ?? []), ...(offline?.intervals ?? [])],
      offline ? null : [dto.segmentStart, dto.segmentEnd],
      dto.durationSeconds,
    );
    // Kiểm tra tổng sau hợp nhất để không thể gửi nhiều lô nhỏ vượt thời gian thực.
    if (offline && merged.watchedSeconds > Math.max(offline.maxWatchedSeconds, existing?.watchedSeconds ?? 0)) {
      throw new AppException('VIDEO_FAST_FORWARD_BLOCKED');
    }

    const minCompletionPct = course.preventFastForward
      ? MANDATORY_VIDEO_COMPLETION_MIN_PCT
      : NORMAL_VIDEO_COMPLETION_MIN_PCT;

    const isCompleted =
      existing?.status === 'COMPLETED' || merged.completionPercent >= minCompletionPct;
    const nextStatus = isCompleted
      ? 'COMPLETED'
      : merged.watchedSeconds > 0
        ? 'IN_PROGRESS'
        : 'NOT_STARTED';

    const nextMaxReached = Math.max(
      existingMaxReached,
      merged.maxWatchedSecond,
      Math.min(Math.round(dto.durationSeconds), Math.round(dto.currentPosition)),
    );

    const saved = await this.sprint3Store.upsertLessonProgress({
      enrollmentId: enrollment.id,
      lessonId: dto.lessonId,
      status: nextStatus,
      watchedIntervals: merged.intervals,
      watchedSeconds: merged.watchedSeconds,
      durationSeconds: Math.round(dto.durationSeconds),
      completionPercent: isCompleted ? Math.max(merged.completionPercent, minCompletionPct) : merged.completionPercent,
      lastPositionSeconds: Math.min(Math.round(dto.durationSeconds), Math.round(dto.currentPosition)),
      maxReachedSeconds: nextMaxReached,
    });

    const earnedXp = await this.awardCompletedLesson(saved, targetLesson, auth);
    const enrollmentProgressPercent = await this.recalculateEnrollmentProgress(
      enrollment,
      course.id,
    );

    const unlockedNextLessonId = isCompleted
      ? this.findNextLessonId(flatLessons, dto.lessonId)
      : null;

    return {
      lessonProgress: this.mapLessonProgressDto(
        enrollment.id,
        dto.lessonId,
        dto.materialId ?? targetLesson.materialIds[0] ?? null,
        saved,
        Math.round(dto.durationSeconds),
      ),
      enrollmentProgressPercent,
      unlockedNextLessonId,
      earnedXp,
      fastForwardRejected: false,
      allowedMaxPosition: nextMaxReached,
      message: isCompleted
        ? 'Bạn đã hoàn thành bài giảng và mở khóa nội dung tiếp theo.'
        : null,
    };
  }

  // ===========================================================================
  // 5. PUT /learning/scorm/:materialIdOrLessonId/cmi (SCORM 1.2 / 2004 Runtime)
  // ===========================================================================

  private getScormContext(
    routeId: string,
    dto: ScormStateQueryDto & { materialId?: string | null },
    auth: AuthenticatedUserContext,
  ) {
    const enrollment = this.assertActiveEnrollmentForLearner(
      this.sprint2Store.getEnrollmentById(dto.enrollmentId),
      auth,
    );

    const cls = this.sprint2Store.getClassById(enrollment.classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học tương ứng với ghi danh.');
    }
    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(course.id);
    const flatLessons = this.flattenCourseLessons(chaptersTree);
    const targetLesson = flatLessons.find((l) => l.lessonId === dto.lessonId);

    if (!targetLesson) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài giảng SCORM trong khóa học.');
    }

    const progressList = this.sprint3Store.listLessonProgressByEnrollment(enrollment.id);
    const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));
    const unlockMap = this.computeLessonUnlockMap(flatLessons, progressByLesson);

    if (!unlockMap.get(targetLesson.lessonId)) {
      throw new AppException('LESSON_LOCKED_SEQUENTIAL');
    }

    const scormMaterials = targetLesson.materialIds
      .map((id) => this.sprint2Store.getMaterialById(id))
      .filter((m): m is StoredMaterialRecord => !!m && !!this.resolveScormVersion(m));
    const firstScormMaterial = scormMaterials[0];
    const materialId = dto.materialId ?? (routeId === dto.lessonId ? firstScormMaterial?.id : routeId);
    const material = scormMaterials.find((m) => m.id === materialId);
    if (!material || (routeId !== dto.lessonId && routeId !== material.id)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy học liệu SCORM tương ứng trong bài học.');
    }
    const version = this.resolveScormVersion(material)!;
    const existing = progressByLesson.get(targetLesson.lessonId);
    const attempt = this.mapScormAttemptStateDto(
      enrollment.id, targetLesson.lessonId, material.id, version, existing, firstScormMaterial.id,
    );
    return { enrollment, course, flatLessons, targetLesson, material, version, firstScormMaterial, existing, attempt };
  }

  public getScormCmi(materialId: string, rawQuery: unknown, auth: AuthenticatedUserContext) {
    const query = this.parseWithZod<ScormStateQueryDto>(ScormStateQuerySchema, rawQuery);
    return this.getScormContext(materialId, { ...query, materialId }, auth).attempt;
  }

  public async commitScormCmi(
    materialIdOrLessonId: string,
    rawPayload: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<ScormCommitResponseDto> {
    const dto = this.parseWithZod<ScormCommitDto>(ScormCommitSchema, rawPayload);
    const key = JSON.stringify([dto.enrollmentId, dto.lessonId]);
    const previous = this.pendingScormCommits.get(key);
    const write = () => this.saveScormCmi(materialIdOrLessonId, dto, auth);
    const pending = previous ? previous.then(write, write) : write();
    this.pendingScormCommits.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.pendingScormCommits.get(key) === pending) this.pendingScormCommits.delete(key);
    }
  }

  private async saveScormCmi(
    materialIdOrLessonId: string,
    dto: ScormCommitDto,
    auth: AuthenticatedUserContext,
  ): Promise<ScormCommitResponseDto> {
    const { enrollment, course, flatLessons, targetLesson, material, version, firstScormMaterial, existing, attempt } =
      this.getScormContext(materialIdOrLessonId, dto, auth);
    if (dto.scormVersion !== version) {
      throw new AppException('VALIDATION_ERROR', 'Phiên bản SCORM không khớp với học liệu đã chọn.');
    }
    const mergedCmi: Record<string, unknown> = {
      ...attempt?.cmiData,
      ...(dto.cmiData ?? {}),
    };

    // Đồng bộ các trường chuẩn SCORM 1.2 & SCORM 2004
    const isScorm2004 = dto.scormVersion === 'SCORM_2004';
    if (dto.lessonStatus !== undefined && dto.lessonStatus !== null) {
      mergedCmi[isScorm2004 ? 'cmi.completion_status' : 'cmi.core.lesson_status'] =
        dto.lessonStatus;
    }
    if (dto.lessonLocation !== undefined && dto.lessonLocation !== null) {
      mergedCmi[isScorm2004 ? 'cmi.location' : 'cmi.core.lesson_location'] = dto.lessonLocation;
    }
    if (dto.scoreRaw !== undefined && dto.scoreRaw !== null) {
      mergedCmi[isScorm2004 ? 'cmi.score.raw' : 'cmi.core.score.raw'] = String(dto.scoreRaw);
    }
    if (dto.suspendData !== undefined && dto.suspendData !== null) {
      mergedCmi['cmi.suspend_data'] = dto.suspendData;
    }

    const rawStatusCandidate = mergedCmi[isScorm2004 ? 'cmi.completion_status' : 'cmi.core.lesson_status']
      ?? (isScorm2004 ? mergedCmi['cmi.success_status'] : undefined)
      ?? attempt?.lessonStatus ?? 'incomplete';

    const normalizedScormStatus = String(rawStatusCandidate).trim().toLowerCase();
    const safeScormStatus = VALID_SCORM_STATUSES.has(normalizedScormStatus)
      ? normalizedScormStatus
      : 'incomplete';

    const successStatus =
      isScorm2004 && typeof mergedCmi['cmi.success_status'] === 'string'
        ? mergedCmi['cmi.success_status'].trim().toLowerCase()
        : '';

    const score = mergedCmi[isScorm2004 ? 'cmi.score.raw' : 'cmi.core.score.raw'];
    const rawScoreVal = score === undefined || score === '' ? attempt?.scoreRaw ?? null : Number(score);
    const safeScoreRaw =
      rawScoreVal !== null && Number.isFinite(rawScoreVal)
        ? Math.min(100, Math.max(0, Number(rawScoreVal)))
        : null;

    const isCompleted =
      existing?.status === 'COMPLETED' ||
      safeScormStatus === 'completed' ||
      safeScormStatus === 'passed' ||
      successStatus === 'passed';

    const primaryMaterialId = material.id;
    const durationSec =
      existing?.durationSeconds ||
      material.durationSeconds ||
      (targetLesson.durationMinutes ? targetLesson.durationMinutes * 60 : 900);

    const stored = scormAttemptsByMaterial(existing);
    const byMaterial: Record<string, StoredScormAttempt> = { ...stored };
    if (!stored && existing && material.id !== firstScormMaterial.id) {
      const legacy = this.mapScormAttemptStateDto(
        enrollment.id, targetLesson.lessonId, firstScormMaterial.id,
        this.resolveScormVersion(firstScormMaterial)!, existing, firstScormMaterial.id,
      );
      if (legacy) {
        byMaterial[firstScormMaterial.id] = {
          cmiData: legacy.cmiData, lessonStatus: legacy.lessonStatus,
          scoreRaw: legacy.scoreRaw, updatedAt: legacy.updatedAt,
        };
      }
    }
    byMaterial[material.id] = {
      cmiData: mergedCmi, lessonStatus: safeScormStatus, scoreRaw: safeScoreRaw, updatedAt: new Date().toISOString(),
    };
    const saved = await this.sprint3Store.upsertLessonProgress({
      enrollmentId: enrollment.id,
      lessonId: targetLesson.lessonId,
      status: isCompleted ? 'COMPLETED' : 'IN_PROGRESS',
      watchedIntervals:
        isCompleted && (existing?.watchedIntervals.length ?? 0) === 0
          ? [[0, durationSec]]
          : (existing?.watchedIntervals ?? []),
      watchedSeconds: isCompleted
        ? Math.max(existing?.watchedSeconds ?? 0, durationSec)
        : (existing?.watchedSeconds ?? 0),
      durationSeconds: durationSec,
      completionPercent: isCompleted ? 100 : Math.max(existing?.completionPercent ?? 0, 25),
      lastPositionSeconds: isCompleted ? durationSec : (existing?.lastPositionSeconds ?? 0),
      maxReachedSeconds: isCompleted ? durationSec : (existing?.maxReachedSeconds ?? 0),
      scormCmiData: { format: 'by-material-v1', byMaterial },
      scormLessonStatus: safeScormStatus,
      scormScoreRaw: safeScoreRaw,
    });

    await this.awardCompletedLesson(saved, targetLesson, auth);
    const enrollmentProgressPercent = await this.recalculateEnrollmentProgress(
      enrollment,
      course.id,
    );

    const unlockedNextLessonId = isCompleted
      ? this.findNextLessonId(flatLessons, targetLesson.lessonId)
      : null;

    const scormAttempt = this.mapScormAttemptStateDto(
      enrollment.id,
      targetLesson.lessonId,
      primaryMaterialId,
      dto.scormVersion,
      saved,
      firstScormMaterial.id,
    )!;

    return {
      scormAttempt,
      lessonProgress: this.mapLessonProgressDto(
        enrollment.id,
        targetLesson.lessonId,
        primaryMaterialId,
        saved,
        durationSec,
      ),
      enrollmentProgressPercent,
      unlockedNextLessonId,
    };
  }

  // ===========================================================================
  // 6. POST /learning/classes/:classId/lessons/:lessonId/complete (PDF / Slide)
  // ===========================================================================

  public async markLessonCompleted(
    classId: string,
    lessonId: string,
    rawPayload: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<MarkLessonCompletedResponseDto & { earnedXp: number }> {
    const dto = this.parseWithZod<MarkLessonCompletedDto>(MarkLessonCompletedSchema, rawPayload);

    const enrollmentRecord = dto.enrollmentId
      ? this.sprint2Store.getEnrollmentById(dto.enrollmentId)
      : this.sprint2Store.getEnrollmentByClassAndLearner(classId, auth.userId);

    const enrollment = this.assertActiveEnrollmentForLearner(enrollmentRecord, auth);
    if (enrollment.classId !== classId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Mã ghi danh không khớp với lớp học đang truy cập.',
      );
    }

    const cls = this.sprint2Store.getClassById(classId);
    if (!cls) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy lớp học yêu cầu.');
    }
    const course = this.sprint2Store.getCourseById(cls.courseId);
    if (!course) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy khóa học của lớp.');
    }

    const chaptersTree = this.sprint2Store.getCourseChaptersWithLessons(course.id);
    const flatLessons = this.flattenCourseLessons(chaptersTree);
    const targetLesson = flatLessons.find((l) => l.lessonId === lessonId);
    if (!targetLesson) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy bài học trong khóa học.');
    }

    const progressList = this.sprint3Store.listLessonProgressByEnrollment(enrollment.id);
    const progressByLesson = new Map(progressList.map((p) => [p.lessonId, p]));
    const unlockMap = this.computeLessonUnlockMap(flatLessons, progressByLesson);

    if (!unlockMap.get(lessonId)) {
      throw new AppException('LESSON_LOCKED_SEQUENTIAL');
    }

    const existing = progressByLesson.get(lessonId);
    const primaryMaterialId = dto.materialId ?? targetLesson.materialIds[0] ?? null;
    if (dto.materialId && !targetLesson.materialIds.includes(dto.materialId)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Học liệu đã chọn không thuộc bài học.');
    }
    const primaryMat = primaryMaterialId
      ? this.sprint2Store.getMaterialById(primaryMaterialId)
      : undefined;

    if (primaryMat && this.resolveScormVersion(primaryMat) && existing?.status !== 'COMPLETED') {
      throw new AppException('VALIDATION_ERROR', 'Gói SCORM cần gửi kết quả hoàn thành hoặc đạt qua CMI.');
    }
    // Chặn bỏ qua đối với bài Video HLS trong khóa học bật preventFastForward
    if (
      course.preventFastForward &&
      primaryMat?.materialType === 'VIDEO_HLS' &&
      existing?.status !== 'COMPLETED' &&
      (existing?.completionPercent ?? 0) < MANDATORY_VIDEO_COMPLETION_MIN_PCT
    ) {
      throw new AppException(
        'VIDEO_FAST_FORWARD_BLOCKED',
        `Khóa học bắt buộc chống tua nhanh: bạn cần xem tối thiểu ${MANDATORY_VIDEO_COMPLETION_MIN_PCT}% thời lượng video trước khi đánh dấu hoàn thành.`,
        {
          currentCompletionPercent: existing?.completionPercent ?? 0,
          requiredCompletionPercent: MANDATORY_VIDEO_COMPLETION_MIN_PCT,
        },
      );
    }

    const durationSec =
      existing?.durationSeconds ||
      primaryMat?.durationSeconds ||
      (targetLesson.durationMinutes ? targetLesson.durationMinutes * 60 : 600);

    const saved = await this.sprint3Store.upsertLessonProgress({
      enrollmentId: enrollment.id,
      lessonId,
      status: 'COMPLETED',
      watchedIntervals:
        (existing?.watchedIntervals.length ?? 0) > 0
          ? existing!.watchedIntervals
          : [[0, durationSec]],
      watchedSeconds: Math.max(existing?.watchedSeconds ?? 0, durationSec),
      durationSeconds: durationSec,
      completionPercent: 100,
      lastPositionSeconds: durationSec,
      maxReachedSeconds: Math.max(existing?.maxReachedSeconds ?? 0, durationSec),
    });

    const earnedXp = await this.awardCompletedLesson(saved, targetLesson, auth);
    const enrollmentProgressPercent = await this.recalculateEnrollmentProgress(
      enrollment,
      course.id,
    );
    const unlockedNextLessonId = this.findNextLessonId(flatLessons, lessonId);

    return {
      earnedXp,
      lessonProgress: this.mapLessonProgressDto(
        enrollment.id,
        lessonId,
        primaryMaterialId,
        saved,
        durationSec,
      ),
      enrollmentProgressPercent,
      unlockedNextLessonId,
    };
  }

  // ===========================================================================
  // 7. CRUD GHI CHÚ BÀI GIẢNG (Chống IDOR tuyệt đối theo learnerId)
  // ===========================================================================

  public listLessonNotes(
    classId: string,
    lessonId: string,
    auth: AuthenticatedUserContext,
  ): LessonNoteDto[] {
    const enrollment = this.assertActiveEnrollmentForLearner(
      this.sprint2Store.getEnrollmentByClassAndLearner(classId, auth.userId),
      auth,
    );
    return this.sprint3Store
      .listLessonNotes(enrollment.id, lessonId)
      .filter((n) => n.learnerId === auth.userId)
      .map((n) => this.mapLessonNoteDto(n));
  }

  public async createLessonNote(
    rawPayload: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<LessonNoteDto> {
    const dto = this.parseWithZod<CreateLessonNoteDto>(CreateLessonNoteSchema, rawPayload);
    const enrollment = this.assertActiveEnrollmentForLearner(
      this.sprint2Store.getEnrollmentById(dto.enrollmentId),
      auth,
    );

    const created = await this.sprint3Store.createLessonNote({
      enrollmentId: enrollment.id,
      lessonId: dto.lessonId,
      learnerId: auth.userId,
      timestampSeconds: dto.videoTimestampSec ?? 0,
      content: dto.content,
    });

    return this.mapLessonNoteDto(created);
  }

  public async updateLessonNote(
    noteId: string,
    rawPayload: unknown,
    auth: AuthenticatedUserContext,
  ): Promise<LessonNoteDto> {
    const dto = this.parseWithZod<UpdateLessonNoteDto>(UpdateLessonNoteSchema, rawPayload);
    const existing = this.sprint3Store.getLessonNoteById(noteId);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ghi chú bài giảng.');
    }
    if (existing.learnerId !== auth.userId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Bạn chỉ được phép chỉnh sửa ghi chú học tập của chính mình.',
      );
    }

    const updated = await this.sprint3Store.updateLessonNote(noteId, {
      timestampSeconds:
        dto.videoTimestampSec !== undefined && dto.videoTimestampSec !== null
          ? dto.videoTimestampSec
          : undefined,
      content: dto.content,
    });

    return this.mapLessonNoteDto(updated);
  }

  public async deleteLessonNote(
    noteId: string,
    auth: AuthenticatedUserContext,
  ): Promise<{ deleted: boolean; id: string }> {
    const existing = this.sprint3Store.getLessonNoteById(noteId);
    if (!existing) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy ghi chú bài giảng.');
    }
    if (existing.learnerId !== auth.userId) {
      throw new AppException(
        'DATA_SCOPE_FORBIDDEN',
        'Bạn chỉ được phép xóa ghi chú học tập của chính mình.',
      );
    }

    await this.sprint3Store.deleteLessonNote(noteId);
    return { deleted: true, id: noteId };
  }

  // ===========================================================================
  // 8. GET /learning/schedule (Lịch học tập & Hạn nộp bài)
  // ===========================================================================

  public listLearnerSchedule(
    rawQuery: Record<string, unknown>,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): ScheduleEventDto[] {
    const query = this.parseWithZod(ListScheduleQuerySchema, rawQuery);

    let targetClassIds: string[];
    if (auth.activeRole === 'HV') {
      targetClassIds = this.sprint2Store
        .listEnrollmentsByLearner(auth.userId)
        .filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED')
        .map((e) => e.classId);
    } else {
      targetClassIds = this.getVisibleClassesForOps(auth, scope).map((c) => c.id);
    }

    if (query.classId) {
      targetClassIds = targetClassIds.filter((id) => id === query.classId);
    }

    return this.buildScheduleEventsForClasses(targetClassIds, {
      from: query.from,
      to: query.to,
      eventType: query.eventType,
    });
  }
}
