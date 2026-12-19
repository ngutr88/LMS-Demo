'use client';

import { create } from 'zustand';
import { apiClient } from '@lms/api-client';
import {
  type ListNotificationsQueryDto,
  type NotificationCategory,
  type NotificationDto,
  type NotificationType,
} from '@lms/shared-types';
import { formatDateTimeVN, formatTimeVN } from '@lms/design-tokens';
import { useAuthStore } from './auth-store';

export type NotificationTimeGroup = 'HÔM NAY' | 'TUẦN NÀY' | 'TRƯỚC ĐÓ';
export type NotificationTone = 'accent' | 'success' | 'brand' | 'info' | 'danger';

export interface NotificationRecord {
  id: string;
  group: NotificationTimeGroup;
  category: NotificationCategory;
  type: NotificationType;
  title: string;
  description: string;
  body: string;
  relativeTime: string;
  createdAt: string;
  readAt: string | null;
  unread: boolean;
  isRead: boolean;
  tone: NotificationTone;
  actionUrl: string | null;
  actionHref?: string;
  actionLabel?: string;
}

const FALLBACK_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: 'ntf-fallback-1',
    group: 'HÔM NAY',
    category: 'EXAM',
    type: 'EXAM_REMINDER',
    title: 'Nhắc lịch sát hạch: Huấn luyện An toàn vệ sinh lao động Nhóm 3',
    description:
      'Ca thi cuối khóa bắt đầu lúc 09:00. Vui lòng hoàn tất tối thiểu 95% thời lượng Video bài giảng trước giờ mở đề.',
    body: 'Ca thi cuối khóa bắt đầu lúc 09:00. Vui lòng hoàn tất tối thiểu 95% thời lượng Video bài giảng trước giờ mở đề.',
    relativeTime: '2 giờ trước',
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    readAt: null,
    unread: true,
    isRead: false,
    tone: 'accent',
    actionUrl: '/learner/schedule',
    actionHref: '/learner/schedule',
    actionLabel: 'Xem lịch ca thi',
  },
  {
    id: 'ntf-fallback-2',
    group: 'HÔM NAY',
    category: 'CERTIFICATE',
    type: 'CERT_ISSUED',
    title: 'Cấp mới Chứng chỉ điện tử VBS-2026-0001',
    description:
      'Chứng chỉ hoàn thành khóa học của bạn đã được CBQL Đào tạo phê duyệt và đóng dấu xác thực QR nội bộ.',
    body: 'Chứng chỉ hoàn thành khóa học của bạn đã được CBQL Đào tạo phê duyệt và đóng dấu xác thực QR nội bộ.',
    relativeTime: '4 giờ trước',
    createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    readAt: null,
    unread: true,
    isRead: false,
    tone: 'brand',
    actionUrl: '/learner/certificates',
    actionHref: '/learner/certificates',
    actionLabel: 'Xem & tải chứng chỉ PDF',
  },
  {
    id: 'ntf-fallback-3',
    group: 'TUẦN NÀY',
    category: 'TRAINING',
    type: 'ENROLLMENT_APPROVED',
    title: 'Đăng ký lớp học QTKD-2026-04 đã được Phòng Đào tạo VBS phê duyệt',
    description:
      'Bạn đã được ghi danh chính thức vào lớp Bồi dưỡng Quản trị Kinh doanh Mỏ khóa IV/2026.',
    body: 'Bạn đã được ghi danh chính thức vào lớp Bồi dưỡng Quản trị Kinh doanh Mỏ khóa IV/2026.',
    relativeTime: '2 ngày trước',
    createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
    readAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    unread: false,
    isRead: true,
    tone: 'info',
    actionUrl: '/learner/courses',
    actionHref: '/learner/courses',
    actionLabel: 'Mở khóa học của tôi',
  },
  {
    id: 'ntf-fallback-4',
    group: 'TUẦN NÀY',
    category: 'SECURITY',
    type: 'SECURITY_ALERT',
    title: 'Xác nhận phiên đăng nhập & Đồng bộ hồ sơ nhân sự HR-TKV',
    description:
      'Hồ sơ đơn vị trực thuộc và phạm vi phân quyền RBAC của bạn đã được đồng bộ thành công theo chuẩn ATTT Cấp độ 2.',
    body: 'Hồ sơ đơn vị trực thuộc và phạm vi phân quyền RBAC của bạn đã được đồng bộ thành công theo chuẩn ATTT Cấp độ 2.',
    relativeTime: '3 ngày trước',
    createdAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    readAt: new Date(Date.now() - 60 * 3600 * 1000).toISOString(),
    unread: false,
    isRead: true,
    tone: 'success',
    actionUrl: '/profile',
    actionHref: '/profile',
    actionLabel: 'Kiểm tra hồ sơ',
  },
];

