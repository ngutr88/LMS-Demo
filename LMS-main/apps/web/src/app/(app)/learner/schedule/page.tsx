'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  List,
  MapPin,
  RefreshCw,
  Search,
  User,
  Video,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  SCHEDULE_EVENT_TYPES,
  SCHEDULE_EVENT_TYPE_LABELS_VN,
  type ScheduleEventDto,
  type ScheduleEventType,
} from '@lms/shared-types';
import { calendarDateKeyVN, formatDateVN, formatTimeVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type ViewMode = 'month' | 'week' | 'list';

const WEEKDAYS_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

const EVENT_STYLE: Record<
  ScheduleEventType,
  {
    badgeVariant: BadgeVariant;
    dotClass: string;
    pillClass: string;
    borderClass: string;
  }
> = {
  ONLINE_LIVE: {
    badgeVariant: 'brand',
    dotClass: 'bg-brand',
    pillClass: 'bg-brand-50 text-brand border-brand/20 hover:bg-brand/15',
    borderClass: 'border-l-brand',
  },
  OFFLINE_CLASS: {
    badgeVariant: 'success',
    dotClass: 'bg-success',
    pillClass: 'bg-success-50 text-success border-success/25 hover:bg-success/15',
    borderClass: 'border-l-success',
  },
  EXAM_REMINDER: {
    badgeVariant: 'warning',
    dotClass: 'bg-accent',
    pillClass: 'bg-warning-50 text-[#A87114] border-warning/30 hover:bg-warning/20',
    borderClass: 'border-l-accent',
  },
  ASSIGNMENT_DEADLINE: {
    badgeVariant: 'danger',
    dotClass: 'bg-danger',
    pillClass: 'bg-danger-50 text-danger border-danger/25 hover:bg-danger/15',
    borderClass: 'border-l-danger',
  },
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayOnCalendar(): Date {
  return new Date(`${calendarDateKeyVN(new Date())}T12:00:00`);
}

function getMondayOfWeek(ref: Date): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function resolveEventAction(event: ScheduleEventDto): { href: string; label: string } | null {
  if (event.assignmentId) {
    return {
      href: `/learner/assignments/${encodeURIComponent(event.assignmentId)}`,
      label: 'Mở bài tự luận',
    };
  }
  if (event.courseId && event.classId) {
    return {
      href: `/learner/courses/${encodeURIComponent(event.courseId)}/learn?classId=${encodeURIComponent(event.classId)}`,
      label: 'Vào học ngay',
    };
  }
  if (event.courseId) {
    return {
      href: `/learner/courses/${encodeURIComponent(event.courseId)}`,
      label: 'Xem khóa học',
    };
  }
  if (event.actionUrl && event.actionUrl.startsWith('/')) {
    return {
      href: event.actionUrl,
      label: 'Mở chi tiết',
    };
  }
  return null;
}

function LearnerScheduleContent() {
  const todayKey = calendarDateKeyVN(new Date());

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedType, setSelectedType] = useState<ScheduleEventType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [anchorDate, setAnchorDate] = useState<Date>(todayOnCalendar);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [activeEvent, setActiveEvent] = useState<ScheduleEventDto | null>(null);

  const scheduleQuery = useQuery({
    queryKey: ['learner', 'schedule', selectedType],
    queryFn: () =>
      apiClient.listLearnerSchedule(
        selectedType === 'ALL' ? undefined : { eventType: selectedType }
      ),
  });

  const allEvents = scheduleQuery.data?.data ?? [];

  const filteredEvents = useMemo(() => {
    return allEvents
      .filter((ev) => {
        if (selectedType !== 'ALL' && ev.eventType !== selectedType) return false;
        if (!searchQuery.trim()) return true;
        const haystack = [
          ev.title,
          ev.description,
          ev.className,
          ev.classCode,
          ev.courseTitle,
          ev.roomLocation,
          ev.instructorName,
        ]
          .filter(Boolean)
          .join(' ');
        return matchesSearchVN(haystack, searchQuery);
      })
      .sort((a, b) => (Date.parse(a.startAt) || 0) - (Date.parse(b.startAt) || 0));
  }, [allEvents, selectedType, searchQuery]);

  const eventsByDateKey = useMemo(() => {
    const map = new Map<string, ScheduleEventDto[]>();
    for (const ev of filteredEvents) {
      const key = calendarDateKeyVN(ev.startAt);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [filteredEvents]);

  // Lưới lịch tháng (luôn đủ 35 hoặc 42 ô bắt đầu từ Thứ 2)
  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startDate = getMondayOfWeek(firstOfMonth);
    const cells: { date: Date; key: string; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      cells.push({
        date: d,
        key: toDateKey(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [anchorDate]);

  // 7 ngày của tuần hiện tại
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      return {
        date: d,
        key: toDateKey(d),
        label: WEEKDAYS_VN[i],
      };
    });
  }, [anchorDate]);

  const stepMonth = (delta: number) => {
    setAnchorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const stepWeek = (delta: number) => {
    setAnchorDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + delta * 7)
    );
  };

  const resetToToday = () => {
    const now = todayOnCalendar();
    setAnchorDate(now);
    setSelectedDateKey(toDateKey(now));
  };

  const upcomingOrSelectedEvents = useMemo(() => {
    if (selectedDateKey) {
      return eventsByDateKey.get(selectedDateKey) ?? [];
    }
    const nowTs = Date.now();
    return filteredEvents.filter((ev) => Date.parse(ev.endAt ?? ev.startAt) >= nowTs).slice(0, 8);
  }, [selectedDateKey, eventsByDateKey, filteredEvents]);

  const handleCopyMeetingUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Đã sao chép đường dẫn phòng học trực tuyến');
    } catch {
      toast.info('Đường dẫn phòng học', url);
    }
  };

  const monthLabel = `Tháng ${anchorDate.getMonth() + 1}/${anchorDate.getFullYear()}`;
  const weekRangeLabel = `Tuần ${formatDateVN(weekDays[0].key)} – ${formatDateVN(weekDays[6].key)}`;
  const activeEventAction = activeEvent ? resolveEventAction(activeEvent) : null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Header & Chuyển đổi 3 chế độ Tháng / Tuần / Danh sách */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">Không gian Học viên › Lịch học &amp; thi</div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-[23px] font-bold tracking-tight text-vbs-text">
              Lịch học &amp; thi
            </h1>
            {viewMode !== 'list' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (viewMode === 'month' ? stepMonth(-1) : stepWeek(-1))}
                  aria-label={viewMode === 'month' ? 'Tháng trước' : 'Tuần trước'}
                  className="rounded-lg border border-vbs-border bg-vbs-surface p-1.5 text-vbs-text hover:bg-vbs-surface2"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="vbs-tabular min-w-[140px] text-center text-[13.5px] font-bold text-brand">
                  {viewMode === 'month' ? monthLabel : weekRangeLabel}
                </span>
                <button
                  type="button"
                  onClick={() => (viewMode === 'month' ? stepMonth(1) : stepWeek(1))}
                  aria-label={viewMode === 'month' ? 'Tháng sau' : 'Tuần sau'}
                  className="rounded-lg border border-vbs-border bg-vbs-surface p-1.5 text-vbs-text hover:bg-vbs-surface2"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={resetToToday}
                  className="vbs-btn vbs-btn-secondary ml-1 px-2.5 py-1 text-[12px]"
                >
                  Hôm nay
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* 3 chế độ xem */}
        <div
          role="tablist"
          aria-label="Chế độ xem lịch"
          className="inline-flex rounded-[10px] border border-vbs-border bg-vbs-surface p-1"
        >
          {(
            [
              { id: 'month', label: 'Tháng', icon: CalendarIcon },
              { id: 'week', label: 'Tuần', icon: Clock },
              { id: 'list', label: 'Danh sách', icon: List },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(mode.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                  active
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-vbs-muted hover:bg-vbs-surface2 hover:text-vbs-text'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bộ lọc loại sự kiện & Ô tìm kiếm tiếng Việt */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc loại sự kiện">
          <button
            type="button"
            onClick={() => setSelectedType('ALL')}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
              selectedType === 'ALL'
                ? 'border-brand bg-brand text-white'
                : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-vbs-text'
            )}
          >
            Tất cả sự kiện
          </button>

          {SCHEDULE_EVENT_TYPES.map((type) => {
            const active = selectedType === type;
            const style = EVENT_STYLE[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors',
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-vbs-text'
                )}
              >
                <span
                  className={cn('h-2 w-2 rounded-full', active ? 'bg-white' : style.dotClass)}
                />
                {SCHEDULE_EVENT_TYPE_LABELS_VN[type]}
              </button>
            );
          })}
        </div>

        <label className="relative flex w-full items-center sm:w-72">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-vbs-faint" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm lớp học, ca thi, phòng học..."
            className="w-full rounded-[9px] border border-vbs-border bg-vbs-surface py-2 pl-9 pr-3 text-[13px] text-vbs-text placeholder:text-vbs-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </label>
      </div>

      {/* Trạng thái tải / lỗi */}
      {scheduleQuery.isError ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-danger" />}
          title="Không thể tải Lịch học & thi"
          description={
            isLmsApiError(scheduleQuery.error)
              ? scheduleQuery.error.message
              : 'Đã xảy ra lỗi kết nối khi tải lịch học.'
          }
          action={
            <button
              type="button"
              onClick={() => void scheduleQuery.refetch()}
              className="vbs-btn vbs-btn-primary"
            >
              <RefreshCw className="h-4 w-4" />
              Thử lại
            </button>
          }
        />
      ) : scheduleQuery.isLoading ? (
        <Skeleton className="h-[460px] w-full rounded-[12px]" />
      ) : (
        <>
          {/* 1. CHẾ ĐỘ LỊCH THÁNG */}
          {viewMode === 'month' ? (
            <section className="vbs-card overflow-hidden" aria-label="Lịch theo tháng">
              <div className="grid grid-cols-7 border-b border-vbs-border bg-vbs-surface2 text-center text-[12px] font-bold uppercase tracking-wider text-vbs-muted">
                {WEEKDAYS_VN.map((day) => (
                  <div key={day} className="py-2.5">
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-vbs-border">
                {monthCells.map((cell) => {
                  const dayEvents = eventsByDateKey.get(cell.key) ?? [];
                  const isToday = cell.key === todayKey;
                  const isSelected = cell.key === selectedDateKey;

                  return (
                    <div
                      key={cell.key}
                      onClick={() =>
                        setSelectedDateKey((prev) => (prev === cell.key ? null : cell.key))
                      }
                      className={cn(
                        'min-h-[104px] cursor-pointer p-2 transition-colors',
                        cell.inCurrentMonth ? 'bg-vbs-surface' : 'bg-vbs-surface2/60 text-vbs-faint',
                        isSelected && 'bg-brand-50/45 ring-1 ring-inset ring-brand/40'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            'vbs-tabular flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold',
                            isToday
                              ? 'bg-brand text-white'
                              : cell.inCurrentMonth
                                ? 'text-vbs-text'
                                : 'text-vbs-faint'
                          )}
                        >
                          {cell.date.getDate()}
                        </span>
                        {dayEvents.length > 0 ? (
                          <span className="vbs-tabular text-[10.5px] font-semibold text-vbs-muted">
                            {dayEvents.length}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const style = EVENT_STYLE[ev.eventType];
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveEvent(ev);
                              }}
                              title={`${formatTimeVN(ev.startAt)} · ${ev.title}`}
                              className={cn(
                                'block w-full truncate rounded-[6px] border px-1.5 py-0.5 text-left text-[11px] font-semibold transition-colors',
                                style.pillClass
                              )}
                            >
                              <span className="vbs-tabular mr-1">{formatTimeVN(ev.startAt)}</span>
                              {ev.title}
                            </button>
                          );
                        })}
                        {dayEvents.length > 3 ? (
                          <div className="px-1 text-[10.5px] font-semibold text-brand">
                            +{dayEvents.length - 3} sự kiện khác
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* 2. CHẾ ĐỘ LỊCH TUẦN */}
          {viewMode === 'week' ? (
            <section className="vbs-card overflow-hidden" aria-label="Lịch theo tuần">
              <div className="grid grid-cols-1 divide-y divide-vbs-border md:grid-cols-7 md:divide-x md:divide-y-0">
                {weekDays.map((wd) => {
                  const dayEvents = eventsByDateKey.get(wd.key) ?? [];
                  const isToday = wd.key === todayKey;

                  return (
                    <div key={wd.key} className="flex min-h-[280px] flex-col">
                      <div
                        className={cn(
                          'border-b border-vbs-border px-3 py-2.5 text-center',
                          isToday ? 'bg-brand-50' : 'bg-vbs-surface2'
                        )}
                      >
                        <div className="text-[11.5px] font-semibold text-vbs-muted">{wd.label}</div>
                        <div
                          className={cn(
                            'vbs-tabular mt-0.5 text-[14px] font-bold',
                            isToday ? 'text-brand' : 'text-vbs-text'
                          )}
                        >
                          {formatDateVN(wd.key)}
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 p-2.5">
                        {dayEvents.length === 0 ? (
                          <div className="py-6 text-center text-[11.5px] text-vbs-faint">
                            Không có lịch
                          </div>
                        ) : (
                          dayEvents.map((ev) => {
                            const style = EVENT_STYLE[ev.eventType];
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setActiveEvent(ev)}
                                className={cn(
                                  'w-full rounded-[9px] border border-vbs-border border-l-4 bg-vbs-surface p-2.5 text-left shadow-sm transition-colors hover:bg-vbs-surface2',
                                  style.borderClass
                                )}
                              >
                                <div className="vbs-tabular text-[11px] font-bold text-brand">
                                  {formatTimeVN(ev.startAt)}
                                  {ev.endAt ? ` – ${formatTimeVN(ev.endAt)}` : ''}
                                </div>
                                <div className="mt-0.5 line-clamp-2 text-[12.5px] font-bold text-vbs-text">
                                  {ev.title}
                                </div>
                                {ev.roomLocation ? (
                                  <div className="mt-1 truncate text-[11px] text-vbs-muted">
                                    {ev.roomLocation}
                                  </div>
                                ) : ev.meetingUrl ? (
                                  <div className="mt-1 text-[11px] font-medium text-brand">
                                    Trực tuyến
                                  </div>
                                ) : null}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* 3. CHẾ ĐỘ DANH SÁCH ĐẦY ĐỦ */}
          {viewMode === 'list' ? (
            <section className="vbs-card p-5" aria-label="Danh sách lịch học và thi">
              {filteredEvents.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon className="h-5 w-5" />}
                  title="Không tìm thấy sự kiện lịch học nào"
                  description="Thử xóa bộ lọc loại sự kiện hoặc nhập từ khóa tìm kiếm khác."
                />
              ) : (
                <div className="divide-y divide-vbs-border">
                  {filteredEvents.map((ev) => {
                    const style = EVENT_STYLE[ev.eventType];
                    const quickAction = resolveEventAction(ev);

                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3.5">
                          <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-[10px] border border-vbs-border bg-vbs-surface2 px-2 py-2 text-center">
                            <span className="vbs-tabular text-[12px] font-bold text-brand">
                              {formatDateVN(ev.startAt)}
                            </span>
                            <span className="vbs-tabular mt-0.5 text-[11.5px] text-vbs-muted">
                              {formatTimeVN(ev.startAt)}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={style.badgeVariant}>
                                {SCHEDULE_EVENT_TYPE_LABELS_VN[ev.eventType]}
                              </Badge>
                              {ev.classCode ? (
                                <span className="text-[12px] font-semibold text-vbs-muted">
                                  Lớp {ev.classCode}
                                </span>
                              ) : null}
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveEvent(ev)}
                              className="mt-1 text-left text-[14px] font-bold text-vbs-text hover:text-brand hover:underline"
                            >
                              {ev.title}
                            </button>

                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-vbs-muted">
                              {ev.roomLocation ? (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 text-vbs-faint" />
                                  {ev.roomLocation}
                                </span>
                              ) : null}
                              {ev.meetingUrl ? (
                                <a
                                  href={ev.meetingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  Tham gia phòng trực tuyến
                                </a>
                              ) : null}
                              {ev.instructorName ? (
                                <span className="inline-flex items-center gap-1">
                                  <User className="h-3.5 w-3.5 text-vbs-faint" />
                                  {ev.instructorName}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveEvent(ev)}
                            className="vbs-btn vbs-btn-secondary px-3 py-1.5 text-[12px]"
                          >
                            Chi tiết
                          </button>
                          {quickAction ? (
                            <Link
                              href={quickAction.href}
                              className="vbs-btn vbs-btn-primary px-3 py-1.5 text-[12px]"
                            >
                              {quickAction.label}
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* Khối Sự kiện sắp tới / Chi tiết ngày đang chọn (khi ở chế độ Tháng hoặc Tuần) */}
          {viewMode !== 'list' ? (
            <section className="vbs-card p-5">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-bold text-vbs-text">
                  {selectedDateKey
                    ? `Sự kiện trong ngày ${formatDateVN(selectedDateKey)}`
                    : 'Sự kiện sắp tới'}
                </h2>
                {selectedDateKey ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(null)}
                    className="text-[12.5px] font-semibold text-brand hover:underline"
                  >
                    Xem tất cả sự kiện sắp tới
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className="text-[12.5px] font-semibold text-brand hover:underline"
                  >
                    Xem dạng danh sách đầy đủ →
                  </button>
                )}
              </div>

              {upcomingOrSelectedEvents.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon className="h-5 w-5" />}
                  title={
                    selectedDateKey
                      ? 'Không có sự kiện trong ngày đã chọn'
                      : 'Chưa có lịch học hoặc hạn nộp bài nào'
                  }
                  description="Chọn ngày khác trên lịch hoặc nhấn Xem tất cả để tra cứu."
                />
              ) : (
                <div className="divide-y divide-vbs-border">
                  {upcomingOrSelectedEvents.map((ev) => {
                    const style = EVENT_STYLE[ev.eventType];
                    const quickAction = resolveEventAction(ev);

                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-2.5 py-3 first:pt-0.5 last:pb-0.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={style.badgeVariant}>
                              {SCHEDULE_EVENT_TYPE_LABELS_VN[ev.eventType]}
                            </Badge>
                            <span className="vbs-tabular text-[12px] font-semibold text-brand">
                              {formatDateVN(ev.startAt)} · {formatTimeVN(ev.startAt)}
                              {ev.endAt ? ` – ${formatTimeVN(ev.endAt)}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveEvent(ev)}
                            className="mt-1 text-left text-[13.5px] font-bold text-vbs-text hover:text-brand hover:underline"
                          >
                            {ev.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-vbs-muted">
                            {ev.className ? <span>{ev.className}</span> : null}
                            {ev.roomLocation ? <span>· {ev.roomLocation}</span> : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveEvent(ev)}
                            className="vbs-btn vbs-btn-secondary px-3 py-1.5 text-[12px]"
                          >
                            Xem chi tiết
                          </button>
                          {quickAction ? (
                            <Link
                              href={quickAction.href}
                              className="vbs-btn vbs-btn-primary px-3 py-1.5 text-[12px]"
                            >
                              {quickAction.label}
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {/* Chú giải phân loại màu */}
          <div className="flex flex-wrap items-center gap-4 px-1 text-[12px] text-vbs-muted">
            {SCHEDULE_EVENT_TYPES.map((type) => (
              <span key={type} className="inline-flex items-center gap-1.5">
                <span className={cn('h-2.5 w-2.5 rounded-full', EVENT_STYLE[type].dotClass)} />
                {SCHEDULE_EVENT_TYPE_LABELS_VN[type]}
              </span>
            ))}
          </div>
        </>
      )}

      {/* Modal Chi tiết sự kiện lịch học / thi */}
      <Modal
        open={Boolean(activeEvent)}
        onClose={() => setActiveEvent(null)}
        title={activeEvent?.title ?? 'Chi tiết sự kiện'}
        description={
          activeEvent
            ? `${SCHEDULE_EVENT_TYPE_LABELS_VN[activeEvent.eventType]}${
                activeEvent.classCode ? ` · Lớp ${activeEvent.classCode}` : ''
              }`
            : undefined
        }
        footer={
          activeEvent ? (
            <>
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="vbs-btn vbs-btn-secondary px-3.5 py-2 text-[12.5px]"
              >
                Đóng
              </button>
              {activeEvent.meetingUrl ? (
                <a
                  href={activeEvent.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vbs-btn vbs-btn-secondary px-3.5 py-2 text-[12.5px]"
                >
                  <Video className="h-4 w-4" />
                  Mở phòng trực tuyến
                </a>
              ) : null}
              {activeEventAction ? (
                <Link
                  href={activeEventAction.href}
                  onClick={() => setActiveEvent(null)}
                  className="vbs-btn vbs-btn-primary px-3.5 py-2 text-[12.5px]"
                >
                  <ExternalLink className="h-4 w-4" />
                  {activeEventAction.label}
                </Link>
              ) : null}
            </>
          ) : null
        }
      >
        {activeEvent ? (
          <div className="space-y-4 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={EVENT_STYLE[activeEvent.eventType].badgeVariant}>
                {SCHEDULE_EVENT_TYPE_LABELS_VN[activeEvent.eventType]}
              </Badge>
              {activeEvent.status ? <Badge variant="neutral">{activeEvent.status}</Badge> : null}
            </div>

            <dl className="space-y-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-vbs-muted">Thời gian</dt>
                <dd className="vbs-tabular text-right font-semibold text-vbs-text">
                  {formatDateVN(activeEvent.startAt)} · {formatTimeVN(activeEvent.startAt)}
                  {activeEvent.endAt ? ` – ${formatTimeVN(activeEvent.endAt)}` : ''}
                </dd>
              </div>
              {activeEvent.courseTitle ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-vbs-muted">Khóa học</dt>
                  <dd className="text-right font-semibold text-vbs-text">
                    {activeEvent.courseTitle}
                  </dd>
                </div>
              ) : null}
              {activeEvent.className ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-vbs-muted">Lớp học</dt>
                  <dd className="text-right font-semibold text-vbs-text">
                    {activeEvent.className}
                    {activeEvent.classCode ? ` (${activeEvent.classCode})` : ''}
                  </dd>
                </div>
              ) : null}
              {activeEvent.instructorName ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-vbs-muted">Giảng viên / Phụ trách</dt>
                  <dd className="text-right font-semibold text-vbs-text">
                    {activeEvent.instructorName}
                  </dd>
                </div>
              ) : null}
              {activeEvent.roomLocation ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-vbs-muted">Phòng học / Địa điểm</dt>
                  <dd className="text-right font-semibold text-vbs-text">
                    {activeEvent.roomLocation}
                  </dd>
                </div>
              ) : null}
              {activeEvent.meetingUrl ? (
                <div className="flex items-center justify-between gap-3 border-t border-vbs-border pt-2.5">
                  <dt className="text-vbs-muted">Link trực tuyến</dt>
                  <dd className="flex items-center gap-2">
                    <a
                      href={activeEvent.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="max-w-[240px] truncate font-semibold text-brand hover:underline"
                    >
                      {activeEvent.meetingUrl}
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyMeetingUrl(activeEvent.meetingUrl!)}
                      aria-label="Sao chép liên kết"
                      className="rounded-md border border-vbs-border bg-vbs-surface p-1 text-vbs-muted hover:text-brand"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </dd>
                </div>
              ) : null}
            </dl>

            {activeEvent.description ? (
              <p className="leading-relaxed text-vbs-muted">{activeEvent.description}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default function LearnerSchedulePage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerScheduleContent />
    </PermissionGate>
  );
}
