import { Injectable } from '@nestjs/common';
import {
  COST_CATEGORIES,
  COST_CATEGORY_LABELS_VN,
  isOrgPathInTree,
  type AnnualPlanDto,
  type AnnualPlanItemDto,
  type ApproveAnnualPlanDto,
  type ClassCostDto,
  type CompetencyCourseStepDto,
  type CompetencyDto,
  type CostCategory,
  type CostCategoryBreakdownDto,
  type CostSummaryDto,
  type CreateAnnualPlanDto,
  type CreateClassCostDto,
  type CreateCompetencyDto,
  type CreateNeedSurveyDto,
  type CreateTrainingNeedRequestDto,
  type DecideTrainingNeedRequestDto,
  type InstructorProfileDto,
  type ListAnnualPlansQueryDto,
  type ListCompetenciesQueryDto,
  type ListCompetencyFrameworksQueryDto,
  type ListInstructorsQueryDto,
  type ListNeedRequestsQueryDto,
  type ListNeedSurveysQueryDto,
  type ListTrainingCostsQueryDto,
  type NeedSurveyDto,
  type NeedSurveyQuestionDto,
  type NeedSurveyResponseDto,
  type OrganizationDto,
  type PlanQuarter,
  type PositionCompetencyFrameworkDto,
  type PositionCompetencyItemDto,
  type SubmitNeedSurveyResponseDto,
  type TrainingNeedRequestDto,
  type UpsertAnnualPlanItemDto,
  type UpsertInstructorProfileDto,
  type UpsertPositionCompetenciesDto,
} from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import {
  AuthenticatedUserContext,
  ScopeContext,
} from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { LmsStoreService } from '../../storage/lms-store.service';
import {
  Phase2StoreService,
  type StoredAnnualPlanItemRecord,
  type StoredAnnualPlanRecord,
  type StoredClassCostRecord,
  type StoredCompetencyRecord,
  type StoredInstructorProfileRecord,
  type StoredNeedSurveyRecord,
  type StoredNeedSurveyResponseRecord,
  type StoredTrainingNeedRequestRecord,
} from '../../storage/phase2-store.service';
import { SEED_ORG_IDS, type StoredUserRecord } from '../../storage/seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { Sprint3StoreService } from '../../storage/sprint3-store.service';
import { Sprint5StoreService } from '../../storage/sprint5-store.service';

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function resolveQuarterFromIso(iso: string | null | undefined): PlanQuarter {
  if (!iso) return 'Q4';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Q4';
  const month = d.getUTCMonth() + 1;
  if (month <= 3) return 'Q1';
  if (month <= 6) return 'Q2';
  if (month <= 9) return 'Q3';
  return 'Q4';
}

@Injectable()
export class StrategicPlanningService {
  constructor(
    private readonly lmsStore: LmsStoreService,
    private readonly sprint2Store: Sprint2StoreService,
    private readonly sprint3Store: Sprint3StoreService,
    private readonly sprint5Store: Sprint5StoreService,
    private readonly phase2Store: Phase2StoreService,
  ) {}

  // ===========================================================================
  // 1. KHUNG NĂNG LỰC & LỘ TRÌNH CHỨC DANH (FR-PLN-02)
  // ===========================================================================

  public listCompetencies(query: ListCompetenciesQueryDto): CompetencyDto[] {
    const allPosComps = this.phase2Store.listPositionCompetencies();
    const posCountByCompId = new Map<string, Set<string>>();
    for (const pc of allPosComps) {
      let set = posCountByCompId.get(pc.competencyId);
      if (!set) {
        set = new Set<string>();
        posCountByCompId.set(pc.competencyId, set);
      }
      set.add(pc.positionId);
    }

    const search = query.search?.trim() || '';
    return this.phase2Store
      .listCompetencies()
      .filter((comp) => {
        if (query.groupType && comp.groupType !== query.groupType) return false;
        if (search) {
          return matchesSearchVN(
            `${comp.code} ${comp.name} ${comp.description ?? ''}`,
            search,
          );
        }
        return true;
      })
      .map((comp) => this.mapCompetencyDto(comp, posCountByCompId.get(comp.id)?.size ?? 0));
  }

  public async createCompetency(
    body: CreateCompetencyDto,
    auth: AuthenticatedUserContext,
  ): Promise<CompetencyDto> {
    const created = await this.phase2Store.createCompetency({
      code: body.code,
      name: body.name,
      groupType: body.groupType,
      description: body.description ?? null,
      maxLevel: body.maxLevel ?? 5,
      createdBy: auth.userId,
    });
    return this.mapCompetencyDto(created, 0);
  }

  private mapCompetencyDto(
    comp: StoredCompetencyRecord,
    mappedPositionCount: number,
  ): CompetencyDto {
    return {
      id: comp.id,
      code: comp.code,
      name: comp.name,
      groupType: comp.groupType,
      description: comp.description,
      maxLevel: comp.maxLevel,
      mappedPositionCount,
      createdAt: comp.createdAt,
      updatedAt: comp.updatedAt,
    };
  }

  /**
   * Tính trạng thái hoàn thành khóa học thực tế của một học viên từ ghi danh, tiến độ bài học,
   * xét hoàn thành và chứng chỉ hợp lệ.
   */
  public buildLearnerCourseProgressMap(learnerId: string): Map<
    string,
    { isCompleted: boolean; progressPct: number }
  > {
    const map = new Map<string, { isCompleted: boolean; progressPct: number }>();
    const classesById = new Map(
      this.sprint2Store.listClasses().map((cls) => [cls.id, cls]),
    );

    const reviewsByEnrollment = new Map(
      this.sprint5Store
        .listAllCompletionReviews()
        .filter((r) => r.learnerId === learnerId)
        .map((r) => [r.enrollmentId, r]),
    );

    const maxLessonPctByEnrollment = new Map<string, number>();
    for (const lp of this.sprint3Store.listAllLessonProgress()) {
      const prev = maxLessonPctByEnrollment.get(lp.enrollmentId) ?? 0;
      if (lp.completionPercent > prev) {
        maxLessonPctByEnrollment.set(lp.enrollmentId, lp.completionPercent);
      }
    }

    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (enr.learnerId !== learnerId) continue;
      if (enr.status === 'REJECTED' || enr.status === 'DROPPED') continue;
      const cls = classesById.get(enr.classId);
      if (!cls) continue;

      const rev = reviewsByEnrollment.get(enr.id);
      const isCompleted =
        enr.status === 'COMPLETED' || rev?.finalDecision === 'APPROVED_PASS';
      const pct = isCompleted
        ? 100
        : enr.status === 'ACTIVE'
          ? Math.min(
              100,
              Math.max(
                enr.progressPct,
                rev?.contentPct ?? 0,
                maxLessonPctByEnrollment.get(enr.id) ?? 0,
              ),
            )
          : 0;

      const prev = map.get(cls.courseId);
      if (!prev) {
        map.set(cls.courseId, { isCompleted, progressPct: round2(pct) });
      } else {
        map.set(cls.courseId, {
          isCompleted: prev.isCompleted || isCompleted,
          progressPct: Math.max(prev.progressPct, round2(pct)),
        });
      }
    }

    for (const cert of this.sprint5Store.listAllCertificates()) {
      if (cert.learnerId === learnerId && cert.status === 'VALID') {
        map.set(cert.courseId, { isCompleted: true, progressPct: 100 });
      }
    }

