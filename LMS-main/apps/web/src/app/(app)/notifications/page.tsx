'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  MessageSquare,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { ROLE_LABELS_VN } from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type NotificationCategory = 'ALL' | 'UNREAD' | 'LEARNING' | 'SECURITY';

interface NotificationRecord {
  id: string;
  group: 'HÔM NAY' | 'TUẦN NÀY';
  category: 'LEARNING' | 'SECURITY';
  title: string;
  description: string;
  relativeTime: string;
  unread: boolean;
  tone: 'accent' | 'success' | 'brand' | 'info';
  actionHref?: string;
  actionLabel?: string;
}

const INITIAL_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: 'ntf-1',
    group: 'HÔM NAY',
    category: 'LEARNING',
    title: 'Nhắc lịch sát hạch: Huấn luyện An toàn vệ sinh lao động Nhóm 2',
    description:
      'Ca thi cuối khóa bắt đầu lúc 09:00 ngày 09/07/2026. Vui lòng hoàn tất tối thiểu 95% thời lượng Video bài giảng trước giờ mở đề.',
    relativeTime: '2 giờ trước',
    unread: true,
    tone: 'accent',
    actionHref: '/learner/dashboard',
    actionLabel: 'Xem tiến độ học tập',
  },
  {
    id: 'ntf-2',
    group: 'HÔM NAY',
    category: 'SECURITY',
    title: 'Xác nhận phiên đăng nhập & Đồng bộ hồ sơ nhân sự HR-TKV',
    description:
      'Hồ sơ đơn vị trực thuộc và phạm vi phân quyền RBAC của bạn đã được đồng bộ thành công theo chuẩn ATTT Cấp độ 2.',
    relativeTime: '4 giờ trước',
    unread: true,
    tone: 'success',
    actionHref: '/profile',
    actionLabel: 'Kiểm tra hồ sơ',
  },
  {
    id: 'ntf-3',
    group: 'HÔM NAY',
    category: 'LEARNING',
    title: 'Đăng ký lớp học QTKD-2026-04 đã được Phòng Đào tạo VBS phê duyệt',
    description:
      'Bạn đã được ghi danh chính thức vào lớp Bồi dưỡng Quản trị Kinh doanh Mỏ khóa IV/2026.',
    relativeTime: '6 giờ trước',
    unread: true,
    tone: 'brand',
  },
  {
    id: 'ntf-4',
    group: 'TUẦN NÀY',
    category: 'LEARNING',
    title: 'Cấp mới Chứng chỉ điện tử VBS-2026-0148',
    description:
      'Chứng chỉ "Văn hóa doanh nghiệp & Chuyển đổi số Tập đoàn TKV" đã được ký xác thực mã QR.',
    relativeTime: '2 ngày trước',
    unread: false,
    tone: 'brand',
  },
  {
    id: 'ntf-5',
    group: 'TUẦN NÀY',
    category: 'LEARNING',
    title: 'Giảng viên ThS. Trần Minh đã phản hồi câu hỏi thảo luận',
    description:
      'Chuyên đề Kỹ thuật thông gió và kiểm soát khí Mê-tan hầm lò — Bài 6/10.',
    relativeTime: '3 ngày trước',
    unread: false,
    tone: 'info',
  },
];

