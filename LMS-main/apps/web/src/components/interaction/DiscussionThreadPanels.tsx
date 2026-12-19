'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Pin,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { CreateDiscussionReplySchema, type DiscussionThreadDto } from '@lms/shared-types';
import { formatDateTimeVN, formatNumberVN, getInitialsVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import {
  formatRelativeTimeVN,
  getRoleDisplayLabelVN,
  threadHasInstructorAnswer,
} from './interaction-helpers';

export interface DiscussionThreadCardProps {
  thread: DiscussionThreadDto;
  selected: boolean;
  canPin: boolean;
  liking: boolean;
  pinning: boolean;
  onSelect: (thread: DiscussionThreadDto) => void;
  onLike: (thread: DiscussionThreadDto) => void;
  onTogglePin: (thread: DiscussionThreadDto) => void;
  onFilterByTag?: (tag: string) => void;
}

export function DiscussionThreadCard({
  thread,
  selected,
  canPin,
  liking,
  pinning,
  onSelect,
  onLike,
  onTogglePin,
  onFilterByTag,
}: DiscussionThreadCardProps) {
  const hasInstructorReply = threadHasInstructorAnswer(thread);
  const repliesCount = thread.repliesCount ?? thread.replies?.length ?? 0;

  return (
    <article
      onClick={() => onSelect(thread)}
      className={cn(
        'vbs-card cursor-pointer p-4 transition-all hover:border-brand/45',
        selected
          ? 'border-brand bg-brand-50/25 ring-1 ring-brand/30'
          : thread.isPinned
            ? 'border-accent/40 bg-accent-50/20'
            : ''
      )}
    >
      {/* Dòng nhãn trạng thái trên cùng */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {thread.isPinned ? (
            <Badge variant="accent">
              <Pin className="h-3 w-3" />
              Đã ghim
            </Badge>
          ) : null}

          {hasInstructorReply ? (
            <Badge variant="success">
              <Award className="h-3.5 w-3.5" />
              Giảng viên giải đáp
            </Badge>
          ) : repliesCount === 0 ? (
            <Badge variant="warning">Chưa có phản hồi</Badge>
          ) : (
            <Badge variant="brand">{formatNumberVN(repliesCount, 0)} phản hồi</Badge>
          )}

          {thread.lessonTitle ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-vbs-border bg-vbs-surface2 px-2.5 py-0.5 text-[11.5px] font-medium text-vbs-muted">
              <BookOpen className="h-3 w-3 text-brand" />
              <span className="max-w-[200px] truncate">{thread.lessonTitle}</span>
            </span>
          ) : null}
        </div>

        <span
          className="text-[11.5px] text-vbs-faint"
          title={formatDateTimeVN(thread.createdAt)}
        >
          {formatRelativeTimeVN(thread.createdAt)}
        </span>
      </div>

      {/* Tiêu đề & trích đoạn */}
      <h3 className="text-[15.5px] font-bold leading-snug text-vbs-text">{thread.title}</h3>
      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-vbs-muted">
        {thread.body}
      </p>

      {/* Tags */}
      {thread.tags && thread.tags.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {thread.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFilterByTag?.(tag);
              }}
              className="rounded-full border border-brand/20 bg-brand-50/70 px-2.5 py-0.5 text-[11.5px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
            >
              #{tag}
            </button>
          ))}
        </div>
      ) : null}

      {/* Chân thẻ: Tác giả + Nút Thích & Ghim */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-vbs-border pt-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={cn(
              'grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold',
              thread.authorRole === 'GV' || thread.authorRole === 'CBQL'
                ? 'bg-brand text-white'
                : 'bg-brand-50 text-brand'
            )}
          >
            {getInitialsVN(thread.authorFullName)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
              <strong className="truncate font-semibold text-vbs-text">
                {thread.authorFullName}
              </strong>
              {thread.authorRole && thread.authorRole !== 'HV' ? (
                <span className="rounded bg-brand-50 px-1.5 py-0.2 text-[11px] font-bold text-brand">
                  {getRoleDisplayLabelVN(thread.authorRole)}
                </span>
              ) : null}
            </div>
            {thread.authorOrgName ? (
              <div className="truncate text-[11.5px] text-vbs-faint">{thread.authorOrgName}</div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={liking}
            onClick={(e) => {
              e.stopPropagation();
              onLike(thread);
            }}
            aria-label={`Thích chủ đề ${thread.title}`}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border px-2.5 text-[12px] font-semibold transition-colors',
              thread.isLikedByCurrentUser
                ? 'border-brand bg-brand text-white'
                : 'border-vbs-border bg-white text-vbs-muted hover:border-brand hover:text-brand'
            )}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            <span className="vbs-tabular">{formatNumberVN(thread.likesCount, 0)}</span>
          </button>

          <span className="inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-2.5 text-[12px] font-semibold text-vbs-muted">
            <MessageCircle className="h-3.5 w-3.5 text-brand" />
            <span className="vbs-tabular">{formatNumberVN(repliesCount, 0)}</span>
          </span>

          {canPin ? (
            <button
              type="button"
              disabled={pinning}
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(thread);
              }}
              title={thread.isPinned ? 'Bỏ ghim chủ đề này' : 'Ghim chủ đề lên đầu diễn đàn lớp'}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-vbs-sm border px-2.5 text-[12px] font-semibold transition-colors',
                thread.isPinned
                  ? 'border-accent bg-accent text-white'
                  : 'border-vbs-border bg-white text-vbs-muted hover:border-accent hover:text-[#A87114]'
              )}
            >
              <Pin className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{thread.isPinned ? 'Bỏ ghim' : 'Ghim'}</span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export interface DiscussionThreadDetailPanelProps {
  thread: DiscussionThreadDto | null;
  canPin: boolean;
  liking: boolean;
  pinning: boolean;
  replying: boolean;
  onLike: (thread: DiscussionThreadDto) => void;
  onTogglePin: (thread: DiscussionThreadDto) => void;
  onSubmitReply: (threadId: string, body: string) => Promise<boolean>;
  onFilterByTag?: (tag: string) => void;
}

