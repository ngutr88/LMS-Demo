'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, MessageSquarePlus, Plus, Tag, X } from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  CreateDiscussionThreadSchema,
  type ClassDto,
  type DiscussionThreadDto,
} from '@lms/shared-types';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import { SUGGESTED_DISCUSSION_TAGS_VN } from './interaction-helpers';

export interface CreateDiscussionModalProps {
  open: boolean;
  classes: readonly ClassDto[];
  defaultClassId: string;
  onClose: () => void;
  onCreated: (createdThread: DiscussionThreadDto, targetClassId: string) => void;
}

export function CreateDiscussionModal({
  open,
  classes,
  defaultClassId,
  onClose,
  onCreated,
}: CreateDiscussionModalProps) {
  const [selectedClassId, setSelectedClassId] = useState(defaultClassId);
  const [postKind, setPostKind] = useState<'QA' | 'DISCUSSION'>('QA');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState<string[]>(['Hỏi đáp bài giảng']);
  const [customTagInput, setCustomTagInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    classId?: string;
    title?: string;
    body?: string;
    tags?: string;
  }>({});

  useEffect(() => {
    if (open) {
      setSelectedClassId(defaultClassId || classes[0]?.id || '');
      setFieldErrors({});
    }
  }, [open, defaultClassId, classes]);

  if (!open) return null;

  const toggleSuggestedTag = (tagValue: string) => {
    setTags((prev) => {
      if (prev.includes(tagValue)) {
        return prev.filter((t) => t !== tagValue);
      }
      if (prev.length >= 10) {
        toast.warning('Đã đạt giới hạn 10 thẻ chủ đề', 'Mỗi câu hỏi gắn tối đa 10 thẻ (tag).');
        return prev;
      }
      return [...prev, tagValue];
    });
    setFieldErrors((prev) => ({ ...prev, tags: undefined }));
  };

  const handleAddCustomTag = () => {
    const cleaned = customTagInput.trim().replace(/^#+/, '').trim();
    if (!cleaned) return;
    if (cleaned.length > 50) {
      setFieldErrors((prev) => ({
        ...prev,
        tags: 'Mỗi thẻ chủ đề không vượt quá 50 ký tự.',
      }));
      return;
    }
    if (tags.some((t) => t.toLocaleLowerCase('vi') === cleaned.toLocaleLowerCase('vi'))) {
      setCustomTagInput('');
      return;
    }
    if (tags.length >= 10) {
      setFieldErrors((prev) => ({
        ...prev,
        tags: 'Tối đa 10 thẻ chủ đề cho một câu hỏi / thảo luận.',
      }));
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setCustomTagInput('');
    setFieldErrors((prev) => ({ ...prev, tags: undefined }));
  };

  const handleRemoveTag = (target: string) => {
    setTags((prev) => prev.filter((item) => item !== target));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (!selectedClassId) {
      setFieldErrors({ classId: 'Vui lòng chọn lớp học để đăng chủ đề thảo luận.' });
      return;
    }

    const parsed = CreateDiscussionThreadSchema.safeParse({
      title,
      body,
      tags,
    });

    if (!parsed.success) {
      const nextErrors: { title?: string; body?: string; tags?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'title' && !nextErrors.title) nextErrors.title = issue.message;
        if (field === 'body' && !nextErrors.body) nextErrors.body = issue.message;
        if (field === 'tags' && !nextErrors.tags) nextErrors.tags = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await apiClient.createClassDiscussion(selectedClassId, {
        title: parsed.data.title,
        body: parsed.data.body,
        tags: parsed.data.tags,
      });

      toast.success(
        postKind === 'QA'
          ? 'Đã gửi câu hỏi tới Giảng viên & lớp học'
          : 'Đã đăng chủ đề thảo luận mới',
        `Chủ đề "${res.data.title}" đã xuất hiện trên diễn đàn lớp học.`
      );

      setTitle('');
      setBody('');
      setCustomTagInput('');
      setTags(['Hỏi đáp bài giảng']);
      onCreated(res.data, selectedClassId);
      onClose();
    } catch (err) {
      const msg = isLmsApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Không thể đăng chủ đề thảo luận. Vui lòng thử lại.';
      toast.error('Đăng chủ đề không thành công', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1.5px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="createDiscussionModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="vbs-card max-h-[92vh] w-full max-w-2xl overflow-y-auto shadow-vbs-lg">
        {/* Header */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-vbs-border bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-brand-50 text-brand">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="createDiscussionModalTitle"
                className="text-[17px] font-bold text-vbs-text"
              >
                Tạo thảo luận / Đặt câu hỏi mới
              </h2>
              <p className="text-[12.5px] text-vbs-muted">
                Trao đổi chuyên môn thực tiễn hoặc gửi câu hỏi để Giảng viên phụ trách lớp giải đáp.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại tạo thảo luận"
            className="inline-grid h-8 w-8 place-items-center rounded-vbs-sm text-vbs-muted transition-colors hover:bg-vbs-bg hover:text-vbs-text"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
          {/* Chọn loại bài đăng trực quan khớp thao-luan.html */}
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-vbs-text">
              Phân loại trao đổi
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setPostKind('QA');
                  if (!tags.includes('Hỏi đáp bài giảng') && tags.length < 10) {
                    setTags((prev) => ['Hỏi đáp bài giảng', ...prev.filter((t) => t !== 'Thảo luận chung')]);
                  }
                }}
                className={cn(
                  'rounded-[10px] border p-3 text-left transition-colors',
                  postKind === 'QA'
                    ? 'border-brand bg-brand-50/70 ring-1 ring-brand/30'
                    : 'border-vbs-border bg-vbs-surface2 hover:border-brand/40'
                )}
              >
                <div className="text-[13.5px] font-bold text-vbs-text">Hỏi đáp Giảng viên</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Đặt câu hỏi chuyên môn theo bài giảng chờ Giảng viên giải đáp chính thức
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPostKind('DISCUSSION');
                  if (!tags.includes('Tình huống thực tế tại mỏ') && tags.length < 10) {
                    setTags((prev) => [
                      'Tình huống thực tế tại mỏ',
                      ...prev.filter((t) => t !== 'Hỏi đáp bài giảng'),
                    ]);
                  }
                }}
                className={cn(
                  'rounded-[10px] border p-3 text-left transition-colors',
                  postKind === 'DISCUSSION'
                    ? 'border-brand bg-brand-50/70 ring-1 ring-brand/30'
                    : 'border-vbs-border bg-vbs-surface2 hover:border-brand/40'
                )}
              >
                <div className="text-[13.5px] font-bold text-vbs-text">Thảo luận kinh nghiệm</div>
                <div className="mt-0.5 text-[12px] text-vbs-muted">
                  Chia sẻ kinh nghiệm vận hành, quản trị sản xuất cùng đồng nghiệp TKV
                </div>
              </button>
            </div>
          </div>

          {/* Chọn lớp học */}
          <div>
            <label
              htmlFor="discussionClassSelect"
              className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
            >
              Lớp học tham gia <span className="text-danger">*</span>
            </label>
            <select
              id="discussionClassSelect"
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setFieldErrors((prev) => ({ ...prev, classId: undefined }));
              }}
              disabled={submitting}
              className="vbs-input"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.code} · {cls.courseTitle ? `${cls.courseTitle} (${cls.name})` : cls.name}
                </option>
              ))}
            </select>
            {fieldErrors.classId ? (
              <p className="mt-1 text-[12px] font-medium text-danger">{fieldErrors.classId}</p>
            ) : null}
          </div>

          {/* Tiêu đề */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="discussionTitleInput"
                className="text-[13px] font-semibold text-vbs-text"
              >
                Tiêu đề câu hỏi / chủ đề thảo luận <span className="text-danger">*</span>
              </label>
              <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                {title.length}/255
              </span>
            </div>
            <input
              id="discussionTitleInput"
              type="text"
              maxLength={255}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              disabled={submitting}
              placeholder="Ví dụ: Quy trình kiểm tra nồng độ khí CH4 trước khi nổ mìn gương lò..."
              className="vbs-input"
            />
            {fieldErrors.title ? (
              <p className="mt-1 text-[12px] font-medium text-danger">{fieldErrors.title}</p>
            ) : null}
          </div>

          {/* Nội dung chi tiết */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="discussionBodyInput"
                className="text-[13px] font-semibold text-vbs-text"
              >
                Nội dung chi tiết <span className="text-danger">*</span>
              </label>
              <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                {body.length}/10.000
              </span>
            </div>
            <textarea
              id="discussionBodyInput"
              rows={5}
              maxLength={10000}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (fieldErrors.body) {
                  setFieldErrors((prev) => ({ ...prev, body: undefined }));
                }
              }}
              disabled={submitting}
              placeholder="Mô tả cụ thể chuyên đề/bài giảng liên quan, thông số tình huống thực tế tại khai trường, phân xưởng hoặc nội dung cần Giảng viên giải đáp..."
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface p-3 text-[13.5px] leading-relaxed text-vbs-text transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
            />
            {fieldErrors.body ? (
              <p className="mt-1 text-[12px] font-medium text-danger">{fieldErrors.body}</p>
            ) : null}
          </div>

          {/* Thẻ chủ đề (tags) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="discussionCustomTagInput"
                className="flex items-center gap-1.5 text-[13px] font-semibold text-vbs-text"
              >
                <Tag className="h-3.5 w-3.5 text-brand" />
                <span>Thẻ chủ đề chuyên môn (tối đa 10 thẻ)</span>
              </label>
              <span className="vbs-tabular text-[11.5px] text-vbs-faint">{tags.length}/10 thẻ</span>
            </div>

            {/* Danh sách thẻ đã chọn */}
            {tags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-2.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-brand/25 bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      disabled={submitting}
                      aria-label={`Xóa thẻ ${tag}`}
                      className="ml-0.5 rounded-full p-0.5 hover:bg-brand/15"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {/* Ô thêm thẻ tùy chỉnh */}
            <div className="flex gap-2">
              <input
                id="discussionCustomTagInput"
                type="text"
                maxLength={50}
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTag();
                  }
                }}
                disabled={submitting}
                placeholder="Nhập thẻ mới rồi nhấn Thêm (ví dụ: Bài 4, An toàn điện mỏ)..."
                className="vbs-input h-9 text-[12.5px]"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                disabled={submitting || !customTagInput.trim()}
                className="vbs-btn vbs-btn-secondary h-9 min-h-0 shrink-0 px-3 text-[12.5px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm thẻ
              </button>
            </div>

            {/* Gợi ý nhanh */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11.5px] text-vbs-faint">Gợi ý nhanh:</span>
              {SUGGESTED_DISCUSSION_TAGS_VN.map((suggested) => {
                const active = tags.includes(suggested);
                return (
                  <button
                    key={suggested}
                    type="button"
                    onClick={() => toggleSuggestedTag(suggested)}
                    disabled={submitting}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors',
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-vbs-border bg-white text-vbs-muted hover:border-brand/40 hover:text-brand'
                    )}
                  >
                    + {suggested}
                  </button>
                );
              })}
            </div>

            {fieldErrors.tags ? (
              <p className="text-[12px] font-medium text-danger">{fieldErrors.tags}</p>
            ) : null}
          </div>

          <footer className="flex items-center justify-end gap-2.5 border-t border-vbs-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="vbs-btn vbs-btn-secondary text-[13px]"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="vbs-btn vbs-btn-primary text-[13px]"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang đăng chủ đề...
                </>
              ) : (
                <>
                  <MessageSquarePlus className="h-4 w-4" />
                  Đăng bài lên diễn đàn
                </>
              )}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
