'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardCheck,
  FilterX,
  HelpCircle,
  MessageCircle,
  MessageSquarePlus,
  Pin,
  QrCode,
  RefreshCw,
  Search,
  Tag,
  Users,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import type { ClassDto, DiscussionThreadDto } from '@lms/shared-types';
import { formatDateVN, formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { LearnerAccessDeniedFallback } from '@/components/learner';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  canUserPinDiscussion,
  CreateDiscussionModal,
  DiscussionThreadCard,
  DiscussionThreadDetailPanel,
  getEnrollmentBadgeLabelVN,
  QrAttendanceModal,
  selectLearnerParticipatingClasses,
  SUGGESTED_DISCUSSION_TAGS_VN,
  threadHasInstructorAnswer,
} from '@/components/interaction';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

type DiscussionFilterTab = 'ALL' | 'PINNED' | 'INSTRUCTOR_ANSWERED' | 'UNANSWERED';

export default function LearnerDiscussionsPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerDiscussionsWorkspace />
    </PermissionGate>
  );
}

function LearnerDiscussionsWorkspace() {
  const queryClient = useQueryClient();
  const activeRole = useAuthStore((s) => s.activeRole);
  const hasClassManagePerm = useAuthStore((s) => s.hasPermission('CLASS_MANAGE'));
  const canPinThreads = canUserPinDiscussion(activeRole, hasClassManagePerm);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<DiscussionFilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [qrModalOpen, setQrModalOpen] = useState<boolean>(false);

  const [likingThreadId, setLikingThreadId] = useState<string | null>(null);
  const [pinningThreadId, setPinningThreadId] = useState<string | null>(null);
  const [replyingThreadId, setReplyingThreadId] = useState<string | null>(null);

  // 1. Lấy danh sách lớp học Học viên đang tham gia
  const classesQuery = useQuery({
    queryKey: ['learner', 'interaction', 'classes', activeRole],
    queryFn: async () => {
      const res = await apiClient.listClasses({ page: 1, limit: 200 });
      return res.data ?? [];
    },
  });

  const participatingClasses = useMemo(
    () => selectLearnerParticipatingClasses(classesQuery.data ?? [], activeRole),
    [classesQuery.data, activeRole]
  );

  useEffect(() => {
    if (participatingClasses.length === 0) {
      setSelectedClassId('');
      return;
    }
    setSelectedClassId((prev) => {
      if (prev && participatingClasses.some((c) => c.id === prev)) {
        return prev;
      }
      return participatingClasses[0]!.id;
    });
  }, [participatingClasses]);

  const activeClass: ClassDto | null = useMemo(
    () =>
      participatingClasses.find((c) => c.id === selectedClassId) ??
      participatingClasses[0] ??
      null,
    [participatingClasses, selectedClassId]
  );

  // 2. Lấy danh sách luồng thảo luận theo lớp đang chọn
  const discussionsQueryKey = useMemo(
    () => ['learner', 'discussions', activeClass?.id ?? 'none'] as const,
    [activeClass?.id]
  );

  const discussionsQuery = useQuery({
    queryKey: discussionsQueryKey,
    enabled: Boolean(activeClass?.id),
    queryFn: async () => {
      const res = await apiClient.listClassDiscussions(activeClass!.id, {
        page: 1,
        limit: 200,
      });
      return res.data ?? [];
    },
  });

  const threads: DiscussionThreadDto[] = discussionsQuery.data ?? [];

  // Thống kê số lượng từng tab & các thẻ chủ đề nổi bật
  const tabCounts = useMemo(() => {
    let pinnedCount = 0;
    let instructorAnsweredCount = 0;
    let unansweredCount = 0;

    for (const thread of threads) {
      if (thread.isPinned) pinnedCount += 1;
      if (threadHasInstructorAnswer(thread)) instructorAnsweredCount += 1;
      const repliesLen = thread.repliesCount ?? thread.replies?.length ?? 0;
      if (repliesLen === 0) unansweredCount += 1;
    }

    return {
      ALL: threads.length,
      PINNED: pinnedCount,
      INSTRUCTOR_ANSWERED: instructorAnsweredCount,
      UNANSWERED: unansweredCount,
    };
  }, [threads]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const thread of threads) {
      for (const tag of thread.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    if (counts.size === 0) {
      return SUGGESTED_DISCUSSION_TAGS_VN.slice(0, 5).map((tag) => ({ tag, count: 0 }));
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));
  }, [threads]);

  // Lọc theo Tab, Tag và Tìm kiếm tiếng Việt (.toLocaleLowerCase('vi') + matchesSearchVN)
  const filteredThreads = useMemo(() => {
    const queryLower = searchQuery.trim().toLocaleLowerCase('vi');

    const filtered = threads.filter((thread) => {
      if (activeTab === 'PINNED' && !thread.isPinned) return false;
      if (activeTab === 'INSTRUCTOR_ANSWERED' && !threadHasInstructorAnswer(thread)) {
        return false;
      }
      const repliesLen = thread.repliesCount ?? thread.replies?.length ?? 0;
      if (activeTab === 'UNANSWERED' && repliesLen > 0) return false;

      if (activeTagFilter) {
        const hasTag = (thread.tags ?? []).some(
          (t) => t.toLocaleLowerCase('vi') === activeTagFilter.toLocaleLowerCase('vi')
        );
        if (!hasTag) return false;
      }

      if (queryLower) {
        const replyBodies = (thread.replies ?? [])
          .map((r) => `${r.authorFullName} ${r.body}`)
          .join(' ');
        const combined = `${thread.title} ${thread.body} ${thread.authorFullName} ${thread.authorOrgName ?? ''} ${thread.lessonTitle ?? ''} ${(thread.tags ?? []).join(' ')} ${replyBodies}`;

        if (
          !combined.toLocaleLowerCase('vi').includes(queryLower) &&
          !matchesSearchVN(combined, queryLower)
        ) {
          return false;
        }
      }

      return true;
    });

    // Ưu tiên chủ đề Đã ghim lên đầu, sau đó theo thời gian mới nhất
    return [...filtered].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      const ta = Date.parse(a.updatedAt ?? a.createdAt) || 0;
      const tb = Date.parse(b.updatedAt ?? b.createdAt) || 0;
      return tb - ta;
    });
  }, [threads, activeTab, activeTagFilter, searchQuery]);

  // Tự động chọn chủ đề đầu tiên để mở trong khung chi tiết bên phải
  useEffect(() => {
    if (filteredThreads.length === 0) {
      setSelectedThreadId(null);
      return;
    }
    if (!selectedThreadId || !filteredThreads.some((t) => t.id === selectedThreadId)) {
      setSelectedThreadId(filteredThreads[0]!.id);
    }
  }, [filteredThreads, selectedThreadId]);

  const activeThread: DiscussionThreadDto | null = useMemo(
    () =>
      filteredThreads.find((t) => t.id === selectedThreadId) ??
      threads.find((t) => t.id === selectedThreadId) ??
      filteredThreads[0] ??
      null,
    [filteredThreads, threads, selectedThreadId]
  );

  // Thao tác Thích chủ đề (likeDiscussion)
  const handleLikeThread = async (thread: DiscussionThreadDto) => {
    if (likingThreadId) return;
    setLikingThreadId(thread.id);
    try {
      const res = await apiClient.likeDiscussion(thread.id);
      const updated = res.data;
      queryClient.setQueryData<DiscussionThreadDto[]>(discussionsQueryKey, (old) =>
        old
          ? old.map((item) =>
              item.id === thread.id
                ? {
                    ...item,
                    ...updated,
                    replies: updated.replies ?? item.replies,
                  }
                : item
            )
          : old
      );
    } catch (err) {
      toast.error(
        'Không thể cập nhật lượt thích',
        isLmsApiError(err) ? err.message : 'Vui lòng kiểm tra kết nối và thử lại.'
      );
    } finally {
      setLikingThreadId(null);
    }
  };

  // Thao tác Ghim / Bỏ ghim chủ đề (togglePinDiscussion cho GV/CBQL)
  const handleTogglePinThread = async (thread: DiscussionThreadDto) => {
    if (!canPinThreads || pinningThreadId) return;
    setPinningThreadId(thread.id);
    try {
      const nextPinned = !thread.isPinned;
      const res = await apiClient.togglePinDiscussion(thread.id, { isPinned: nextPinned });
      const updated = res.data;
      queryClient.setQueryData<DiscussionThreadDto[]>(discussionsQueryKey, (old) =>
        old
          ? old.map((item) =>
              item.id === thread.id
                ? {
                    ...item,
                    ...updated,
                    replies: updated.replies ?? item.replies,
                  }
                : item
            )
          : old
      );
      toast.success(
        updated.isPinned ? 'Đã ghim chủ đề lên đầu diễn đàn' : 'Đã bỏ ghim chủ đề',
        updated.title
      );
    } catch (err) {
      toast.error(
        'Không thể thay đổi trạng thái ghim',
        isLmsApiError(err) ? err.message : 'Chỉ Giảng viên phụ trách hoặc CBQL mới có quyền ghim.'
      );
    } finally {
      setPinningThreadId(null);
    }
  };

  // Thao tác Gửi phản hồi vào luồng thảo luận (replyDiscussion)
  const handleReplyThread = async (threadId: string, body: string): Promise<boolean> => {
    if (replyingThreadId) return false;
    setReplyingThreadId(threadId);
    try {
      const res = await apiClient.replyDiscussion(threadId, { body });
      const createdReply = res.data;
      queryClient.setQueryData<DiscussionThreadDto[]>(discussionsQueryKey, (old) =>
        old
          ? old.map((item) => {
              if (item.id !== threadId) return item;
              const nextReplies = [...(item.replies ?? []), createdReply];
              return {
                ...item,
                replies: nextReplies,
                repliesCount: Math.max((item.repliesCount ?? 0) + 1, nextReplies.length),
                hasInstructorAnswer:
                  Boolean(item.hasInstructorAnswer) || Boolean(createdReply.isInstructorAnswer),
                updatedAt: createdReply.createdAt,
              };
            })
          : old
      );
      toast.success(
        createdReply.isInstructorAnswer
          ? 'Đã đăng câu trả lời Giảng viên giải đáp'
          : 'Đã gửi phản hồi thảo luận'
      );
      return true;
    } catch (err) {
      toast.error(
        'Gửi phản hồi thất bại',
        isLmsApiError(err) ? err.message : 'Không thể gửi phản hồi vào lúc này.'
      );
      return false;
    } finally {
      setReplyingThreadId(null);
    }
  };

  const filterTabs: ReadonlyArray<{
    key: DiscussionFilterTab;
    label: string;
    count: number;
  }> = [
    { key: 'ALL', label: 'Tất cả chủ đề', count: tabCounts.ALL },
    { key: 'PINNED', label: 'Đã ghim', count: tabCounts.PINNED },
    {
      key: 'INSTRUCTOR_ANSWERED',
      label: 'Đã có Giảng viên giải đáp',
      count: tabCounts.INSTRUCTOR_ANSWERED,
    },
    { key: 'UNANSWERED', label: 'Chưa có phản hồi', count: tabCounts.UNANSWERED },
  ];

  const hasActiveFilter =
    activeTab !== 'ALL' || Boolean(activeTagFilter) || searchQuery.trim().length > 0;

  return (
    <div className="mx-auto max-w-[1460px] space-y-5">
      {/* Breadcrumb khớp thao-luan.html */}
      <nav
        aria-label="Đường dẫn trang"
        className="flex flex-wrap items-center gap-2 text-[13px] text-vbs-muted"
      >
        <Link href="/learner/dashboard" className="transition-colors hover:text-brand">
          Trang chủ
        </Link>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <span>Tương tác học viên</span>
        <span aria-hidden="true" className="text-vbs-faint">
          ›
        </span>
        <strong className="font-semibold text-vbs-text">Thảo luận &amp; hỏi đáp</strong>
      </nav>

      {/* Header + Thanh công cụ tích hợp Điểm danh QR buổi học & Đặt câu hỏi mới */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-vbs-text sm:text-[26px]">
            Diễn đàn Thảo luận &amp; Hỏi đáp Lớp học
          </h1>
          <p className="mt-1 text-[13.5px] text-vbs-muted">
            Trao đổi chuyên môn theo lớp học / bài giảng, nhận giải đáp chính thức từ Giảng viên
            VBS và điểm danh QR nhanh tại buổi học trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tiện ích Điểm danh QR buổi học ngay trên thanh công cụ */}
          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="vbs-btn vbs-btn-accent text-[13px] shadow-sm"
          >
            <QrCode className="h-4 w-4" />
            <span>Điểm danh QR buổi học</span>
          </button>

          {activeClass ? (
            <Link
              href={`/learner/surveys/${encodeURIComponent(activeClass.id)}`}
              className="vbs-btn vbs-btn-secondary text-[13px]"
            >
              <ClipboardCheck className="h-4 w-4 text-brand" />
              <span>Khảo sát lớp</span>
            </Link>
          ) : null}

          <button
            type="button"
            disabled={participatingClasses.length === 0}
            onClick={() => setCreateModalOpen(true)}
            className="vbs-btn vbs-btn-primary text-[13px]"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>Đặt câu hỏi / Tạo chủ đề</span>
          </button>
        </div>
      </header>

      {/* 4 Thẻ thống kê nhanh diễn đàn của lớp */}
      <section
        aria-label="Chỉ số thảo luận lớp học"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <article className="vbs-card flex items-center gap-3.5 px-4 py-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-brand-50 text-brand">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Tổng chủ đề của lớp
            </span>
            <strong className="vbs-tabular text-[22px] font-bold text-vbs-text">
              {formatNumberVN(tabCounts.ALL, 0)}
            </strong>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-3.5 px-4 py-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-accent-50 text-[#A87114]">
            <Pin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Chủ đề quan trọng đã ghim
            </span>
            <strong className="vbs-tabular text-[22px] font-bold text-vbs-text">
              {formatNumberVN(tabCounts.PINNED, 0)}
            </strong>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-3.5 px-4 py-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-success-50 text-success">
            <Award className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Đã có Giảng viên giải đáp
            </span>
            <strong className="vbs-tabular text-[22px] font-bold text-success">
              {formatNumberVN(tabCounts.INSTRUCTOR_ANSWERED, 0)}
            </strong>
          </div>
        </article>

        <article className="vbs-card flex items-center gap-3.5 px-4 py-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-warning-50 text-[#B4791A]">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-[12px] font-medium text-vbs-muted">
              Chưa có phản hồi
            </span>
            <strong className="vbs-tabular text-[22px] font-bold text-vbs-text">
              {formatNumberVN(tabCounts.UNANSWERED, 0)}
            </strong>
          </div>
        </article>
      </section>

      {/* Thanh Bộ lọc Lớp học + 4 Tab trạng thái + Tìm kiếm tiếng Việt */}
      <section aria-label="Bộ lọc diễn đàn thảo luận" className="vbs-card space-y-3.5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Chọn lớp học đang tham gia */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex min-w-[260px] flex-1 items-center gap-2 rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-1.5 sm:flex-initial">
              <BookOpen className="h-4 w-4 shrink-0 text-brand" />
              <label
                htmlFor="discussionClassFilter"
                className="whitespace-nowrap text-[12.5px] font-medium text-vbs-muted"
              >
                Lớp học:
              </label>
              <select
                id="discussionClassFilter"
                value={activeClass?.id ?? ''}
                onChange={(e) => {
                  setSelectedClassId(e.target.value);
                  setSelectedThreadId(null);
                  setActiveTagFilter(null);
                }}
                disabled={classesQuery.isLoading || participatingClasses.length === 0}
                className="max-w-[320px] truncate bg-transparent text-[13px] font-bold text-vbs-text focus:outline-none"
              >
                {participatingClasses.length === 0 ? (
                  <option value="">Chưa có lớp học tham gia</option>
                ) : (
                  participatingClasses.map((cls) => {
                    const enrollStatus = getEnrollmentBadgeLabelVN(cls.myEnrollmentStatus);
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.code} · {cls.courseTitle ?? cls.name}
                        {enrollStatus ? ` (${enrollStatus})` : ''}
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {activeClass ? (
              <span className="hidden text-[12px] text-vbs-muted xl:inline">
                GV phụ trách:{' '}
                <strong className="font-semibold text-vbs-text">
                  {activeClass.instructorName ?? 'Giảng viên VBS'}
                </strong>{' '}
                · {formatDateVN(activeClass.startDate)} – {formatDateVN(activeClass.endDate)}
              </span>
            ) : null}
          </div>

          {/* Ô tìm kiếm tiếng Việt & Nút làm mới */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[250px] flex-1 sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tiêu đề, nội dung, giảng viên, thẻ #tag..."
                aria-label="Tìm kiếm chủ đề thảo luận tiếng Việt"
                className="vbs-input h-9 pl-9 text-[13px]"
              />
            </div>

            <button
              type="button"
              onClick={() => void discussionsQuery.refetch()}
              disabled={discussionsQuery.isFetching || !activeClass}
              title="Làm mới danh sách thảo luận"
              className="vbs-btn vbs-btn-secondary h-9 min-h-0 px-3 text-[12.5px]"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', discussionsQuery.isFetching && 'animate-spin')}
              />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {/* 4 Tab lọc trạng thái bắt buộc + Bộ lọc Tag */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-vbs-border pt-3">
          <div
            role="tablist"
            aria-label="Lọc luồng thảo luận theo trạng thái"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filterTabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                    isActive
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-vbs-border bg-vbs-surface2 text-vbs-muted hover:border-brand/45 hover:text-brand'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'vbs-tabular rounded-full px-1.5 py-0.2 text-[11px]',
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-vbs-muted'
                    )}
                  >
                    {formatNumberVN(tab.count, 0)}
                  </span>
                </button>
              );
            })}
          </div>

          {hasActiveFilter ? (
            <button
              type="button"
              onClick={() => {
                setActiveTab('ALL');
                setActiveTagFilter(null);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand hover:underline"
            >
              <FilterX className="h-3.5 w-3.5" />
              Xóa bộ lọc
            </button>
          ) : null}
        </div>

        {/* Dải thẻ chủ đề (tags) nổi bật */}
        {popularTags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-vbs-faint">
              <Tag className="h-3 w-3" />
              Chủ đề nổi bật:
            </span>
            {popularTags.map(({ tag, count }) => {
              const selected =
                activeTagFilter?.toLocaleLowerCase('vi') === tag.toLocaleLowerCase('vi');
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTagFilter(selected ? null : tag)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent text-white'
                      : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40 hover:text-brand'
                  )}
                >
                  #{tag}
                  {count > 0 ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Nội dung chính */}
      {classesQuery.isLoading || discussionsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-3.5 xl:col-span-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="vbs-card space-y-3 p-4">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ))}
          </div>
          <div className="xl:col-span-7">
            <div className="vbs-card space-y-4 p-5">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          </div>
        </div>
      ) : classesQuery.isError || discussionsQuery.isError ? (
        <div
          role="alert"
          className="vbs-card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50 p-4 text-[13px] text-danger"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              {isLmsApiError(discussionsQuery.error)
                ? discussionsQuery.error.message
                : isLmsApiError(classesQuery.error)
                  ? classesQuery.error.message
                  : 'Không thể tải dữ liệu diễn đàn thảo luận lớp học. Vui lòng thử lại.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void classesQuery.refetch();
              if (activeClass?.id) void discussionsQuery.refetch();
            }}
            className="vbs-btn vbs-btn-secondary text-[12.5px]"
          >
            Thử lại
          </button>
        </div>
      ) : participatingClasses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="Bạn chưa tham gia lớp học nào"
          description="Vui lòng đăng ký hoặc được phân công vào lớp học để tham gia diễn đàn thảo luận chuyên môn cùng Giảng viên VBS."
          action={
            <Link href="/learner/courses" className="vbs-btn vbs-btn-primary text-[13px]">
              Xem danh sách khóa học
            </Link>
          }
        />
      ) : filteredThreads.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="h-6 w-6" />}
          title={
            threads.length === 0
              ? `Lớp ${activeClass?.code ?? ''} chưa có chủ đề thảo luận nào`
              : 'Không tìm thấy chủ đề phù hợp với điều kiện lọc'
          }
          description={
            threads.length === 0
              ? 'Hãy đặt câu hỏi đầu tiên về bài giảng hoặc chia sẻ kinh nghiệm thực tiễn tại đơn vị để Giảng viên và đồng nghiệp cùng trao đổi.'
              : 'Không có chủ đề hoặc câu hỏi nào khớp với từ khóa tìm kiếm và tab trạng thái đang chọn.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ALL');
                    setActiveTagFilter(null);
                    setSearchQuery('');
                  }}
                  className="vbs-btn vbs-btn-secondary text-[13px]"
                >
                  Xóa bộ lọc
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="vbs-btn vbs-btn-primary text-[13px]"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Đặt câu hỏi mới
              </button>
            </div>
          }
        />
      ) : (
        /* Bố cục 2 cột: Danh sách chủ đề (5/12) + Chi tiết luồng & phản hồi (7/12) */
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-5">
            {filteredThreads.map((thread) => (
              <DiscussionThreadCard
                key={thread.id}
                thread={thread}
                selected={activeThread?.id === thread.id}
                canPin={canPinThreads}
                liking={likingThreadId === thread.id}
                pinning={pinningThreadId === thread.id}
                onSelect={(item) => setSelectedThreadId(item.id)}
                onLike={(item) => void handleLikeThread(item)}
                onTogglePin={(item) => void handleTogglePinThread(item)}
                onFilterByTag={(tag) => setActiveTagFilter(tag)}
              />
            ))}
          </div>

          <div className="xl:sticky xl:top-[82px] xl:col-span-7">
            <DiscussionThreadDetailPanel
              thread={activeThread}
              canPin={canPinThreads}
              liking={Boolean(activeThread && likingThreadId === activeThread.id)}
              pinning={Boolean(activeThread && pinningThreadId === activeThread.id)}
              replying={Boolean(activeThread && replyingThreadId === activeThread.id)}
              onLike={(item) => void handleLikeThread(item)}
              onTogglePin={(item) => void handleTogglePinThread(item)}
              onSubmitReply={handleReplyThread}
              onFilterByTag={(tag) => setActiveTagFilter(tag)}
            />
          </div>
        </div>
      )}

      {/* Modal Đặt câu hỏi / Tạo chủ đề mới */}
      <CreateDiscussionModal
        open={createModalOpen}
        classes={participatingClasses}
        defaultClassId={activeClass?.id ?? ''}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(createdThread, targetClassId) => {
          if (targetClassId !== activeClass?.id) {
            setSelectedClassId(targetClassId);
          }
          setActiveTab('ALL');
          setActiveTagFilter(null);
          setSearchQuery('');
          queryClient.setQueryData<DiscussionThreadDto[]>(
            ['learner', 'discussions', targetClassId],
            (old) => (old ? [createdThread, ...old] : [createdThread])
          );
          void queryClient.invalidateQueries({
            queryKey: ['learner', 'discussions', targetClassId],
          });
          setSelectedThreadId(createdThread.id);
        }}
      />

      {/* Modal Điểm danh QR buổi học */}
      <QrAttendanceModal
        open={qrModalOpen}
        activeClassLabel={
          activeClass
            ? `${activeClass.code} · ${activeClass.courseTitle ?? activeClass.name}`
            : null
        }
        onClose={() => setQrModalOpen(false)}
      />
    </div>
  );
}
