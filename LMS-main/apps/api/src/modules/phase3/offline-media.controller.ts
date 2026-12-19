import { Body, Controller, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Auditable, AuthenticatedUserContext, CurrentUser, RequirePermission } from '../../common/decorators';
import { OfflineMediaService } from './offline-media.service';

@ApiTags('Học liệu ngoại tuyến')
@ApiBearerAuth()
@Controller('learning/offline/leases/:leaseId')
export class OfflineMediaController {
  constructor(private readonly media: OfflineMediaService) {}

  @Post('media/:lessonId')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('COURSE_LEARN')
  manifest(@Param('leaseId') leaseId: string, @Param('lessonId') lessonId: string,
    @Body() body: unknown, @CurrentUser() user: AuthenticatedUserContext) {
    return this.media.manifest(leaseId, lessonId, body, user);
  }

  @Post('media/:lessonId/file')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermission('COURSE_LEARN')
  file(@Param('leaseId') leaseId: string, @Param('lessonId') lessonId: string,
    @Body() body: unknown, @CurrentUser() user: AuthenticatedUserContext) {
    return this.media.file(leaseId, lessonId, body, user);
  }

  @Post('progress/:lessonId')
  @HttpCode(200)
  @RequirePermission('COURSE_LEARN')
  @Auditable({ category: 'CLASS', action: 'UPDATE', targetType: 'OFFLINE_LESSON_PROGRESS' })
  progress(@Param('leaseId') leaseId: string, @Param('lessonId') lessonId: string,
    @Body() body: unknown, @CurrentUser() user: AuthenticatedUserContext) {
    return this.media.progress(leaseId, lessonId, body, user);
  }
}
