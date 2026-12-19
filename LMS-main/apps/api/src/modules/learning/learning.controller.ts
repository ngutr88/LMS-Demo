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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUserContext,
  CurrentScope,
  CurrentUser,
  RequirePermission,
  ScopeContext,
} from '../../common/decorators';
import { LearningService } from './learning.service';

@ApiTags('Learning, Course Player & Dashboards')
@ApiBearerAuth()
@Controller('learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('dashboard')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Dashboard Học viên: KPIs sống, khóa học gần nhất, bài tự luận & lịch sắp tới',
  })
  getLearnerDashboard(@CurrentUser() user: AuthenticatedUserContext) {
    return this.learningService.getLearnerDashboard(user);
  }

  @Get('ops-dashboard')
  @RequirePermission('CLASS_MANAGE')
  @ApiOperation({
    summary: 'Dashboard Nghiệp vụ Đào tạo (GV / CBQL / AD): KPIs sống lọc theo DataScopeGuard',
  })
  getOpsDashboard(
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.learningService.getOpsDashboard(user, scope);
  }

  @Get('classes/:classId/curriculum')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Cây Chương/Bài học kèm trạng thái mở khóa tuần tự, tiến độ, học liệu HLS/SCORM & bài tự luận',
  })
  getCourseLearningState(
    @Param('classId') classId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.learningService.getCourseLearningState(classId, user, scope);
  }

  @Post('progress/heartbeat')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Ghi nhận nhịp xem Video HLS, hợp nhất watched_intervals & chặn tua nhanh / vượt tốc độ 1.0x',
  })
  recordVideoHeartbeat(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.recordVideoHeartbeat(body, user);
  }

  @Get('scorm/:materialId/cmi')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({ summary: 'Đọc trạng thái CMI để tiếp tục học SCORM theo ghi danh và bài học' })
  getScormCmi(
    @Param('materialId') materialId: string,
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.getScormCmi(materialId, query, user);
  }

  @Put('scorm/:materialIdOrLessonId/cmi')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Lưu trạng thái SCORM 1.2 / SCORM 2004 CMI & tự động hoàn thành bài học khi completed/passed',
  })
  commitScormCmi(
    @Param('materialIdOrLessonId') materialIdOrLessonId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.commitScormCmi(materialIdOrLessonId, body, user);
  }

  @Post('classes/:classId/lessons/:lessonId/complete')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Đánh dấu hoàn thành bài học PDF/Slide (kiểm tra mở khóa tuần tự & chặn bỏ qua Video chống tua)',
  })
  markLessonCompleted(
    @Param('classId') classId: string,
    @Param('lessonId') lessonId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.markLessonCompleted(classId, lessonId, body, user);
  }

  @Get('classes/:classId/lessons/:lessonId/notes')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Danh sách ghi chú học tập của học viên theo lớp và bài giảng',
  })
  listLessonNotes(
    @Param('classId') classId: string,
    @Param('lessonId') lessonId: string,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.listLessonNotes(classId, lessonId, user);
  }

  @Post('notes')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Tạo ghi chú bài giảng gắn mốc thời gian',
  })
  createLessonNote(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.createLessonNote(body, user);
  }

  @Patch('notes/:noteId')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Cập nhật ghi chú bài giảng (chỉ chính chủ học viên mới được sửa)',
  })
  updateLessonNote(
    @Param('noteId') noteId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.updateLessonNote(noteId, body, user);
  }

  @Delete('notes/:noteId')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Xóa ghi chú bài giảng (chỉ chính chủ học viên mới được xóa)',
  })
  deleteLessonNote(
    @Param('noteId') noteId: string,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.learningService.deleteLessonNote(noteId, user);
  }

  @Get('schedule')
  @RequirePermission('COURSE_LEARN')
  @ApiOperation({
    summary: 'Lịch học tập (buổi trực tuyến, tập trung, nhắc thi & hạn nộp bài tự luận)',
  })
  listLearnerSchedule(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUserContext,
    @CurrentScope() scope: ScopeContext,
  ) {
    return this.learningService.listLearnerSchedule(query, user, scope);
  }
}
