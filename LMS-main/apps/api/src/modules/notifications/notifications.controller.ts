import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  ListNotificationsQuerySchema,
  NotificationCategorySchema,
  type ParsedListNotificationsQueryDto,
} from '@lms/shared-types';
import {
  AuthenticatedUserContext,
  CurrentUser,
} from '../../common/decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

const MarkAllNotificationsReadBodySchema = z.object({
  category: NotificationCategorySchema.optional(),
});

type MarkAllNotificationsReadBody = z.output<typeof MarkAllNotificationsReadBodySchema>;

@ApiTags('Notifications — Trung tâm Thông báo Sống (/notifications)')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Danh sách thông báo của chính người dùng đang đăng nhập (lọc category, unreadOnly, tìm kiếm tiếng Việt q, phân trang)',
  })
  listMyNotifications(
    @Query(new ZodValidationPipe(ListNotificationsQuerySchema))
    query: ParsedListNotificationsQueryDto,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.notificationsService.listMyNotifications(user, query);
  }

  @Patch('read-all')
  @ApiOperation({
    summary: 'Đánh dấu đã đọc toàn bộ thông báo chưa đọc của người dùng hiện tại',
  })
  markAllRead(
    @Body(new ZodValidationPipe(MarkAllNotificationsReadBodySchema))
    body: MarkAllNotificationsReadBody,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.notificationsService.markAllAsRead(user, body?.category);
  }

  @Patch(':id/read')
  @ApiOperation({
    summary:
      'Đánh dấu đã đọc 1 thông báo của chính mình (trả 404 NOTIFICATION_NOT_FOUND nếu thuộc tài khoản khác — Anti-IDOR)',
  })
  markOneRead(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUserContext,
  ) {
    return this.notificationsService.markOneAsRead(user, id);
  }
}
