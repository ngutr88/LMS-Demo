'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  Loader2,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  EXAM_DIFFICULTIES,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_QUESTION_TYPES,
  type CourseDto,
  type ExamDifficulty,
  type ExamMatrixRuleInputDto,
  type ExamPaperDto,
  type ExamQuestionDto,
  type ExamQuestionType,
  type GenerateExamPapersResponseDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { extractOpsError } from '@/components/ops/OpsUi';

export interface MatrixPaperGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  courses: CourseDto[];
  allQuestions: ExamQuestionDto[];
  existingTopics: string[];
  onGenerated: (response: GenerateExamPapersResponseDto) => void;
}

interface MatrixRuleDraft {
  uid: string;
  topic: string;
  difficulty: ExamDifficulty | '';
  type: ExamQuestionType | '';
  count: string;
}

function createRuleDraft(
  partial?: Partial<Omit<MatrixRuleDraft, 'uid'>>
): MatrixRuleDraft {
  return {
    uid: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    topic: partial?.topic ?? '',
    difficulty: partial?.difficulty ?? '',
    type: partial?.type ?? '',
    count: partial?.count ?? '2',
  };
}

export function MatrixPaperGeneratorModal({
  open,
  onClose,
  courses,
  allQuestions,
  existingTopics,
  onGenerated,
}: MatrixPaperGeneratorModalProps) {
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [paperCount, setPaperCount] = useState('2');
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleChoices, setShuffleChoices] = useState(true);
  const [rules, setRules] = useState<MatrixRuleDraft[]>(() => [
    createRuleDraft({ difficulty: 'EASY', count: '2' }),
    createRuleDraft({ difficulty: 'MEDIUM', count: '2' }),
    createRuleDraft({ difficulty: 'HARD', count: '1' }),
  ]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);
    if (allQuestions.length > 0 && allQuestions.length < 5) {
      setRules([createRuleDraft({ count: String(Math.max(1, allQuestions.length)) })]);
    }
  }, [open, allQuestions.length]);

  const scopedQuestions = useMemo(() => {
    if (!courseId) return allQuestions;
    return allQuestions.filter((q) => !q.courseId || q.courseId === courseId);
  }, [allQuestions, courseId]);

  const countMatchingPool = (rule: MatrixRuleDraft): number => {
    return scopedQuestions.filter((q) => {
      if (rule.topic && q.topic !== rule.topic) return false;
      if (rule.difficulty && q.difficulty !== rule.difficulty) return false;
      if (rule.type && q.type !== rule.type) return false;
      return true;
    }).length;
  };

  const totalQuestionsPerPaper = useMemo(
    () =>
      rules.reduce((sum, r) => {
        const n = Number(r.count);
        return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
      }, 0),
    [rules]
  );

  const addRule = () => {
    setRules((prev) => [...prev, createRuleDraft({ count: '1' })]);
    setValidationError(null);
  };

  const removeRule = (uid: string) => {
    setRules((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.uid !== uid)));
    setValidationError(null);
  };

  const updateRule = (uid: string, patch: Partial<Omit<MatrixRuleDraft, 'uid'>>) => {
    setRules((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
    setValidationError(null);
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const numericPaperCount = Math.floor(Number(paperCount));
      if (!Number.isFinite(numericPaperCount) || numericPaperCount < 1 || numericPaperCount > 10) {
        setValidationError('Số lượng mã đề sinh một lượt phải nằm trong khoảng từ 1 đến 10 đề.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const parsedRules: ExamMatrixRuleInputDto[] = [];
      for (let i = 0; i < rules.length; i += 1) {
        const r = rules[i];
        const cnt = Math.floor(Number(r.count));
        if (!Number.isFinite(cnt) || cnt < 1 || cnt > 100) {
          setValidationError(`Quy tắc #${i + 1}: Số câu hỏi phải là số nguyên từ 1 đến 100.`);
          throw new Error('__CLIENT_VALIDATION__');
        }
        parsedRules.push({
          topic: r.topic.trim() || undefined,
          difficulty: r.difficulty || undefined,
          type: r.type || undefined,
          count: cnt,
        });
      }

      if (parsedRules.length === 0) {
        setValidationError('Vui lòng cấu hình ít nhất 1 quy tắc ma trận đề thi.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const totalCount = parsedRules.reduce((sum, item) => sum + item.count, 0);
      const res = await apiClient.generateExamPapers({
        title: title.trim() || undefined,
        courseId: courseId.trim() || null,
        paperCount: numericPaperCount,
        rules: parsedRules,
        questionCount: totalCount,
        shuffleQuestions,
        shuffleChoices,
      });
      return res.data;
    },
    onSuccess: (data) => {
      const createdList: ExamPaperDto[] =
        data.papers && data.papers.length > 0 ? data.papers : [data];
      const codes = createdList.map((p) => p.code).join(', ');
      toast.success(
        `Đã sinh thành công ${formatNumberVN(createdList.length, 0)} mã đề`,
        codes
      );
      onGenerated(data);
      onClose();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === '__CLIENT_VALIDATION__') return;
      toast.error('Không thể sinh mã đề theo ma trận', extractOpsError(err).message);
    },
  });

  const numericPaperCountPreview = Math.min(10, Math.max(1, Math.floor(Number(paperCount) || 1)));

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      title="Sinh mã đề tự động theo Ma trận khảo thí"
      description="Thiết lập ma trận đa quy tắc theo chuyên đề, độ khó và định dạng câu hỏi để sinh từ 1 đến 10 mã đề tương đương."
      footer={
        <>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={onClose}
            disabled={generateMutation.isPending}
          >
            Hủy
          </button>
          <button
            type="button"
            className="vbs-btn vbs-btn-primary"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending || totalQuestionsPerPaper <= 0}
          >
            {generateMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Sinh {formatNumberVN(numericPaperCountPreview, 0)} mã đề ({formatNumberVN(totalQuestionsPerPaper, 0)} câu/đề)
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {validationError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        ) : null}

        {/* Thông tin chung của bộ mã đề */}
        <div className="grid gap-3.5 sm:grid-cols-12">
          <label className="block sm:col-span-5">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Tiêu đề bộ đề thi
            </span>
            <input
              className="vbs-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đề sát hạch ATLĐ mỏ hầm lò Quý IV/2026"
            />
          </label>

          <label className="block sm:col-span-5">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Khóa học áp dụng
            </span>
            <select
              className="vbs-input"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">Toàn bộ ngân hàng đề trong phạm vi</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code ? `${course.code} — ` : ''}
                  {course.title}
                </option>
              ))}
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Số mã đề (1–10)
            </span>
            <input
              type="number"
              min="1"
              max="10"
              className="vbs-input vbs-tabular"
              value={paperCount}
              onChange={(e) => {
                setPaperCount(e.target.value);
                setValidationError(null);
              }}
            />
          </label>
        </div>

        {/* Cấu hình đảo câu & đảo đáp án */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[13px] text-vbs-text">
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            <Shuffle className="h-4 w-4 shrink-0 text-brand" />
            <div>
              <span className="font-semibold">Đảo thứ tự câu hỏi giữa các mã đề</span>
              <p className="text-[11.5px] text-vbs-muted">
                Chống nhìn bài chéo giữa các thí sinh ngồi cạnh nhau
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[13px] text-vbs-text">
            <input
              type="checkbox"
              checked={shuffleChoices}
              onChange={(e) => setShuffleChoices(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            <Shuffle className="h-4 w-4 shrink-0 text-accent" />
            <div>
              <span className="font-semibold">Đảo thứ tự phương án lựa chọn</span>
              <p className="text-[11.5px] text-vbs-muted">
                Xáo trộn đáp án A/B/C/D và cột phải câu ghép đôi
              </p>
            </div>
          </label>
        </div>

        {/* Bảng Ma trận đa quy tắc */}
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-vbs-text">
                Quy tắc Ma trận câu hỏi ({formatNumberVN(rules.length, 0)} quy tắc)
              </h3>
              <p className="text-[12px] text-vbs-muted">
                Mỗi dòng quy định số lượng câu hỏi cần bốc ngẫu nhiên không trùng lặp theo tiêu chí lọc.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="brand">
                Tổng: {formatNumberVN(totalQuestionsPerPaper, 0)} câu / đề
              </Badge>
              <button
                type="button"
                onClick={addRule}
                className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm quy tắc
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {rules.map((rule, idx) => {
              const available = countMatchingPool(rule);
              const requested = Math.floor(Number(rule.count) || 0);
              const insufficient = allQuestions.length > 0 && requested > available;

              return (
                <div
                  key={rule.uid}
                  className="rounded-[10px] border border-vbs-border bg-vbs-surface p-3"
                >
                  <div className="grid items-end gap-2.5 sm:grid-cols-[1.4fr_1fr_1fr_92px_36px]">
                    <label className="block">
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Quy tắc #{idx + 1} · Chuyên đề
                      </span>
                      <select
                        className="vbs-input h-9 text-[13px]"
                        value={rule.topic}
                        onChange={(e) => updateRule(rule.uid, { topic: e.target.value })}
                      >
                        <option value="">Tất cả chuyên đề</option>
                        {existingTopics.map((tp) => (
                          <option key={tp} value={tp}>
                            {tp}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Độ khó
                      </span>
                      <select
                        className="vbs-input h-9 text-[13px]"
                        value={rule.difficulty}
                        onChange={(e) =>
                          updateRule(rule.uid, {
                            difficulty: e.target.value as ExamDifficulty | '',
                          })
                        }
                      >
                        <option value="">Mọi độ khó</option>
                        {EXAM_DIFFICULTIES.map((diff) => (
                          <option key={diff} value={diff}>
                            {EXAM_DIFFICULTY_LABELS_VN[diff]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Định dạng câu
                      </span>
                      <select
                        className="vbs-input h-9 text-[13px]"
                        value={rule.type}
                        onChange={(e) =>
                          updateRule(rule.uid, {
                            type: e.target.value as ExamQuestionType | '',
                          })
                        }
                      >
                        <option value="">Mọi định dạng</option>
                        {EXAM_QUESTION_TYPES.map((qType) => (
                          <option key={qType} value={qType}>
                            {EXAM_QUESTION_TYPE_LABELS_VN[qType]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Số câu
                      </span>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        className="vbs-input vbs-tabular h-9 text-[13px]"
                        value={rule.count}
                        onChange={(e) => updateRule(rule.uid, { count: e.target.value })}
                      />
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={rules.length <= 1}
                        onClick={() => removeRule(rule.uid)}
                        aria-label={`Xóa quy tắc ${idx + 1}`}
                        className="rounded-lg p-2 text-vbs-faint transition-colors hover:bg-danger-50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {allQuestions.length > 0 ? (
                    <div className="mt-2 flex items-center justify-between text-[11.5px]">
                      <span
                        className={
                          insufficient ? 'font-semibold text-danger' : 'text-vbs-faint'
                        }
                      >
                        Kho hiện có {formatNumberVN(available, 0)} câu khớp điều kiện này
                        {insufficient
                          ? ` (thiếu ${formatNumberVN(requested - available, 0)} câu)`
                          : ''}
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
