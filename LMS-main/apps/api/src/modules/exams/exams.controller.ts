import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
  Auditable,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  type AuthenticatedUserContext,
  type ScopeContext,
} from '../../common/decorators';
import { buildAuditActorFromRequest } from '../../common/request-context.util';
import { ExamsService } from './exams.service';

@ApiTags('Exams & Assessment')
@ApiBearerAuth()
@Controller('exams')
export class ExamsController {
  constructor(private readonly service: ExamsService) {}

  // ===========================================================================
  // 1. NGÂN HÀNG CÂU HỎI 5 ĐỊNH DẠNG (SINGLE, MULTIPLE, TRUE_FALSE, MATCHING, ESSAY)
  // ===========================================================================

  @Get('questions')
  @RequirePermission('EXAM_MANAGE')
  listQuestions(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.listQuestions(query, user, scope);
  }

  @Get('questions/:id')
  @RequirePermission('EXAM_MANAGE')
  getQuestion(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.getQuestion(id, user, scope);
  }

  @Post('questions')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'CREATE',
    targetType: 'EXAM_QUESTION',
    label: 'Tạo câu hỏi ngân hàng đề khảo thí',
  })
  createQuestion(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.createQuestion(body, user, scope);
  }

  @Patch('questions/:id')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'UPDATE',
    targetType: 'EXAM_QUESTION',
    label: 'Cập nhật câu hỏi ngân hàng đề khảo thí',
  })
  updateQuestion(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.updateQuestion(id, body, user, scope);
  }

  @Delete('questions/:id')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'DELETE',
    targetType: 'EXAM_QUESTION',
    label: 'Xóa câu hỏi khỏi ngân hàng đề khảo thí',
  })
  deleteQuestion(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.deleteQuestion(id, user, scope);
  }

  // ===========================================================================
  // 2. MÃ ĐỀ & SINH MÃ ĐỀ TỰ ĐỘNG THEO MA TRẬN (1..10 MÃ ĐỀ)
  // ===========================================================================

  @Get('papers')
  @RequirePermission('EXAM_MANAGE')
  listPapers(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.listPapers(query, user, scope);
  }

  @Get('papers/:paperId')
  @RequirePermission('EXAM_MANAGE')
  getPaper(
    @Param('paperId') paperId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.getPaper(paperId, user, scope);
  }

  @Post('papers/generate')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'CREATE',
    targetType: 'EXAM_PAPER',
    label: 'Sinh mã đề thi theo ma trận chuyên đề × độ khó',
  })
  generatePaper(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.generatePaper(body, user, scope);
  }

  // ===========================================================================
  // 3. TỔ CHỨC CA THI, DANH SÁCH CA THI HỌC VIÊN & GIÁM SÁT PROCTORING
  // ===========================================================================

  @Get('sessions')
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  listSessions(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.listSessions(query, user, scope);
  }

  @Post('sessions')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'CREATE',
    targetType: 'EXAM_SESSION',
    label: 'Tạo ca thi trực tuyến cho lớp học',
  })
  createSession(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.createSession(body, user, scope);
  }

  @Get('learner/sessions')
  @RequirePermission('COURSE_LEARN')
  listLearnerSessions(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.listLearnerSessions(query, user);
  }

  @Get('sessions/:id')
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  getSession(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.getSession(id, user, scope);
  }

  @Patch('sessions/:id')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'UPDATE',
    targetType: 'EXAM_SESSION',
    label: 'Cập nhật cấu hình / trạng thái ca thi',
  })
  updateSession(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.updateSession(id, body, user, scope);
  }

  @Get('sessions/:id/attempts')
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  listSessionAttempts(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.listSessionAttempts(id, query, user, scope);
  }

  @Get('sessions/:id/monitor')
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  getSessionMonitor(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.getSessionMonitor(id, user, scope);
  }

  @Post('attempts/:id/suspend')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  @Auditable({
    category: 'EXAM',
    action: 'REVOKE',
    targetType: 'EXAM_ATTEMPT',
    label: 'Giám thị đình chỉ lượt thi trực tuyến',
  })
  suspendAttempt(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.service.suspendAttempt(
      id,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  // ===========================================================================
  // 4. PHÒNG THI TRỰC TUYẾN: START, RESUME, ANSWER BUFFER, BROWSER GUARD, SUBMIT
  // ===========================================================================

  @Post('sessions/:id/start')
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'EXAM',
    action: 'CREATE',
    targetType: 'EXAM_ATTEMPT',
    automaticOnly: true,
    targetIdFromResultKey: 'attempt',
    label: 'Thí sinh bắt đầu / tiếp tục lượt làm bài thi trực tuyến',
  })
  start(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.start(id, body, user);
  }

  @Get('attempts/:id')
  @RequirePermission('COURSE_LEARN')
  getAttempt(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.getAttempt(id, user);
  }

  @Put('attempts/:id/answers')
  @RequirePermission('COURSE_LEARN')
  saveAnswers(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.saveAnswers(id, body, user);
  }

  @Post('attempts/:id/violations')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  recordViolation(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.service.recordViolation(
      id,
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('attempts/:id/submit')
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'EXAM',
    action: 'UPDATE',
    targetType: 'EXAM_ATTEMPT',
    automaticOnly: true,
    label: 'Thí sinh nộp bài thi trực tuyến',
  })
  submit(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.submit(id, body, user);
  }

  @Get('attempts/:id/result')
  @RequirePermission('COURSE_LEARN', 'EXAM_MANAGE', 'EXAM_PROCTOR')
  result(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.result(id, user, scope);
  }

  // ===========================================================================
  // 5. BÁO LỖI CÂU HỎI TỪ PHÒNG THI & XỬ LÝ TẠI NGÂN HÀNG ĐỀ
  // ===========================================================================

  @Post('attempts/:id/report-issue')
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'EXAM',
    action: 'CREATE',
    targetType: 'EXAM_QUESTION_REPORT',
    automaticOnly: true,
    targetIdParam: 'reportId',
    label: 'Thí sinh báo lỗi nội dung câu hỏi trong phòng thi',
  })
  reportQuestionIssue(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.service.reportQuestionIssue(id, body, user);
  }

  @Get('question-reports')
  @RequirePermission('EXAM_MANAGE')
  listQuestionReports(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.listQuestionReports(query, user, scope);
  }

  @Patch('question-reports/:reportId/resolve')
  @RequirePermission('EXAM_MANAGE')
  @Auditable({
    category: 'EXAM',
    action: 'UPDATE',
    targetType: 'EXAM_QUESTION_REPORT',
    automaticOnly: true,
    targetIdParam: 'reportId',
    label: 'Xử lý phản ánh báo lỗi câu hỏi ngân hàng đề',
  })
  resolveQuestionReport(
    @Param('reportId') reportId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.resolveQuestionReport(reportId, body, user, scope);
  }

  // ===========================================================================
  // 6. CHẤM ĐIỂM CÂU HỎI TỰ LUẬN (ESSAY MANUAL GRADING)
  // ===========================================================================

  @Get('attempts/:id/grading')
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  getAttemptForGrading(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.getAttemptForGrading(id, user, scope);
  }

  @Post('attempts/:id/grade-essay')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('EXAM_MANAGE', 'EXAM_PROCTOR')
  @Auditable({
    category: 'GRADING',
    action: 'UPDATE',
    targetType: 'EXAM_ATTEMPT_ESSAY',
    label: 'Giảng viên / CBQL chấm điểm câu hỏi tự luận trong bài thi',
  })
  gradeEssay(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.service.gradeEssay(id, body, user, scope);
  }
}