function computeRelativeTimeVN(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'Gần đây';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước (${formatTimeVN(isoDate)})`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return `${diffDays} ngày trước`;
  return formatDateTimeVN(isoDate);
}

function computeTimeGroup(isoDate: string): NotificationTimeGroup {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'HÔM NAY';
  const now = new Date();
  const itemDate = new Date(ts);
  const isSameDay =
    now.getFullYear() === itemDate.getFullYear() &&
    now.getMonth() === itemDate.getMonth() &&
    now.getDate() === itemDate.getDate();
  if (isSameDay || Date.now() - ts < 24 * 3600 * 1000) {
    return 'HÔM NAY';
  }
  if (Date.now() - ts <= 7 * 24 * 3600 * 1000) {
    return 'TUẦN NÀY';
  }
  return 'TRƯỚC ĐÓ';
}

function resolveNotificationTone(
  category: NotificationCategory,
  type: NotificationType
): NotificationTone {
  if (type === 'CERT_REVOKED' || type === 'SECURITY_ALERT') {
    return type === 'CERT_REVOKED' ? 'danger' : 'success';
  }
  switch (category) {
    case 'EXAM':
      return 'accent';
    case 'CERTIFICATE':
      return 'brand';
    case 'SECURITY':
      return 'success';
    case 'TRAINING':
      return 'info';
    case 'SYSTEM':
    default:
      return 'brand';
  }
}

function resolveDefaultActionLabel(
  category: NotificationCategory,
  type: NotificationType,
  actionUrl: string | null
): string | undefined {
  if (!actionUrl) return undefined;
  if (type === 'CERT_ISSUED' || type === 'CERT_REVOKED' || category === 'CERTIFICATE') {
    return 'Xem hồ sơ chứng chỉ';
  }
  if (type === 'EXAM_REMINDER') return 'Mở lịch & phòng thi';
  if (type === 'ASSIGNMENT_GRADED') return 'Xem kết quả chấm bài';
  if (type === 'ENROLLMENT_APPROVED' || category === 'TRAINING') return 'Đi tới lớp học';
  if (category === 'SECURITY') return 'Kiểm tra bảo mật tài khoản';
  return 'Xem chi tiết';
}

export function normalizeNotificationActionUrl(
  rawUrl: string | null | undefined
): string | null {
  if (!rawUrl) return null;
  let path = rawUrl.trim();
  if (!path) return null;

  // Nếu là URL đầy đủ có giao thức thì trích xuất pathname + query + hash nội bộ
  if (path.includes('://')) {
    try {
      const parsed = new URL(path);
      path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      // Giữ nguyên nếu không parse được
    }
  }

  if (!path.startsWith('/')) {
    path = `/${path}`;
  }

  // Giữ nguyên các route chuẩn đã khớp App Router Next.js
  if (
    path.startsWith('/learner/') ||
    path.startsWith('/admin/') ||
    path.startsWith('/executive/') ||
    path.startsWith('/verify/') ||
    path === '/profile' ||
    path.startsWith('/profile?') ||
    path === '/notifications' ||
    path.startsWith('/notifications?')
  ) {
    return path;
  }

  // Chuẩn hóa các route rút gọn từ dữ liệu seed & Backend Sprint 5
  if (path === '/certificates' || path === '/certificates/') {
    return '/learner/certificates';
  }
  if (path.startsWith('/certificates?')) {
    return `/learner/certificates${path.slice('/certificates'.length)}`;
  }

  if (
    path === '/assignments' ||
    path.startsWith('/assignments/') ||
    path.startsWith('/assignments?')
  ) {
    return `/learner${path}`;
  }

  if (path === '/exams' || path.startsWith('/exams/') || path.startsWith('/exams?')) {
    return `/learner${path}`;
  }

  if (
    path === '/my-classes' ||
    path.startsWith('/my-classes/') ||
    path.startsWith('/my-classes?')
  ) {
    return '/learner/courses';
  }

  if (
    path === '/ops/completion' ||
    path.startsWith('/ops/completion/') ||
    path.startsWith('/ops/completion?')
  ) {
    return path.replace(/^\/ops\/completion(?=\/|\?|$)/, '/ops/completion-reviews');
  }

  if (path.startsWith('/xac-thuc/') || path.startsWith('/tra-cuu/')) {
    return path.replace(/^\/(xac-thuc|tra-cuu)\//, '/verify/');
  }

  return path;
}

export function mapNotificationDtoToRecord(dto: NotificationDto): NotificationRecord {
  const unread = !dto.isRead;
  const actionUrl = normalizeNotificationActionUrl(dto.actionUrl);
  return {
    id: dto.id,
    group: computeTimeGroup(dto.createdAt),
    category: dto.category,
    type: dto.type,
    title: dto.title,
    description: dto.body,
    body: dto.body,
    relativeTime: computeRelativeTimeVN(dto.createdAt),
    createdAt: dto.createdAt,
    readAt: dto.readAt,
    unread,
    isRead: dto.isRead,
    tone: resolveNotificationTone(dto.category, dto.type),
    actionUrl,
    actionHref: actionUrl ?? undefined,
    actionLabel: resolveDefaultActionLabel(dto.category, dto.type, actionUrl),
  };
}

function countUnread(list: NotificationRecord[]): number {
  return list.reduce((acc, item) => (item.unread ? acc + 1 : acc), 0);
}

export interface NotificationState {
  items: NotificationRecord[];
  unreadCount: number;
  total: number;
  isLoading: boolean;
  isMutating: boolean;
  isLiveSynced: boolean;
  error: string | null;

  fetchNotifications: (params?: ListNotificationsQueryDto) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: (category?: NotificationCategory) => Promise<void>;
  toggleRead: (id: string) => void;
  setItems: (items: NotificationRecord[]) => void;
  resetToFallback: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: FALLBACK_NOTIFICATIONS,
  unreadCount: countUnread(FALLBACK_NOTIFICATIONS),
  total: FALLBACK_NOTIFICATIONS.length,
  isLoading: false,
  isMutating: false,
  isLiveSynced: false,
  error: null,

  fetchNotifications: async (params) => {
    const authState = useAuthStore.getState();
    // Fallback mượt nếu chưa đăng nhập
    if (!authState.accessToken) {
      set((state) => ({
        items: state.isLiveSynced ? FALLBACK_NOTIFICATIONS : state.items,
        unreadCount: countUnread(state.isLiveSynced ? FALLBACK_NOTIFICATIONS : state.items),
        total: (state.isLiveSynced ? FALLBACK_NOTIFICATIONS : state.items).length,
        isLoading: false,
        isLiveSynced: false,
        error: null,
      }));
      return;
    }

    set({ isLoading: true, error: null });
    try {
      const res = await apiClient.listNotifications({
        limit: 100,
        ...params,
      });
      const payload = res.data;
      const mapped = (payload?.items ?? []).map(mapNotificationDtoToRecord);
      const computedUnread =
        typeof payload?.unreadCount === 'number'
          ? payload.unreadCount
          : countUnread(mapped);

      set({
        items: mapped,
        unreadCount: computedUnread,
        total: payload?.total ?? mapped.length,
        isLoading: false,
        isLiveSynced: true,
        error: null,
      });
    } catch (err) {
      // Nếu mất mạng hoặc phiên chưa sẵn sàng, giữ nguyên dữ liệu hiện có thay vì làm gãy giao diện
      set((state) => ({
        isLoading: false,
        error:
          err instanceof Error
            ? err.message
            : 'Không thể đồng bộ thông báo từ máy chủ.',
        unreadCount: countUnread(state.items),
      }));
    }
  },

  markRead: async (id) => {
    const target = get().items.find((i) => i.id === id);
    if (!target || !target.unread) return;

    const nowIso = new Date().toISOString();
    // Cập nhật tức thời (Optimistic UI) để chuông Topbar giảm ngay lập tức
    set((state) => {
      const nextItems = state.items.map((item) =>
        item.id === id
          ? { ...item, unread: false, isRead: true, readAt: nowIso }
          : item
      );
      return {
        items: nextItems,
        unreadCount: countUnread(nextItems),
      };
    });

    const { accessToken } = useAuthStore.getState();
    if (!accessToken || id.startsWith('ntf-fallback-')) {
      return;
    }

    try {
      const res = await apiClient.markNotificationRead(id);
      const updatedDto = res.data?.notification;
      set((state) => {
        const nextItems = updatedDto
          ? state.items.map((item) =>
              item.id === id ? mapNotificationDtoToRecord(updatedDto) : item
            )
          : state.items;
        return {
          items: nextItems,
          unreadCount:
            typeof res.data?.unreadCount === 'number'
              ? res.data.unreadCount
              : countUnread(nextItems),
        };
      });
    } catch {
      // Giữ trạng thái đã đọc cục bộ mượt mà nếu mạng gián đoạn tạm thời
    }
  },

  markAllRead: async (category) => {
    const nowIso = new Date().toISOString();
    set((state) => {
      const nextItems = state.items.map((item) => {
        if (category && item.category !== category) return item;
        return item.unread
          ? { ...item, unread: false, isRead: true, readAt: nowIso }
          : item;
      });
      return {
        items: nextItems,
        unreadCount: countUnread(nextItems),
        isMutating: true,
      };
    });

    const { accessToken } = useAuthStore.getState();
    if (!accessToken) {
      set({ isMutating: false });
      return;
    }

    try {
      const res = await apiClient.markAllNotificationsRead(
        category ? { category } : undefined
      );
      set((state) => ({
        isMutating: false,
        unreadCount:
          typeof res.data?.unreadCount === 'number'
            ? res.data.unreadCount
            : countUnread(state.items),
      }));
    } catch {
      set({ isMutating: false });
    }
  },

  toggleRead: (id) => {
    const target = get().items.find((i) => i.id === id);
    if (!target) return;
    if (target.unread) {
      void get().markRead(id);
      return;
    }
    // Hỗ trợ bật lại trạng thái chưa đọc trên giao diện cục bộ
    set((state) => {
      const nextItems = state.items.map((item) =>
        item.id === id
          ? { ...item, unread: true, isRead: false, readAt: null }
          : item
      );
      return {
        items: nextItems,
        unreadCount: countUnread(nextItems),
      };
    });
  },

  setItems: (items) =>
    set({
      items,
      unreadCount: countUnread(items),
      total: items.length,
    }),

  resetToFallback: () =>
    set({
      items: FALLBACK_NOTIFICATIONS,
      unreadCount: countUnread(FALLBACK_NOTIFICATIONS),
      total: FALLBACK_NOTIFICATIONS.length,
      isLoading: false,
      isMutating: false,
      isLiveSynced: false,
      error: null,
    }),
}));

// Tự động đồng bộ sống thông báo cho chuông Topbar (#bellBtn) ngay khi phiên đăng nhập thay đổi
if (typeof window !== 'undefined') {
  let lastSyncedKey: string | null = null;

  const syncWithAuthSession = () => {
    const { accessToken, user, isHydrated, isInitializing } = useAuthStore.getState();
    if (!isHydrated || isInitializing) return;

    if (!accessToken || !user) {
      if (lastSyncedKey !== null) {
        lastSyncedKey = null;
        useNotificationStore.getState().resetToFallback();
      }
      return;
    }

    const nextKey = `${user.id}:${accessToken.slice(-12)}`;
    if (nextKey !== lastSyncedKey) {
      lastSyncedKey = nextKey;
      void useNotificationStore.getState().fetchNotifications({ limit: 100 });
    }
  };

  useAuthStore.subscribe(syncWithAuthSession);
  window.setTimeout(syncWithAuthSession, 0);
}
