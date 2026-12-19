import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApproveAnnualPlanSchema,
  type ApproveAnnualPlanDto,
  CreateAnnualPlanSchema,
  type CreateAnnualPlanDto,
  CreateClassCostSchema,
  type CreateClassCostDto,
  CreateCompetencySchema,
  type CreateCompetencyDto,
  CreateNeedSurveySchema,
  type CreateNeedSurveyDto,
  CreateTrainingNeedRequestSchema,
  type CreateTrainingNeedRequestDto,
  DecideTrainingNeedRequestSchema,
  type DecideTrainingNeedRequestDto,
  ListAnnualPlansQuerySchema,
  type ListAnnualPlansQueryDto,
  ListCompetenciesQuerySchema,
  type ListCompetenciesQueryDto,
  ListCompetencyFrameworksQuerySchema,
  type ListCompetencyFrameworksQueryDto,
  ListInstructorsQuerySchema,
  type ListInstructorsQueryDto,
  ListNeedRequestsQuerySchema,
  type ListNeedRequestsQueryDto,
  ListNeedSurveysQuerySchema,
  type ListNeedSurveysQueryDto,
  ListTrainingCostsQuerySchema,
  type ListTrainingCostsQueryDto,
  SubmitNeedSurveyResponseSchema,
  type SubmitNeedSurveyResponseDto,
  UpsertAnnualPlanItemSchema,
  type UpsertAnnualPlanItemDto,
  UpsertInstructorProfileSchema,
  type UpsertInstructorProfileDto,
  UpsertPositionCompetenciesSchema,
  type UpsertPositionCompetenciesDto,
} from '@lms/shared-types';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StrategicPlanningService } from './strategic-planning.service';

@ApiTags('Strategic Planning — Khung năng lực, Khảo sát nhu cầu, Kế hoạch năm & Chi phí (FR-PLN-02..06)')
@ApiBearerAuth()
@Controller('planning')
export class StrategicPlanningController {
  constructor(private readonly planningService: StrategicPlanningService) {}

  // ===========================================================================
  // 1. TỪ ĐIỂN NĂNG LỰC & KHUNG NĂNG LỰC CHỨC DANH (FR-PLN-02)
  //    Lưu ý: /planning/programs đã được xử lý bởi ContentModule/PlanningController
  // ===========================================================================

  @Get('competencies')
  @RequirePermission('PLAN_BUDGET', 'COURSE_LEARN')
  @ApiOperation({
    summary: 'Danh sách Từ điển năng lực cốt lõi TKV (CHUYEN_MON / KY_NANG_MEM / BAT_BUOC)',
  })
  public listCompetencies(
    @Query(new ZodValidationPipe(ListCompetenciesQuerySchema))
    query: ListCompetenciesQueryDto,
  ) {
    return this.planningService.listCompetencies(query);
  }

