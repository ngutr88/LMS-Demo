import {
  ApiErrorCode,
  ApiErrorResponse,
  ApiSuccessResponse,
  ApproveClassCompletionDto,
  ApproveClassCompletionResponseDto,
  ApproveEnrollmentsDto,
  ApproveEnrollmentsResponseDto,
  AssignmentDto,
  AssignmentSubmissionDto,
  AssignmentSummaryDto,
  AssignmentUploadUrlResponseDto,
  AuditLogDto,
  AuditLogQueryParams,
  CatalogItemDto,
  CatalogType,
  CertificateDto,
  CertificatePdfDownloadDto,
  CertificateTemplateDto,
  ChangePasswordDto,
  ClassCompletionOverviewDto,
  ClassDetailDto,
  ClassDto,
  ClassEnrollmentDto,
  CourseDetailDto,
  CourseDto,
  CourseLearningStateDto,
  CreateCertificateTemplateDto,
  CreateExamQuestionDto,
  CreateExamSessionDto,
  EvaluateClassCompletionDto,
  ExamAttemptResultDto,
  ExamAttemptStatus,
  ExamEssayGradingDetailDto,
  ExamPaperDto,
  ExamQuestionDto,
  ExamQuestionReportDto,
  ExamSessionDto,
  ExamSessionMonitorDto,
  ExamSessionProctoringItemDto,
  ExamStartDto,
  ExportReportDto,
  ExportReportResponseDto,
  GenerateExamPaperDto,
  GenerateExamPapersResponseDto,
  GradeExamEssayDto,
  LearnerExamSessionItemDto,
  ListCertificatesQueryDto,
  ListExamPapersQueryDto,
  ListExamQuestionReportsQueryDto,
  ListExamQuestionsQueryDto,
  ListExamSessionsQueryDto,
  ListLearnerExamSessionsQueryDto,
  ListNotificationsQueryDto,
  ListNotificationsResponseDto,
  MarkNotificationsReadResponseDto,
  NotificationCategory,
  PublicCertificateVerificationDto,
  RecordExamViolationDto,
  RecordExamViolationResponseDto,
  ReportAnalyticsResponseDto,
  ReportDateRangeQueryDto,
  ReportExamQuestionDto,
  ReportUnitSummaryItemDto,
  ResolveExamQuestionReportDto,
  RevokeCertificateDto,
  SaveExamAnswersDto,
  SaveExamAnswersResponseDto,
  StartExamDto,
  SubmitExamDto,
  SuspendExamAttemptDto,
  UpdateCertificateTemplateDto,
  UpdateExamQuestionDto,
  UpdateExamSessionDto,
  CreateClassDto,
  CreateCourseDto,
  CreateLessonNoteDto,
  CreateProgramDto,
  CreateUserDto,
  EnrollClassDto,
  EnrollClassResponseDto,
  FinalizeMaterialDto,
  GradeAssignmentDto,
  HealthStatusDto,
  HrSyncResultDto,
  ImportEnrollmentsRequestDto,
  ImportEnrollmentsResponseDto,
  ImportUsersRequestDto,
  ImportUsersResultDto,
  LearnerDashboardDto,
  LessonNoteDto,
  ListAssignmentsQueryDto,
  ListAssignmentSubmissionsQueryDto,
  ListClassesQueryDto,
  ListClassEnrollmentsQueryDto,
  ListCoursesQueryDto,
  ListMaterialsQueryDto,
  ListProgramsQueryDto,
  ListScheduleQueryDto,
  LoginRequestDto,
  LoginResponseDto,
  MarkLessonCompletedDto,
  MarkLessonCompletedResponseDto,
  MaterialDto,
  MeProfileDto,
  MfaVerifyDto,
  OpsDashboardDto,
  OrganizationTreeNodeDto,
  ProgramDto,
  RbacMatrixDto,
  RequestAssignmentUploadUrlDto,
  RequestUploadUrlDto,
  RoleCode,
  SaveAssignmentDraftDto,
  ScheduleEventDto,
  ScormAttemptStateDto,
  ScormCommitDto,
  ScormCommitResponseDto,
  ScormStateQueryDto,
  SsoCallbackDto,
  SsoInitiateResponseDto,
  SubmitAssignmentDto,
  SystemSettingsDto,
  UpdateClassDto,
  UpdateCourseDto,
  UpdateLessonNoteDto,
  UpdateMaterialDto,
  UpdateProfileDto,
  UpdateProgramDto,
  UpdateRbacMatrixDto,
  UpdateSystemSettingsDto,
  UpdateUserDto,
  UploadUrlResponseDto,
  UpsertCatalogItemDto,
  UserDto,
  UserListQueryParams,
  VideoHeartbeatDto,
  VideoHeartbeatResponseDto,
  AnnualPlanDto,
  AnnualPlanItemDto,
  ApproveAnnualPlanDto,
  AttendanceSessionDto,
  BulkUpdateAttendanceRecordsDto,
  ClassCostDto,
  CompetencyDto,
  CostSummaryDto,
  CreateAnnualPlanDto,
  CreateAttendanceSessionDto,
  CreateClassCostDto,
  CreateCompetencyDto,
  CreateDiscussionReplyDto,
  CreateDiscussionThreadDto,
  CreateNeedSurveyDto,
  CreateTrainingNeedRequestDto,
  DecideTrainingNeedRequestDto,
  DiscussionReplyDto,
  DiscussionThreadDto,
  ExecutiveKpiReportDto,
  ExecutiveOverviewDto,
  ExecutiveReportQueryDto,
  FeedbackSurveySummaryDto,
  InstructorProfileDto,
  ListAnnualPlansQueryDto,
  ListClassDiscussionsQueryDto,
  ListCompetenciesQueryDto,
  ListCompetencyFrameworksQueryDto,
  ListInstructorsQueryDto,
  ListNeedRequestsQueryDto,
  ListNeedSurveysQueryDto,
  ListTrainingCostsQueryDto,
  NeedSurveyDto,
  NeedSurveyResponseDto,
  PositionCompetencyFrameworkDto,
  QrCheckinDto,
  QrCheckinResponseDto,
  RefreshAttendanceQrDto,
  SubmitFeedbackSurveyDto,
  SubmitNeedSurveyResponseDto,
  TogglePinDiscussionDto,
  TrainingNeedRequestDto,
  UpsertAnnualPlanItemDto,
  UpsertInstructorProfileDto,
  UpsertPositionCompetenciesDto,
  AskAiTutorDto,
  AskAiTutorResponseDto,
  CreateOfflineLeaseDto,
  GenerateAiQuizDto,
  AiPdfTextDto,
  AiCourseDto,
  GenerateAiQuizResponseDto,
  LeaderboardQueryDto,
  LearnerLeaderboardOverviewDto,
  ListOfflinePackagesQueryDto,
  ListRecertificationAlertsQueryDto,
  OfflineDeviceLeaseDto,
  OfflinePackageDto,
  RecertificationAlertDto,
  RedeemRewardDto,
  RedeemRewardResponseDto,
  RevokeOfflineLeaseDto,
  RunRecertificationScanDto,
  RunRecertificationScanResponseDto,
  SyncOfflineProgressBatchDto,
  SyncOfflineProgressBatchResponseDto,
} from '@lms/shared-types';

export type ClientPlatform = 'web' | 'mobile-ios' | 'mobile-android';

export class LmsApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode | string;
  public readonly details?: Record<string, unknown>;
  public readonly traceId?: string;

  constructor(params: {
    status: number;
    code: ApiErrorCode | string;
    message: string;
    details?: Record<string, unknown>;
    traceId?: string;
  }) {
    super(params.message);
    this.name = 'LmsApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.traceId = params.traceId;
    Object.setPrototypeOf(this, LmsApiError.prototype);
  }
}

export function isLmsApiError(err: unknown): err is LmsApiError {
  return err instanceof LmsApiError;
}

export interface ApiClientAuthContext {
  accessToken?: string | null;
  refreshToken?: string | null;
  activeRole?: RoleCode | null;
}

export interface LmsApiClientOptions {
  baseUrl?: string;
  clientPlatform?: ClientPlatform;
  getAuthContext?: () => ApiClientAuthContext;
  onTokensRefreshed?: (tokens: { accessToken: string; refreshToken?: string }) => void;
  onSessionExpired?: (error: LmsApiError) => void;
  fetchImpl?: typeof fetch;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
  activeRoleOverride?: RoleCode;
  signal?: AbortSignal;
}

function resolveDefaultBaseUrl(): string {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_API_URL) {
    // In the browser, prefer relative '/api/v1' via Next.js rewrites when on localhost/intranet
    // unless NEXT_PUBLIC_API_URL is explicitly needed on SSR.
    if (typeof window !== 'undefined') {
      return '/api/v1';
    }
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    return '/api/v1';
  }
  return 'http://127.0.0.1:4000/api/v1';
}

function buildQueryString(
  query?: Record<string, string | number | boolean | null | undefined>
): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== null && val !== '') {
      params.append(key, String(val));
    }
  }
  const str = params.toString();
  return str ? `?${str}` : '';
}

export class LmsApiClient {
  private baseUrl: string;
  private clientPlatform: ClientPlatform;
  private internalAccessToken: string | null = null;
  private internalRefreshToken: string | null = null;
  private internalActiveRole: RoleCode | null = null;
  private getAuthContextFn?: () => ApiClientAuthContext;
  private onTokensRefreshedFn?: (tokens: { accessToken: string; refreshToken?: string }) => void;
  private onSessionExpiredFn?: (error: LmsApiError) => void;
  private fetchFn: typeof fetch;
  private refreshInFlight: Promise<string | null> | null = null;

