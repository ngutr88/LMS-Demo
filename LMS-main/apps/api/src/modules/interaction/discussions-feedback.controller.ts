import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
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
import { InteractionService } from './interaction.service';

@ApiTags('Discussions & Anonymous Feedback Surveys')
@ApiBearerAuth()
@Controller()
export class DiscussionsFeedbackController {
  constructor(private readonly interactionService: InteractionService) {}

  @Get('classes/:classId/discussions')
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE')
  @ApiOperation({
    summary: 'Danh sách chủ đề thảo luận & hỏi đáp lớp học (chặn người ngoài lớp/đơn vị 403)',
  })
  listClassDiscussions(
    @Param('classId') classId: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.interactionService.listClassDiscussions(classId, query, user, scope);
  }

  @Post('classes/:classId/discussions')
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'DISCUSSION_THREAD',
    targetIdParam: 'classId',
    label: 'Đăng câu hỏi / chủ đề thảo luận lớp học',
  })
  @ApiOperation({
    summary: 'Tạo chủ đề thảo luận / câu hỏi mới gắn với lớp học hoặc bài giảng cụ thể',
  })
  createClassDiscussion(
    @Param('classId') classId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.createClassDiscussion(
      classId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('discussions/:threadId/replies')
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE')
  @Auditable({
    category: 'CLASS',
    action: 'CREATE',
    targetType: 'DISCUSSION_REPLY',
    targetIdParam: 'threadId',
    label: 'Phản hồi chủ đề thảo luận lớp học',
  })
  @ApiOperation({
    summary: 'Phản hồi thảo luận (tự động gắn isInstructorAnswer = true cho GV phụ trách lớp / CBQL / AD)',
  })
  replyDiscussion(
    @Param('threadId') threadId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.replyDiscussion(
      threadId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Patch('discussions/:threadId/pin')
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE')
  @Auditable({
    category: 'CLASS',
    action: 'UPDATE',
    targetType: 'DISCUSSION_THREAD_PIN',
    targetIdParam: 'threadId',
    label: 'Ghim / bỏ ghim chủ đề thảo luận lớp học',
  })
  @ApiOperation({
    summary: 'Ghim hoặc bỏ ghim chủ đề thảo luận quan trọng (chỉ GV phụ trách lớp / CBQL / AD)',
  })
  togglePinDiscussion(
    @Param('threadId') threadId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
    @Req() req: Request & { auth?: AuthenticatedUserContext },
  ) {
    return this.interactionService.togglePinDiscussion(
      threadId,
      body,
      user,
      scope,
      buildAuditActorFromRequest(req),
    );
  }

  @Post('discussions/:threadId/like')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE')
  @ApiOperation({
    summary: 'Thích / bỏ thích chủ đề thảo luận (toggle mỗi người 1 lượt)',
  })
  likeDiscussion(
    @Param('threadId') threadId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.interactionService.likeDiscussion(threadId, user, scope);
  }

  @Get('classes/:classId/feedback-survey')
  @RequirePermission('COURSE_LEARN', 'CLASS_MANAGE', 'REPORT_VIEW')
  @ApiOperation({
    summary: 'Tổng hợp khảo sát đánh giá ẩn danh sau đào tạo (0 lộ danh tính learnerId/enrollmentId)',
  })
  getClassFeedbackSummary(
    @Param('classId') classId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.interactionService.getClassFeedbackSummary(classId, user, scope);
  }

  @Post('classes/:classId/feedback-survey')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Học viên gửi phiếu khảo sát ẩn danh sau đào tạo (SHA-256/HMAC một chiều, chặn 409 nếu gửi lần 2)',
  })
  submitClassFeedbackSurvey(
    @Param('classId') classId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.interactionService.submitClassFeedbackSurvey(classId, body, user);
  }
}