    return map;
  }

  public async listCompetencyFrameworks(
    query: ListCompetencyFrameworksQueryDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<PositionCompetencyFrameworkDto[]> {
    const allOrgsById = new Map(
      this.lmsStore.getAllOrganizations().map((o) => [o.id, o]),
    );
    const allUsersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );

    let targetLearner: StoredUserRecord | undefined;
    const requestedLearnerId = query.learnerId?.trim();

    if (requestedLearnerId) {
      targetLearner = allUsersById.get(requestedLearnerId);
      if (!targetLearner) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy học viên với mã '${requestedLearnerId}'.`,
        );
      }
      const learnerOrg = allOrgsById.get(targetLearner.orgId);
      await scope.assertCanAccessUser(
        targetLearner.id,
        targetLearner.orgId,
        learnerOrg?.materializedPath ?? '/TKV/',
        `Chặn truy xuất lộ trình năng lực học viên ngoài phạm vi DataScope (${targetLearner.fullName})`,
      );
    } else if (auth.activeRole === 'HV' || scope.dataScope === 'S') {
      targetLearner = allUsersById.get(auth.userId);
    }

    const learnerCourseMap = targetLearner
      ? this.buildLearnerCourseProgressMap(targetLearner.id)
      : null;

    const allPositions = this.lmsStore.getAllPositions();
    if (query.positionId?.trim()) {
      const exists = allPositions.some((p) => p.id === query.positionId?.trim());
      if (!exists) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy chức danh với mã '${query.positionId}'.`,
        );
      }
    }

    const competenciesById = new Map(
      this.phase2Store.listCompetencies().map((c) => [c.id, c]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );
    const allPosComps = this.phase2Store.listPositionCompetencies();
    const allCompCourses = this.phase2Store.listCompetencyCourses();

    const search = query.search?.trim() || '';

    let candidatePositions = allPositions.filter((pos) => {
      if (query.positionId?.trim()) {
        return pos.id === query.positionId.trim();
      }
      // Với Học viên (HV) không truyền positionId: nếu HV có chức danh đã cấu hình khung năng lực thì ưu tiên hiển thị đầy đủ
      return true;
    });

    const frameworks: PositionCompetencyFrameworkDto[] = [];

    for (const pos of candidatePositions) {
      const rawItems = allPosComps.filter((pc) => pc.positionId === pos.id);

      const items: PositionCompetencyItemDto[] = [];
      const distinctCourseIds = new Set<string>();

      for (const pc of rawItems) {
        const comp = competenciesById.get(pc.competencyId);
        if (!comp) continue;
        if (query.groupType && comp.groupType !== query.groupType) continue;

        const courseLinks = allCompCourses.filter(
          (cc) => cc.positionCompetencyId === pc.id,
        );
        const courseSteps: CompetencyCourseStepDto[] = courseLinks.map((cc) => {
          distinctCourseIds.add(cc.courseId);
          const course = coursesById.get(cc.courseId);
          const learnerState = learnerCourseMap?.get(cc.courseId);
          return {
            courseId: cc.courseId,
            courseCode: course?.code ?? null,
            courseTitle: course?.title ?? null,
            estimatedHours: course?.estimatedHours ?? null,
            stepOrder: cc.stepOrder,
            ...(learnerCourseMap
              ? {
                  isCompletedByLearner: learnerState?.isCompleted ?? false,
                  learnerProgressPct: learnerState?.progressPct ?? 0,
                }
              : {}),
          };
        });

        let achievedLevel: number | null | undefined = undefined;
        let isMet: boolean | undefined = undefined;
        let learnerCompletionPct: number | null | undefined = undefined;

        if (learnerCourseMap) {
          const requiredLinks = courseLinks.filter((c) => c.isRequired);
          const evalLinks = requiredLinks.length > 0 ? requiredLinks : courseLinks;

          if (evalLinks.length === 0) {
            learnerCompletionPct = 100;
            isMet = true;
            achievedLevel = pc.requiredLevel;
          } else {
            const totalPct = evalLinks.reduce(
              (acc, link) =>
                acc + (learnerCourseMap.get(link.courseId)?.progressPct ?? 0),
              0,
            );
            learnerCompletionPct = round2(totalPct / evalLinks.length);
            isMet = evalLinks.every(
              (link) => learnerCourseMap.get(link.courseId)?.isCompleted === true,
            );
            if (isMet) {
              achievedLevel = pc.requiredLevel;
            } else if (learnerCompletionPct > 0) {
              achievedLevel = Math.min(
                Math.max(0, pc.requiredLevel - 1),
                Math.max(1, Math.round((learnerCompletionPct / 100) * pc.requiredLevel)),
              );
            } else {
              achievedLevel = 0;
            }
          }
        }

        items.push({
          id: pc.id,
          positionId: pos.id,
          competencyId: comp.id,
          competencyCode: comp.code,
          competencyName: comp.name,
          groupType: comp.groupType,
          description: comp.description,
          maxLevel: comp.maxLevel,
          requiredLevel: pc.requiredLevel,
          isMandatory: pc.isMandatory,
          sortOrder: pc.sortOrder,
          courses: courseSteps,
          ...(learnerCourseMap
            ? {
                achievedLevel,
                isMet,
                learnerCompletionPct,
              }
            : {}),
        });
      }

      if (query.groupType && items.length === 0 && !query.positionId) {
        continue;
      }

      if (search) {
        const posText = `${pos.code} ${pos.name} ${pos.groupName ?? ''} ${items
          .map((i) => `${i.competencyCode} ${i.competencyName}`)
          .join(' ')}`;
        if (!matchesSearchVN(posText, search)) {
          continue;
        }
      }

      const totalCompetencies = items.length;
      const mandatoryItems = items.filter((i) => i.isMandatory);
      const mandatoryCompetencies = mandatoryItems.length;

      let learnerSummary: Pick<
        PositionCompetencyFrameworkDto,
        | 'learnerId'
        | 'learnerFullName'
        | 'achievedCompetenciesCount'
        | 'readinessPct'
        | 'mandatoryReadinessPct'
      > = {};

      if (targetLearner && learnerCourseMap) {
        const achievedCount = items.filter((i) => i.isMet === true).length;
        const achievedMandatoryCount = mandatoryItems.filter(
          (i) => i.isMet === true,
        ).length;
        const readinessPct =
          totalCompetencies > 0
            ? round2((achievedCount / totalCompetencies) * 100)
            : 0;
        const mandatoryReadinessPct =
          mandatoryCompetencies > 0
            ? round2((achievedMandatoryCount / mandatoryCompetencies) * 100)
            : readinessPct;

        learnerSummary = {
          learnerId: targetLearner.id,
          learnerFullName: targetLearner.fullName,
          achievedCompetenciesCount: achievedCount,
          readinessPct,
          mandatoryReadinessPct,
        };
      }

      frameworks.push({
        positionId: pos.id,
        positionCode: pos.code,
        positionName: pos.name,
        groupName: pos.groupName,
        totalCompetencies,
        mandatoryCompetencies,
        mappedCoursesCount: distinctCourseIds.size,
        items,
        ...learnerSummary,
      });
    }

    // Sắp xếp: nếu có targetLearner.positionId thì đưa đúng chức danh của học viên lên đầu, sau đó ưu tiên chức danh đã gắn năng lực
    frameworks.sort((a, b) => {
      if (targetLearner?.positionId) {
        const aIsSelf = a.positionId === targetLearner.positionId ? 1 : 0;
        const bIsSelf = b.positionId === targetLearner.positionId ? 1 : 0;
        if (aIsSelf !== bIsSelf) return bIsSelf - aIsSelf;
      }
      return (
        b.totalCompetencies - a.totalCompetencies ||
        a.positionCode.localeCompare(b.positionCode)
      );
    });

    return frameworks;
  }

  public async updatePositionCompetencies(
    positionId: string,
    body: UpsertPositionCompetenciesDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<PositionCompetencyFrameworkDto> {
    const position = this.lmsStore
      .getAllPositions()
      .find((p) => p.id === positionId);
    if (!position) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy chức danh với mã '${positionId}'.`,
      );
    }

    const competenciesById = new Map(
      this.phase2Store.listCompetencies().map((c) => [c.id, c]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );

    const normalizedItems = body.items.map((item, idx) => {
      if (!competenciesById.has(item.competencyId)) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy năng lực với mã '${item.competencyId}'.`,
        );
      }

      const rawCourses: Array<{ courseId: string; stepOrder: number }> =
        item.courses && item.courses.length > 0
          ? item.courses.map((c, cIdx) => ({
              courseId: c.courseId,
              stepOrder: c.stepOrder ?? cIdx + 1,
            }))
          : (item.courseIds ?? []).map((courseId, cIdx) => ({
              courseId,
              stepOrder: cIdx + 1,
            }));

      for (const c of rawCourses) {
        if (!coursesById.has(c.courseId)) {
          throw new AppException(
            'RESOURCE_NOT_FOUND',
            `Không tìm thấy khóa học ánh xạ với mã '${c.courseId}'.`,
          );
        }
      }

      return {
        competencyId: item.competencyId,
        requiredLevel: item.requiredLevel,
        isMandatory: item.isMandatory ?? true,
        sortOrder: item.sortOrder ?? idx + 1,
        courses: rawCourses,
      };
    });

    await this.phase2Store.replacePositionCompetencies(positionId, normalizedItems);

    const [updated] = await this.listCompetencyFrameworks(
      { positionId },
      auth,
      scope,
    );
    return updated;
  }

  // ===========================================================================
  // 2. KHẢO SÁT NHU CẦU ĐÀO TẠO & ĐỀ XUẤT MỞ LỚP (FR-PLN-03..04)
  // ===========================================================================

  private resolveDefaultMemberOrgForActor(
    auth: AuthenticatedUserContext,
    allOrgsById: Map<string, OrganizationDto>,
  ): OrganizationDto {
    const scopedOrg = allOrgsById.get(auth.scopedOrgId);
    if (scopedOrg && scopedOrg.level >= 2) {
      if (scopedOrg.level === 2) return scopedOrg;
      if (scopedOrg.parentId && allOrgsById.has(scopedOrg.parentId)) {
        return allOrgsById.get(scopedOrg.parentId)!;
      }
      return scopedOrg;
    }

    const directOrg = allOrgsById.get(auth.orgId);
    if (directOrg) {
      if (directOrg.level === 2) return directOrg;
      if (directOrg.level > 2 && directOrg.parentId && allOrgsById.has(directOrg.parentId)) {
        return allOrgsById.get(directOrg.parentId)!;
      }
      return directOrg;
    }

    return Array.from(allOrgsById.values())[0];
  }

  private mapNeedSurveyResponseDto(
    resp: StoredNeedSurveyResponseRecord,
    orgsById: Map<string, OrganizationDto>,
    usersById: Map<string, StoredUserRecord>,
  ): NeedSurveyResponseDto {
    const org = orgsById.get(resp.orgId);
    const submitter = resp.submittedBy ? usersById.get(resp.submittedBy) : undefined;
    return {
      id: resp.id,
      surveyId: resp.surveyId,
      orgId: resp.orgId,
      orgCode: org?.code ?? null,
      orgName: org?.name ?? null,
      submittedBy: resp.submittedBy ?? '',
      submittedByName: submitter?.fullName ?? null,
      answers: resp.answers,
      proposedTopics: resp.proposedTopics,
      note: resp.note,
      submittedAt: resp.submittedAt,
    };
  }

  private mapNeedSurveyDto(
    survey: StoredNeedSurveyRecord,
    allResponses: StoredNeedSurveyResponseRecord[],
    orgsById: Map<string, OrganizationDto>,
    level2OrgCount: number,
    usersById: Map<string, StoredUserRecord>,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): NeedSurveyDto {
    const surveyResponses = allResponses.filter((r) => r.surveyId === survey.id);
    const targetOrgCount =
      survey.targetOrgIds.length > 0 ? survey.targetOrgIds.length : level2OrgCount;
    const respondedOrgCount = surveyResponses.length;
    const responseRatePct =
      targetOrgCount > 0
        ? Math.min(100, round2((respondedOrgCount / targetOrgCount) * 100))
        : 0;

    const actorMemberOrg = this.resolveDefaultMemberOrgForActor(auth, orgsById);
    const myOrgRaw = surveyResponses.find(
      (r) => r.orgId === actorMemberOrg.id || r.orgId === auth.orgId,
    );

    const visibleResponses = surveyResponses
      .filter((r) => {
        const org = orgsById.get(r.orgId);
        if (!org) return scope.dataScope === 'A';
        return scope.canAccessOrg(org.id, org.materializedPath);
      })
      .map((r) => this.mapNeedSurveyResponseDto(r, orgsById, usersById));

    const creator = survey.createdBy ? usersById.get(survey.createdBy) : undefined;

    return {
      id: survey.id,
      title: survey.title,
      description: survey.description,
      surveyYear: survey.surveyYear,
      questions: survey.questionsSchema,
      targetOrgIds: survey.targetOrgIds,
      targetOrgCount,
      respondedOrgCount,
      responseRatePct,
      deadline: survey.deadline,
      status: survey.status,
      hasMyOrgResponded: Boolean(myOrgRaw),
      myOrgResponse: myOrgRaw
        ? this.mapNeedSurveyResponseDto(myOrgRaw, orgsById, usersById)
        : null,
      responses: visibleResponses,
      createdBy: survey.createdBy,
      createdByName: creator?.fullName ?? null,
      createdAt: survey.createdAt,
      updatedAt: survey.updatedAt,
    };
  }

  public listNeedSurveys(
    query: ListNeedSurveysQueryDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): NeedSurveyDto[] {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const level2OrgCount = allOrgs.filter((o) => o.level === 2).length;
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    const allResponses = this.phase2Store.listNeedSurveyResponses();
    const search = query.search?.trim() || '';

    let filtered = this.phase2Store.listNeedSurveys().filter((survey) => {
      if (query.status && survey.status !== query.status) return false;

      if (scope.dataScope !== 'A' && scope.actorScopeOrgPath !== '/TKV/') {
        if (survey.targetOrgIds.length > 0 && survey.createdBy !== auth.userId) {
          const matchesTarget = survey.targetOrgIds.some((orgId) => {
            const org = orgsById.get(orgId);
            return org ? scope.canAccessOrg(org.id, org.materializedPath) : false;
          });
          if (!matchesTarget) return false;
        }
      }

      if (search) {
        return matchesSearchVN(
          `${survey.code ?? ''} ${survey.title} ${survey.description ?? ''}`,
          search,
        );
      }
      return true;
    });

    if (query.page && query.limit) {
      const start = (query.page - 1) * query.limit;
      filtered = filtered.slice(start, start + query.limit);
    } else if (query.limit) {
      filtered = filtered.slice(0, query.limit);
    }

    return filtered.map((s) =>
      this.mapNeedSurveyDto(
        s,
        allResponses,
        orgsById,
        level2OrgCount,
        usersById,
        auth,
        scope,
      ),
    );
  }

  public async createNeedSurvey(
    body: CreateNeedSurveyDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<NeedSurveyDto> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));

    for (const orgId of body.targetOrgIds ?? []) {
      const org = orgsById.get(orgId);
      if (!org) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị khảo sát với mã '${orgId}'.`,
        );
      }
    }

    const parsedDeadline = new Date(body.deadline);
    const surveyYear =
      body.surveyYear ??
      (Number.isNaN(parsedDeadline.getTime())
        ? new Date().getUTCFullYear() + 1
        : parsedDeadline.getUTCFullYear());

    const questionsSchema: NeedSurveyQuestionDto[] = body.questions.map((q, idx) => ({
      id: q.id?.trim() || `q_${idx + 1}`,
      questionOrder: q.questionOrder ?? idx + 1,
      prompt: q.prompt.trim(),
      type: q.type ?? 'TEXT',
      required: q.required ?? true,
      ...(q.options ? { options: q.options } : {}),
      placeholder: q.placeholder ?? null,
    }));

    const created = await this.phase2Store.createNeedSurvey({
      title: body.title,
      surveyYear,
      description: body.description ?? null,
      questionsSchema,
      targetOrgIds: body.targetOrgIds ?? [],
      deadline: body.deadline,
      status: body.status ?? 'OPEN',
      createdBy: auth.userId,
    });

    const level2OrgCount = allOrgs.filter((o) => o.level === 2).length;
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    return this.mapNeedSurveyDto(
      created,
      [],
      orgsById,
      level2OrgCount,
      usersById,
      auth,
      scope,
    );
  }

  public async respondNeedSurvey(
    surveyId: string,
    body: SubmitNeedSurveyResponseDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<NeedSurveyResponseDto> {
    const survey = this.phase2Store.findNeedSurveyById(surveyId);
    if (!survey) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy đợt khảo sát nhu cầu với mã '${surveyId}'.`,
      );
    }

    if (
      survey.status === 'CLOSED' ||
      (!Number.isNaN(Date.parse(survey.deadline)) &&
        Date.parse(survey.deadline) < Date.now())
    ) {
      throw new AppException('NEED_SURVEY_CLOSED');
    }

    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));

    let targetOrg: OrganizationDto | undefined;
    if (body.orgId?.trim()) {
      targetOrg = orgsById.get(body.orgId.trim());
      if (!targetOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị thành viên với mã '${body.orgId}'.`,
        );
      }
    } else {
      targetOrg = this.resolveDefaultMemberOrgForActor(auth, orgsById);
    }

    await scope.assertCanAccessOrg(
      targetOrg.id,
      targetOrg.materializedPath,
      `Chặn gửi phản hồi khảo sát nhu cầu đào tạo mạo danh đơn vị khác (${targetOrg.name})`,
    );

    const saved = await this.phase2Store.upsertNeedSurveyResponse({
      surveyId: survey.id,
      orgId: targetOrg.id,
      submittedBy: auth.userId,
      answers: body.answers,
      proposedTopics: body.proposedTopics ?? [],
      note: body.note ?? null,
    });

    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    return this.mapNeedSurveyResponseDto(saved, orgsById, usersById);
  }

  private mapNeedRequestDto(
    req: StoredTrainingNeedRequestRecord,
    orgsById: Map<string, OrganizationDto>,
    programsById: Map<string, { code: string; name: string }>,
    usersById: Map<string, StoredUserRecord>,
  ): TrainingNeedRequestDto {
    const org = orgsById.get(req.orgId);
    const program = req.programId ? programsById.get(req.programId) : undefined;
    const requester = req.requestedBy ? usersById.get(req.requestedBy) : undefined;
    const reviewer = req.reviewedBy ? usersById.get(req.reviewedBy) : undefined;

    return {
      id: req.id,
      orgId: req.orgId,
      orgCode: org?.code ?? null,
      orgName: org?.name ?? null,
      programId: req.programId,
      programCode: program?.code ?? null,
      programName: program?.name ?? null,
      topicName: req.topicName,
      expectedLearners: req.expectedLearners,
      preferredQuarter: req.preferredQuarter,
      estimatedBudget: req.estimatedBudget,
      reason: req.reason,
      status: req.status,
      requestedBy: req.requestedBy,
      requestedByName: requester?.fullName ?? null,
      reviewedBy: req.reviewedBy,
      reviewedByName: reviewer?.fullName ?? null,
      reviewedAt: req.reviewedAt,
      decisionNote: req.decisionNote,
      createdAt: req.createdAt,
      updatedAt: req.updatedAt,
    };
  }

  public async listNeedRequests(
    query: ListNeedRequestsQueryDto,
    scope: ScopeContext,
  ): Promise<TrainingNeedRequestDto[]> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, { code: p.code, name: p.name }]),
    );
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );

    let filterOrg: OrganizationDto | undefined;
    if (query.orgId?.trim()) {
      filterOrg = orgsById.get(query.orgId.trim());
      if (!filterOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị với mã '${query.orgId}'.`,
        );
      }
      await scope.assertCanAccessOrg(
        filterOrg.id,
        filterOrg.materializedPath,
        `Chặn tra cứu đề xuất mở lớp chéo đơn vị ngoài phạm vi DataScope (${filterOrg.name})`,
      );
    }

    const search = query.search?.trim() || '';
    let items = this.phase2Store.listTrainingNeedRequests().filter((req) => {
      const reqOrg = orgsById.get(req.orgId);
      if (!reqOrg || !scope.canAccessOrg(reqOrg.id, reqOrg.materializedPath)) {
        return false;
      }
      if (
        filterOrg &&
        !isOrgPathInTree(filterOrg.materializedPath, reqOrg.materializedPath)
      ) {
        return false;
      }
      if (query.status && req.status !== query.status) return false;
      if (query.preferredQuarter && req.preferredQuarter !== query.preferredQuarter) {
        return false;
      }
      if (search) {
        return matchesSearchVN(
          `${req.topicName} ${req.reason ?? ''} ${reqOrg.code} ${reqOrg.name}`,
          search,
        );
      }
      return true;
    });

    if (query.page && query.limit) {
      const start = (query.page - 1) * query.limit;
      items = items.slice(start, start + query.limit);
    } else if (query.limit) {
      items = items.slice(0, query.limit);
    }

    return items.map((r) =>
      this.mapNeedRequestDto(r, orgsById, programsById, usersById),
    );
  }

  public async createNeedRequest(
    body: CreateTrainingNeedRequestDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<TrainingNeedRequestDto> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, { code: p.code, name: p.name }]),
    );

    if (body.programId && !programsById.has(body.programId)) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy chương trình đào tạo với mã '${body.programId}'.`,
      );
    }

    let targetOrg: OrganizationDto | undefined;
    if (body.orgId?.trim()) {
      targetOrg = orgsById.get(body.orgId.trim());
      if (!targetOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị đề xuất với mã '${body.orgId}'.`,
        );
      }
    } else {
      targetOrg = this.resolveDefaultMemberOrgForActor(auth, orgsById);
    }

    await scope.assertCanAccessOrg(
      targetOrg.id,
      targetOrg.materializedPath,
      `Chặn tạo đề xuất mở lớp chéo đơn vị ngoài phạm vi DataScope (${targetOrg.name})`,
    );

    const created = await this.phase2Store.createTrainingNeedRequest({
      orgId: targetOrg.id,
      programId: body.programId ?? null,
      topicName: body.topicName,
      expectedLearners: body.expectedLearners,
      preferredQuarter: body.preferredQuarter ?? 'Q2',
      estimatedBudget: body.estimatedBudget ?? null,
      reason: body.reason ?? null,
      requestedBy: auth.userId,
    });

    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    return this.mapNeedRequestDto(created, orgsById, programsById, usersById);
  }

  public async decideNeedRequest(
    requestId: string,
    body: DecideTrainingNeedRequestDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<TrainingNeedRequestDto> {
    const existing = this.phase2Store.findTrainingNeedRequestById(requestId);
    if (!existing) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy đề xuất mở lớp với mã '${requestId}'.`,
      );
    }

    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const reqOrg = orgsById.get(existing.orgId);
    if (reqOrg) {
      await scope.assertCanAccessOrg(
        reqOrg.id,
        reqOrg.materializedPath,
        `Chặn xét duyệt đề xuất mở lớp của đơn vị ngoài phạm vi DataScope (${reqOrg.name})`,
      );
    }

    if (existing.status !== 'PENDING') {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Đề xuất mở lớp này đã được xét duyệt trước đó (${existing.status}).`,
      );
    }

    const updated = await this.phase2Store.decideTrainingNeedRequest(requestId, {
      status: body.decision,
      reviewedBy: auth.userId,
      decisionNote: body.note ?? null,
    });

    if (
      body.decision === 'APPROVED' &&
      body.planId &&
      existing.programId
    ) {
      const targetPlan = this.phase2Store.findAnnualPlanById(body.planId);
      if (targetPlan && targetPlan.status !== 'APPROVED') {
        await this.phase2Store.upsertAnnualPlanItem(targetPlan.id, {
          programId: existing.programId,
          courseId: existing.courseId,
          orgId: existing.orgId,
          quarter: existing.preferredQuarter,
          topicTitle: existing.topicName,
          plannedClasses: 1,
          plannedLearners: existing.expectedLearners,
          allocatedBudget: existing.estimatedBudget ?? 0,
          status: 'NOT_STARTED',
          note: body.note ?? existing.reason,
        });
      }
    }

    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, { code: p.code, name: p.name }]),
    );
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    return this.mapNeedRequestDto(updated!, orgsById, programsById, usersById);
  }

  // ===========================================================================
  // 3. KẾ HOẠCH ĐÀO TẠO NĂM (FR-PLN-04)
  // ===========================================================================

  private buildAnnualPlanDtos(
    plans: StoredAnnualPlanRecord[],
    scope: ScopeContext,
  ): AnnualPlanDto[] {
    const orgsById = new Map(
      this.lmsStore.getAllOrganizations().map((o) => [o.id, o]),
    );
    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, p]),
    );
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );

    const allClasses = this.sprint2Store
      .listClasses()
      .filter((c) => c.deletedAt === null && c.status !== 'CANCELLED');
    const allEnrollments = this.sprint2Store
      .listAllEnrollments()
      .filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED');
    const allCosts = this.phase2Store.listClassCosts();

    const enrollmentsCountByClass = new Map<string, number>();
    for (const enr of allEnrollments) {
      enrollmentsCountByClass.set(
        enr.classId,
        (enrollmentsCountByClass.get(enr.classId) ?? 0) + 1,
      );
    }

    const costSumByClass = new Map<string, number>();
    for (const cost of allCosts) {
      costSumByClass.set(
        cost.classId,
        (costSumByClass.get(cost.classId) ?? 0) + cost.amount,
      );
    }

    return plans.map((plan) => {
      const rawItems = this.phase2Store.listAnnualPlanItems(plan.id);
      const visibleItems = rawItems.filter((item) => {
        if (!item.orgId) return true;
        const org = orgsById.get(item.orgId);
        if (!org) return true;
        if (scope.dataScope === 'A' || scope.actorScopeOrgPath === '/TKV/') {
          return true;
        }
        return scope.canAccessOrg(org.id, org.materializedPath);
      });

      const itemDtos: AnnualPlanItemDto[] = visibleItems.map((item) =>
        this.mapAnnualPlanItemDto(
          item,
          allClasses,
          enrollmentsCountByClass,
          costSumByClass,
          programsById,
          orgsById,
        ),
      );

      const allocatedBudgetTotal = round2(
        itemDtos.reduce((acc, i) => acc + i.allocatedBudget, 0),
      );
      const actualCostTotal = round2(
        itemDtos.reduce((acc, i) => acc + (i.actualCost ?? 0), 0),
      );
      const totalPlannedClasses = itemDtos.reduce(
        (acc, i) => acc + i.plannedClasses,
        0,
      );
      const totalActualClasses = itemDtos.reduce(
        (acc, i) => acc + (i.actualClasses ?? 0),
        0,
      );
      const disbursementRatePct =
        plan.totalBudget > 0
          ? round2((actualCostTotal / plan.totalBudget) * 100)
          : 0;

      const approver = plan.approvedBy ? usersById.get(plan.approvedBy) : undefined;

      return {
        id: plan.id,
        year: plan.year,
        title: plan.title,
        totalBudget: plan.totalBudget,
        allocatedBudgetTotal,
        actualCostTotal,
        disbursementRatePct,
        totalPlannedClasses,
        totalActualClasses,
        status: plan.status,
        note: plan.approvalNote ?? plan.description,
        approvedBy: plan.approvedBy,
        approvedByName: approver?.fullName ?? null,
        approvedAt: plan.approvedAt,
        items: itemDtos,
        createdBy: plan.createdBy,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
      };
    });
  }

  private mapAnnualPlanItemDto(
    item: StoredAnnualPlanItemRecord,
    allClasses: ReturnType<Sprint2StoreService['listClasses']>,
    enrollmentsCountByClass: Map<string, number>,
    costSumByClass: Map<string, number>,
    programsById: Map<string, { code: string; name: string; category: string }>,
    orgsById: Map<string, OrganizationDto>,
  ): AnnualPlanItemDto {
    const linkedClasses = allClasses.filter(
      (cls) => this.phase2Store.resolveClassPlanItemId(cls) === item.id,
    );
    const actualClasses = linkedClasses.length;
    const actualLearners = linkedClasses.reduce(
      (acc, cls) => acc + (enrollmentsCountByClass.get(cls.id) ?? 0),
      0,
    );
    const actualCost = round2(
      linkedClasses.reduce((acc, cls) => acc + (costSumByClass.get(cls.id) ?? 0), 0),
    );

    const program = programsById.get(item.programId);
    const org = item.orgId ? orgsById.get(item.orgId) : undefined;

    return {
      id: item.id,
      planId: item.planId,
      programId: item.programId,
      programCode: program?.code ?? null,
      programName: program?.name ?? null,
      programCategory: program?.category ?? null,
      orgId: item.orgId,
      orgCode: org?.code ?? null,
      orgName: org?.name ?? null,
      quarter: item.quarter,
      plannedClasses: item.plannedClasses,
      actualClasses,
      plannedLearners: item.plannedLearners,
      actualLearners,
      allocatedBudget: item.allocatedBudget,
      actualCost,
      status: item.status,
      note: item.note,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  public listAnnualPlans(
    query: ListAnnualPlansQueryDto,
    scope: ScopeContext,
  ): AnnualPlanDto[] {
    const plans = this.phase2Store.listAnnualPlans().filter((p) => {
      if (query.year && p.year !== query.year) return false;
      if (query.status && p.status !== query.status) return false;
      return true;
    });

    return this.buildAnnualPlanDtos(plans, scope);
  }

  public async createAnnualPlan(
    body: CreateAnnualPlanDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<AnnualPlanDto> {
    if (
      body.status === 'APPROVED' &&
      auth.activeRole !== 'LD' &&
      auth.activeRole !== 'AD'
    ) {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        'Chỉ Ban Lãnh đạo (LD) hoặc Quản trị hệ thống (AD) mới có quyền phát hành trực tiếp Kế hoạch đào tạo năm ở trạng thái Đã phê duyệt (APPROVED).',
      );
    }

    const orgsById = new Map(
      this.lmsStore.getAllOrganizations().map((o) => [o.id, o]),
    );
    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, p]),
    );

    for (const item of body.items ?? []) {
      if (!programsById.has(item.programId)) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy chương trình đào tạo với mã '${item.programId}'.`,
        );
      }
      if (item.orgId) {
        const org = orgsById.get(item.orgId);
        if (!org) {
          throw new AppException(
            'RESOURCE_NOT_FOUND',
            `Không tìm thấy đơn vị thụ hưởng với mã '${item.orgId}'.`,
          );
        }
        await scope.assertCanAccessOrg(
          org.id,
          org.materializedPath,
          `Chặn lập dòng kế hoạch năm cho đơn vị ngoài phạm vi DataScope (${org.name})`,
        );
      }
    }

    const { plan } = await this.phase2Store.createAnnualPlan({
      year: body.year,
      title:
        body.title?.trim() ||
        `Kế hoạch Đào tạo, Bồi dưỡng & Sát hạch ATVSLĐ Tập đoàn TKV năm ${body.year}`,
      description: body.note ?? null,
      totalBudget: body.totalBudget,
      status: body.status ?? 'DRAFT',
      createdBy: auth.userId,
      items: (body.items ?? []).map((i) => ({
        programId: i.programId,
        orgId: i.orgId ?? null,
        quarter: i.quarter,
        plannedClasses: i.plannedClasses,
        plannedLearners: i.plannedLearners ?? 0,
        allocatedBudget: i.allocatedBudget,
        status: i.status ?? 'NOT_STARTED',
        note: i.note ?? null,
      })),
    });

    return this.buildAnnualPlanDtos([plan], scope)[0];
  }

  public async addAnnualPlanItem(
    planId: string,
    body: UpsertAnnualPlanItemDto,
    scope: ScopeContext,
  ): Promise<AnnualPlanItemDto> {
    const plan = this.phase2Store.findAnnualPlanById(planId);
    if (!plan) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy kế hoạch đào tạo năm với mã '${planId}'.`,
      );
    }

    if (plan.status === 'APPROVED') {
      throw new AppException('ANNUAL_PLAN_ALREADY_APPROVED');
    }

    const programsById = new Map(
      this.sprint2Store.listPrograms().map((p) => [p.id, p]),
    );
    if (!programsById.has(body.programId)) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy chương trình đào tạo với mã '${body.programId}'.`,
      );
    }

    const orgsById = new Map(
      this.lmsStore.getAllOrganizations().map((o) => [o.id, o]),
    );
    if (body.orgId) {
      const org = orgsById.get(body.orgId);
      if (!org) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị thụ hưởng với mã '${body.orgId}'.`,
        );
      }
      await scope.assertCanAccessOrg(
        org.id,
        org.materializedPath,
        `Chặn thêm dòng kế hoạch cho đơn vị ngoài phạm vi DataScope (${org.name})`,
      );
    }

    const saved = await this.phase2Store.upsertAnnualPlanItem(planId, {
      id: body.id,
      programId: body.programId,
      orgId: body.orgId ?? null,
      quarter: body.quarter,
      plannedClasses: body.plannedClasses,
      plannedLearners: body.plannedLearners ?? 0,
      allocatedBudget: body.allocatedBudget,
      status: body.status ?? 'NOT_STARTED',
      note: body.note ?? null,
    });

    const allClasses = this.sprint2Store
      .listClasses()
      .filter((c) => c.deletedAt === null && c.status !== 'CANCELLED');
    const enrollmentsCountByClass = new Map<string, number>();
    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (enr.status === 'ACTIVE' || enr.status === 'COMPLETED') {
        enrollmentsCountByClass.set(
          enr.classId,
          (enrollmentsCountByClass.get(enr.classId) ?? 0) + 1,
        );
      }
    }
    const costSumByClass = new Map<string, number>();
    for (const cost of this.phase2Store.listClassCosts()) {
      costSumByClass.set(
        cost.classId,
        (costSumByClass.get(cost.classId) ?? 0) + cost.amount,
      );
    }

    return this.mapAnnualPlanItemDto(
      saved,
      allClasses,
      enrollmentsCountByClass,
      costSumByClass,
      programsById,
      orgsById,
    );
  }

  public async approveAnnualPlan(
    planId: string,
    body: ApproveAnnualPlanDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<AnnualPlanDto> {
    const plan = this.phase2Store.findAnnualPlanById(planId);
    if (!plan) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy kế hoạch đào tạo năm với mã '${planId}'.`,
      );
    }

    if (plan.status === 'APPROVED') {
      throw new AppException('ANNUAL_PLAN_ALREADY_APPROVED');
    }

    const action = body.action ?? 'APPROVE';
    const now = new Date().toISOString();

    if (action === 'SUBMIT') {
      const updated = await this.phase2Store.updateAnnualPlanApproval(planId, {
        status: 'PENDING_APPROVAL',
        submittedBy: auth.userId,
        submittedAt: now,
        approvalNote: body.note ?? plan.approvalNote,
      });
      return this.buildAnnualPlanDtos([updated!], scope)[0];
    }

    // Chỉ Ban Lãnh đạo (LD) hoặc Quản trị hệ thống (AD) được phép APPROVE / REJECT chính thức
    if (auth.activeRole !== 'LD' && auth.activeRole !== 'AD') {
      throw new AppException(
        'RBAC_PERMISSION_DENIED',
        `Vai trò '${auth.activeRole}' chỉ được phép trình duyệt (SUBMIT) Kế hoạch đào tạo năm, không có thẩm quyền phê duyệt chính thức (chỉ dành cho LD / AD).`,
        {
          activeRole: auth.activeRole,
          allowedRoles: ['LD', 'AD'],
          action,
        },
      );
    }

    const nextStatus = action === 'REJECT' ? 'REJECTED' : 'APPROVED';
    const updated = await this.phase2Store.updateAnnualPlanApproval(planId, {
      status: nextStatus,
      approvedBy: auth.userId,
      approvedAt: now,
      approvalNote: body.note ?? plan.approvalNote,
    });

    return this.buildAnnualPlanDtos([updated!], scope)[0];
  }

  // ===========================================================================
  // 4. QUẢN LÝ CHI PHÍ ĐÀO TẠO THEO LỚP (FR-PLN-05)
  // ===========================================================================

  private mapClassCostDto(
    cost: StoredClassCostRecord,
    classesById: Map<
      string,
      { id: string; code: string; name: string; courseId: string; hostOrgId: string }
    >,
    coursesById: Map<string, { title: string; estimatedHours: number }>,
    orgsById: Map<string, OrganizationDto>,
    usersById: Map<string, StoredUserRecord>,
  ): ClassCostDto {
    const cls = classesById.get(cost.classId);
    const course = cls ? coursesById.get(cls.courseId) : undefined;
    const hostOrg = cls ? orgsById.get(cls.hostOrgId) : undefined;
    const recorder = cost.recordedBy ? usersById.get(cost.recordedBy) : undefined;

    return {
      id: cost.id,
      classId: cost.classId,
      classCode: cls?.code ?? null,
      className: cls?.name ?? null,
      courseTitle: course?.title ?? null,
      hostOrgId: cls?.hostOrgId ?? null,
      hostOrgCode: hostOrg?.code ?? null,
      hostOrgName: hostOrg?.name ?? null,
      costCategory: cost.costCategory,
      amount: cost.amount,
      note: cost.note ?? cost.title,
      recordedBy: cost.recordedBy,
      recordedByName: recorder?.fullName ?? null,
      recordedAt: cost.recordedAt,
    };
  }

  public async listTrainingCosts(
    query: ListTrainingCostsQueryDto,
    scope: ScopeContext,
  ): Promise<CostSummaryDto> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const classesById = new Map(
      this.sprint2Store.listClasses().map((c) => [c.id, c]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    const planItemsById = new Map(
      this.phase2Store.listAnnualPlanItems().map((pi) => [pi.id, pi]),
    );
    const plansById = new Map(
      this.phase2Store.listAnnualPlans().map((p) => [p.id, p]),
    );

    let filterOrg: OrganizationDto | undefined;
    if (query.orgId?.trim()) {
      filterOrg = orgsById.get(query.orgId.trim());
      if (!filterOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị tổ chức với mã '${query.orgId}'.`,
        );
      }
      await scope.assertCanAccessOrg(
        filterOrg.id,
        filterOrg.materializedPath,
        `Chặn truy xuất chi phí đào tạo chéo đơn vị ngoài phạm vi DataScope (${filterOrg.name})`,
      );
    }

    if (query.classId?.trim()) {
      const cls = classesById.get(query.classId.trim());
      if (!cls) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy lớp học với mã '${query.classId}'.`,
        );
      }
      const hostOrg = orgsById.get(cls.hostOrgId);
      if (hostOrg) {
        await scope.assertCanAccessOrg(
          hostOrg.id,
          hostOrg.materializedPath,
          `Chặn truy xuất chi phí lớp học thuộc đơn vị khác (${hostOrg.name})`,
        );
      }
    }

    const search = query.search?.trim() || '';
    const targetYear = query.year ?? null;

    const matchingCosts = this.phase2Store.listClassCosts().filter((cost) => {
      const cls = classesById.get(cost.classId);
      if (!cls) return false;
      const hostOrg = orgsById.get(cls.hostOrgId);
      if (!hostOrg || !scope.canAccessOrg(hostOrg.id, hostOrg.materializedPath)) {
        return false;
      }
      if (
        filterOrg &&
        !isOrgPathInTree(filterOrg.materializedPath, hostOrg.materializedPath)
      ) {
        return false;
      }
      if (query.classId?.trim() && cost.classId !== query.classId.trim()) {
        return false;
      }
      if (query.costCategory && cost.costCategory !== query.costCategory) {
        return false;
      }

      const planItemId = this.phase2Store.resolveClassPlanItemId(cls);
      const planItem = planItemId ? planItemsById.get(planItemId) : undefined;
      const linkedPlan = planItem ? plansById.get(planItem.planId) : undefined;
      const costYear =
        linkedPlan?.year ?? new Date(cost.recordedAt).getUTCFullYear();
      const costQuarter =
        planItem?.quarter ?? resolveQuarterFromIso(cost.recordedAt);

      if (targetYear !== null && costYear !== targetYear) return false;
      if (query.quarter && costQuarter !== query.quarter) return false;

      if (search) {
        const course = coursesById.get(cls.courseId);
        return matchesSearchVN(
          `${cls.code} ${cls.name} ${course?.title ?? ''} ${hostOrg.code} ${hostOrg.name} ${cost.title ?? ''} ${cost.note ?? ''}`,
          search,
        );
      }
      return true;
    });

    const totalActualCost = round2(
      matchingCosts.reduce((acc, c) => acc + c.amount, 0),
    );

    const summaryYear = targetYear ?? 2026;
    const annualPlan = this.phase2Store.findAnnualPlanByYear(summaryYear);
    const planItems = annualPlan
      ? this.phase2Store.listAnnualPlanItems(annualPlan.id)
      : [];

    const isGroupWideScope =
      !filterOrg &&
      (scope.dataScope === 'A' || scope.actorScopeOrgPath === '/TKV/');

    let totalAnnualBudget = 0;
    let totalAllocatedBudget = 0;

    if (isGroupWideScope) {
      totalAnnualBudget = annualPlan?.totalBudget ?? 0;
      totalAllocatedBudget = round2(
        planItems
          .filter((pi) => !query.quarter || pi.quarter === query.quarter)
          .reduce((acc, pi) => acc + pi.allocatedBudget, 0),
      );
      if (query.quarter) {
        totalAnnualBudget = totalAllocatedBudget;
      }
    } else {
      const scopedPlanItems = planItems.filter((pi) => {
        if (query.quarter && pi.quarter !== query.quarter) return false;
        if (!pi.orgId) return false;
        const org = orgsById.get(pi.orgId);
        if (!org) return false;
        if (filterOrg) {
          return isOrgPathInTree(filterOrg.materializedPath, org.materializedPath);
        }
        return scope.canAccessOrg(org.id, org.materializedPath);
      });
      totalAllocatedBudget = round2(
        scopedPlanItems.reduce((acc, pi) => acc + pi.allocatedBudget, 0),
      );
      totalAnnualBudget = totalAllocatedBudget;
    }

    const budgetDenominator =
      totalAnnualBudget > 0 ? totalAnnualBudget : totalAllocatedBudget;
    const disbursementRatePct =
      budgetDenominator > 0
        ? round2((totalActualCost / budgetDenominator) * 100)
        : 0;
    const remainingBudget = Math.max(0, round2(budgetDenominator - totalActualCost));

    // Tính số học viên & giờ đào tạo của các lớp thuộc phạm vi chi phí
    const scopedClassIds = new Set<string>();
    for (const cls of classesById.values()) {
      const hostOrg = orgsById.get(cls.hostOrgId);
      if (!hostOrg || !scope.canAccessOrg(hostOrg.id, hostOrg.materializedPath)) {
        continue;
      }
      if (
        filterOrg &&
        !isOrgPathInTree(filterOrg.materializedPath, hostOrg.materializedPath)
      ) {
        continue;
      }
      if (query.classId?.trim() && cls.id !== query.classId.trim()) continue;
      scopedClassIds.add(cls.id);
    }

    let totalLearners = 0;
    let totalTrainingHours = 0;
    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (!scopedClassIds.has(enr.classId)) continue;
      if (enr.status !== 'ACTIVE' && enr.status !== 'COMPLETED') continue;
      totalLearners += 1;
      const cls = classesById.get(enr.classId);
      const course = cls ? coursesById.get(cls.courseId) : undefined;
      const estHours = course?.estimatedHours ?? 0;
      totalTrainingHours +=
        enr.status === 'COMPLETED'
          ? estHours
          : round2((enr.progressPct / 100) * estHours);
    }

    const avgCostPerLearner =
      totalLearners > 0 ? Math.round(totalActualCost / totalLearners) : 0;
    const avgCostPerTrainingHour =
      totalTrainingHours > 0
        ? Math.round(totalActualCost / totalTrainingHours)
        : 0;

    const byCategory: CostCategoryBreakdownDto[] = COST_CATEGORIES.map(
      (cat: CostCategory) => {
        const catItems = matchingCosts.filter((c) => c.costCategory === cat);
        const amount = round2(catItems.reduce((acc, c) => acc + c.amount, 0));
        const percentage =
          totalActualCost > 0 ? round2((amount / totalActualCost) * 100) : 0;
        return {
          costCategory: cat,
          label: COST_CATEGORY_LABELS_VN[cat],
          amount,
          percentage,
          itemCount: catItems.length,
        };
      },
    );

    let pagedCosts = matchingCosts;
    if (query.page && query.limit) {
      const start = (query.page - 1) * query.limit;
      pagedCosts = matchingCosts.slice(start, start + query.limit);
    } else if (query.limit) {
      pagedCosts = matchingCosts.slice(0, query.limit);
    }

    const items = pagedCosts.map((c) =>
      this.mapClassCostDto(c, classesById, coursesById, orgsById, usersById),
    );

    return {
      year: targetYear ?? summaryYear,
      totalAnnualBudget,
      totalAllocatedBudget,
      totalActualCost,
      disbursementRatePct,
      remainingBudget,
      avgCostPerLearner,
      avgCostPerTrainingHour,
      byCategory,
      items,
    };
  }

  public async createTrainingCost(
    body: CreateClassCostDto,
    auth: AuthenticatedUserContext,
    scope: ScopeContext,
  ): Promise<ClassCostDto> {
    const cls = this.sprint2Store
      .listClasses()
      .find((c) => c.id === body.classId);
    if (!cls) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy lớp học với mã '${body.classId}'.`,
      );
    }

    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const hostOrg = orgsById.get(cls.hostOrgId);
    if (!hostOrg) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy đơn vị chủ trì của lớp '${cls.code}'.`,
      );
    }

    // Chống lỗ hổng IDOR ghi nhận chi phí chéo đơn vị thành viên TKV
    await scope.assertCanAccessOrg(
      hostOrg.id,
      hostOrg.materializedPath,
      `Chặn ghi nhận chi phí đào tạo chéo đơn vị ngoài phạm vi DataScope (${hostOrg.name} — Lớp ${cls.code})`,
    );

    const created = await this.phase2Store.createClassCost({
      classId: cls.id,
      costCategory: body.costCategory,
      amount: body.amount,
      title: body.note ?? null,
      note: body.note ?? null,
      recordedBy: auth.userId,
      recordedAt: body.recordedAt,
    });

    const classesById = new Map(
      this.sprint2Store.listClasses().map((c) => [c.id, c]),
    );
    const coursesById = new Map(
      this.sprint2Store.listCourses().map((c) => [c.id, c]),
    );
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );

    return this.mapClassCostDto(
      created,
      classesById,
      coursesById,
      orgsById,
      usersById,
    );
  }

  // ===========================================================================
  // 5. HỒ SƠ GIẢNG VIÊN NỘI BỘ & THỈNH GIẢNG (FR-PLN-06)
  // ===========================================================================

  private mapInstructorProfileDto(
    profile: StoredInstructorProfileRecord,
    user: StoredUserRecord,
    orgsById: Map<string, OrganizationDto>,
    positionsById: Map<string, { name: string }>,
    allClasses: ReturnType<Sprint2StoreService['listClasses']>,
    enrollmentsCountByClass: Map<string, number>,
    upcomingSessionsByClass: Map<string, number>,
  ): InstructorProfileDto {
    const org = orgsById.get(user.orgId);
    const pos = user.positionId ? positionsById.get(user.positionId) : undefined;

    const taughtClasses = allClasses.filter(
      (c) =>
        c.deletedAt === null &&
        c.status !== 'CANCELLED' &&
        c.instructorId === profile.userId,
    );
    const activeClasses = taughtClasses.filter(
      (c) => c.status === 'IN_PROGRESS' || c.status === 'OPEN_ENROLLMENT',
    );
    const totalLearnersTaught = taughtClasses.reduce(
      (acc, c) => acc + (enrollmentsCountByClass.get(c.id) ?? 0),
      0,
    );
    const upcomingSessionsCount = taughtClasses.reduce(
      (acc, c) => acc + (upcomingSessionsByClass.get(c.id) ?? 0),
      0,
    );

    return {
      userId: profile.userId,
      employeeCode: user.employeeCode,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      orgId: user.orgId,
      orgCode: org?.code ?? null,
      orgName: org?.name ?? null,
      positionName: profile.academicTitle ?? pos?.name ?? null,
      instructorType: profile.instructorType,
      specialty: profile.specialty,
      bio: profile.bio,
      hourlyRate: profile.hourlyRate,
      avgRating: profile.avgRating,
      totalClassesTaught: taughtClasses.length,
      activeClassesCount: activeClasses.length,
      totalLearnersTaught,
      upcomingSessionsCount,
      updatedAt: profile.updatedAt,
    };
  }

  public async listInstructors(
    query: ListInstructorsQueryDto,
    scope: ScopeContext,
  ): Promise<InstructorProfileDto[]> {
    const allOrgs = this.lmsStore.getAllOrganizations();
    const orgsById = new Map(allOrgs.map((o) => [o.id, o]));
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    const positionsById = new Map(
      this.lmsStore.getAllPositions().map((p) => [p.id, p]),
    );

    let filterOrg: OrganizationDto | undefined;
    if (query.orgId?.trim()) {
      filterOrg = orgsById.get(query.orgId.trim());
      if (!filterOrg) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          `Không tìm thấy đơn vị với mã '${query.orgId}'.`,
        );
      }
      await scope.assertCanAccessOrg(
        filterOrg.id,
        filterOrg.materializedPath,
        `Chặn tra cứu hồ sơ giảng viên ngoài phạm vi DataScope (${filterOrg.name})`,
      );
    }

    const allClasses = this.sprint2Store.listClasses();
    const enrollmentsCountByClass = new Map<string, number>();
    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (enr.status === 'ACTIVE' || enr.status === 'COMPLETED') {
        enrollmentsCountByClass.set(
          enr.classId,
          (enrollmentsCountByClass.get(enr.classId) ?? 0) + 1,
        );
      }
    }

    const nowMs = Date.now();
    const upcomingSessionsByClass = new Map<string, number>();
    for (const sess of this.phase2Store.listAllAttendanceSessions()) {
      if (Date.parse(sess.endTime) >= nowMs) {
        upcomingSessionsByClass.set(
          sess.classId,
          (upcomingSessionsByClass.get(sess.classId) ?? 0) + 1,
        );
      }
    }

    const vbsOrg = orgsById.get(SEED_ORG_IDS.VBS);
    const search = query.search?.trim() || '';

    let profiles = this.phase2Store.listInstructorProfiles().filter((profile) => {
      const user = usersById.get(profile.userId);
      if (!user) return false;
      if (query.instructorType && profile.instructorType !== query.instructorType) {
        return false;
      }

      const userOrg = orgsById.get(user.orgId);
      if (filterOrg) {
        if (
          !userOrg ||
          !isOrgPathInTree(filterOrg.materializedPath, userOrg.materializedPath)
        ) {
          return false;
        }
      } else if (scope.dataScope !== 'A' && scope.actorScopeOrgPath !== '/TKV/') {
        const inOwnScope =
          userOrg && scope.canAccessOrg(userOrg.id, userOrg.materializedPath);
        const isSharedVbsFaculty =
          profile.instructorType === 'VISITING' ||
          (vbsOrg &&
            userOrg &&
            isOrgPathInTree(vbsOrg.materializedPath, userOrg.materializedPath));
        const teachesInOwnScope = allClasses.some((cls) => {
          if (cls.instructorId !== profile.userId) return false;
          const hostOrg = orgsById.get(cls.hostOrgId);
          return hostOrg
            ? scope.canAccessOrg(hostOrg.id, hostOrg.materializedPath)
            : false;
        });

        if (!inOwnScope && !isSharedVbsFaculty && !teachesInOwnScope) {
          return false;
        }
      }

      if (search) {
        return matchesSearchVN(
          `${user.fullName} ${user.employeeCode ?? ''} ${user.email ?? ''} ${profile.specialty} ${profile.bio ?? ''} ${userOrg?.name ?? ''}`,
          search,
        );
      }
      return true;
    });

    if (query.page && query.limit) {
      const start = (query.page - 1) * query.limit;
      profiles = profiles.slice(start, start + query.limit);
    } else if (query.limit) {
      profiles = profiles.slice(0, query.limit);
    }

    return profiles.map((p) =>
      this.mapInstructorProfileDto(
        p,
        usersById.get(p.userId)!,
        orgsById,
        positionsById,
        allClasses,
        enrollmentsCountByClass,
        upcomingSessionsByClass,
      ),
    );
  }

  public async upsertInstructor(
    body: UpsertInstructorProfileDto,
    scope: ScopeContext,
  ): Promise<InstructorProfileDto> {
    const usersById = new Map(
      this.lmsStore.getAllUserRecords().map((u) => [u.id, u]),
    );
    const user = usersById.get(body.userId);
    if (!user) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        `Không tìm thấy tài khoản người dùng với mã '${body.userId}'.`,
      );
    }

    const orgsById = new Map(
      this.lmsStore.getAllOrganizations().map((o) => [o.id, o]),
    );
    const userOrg = orgsById.get(user.orgId);
    if (userOrg) {
      await scope.assertCanAccessUser(
        user.id,
        userOrg.id,
        userOrg.materializedPath,
        `Chặn cập nhật hồ sơ giảng viên thuộc đơn vị ngoài phạm vi DataScope (${user.fullName} — ${userOrg.name})`,
      );
    }

    const saved = await this.phase2Store.upsertInstructorProfile({
      userId: user.id,
      instructorType: body.instructorType ?? 'INTERNAL',
      specialty: body.specialty,
      bio: body.bio,
      hourlyRate: body.hourlyRate ?? 0,
    });

    const positionsById = new Map(
      this.lmsStore.getAllPositions().map((p) => [p.id, p]),
    );
    const allClasses = this.sprint2Store.listClasses();
    const enrollmentsCountByClass = new Map<string, number>();
    for (const enr of this.sprint2Store.listAllEnrollments()) {
      if (enr.status === 'ACTIVE' || enr.status === 'COMPLETED') {
        enrollmentsCountByClass.set(
          enr.classId,
          (enrollmentsCountByClass.get(enr.classId) ?? 0) + 1,
        );
      }
    }
    const upcomingSessionsByClass = new Map<string, number>();
    const nowMs = Date.now();
    for (const sess of this.phase2Store.listAllAttendanceSessions()) {
      if (Date.parse(sess.endTime) >= nowMs) {
        upcomingSessionsByClass.set(
          sess.classId,
          (upcomingSessionsByClass.get(sess.classId) ?? 0) + 1,
        );
      }
    }

    return this.mapInstructorProfileDto(
      saved,
      user,
      orgsById,
      positionsById,
      allClasses,
      enrollmentsCountByClass,
      upcomingSessionsByClass,
    );
  }
}