  @Post('competencies')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CATALOG',
    action: 'CREATE',
    targetType: 'COMPETENCY',
    label: 'Thêm mới năng lực vào Từ điển năng lực cốt lõi TKV',
  })
  @ApiOperation({
    summary: 'Tạo mới năng lực cốt lõi trong Từ điển năng lực VBS–TKV',
  })
  public createCompetency(
    @Body(new ZodValidationPipe(CreateCompetencySchema))
    body: CreateCompetencyDto,
    @CurrentUser() auth: AuthenticatedUserContext,
  ) {
    return this.planningService.createCompetency(body, auth);
  }

  @Get('competency-frameworks')
  @RequirePermission('PLAN_BUDGET', 'COURSE_LEARN')
  @ApiOperation({
    summary:
      'Tra cứu Khung năng lực & Lộ trình khóa học theo Chức danh (tính % đạt chuẩn readinessPct thực tế từ khóa đã hoàn thành cho HV/learnerId)',
  })
  public listCompetencyFrameworks(
    @Query(new ZodValidationPipe(ListCompetencyFrameworksQuerySchema))
    query: ListCompetencyFrameworksQueryDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listCompetencyFrameworks(query, auth, scope);
  }

  @Put('positions/:posId/competencies')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CATALOG',
    action: 'UPDATE',
    targetType: 'POSITION_COMPETENCY_FRAMEWORK',
    targetIdParam: 'posId',
    label: 'Cập nhật khung năng lực chuẩn & lộ trình khóa học theo chức danh',
  })
  @ApiOperation({
    summary: 'Gán danh sách năng lực yêu cầu (bậc 1–5) & lộ trình khóa học cho chức danh',
  })
  public updatePositionCompetencies(
    @Param('posId') posId: string,
    @Body(new ZodValidationPipe(UpsertPositionCompetenciesSchema))
    body: UpsertPositionCompetenciesDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.updatePositionCompetencies(posId, body, auth, scope);
  }

  // ===========================================================================
  // 2. KHẢO SÁT NHU CẦU ĐÀO TẠO 42+ ĐƠN VỊ & ĐỀ XUẤT MỞ LỚP (FR-PLN-03..04)
  // ===========================================================================

  @Get('need-surveys')
  @RequirePermission('PLAN_BUDGET')
  @ApiOperation({
    summary: 'Danh sách các đợt khảo sát nhu cầu đào tạo hàng năm gửi 42+ đơn vị thành viên TKV',
  })
  public listNeedSurveys(
    @Query(new ZodValidationPipe(ListNeedSurveysQuerySchema))
    query: ListNeedSurveysQueryDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listNeedSurveys(query, auth, scope);
  }

  @Post('need-surveys')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'SYSTEM',
    action: 'CREATE',
    targetType: 'NEED_SURVEY',
    label: 'Phát hành bộ khảo sát nhu cầu đào tạo gửi các đơn vị thành viên TKV',
  })
  @ApiOperation({
    summary: 'Tạo & phát hành bộ phiếu khảo sát nhu cầu đào tạo mới',
  })
  public createNeedSurvey(
    @Body(new ZodValidationPipe(CreateNeedSurveySchema))
    body: CreateNeedSurveyDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.createNeedSurvey(body, auth, scope);
  }

  @Post('need-surveys/:id/respond')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'SYSTEM',
    action: 'UPDATE',
    targetType: 'NEED_SURVEY_RESPONSE',
    targetIdParam: 'id',
    label: 'Đơn vị thành viên gửi phản hồi tổng hợp khảo sát nhu cầu đào tạo',
  })
  @ApiOperation({
    summary:
      'Đơn vị thành viên gửi phản hồi khảo sát nhu cầu đào tạo (chặn 409 NEED_SURVEY_CLOSED nếu đã đóng)',
  })
  public respondNeedSurvey(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SubmitNeedSurveyResponseSchema))
    body: SubmitNeedSurveyResponseDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.respondNeedSurvey(id, body, auth, scope);
  }

  @Get('need-requests')
  @RequirePermission('PLAN_BUDGET')
  @ApiOperation({
    summary: 'Danh sách đề xuất mở lớp phát sinh từ các đơn vị thành viên lọc theo DataScope',
  })
  public listNeedRequests(
    @Query(new ZodValidationPipe(ListNeedRequestsQuerySchema))
    query: ListNeedRequestsQueryDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listNeedRequests(query, scope);
  }

  @Post('need-requests')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'TRAINING_NEED_REQUEST',
    label: 'Đơn vị thành viên gửi đề xuất mở lớp đào tạo phát sinh',
  })
  @ApiOperation({
    summary: 'Tạo đề xuất mở lớp đào tạo phát sinh từ đơn vị thành viên',
  })
  public createNeedRequest(
    @Body(new ZodValidationPipe(CreateTrainingNeedRequestSchema))
    body: CreateTrainingNeedRequestDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.createNeedRequest(body, auth, scope);
  }

  @Post('need-requests/:id/decision')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CLASS',
    action: 'APPROVE',
    targetType: 'TRAINING_NEED_REQUEST',
    targetIdParam: 'id',
    label: 'Xét duyệt / từ chối đề xuất mở lớp đào tạo phát sinh',
  })
  @ApiOperation({
    summary: 'Phê duyệt (APPROVED) hoặc từ chối (REJECTED) đề xuất mở lớp phát sinh',
  })
  public decideNeedRequest(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(DecideTrainingNeedRequestSchema))
    body: DecideTrainingNeedRequestDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.decideNeedRequest(id, body, auth, scope);
  }

  // ===========================================================================
  // 3. KẾ HOẠCH ĐÀO TẠO NĂM & QUY TRÌNH PHÊ DUYỆT NGÂN SÁCH (FR-PLN-04)
  // ===========================================================================

  @Get('annual-plans')
  @RequirePermission('PLAN_BUDGET')
  @ApiOperation({
    summary: 'Danh sách Kế hoạch đào tạo năm kèm tiến độ thực hiện Q1–Q4 & giải ngân thực tế',
  })
  public listAnnualPlans(
    @Query(new ZodValidationPipe(ListAnnualPlansQuerySchema))
    query: ListAnnualPlansQueryDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listAnnualPlans(query, scope);
  }

  @Post('annual-plans')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'SYSTEM',
    action: 'CREATE',
    targetType: 'ANNUAL_PLAN',
    label: 'Khởi tạo Kế hoạch & Ngân sách đào tạo năm',
  })
  @ApiOperation({
    summary: 'Lập Kế hoạch đào tạo năm mới kèm tổng dự toán ngân sách (VNĐ)',
  })
  public createAnnualPlan(
    @Body(new ZodValidationPipe(CreateAnnualPlanSchema))
    body: CreateAnnualPlanDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.createAnnualPlan(body, auth, scope);
  }

  @Post('annual-plans/:id/items')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'SYSTEM',
    action: 'UPDATE',
    targetType: 'ANNUAL_PLAN_ITEM',
    targetIdParam: 'id',
    label: 'Thêm / cập nhật dòng kế hoạch đào tạo theo Quý (Q1–Q4)',
  })
  @ApiOperation({
    summary:
      'Bổ sung hoặc cập nhật hạng mục kế hoạch theo Quý & phân bổ kinh phí (chặn 409 nếu kế hoạch đã APPROVED)',
  })
  public addAnnualPlanItem(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpsertAnnualPlanItemSchema))
    body: UpsertAnnualPlanItemDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.addAnnualPlanItem(id, body, scope);
  }

  @Post('annual-plans/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'SYSTEM',
    action: 'APPROVE',
    targetType: 'ANNUAL_PLAN',
    targetIdParam: 'id',
    label: 'Trình duyệt / Phê duyệt chính thức Kế hoạch đào tạo năm',
  })
  @ApiOperation({
    summary:
      'CBQL trình duyệt (SUBMIT -> PENDING_APPROVAL) hoặc Lãnh đạo LD/AD phê duyệt chính thức (APPROVE -> APPROVED, chặn 409 nếu đã duyệt)',
  })
  public approveAnnualPlan(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ApproveAnnualPlanSchema))
    body: ApproveAnnualPlanDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.approveAnnualPlan(id, body, auth, scope);
  }

  // ===========================================================================
  // 4. QUẢN LÝ CHI PHÍ ĐÀO TẠO THEO LỚP & CHỐNG IDOR ĐƠN VỊ (FR-PLN-05)
  // ===========================================================================

  @Get('costs')
  @RequirePermission('PLAN_BUDGET')
  @ApiOperation({
    summary:
      'Tổng hợp ngân sách phân bổ vs thực chi theo 3 nhóm chi phí (INSTRUCTOR / MATERIAL_EQUIP / VENUE_OTHER) lọc chặt theo DataScope',
  })
  public listTrainingCosts(
    @Query(new ZodValidationPipe(ListTrainingCostsQuerySchema))
    query: ListTrainingCostsQueryDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listTrainingCosts(query, scope);
  }

  @Post('costs')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'CLASS_COST',
    label: 'Ghi nhận khoản mục chi phí thực tế phát sinh theo lớp học',
  })
  @ApiOperation({
    summary:
      'Ghi nhận thực chi đào tạo theo lớp học (DataScopeGuard chống IDOR ghi chi phí chéo đơn vị TKV)',
  })
  public createTrainingCost(
    @Body(new ZodValidationPipe(CreateClassCostSchema))
    body: CreateClassCostDto,
    @CurrentUser() auth: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.createTrainingCost(body, auth, scope);
  }

  // ===========================================================================
  // 5. HỒ SƠ GIẢNG VIÊN NỘI BỘ & THỈNH GIẢNG (FR-PLN-06)
  // ===========================================================================

  @Get('instructors')
  @RequirePermission('PLAN_BUDGET')
  @ApiOperation({
    summary:
      'Danh sách hồ sơ đội ngũ giảng viên cơ hữu VBS (INTERNAL) & chuyên gia thỉnh giảng (VISITING)',
  })
  public listInstructors(
    @Query(new ZodValidationPipe(ListInstructorsQuerySchema))
    query: ListInstructorsQueryDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.listInstructors(query, scope);
  }

  @Post('instructors')
  @RequirePermission('PLAN_BUDGET')
  @Auditable({
    category: 'USER',
    action: 'UPDATE',
    targetType: 'INSTRUCTOR_PROFILE',
    label: 'Cập nhật hồ sơ chuyên môn & định mức thù lao giảng viên',
  })
  @ApiOperation({
    summary: 'Tạo mới hoặc cập nhật hồ sơ chuyên môn, phân loại & đơn giá giờ giảng của Giảng viên',
  })
  public upsertInstructor(
    @Body(new ZodValidationPipe(UpsertInstructorProfileSchema))
    body: UpsertInstructorProfileDto,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.planningService.upsertInstructor(body, scope);
  }
}
