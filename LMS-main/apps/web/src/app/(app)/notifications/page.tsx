'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Bell,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORY_LABELS_VN,
  NOTIFICATION_TYPE_LABELS_VN,
  ROLE_LABELS_VN,
  type NotificationCategory,
} from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
import {
  normalizeNotificationActionUrl,
  type NotificationRecord,
  type NotificationTimeGroup,
  useNotificationStore,
} from '@/stores/notification-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type NotificationFilterTab = 'ALL' | 'UNREAD' | NotificationCategory;

const TIME_GROUPS: NotificationTimeGroup[] = ['HÔM NAY', 'TUẦN NÀY', 'TRƯỚC ĐÓ'];

export default function NotificationsPage() {
  const router = useRouter();
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'HV';
  const accessToken = useAuthStore((s) => s.accessToken);

  const items = useNotificationStore((s) => s.items);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const isLoading = useNotificationStore((s) => s.isLoading);
  const isMutating = useNotificationStore((s) => s.isMutating);
  const error = useNotificationStore((s) => s.error);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  const [filter, setFilter] = useState<NotificationFilterTab>('ALL');
  const [query, setQuery] = useState('');

  // Tự động làm mới dữ liệu sống khi truy cập trang /notifications
  useEffect(() => {
    void fetchNotifications({ limit: 100 });
  }, [fetchNotifications, accessToken]);

  const categoryCounts = useMemo(() => {
    const map: Record<NotificationCategory, number> = {
      TRAINING: 0,
      EXAM: 0,
      CERTIFICATE: 0,
      SECURITY: 0,
      SYSTEM: 0,
    };
    for (const item of items) {
      if (item.category in map) {
        map[item.category] += 1;
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'UNREAD' && !item.unread) return false;
      if (
        filter !== 'ALL' &&
        filter !== 'UNREAD' &&
        item.category !== filter
      ) {
        return false;
      }

      if (query.trim()) {
        const typeLabel = NOTIFICATION_TYPE_LABELS_VN[item.type] ?? '';
        const catLabel = NOTIFICATION_CATEGORY_LABELS_VN[item.category] ?? '';
        return (
          matchesSearchVN(item.title, query) ||
          matchesSearchVN(item.body, query) ||
          matchesSearchVN(typeLabel, query) ||
          matchesSearchVN(catLabel, query)
        );
      }
      return true;
    });
  }, [items, filter, query]);

  const activeCategoryForMarkAll: NotificationCategory | undefined =
    filter !== 'ALL' && filter !== 'UNREAD' ? filter : undefined;

  const unreadInCurrentFilter = useMemo(
    () => filteredItems.filter((i) => i.unread).length,
    [filteredItems]
  );

  const handleMarkAllRead = async () => {
    const countToClear = activeCategoryForMarkAll ? unreadInCurrentFilter : unreadCount;
    if (countToClear === 0) return;

    await markAllRead(activeCategoryForMarkAll);
    toast.success(
      activeCategoryForMarkAll
        ? `Đã đánh dấu đã đọc mục ${NOTIFICATION_CATEGORY_LABELS_VN[activeCategoryForMarkAll]}`
        : 'Đã đánh dấu tất cả thông báo là đã đọc'
    );
  };

  const handleNotificationClick = async (item: NotificationRecord) => {
    if (item.unread) {
      await markRead(item.id);
    }
    const targetUrl = normalizeNotificationActionUrl(item.actionUrl || item.actionHref);
    if (targetUrl) {
      router.push(targetUrl);
    }
  };

  const renderCategoryIcon = (item: NotificationRecord) => {
    if (item.type === 'CERT_REVOKED') {
      return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-danger-50 text-danger">
          <AlertTriangle className="h-4 w-4" />
        </div>
      );
    }
    switch (item.category) {
      case 'EXAM':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-accent text-white">
            <ClipboardCheck className="h-4 w-4" />
          </div>
        );
      case 'CERTIFICATE':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-white">
            <Award className="h-4 w-4" />
          </div>
        );
      case 'SECURITY':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-success text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
        );
      case 'TRAINING':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <BookOpen className="h-4 w-4" />
          </div>
        );
      case 'SYSTEM':
      default:
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EEF1F6] text-vbs-muted">
            <Settings className="h-4 w-4" />
          </div>
        );
    }
  };

  const filterTabs: Array<{ key: NotificationFilterTab; label: string; count: number }> = [
    { key: 'ALL', label: 'Tất cả', count: items.length },
    { key: 'UNREAD', label: 'Chưa đọc', count: unreadCount },
    ...NOTIFICATION_CATEGORIES.map((cat) => ({
      key: cat as NotificationFilterTab,
      label: NOTIFICATION_CATEGORY_LABELS_VN[cat],
      count: categoryCounts[cat] ?? 0,
    })),
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            {ROLE_LABELS_VN[activeRole]} › Trung tâm thông báo
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text sm:text-[25px]">
            Trung tâm Thông báo
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {unreadCount > 0
              ? `Bạn hiện có ${formatNumberVN(unreadCount, 0)} thông báo mới chưa đọc về đào tạo, khảo thí và chứng chỉ.`
              : 'Bạn đã xem toàn bộ thông báo mới nhất trên hệ thống E-Learning VBS.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void fetchNotifications({ limit: 100 })}
            className="vbs-btn vbs-btn-secondary text-[13px]"
          >
            <RefreshCw className={cn('h-4 w-4', isLoading ? 'animate-spin' : '')} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            disabled={
              isMutating ||
              (activeCategoryForMarkAll ? unreadInCurrentFilter === 0 : unreadCount === 0)
            }
            onClick={() => void handleMarkAllRead()}
            className="vbs-btn vbs-btn-primary text-[13px]"
          >
            <CheckCheck className="h-4 w-4" />
            <span>
              {activeCategoryForMarkAll
                ? `Đọc tất cả mục này (${formatNumberVN(unreadInCurrentFilter, 0)})`
                : 'Đánh dấu tất cả đã đọc'}
            </span>
          </button>
        </div>
      </header>

      {/* Thanh Lọc theo 5 Danh mục + Tab Chưa đọc + Tìm kiếm tiếng Việt */}
      <section className="vbs-card space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Lọc thông báo theo danh mục"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterTabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                    active
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand hover:text-brand'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 text-[11px] tabular-nums',
                      active
                        ? 'bg-white/25 text-white'
                        : tab.key === 'UNREAD' && tab.count > 0
                          ? 'bg-danger text-white'
                          : 'bg-white text-vbs-muted'
                    )}
                  >
                    {formatNumberVN(tab.count, 0)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[240px] lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tiêu đề, nội dung thông báo..."
              aria-label="Tìm kiếm thông báo tiếng Việt"
              className="vbs-input h-9 pl-9 text-[13px]"
            />
          </div>
        </div>

        {error ? (
          <div className="flex items-center justify-between gap-2 rounded-vbs-sm border border-warning/35 bg-warning-50 px-3 py-2 text-[12px] text-[#8C5A08]">
            <span>
              Đang hiển thị bản lưu gần nhất ({error}). Bạn có thể bấm Làm mới để thử kết nối lại.
            </span>
          </div>
        ) : null}
      </section>

      {/* Danh sách thông báo gom theo nhóm thời gian */}
      {isLoading && items.length === 0 ? (
        <div className="vbs-card divide-y divide-vbs-border p-5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
              <Skeleton className="h-10 w-10 shrink-0 rounded-[10px]" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Không có thông báo nào khớp bộ lọc"
          description="Thử chuyển sang mục 'Tất cả' hoặc xóa từ khóa tìm kiếm để xem toàn bộ lịch sử thông báo của bạn."
          action={
            filter !== 'ALL' || query ? (
              <button
                type="button"
                onClick={() => {
                  setFilter('ALL');
                  setQuery('');
                }}
                className="vbs-btn vbs-btn-secondary text-[13px]"
              >
                Xem tất cả thông báo
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="vbs-card overflow-hidden">
          {TIME_GROUPS.map((groupName) => {
            const groupRecords = filteredItems.filter((i) => i.group === groupName);
            if (groupRecords.length === 0) return null;

            return (
              <div key={groupName} className="border-b border-vbs-border last:border-b-0">
                <div className="flex items-center justify-between border-b border-vbs-border bg-vbs-surface2 px-5 py-2.5 text-[11.5px] font-bold tracking-wider text-vbs-muted">
                  <span>{groupName}</span>
                  <span className="font-semibold text-vbs-faint tabular-nums">
                    {formatNumberVN(groupRecords.length, 0)} thông báo
                  </span>
                </div>

                <div className="divide-y divide-vbs-border">
                  {groupRecords.map((item) => {
                    const targetUrl = item.actionUrl || item.actionHref;
                    return (
                      <article
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleNotificationClick(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleNotificationClick(item);
                          }
                        }}
                        className={cn(
                          'group flex cursor-pointer flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand',
                          item.unread
                            ? 'bg-brand-50/60 hover:bg-brand-50'
                            : 'bg-vbs-surface hover:bg-vbs-surface2'
                        )}
                      >
                        {renderCategoryIcon(item)}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2
                              className={cn(
                                'text-[14px] text-vbs-text group-hover:text-brand',
                                item.unread ? 'font-bold' : 'font-semibold'
                              )}
                            >
                              {item.title}
                            </h2>
                            {item.unread ? <Badge variant="brand">Mới</Badge> : null}
                            <Badge variant="neutral">
                              {NOTIFICATION_CATEGORY_LABELS_VN[item.category]}
                            </Badge>
                          </div>

                          <p className="mt-1 text-[13px] leading-relaxed text-vbs-muted">
                            {item.body}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]">
                            <span
                              className="text-vbs-faint tabular-nums"
                              title={formatDateTimeVN(item.createdAt)}
                            >
                              {item.relativeTime} · {formatDateTimeVN(item.createdAt)}
                            </span>

                            {targetUrl ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-brand group-hover:underline">
                                <span>{item.actionLabel ?? 'Mở liên kết'}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </span>
                            ) : null}

                            {item.unread ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void markRead(item.id);
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-vbs-muted hover:text-brand"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Đánh dấu đã đọc</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-vbs-faint">
                                <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                                <span>Đã xem</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
