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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  Auditable,
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { buildAuditActorFromRequest } from '../../common/request-context.util';
import { AssignmentsService } from './assignments.service';

@ApiTags('Assignments & Grading')
@ApiBearerAuth()
@Controller('learning')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get('assignments')
  @RequirePermission('CLASS_MANAGE', 'COURSE_LEARN')
  @ApiOperation({
    summary:
      'Danh sách bài tự luận (HV thấy bài của lớp đang học kèm mySubmission; GV/CBQL/AD thấy trong DataScope kèm số bài chờ chấm)',
  })
  listAssignments(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.assignmentsService.listAssignments(query, user, scope);
  }

  @Get('assignments/:id')
  @RequirePermission('CLASS_MANAGE', 'COURSE_LEARN')
  @ApiOperation({
    summary: 'Chi tiết đề bài tự luận, hạn nộp, giới hạn tệp <= 20MB và trạng thái bài nộp',
  })
  getAssignmentDetail(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.assignmentsService.getAssignmentDetail(
      id,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Put('assignments/:id/draft')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Auto-save lưu nháp nội dung bài tự luận & tệp đính kèm (chặn khi đã GRADED)',
  })
  saveDraft(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.assignmentsService.saveDraft(id, body, user);
  }

  @Post('assignments/:id/upload-url')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary:
      'Cấp Presigned Upload URL (TTL 600s) cho tệp đính kèm bài tự luận (<= 20MB, chặn tệp thực thi ATTT Cấp 2)',
  })
  requestUploadUrl(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.assignmentsService.requestUploadUrl(id, body, user);
  }

  @Post('assignments/:id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @Auditable({
    category: 'GRADING',
    action: 'CREATE',
    targetType: 'ASSIGNMENT_SUBMISSION',
    label: 'Nộp bài tự luận chính thức',
  })
  @ApiOperation({
    summary: 'Nộp bài tự luận chính thức (kiểm tra hạn nộp & chặn nộp lại khi đã GRADED)',
  })
  submitAssignment(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.assignmentsService.submitAssignment(
      id,
      body,
      user,
      buildAuditActorFromRequest(req),
    );
  }

  @Get('assignments/:id/submissions')
  @RequirePermission('CLASS_MANAGE')
  @ApiOperation({
    summary:
      'Danh sách bài nộp tự luận của học viên trong phạm vi DataScope (lọc theo DRAFT/SUBMITTED/GRADED/RETURNED)',
  })
  listSubmissions(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.assignmentsService.listSubmissions(
      id,
      query,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('submissions/:id/grade')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('CLASS_MANAGE')
  @Auditable({
    category: 'GRADING',
    action: 'APPROVE',
    targetType: 'ASSIGNMENT_SUBMISSION',
    label: 'Chấm điểm bài tự luận học viên',
  })
  @ApiOperation({
    summary:
      'Chấm điểm & nhận xét bài tự luận (GV chỉ chấm lớp phụ trách, CBQL theo DataScope, ghi Audit Log bất biến)',
  })
  gradeSubmission(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.assignmentsService.gradeSubmission(
      id,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }
}