  public readonly auth: {
    initiateSso: (params?: { redirectUri?: string }) => Promise<ApiSuccessResponse<SsoInitiateResponseDto>>;
    ssoCallback: (payload: SsoCallbackDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    login: (payload: LoginRequestDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    verifyMfa: (payload: MfaVerifyDto) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    refresh: (payload?: { refreshToken?: string }) => Promise<ApiSuccessResponse<LoginResponseDto>>;
    logout: () => Promise<ApiSuccessResponse<{ loggedOut: boolean }>>;
  };

  public readonly me: {
    get: () => Promise<ApiSuccessResponse<MeProfileDto>>;
    updateProfile: (payload: UpdateProfileDto) => Promise<ApiSuccessResponse<MeProfileDto>>;
    changePassword: (
      payload: ChangePasswordDto
    ) => Promise<ApiSuccessResponse<{ changed: boolean; message?: string }>>;
  };

  public readonly admin: {
    listUsers: (params?: UserListQueryParams) => Promise<ApiSuccessResponse<UserDto[]>>;
    createUser: (payload: CreateUserDto) => Promise<ApiSuccessResponse<UserDto>>;
    updateUser: (id: string, payload: UpdateUserDto) => Promise<ApiSuccessResponse<UserDto>>;
    importUsers: (
      payload: ImportUsersRequestDto | FormData
    ) => Promise<ApiSuccessResponse<ImportUsersResultDto>>;
    triggerHrSync: () => Promise<ApiSuccessResponse<HrSyncResultDto>>;
    getOrganizationsTree: () => Promise<ApiSuccessResponse<OrganizationTreeNodeDto[]>>;
    listCatalogs: (
      type: CatalogType,
      params?: { search?: string }
    ) => Promise<ApiSuccessResponse<CatalogItemDto[]>>;
    upsertCatalog: (
      type: CatalogType,
      payload: UpsertCatalogItemDto
    ) => Promise<ApiSuccessResponse<CatalogItemDto>>;
    getRbacMatrix: () => Promise<ApiSuccessResponse<RbacMatrixDto>>;
    updateRbacMatrix: (payload: UpdateRbacMatrixDto) => Promise<ApiSuccessResponse<RbacMatrixDto>>;
    getSettings: () => Promise<ApiSuccessResponse<SystemSettingsDto>>;
    updateSettings: (
      payload: UpdateSystemSettingsDto
    ) => Promise<ApiSuccessResponse<SystemSettingsDto>>;
    listAuditLogs: (params?: AuditLogQueryParams) => Promise<ApiSuccessResponse<AuditLogDto[]>>;
    exportAuditLogs: (params?: AuditLogQueryParams) => Promise<string>;
  };

  public readonly health: {
    check: () => Promise<ApiSuccessResponse<HealthStatusDto>>;
  };

  public readonly planning: {
    listPrograms: (params?: ListProgramsQueryDto) => Promise<ApiSuccessResponse<ProgramDto[]>>;
    createProgram: (payload: CreateProgramDto) => Promise<ApiSuccessResponse<ProgramDto>>;
    updateProgram: (
      id: string,
      payload: UpdateProgramDto
    ) => Promise<ApiSuccessResponse<ProgramDto>>;
    listCompetencies: (
      params?: ListCompetenciesQueryDto
    ) => Promise<ApiSuccessResponse<CompetencyDto[]>>;
    createCompetency: (payload: CreateCompetencyDto) => Promise<ApiSuccessResponse<CompetencyDto>>;
    listCompetencyFrameworks: (
      params?: ListCompetencyFrameworksQueryDto
    ) => Promise<ApiSuccessResponse<PositionCompetencyFrameworkDto[]>>;
    updatePositionCompetencies: (
      positionId: string,
      payload: UpsertPositionCompetenciesDto
    ) => Promise<ApiSuccessResponse<PositionCompetencyFrameworkDto>>;
    listNeedSurveys: (
      params?: ListNeedSurveysQueryDto
    ) => Promise<ApiSuccessResponse<NeedSurveyDto[]>>;
    createNeedSurvey: (payload: CreateNeedSurveyDto) => Promise<ApiSuccessResponse<NeedSurveyDto>>;
    respondNeedSurvey: (
      surveyId: string,
      payload: SubmitNeedSurveyResponseDto
    ) => Promise<ApiSuccessResponse<NeedSurveyResponseDto>>;
    listNeedRequests: (
      params?: ListNeedRequestsQueryDto
    ) => Promise<ApiSuccessResponse<TrainingNeedRequestDto[]>>;
    createNeedRequest: (
      payload: CreateTrainingNeedRequestDto
    ) => Promise<ApiSuccessResponse<TrainingNeedRequestDto>>;
    decideNeedRequest: (
      requestId: string,
      payload: DecideTrainingNeedRequestDto
    ) => Promise<ApiSuccessResponse<TrainingNeedRequestDto>>;
    listAnnualPlans: (
      params?: ListAnnualPlansQueryDto
    ) => Promise<ApiSuccessResponse<AnnualPlanDto[]>>;
    createAnnualPlan: (payload: CreateAnnualPlanDto) => Promise<ApiSuccessResponse<AnnualPlanDto>>;
    addAnnualPlanItem: (
      planId: string,
      payload: UpsertAnnualPlanItemDto
    ) => Promise<ApiSuccessResponse<AnnualPlanItemDto>>;
    approveAnnualPlan: (
      planId: string,
      payload?: ApproveAnnualPlanDto
    ) => Promise<ApiSuccessResponse<AnnualPlanDto>>;
    listTrainingCosts: (
      params?: ListTrainingCostsQueryDto
    ) => Promise<ApiSuccessResponse<CostSummaryDto>>;
    createTrainingCost: (payload: CreateClassCostDto) => Promise<ApiSuccessResponse<ClassCostDto>>;
    listInstructors: (
      params?: ListInstructorsQueryDto
    ) => Promise<ApiSuccessResponse<InstructorProfileDto[]>>;
    upsertInstructor: (
      payload: UpsertInstructorProfileDto
    ) => Promise<ApiSuccessResponse<InstructorProfileDto>>;
  };

  public readonly materials: {
    list: (params?: ListMaterialsQueryDto) => Promise<ApiSuccessResponse<MaterialDto[]>>;
    get: (id: string) => Promise<ApiSuccessResponse<MaterialDto>>;
    requestUploadUrl: (
      payload: RequestUploadUrlDto
    ) => Promise<ApiSuccessResponse<UploadUrlResponseDto>>;
    finalize: (
      id: string,
      payload?: FinalizeMaterialDto
    ) => Promise<ApiSuccessResponse<MaterialDto>>;
    update: (id: string, payload: UpdateMaterialDto) => Promise<ApiSuccessResponse<MaterialDto>>;
    delete: (id: string) => Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>>;
  };

  public readonly courses: {
    list: (params?: ListCoursesQueryDto) => Promise<ApiSuccessResponse<CourseDto[]>>;
    get: (id: string) => Promise<ApiSuccessResponse<CourseDetailDto>>;
    create: (payload: CreateCourseDto) => Promise<ApiSuccessResponse<CourseDetailDto>>;
    update: (id: string, payload: UpdateCourseDto) => Promise<ApiSuccessResponse<CourseDetailDto>>;
  };

  public readonly classes: {
    list: (params?: ListClassesQueryDto) => Promise<ApiSuccessResponse<ClassDto[]>>;
    get: (id: string) => Promise<ApiSuccessResponse<ClassDetailDto>>;
    create: (payload: CreateClassDto) => Promise<ApiSuccessResponse<ClassDetailDto>>;
    update: (id: string, payload: UpdateClassDto) => Promise<ApiSuccessResponse<ClassDetailDto>>;
    enroll: (
      classId: string,
      payload?: EnrollClassDto
    ) => Promise<ApiSuccessResponse<EnrollClassResponseDto>>;
    listEnrollments: (
      classId: string,
      params?: ListClassEnrollmentsQueryDto
    ) => Promise<ApiSuccessResponse<ClassEnrollmentDto[]>>;
    importEnrollments: (
      classId: string,
      payload: ImportEnrollmentsRequestDto | FormData
    ) => Promise<ApiSuccessResponse<ImportEnrollmentsResponseDto>>;
    approveEnrollments: (
      classId: string,
      payload: ApproveEnrollmentsDto
    ) => Promise<ApiSuccessResponse<ApproveEnrollmentsResponseDto>>;
    listAttendanceSessions: (
      classId: string
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto[]>>;
    createAttendanceSession: (
      classId: string,
      payload: CreateAttendanceSessionDto
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto>>;
    listDiscussions: (
      classId: string,
      params?: ListClassDiscussionsQueryDto
    ) => Promise<ApiSuccessResponse<DiscussionThreadDto[]>>;
    createDiscussion: (
      classId: string,
      payload: CreateDiscussionThreadDto
    ) => Promise<ApiSuccessResponse<DiscussionThreadDto>>;
    getFeedbackSummary: (
      classId: string
    ) => Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>>;
    submitFeedbackSurvey: (
      classId: string,
      payload: SubmitFeedbackSurveyDto
    ) => Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>>;
  };

  public readonly attendance: {
    listClassSessions: (
      classId: string
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto[]>>;
    createClassSession: (
      classId: string,
      payload: CreateAttendanceSessionDto
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto>>;
    refreshQr: (
      sessionId: string,
      payload?: RefreshAttendanceQrDto
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto>>;
    qrCheckin: (payload: QrCheckinDto) => Promise<ApiSuccessResponse<QrCheckinResponseDto>>;
    updateRecords: (
      sessionId: string,
      payload: BulkUpdateAttendanceRecordsDto
    ) => Promise<ApiSuccessResponse<AttendanceSessionDto>>;
  };

  public readonly discussions: {
    listByClass: (
      classId: string,
      params?: ListClassDiscussionsQueryDto
    ) => Promise<ApiSuccessResponse<DiscussionThreadDto[]>>;
    create: (
      classId: string,
      payload: CreateDiscussionThreadDto
    ) => Promise<ApiSuccessResponse<DiscussionThreadDto>>;
    reply: (
      threadId: string,
      payload: CreateDiscussionReplyDto
    ) => Promise<ApiSuccessResponse<DiscussionReplyDto>>;
    togglePin: (
      threadId: string,
      payload?: TogglePinDiscussionDto
    ) => Promise<ApiSuccessResponse<DiscussionThreadDto>>;
    like: (threadId: string) => Promise<ApiSuccessResponse<DiscussionThreadDto>>;
    getFeedbackSummary: (
      classId: string
    ) => Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>>;
    submitFeedbackSurvey: (
      classId: string,
      payload: SubmitFeedbackSurveyDto
    ) => Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>>;
  };

  public readonly learning: {
    getLearnerDashboard: () => Promise<ApiSuccessResponse<LearnerDashboardDto>>;
    getOpsDashboard: () => Promise<ApiSuccessResponse<OpsDashboardDto>>;
    getCourseLearningState: (
      classId: string
    ) => Promise<ApiSuccessResponse<CourseLearningStateDto>>;
    sendVideoHeartbeat: (
      payload: VideoHeartbeatDto
    ) => Promise<ApiSuccessResponse<VideoHeartbeatResponseDto>>;
    commitScormCmi: (
      payload: ScormCommitDto
    ) => Promise<ApiSuccessResponse<ScormCommitResponseDto>>;
    getScormCmi: (
      materialId: string,
      query: ScormStateQueryDto
    ) => Promise<ApiSuccessResponse<ScormAttemptStateDto | null>>;
    markLessonCompleted: (
      classId: string,
      lessonId: string,
      payload?: MarkLessonCompletedDto
    ) => Promise<ApiSuccessResponse<MarkLessonCompletedResponseDto>>;
    listLessonNotes: (
      classId: string,
      lessonId: string
    ) => Promise<ApiSuccessResponse<LessonNoteDto[]>>;
    createLessonNote: (
      payload: CreateLessonNoteDto
    ) => Promise<ApiSuccessResponse<LessonNoteDto>>;
    updateLessonNote: (
      noteId: string,
      payload: UpdateLessonNoteDto
    ) => Promise<ApiSuccessResponse<LessonNoteDto>>;
    deleteLessonNote: (
      noteId: string
    ) => Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>>;
    listAssignments: (
      params?: ListAssignmentsQueryDto
    ) => Promise<ApiSuccessResponse<AssignmentSummaryDto[]>>;
    getAssignment: (assignmentId: string) => Promise<ApiSuccessResponse<AssignmentDto>>;
    saveAssignmentDraft: (
      assignmentId: string,
      payload: SaveAssignmentDraftDto
    ) => Promise<ApiSuccessResponse<AssignmentSubmissionDto>>;
    requestAssignmentAttachmentUploadUrl: (
      assignmentId: string,
      payload: RequestAssignmentUploadUrlDto
    ) => Promise<ApiSuccessResponse<AssignmentUploadUrlResponseDto>>;
    submitAssignment: (
      assignmentId: string,
      payload?: SubmitAssignmentDto
    ) => Promise<ApiSuccessResponse<AssignmentSubmissionDto>>;
    listAssignmentSubmissions: (
      assignmentId: string,
      params?: ListAssignmentSubmissionsQueryDto
    ) => Promise<ApiSuccessResponse<AssignmentSubmissionDto[]>>;
    gradeAssignmentSubmission: (
      submissionId: string,
      payload: GradeAssignmentDto
    ) => Promise<ApiSuccessResponse<AssignmentSubmissionDto>>;
    listLearnerSchedule: (
      params?: ListScheduleQueryDto
    ) => Promise<ApiSuccessResponse<ScheduleEventDto[]>>;
    getLearnerLeaderboard: (
      params?: LeaderboardQueryDto
    ) => Promise<ApiSuccessResponse<LearnerLeaderboardOverviewDto>>;
    redeemReward: (
      rewardId: string,
      payload?: RedeemRewardDto
    ) => Promise<ApiSuccessResponse<RedeemRewardResponseDto>>;
  };

  public readonly exams: {
    listQuestions: (
      params?: ListExamQuestionsQueryDto
    ) => Promise<ApiSuccessResponse<ExamQuestionDto[]>>;
    getQuestion: (id: string) => Promise<ApiSuccessResponse<ExamQuestionDto>>;
    createQuestion: (
      payload: CreateExamQuestionDto
    ) => Promise<ApiSuccessResponse<ExamQuestionDto>>;
    updateQuestion: (
      id: string,
      payload: UpdateExamQuestionDto
    ) => Promise<ApiSuccessResponse<ExamQuestionDto>>;
    deleteQuestion: (
      id: string
    ) => Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>>;
    listPapers: (
      params?: ListExamPapersQueryDto
    ) => Promise<ApiSuccessResponse<ExamPaperDto[]>>;
    getPaper: (paperId: string) => Promise<ApiSuccessResponse<ExamPaperDto>>;
    generatePaper: (
      payload: GenerateExamPaperDto
    ) => Promise<ApiSuccessResponse<GenerateExamPapersResponseDto>>;
    generatePapers: (
      payload: GenerateExamPaperDto
    ) => Promise<ApiSuccessResponse<GenerateExamPapersResponseDto>>;
    listSessions: (
      params?: ListExamSessionsQueryDto
    ) => Promise<ApiSuccessResponse<ExamSessionDto[]>>;
    getSession: (sessionId: string) => Promise<ApiSuccessResponse<ExamSessionDto>>;
    createSession: (
      payload: CreateExamSessionDto
    ) => Promise<ApiSuccessResponse<ExamSessionDto>>;
    updateSession: (
      sessionId: string,
      payload: UpdateExamSessionDto
    ) => Promise<ApiSuccessResponse<ExamSessionDto>>;
    listLearnerSessions: (
      params?: ListLearnerExamSessionsQueryDto
    ) => Promise<ApiSuccessResponse<LearnerExamSessionItemDto[]>>;
    listSessionAttempts: (
      sessionId: string,
      params?: { status?: ExamAttemptStatus; requiresManualGrading?: boolean }
    ) => Promise<ApiSuccessResponse<ExamSessionProctoringItemDto[]>>;
    getSessionMonitor: (
      sessionId: string
    ) => Promise<ApiSuccessResponse<ExamSessionMonitorDto>>;
    start: (
      sessionId: string,
      enrollmentIdOrPayload: string | StartExamDto
    ) => Promise<ApiSuccessResponse<ExamStartDto>>;
    getAttempt: (attemptId: string) => Promise<ApiSuccessResponse<ExamStartDto>>;
    saveAnswers: (
      attemptId: string,
      payload: SaveExamAnswersDto | Record<string, unknown>
    ) => Promise<ApiSuccessResponse<SaveExamAnswersResponseDto>>;
    recordViolation: (
      attemptId: string,
      payload: RecordExamViolationDto
    ) => Promise<ApiSuccessResponse<RecordExamViolationResponseDto>>;
    suspendAttempt: (
      attemptId: string,
      payload?: SuspendExamAttemptDto
    ) => Promise<ApiSuccessResponse<RecordExamViolationResponseDto>>;
    reportQuestion: (
      attemptId: string,
      payload: ReportExamQuestionDto
    ) => Promise<ApiSuccessResponse<ExamQuestionReportDto>>;
    listQuestionReports: (
      params?: ListExamQuestionReportsQueryDto
    ) => Promise<ApiSuccessResponse<ExamQuestionReportDto[]>>;
    resolveQuestionReport: (
      reportId: string,
      payload?: ResolveExamQuestionReportDto
    ) => Promise<ApiSuccessResponse<ExamQuestionReportDto>>;
    submit: (
      attemptId: string,
      payload?: SubmitExamDto
    ) => Promise<ApiSuccessResponse<ExamAttemptResultDto>>;
    getResult: (attemptId: string) => Promise<ApiSuccessResponse<ExamAttemptResultDto>>;
    getAttemptForGrading: (
      attemptId: string
    ) => Promise<ApiSuccessResponse<ExamEssayGradingDetailDto>>;
    gradeEssay: (
      attemptId: string,
      payload: GradeExamEssayDto
    ) => Promise<ApiSuccessResponse<ExamAttemptResultDto>>;
  };

  public readonly completion: {
    listClassCompletionReviews: (
      classId: string
    ) => Promise<ApiSuccessResponse<ClassCompletionOverviewDto>>;
    evaluateClassCompletion: (
      classId: string,
      payload?: EvaluateClassCompletionDto
    ) => Promise<ApiSuccessResponse<ClassCompletionOverviewDto>>;
    approveClassCompletion: (
      classId: string,
      payload: ApproveClassCompletionDto
    ) => Promise<ApiSuccessResponse<ApproveClassCompletionResponseDto>>;
    list: (classId: string) => Promise<ApiSuccessResponse<ClassCompletionOverviewDto>>;
    evaluate: (
      classId: string,
      payload?: EvaluateClassCompletionDto
    ) => Promise<ApiSuccessResponse<ClassCompletionOverviewDto>>;
    approve: (
      classId: string,
      payload: ApproveClassCompletionDto
    ) => Promise<ApiSuccessResponse<ApproveClassCompletionResponseDto>>;
  };

  public readonly certificates: {
    listCertificateTemplates: () => Promise<ApiSuccessResponse<CertificateTemplateDto[]>>;
    createCertificateTemplate: (
      payload: CreateCertificateTemplateDto
    ) => Promise<ApiSuccessResponse<CertificateTemplateDto>>;
    updateCertificateTemplate: (
      id: string,
      payload: UpdateCertificateTemplateDto
    ) => Promise<ApiSuccessResponse<CertificateTemplateDto>>;
    listCertificates: (
      params?: ListCertificatesQueryDto
    ) => Promise<ApiSuccessResponse<CertificateDto[]>>;
    getCertificate: (id: string) => Promise<ApiSuccessResponse<CertificateDto>>;
    downloadCertificatePdf: (
      id: string
    ) => Promise<ApiSuccessResponse<CertificatePdfDownloadDto>>;
    revokeCertificate: (
      id: string,
      payload: RevokeCertificateDto
    ) => Promise<ApiSuccessResponse<CertificateDto>>;
    verifyCertificatePublic: (
      certCode: string
    ) => Promise<ApiSuccessResponse<PublicCertificateVerificationDto>>;
    listTemplates: () => Promise<ApiSuccessResponse<CertificateTemplateDto[]>>;
    createTemplate: (
      payload: CreateCertificateTemplateDto
    ) => Promise<ApiSuccessResponse<CertificateTemplateDto>>;
    updateTemplate: (
      id: string,
      payload: UpdateCertificateTemplateDto
    ) => Promise<ApiSuccessResponse<CertificateTemplateDto>>;
    list: (params?: ListCertificatesQueryDto) => Promise<ApiSuccessResponse<CertificateDto[]>>;
    get: (id: string) => Promise<ApiSuccessResponse<CertificateDto>>;
    downloadPdf: (id: string) => Promise<ApiSuccessResponse<CertificatePdfDownloadDto>>;
    revoke: (
      id: string,
      payload: RevokeCertificateDto
    ) => Promise<ApiSuccessResponse<CertificateDto>>;
    verifyPublic: (
      certCode: string
    ) => Promise<ApiSuccessResponse<PublicCertificateVerificationDto>>;
    listRecertificationAlerts: (
      params?: ListRecertificationAlertsQueryDto
    ) => Promise<ApiSuccessResponse<RecertificationAlertDto[]>>;
    runRecertificationScan: (
      payload?: RunRecertificationScanDto
    ) => Promise<ApiSuccessResponse<RunRecertificationScanResponseDto>>;
  };

  public readonly reports: {
    getReportAnalytics: (
      params?: ReportDateRangeQueryDto
    ) => Promise<ApiSuccessResponse<ReportAnalyticsResponseDto>>;
    getUnitComparisonReport: (
      params?: ReportDateRangeQueryDto
    ) => Promise<ApiSuccessResponse<ReportUnitSummaryItemDto[]>>;
    exportReport: (
      payload: ExportReportDto
    ) => Promise<ApiSuccessResponse<ExportReportResponseDto>>;
    getExecutiveOverview: (
      params?: ExecutiveReportQueryDto
    ) => Promise<ApiSuccessResponse<ExecutiveOverviewDto>>;
    getExecutiveKpis: (
      params?: ExecutiveReportQueryDto
    ) => Promise<ApiSuccessResponse<ExecutiveKpiReportDto>>;
    getAnalytics: (
      params?: ReportDateRangeQueryDto
    ) => Promise<ApiSuccessResponse<ReportAnalyticsResponseDto>>;
    getUnitComparison: (
      params?: ReportDateRangeQueryDto
    ) => Promise<ApiSuccessResponse<ReportUnitSummaryItemDto[]>>;
    export: (payload: ExportReportDto) => Promise<ApiSuccessResponse<ExportReportResponseDto>>;
  };

  public readonly notifications: {
    listNotifications: (
      params?: ListNotificationsQueryDto
    ) => Promise<ApiSuccessResponse<ListNotificationsResponseDto>>;
    markNotificationRead: (
      id: string
    ) => Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>>;
    markAllNotificationsRead: (payload?: {
      category?: NotificationCategory;
    }) => Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>>;
    list: (
      params?: ListNotificationsQueryDto
    ) => Promise<ApiSuccessResponse<ListNotificationsResponseDto>>;
    markRead: (id: string) => Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>>;
    markAllRead: (payload?: {
      category?: NotificationCategory;
    }) => Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>>;
  };

  public readonly gamification: {
    getLearnerLeaderboard: (
      params?: LeaderboardQueryDto
    ) => Promise<ApiSuccessResponse<LearnerLeaderboardOverviewDto>>;
    getLeaderboard: (
      params?: LeaderboardQueryDto
    ) => Promise<ApiSuccessResponse<LearnerLeaderboardOverviewDto>>;
    redeemReward: (
      rewardId: string,
      payload?: RedeemRewardDto
    ) => Promise<ApiSuccessResponse<RedeemRewardResponseDto>>;
  };

  public readonly offline: {
    listOfflinePackages: (
      params?: ListOfflinePackagesQueryDto
    ) => Promise<ApiSuccessResponse<OfflinePackageDto[]>>;
    listPackages: (
      params?: ListOfflinePackagesQueryDto
    ) => Promise<ApiSuccessResponse<OfflinePackageDto[]>>;
    leaseOfflinePackage: (
      packageId: string,
      payload: CreateOfflineLeaseDto
    ) => Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>>;
    leasePackage: (
      packageId: string,
      payload: CreateOfflineLeaseDto
    ) => Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>>;
    revokeOfflineLease: (
      leaseId: string,
      payload?: RevokeOfflineLeaseDto
    ) => Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>>;
    revokeLease: (
      leaseId: string,
      payload?: RevokeOfflineLeaseDto
    ) => Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>>;
    syncOfflineProgressBatch: (
      payload: SyncOfflineProgressBatchDto
    ) => Promise<ApiSuccessResponse<SyncOfflineProgressBatchResponseDto>>;
    syncProgressBatch: (
      payload: SyncOfflineProgressBatchDto
    ) => Promise<ApiSuccessResponse<SyncOfflineProgressBatchResponseDto>>;
  };

  public readonly ai: {
    askAiTutor: (payload: AskAiTutorDto) => Promise<ApiSuccessResponse<AskAiTutorResponseDto>>;
    askTutor: (payload: AskAiTutorDto) => Promise<ApiSuccessResponse<AskAiTutorResponseDto>>;
    listCourses: () => Promise<ApiSuccessResponse<AiCourseDto[]>>;
    extractPdf: (file: File) => Promise<ApiSuccessResponse<AiPdfTextDto>>;
    generateAiQuestionsFromText: (
      payload: GenerateAiQuizDto
    ) => Promise<ApiSuccessResponse<GenerateAiQuizResponseDto>>;
    generateQuestions: (
      payload: GenerateAiQuizDto
    ) => Promise<ApiSuccessResponse<GenerateAiQuizResponseDto>>;
  };

  constructor(options: LmsApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? resolveDefaultBaseUrl()).replace(/\/+$/, '');
    this.clientPlatform = options.clientPlatform ?? 'web';
    this.getAuthContextFn = options.getAuthContext;
    this.onTokensRefreshedFn = options.onTokensRefreshed;
    this.onSessionExpiredFn = options.onSessionExpired;
    this.fetchFn = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

    this.auth = {
      initiateSso: (params) =>
        this.get<SsoInitiateResponseDto>('/auth/sso/initiate', {
          query: params,
          skipAuthRefresh: true,
        }),
      ssoCallback: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/sso/callback', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      login: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/login', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      verifyMfa: async (payload) => {
        const res = await this.post<LoginResponseDto>('/auth/mfa/verify', payload, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      refresh: async (payload) => {
        const current = this.resolveAuthContext();
        // Trên Web, Refresh Token được trình duyệt gửi tự động qua HttpOnly SameSite=Strict cookie (credentials: 'include').
        // Không gửi refreshToken trong JSON body trên Web trừ khi caller truyền tường minh (ví dụ Mobile SecureStore).
        const body =
          payload ??
          (this.clientPlatform !== 'web' && current.refreshToken
            ? { refreshToken: current.refreshToken }
            : {});
        const res = await this.post<LoginResponseDto>('/auth/refresh', body, {
          skipAuthRefresh: true,
        });
        this.applyAuthResponse(res.data);
        return res;
      },
      logout: async () => {
        try {
          return await this.post<{ loggedOut: boolean }>(
            '/auth/logout',
            {},
            { skipAuthRefresh: true }
          );
        } finally {
          this.clearSession();
        }
      },
    };

    this.me = {
      get: () => this.get<MeProfileDto>('/me'),
      updateProfile: (payload) => this.patch<MeProfileDto>('/me/profile', payload),
      changePassword: (payload) =>
        this.post<{ changed: boolean; message?: string }>('/me/change-password', payload),
    };

    this.admin = {
      listUsers: (params) =>
        this.get<UserDto[]>('/admin/users', {
          query: params as Record<string, string | number | boolean | undefined>,
        }),
      createUser: (payload) => this.post<UserDto>('/admin/users', payload),
      updateUser: (id, payload) =>
        this.patch<UserDto>(`/admin/users/${encodeURIComponent(id)}`, payload),
      importUsers: (payload) => this.post<ImportUsersResultDto>('/admin/users/import', payload),
      triggerHrSync: () => this.post<HrSyncResultDto>('/admin/hr-sync/trigger', {}),
      getOrganizationsTree: () =>
        this.get<OrganizationTreeNodeDto[]>('/admin/organizations/tree'),
      listCatalogs: (type, params) =>
        this.get<CatalogItemDto[]>(`/admin/catalogs/${encodeURIComponent(type)}`, {
          query: params,
        }),
      upsertCatalog: (type, payload) =>
        this.post<CatalogItemDto>(`/admin/catalogs/${encodeURIComponent(type)}`, payload),
      getRbacMatrix: () => this.get<RbacMatrixDto>('/admin/rbac/matrix'),
      updateRbacMatrix: (payload) => this.put<RbacMatrixDto>('/admin/rbac/matrix', payload),
      getSettings: () => this.get<SystemSettingsDto>('/admin/settings'),
      updateSettings: (payload) => this.put<SystemSettingsDto>('/admin/settings', payload),
      listAuditLogs: (params) =>
        this.get<AuditLogDto[]>('/admin/audit-logs', {
          query: params as Record<string, string | number | boolean | undefined>,
        }),
      exportAuditLogs: (params) =>
        this.requestText('/admin/audit-logs/export', {
          method: 'GET',
          query: params as Record<string, string | number | boolean | undefined>,
        }),
    };

    this.health = {
      check: () => this.get<HealthStatusDto>('/health', { skipAuthRefresh: true }),
    };

    this.planning = {
      listPrograms: (params) => this.listPrograms(params),
      createProgram: (payload) => this.createProgram(payload),
      updateProgram: (id, payload) => this.updateProgram(id, payload),
      listCompetencies: (params) => this.listCompetencies(params),
      createCompetency: (payload) => this.createCompetency(payload),
      listCompetencyFrameworks: (params) => this.listCompetencyFrameworks(params),
      updatePositionCompetencies: (positionId, payload) =>
        this.updatePositionCompetencies(positionId, payload),
      listNeedSurveys: (params) => this.listNeedSurveys(params),
      createNeedSurvey: (payload) => this.createNeedSurvey(payload),
      respondNeedSurvey: (surveyId, payload) => this.respondNeedSurvey(surveyId, payload),
      listNeedRequests: (params) => this.listNeedRequests(params),
      createNeedRequest: (payload) => this.createNeedRequest(payload),
      decideNeedRequest: (requestId, payload) => this.decideNeedRequest(requestId, payload),
      listAnnualPlans: (params) => this.listAnnualPlans(params),
      createAnnualPlan: (payload) => this.createAnnualPlan(payload),
      addAnnualPlanItem: (planId, payload) => this.addAnnualPlanItem(planId, payload),
      approveAnnualPlan: (planId, payload) => this.approveAnnualPlan(planId, payload),
      listTrainingCosts: (params) => this.listTrainingCosts(params),
      createTrainingCost: (payload) => this.createTrainingCost(payload),
      listInstructors: (params) => this.listInstructors(params),
      upsertInstructor: (payload) => this.upsertInstructor(payload),
    };

    this.materials = {
      list: (params) => this.listMaterials(params),
      get: (id) => this.getMaterial(id),
      requestUploadUrl: (payload) => this.requestMaterialUploadUrl(payload),
      finalize: (id, payload) => this.finalizeMaterialUpload(id, payload),
      update: (id, payload) => this.updateMaterial(id, payload),
      delete: (id) => this.deleteMaterial(id),
    };

    this.courses = {
      list: (params) => this.listCourses(params),
      get: (id) => this.getCourse(id),
      create: (payload) => this.createCourse(payload),
      update: (id, payload) => this.updateCourse(id, payload),
    };

    this.classes = {
      list: (params) => this.listClasses(params),
      get: (id) => this.getClass(id),
      create: (payload) => this.createClass(payload),
      update: (id, payload) => this.updateClass(id, payload),
      enroll: (classId, payload) => this.enrollClass(classId, payload),
      listEnrollments: (classId, params) => this.listClassEnrollments(classId, params),
      importEnrollments: (classId, payload) => this.importClassEnrollments(classId, payload),
      approveEnrollments: (classId, payload) => this.approveClassEnrollments(classId, payload),
      listAttendanceSessions: (classId) => this.listClassAttendanceSessions(classId),
      createAttendanceSession: (classId, payload) =>
        this.createClassAttendanceSession(classId, payload),
      listDiscussions: (classId, params) => this.listClassDiscussions(classId, params),
      createDiscussion: (classId, payload) => this.createClassDiscussion(classId, payload),
      getFeedbackSummary: (classId) => this.getClassFeedbackSummary(classId),
      submitFeedbackSurvey: (classId, payload) => this.submitClassFeedbackSurvey(classId, payload),
    };

    this.attendance = {
      listClassSessions: (classId) => this.listClassAttendanceSessions(classId),
      createClassSession: (classId, payload) =>
        this.createClassAttendanceSession(classId, payload),
      refreshQr: (sessionId, payload) => this.refreshAttendanceSessionQr(sessionId, payload),
      qrCheckin: (payload) => this.qrCheckinAttendance(payload),
      updateRecords: (sessionId, payload) =>
        this.updateAttendanceSessionRecords(sessionId, payload),
    };

    this.discussions = {
      listByClass: (classId, params) => this.listClassDiscussions(classId, params),
      create: (classId, payload) => this.createClassDiscussion(classId, payload),
      reply: (threadId, payload) => this.replyDiscussion(threadId, payload),
      togglePin: (threadId, payload) => this.togglePinDiscussion(threadId, payload),
      like: (threadId) => this.likeDiscussion(threadId),
      getFeedbackSummary: (classId) => this.getClassFeedbackSummary(classId),
      submitFeedbackSurvey: (classId, payload) => this.submitClassFeedbackSurvey(classId, payload),
    };

    this.learning = {
      getLearnerDashboard: () => this.getLearnerDashboard(),
      getOpsDashboard: () => this.getOpsDashboard(),
      getCourseLearningState: (classId) => this.getCourseLearningState(classId),
      sendVideoHeartbeat: (payload) => this.sendVideoHeartbeat(payload),
      commitScormCmi: (payload) => this.commitScormCmi(payload),
      getScormCmi: (materialId, query) => this.getScormCmi(materialId, query),
      markLessonCompleted: (classId, lessonId, payload) =>
        this.markLessonCompleted(classId, lessonId, payload),
      listLessonNotes: (classId, lessonId) => this.listLessonNotes(classId, lessonId),
      createLessonNote: (payload) => this.createLessonNote(payload),
      updateLessonNote: (noteId, payload) => this.updateLessonNote(noteId, payload),
      deleteLessonNote: (noteId) => this.deleteLessonNote(noteId),
      listAssignments: (params) => this.listAssignments(params),
      getAssignment: (assignmentId) => this.getAssignment(assignmentId),
      saveAssignmentDraft: (assignmentId, payload) =>
        this.saveAssignmentDraft(assignmentId, payload),
      requestAssignmentAttachmentUploadUrl: (assignmentId, payload) =>
        this.requestAssignmentAttachmentUploadUrl(assignmentId, payload),
      submitAssignment: (assignmentId, payload) => this.submitAssignment(assignmentId, payload),
      listAssignmentSubmissions: (assignmentId, params) =>
        this.listAssignmentSubmissions(assignmentId, params),
      gradeAssignmentSubmission: (submissionId, payload) =>
        this.gradeAssignmentSubmission(submissionId, payload),
      listLearnerSchedule: (params) => this.listLearnerSchedule(params),
      getLearnerLeaderboard: (params) => this.getLearnerLeaderboard(params),
      redeemReward: (rewardId, payload) => this.redeemReward(rewardId, payload),
    };

    this.exams = {
      listQuestions: (params) => this.listExamQuestions(params),
      getQuestion: (id) => this.getExamQuestion(id),
      createQuestion: (payload) => this.createExamQuestion(payload),
      updateQuestion: (id, payload) => this.updateExamQuestion(id, payload),
      deleteQuestion: (id) => this.deleteExamQuestion(id),
      listPapers: (params) => this.listExamPapers(params),
      getPaper: (paperId) => this.getExamPaper(paperId),
      generatePaper: (payload) => this.generateExamPaper(payload),
      generatePapers: (payload) => this.generateExamPapers(payload),
      listSessions: (params) => this.listExamSessions(params),
      getSession: (sessionId) => this.getExamSession(sessionId),
      createSession: (payload) => this.createExamSession(payload),
      updateSession: (sessionId, payload) => this.updateExamSession(sessionId, payload),
      listLearnerSessions: (params) => this.listLearnerExamSessions(params),
      listSessionAttempts: (sessionId, params) =>
        this.listExamSessionAttempts(sessionId, params),
      getSessionMonitor: (sessionId) => this.getExamSessionMonitor(sessionId),
      start: (sessionId, enrollmentIdOrPayload) =>
        this.startExam(sessionId, enrollmentIdOrPayload),
      getAttempt: (attemptId) => this.getExamAttempt(attemptId),
      saveAnswers: (attemptId, payload) => this.saveExamAnswers(attemptId, payload),
      recordViolation: (attemptId, payload) => this.recordExamViolation(attemptId, payload),
      suspendAttempt: (attemptId, payload) => this.suspendExamAttempt(attemptId, payload),
      reportQuestion: (attemptId, payload) => this.reportExamQuestion(attemptId, payload),
      listQuestionReports: (params) => this.listExamQuestionReports(params),
      resolveQuestionReport: (reportId, payload) =>
        this.resolveExamQuestionReport(reportId, payload),
      submit: (attemptId, payload) => this.submitExam(attemptId, payload),
      getResult: (attemptId) => this.getExamResult(attemptId),
      getAttemptForGrading: (attemptId) => this.getExamAttemptForGrading(attemptId),
      gradeEssay: (attemptId, payload) => this.gradeExamEssay(attemptId, payload),
    };

    this.completion = {
      listClassCompletionReviews: (classId) => this.listClassCompletionReviews(classId),
      evaluateClassCompletion: (classId, payload) =>
        this.evaluateClassCompletion(classId, payload),
      approveClassCompletion: (classId, payload) =>
        this.approveClassCompletion(classId, payload),
      list: (classId) => this.listClassCompletionReviews(classId),
      evaluate: (classId, payload) => this.evaluateClassCompletion(classId, payload),
      approve: (classId, payload) => this.approveClassCompletion(classId, payload),
    };

    this.certificates = {
      listCertificateTemplates: () => this.listCertificateTemplates(),
      createCertificateTemplate: (payload) => this.createCertificateTemplate(payload),
      updateCertificateTemplate: (id, payload) => this.updateCertificateTemplate(id, payload),
      listCertificates: (params) => this.listCertificates(params),
      getCertificate: (id) => this.getCertificate(id),
      downloadCertificatePdf: (id) => this.downloadCertificatePdf(id),
      revokeCertificate: (id, payload) => this.revokeCertificate(id, payload),
      verifyCertificatePublic: (certCode) => this.verifyCertificatePublic(certCode),
      listTemplates: () => this.listCertificateTemplates(),
      createTemplate: (payload) => this.createCertificateTemplate(payload),
      updateTemplate: (id, payload) => this.updateCertificateTemplate(id, payload),
      list: (params) => this.listCertificates(params),
      get: (id) => this.getCertificate(id),
      downloadPdf: (id) => this.downloadCertificatePdf(id),
      revoke: (id, payload) => this.revokeCertificate(id, payload),
      verifyPublic: (certCode) => this.verifyCertificatePublic(certCode),
      listRecertificationAlerts: (params) => this.listRecertificationAlerts(params),
      runRecertificationScan: (payload) => this.runRecertificationScan(payload),
    };

    this.reports = {
      getReportAnalytics: (params) => this.getReportAnalytics(params),
      getUnitComparisonReport: (params) => this.getUnitComparisonReport(params),
      exportReport: (payload) => this.exportReport(payload),
      getExecutiveOverview: (params) => this.getExecutiveOverview(params),
      getExecutiveKpis: (params) => this.getExecutiveKpis(params),
      getAnalytics: (params) => this.getReportAnalytics(params),
      getUnitComparison: (params) => this.getUnitComparisonReport(params),
      export: (payload) => this.exportReport(payload),
    };

    this.notifications = {
      listNotifications: (params) => this.listNotifications(params),
      markNotificationRead: (id) => this.markNotificationRead(id),
      markAllNotificationsRead: (payload) => this.markAllNotificationsRead(payload),
      list: (params) => this.listNotifications(params),
      markRead: (id) => this.markNotificationRead(id),
      markAllRead: (payload) => this.markAllNotificationsRead(payload),
    };

    this.gamification = {
      getLearnerLeaderboard: (params) => this.getLearnerLeaderboard(params),
      getLeaderboard: (params) => this.getLearnerLeaderboard(params),
      redeemReward: (rewardId, payload) => this.redeemReward(rewardId, payload),
    };

    this.offline = {
      listOfflinePackages: (params) => this.listOfflinePackages(params),
      listPackages: (params) => this.listOfflinePackages(params),
      leaseOfflinePackage: (packageId, payload) => this.leaseOfflinePackage(packageId, payload),
      leasePackage: (packageId, payload) => this.leaseOfflinePackage(packageId, payload),
      revokeOfflineLease: (leaseId, payload) => this.revokeOfflineLease(leaseId, payload),
      revokeLease: (leaseId, payload) => this.revokeOfflineLease(leaseId, payload),
      syncOfflineProgressBatch: (payload) => this.syncOfflineProgressBatch(payload),
      syncProgressBatch: (payload) => this.syncOfflineProgressBatch(payload),
    };

    this.ai = {
      askAiTutor: (payload) => this.askAiTutor(payload),
      askTutor: (payload) => this.askAiTutor(payload),
      listCourses: () => this.get<AiCourseDto[]>('/ai/courses'),
      extractPdf: (file) => {
        const payload = new FormData();
        payload.append('file', file);
        return this.post<AiPdfTextDto>('/ai/authoring/extract-pdf', payload);
      },
      generateAiQuestionsFromText: (payload) => this.generateAiQuestionsFromText(payload),
      generateQuestions: (payload) => this.generateAiQuestionsFromText(payload),
    };
  }

  // ============================================================================
  // Phase 1 — Sprint 2: Programs, Materials, Courses & Classes (docs/API.md §2.3–2.4)
  // ============================================================================

  public listPrograms(params?: ListProgramsQueryDto): Promise<ApiSuccessResponse<ProgramDto[]>> {
    return this.get<ProgramDto[]>('/planning/programs', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public createProgram(payload: CreateProgramDto): Promise<ApiSuccessResponse<ProgramDto>> {
    return this.post<ProgramDto>('/planning/programs', payload);
  }

  public updateProgram(
    id: string,
    payload: UpdateProgramDto
  ): Promise<ApiSuccessResponse<ProgramDto>> {
    return this.patch<ProgramDto>(`/planning/programs/${encodeURIComponent(id)}`, payload);
  }

  public listMaterials(params?: ListMaterialsQueryDto): Promise<ApiSuccessResponse<MaterialDto[]>> {
    return this.get<MaterialDto[]>('/materials', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getMaterial(id: string): Promise<ApiSuccessResponse<MaterialDto>> {
    return this.get<MaterialDto>(`/materials/${encodeURIComponent(id)}`);
  }

  public requestMaterialUploadUrl(
    payload: RequestUploadUrlDto
  ): Promise<ApiSuccessResponse<UploadUrlResponseDto>> {
    return this.post<UploadUrlResponseDto>('/materials/upload-url', payload);
  }

  public finalizeMaterialUpload(
    id: string,
    payload?: FinalizeMaterialDto
  ): Promise<ApiSuccessResponse<MaterialDto>> {
    return this.post<MaterialDto>(`/materials/${encodeURIComponent(id)}/finalize`, payload ?? {});
  }

  public updateMaterial(
    id: string,
    payload: UpdateMaterialDto
  ): Promise<ApiSuccessResponse<MaterialDto>> {
    return this.patch<MaterialDto>(`/materials/${encodeURIComponent(id)}`, payload);
  }

  public deleteMaterial(
    id: string
  ): Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>> {
    return this.delete<{ deleted: boolean; id?: string }>(`/materials/${encodeURIComponent(id)}`);
  }

  public listCourses(params?: ListCoursesQueryDto): Promise<ApiSuccessResponse<CourseDto[]>> {
    return this.get<CourseDto[]>('/courses', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getCourse(id: string): Promise<ApiSuccessResponse<CourseDetailDto>> {
    return this.get<CourseDetailDto>(`/courses/${encodeURIComponent(id)}`);
  }

  public createCourse(payload: CreateCourseDto): Promise<ApiSuccessResponse<CourseDetailDto>> {
    return this.post<CourseDetailDto>('/courses', payload);
  }

  public updateCourse(
    id: string,
    payload: UpdateCourseDto
  ): Promise<ApiSuccessResponse<CourseDetailDto>> {
    return this.patch<CourseDetailDto>(`/courses/${encodeURIComponent(id)}`, payload);
  }

  public listClasses(params?: ListClassesQueryDto): Promise<ApiSuccessResponse<ClassDto[]>> {
    return this.get<ClassDto[]>('/classes', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getClass(id: string): Promise<ApiSuccessResponse<ClassDetailDto>> {
    return this.get<ClassDetailDto>(`/classes/${encodeURIComponent(id)}`);
  }

  public createClass(payload: CreateClassDto): Promise<ApiSuccessResponse<ClassDetailDto>> {
    return this.post<ClassDetailDto>('/classes', payload);
  }

  public updateClass(
    id: string,
    payload: UpdateClassDto
  ): Promise<ApiSuccessResponse<ClassDetailDto>> {
    return this.patch<ClassDetailDto>(`/classes/${encodeURIComponent(id)}`, payload);
  }

  public enrollClass(
    classId: string,
    payload?: EnrollClassDto
  ): Promise<ApiSuccessResponse<EnrollClassResponseDto>> {
    return this.post<EnrollClassResponseDto>(
      `/classes/${encodeURIComponent(classId)}/enroll`,
      payload ?? {}
    );
  }

  public listClassEnrollments(
    classId: string,
    params?: ListClassEnrollmentsQueryDto
  ): Promise<ApiSuccessResponse<ClassEnrollmentDto[]>> {
    return this.get<ClassEnrollmentDto[]>(`/classes/${encodeURIComponent(classId)}/enrollments`, {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public importClassEnrollments(
    classId: string,
    payload: ImportEnrollmentsRequestDto | FormData
  ): Promise<ApiSuccessResponse<ImportEnrollmentsResponseDto>> {
    return this.post<ImportEnrollmentsResponseDto>(
      `/classes/${encodeURIComponent(classId)}/enrollments/import`,
      payload
    );
  }

  public approveClassEnrollments(
    classId: string,
    payload: ApproveEnrollmentsDto
  ): Promise<ApiSuccessResponse<ApproveEnrollmentsResponseDto>> {
    return this.post<ApproveEnrollmentsResponseDto>(
      `/classes/${encodeURIComponent(classId)}/enrollments/approve`,
      payload
    );
  }

  // ============================================================================
  // Phase 1 — Sprint 3: Dashboards, Course Player HLS/SCORM, Bài tự luận & Lịch học
  // ============================================================================

  public getLearnerDashboard(): Promise<ApiSuccessResponse<LearnerDashboardDto>> {
    return this.get<LearnerDashboardDto>('/learning/dashboard');
  }

  public getOpsDashboard(): Promise<ApiSuccessResponse<OpsDashboardDto>> {
    return this.get<OpsDashboardDto>('/learning/ops-dashboard');
  }

  public getCourseLearningState(
    classId: string
  ): Promise<ApiSuccessResponse<CourseLearningStateDto>> {
    return this.get<CourseLearningStateDto>(
      `/learning/classes/${encodeURIComponent(classId)}/curriculum`
    );
  }

  public sendVideoHeartbeat(
    payload: VideoHeartbeatDto
  ): Promise<ApiSuccessResponse<VideoHeartbeatResponseDto>> {
    return this.post<VideoHeartbeatResponseDto>('/learning/progress/heartbeat', payload);
  }

  public getScormCmi(
    materialId: string,
    query: ScormStateQueryDto
  ): Promise<ApiSuccessResponse<ScormAttemptStateDto | null>> {
    return this.get<ScormAttemptStateDto | null>(`/learning/scorm/${encodeURIComponent(materialId)}/cmi`, { query });
  }

  public commitScormCmi(
    payload: ScormCommitDto
  ): Promise<ApiSuccessResponse<ScormCommitResponseDto>> {
    const targetId = payload.materialId ?? payload.lessonId;
    return this.put<ScormCommitResponseDto>(
      `/learning/scorm/${encodeURIComponent(targetId)}/cmi`,
      payload
    );
  }

  public markLessonCompleted(
    classId: string,
    lessonId: string,
    payload?: MarkLessonCompletedDto
  ): Promise<ApiSuccessResponse<MarkLessonCompletedResponseDto>> {
    return this.post<MarkLessonCompletedResponseDto>(
      `/learning/classes/${encodeURIComponent(classId)}/lessons/${encodeURIComponent(lessonId)}/complete`,
      payload ?? {}
    );
  }

  public listLessonNotes(
    classId: string,
    lessonId: string
  ): Promise<ApiSuccessResponse<LessonNoteDto[]>> {
    return this.get<LessonNoteDto[]>(
      `/learning/classes/${encodeURIComponent(classId)}/lessons/${encodeURIComponent(lessonId)}/notes`
    );
  }

  public createLessonNote(
    payload: CreateLessonNoteDto
  ): Promise<ApiSuccessResponse<LessonNoteDto>> {
    return this.post<LessonNoteDto>('/learning/notes', payload);
  }

  public updateLessonNote(
    noteId: string,
    payload: UpdateLessonNoteDto
  ): Promise<ApiSuccessResponse<LessonNoteDto>> {
    return this.patch<LessonNoteDto>(`/learning/notes/${encodeURIComponent(noteId)}`, payload);
  }

  public deleteLessonNote(
    noteId: string
  ): Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>> {
    return this.delete<{ deleted: boolean; id?: string }>(
      `/learning/notes/${encodeURIComponent(noteId)}`
    );
  }

  public listAssignments(
    params?: ListAssignmentsQueryDto
  ): Promise<ApiSuccessResponse<AssignmentSummaryDto[]>> {
    return this.get<AssignmentSummaryDto[]>('/learning/assignments', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getAssignment(assignmentId: string): Promise<ApiSuccessResponse<AssignmentDto>> {
    return this.get<AssignmentDto>(`/learning/assignments/${encodeURIComponent(assignmentId)}`);
  }

  public saveAssignmentDraft(
    assignmentId: string,
    payload: SaveAssignmentDraftDto
  ): Promise<ApiSuccessResponse<AssignmentSubmissionDto>> {
    return this.put<AssignmentSubmissionDto>(
      `/learning/assignments/${encodeURIComponent(assignmentId)}/draft`,
      payload
    );
  }

  public requestAssignmentAttachmentUploadUrl(
    assignmentId: string,
    payload: RequestAssignmentUploadUrlDto
  ): Promise<ApiSuccessResponse<AssignmentUploadUrlResponseDto>> {
    return this.post<AssignmentUploadUrlResponseDto>(
      `/learning/assignments/${encodeURIComponent(assignmentId)}/upload-url`,
      payload
    );
  }

  public submitAssignment(
    assignmentId: string,
    payload?: SubmitAssignmentDto
  ): Promise<ApiSuccessResponse<AssignmentSubmissionDto>> {
    return this.post<AssignmentSubmissionDto>(
      `/learning/assignments/${encodeURIComponent(assignmentId)}/submit`,
      payload ?? {}
    );
  }

  public listAssignmentSubmissions(
    assignmentId: string,
    params?: ListAssignmentSubmissionsQueryDto
  ): Promise<ApiSuccessResponse<AssignmentSubmissionDto[]>> {
    return this.get<AssignmentSubmissionDto[]>(
      `/learning/assignments/${encodeURIComponent(assignmentId)}/submissions`,
      {
        query: params as Record<string, string | number | boolean | undefined>,
      }
    );
  }

  public gradeAssignmentSubmission(
    submissionId: string,
    payload: GradeAssignmentDto
  ): Promise<ApiSuccessResponse<AssignmentSubmissionDto>> {
    return this.post<AssignmentSubmissionDto>(
      `/learning/submissions/${encodeURIComponent(submissionId)}/grade`,
      payload
    );
  }

  public listLearnerSchedule(
    params?: ListScheduleQueryDto
  ): Promise<ApiSuccessResponse<ScheduleEventDto[]>> {
    return this.get<ScheduleEventDto[]>('/learning/schedule', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  // ============================================================================
  // Phase 1 — Sprint 4: Ngân hàng đề, Mã đề, Ca thi, Phòng thi & Giám sát (FR-EXM)
  // ============================================================================

  public listExamQuestions(
    params?: ListExamQuestionsQueryDto
  ): Promise<ApiSuccessResponse<ExamQuestionDto[]>> {
    return this.get<ExamQuestionDto[]>('/exams/questions', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getExamQuestion(id: string): Promise<ApiSuccessResponse<ExamQuestionDto>> {
    return this.get<ExamQuestionDto>(`/exams/questions/${encodeURIComponent(id)}`);
  }

  public createExamQuestion(
    payload: CreateExamQuestionDto
  ): Promise<ApiSuccessResponse<ExamQuestionDto>> {
    return this.post<ExamQuestionDto>('/exams/questions', payload);
  }

  public updateExamQuestion(
    id: string,
    payload: UpdateExamQuestionDto
  ): Promise<ApiSuccessResponse<ExamQuestionDto>> {
    return this.patch<ExamQuestionDto>(`/exams/questions/${encodeURIComponent(id)}`, payload);
  }

  public deleteExamQuestion(
    id: string
  ): Promise<ApiSuccessResponse<{ deleted: boolean; id?: string }>> {
    return this.delete<{ deleted: boolean; id?: string }>(
      `/exams/questions/${encodeURIComponent(id)}`
    );
  }

  public listExamPapers(
    params?: ListExamPapersQueryDto
  ): Promise<ApiSuccessResponse<ExamPaperDto[]>> {
    return this.get<ExamPaperDto[]>('/exams/papers', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getExamPaper(paperId: string): Promise<ApiSuccessResponse<ExamPaperDto>> {
    return this.get<ExamPaperDto>(`/exams/papers/${encodeURIComponent(paperId)}`);
  }

  public generateExamPaper(
    payload: GenerateExamPaperDto
  ): Promise<ApiSuccessResponse<GenerateExamPapersResponseDto>> {
    return this.post<GenerateExamPapersResponseDto>('/exams/papers/generate', payload);
  }

  public generateExamPapers(
    payload: GenerateExamPaperDto
  ): Promise<ApiSuccessResponse<GenerateExamPapersResponseDto>> {
    return this.generateExamPaper(payload);
  }

  public listExamSessions(
    params?: ListExamSessionsQueryDto
  ): Promise<ApiSuccessResponse<ExamSessionDto[]>> {
    return this.get<ExamSessionDto[]>('/exams/sessions', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public getExamSession(sessionId: string): Promise<ApiSuccessResponse<ExamSessionDto>> {
    return this.get<ExamSessionDto>(`/exams/sessions/${encodeURIComponent(sessionId)}`);
  }

  public createExamSession(
    payload: CreateExamSessionDto
  ): Promise<ApiSuccessResponse<ExamSessionDto>> {
    return this.post<ExamSessionDto>('/exams/sessions', payload);
  }

  public updateExamSession(
    sessionId: string,
    payload: UpdateExamSessionDto
  ): Promise<ApiSuccessResponse<ExamSessionDto>> {
    return this.patch<ExamSessionDto>(
      `/exams/sessions/${encodeURIComponent(sessionId)}`,
      payload
    );
  }

  public listLearnerExamSessions(
    params?: ListLearnerExamSessionsQueryDto
  ): Promise<ApiSuccessResponse<LearnerExamSessionItemDto[]>> {
    return this.get<LearnerExamSessionItemDto[]>('/exams/learner/sessions', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public listExamSessionAttempts(
    sessionId: string,
    params?: { status?: ExamAttemptStatus; requiresManualGrading?: boolean }
  ): Promise<ApiSuccessResponse<ExamSessionProctoringItemDto[]>> {
    return this.get<ExamSessionProctoringItemDto[]>(
      `/exams/sessions/${encodeURIComponent(sessionId)}/attempts`,
      {
        query: params as Record<string, string | number | boolean | undefined>,
      }
    );
  }

  public getExamSessionMonitor(
    sessionId: string
  ): Promise<ApiSuccessResponse<ExamSessionMonitorDto>> {
    return this.get<ExamSessionMonitorDto>(
      `/exams/sessions/${encodeURIComponent(sessionId)}/monitor`
    );
  }

  public startExam(
    sessionId: string,
    enrollmentIdOrPayload: string | StartExamDto
  ): Promise<ApiSuccessResponse<ExamStartDto>> {
    const body: StartExamDto =
      typeof enrollmentIdOrPayload === 'string'
        ? { enrollmentId: enrollmentIdOrPayload }
        : enrollmentIdOrPayload;
    return this.post<ExamStartDto>(
      `/exams/sessions/${encodeURIComponent(sessionId)}/start`,
      body
    );
  }

  public getExamAttempt(attemptId: string): Promise<ApiSuccessResponse<ExamStartDto>> {
    return this.get<ExamStartDto>(`/exams/attempts/${encodeURIComponent(attemptId)}`);
  }

  public saveExamAnswers(
    attemptId: string,
    payload: SaveExamAnswersDto | Record<string, unknown>
  ): Promise<ApiSuccessResponse<SaveExamAnswersResponseDto>> {
    const isEnvelope =
      payload !== null &&
      typeof payload === 'object' &&
      ('answers' in payload ||
        'flaggedQuestionIds' in payload ||
        'clientTimestamp' in payload ||
        'syncSource' in payload);
    const body = isEnvelope ? payload : { answers: payload };
    return this.put<SaveExamAnswersResponseDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/answers`,
      body
    );
  }

  public recordExamViolation(
    attemptId: string,
    payload: RecordExamViolationDto
  ): Promise<ApiSuccessResponse<RecordExamViolationResponseDto>> {
    return this.post<RecordExamViolationResponseDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/violations`,
      payload
    );
  }

  public suspendExamAttempt(
    attemptId: string,
    payload?: SuspendExamAttemptDto
  ): Promise<ApiSuccessResponse<RecordExamViolationResponseDto>> {
    return this.post<RecordExamViolationResponseDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/suspend`,
      payload ?? {}
    );
  }

  public reportExamQuestion(
    attemptId: string,
    payload: ReportExamQuestionDto
  ): Promise<ApiSuccessResponse<ExamQuestionReportDto>> {
    return this.post<ExamQuestionReportDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/report-issue`,
      payload
    );
  }

  public listExamQuestionReports(
    params?: ListExamQuestionReportsQueryDto
  ): Promise<ApiSuccessResponse<ExamQuestionReportDto[]>> {
    return this.get<ExamQuestionReportDto[]>('/exams/question-reports', {
      query: params as Record<string, string | number | boolean | undefined>,
    });
  }

  public resolveExamQuestionReport(
    reportId: string,
    payload?: ResolveExamQuestionReportDto
  ): Promise<ApiSuccessResponse<ExamQuestionReportDto>> {
    return this.patch<ExamQuestionReportDto>(
      `/exams/question-reports/${encodeURIComponent(reportId)}/resolve`,
      payload ?? { status: 'RESOLVED' }
    );
  }

  public submitExam(
    attemptId: string,
    payload?: SubmitExamDto
  ): Promise<ApiSuccessResponse<ExamAttemptResultDto>> {
    return this.post<ExamAttemptResultDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/submit`,
      payload ?? {}
    );
  }

  public getExamResult(attemptId: string): Promise<ApiSuccessResponse<ExamAttemptResultDto>> {
    return this.get<ExamAttemptResultDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/result`
    );
  }

  public getExamAttemptForGrading(
    attemptId: string
  ): Promise<ApiSuccessResponse<ExamEssayGradingDetailDto>> {
    return this.get<ExamEssayGradingDetailDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/grading`
    );
  }

  public gradeExamEssay(
    attemptId: string,
    payload: GradeExamEssayDto
  ): Promise<ApiSuccessResponse<ExamAttemptResultDto>> {
    return this.post<ExamAttemptResultDto>(
      `/exams/attempts/${encodeURIComponent(attemptId)}/grade-essay`,
      payload
    );
  }

  // ============================================================================
  // Phase 1 — Sprint 5: Xét hoàn thành, Chứng chỉ VBS-YYYY-XXXX, Báo cáo & Thông báo
  // ============================================================================

  public listClassCompletionReviews(
    classId: string
  ): Promise<ApiSuccessResponse<ClassCompletionOverviewDto>> {
    return this.get<ClassCompletionOverviewDto>(
      `/classes/${encodeURIComponent(classId)}/completion`
    );
  }

  public evaluateClassCompletion(
    classId: string,
    payload?: EvaluateClassCompletionDto
  ): Promise<ApiSuccessResponse<ClassCompletionOverviewDto>> {
    return this.post<ClassCompletionOverviewDto>(
      `/classes/${encodeURIComponent(classId)}/completion/evaluate`,
      payload ?? {}
    );
  }

  public approveClassCompletion(
    classId: string,
    payload: ApproveClassCompletionDto
  ): Promise<ApiSuccessResponse<ApproveClassCompletionResponseDto>> {
    return this.post<ApproveClassCompletionResponseDto>(
      `/classes/${encodeURIComponent(classId)}/completion/approve`,
      payload
    );
  }

  public listCertificateTemplates(): Promise<ApiSuccessResponse<CertificateTemplateDto[]>> {
    return this.get<CertificateTemplateDto[]>('/certificates/templates');
  }

  public createCertificateTemplate(
    payload: CreateCertificateTemplateDto
  ): Promise<ApiSuccessResponse<CertificateTemplateDto>> {
    return this.post<CertificateTemplateDto>('/certificates/templates', payload);
  }

  public updateCertificateTemplate(
    id: string,
    payload: UpdateCertificateTemplateDto
  ): Promise<ApiSuccessResponse<CertificateTemplateDto>> {
    return this.patch<CertificateTemplateDto>(
      `/certificates/templates/${encodeURIComponent(id)}`,
      payload
    );
  }

  public listCertificates(
    params?: ListCertificatesQueryDto
  ): Promise<ApiSuccessResponse<CertificateDto[]>> {
    return this.get<CertificateDto[]>('/certificates', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public getCertificate(id: string): Promise<ApiSuccessResponse<CertificateDto>> {
    return this.get<CertificateDto>(`/certificates/${encodeURIComponent(id)}`);
  }

  public downloadCertificatePdf(
    id: string
  ): Promise<ApiSuccessResponse<CertificatePdfDownloadDto>> {
    return this.get<CertificatePdfDownloadDto>(
      `/certificates/${encodeURIComponent(id)}/download`
    );
  }

  public revokeCertificate(
    id: string,
    payload: RevokeCertificateDto
  ): Promise<ApiSuccessResponse<CertificateDto>> {
    return this.post<CertificateDto>(
      `/certificates/${encodeURIComponent(id)}/revoke`,
      payload
    );
  }

  public verifyCertificatePublic(
    certCode: string
  ): Promise<ApiSuccessResponse<PublicCertificateVerificationDto>> {
    return this.get<PublicCertificateVerificationDto>(
      `/certificates/verify/${encodeURIComponent(certCode)}`,
      { skipAuthRefresh: true }
    );
  }

  public getReportAnalytics(
    params?: ReportDateRangeQueryDto
  ): Promise<ApiSuccessResponse<ReportAnalyticsResponseDto>> {
    return this.get<ReportAnalyticsResponseDto>('/reports/analytics', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public getUnitComparisonReport(
    params?: ReportDateRangeQueryDto
  ): Promise<ApiSuccessResponse<ReportUnitSummaryItemDto[]>> {
    return this.get<ReportUnitSummaryItemDto[]>('/reports/units/comparison', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public exportReport(
    payload: ExportReportDto
  ): Promise<ApiSuccessResponse<ExportReportResponseDto>> {
    return this.post<ExportReportResponseDto>('/reports/export', payload);
  }

  public listNotifications(
    params?: ListNotificationsQueryDto
  ): Promise<ApiSuccessResponse<ListNotificationsResponseDto>> {
    return this.get<ListNotificationsResponseDto>('/notifications', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public markNotificationRead(
    id: string
  ): Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>> {
    return this.patch<MarkNotificationsReadResponseDto>(
      `/notifications/${encodeURIComponent(id)}/read`,
      {}
    );
  }

  public markAllNotificationsRead(payload?: {
    category?: NotificationCategory;
  }): Promise<ApiSuccessResponse<MarkNotificationsReadResponseDto>> {
    return this.patch<MarkNotificationsReadResponseDto>(
      '/notifications/read-all',
      payload ?? {}
    );
  }

  // ============================================================================
  // Phase 2: Khung năng lực, Kế hoạch & Chi phí năm, Điểm danh QR, Thảo luận & KPI Lãnh đạo
  // ============================================================================

  // --- 1. Planning: Competency Framework, Need Surveys, Annual Plans, Costs & Instructors ---

  public listCompetencies(
    params?: ListCompetenciesQueryDto
  ): Promise<ApiSuccessResponse<CompetencyDto[]>> {
    return this.get<CompetencyDto[]>('/planning/competencies', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public createCompetency(
    payload: CreateCompetencyDto
  ): Promise<ApiSuccessResponse<CompetencyDto>> {
    return this.post<CompetencyDto>('/planning/competencies', payload);
  }

  public listCompetencyFrameworks(
    params?: ListCompetencyFrameworksQueryDto
  ): Promise<ApiSuccessResponse<PositionCompetencyFrameworkDto[]>> {
    return this.get<PositionCompetencyFrameworkDto[]>('/planning/competency-frameworks', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public updatePositionCompetencies(
    positionId: string,
    payload: UpsertPositionCompetenciesDto
  ): Promise<ApiSuccessResponse<PositionCompetencyFrameworkDto>> {
    return this.put<PositionCompetencyFrameworkDto>(
      `/planning/positions/${encodeURIComponent(positionId)}/competencies`,
      payload
    );
  }

  public listNeedSurveys(
    params?: ListNeedSurveysQueryDto
  ): Promise<ApiSuccessResponse<NeedSurveyDto[]>> {
    return this.get<NeedSurveyDto[]>('/planning/need-surveys', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public createNeedSurvey(
    payload: CreateNeedSurveyDto
  ): Promise<ApiSuccessResponse<NeedSurveyDto>> {
    return this.post<NeedSurveyDto>('/planning/need-surveys', payload);
  }

  public respondNeedSurvey(
    surveyId: string,
    payload: SubmitNeedSurveyResponseDto
  ): Promise<ApiSuccessResponse<NeedSurveyResponseDto>> {
    return this.post<NeedSurveyResponseDto>(
      `/planning/need-surveys/${encodeURIComponent(surveyId)}/respond`,
      payload
    );
  }

  public listNeedRequests(
    params?: ListNeedRequestsQueryDto
  ): Promise<ApiSuccessResponse<TrainingNeedRequestDto[]>> {
    return this.get<TrainingNeedRequestDto[]>('/planning/need-requests', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public createNeedRequest(
    payload: CreateTrainingNeedRequestDto
  ): Promise<ApiSuccessResponse<TrainingNeedRequestDto>> {
    return this.post<TrainingNeedRequestDto>('/planning/need-requests', payload);
  }

  public decideNeedRequest(
    requestId: string,
    payload: DecideTrainingNeedRequestDto
  ): Promise<ApiSuccessResponse<TrainingNeedRequestDto>> {
    return this.post<TrainingNeedRequestDto>(
      `/planning/need-requests/${encodeURIComponent(requestId)}/decision`,
      payload
    );
  }

  public listAnnualPlans(
    params?: ListAnnualPlansQueryDto
  ): Promise<ApiSuccessResponse<AnnualPlanDto[]>> {
    return this.get<AnnualPlanDto[]>('/planning/annual-plans', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public createAnnualPlan(
    payload: CreateAnnualPlanDto
  ): Promise<ApiSuccessResponse<AnnualPlanDto>> {
    return this.post<AnnualPlanDto>('/planning/annual-plans', payload);
  }

  public addAnnualPlanItem(
    planId: string,
    payload: UpsertAnnualPlanItemDto
  ): Promise<ApiSuccessResponse<AnnualPlanItemDto>> {
    return this.post<AnnualPlanItemDto>(
      `/planning/annual-plans/${encodeURIComponent(planId)}/items`,
      payload
    );
  }

  public approveAnnualPlan(
    planId: string,
    payload?: ApproveAnnualPlanDto
  ): Promise<ApiSuccessResponse<AnnualPlanDto>> {
    return this.post<AnnualPlanDto>(
      `/planning/annual-plans/${encodeURIComponent(planId)}/approve`,
      payload ?? {}
    );
  }

  public listTrainingCosts(
    params?: ListTrainingCostsQueryDto
  ): Promise<ApiSuccessResponse<CostSummaryDto>> {
    return this.get<CostSummaryDto>('/planning/costs', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public createTrainingCost(
    payload: CreateClassCostDto
  ): Promise<ApiSuccessResponse<ClassCostDto>> {
    return this.post<ClassCostDto>('/planning/costs', payload);
  }

  public listInstructors(
    params?: ListInstructorsQueryDto
  ): Promise<ApiSuccessResponse<InstructorProfileDto[]>> {
    return this.get<InstructorProfileDto[]>('/planning/instructors', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public upsertInstructor(
    payload: UpsertInstructorProfileDto
  ): Promise<ApiSuccessResponse<InstructorProfileDto>> {
    return this.post<InstructorProfileDto>('/planning/instructors', payload);
  }

  // --- 2. Attendance QR & Manual Records ---

  public listClassAttendanceSessions(
    classId: string
  ): Promise<ApiSuccessResponse<AttendanceSessionDto[]>> {
    return this.get<AttendanceSessionDto[]>(
      `/classes/${encodeURIComponent(classId)}/attendance-sessions`
    );
  }

  public createClassAttendanceSession(
    classId: string,
    payload: CreateAttendanceSessionDto
  ): Promise<ApiSuccessResponse<AttendanceSessionDto>> {
    return this.post<AttendanceSessionDto>(
      `/classes/${encodeURIComponent(classId)}/attendance-sessions`,
      payload
    );
  }

  public refreshAttendanceSessionQr(
    sessionId: string,
    payload?: RefreshAttendanceQrDto
  ): Promise<ApiSuccessResponse<AttendanceSessionDto>> {
    return this.post<AttendanceSessionDto>(
      `/attendance-sessions/${encodeURIComponent(sessionId)}/refresh-qr`,
      payload ?? {}
    );
  }

  public qrCheckinAttendance(
    payload: QrCheckinDto
  ): Promise<ApiSuccessResponse<QrCheckinResponseDto>> {
    return this.post<QrCheckinResponseDto>('/attendance/qr-checkin', payload);
  }

  public updateAttendanceSessionRecords(
    sessionId: string,
    payload: BulkUpdateAttendanceRecordsDto
  ): Promise<ApiSuccessResponse<AttendanceSessionDto>> {
    return this.put<AttendanceSessionDto>(
      `/attendance-sessions/${encodeURIComponent(sessionId)}/records`,
      payload
    );
  }

  // --- 3. Discussions & Anonymous Feedback Survey ---

  public listClassDiscussions(
    classId: string,
    params?: ListClassDiscussionsQueryDto
  ): Promise<ApiSuccessResponse<DiscussionThreadDto[]>> {
    return this.get<DiscussionThreadDto[]>(
      `/classes/${encodeURIComponent(classId)}/discussions`,
      {
        query: params as Record<string, string | number | boolean | null | undefined>,
      }
    );
  }

  public createClassDiscussion(
    classId: string,
    payload: CreateDiscussionThreadDto
  ): Promise<ApiSuccessResponse<DiscussionThreadDto>> {
    return this.post<DiscussionThreadDto>(
      `/classes/${encodeURIComponent(classId)}/discussions`,
      payload
    );
  }

  public replyDiscussion(
    threadId: string,
    payload: CreateDiscussionReplyDto
  ): Promise<ApiSuccessResponse<DiscussionReplyDto>> {
    return this.post<DiscussionReplyDto>(
      `/discussions/${encodeURIComponent(threadId)}/replies`,
      payload
    );
  }

  public togglePinDiscussion(
    threadId: string,
    payload?: TogglePinDiscussionDto
  ): Promise<ApiSuccessResponse<DiscussionThreadDto>> {
    return this.patch<DiscussionThreadDto>(
      `/discussions/${encodeURIComponent(threadId)}/pin`,
      payload ?? {}
    );
  }

  public likeDiscussion(
    threadId: string
  ): Promise<ApiSuccessResponse<DiscussionThreadDto>> {
    return this.post<DiscussionThreadDto>(
      `/discussions/${encodeURIComponent(threadId)}/like`,
      {}
    );
  }

  public getClassFeedbackSummary(
    classId: string
  ): Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>> {
    return this.get<FeedbackSurveySummaryDto>(
      `/classes/${encodeURIComponent(classId)}/feedback-survey`
    );
  }

  public submitClassFeedbackSurvey(
    classId: string,
    payload: SubmitFeedbackSurveyDto
  ): Promise<ApiSuccessResponse<FeedbackSurveySummaryDto>> {
    return this.post<FeedbackSurveySummaryDto>(
      `/classes/${encodeURIComponent(classId)}/feedback-survey`,
      payload
    );
  }

  // --- 4. Executive Overview & KPI / ROI Leadership Dashboard ---

  public getExecutiveOverview(
    params?: ExecutiveReportQueryDto
  ): Promise<ApiSuccessResponse<ExecutiveOverviewDto>> {
    return this.get<ExecutiveOverviewDto>('/reports/executive/overview', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public getExecutiveKpis(
    params?: ExecutiveReportQueryDto
  ): Promise<ApiSuccessResponse<ExecutiveKpiReportDto>> {
    return this.get<ExecutiveKpiReportDto>('/reports/executive/kpis', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  // ============================================================================
  // Phase 3: Gamification (FR-LRN-07), Học Ngoại tuyến Vùng Mỏ (FR-MOB),
  //          Nhắc hạn Tái sát hạch ATLĐ (30/60 ngày) & AI Trợ giảng Nội bộ
  // ============================================================================

  // --- 1. Gamification: Leaderboard, XP Ledger, Badges & Reward Redemption ---

  public getLearnerLeaderboard(
    params?: LeaderboardQueryDto
  ): Promise<ApiSuccessResponse<LearnerLeaderboardOverviewDto>> {
    return this.get<LearnerLeaderboardOverviewDto>('/learning/leaderboard', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public redeemReward(
    rewardId: string,
    payload?: RedeemRewardDto
  ): Promise<ApiSuccessResponse<RedeemRewardResponseDto>> {
    return this.post<RedeemRewardResponseDto>(
      `/learning/rewards/${encodeURIComponent(rewardId)}/redeem`,
      payload ?? {}
    );
  }

  // --- 2. Offline Mining Mode (AES-256-GCM Lease & Batch Progress Sync) ---

  public listOfflinePackages(
    params?: ListOfflinePackagesQueryDto
  ): Promise<ApiSuccessResponse<OfflinePackageDto[]>> {
    return this.get<OfflinePackageDto[]>('/learning/offline/packages', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public leaseOfflinePackage(
    packageId: string,
    payload: CreateOfflineLeaseDto
  ): Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>> {
    return this.post<OfflineDeviceLeaseDto>(
      `/learning/offline/packages/${encodeURIComponent(packageId)}/lease`,
      payload
    );
  }

  public revokeOfflineLease(
    leaseId: string,
    payload?: RevokeOfflineLeaseDto
  ): Promise<ApiSuccessResponse<OfflineDeviceLeaseDto>> {
    return this.post<OfflineDeviceLeaseDto>(
      `/learning/offline/leases/${encodeURIComponent(leaseId)}/revoke`,
      payload ?? {}
    );
  }

  public syncOfflineProgressBatch(
    payload: SyncOfflineProgressBatchDto
  ): Promise<ApiSuccessResponse<SyncOfflineProgressBatchResponseDto>> {
    return this.post<SyncOfflineProgressBatchResponseDto>(
      '/learning/offline/sync-progress',
      payload
    );
  }

  // --- 3. Safety Certificate Recertification Alerts (30 / 60 days) ---

  public listRecertificationAlerts(
    params?: ListRecertificationAlertsQueryDto
  ): Promise<ApiSuccessResponse<RecertificationAlertDto[]>> {
    return this.get<RecertificationAlertDto[]>('/certificates/recertification-alerts', {
      query: params as Record<string, string | number | boolean | null | undefined>,
    });
  }

  public runRecertificationScan(
    payload?: RunRecertificationScanDto
  ): Promise<ApiSuccessResponse<RunRecertificationScanResponseDto>> {
    return this.post<RunRecertificationScanResponseDto>(
      '/certificates/recertification-alerts/scan',
      payload ?? {}
    );
  }

  // --- 4. Intranet Offline-Ready AI Tutor & Quiz Authoring ---

  public askAiTutor(
    payload: AskAiTutorDto
  ): Promise<ApiSuccessResponse<AskAiTutorResponseDto>> {
    return this.post<AskAiTutorResponseDto>('/ai/tutor/ask', payload);
  }

  public generateAiQuestionsFromText(
    payload: GenerateAiQuizDto
  ): Promise<ApiSuccessResponse<GenerateAiQuizResponseDto>> {
    return this.post<GenerateAiQuizResponseDto>(
      '/ai/authoring/generate-questions',
      payload
    );
  }

  public setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setAccessToken(accessToken: string | null, refreshToken?: string | null): void {
    this.internalAccessToken = accessToken;
    if (this.clientPlatform !== 'web' && refreshToken !== undefined) {
      this.internalRefreshToken = refreshToken;
    } else if (this.clientPlatform === 'web') {
      this.internalRefreshToken = null;
    }
  }

  public getAccessToken(): string | null {
    return this.resolveAuthContext().accessToken ?? null;
  }

  public setActiveRole(role: RoleCode | null): void {
    this.internalActiveRole = role;
  }

  public getActiveRole(): RoleCode | null {
    return this.resolveAuthContext().activeRole ?? null;
  }

  public clearSession(): void {
    this.internalAccessToken = null;
    this.internalRefreshToken = null;
    this.internalActiveRole = null;
  }

  public configureAuthCallbacks(callbacks: {
    getAuthContext?: () => ApiClientAuthContext;
    onTokensRefreshed?: (tokens: { accessToken: string; refreshToken?: string }) => void;
    onSessionExpired?: (error: LmsApiError) => void;
  }): void {
    if (callbacks.getAuthContext) this.getAuthContextFn = callbacks.getAuthContext;
    if (callbacks.onTokensRefreshed) this.onTokensRefreshedFn = callbacks.onTokensRefreshed;
    if (callbacks.onSessionExpired) this.onSessionExpiredFn = callbacks.onSessionExpired;
  }

  private resolveAuthContext(): ApiClientAuthContext {
    const external = this.getAuthContextFn?.();
    return {
      accessToken: external?.accessToken ?? this.internalAccessToken,
      refreshToken:
        this.clientPlatform === 'web'
          ? null
          : (external?.refreshToken ?? this.internalRefreshToken),
      activeRole: external?.activeRole ?? this.internalActiveRole,
    };
  }

  private applyAuthResponse(data?: LoginResponseDto): void {
    if (!data) return;
    if (data.accessToken) {
      this.internalAccessToken = data.accessToken;
    }
    if (this.clientPlatform !== 'web' && data.refreshToken) {
      this.internalRefreshToken = data.refreshToken;
    }
    if (data.user?.activeRole) {
      this.internalActiveRole = data.user.activeRole;
    } else if (data.user?.roles?.length && !this.internalActiveRole) {
      this.internalActiveRole = data.user.roles[0];
    }
  }

  private buildHeaders(options: ApiRequestOptions, isFormData: boolean): Record<string, string> {
    const ctx = this.resolveAuthContext();
    const headers: Record<string, string> = {
      'X-Client-Platform': this.clientPlatform,
      Accept: 'application/json',
      ...options.headers,
    };
    if (!isFormData && options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (ctx.accessToken) {
      headers.Authorization = `Bearer ${ctx.accessToken}`;
    }
    const role = options.activeRoleOverride ?? ctx.activeRole;
    if (role) {
      headers['X-Active-Role'] = role;
    }
    return headers;
  }

  private buildUrl(
    path: string,
    query?: Record<string, string | number | boolean | null | undefined>
  ): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${normalizedPath}${buildQueryString(query)}`;
  }

  private async tryRefreshAccessToken(): Promise<string | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }
    this.refreshInFlight = (async () => {
      try {
        const res = await this.auth.refresh();
        const newToken = res.data?.accessToken ?? null;
        if (newToken) {
          this.internalAccessToken = newToken;
          if (this.clientPlatform !== 'web' && res.data?.refreshToken) {
            this.internalRefreshToken = res.data.refreshToken;
          }
          this.onTokensRefreshedFn?.({
            accessToken: newToken,
            refreshToken: this.clientPlatform === 'web' ? undefined : res.data?.refreshToken,
          });
        }
        return newToken;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  private async parseErrorFromResponse(response: Response): Promise<LmsApiError> {
    let parsed: Partial<ApiErrorResponse> | null = null;
    try {
      parsed = (await response.json()) as Partial<ApiErrorResponse>;
    } catch {
      // Non-JSON error body
    }
    const errObj = parsed?.error;
    return new LmsApiError({
      status: response.status,
      code: errObj?.code ?? `HTTP_${response.status}`,
      message:
        errObj?.message ??
        (response.status === 401
          ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'
          : response.status === 403
            ? 'Bạn không có quyền truy cập dữ liệu này.'
            : `Yêu cầu thất bại (Mã HTTP ${response.status}).`),
      details: errObj?.details,
      traceId: errObj?.traceId,
    });
  }

  public async request<T>(
    path: string,
    options: ApiRequestOptions = {},
    isRetry = false
  ): Promise<ApiSuccessResponse<T>> {
    const method = options.method ?? 'GET';
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers = this.buildHeaders(options, isFormData);
    const url = this.buildUrl(path, options.query);

    const response = await this.fetchFn(url, {
      method,
      headers,
      credentials: 'include',
      body:
        options.body === undefined
          ? undefined
          : isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: options.signal,
    });

    if (!response.ok) {
      const apiError = await this.parseErrorFromResponse(response);
      if (
        !isRetry &&
        !options.skipAuthRefresh &&
        response.status === 401 &&
        apiError.code === 'AUTH_TOKEN_EXPIRED'
      ) {
        const refreshedToken = await this.tryRefreshAccessToken();
        if (refreshedToken) {
          return this.request<T>(path, options, true);
        }
        this.clearSession();
        this.onSessionExpiredFn?.(apiError);
      }
      throw apiError;
    }

    const payload = (await response.json()) as ApiSuccessResponse<T> | T;
    if (
      payload &&
      typeof payload === 'object' &&
      'success' in (payload as Record<string, unknown>)
    ) {
      return payload as ApiSuccessResponse<T>;
    }
    return {
      success: true,
      data: payload as T,
    };
  }

  public async requestText(
    path: string,
    options: ApiRequestOptions = {},
    isRetry = false
  ): Promise<string> {
    const method = options.method ?? 'GET';
    const headers = this.buildHeaders(
      {
        ...options,
        headers: {
          Accept: 'text/csv, text/plain, */*',
          ...options.headers,
        },
      },
      false
    );
    const url = this.buildUrl(path, options.query);

    const response = await this.fetchFn(url, {
      method,
      headers,
      credentials: 'include',
      signal: options.signal,
    });

    if (!response.ok) {
      const apiError = await this.parseErrorFromResponse(response);
      if (
        !isRetry &&
        !options.skipAuthRefresh &&
        response.status === 401 &&
        apiError.code === 'AUTH_TOKEN_EXPIRED'
      ) {
        const refreshedToken = await this.tryRefreshAccessToken();
        if (refreshedToken) {
          return this.requestText(path, options, true);
        }
        this.clearSession();
        this.onSessionExpiredFn?.(apiError);
      }
      throw apiError;
    }

    return response.text();
  }

  public get<T>(
    path: string,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  public post<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  public put<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  public patch<T>(
    path: string,
    body?: unknown,
    options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  public delete<T>(
    path: string,
    options: Omit<ApiRequestOptions, 'method'> = {}
  ): Promise<ApiSuccessResponse<T>> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export function createApiClient(options?: LmsApiClientOptions): LmsApiClient {
  return new LmsApiClient(options);
}

export const apiClient = new LmsApiClient();
