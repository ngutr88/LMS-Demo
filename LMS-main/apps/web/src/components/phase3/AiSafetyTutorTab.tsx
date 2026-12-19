'use client';

import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Bot,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  AskAiTutorSchema,
  type AskAiTutorResponseDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatNumberVN, formatTimeVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  AI_TUTOR_STARTER_QUESTIONS_VN,
  AiProviderBadge,
  extractPhase3Error,
  formatRelevancePctVN,
  SafeMarkdownView,
} from './phase3-helpers';

interface TutorConversationTurn {
  id: string;
  question: string;
  topic?: string | null;
  courseTitle?: string | null;
  askedAt: string;
  response?: AskAiTutorResponseDto;
  error?: string;
  pending: boolean;
}

export function AiSafetyTutorTab() {
  const [questionInput, setQuestionInput] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [turns, setTurns] = useState<TutorConversationTurn[]>([]);
  const [isAsking, setIsAsking] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const userId = useAuthStore((s) => s.user?.id);
  const activeRole = useAuthStore((s) => s.activeRole);
  const coursesQuery = useQuery({
    queryKey: ['phase3', 'ai-courses', userId, activeRole],
    queryFn: async () => (await apiClient.ai.listCourses()).data,
  });

  const courses = coursesQuery.data ?? [];

  const scrollToBottom = () => {
    window.setTimeout(() => {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  };

  const submitTutorQuestion = async (rawQuestion: string, customTopic?: string) => {
    if (isAsking) return;
    const effectiveTopic = (customTopic ?? topicInput).trim();
    const parsed = AskAiTutorSchema.safeParse({
      question: rawQuestion,
      courseId: selectedCourseId || undefined,
      topic: effectiveTopic || undefined,
    });

    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? 'Vui lòng nhập câu hỏi hợp lệ (tối thiểu 3 ký tự).'
      );
      return;
    }

    setValidationError(null);
    const turnId = `tutor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const matchedCourse = courses.find((c) => c.id === selectedCourseId);

    const newTurn: TutorConversationTurn = {
      id: turnId,
      question: parsed.data.question,
      topic: parsed.data.topic ?? null,
      courseTitle: matchedCourse ? `${matchedCourse.code} — ${matchedCourse.title}` : null,
      askedAt: new Date().toISOString(),
      pending: true,
    };

    setTurns((prev) => [...prev, newTurn]);
    setQuestionInput('');
    if (customTopic) {
      setTopicInput(customTopic);
    }
    setIsAsking(true);
    scrollToBottom();

    try {
      const res = await apiClient.ai.askAiTutor(parsed.data);
      setTurns((prev) =>
        prev.map((item) =>
          item.id === turnId
            ? {
                ...item,
                pending: false,
                response: res.data,
              }
            : item
        )
      );
      scrollToBottom();
    } catch (err) {
      const extracted = extractPhase3Error(
        err,
        'Không thể kết nối Trợ giảng AI nội bộ. Vui lòng thử lại.'
      );
      setTurns((prev) =>
        prev.map((item) =>
          item.id === turnId
            ? {
                ...item,
                pending: false,
                error: extracted.message,
              }
            : item
        )
      );
      toast.error('Trợ giảng AI tạm thời gián đoạn', extracted.message);
    } finally {
      setIsAsking(false);
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitTutorQuestion(questionInput);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitTutorQuestion(questionInput);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {/* Cột trái: Ngữ cảnh học liệu & Gợi ý tra cứu nhanh Quy chuẩn An toàn Mỏ */}
      <aside className="space-y-4 xl:col-span-4">
        <div className="vbs-card p-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-brand text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-vbs-text">
                Trợ giảng AI Quy chuẩn An toàn Mỏ
              </h2>
              <p className="mt-0.5 text-[12px] leading-relaxed text-vbs-muted">
                Tra cứu trong các khóa học bạn được phép xem. Luôn đối chiếu bản gốc và hỏi giảng viên khi cần xác nhận.
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" />
              Tra cứu nội bộ
            </Badge>
            <Badge variant="brand">Có trích dẫn điều khoản</Badge>
          </div>

          <div className="mt-4 space-y-3 border-t border-vbs-border pt-3.5">
            <div>
              <label
                htmlFor="ai-tutor-course-select"
                className="mb-1 block text-[12.5px] font-medium text-vbs-muted"
              >
                Phạm vi khóa học tra cứu (tùy chọn)
              </label>
              <select
                id="ai-tutor-course-select"
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="vbs-input h-9 text-[13px]"
              >
                <option value="">Tất cả khóa học được phép xem</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} — {course.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ai-tutor-topic-input"
                className="mb-1 block text-[12.5px] font-medium text-vbs-muted"
              >
                Chuyên đề trọng tâm (tùy chọn)
              </label>
              <input
                id="ai-tutor-topic-input"
                type="text"
                maxLength={150}
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="VD: Khí Mê-tan CH4, Nổ mìn, Điện phòng nổ..."
                className="vbs-input h-9 text-[13px]"
              />
            </div>
          </div>
        </div>

        {/* Các chủ đề câu hỏi mẫu 1 chạm */}
        <div className="vbs-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-[13.5px] font-bold text-vbs-text">
              <HelpCircle className="h-4 w-4 text-accent" />
              Câu hỏi mẫu Quy chuẩn ATLĐ
            </h3>
            {turns.length > 0 ? (
              <button
                type="button"
                onClick={() => setTurns([])}
                disabled={isAsking}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-vbs-muted transition-colors hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Làm mới phiên
              </button>
            ) : null}
          </div>

          <div className="mt-3 space-y-2">
            {AI_TUTOR_STARTER_QUESTIONS_VN.map((starter, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isAsking}
                onClick={() => void submitTutorQuestion(starter.question, starter.topic)}
                className="group w-full rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3 text-left transition-colors hover:border-brand hover:bg-brand-50/60 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-brand">{starter.topic}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-vbs-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                </div>
                <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-vbs-text">
                  {starter.question}
                </p>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Cột phải: Luồng Hỏi đáp RAG, Thẻ Trích dẫn Nguồn Học liệu & Gợi ý Tiếp theo */}
      <section className="vbs-card flex min-h-[560px] flex-col overflow-hidden xl:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border bg-vbs-surface2 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <span className="text-[14px] font-bold text-vbs-text">
              Phiên hỏi đáp Trợ giảng AI VBS
            </span>
          </div>
          <span className="text-[12px] text-vbs-muted">
            Nhấn <kbd className="rounded border border-vbs-border bg-white px-1.5 py-0.5 font-mono text-[11px]">Enter</kbd> để gửi · <kbd className="rounded border border-vbs-border bg-white px-1.5 py-0.5 font-mono text-[11px]">Shift + Enter</kbd> xuống dòng
          </span>
        </div>

        {/* Vùng hiển thị hội thoại */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {turns.length === 0 ? (
            <div className="mx-auto my-8 max-w-lg text-center">
              <div className="mx-auto mb-3.5 grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand">
                <MessageSquarePlus className="h-6 w-6" />
              </div>
              <h3 className="text-[16px] font-bold text-vbs-text">
                Đặt câu hỏi về Quy chuẩn An toàn Mỏ & Nghiệp vụ TKV
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-vbs-muted">
                Trợ giảng sẽ hiển thị nguồn và trích dẫn khi có học liệu phù hợp. Các tài liệu mẫu đang chờ VBS thẩm định.
              </p>
            </div>
          ) : (
            turns.map((turn) => (
              <div key={turn.id} className="space-y-3.5">
                {/* Câu hỏi của Học viên */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-4 py-3 text-white shadow-sm">
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-white/80">
                      <span className="inline-flex items-center gap-1 font-semibold text-white">
                        <User className="h-3 w-3" />
                        Câu hỏi của bạn
                      </span>
                      <span>· {formatTimeVN(turn.askedAt)}</span>
                      {turn.topic ? (
                        <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10.5px]">
                          {turn.topic}
                        </span>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                      {turn.question}
                    </p>
                    {turn.courseTitle ? (
                      <div className="mt-1.5 text-[11px] text-white/75">
                        Khóa học: {turn.courseTitle}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Phản hồi của Trợ giảng AI */}
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-50 text-[#A87114] ring-1 ring-accent/30">
                    <Bot className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    {turn.pending ? (
                      <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-3.5">
                        <div className="flex items-center gap-2.5 text-[13px] font-medium text-brand">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Đang truy xuất kho giáo trình nội bộ VBS & tổng hợp trích dẫn...
                        </div>
                      </div>
                    ) : turn.error ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-vbs border border-danger/35 bg-danger-50 px-4 py-3 text-[13px]"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                        <div>
                          <div className="font-semibold text-danger">
                            Không thể nhận phản hồi từ Trợ giảng AI
                          </div>
                          <div className="mt-0.5 text-vbs-text">{turn.error}</div>
                          <button
                            type="button"
                            onClick={() =>
                              void submitTutorQuestion(turn.question, turn.topic ?? undefined)
                            }
                            className="mt-2 text-[12px] font-semibold text-brand underline hover:text-brand-700"
                          >
                            Gửi lại câu hỏi này
                          </button>
                        </div>
                      </div>
                    ) : turn.response ? (
                      <div className="space-y-3">
                        {/* Nội dung câu trả lời Markdown sạch */}
                        <div className="rounded-vbs border border-vbs-border bg-vbs-surface p-4">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[12.5px] font-bold text-brand">
                                Trợ giảng AI VBS–TKV
                              </span>
                              <AiProviderBadge mode={turn.response.providerMode} />
                            </div>
                            <div className="vbs-tabular text-[11.5px] text-vbs-faint">
                              {typeof turn.response.latencyMs === 'number'
                                ? `${formatNumberVN(turn.response.latencyMs, 0)} ms · `
                                : ''}
                              {formatTimeVN(turn.response.answeredAt)}
                            </div>
                          </div>

                          <SafeMarkdownView content={turn.response.answerMarkdown} />
                        </div>

                        {/* Thẻ Trích dẫn Nguồn Học liệu (citations) */}
                        {turn.response.citations && turn.response.citations.length > 0 ? (
                          <div className="rounded-vbs border border-brand/20 bg-brand-50/45 p-3.5">
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-brand">
                                <BookMarked className="h-4 w-4" />
                                Nguồn giáo trình & điều khoản trích dẫn (
                                {formatNumberVN(turn.response.citations.length, 0)})
                              </span>
                            </div>

                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {turn.response.citations.map((cite) => (
                                <article
                                  key={cite.chunkId}
                                  className="flex flex-col justify-between rounded-[10px] border border-vbs-border bg-white p-3"
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-vbs-text">
                                        <FileText className="h-3.5 w-3.5 shrink-0 text-brand" />
                                        <span className="line-clamp-1" title={cite.sourceTitle}>
                                          {cite.sourceTitle}
                                        </span>
                                      </div>
                                      <Badge variant="brand" className="shrink-0 px-2 py-0 text-[10.5px]">
                                        Khớp từ khóa {formatRelevancePctVN(cite.relevanceScore)}
                                      </Badge>
                                    </div>

                                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                                      <span className="rounded bg-accent-50 px-2 py-0.5 font-semibold text-[#A87114]">
                                        {cite.sectionRef}
                                      </span>
                                      {cite.documentCode ? (
                                        <span className="font-mono text-[11px] text-vbs-faint">
                                          Mã TL: {cite.documentCode}
                                        </span>
                                      ) : null}
                                    </div>

                                    <blockquote className="mt-2 border-l-2 border-brand/40 pl-2.5 text-[12px] leading-relaxed text-vbs-muted">
                                      &ldquo;{cite.excerpt}&rdquo;
                                    </blockquote>
                                  </div>
                                </article>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {/* Các câu hỏi gợi ý tiếp theo (followUpSuggestions) */}
                        {turn.response.followUpSuggestions &&
                        turn.response.followUpSuggestions.length > 0 ? (
                          <div className="space-y-1.5">
                            <div className="text-[12px] font-semibold text-vbs-muted">
                              Câu hỏi gợi ý đào sâu tiếp theo:
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {turn.response.followUpSuggestions.map((suggestion, sIdx) => (
                                <button
                                  key={sIdx}
                                  type="button"
                                  disabled={isAsking}
                                  onClick={() => void submitTutorQuestion(suggestion)}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-white px-3 py-1.5 text-left text-[12px] font-medium text-brand transition-colors hover:border-brand hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-55'
                                  )}
                                >
                                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
                                  <span>{suggestion}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Ô nhập câu hỏi Composer */}
        <form
          onSubmit={handleFormSubmit}
          className="border-t border-vbs-border bg-vbs-surface2 p-4"
        >
          {validationError ? (
            <p role="alert" className="mb-2 text-[12.5px] font-medium text-danger">
              {validationError}
            </p>
          ) : null}

          <div className="flex items-end gap-2.5">
            <div className="flex-1">
              <label htmlFor="ai-tutor-composer" className="sr-only">
                Nhập câu hỏi tra cứu quy chuẩn an toàn lao động
              </label>
              <textarea
                id="ai-tutor-composer"
                rows={2}
                maxLength={2000}
                value={questionInput}
                onChange={(e) => {
                  setQuestionInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={handleKeyDown}
                disabled={isAsking}
                placeholder="Nhập câu hỏi về quy chuẩn an toàn lao động mỏ, quy trình vận hành thiết bị, bài giảng..."
                className="vbs-input h-auto min-h-[56px] resize-none py-2.5 text-[13.5px]"
              />
            </div>

            <button
              type="submit"
              disabled={isAsking || !questionInput.trim()}
              className="vbs-btn vbs-btn-primary h-[56px] shrink-0 px-5"
            >
              {isAsking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang tra cứu
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Hỏi Trợ giảng
                </>
              )}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
