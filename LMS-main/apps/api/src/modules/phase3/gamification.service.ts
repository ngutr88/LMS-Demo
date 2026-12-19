import { Injectable, Logger } from '@nestjs/common';
import {
  isOrgPathInTree, type BadgeCriteriaType, type LeaderboardPeriod,
  type LeaderboardRankEntryDto, type OrganizationDto,
} from '@lms/shared-types';
import { AppException } from '../../common/exceptions/app.exception';
import { ExamStoreService } from '../../storage/exam-store.service';
import { LmsStoreService } from '../../storage/lms-store.service';
import { Phase2StoreService, type StoredAttendanceRecord } from '../../storage/phase2-store.service';
import { Phase3StoreService } from '../../storage/phase3-store.service';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import type { StoredExamAttemptRecord } from '../../storage/sprint4-seed-data';
import { Sprint5StoreService } from '../../storage/sprint5-store.service';
import { isSafetyCourse } from '../certificates/is-safety-course';
import { computeExamGradeRank } from '../exams/exam-grading.util';

function finalResult(attempt: StoredExamAttemptRecord) {
  if (!['SUBMITTED', 'AUTO_SUBMITTED'].includes(attempt.status) ||
      attempt.requiresManualGrading || attempt.result?.requiresManualGrading ||
      !attempt.result?.passed) return null;
  return attempt.result;
}

