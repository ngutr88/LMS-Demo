'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lightbulb,
  Loader2,
  PlusCircle,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  EXAM_DIFFICULTIES,
  EXAM_DIFFICULTY_LABELS_VN,
  GenerateAiQuizSchema,
  type ExamDifficulty,
  type GenerateAiQuizResponseDto,
  type GeneratedAiQuestionDraftDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/feedback';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';
import {
  AiProviderBadge,
  AiQuestionDifficultyBadge,
  AiQuestionTypeBadge,
  extractPhase3Error,
  isDraftChoiceCorrect,
  SAMPLE_CURRICULUM_EXCERPTS_VN,
} from './phase3-helpers';

const SUGGESTED_QUIZ_TOPICS_VN = [
  'An toàn khí mỏ & thông gió hầm lò',
  'An toàn điện mỏ hầm lò',
  'Quy chuẩn nổ mìn công nghiệp',
  'Phòng chống cháy nổ & tự cứu mỏ',
  'Vận hành băng tải & trục tải mỏ',
] as const;

export function AiQuizGeneratorTab() {
  const queryClient = useQueryClient();

  const [sourceText, setSourceText] = useState('');
  const [topic, setTopic] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [pdfInfo, setPdfInfo] = useState('');
  const userId = useAuthStore((s) => s.user?.id);
  const activeRole = useAuthStore((s) => s.activeRole);
  const [courseId, setCourseId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<ExamDifficulty>('MEDIUM');
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [isShared, setIsShared] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [generating, setGenerating] = useState<boolean>(false);
  const [result, setResult] = useState<GenerateAiQuizResponseDto | null>(null);
  const [savingDraftIdx, setSavingDraftIdx] = useState<number | null>(null);
  const [manuallySavedMap, setManuallySavedMap] = useState<Record<number, string>>({});

  const busy = generating || extracting || savingDraftIdx !== null;
  const coursesQuery = useQuery({
    queryKey: ['phase3', 'ai-courses', userId, activeRole],
    queryFn: async () => (await apiClient.ai.listCourses()).data,
  });
  const courses = coursesQuery.data ?? [];

  const loadPdf = async (file: File) => {
    if (busy) return;
    if (file.size > 10 * 1024 * 1024) {
      setFormError('Tệp PDF không được vượt quá 10 MB.');
      return;
    }
    setExtracting(true);
    setFormError(null);
    try {
      const { data } = await apiClient.ai.extractPdf(file);
      setSourceText(data.sourceText);
      setTopic(file.name.replace(/\.pdf$/i, '').slice(0, 120));
      setPdfInfo(file.name + ' · ' + data.pageCount + ' trang');
      setResult(null);
    } catch (err) {
      setFormError(extractPhase3Error(err, 'Không thể đọc tệp PDF.').message);
    } finally {
      setExtracting(false);
    }
  };

  const handleApplySample = (sampleIdx: number) => {
    const sample = SAMPLE_CURRICULUM_EXCERPTS_VN[sampleIdx];
    if (!sample) return;
    setResult(null);
    setPdfInfo('');
    setSourceText(sample.text);
    setTopic(sample.topic);
    setFormError(null);
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const parsed = GenerateAiQuizSchema.safeParse({
      sourceText,
      topic,
      courseId: courseId || undefined,
      difficulty,
      questionCount,
      isShared,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ??
          'Vui lòng kiểm tra lại đoạn văn bản giáo trình và thông số cấu hình.'
      );
      return;
    }

    setFormError(null);
    setGenerating(true);
    setResult(null);
    setManuallySavedMap({});

    try {
      const res = await apiClient.ai.generateAiQuestionsFromText(parsed.data);
      setResult(res.data);

      toast.success(
        'Đã tạo ' + res.data.generatedCount + ' câu hỏi nháp',
        'Hãy đối chiếu đáp án và đoạn trích trước khi duyệt từng câu.'
      );
    } catch (err) {
      const extracted = extractPhase3Error(
        err,
        'Không thể sinh câu hỏi từ đoạn văn bản giáo trình này.'
      );
      setFormError(extracted.message);
      toast.error('Sinh câu hỏi AI thất bại', extracted.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSingleDraftToBank = async (
    draft: GeneratedAiQuestionDraftDto,
    idx: number
  ) => {
    if (savingDraftIdx !== null) return;
    setSavingDraftIdx(idx);
    try {
      const created = await apiClient.createExamQuestion({
        topic: draft.topic,
        type: draft.type,
        difficulty: draft.difficulty,
        stem: draft.stem,
        choices: draft.choices ?? [],
        matchingPairs: draft.matchingPairs ?? [],
        correctAnswer: draft.correctAnswer,
        explanation: draft.explanation ?? undefined,
        points: draft.points || 1,
        courseId: draft.courseId ?? undefined,
        isShared: draft.isShared ?? false,
        partialCredit: draft.partialCredit ?? true,
      });
      setManuallySavedMap((prev) => ({ ...prev, [idx]: created.data.id }));
      void queryClient.invalidateQueries({ queryKey: ['ops-exam-questions'] });
      toast.success(
        `Đã lưu Câu #${idx + 1} vào Ngân hàng đề`,
        `Chuyên đề: ${draft.topic}`
      );
    } catch (err) {
      const extracted = extractPhase3Error(
        err,
        'Không thể lưu câu hỏi này vào Ngân hàng đề thi.'
      );
      toast.error('Lưu câu hỏi thất bại', extracted.message);
    } finally {
      setSavingDraftIdx(null);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Cột trái: Form cấu hình & Đoạn văn bản Giáo trình / Quy chuẩn nguồn */}
      <section className="vbs-card p-5 xl:col-span-5">
        <div className="border-b border-vbs-border pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <Wand2 className="h-5 w-5 text-brand" />
              Cấu hình Sinh Câu hỏi từ Giáo trình
            </h2>
            <Badge variant="brand">AI nội bộ</Badge>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-vbs-muted">
            Chọn PDF có lớp văn bản hoặc dán nội dung giáo trình. Kiểm tra phần trích xuất trước khi tạo câu hỏi nháp.
          </p>
        </div>

        <form onSubmit={(e) => void handleGenerate(e)} className="mt-4 space-y-4">
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/35 bg-danger-50 p-3 text-[12.5px]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
              <span className="font-medium text-danger">{formError}</span>
            </div>
          ) : null}

          <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div>
            <label htmlFor="ai-quiz-pdf" className="text-[13px] font-semibold text-vbs-text">
              Đọc giáo trình PDF
            </label>
            <input id="ai-quiz-pdf" type="file" accept="application/pdf,.pdf"
              className="mt-1 block w-full text-[13px] text-vbs-muted file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void loadPdf(file);
              }}
            />
            <p role="status" className="mt-1 break-words text-xs text-vbs-muted">
              {extracting ? 'Đang đọc PDF…' : pdfInfo || 'Tối đa 10 MB, 100 trang và 50.000 ký tự. Chưa hỗ trợ nhận dạng chữ từ ảnh.'}
            </p>
          </div>
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
              <label
                htmlFor="ai-quiz-source-text"
                className="text-[13px] font-semibold text-vbs-text"
              >
                Đoạn văn bản quy chuẩn / giáo trình nguồn <span className="text-danger">*</span>
              </label>
              <span className="vbs-tabular text-[11.5px] text-vbs-faint">
                {formatNumberVN(sourceText.trim().length, 0)} / 50.000 ký tự
              </span>
            </div>

            <div className="mb-2 flex flex-wrap gap-1.5">
              {SAMPLE_CURRICULUM_EXCERPTS_VN.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleApplySample(idx)}
                  className="inline-flex items-center gap-1 rounded-md border border-vbs-border bg-vbs-surface2 px-2.5 py-1 text-[11.5px] font-medium text-vbs-muted transition-colors hover:border-brand hover:bg-brand-50 hover:text-brand"
                >
                  <FileText className="h-3 w-3" />
                  Mẫu {idx + 1}: {sample.topic}
                </button>
              ))}
            </div>

            <textarea
              id="ai-quiz-source-text"
              rows={8}
              maxLength={50000}
              value={sourceText}
              onChange={(e) => {
                setPdfInfo('');
                setResult(null);
                setSourceText(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Dán đoạn trích giáo trình, điều khoản quy chuẩn kỹ thuật an toàn khai thác mỏ (tối thiểu 20 ký tự)..."
              className="vbs-input h-auto py-2.5 text-[13px] leading-relaxed"
            />
          </div>

          {/* Chuyên đề câu hỏi */}
          <div>
            <label
              htmlFor="ai-quiz-topic"
              className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
            >
              Chuyên đề câu hỏi <span className="text-danger">*</span>
            </label>
            <input
              id="ai-quiz-topic"
              type="text"
              maxLength={120}
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="VD: An toàn khí mỏ & thông gió hầm lò"
              className="vbs-input text-[13px]"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {SUGGESTED_QUIZ_TOPICS_VN.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                    topic === t
                      ? 'bg-brand text-white'
                      : 'bg-[#EEF1F6] text-vbs-muted hover:bg-brand-50 hover:text-brand'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Chọn Khóa học */}
          <div>
            <label
              htmlFor="ai-quiz-course"
              className="mb-1.5 block text-[13px] font-semibold text-vbs-text"
            >
              Khóa học gắn kèm (tùy chọn)
            </label>
            <select
              id="ai-quiz-course"
              value={courseId}
              onChange={(e) => { setCourseId(e.target.value); setResult(null); }}
              className="vbs-input text-[13px]"
            >
              <option value="">Không gắn cố định (Dùng chung theo chuyên đề)</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.title}
                </option>
              ))}
            </select>
          </div>

          {/* Độ khó & Số lượng câu hỏi (1..10) */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-[13px] font-semibold text-vbs-text">
                Mức độ khó <span className="text-danger">*</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-1">
                {EXAM_DIFFICULTIES.map((diff) => {
                  const active = difficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setDifficulty(diff)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-[7px] py-1.5 text-[12.5px] font-semibold transition-colors',
                        active
                          ? 'bg-brand text-white shadow-sm'
                          : 'text-vbs-muted hover:text-brand'
                      )}
                    >
                      {EXAM_DIFFICULTY_LABELS_VN[diff]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-quiz-count"
                className="mb-1.5 flex items-center justify-between text-[13px] font-semibold text-vbs-text"
              >
                <span>
                  Số lượng câu (<span className="vbs-tabular">1..10</span>)
                </span>
                <span className="vbs-tabular font-bold text-brand">
                  {formatNumberVN(questionCount, 0)} câu
                </span>
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="ai-quiz-count"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-brand"
                />
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={questionCount}
                  onChange={(e) => {
                    const val = Math.min(10, Math.max(1, Number(e.target.value) || 1));
                    setQuestionCount(val);
                  }}
                  aria-label="Nhập số lượng câu hỏi từ 1 đến 10"
                  className="vbs-input vbs-tabular h-9 w-16 px-2 text-center font-bold"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-vbs-text">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => { setIsShared(e.target.checked); setResult(null); }}
              className="h-4 w-4 rounded accent-brand"
            />
            <span>Chia sẻ câu đã duyệt vào kho dùng chung</span>
          </label>
          </fieldset>

          <button
            type="submit"
            disabled={busy}
            className="vbs-btn vbs-btn-primary w-full py-2.5 text-[14px]"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang phân tích giáo trình & sinh {formatNumberVN(questionCount, 0)} câu hỏi...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Tạo tối đa {formatNumberVN(questionCount, 0)} câu hỏi nháp
              </>
            )}
          </button>
        </form>
      </section>

      {/* Cột phải: Xem trước toàn bộ Câu hỏi, Phương án đúng & Lời giải thích */}
      <section className="vbs-card flex flex-col overflow-hidden xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border bg-vbs-surface2 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
              <BookOpen className="h-5 w-5 text-accent" />
              Xem trước Bộ Câu hỏi & Giải thích Đáp án
            </h2>
            <p className="mt-0.5 text-[12px] text-vbs-muted">
              Đối chiếu đáp án đúng và căn cứ quy chuẩn trước khi đưa vào kỳ thi sát hạch chính thức
            </p>
          </div>

          {result ? (
            <div className="flex flex-wrap items-center gap-2">
              <AiProviderBadge mode={result.providerMode} />
              <Link
                href="/ops/question-bank"
                className="inline-flex items-center gap-1 rounded-lg border border-brand/25 bg-white px-2.5 py-1 text-[12px] font-semibold text-brand transition-colors hover:bg-brand-50"
              >
                Mở Ngân hàng đề
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {!result ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title="Chưa có bộ câu hỏi nào được sinh trong phiên này"
              description="Nhập hoặc chọn đoạn giáo trình mẫu ở khung bên trái, thiết lập độ khó, số lượng câu (1..10) và nhấn nút Sinh câu hỏi để xem trước tại đây."
            />
          ) : (
            <div className="space-y-4">
              {/* Tóm tắt kết quả lượt sinh */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-vbs border border-brand/20 bg-brand-50/55 px-4 py-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  <span>
                    Đã sinh{' '}
                    <strong className="vbs-tabular font-bold text-brand">
                      {formatNumberVN(result.generatedCount, 0)}
                    </strong>{' '}
                    câu hỏi cho chuyên đề{' '}
                    <strong className="font-semibold text-vbs-text">
                      {result.topic || topic}
                    </strong>
                  </span>
                </div>
                <Badge variant="warning">
                  Đã duyệt {Object.keys(manuallySavedMap).length}/{result.generatedCount}
                </Badge>
              </div>

              {/* Danh sách từng câu hỏi và giải thích */}
              {result.drafts.map((draft, idx) => {
                const persistedId = draft.savedQuestionId ?? manuallySavedMap[idx] ?? null;
                return (
                  <article
                    key={idx}
                    className="rounded-vbs border border-vbs-border bg-vbs-surface p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vbs-border pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="vbs-tabular rounded-md bg-brand px-2.5 py-0.5 text-[12px] font-bold text-white">
                          Câu #{idx + 1}
                        </span>
                        <AiQuestionTypeBadge type={draft.type} />
                        <AiQuestionDifficultyBadge difficulty={draft.difficulty} />
                        <span className="vbs-tabular text-[12px] font-semibold text-vbs-muted">
                          {formatNumberVN(draft.points, 1)} điểm
                        </span>
                      </div>

                      {persistedId ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Đã lưu vào ngân hàng đề
                        </Badge>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveSingleDraftToBank(draft, idx)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-50/70 px-3 py-1 text-[12px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white disabled:opacity-50"
                        >
                          {savingDraftIdx === idx ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Đang lưu...
                            </>
                          ) : (
                            <>
                              <PlusCircle className="h-3.5 w-3.5" />
                              Duyệt và lưu vào ngân hàng đề
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Câu dẫn (stem) */}
                    <p className="mt-3 text-[14px] font-semibold leading-relaxed text-vbs-text">
                      {draft.stem}
                    </p>

                    {/* Phương án trắc nghiệm (choices) */}
                    {draft.choices && draft.choices.length > 0 ? (
                      <ul className="mt-3 space-y-2">
                        {draft.choices.map((choice) => {
                          const isCorrect = isDraftChoiceCorrect(draft, choice.id);
                          return (
                            <li
                              key={choice.id}
                              className={cn(
                                'flex items-start justify-between gap-3 rounded-[9px] border px-3.5 py-2.5 text-[13px]',
                                isCorrect
                                  ? 'border-success/45 bg-success-50/80 font-semibold text-vbs-text'
                                  : 'border-vbs-border bg-vbs-surface2 text-vbs-text'
                              )}
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={cn(
                                    'mt-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold uppercase',
                                    isCorrect
                                      ? 'bg-success text-white'
                                      : 'bg-[#E2E8F0] text-vbs-muted'
                                  )}
                                >
                                  {choice.id}
                                </span>
                                <span>{choice.text}</span>
                              </div>
                              {isCorrect ? (
                                <Badge variant="success" className="shrink-0">
                                  Đáp án đúng
                                </Badge>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}

                    {/* Cặp ghép đôi (nếu có) */}
                    {draft.matchingPairs && draft.matchingPairs.length > 0 ? (
                      <div className="mt-3 space-y-1.5">
                        {draft.matchingPairs.map((pair) => (
                          <div
                            key={pair.id}
                            className="grid grid-cols-2 gap-3 rounded-[8px] border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12.5px]"
                          >
                            <div className="font-medium text-vbs-text">{pair.left}</div>
                            <div className="font-semibold text-brand">→ {pair.right}</div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Giải thích đáp án & Đoạn trích nguồn */}
                    {draft.explanation || draft.sourceExcerpt ? (
                      <div className="mt-3.5 space-y-2 rounded-[10px] border border-accent/30 bg-accent-50/55 p-3.5 text-[12.5px]">
                        {draft.explanation ? (
                          <div className="flex items-start gap-2">
                            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#A87114]" />
                            <div>
                              <span className="font-bold text-[#8B5D0E]">
                                Giải thích đáp án:{' '}
                              </span>
                              <span className="leading-relaxed text-vbs-text">
                                {draft.explanation}
                              </span>
                            </div>
                          </div>
                        ) : null}
                        {draft.sourceExcerpt ? (
                          <blockquote className="border-l-2 border-accent pl-2.5 text-[12px] italic text-vbs-muted">
                            Căn cứ giáo trình: &ldquo;{draft.sourceExcerpt}&rdquo;
                          </blockquote>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
