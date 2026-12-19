'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkPlus,
  Clock,
  Edit3,
  Save,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import type { LessonNoteDto } from '@lms/shared-types';
import { formatDateTimeVN } from '@lms/design-tokens';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';

export interface LessonNotesPanelProps {
  classId: string;
  enrollmentId: string;
  lessonId: string;
  currentVideoSeconds: number;
  hasVideo?: boolean;
  onJumpToTimestamp?: (seconds: number) => void;
}

function formatTimestampBadge(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || sec < 0) return '';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LessonNotesPanel({
  classId,
  enrollmentId,
  lessonId,
  currentVideoSeconds,
  hasVideo = true,
  onJumpToTimestamp,
}: LessonNotesPanelProps) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [attachTimestamp, setAttachTimestamp] = useState(true);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');

  const notesQueryKey = ['learner', 'lesson-notes', classId, lessonId] as const;

  const notesQuery = useQuery({
    queryKey: notesQueryKey,
    queryFn: () => apiClient.listLessonNotes(classId, lessonId),
    enabled: Boolean(classId && lessonId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiClient.createLessonNote({
        enrollmentId,
        lessonId,
        videoTimestampSec:
          hasVideo && attachTimestamp ? Math.max(0, Math.floor(currentVideoSeconds)) : null,
        content: content.trim(),
      }),
    onSuccess: () => {
      setContent('');
      void queryClient.invalidateQueries({ queryKey: notesQueryKey });
      toast.success('Đã lưu ghi chú cá nhân');
    },
    onError: (err) => {
      toast.error(
        'Không thể tạo ghi chú',
        isLmsApiError(err) ? err.message : 'Vui lòng thử lại sau.'
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ noteId, nextContent }: { noteId: string; nextContent: string }) =>
      apiClient.updateLessonNote(noteId, { content: nextContent.trim() }),
    onSuccess: () => {
      setEditingNoteId(null);
      setEditingContent('');
      void queryClient.invalidateQueries({ queryKey: notesQueryKey });
      toast.success('Đã cập nhật ghi chú');
    },
    onError: (err) => {
      toast.error(
        'Không thể cập nhật ghi chú',
        isLmsApiError(err) ? err.message : 'Vui lòng thử lại sau.'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (noteId: string) => apiClient.deleteLessonNote(noteId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notesQueryKey });
      toast.success('Đã xóa ghi chú');
    },
    onError: (err) => {
      toast.error(
        'Không thể xóa ghi chú',
        isLmsApiError(err) ? err.message : 'Vui lòng thử lại sau.'
      );
    },
  });

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      toast.warning('Vui lòng nhập nội dung ghi chú trước khi lưu.');
      return;
    }
    createMutation.mutate();
  };

  const startEdit = (note: LessonNoteDto) => {
    setEditingNoteId(note.id);
    setEditingContent(note.content);
  };

  const notes = notesQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {/* Form tạo ghi chú mới gắn mốc giây */}
      <form
        onSubmit={handleSubmitNew}
        className="rounded-[10px] border border-vbs-border bg-vbs-surface2 p-4"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="lesson-note-input" className="text-[13.5px] font-bold text-vbs-text">
            Thêm ghi chú mới cho bài học
          </label>
          {hasVideo ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-vbs-muted">
              <input
                type="checkbox"
                checked={attachTimestamp}
                onChange={(e) => setAttachTimestamp(e.target.checked)}
                className="accent-brand"
              />
              <span>
                Gắn mốc video hiện tại (
                <strong className="vbs-tabular text-brand">
                  {formatTimestampBadge(currentVideoSeconds)}
                </strong>
                )
              </span>
            </label>
          ) : null}
        </div>

        <textarea
          id="lesson-note-input"
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Ghi lại ý chính, công thức, ngưỡng quy chuẩn ATLĐ hoặc câu hỏi cần ôn tập..."
          className="w-full rounded-[9px] border border-vbs-border bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text placeholder:text-vbs-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
        />

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-[11.5px] text-vbs-faint">
            Ghi chú chỉ hiển thị riêng cho tài khoản của bạn.
          </span>
          <button
            type="submit"
            disabled={createMutation.isPending || !content.trim()}
            className="vbs-btn vbs-btn-primary px-3.5 py-1.5 text-[12.5px] disabled:opacity-50"
          >
            <BookmarkPlus className="h-4 w-4" />
            {createMutation.isPending ? 'Đang lưu...' : 'Lưu ghi chú'}
          </button>
        </div>
      </form>

      {/* Danh sách ghi chú đã lưu */}
      {notesQuery.isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : notes.length === 0 ? (
        <EmptyState
          icon={<StickyNote className="h-5 w-5" />}
          title="Chưa có ghi chú nào trong bài học này"
          description="Tạo ghi chú gắn mốc thời gian video để dễ dàng tra cứu lại kiến thức quan trọng khi ôn thi."
        />
      ) : (
        <ul className="space-y-2.5">
          {notes.map((note) => {
            const isEditing = editingNoteId === note.id;
            const hasTs = note.videoTimestampSec !== null && note.videoTimestampSec !== undefined;

            return (
              <li
                key={note.id}
                className="rounded-[10px] border border-vbs-border bg-vbs-surface p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {hasTs ? (
                      <button
                        type="button"
                        onClick={() => onJumpToTimestamp?.(note.videoTimestampSec!)}
                        title="Nhảy tới mốc thời gian này trên video"
                        className="vbs-tabular inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11.5px] font-bold text-brand transition-colors hover:bg-brand hover:text-white"
                      >
                        <Clock className="h-3 w-3" />
                        {formatTimestampBadge(note.videoTimestampSec)}
                      </button>
                    ) : null}
                    <span className="text-[11.5px] text-vbs-faint">
                      Cập nhật: {formatDateTimeVN(note.updatedAt || note.createdAt)}
                    </span>
                  </div>

                  {!isEditing ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        aria-label="Chỉnh sửa ghi chú"
                        className="rounded-md p-1.5 text-vbs-muted transition-colors hover:bg-vbs-bg hover:text-brand"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(note.id)}
                        aria-label="Xóa ghi chú"
                        className="rounded-md p-1.5 text-vbs-muted transition-colors hover:bg-danger-50 hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={3}
                      value={editingContent}
                      onChange={(e) => setEditingContent(e.target.value)}
                      className="w-full rounded-[8px] border border-brand/40 bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setEditingContent('');
                        }}
                        className="vbs-btn vbs-btn-secondary px-2.5 py-1 text-[12px]"
                      >
                        <X className="h-3.5 w-3.5" />
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={updateMutation.isPending || !editingContent.trim()}
                        onClick={() =>
                          updateMutation.mutate({ noteId: note.id, nextContent: editingContent })
                        }
                        className="vbs-btn vbs-btn-primary px-2.5 py-1 text-[12px]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Lưu thay đổi
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-vbs-text">
                    {note.content}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