function isExcellent(attempt: StoredExamAttemptRecord): boolean {
  const result = finalResult(attempt);
  return !!result && computeExamGradeRank({ ...result, requiresManualGrading: false }) === 'XUAT_SAC';
}

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);

  constructor(
    private readonly phase3Store: Phase3StoreService,
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly examStore: ExamStoreService,
    private readonly sprint5Store: Sprint5StoreService,
    private readonly phase2Store: Phase2StoreService,
  ) {}

  /**
   * Quy đổi đơn vị cấp 3 (Công trường/Phòng ban) lên Đơn vị thành viên cấp 2 thuộc TKV
   * (ví dụ `HL-KT1` -> `HL` Công ty CP Than Hà Lầm, `NB-KT1` -> `NB` Than Núi Béo, `VBS-PDT` -> `VBS`).
   */
  public resolveMemberUnitOrg(orgId: string): OrganizationDto | undefined {
    let current = this.lmsStore.getOrganizationById(orgId);
    while (current && current.level > 2 && current.parentId) {
      const parent = this.lmsStore.getOrganizationById(current.parentId);
      if (!parent) break;
      current = parent;
    }
    return current;
  }

  private resolvePeriodStartMs(period: LeaderboardPeriod, now = new Date()): number {
    // Kỳ thi đua tính theo ngày làm việc tại Việt Nam (UTC+7).
    const offset = 7 * 3600_000;
    const local = new Date(now.getTime() + offset);
    const month = local.getUTCMonth();
    if (period === 'ALL_TIME') return 0;
    const startMonth = period === 'YEAR' ? 0 : period === 'QUARTER' ? month - month % 3 : month;
    return Date.UTC(local.getUTCFullYear(), startMonth, 1) - offset;
  }

  // Dùng chung phạm vi, kỳ và cách phá hòa giữa màn hình xếp hạng và xét huy hiệu.
  public unitRanking(user: { userId: string; orgId: string }, period: LeaderboardPeriod, orgId?: string) {
    const periodStartMs = this.resolvePeriodStartMs(period);

    // FR-LRN-07: chỉ đối chiếu cá nhân trong đơn vị thành viên của người gọi.
    const callerMemberUnit = this.resolveMemberUnitOrg(user.orgId);
    const targetUnitOrg = orgId
      ? this.lmsStore.getOrganizationById(orgId)
      : callerMemberUnit;
    if (!callerMemberUnit || !targetUnitOrg ||
        !isOrgPathInTree(callerMemberUnit.materializedPath, targetUnitOrg.materializedPath)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }

    const allUsers = this.lmsStore.getAllUserRecords();
    const allOrgs = new Map(this.lmsStore.getAllOrganizations().map((o) => [o.id, o]));
    const allPositions = new Map(this.lmsStore.getAllPositions().map((p) => [p.id, p]));
    const { periodEarnedByUser, allTimeEarnedByUser, redeemedByUser } =
      this.phase3Store.getRankingTotals(periodStartMs);
    const allUserBadges = this.phase3Store.listUserBadges();
    const allEnrollments = this.sprint2Store.listAllEnrollments();

    const badgesByUser = new Map<string, Map<string, string>>();
    for (const ub of allUserBadges) {
      let m = badgesByUser.get(ub.learnerId);
      if (!m) {
        m = new Map();
        badgesByUser.set(ub.learnerId, m);
      }
      m.set(ub.badgeId, ub.awardedAt);
    }

    const completedCoursesByUser = new Map<string, number>();
    for (const enr of allEnrollments) {
      if (enr.status === 'COMPLETED') {
        completedCoursesByUser.set(
          enr.learnerId,
          (completedCoursesByUser.get(enr.learnerId) ?? 0) + 1,
        );
      }
    }

    const eligibleUsers = allUsers.filter((u) => {
      if (u.status !== 'ACTIVE') return false;
      const uOrg = allOrgs.get(u.orgId);
      if (!uOrg || !isOrgPathInTree(targetUnitOrg.materializedPath, uOrg.materializedPath)) {
        return false;
      }
      // Tài khoản ở cấp tập đoàn không được mở rộng danh sách ra các công ty con.
      if (callerMemberUnit.level < 2 && uOrg.id !== callerMemberUnit.id) return false;

      const hasActivity =
        (allTimeEarnedByUser.get(u.id) ?? 0) > 0 ||
        (badgesByUser.get(u.id)?.size ?? 0) > 0 ||
        u.id === user.userId;
      return hasActivity;
    });

    const rawEntries: Omit<LeaderboardRankEntryDto, 'rank'>[] = eligibleUsers.map((u) => {
      const uOrg = allOrgs.get(u.orgId);
      const pos = u.positionId ? allPositions.get(u.positionId) : undefined;
      return {
        userId: u.id,
        fullName: u.fullName,
        employeeCode: u.id === user.userId ? u.employeeCode : null,
        avatarUrl: u.avatarUrl,
        orgId: u.orgId,
        orgCode: uOrg?.code ?? null,
        orgName: uOrg?.name ?? 'Tập đoàn TKV',
        positionName: pos?.name ?? null,
        xp: periodEarnedByUser.get(u.id) ?? 0,
        totalXp: allTimeEarnedByUser.get(u.id) ?? 0,
        badgesCount: badgesByUser.get(u.id)?.size ?? 0,
        completedCoursesCount: completedCoursesByUser.get(u.id) ?? 0,
        isCurrentUser: u.id === user.userId,
      };
    });

    rawEntries.sort(
      (a, b) =>
        b.xp - a.xp ||
        (b.totalXp ?? 0) - (a.totalXp ?? 0) ||
        b.badgesCount - a.badgesCount ||
        (b.completedCoursesCount ?? 0) - (a.completedCoursesCount ?? 0) ||
        a.fullName.localeCompare(b.fullName, 'vi'),
    );

    const fullRankings: LeaderboardRankEntryDto[] = rawEntries.map((entry, index) => ({
      rank: index + 1,
      ...entry,
    }));

    return {
      callerMemberUnit, targetUnitOrg, fullRankings, allUsers, allOrgs, badgesByUser,
      allTimeEarnedByUser, periodEarnedByUser, redeemedByUser,
    };
  }

  public progress(learnerId: string, type: BadgeCriteriaType): number {
    switch (type) {
      case 'XP_MILESTONE':
        return this.phase3Store.getLearnerXpBalance(learnerId).totalEarnedXp;
      case 'COURSES_COMPLETED':
        return this.sprint2Store.listEnrollmentsByLearner(learnerId)
          .filter((e) => e.status === 'COMPLETED').length;
      case 'EXAM_EXCELLENCE':
        return this.examStore.listAttemptsByLearner(learnerId).reduce((best, attempt) =>
          this.examStore.getSession(attempt.sessionId)?.proctoringMode === 'BROWSER_GUARD'
            ? Math.max(best, Math.floor(finalResult(attempt)?.percentage ?? 0)) : best, 0);
      case 'SAFETY_CHAMPION':
        return this.sprint5Store.listCertificates({ learnerId, status: 'VALID' })
          .filter((cert) => {
            const course = this.sprint2Store.getCourseById(cert.courseId);
            return course && isSafetyCourse(course, this.sprint2Store);
          }).length;
      case 'FORUM_CONTRIBUTOR':
        return this.phase2Store.listAllDiscussionThreads()
          .filter((t) => t.authorId === learnerId && t.isPinned).length;
      case 'ATTENDANCE_COUNT': {
        const sessions = new Set<string>();
        for (const enrollment of this.sprint2Store.listEnrollmentsByLearner(learnerId)) {
          if (!['ACTIVE', 'COMPLETED'].includes(enrollment.status)) continue;
          for (const record of this.phase2Store.listAttendanceRecordsByEnrollment(enrollment.id)) {
            if (record.status === 'PRESENT') sessions.add(record.sessionId);
          }
        }
        return sessions.size;
      }
      case 'UNIT_TOP_FIVE':
        // Cột mốc chỉ ghi nhận khi đã cấp huy hiệu, không cấp mới trong truy vấn GET.
        return 0;
    }
  }

  private async evaluate(learnerId: string, orgId: string, criterion?: BadgeCriteriaType) {
    const badges = this.phase3Store.listBadges();
    let bonus = 0;
    const criteria: BadgeCriteriaType[] = criterion ? [criterion, 'XP_MILESTONE'] : ['XP_MILESTONE'];
    for (const type of criteria) {
      const current = this.progress(learnerId, type);
      for (const badge of badges) {
        if (badge.criteriaType !== type || current < badge.thresholdValue) continue;
        const granted = await this.phase3Store.awardUserBadgeIfMissing({
          learnerId, orgId, badgeId: badge.id,
        });
        bonus += granted?.bonusXp ?? 0;
      }
    }
    // Khi có người thứ 5 phát sinh XP, xét luôn bốn người đứng trước trong đơn vị.
    const topBadge = badges.find((b) => b.criteriaType === 'UNIT_TOP_FIVE');
    if (topBadge) {
      const entries = this.unitRanking({ userId: learnerId, orgId }, 'MONTH').fullRankings;
      if (entries.length >= 5 && entries[4].xp > 0) {
        for (const entry of entries.slice(0, 5)) {
          await this.phase3Store.awardUserBadgeIfMissing({
            learnerId: entry.userId, orgId: entry.orgId, badgeId: topBadge.id,
          });
        }
      }
    }
    return bonus;
  }

  public async lessonCompleted(input: {
    learnerId: string; orgId: string; lessonId: string; title: string;
  }): Promise<number> {
    const earned = await this.phase3Store.awardLessonXp(input);
    if (!earned) return 0;
    return earned + await this.evaluate(input.learnerId, input.orgId);
  }

  // Lỗi ghi điểm thưởng không được biến một kết quả thi/điểm danh đã lưu thành thất bại.
  private async afterSave(learnerId: string, task: (orgId: string) => Promise<void>) {
    const learner = this.lmsStore.findUserRecordById(learnerId);
    if (!learner) return;
    try {
      await task(learner.orgId);
    } catch (error) {
      this.logger.error('Không thể ghi nhận thành tích học tập cho ' + learnerId, error);
    }
  }

  public async examGraded(saved: StoredExamAttemptRecord) {
    if (!isExcellent(saved)) return;
    // Kết quả có thể đã được chấm lại trước khi xử lý sự kiện cũ.
    const attempt = this.examStore.getAttempt(saved.id);
    if (!attempt || attempt.learnerId !== saved.learnerId ||
        attempt.sessionId !== saved.sessionId || !isExcellent(attempt)) return;
    const { learnerId, sessionId } = attempt;
    await this.afterSave(learnerId, async (orgId) => {
      const session = this.examStore.getSession(sessionId);
      if (!session) return;
      // Không thưởng lại khi thi lần hai hoặc chấm lại cùng kỳ thi, kể cả dữ liệu cũ dùng mã lượt thi.
      const legacyCredit = this.phase3Store.listXpTransactions({ learnerId, reasonCode: 'EXAM_PASSED' })
        .some((tx) => tx.referenceType === 'EXAM_ATTEMPT' &&
          this.examStore.getAttempt(tx.referenceId)?.sessionId === sessionId);
      if (!legacyCredit) {
        await this.phase3Store.awardActivityXp({
          learnerId, orgId, pointsDelta: 250, reasonCode: 'EXAM_PASSED',
          referenceType: 'EXAM_SESSION', referenceId: sessionId,
          description: 'Đạt điểm cao trong kỳ thi ' + session.title,
        });
      }
      await this.evaluate(learnerId, orgId, 'EXAM_EXCELLENCE');
    });
  }

  public async attendanceSaved(record: StoredAttendanceRecord, title: string) {
    if (record.status !== 'PRESENT') return;
    const current = this.phase2Store.findAttendanceRecord(record.sessionId, record.enrollmentId);
    if (current?.status !== 'PRESENT') return;
    const enrollment = this.sprint2Store.getEnrollmentById(record.enrollmentId);
    if (enrollment?.status !== 'ACTIVE') return;
    const { learnerId } = enrollment;
    await this.afterSave(learnerId, async (orgId) => {
      await this.phase3Store.awardActivityXp({
        learnerId, orgId, pointsDelta: 20, reasonCode: 'ATTENDANCE_PRESENT',
        referenceType: 'ATTENDANCE_SESSION', referenceId: record.sessionId,
        description: 'Điểm danh đúng giờ buổi học ' + title,
      });
      await this.evaluate(learnerId, orgId, 'ATTENDANCE_COUNT');
    });
  }

  public async achievementSaved(
    learnerId: string, type: 'SAFETY_CHAMPION' | 'COURSES_COMPLETED' | 'FORUM_CONTRIBUTOR',
  ) {
    await this.afterSave(learnerId, async (orgId) => {
      await this.evaluate(learnerId, orgId, type);
    });
  }
}
