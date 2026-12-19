import { Injectable } from '@nestjs/common';
import {
  type ListNotificationsResponseDto,
  type MarkNotificationsReadResponseDto,
  type NotificationCategory,
  type NotificationDto,
  type ParsedListNotificationsQueryDto,
} from '@lms/shared-types';
import { AuthenticatedUserContext } from '../../common/decorators';
import {
  Sprint5StoreService,
  type StoredNotificationRecord,
} from '../../storage/sprint5-store.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly sprint5Store: Sprint5StoreService) {}

  private toDto(rec: StoredNotificationRecord): NotificationDto {
    return {
      id: rec.id,
      recipientId: rec.recipientId,
      category: rec.category,
      type: rec.type,
      title: rec.title,
      body: rec.body,
      actionUrl: rec.actionUrl,
      isRead: rec.isRead,
      readAt: rec.readAt,
      metadata: rec.metadata ?? {},
      createdAt: rec.createdAt,
    };
  }

  public listMyNotifications(
    user: AuthenticatedUserContext,
    query: ParsedListNotificationsQueryDto,
  ): ListNotificationsResponseDto {
    const result = this.sprint5Store.listNotificationsByRecipient(user.userId, {
      category: query.category,
      unreadOnly: query.unreadOnly,
      q: query.q,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });

    return {
      items: result.items.map((item) => this.toDto(item)),
      total: result.total,
      unreadCount: result.unreadCount,
      page: result.page,
      limit: result.limit,
    };
  }

  public async markOneAsRead(
    user: AuthenticatedUserContext,
    notificationId: string,
  ): Promise<MarkNotificationsReadResponseDto> {
    const result = await this.sprint5Store.markNotificationRead(
      notificationId.trim(),
      user.userId,
    );

    return {
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount,
      notification: this.toDto(result.notification),
      readAt: result.readAt,
    };
  }

  public async markAllAsRead(
    user: AuthenticatedUserContext,
    category?: NotificationCategory,
  ): Promise<MarkNotificationsReadResponseDto> {
    const result = await this.sprint5Store.markAllNotificationsRead(
      user.userId,
      category ? { category } : undefined,
    );

    return {
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount,
      notification: null,
      readAt: result.readAt,
    };
  }
}