export default function NotificationsPage() {
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'HV';
  const [items, setItems] = useState<NotificationRecord[]>(INITIAL_NOTIFICATIONS);
  const [filter, setFilter] = useState<NotificationCategory>('ALL');
  const [query, setQuery] = useState('');

  const unreadCount = useMemo(() => items.filter((n) => n.unread).length, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'UNREAD' && !item.unread) return false;
      if (filter === 'LEARNING' && item.category !== 'LEARNING') return false;
      if (filter === 'SECURITY' && item.category !== 'SECURITY') return false;
      if (
        query.trim() &&
        !matchesSearchVN(item.title, query) &&
        !matchesSearchVN(item.description, query)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filter, query]);

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((item) => ({ ...item, unread: false })));
    toast.success('Đã đánh dấu tất cả thông báo là đã đọc');
  };

  const handleToggleRead = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, unread: !item.unread } : item))
    );
  };

  const renderToneIcon = (tone: NotificationRecord['tone']) => {
    switch (tone) {
      case 'accent':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-accent text-white">
            <Clock className="h-4 w-4" />
          </div>
        );
      case 'success':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-success text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
        );
      case 'info':
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <MessageSquare className="h-4 w-4" />
          </div>
        );
      default:
        return (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
            <Award className="h-4 w-4" />
          </div>
        );
    }
  };

  const groups: Array<'HÔM NAY' | 'TUẦN NÀY'> = ['HÔM NAY', 'TUẦN NÀY'];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            {ROLE_LABELS_VN[activeRole]} › Trung tâm thông báo
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Trung tâm thông báo
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            {unreadCount > 0
              ? `Bạn hiện có ${unreadCount} thông báo mới chưa đọc.`
              : 'Bạn đã xem toàn bộ thông báo mới nhất.'}
          </p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={handleMarkAllRead}
          className="vbs-btn vbs-btn-secondary text-[13px]"
        >
          <CheckCheck className="h-4 w-4" />
          <span>Đánh dấu tất cả đã đọc</span>
        </button>
      </div>

      {/* Bộ lọc & Tìm kiếm tiếng Việt */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'ALL', label: `Tất cả (${items.length})` },
              { key: 'UNREAD', label: `Chưa đọc (${unreadCount})` },
              { key: 'LEARNING', label: 'Đào tạo & Khảo thí' },
              { key: 'SECURITY', label: 'Hệ thống & ATTT' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                filter === tab.key
                  ? 'border-brand bg-brand text-white'
                  : 'border-vbs-borderStrong bg-vbs-surface text-vbs-muted hover:border-brand hover:text-brand'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lọc thông báo tiếng Việt..."
            aria-label="Tìm kiếm thông báo"
            className="vbs-input h-9 pl-9 text-[13px]"
          />
        </div>
      </div>

      {/* Danh sách thông báo gom theo nhóm thời gian */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Không có thông báo nào khớp bộ lọc"
          description="Thử chuyển sang nhóm 'Tất cả' hoặc xóa từ khóa tìm kiếm để xem toàn bộ lịch sử thông báo."
          action={
            <button
              type="button"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              Xem tất cả thông báo
            </button>
          }
        />
      ) : (
        <div className="vbs-card overflow-hidden">
          {groups.map((groupName) => {
            const groupRecords = filteredItems.filter((i) => i.group === groupName);
            if (groupRecords.length === 0) return null;

            return (
              <div key={groupName} className="border-b border-vbs-border last:border-b-0">
                <div className="border-b border-vbs-border bg-vbs-surface2 px-5 py-2.5 text-[11.5px] font-bold tracking-wider text-vbs-muted">
                  {groupName}
                </div>
                <div className="divide-y divide-vbs-border">
                  {groupRecords.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        'flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-start',
                        item.unread ? 'bg-brand-50/55' : 'bg-vbs-surface hover:bg-vbs-surface2'
                      )}
                    >
                      {renderToneIcon(item.tone)}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[14px] font-bold text-vbs-text">{item.title}</h2>
                          {item.unread ? <Badge variant="brand">Mới</Badge> : null}
                        </div>
                        <p className="mt-1 text-[13px] leading-relaxed text-vbs-muted">
                          {item.description}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px]">
                          <span className="text-vbs-faint">{item.relativeTime}</span>
                          {item.actionHref && item.actionLabel ? (
                            <Link
                              href={item.actionHref}
                              className="font-semibold text-brand hover:underline"
                            >
                              {item.actionLabel} →
                            </Link>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => handleToggleRead(item.id)}
                            className="inline-flex items-center gap-1 font-medium text-vbs-muted hover:text-brand"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {item.unread ? 'Đánh dấu đã đọc' : 'Đánh dấu chưa đọc'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