export function DiscussionThreadDetailPanel({
  thread,
  canPin,
  liking,
  pinning,
  replying,
  onLike,
  onTogglePin,
  onSubmitReply,
  onFilterByTag,
}: DiscussionThreadDetailPanelProps) {
  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);

  const replies = useMemo(() => thread?.replies ?? [], [thread]);
  const featuredInstructorReply = useMemo(
    () => replies.find((r) => r.isInstructorAnswer) ?? null,
    [replies]
  );

  if (!thread) {
    return (
      <div className="vbs-card flex min-h-[380px] flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand">
          <MessageCircle className="h-6 w-6" />
        </div>
        <h3 className="text-[15.5px] font-bold text-vbs-text">
          Chọn một chủ đề thảo luận để xem chi tiết
        </h3>
        <p className="mt-1.5 max-w-sm text-[13px] text-vbs-muted">
          Nhấn vào bất kỳ câu hỏi hoặc chủ đề nào ở danh sách bên trái để đọc phản hồi từ Giảng viên
          phụ trách và gửi ý kiến trao đổi của bạn.
        </p>
      </div>
    );
  }

  const hasInstructorReply = threadHasInstructorAnswer(thread);

  const handleReplyFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (replying) return;

    const parsed = CreateDiscussionReplySchema.safeParse({ body: replyText });
    if (!parsed.success) {
      setReplyError(
        parsed.error.issues[0]?.message ?? 'Vui lòng nhập nội dung phản hồi thảo luận.'
      );
      return;
    }

    setReplyError(null);
    const ok = await onSubmitReply(thread.id, parsed.data.body);
    if (ok) {
      setReplyText('');
    }
  };

  return (
    <section
      aria-label="Chi tiết luồng thảo luận"
      className="vbs-card flex flex-col overflow-hidden"
    >
      {/* Khung đầu chi tiết chủ đề */}
      <div className="space-y-3.5 border-b border-vbs-border bg-vbs-surface2/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {thread.isPinned ? (
              <Badge variant="accent">
                <Pin className="h-3 w-3" />
                Chủ đề đã ghim
              </Badge>
            ) : null}

            {hasInstructorReply ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đã có Giảng viên giải đáp
              </Badge>
            ) : (
              <Badge variant="warning">
                <Clock className="h-3.5 w-3.5" />
                Đang chờ Giảng viên / Học viên phản hồi
              </Badge>
            )}

            {thread.classCode ? (
              <Badge variant="brand">Lớp {thread.classCode}</Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={liking}
              onClick={() => onLike(thread)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border px-3 text-[12.5px] font-semibold transition-colors',
                thread.isLikedByCurrentUser
                  ? 'border-brand bg-brand text-white'
                  : 'border-vbs-borderStrong bg-white text-vbs-text hover:border-brand hover:text-brand'
              )}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              <span>Thích ({formatNumberVN(thread.likesCount, 0)})</span>
            </button>

            {canPin ? (
              <button
                type="button"
                disabled={pinning}
                onClick={() => onTogglePin(thread)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-vbs-sm border px-3 text-[12.5px] font-semibold transition-colors',
                  thread.isPinned
                    ? 'border-accent bg-accent text-white'
                    : 'border-vbs-borderStrong bg-white text-vbs-text hover:border-accent hover:text-[#A87114]'
                )}
              >
                <Pin className="h-3.5 w-3.5" />
                <span>{thread.isPinned ? 'Bỏ ghim chủ đề' : 'Ghim chủ đề'}</span>
              </button>
            ) : null}
          </div>
        </div>

        <h2 className="text-[18px] font-bold leading-snug text-vbs-text">{thread.title}</h2>

        {/* Tác giả & thời gian */}
        <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-vbs-muted">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-[12.5px] font-bold text-white">
              {getInitialsVN(thread.authorFullName)}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <strong className="font-semibold text-vbs-text">{thread.authorFullName}</strong>
                <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                  {getRoleDisplayLabelVN(thread.authorRole)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-vbs-faint">
                {thread.authorOrgName ? (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" />
                    {thread.authorOrgName}
                  </span>
                ) : null}
                <span>· Đăng lúc {formatDateTimeVN(thread.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Nội dung chính của câu hỏi / thảo luận */}
        <div className="whitespace-pre-wrap rounded-[10px] border border-vbs-border bg-white p-4 text-[13.5px] leading-relaxed text-vbs-text">
          {thread.body}
        </div>

        {/* Tags & Bài giảng gắn kèm */}
        {(thread.tags && thread.tags.length > 0) || thread.lessonTitle ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {thread.lessonTitle ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-brand">
                <BookOpen className="h-3 w-3" />
                Bài giảng: {thread.lessonTitle}
              </span>
            ) : null}
            {thread.tags?.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onFilterByTag?.(tag)}
                className="rounded-full border border-vbs-border bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-vbs-muted transition-colors hover:border-brand hover:text-brand"
              >
                #{tag}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Khối tóm tắt nhanh nếu có Giảng viên giải đáp chính thức */}
      {featuredInstructorReply ? (
        <div className="border-b border-success/25 bg-success-50/70 px-5 py-3.5">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-success text-white">
              <Award className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <span className="font-bold text-success">
                  Giải đáp chính thức từ Giảng viên
                </span>
                <span className="font-semibold text-vbs-text">
                  — {featuredInstructorReply.authorFullName}
                </span>
                <span className="text-[11.5px] text-vbs-muted">
                  ({formatRelativeTimeVN(featuredInstructorReply.createdAt)})
                </span>
              </div>
              <p className="mt-1 line-clamp-3 text-[13px] leading-relaxed text-vbs-text">
                {featuredInstructorReply.body}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Danh sách phản hồi trong luồng */}
      <div className="max-h-[440px] space-y-3 overflow-y-auto p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-[13.5px] font-bold text-vbs-text">
            Phản hồi trong chủ đề ({formatNumberVN(replies.length, 0)})
          </h3>
          {hasInstructorReply ? (
            <span className="text-[11.5px] font-semibold text-success">
              ★ Câu trả lời của Giảng viên được đánh dấu nổi bật
            </span>
          ) : null}
        </div>

        {replies.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-6 text-center text-[13px] text-vbs-muted">
            Chưa có phản hồi nào cho chủ đề này. Hãy là người đầu tiên chia sẻ ý kiến hoặc giải đáp!
          </div>
        ) : (
          <div className="space-y-3">
            {replies.map((reply) => {
              const isInstructor = Boolean(reply.isInstructorAnswer);
              return (
                <article
                  key={reply.id}
                  className={cn(
                    'rounded-[11px] border p-3.5 transition-colors',
                    isInstructor
                      ? 'border-success/45 bg-success-50/50 shadow-sm'
                      : 'border-vbs-border bg-vbs-surface2/70'
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          'grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold',
                          isInstructor
                            ? 'bg-success text-white'
                            : 'bg-brand-50 text-brand'
                        )}
                      >
                        {getInitialsVN(reply.authorFullName)}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-[13px] font-bold text-vbs-text">
                            {reply.authorFullName}
                          </strong>
                          {isInstructor ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                              <Award className="h-3 w-3" />
                              Giảng viên giải đáp
                            </span>
                          ) : reply.authorRole ? (
                            <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-vbs-muted">
                              {getRoleDisplayLabelVN(reply.authorRole)}
                            </span>
                          ) : null}
                        </div>
                        {reply.authorOrgName ? (
                          <div className="text-[11.5px] text-vbs-faint">{reply.authorOrgName}</div>
                        ) : null}
                      </div>
                    </div>

                    <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                      {formatDateTimeVN(reply.createdAt)}
                    </span>
                  </div>

                  <div className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-vbs-text">
                    {reply.body}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Khung soạn phản hồi */}
      <form
        onSubmit={handleReplyFormSubmit}
        className="border-t border-vbs-border bg-vbs-surface2/80 p-4"
        noValidate
      >
        <label
          htmlFor="discussionReplyInput"
          className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text"
        >
          Gửi phản hồi của bạn vào luồng thảo luận
        </label>
        <textarea
          id="discussionReplyInput"
          rows={3}
          maxLength={10000}
          value={replyText}
          onChange={(e) => {
            setReplyText(e.target.value);
            if (replyError) setReplyError(null);
          }}
          disabled={replying}
          placeholder="Nhập nội dung trao đổi chuyên môn, bổ sung tình huống thực tế hoặc câu trả lời..."
          className="w-full rounded-[10px] border border-vbs-borderStrong bg-white p-3 text-[13px] leading-relaxed text-vbs-text transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
        />
        {replyError ? (
          <p className="mt-1 text-[12px] font-medium text-danger" role="alert">
            {replyError}
          </p>
        ) : null}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] text-vbs-faint">
            Tuân thủ quy chuẩn văn hóa doanh nghiệp TKV &amp; ATTT Cấp độ 2.
          </span>
          <button
            type="submit"
            disabled={replying || !replyText.trim()}
            className="vbs-btn vbs-btn-primary min-h-[36px] px-4 py-1.5 text-[13px]"
          >
            {replying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang gửi phản hồi...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Gửi phản hồi
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
