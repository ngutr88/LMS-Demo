'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {
  EXAM_DIFFICULTIES,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_QUESTION_TYPES,
  type CourseDto,
  type CreateExamQuestionDto,
  type ExamChoiceDto,
  type ExamDifficulty,
  type ExamQuestionDto,
  type ExamQuestionType,
  type MatchingPairDto,
  type UpdateExamQuestionDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { extractOpsError } from '@/components/ops/OpsUi';
import { cn } from '@/lib/cn';

export interface QuestionFormModalProps {
  open: boolean;
  onClose: () => void;
  question?: ExamQuestionDto | null;
  courses: CourseDto[];
  existingTopics: string[];
  onSaved: (saved: ExamQuestionDto) => void;
}

const CHOICE_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

function createDefaultChoices(): ExamChoiceDto[] {
  return [
    { id: 'a', text: '' },
    { id: 'b', text: '' },
    { id: 'c', text: '' },
    { id: 'd', text: '' },
  ];
}

function createDefaultMatchingPairs(): MatchingPairDto[] {
  return [
    { id: 'm1', left: '', right: '' },
    { id: 'm2', left: '', right: '' },
    { id: 'm3', left: '', right: '' },
  ];
}

export function QuestionFormModal({
  open,
  onClose,
  question,
  courses,
  existingTopics,
  onSaved,
}: QuestionFormModalProps) {
  const topicListId = useId();
  const isEdit = Boolean(question?.id);

  // Nạp chi tiết câu hỏi đầy đủ khi sửa (đảm bảo có correctAnswer, matchingPairs, partialCredit)
  const detailQuery = useQuery({
    queryKey: ['ops-exam-question-detail', question?.id],
    queryFn: () => apiClient.getExamQuestion(question!.id),
    enabled: open && Boolean(question?.id),
  });

  const sourceQuestion = useMemo(
    () => detailQuery.data?.data ?? question ?? null,
    [detailQuery.data?.data, question]
  );

  const [topic, setTopic] = useState('');
  const [courseId, setCourseId] = useState('');
  const [type, setType] = useState<ExamQuestionType>('SINGLE');
  const [difficulty, setDifficulty] = useState<ExamDifficulty>('MEDIUM');
  const [points, setPoints] = useState('1');
  const [stem, setStem] = useState('');
  const [isShared, setIsShared] = useState(true);
  const [partialCredit, setPartialCredit] = useState(true);
  const [choices, setChoices] = useState<ExamChoiceDto[]>(createDefaultChoices);
  const [singleCorrectId, setSingleCorrectId] = useState<string>('a');
  const [multipleCorrectIds, setMultipleCorrectIds] = useState<string[]>(['a']);
  const [trueFalseCorrect, setTrueFalseCorrect] = useState<'true' | 'false'>('true');
  const [matchingPairs, setMatchingPairs] = useState<MatchingPairDto[]>(createDefaultMatchingPairs);
  const [explanation, setExplanation] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (!sourceQuestion) {
      setTopic(existingTopics[0] ?? '');
      setCourseId('');
      setType('SINGLE');
      setDifficulty('MEDIUM');
      setPoints('1');
      setStem('');
      setIsShared(true);
      setPartialCredit(true);
      setChoices(createDefaultChoices());
      setSingleCorrectId('a');
      setMultipleCorrectIds(['a']);
      setTrueFalseCorrect('true');
      setMatchingPairs(createDefaultMatchingPairs());
      setExplanation('');
      return;
    }

    setTopic(sourceQuestion.topic ?? '');
    setCourseId(sourceQuestion.courseId ?? '');
    setType(sourceQuestion.type);
    setDifficulty(sourceQuestion.difficulty);
    setPoints(String(sourceQuestion.points ?? 1));
    setStem(sourceQuestion.stem ?? '');
    setIsShared(sourceQuestion.isShared ?? true);
    setPartialCredit(sourceQuestion.partialCredit ?? true);

    const loadedChoices =
      sourceQuestion.choices && sourceQuestion.choices.length > 0
        ? sourceQuestion.choices.map((c) => ({ id: c.id, text: c.text }))
        : createDefaultChoices();

    if (sourceQuestion.type === 'SINGLE') {
      setChoices(loadedChoices);
      const ans =
        typeof sourceQuestion.correctAnswer === 'string' && sourceQuestion.correctAnswer
          ? sourceQuestion.correctAnswer
          : loadedChoices[0]?.id ?? 'a';
      setSingleCorrectId(ans);
    } else if (sourceQuestion.type === 'MULTIPLE') {
      setChoices(loadedChoices);
      const ansArr = Array.isArray(sourceQuestion.correctAnswer)
        ? sourceQuestion.correctAnswer.map(String)
        : loadedChoices[0]?.id
          ? [loadedChoices[0].id]
          : ['a'];
      setMultipleCorrectIds(ansArr);
    } else if (sourceQuestion.type === 'TRUE_FALSE') {
      const rawAns = sourceQuestion.correctAnswer;
      if (rawAns === false || rawAns === 'false') {
        setTrueFalseCorrect('false');
      } else {
        setTrueFalseCorrect('true');
      }
    } else if (sourceQuestion.type === 'MATCHING') {
      if (sourceQuestion.matchingPairs && sourceQuestion.matchingPairs.length > 0) {
        setMatchingPairs(
          sourceQuestion.matchingPairs.map((p) => ({
            id: p.id,
            left: p.left,
            right: p.right,
          }))
        );
      } else if (
        sourceQuestion.correctAnswer &&
        typeof sourceQuestion.correctAnswer === 'object' &&
        !Array.isArray(sourceQuestion.correctAnswer)
      ) {
        const entries = Object.entries(sourceQuestion.correctAnswer as Record<string, unknown>);
        if (entries.length > 0) {
          setMatchingPairs(
            entries.map(([key, val], idx) => ({
              id: key || `m${idx + 1}`,
              left: loadedChoices[idx]?.text ?? key,
              right: String(val ?? ''),
            }))
          );
        } else {
          setMatchingPairs(createDefaultMatchingPairs());
        }
      } else {
        setMatchingPairs(createDefaultMatchingPairs());
      }
    }

    const fallbackEssayExplanation =
      sourceQuestion.type === 'ESSAY' &&
      !sourceQuestion.explanation &&
      typeof sourceQuestion.correctAnswer === 'string'
        ? sourceQuestion.correctAnswer
        : sourceQuestion.explanation ?? '';
    setExplanation(fallbackEssayExplanation);
  }, [open, sourceQuestion, existingTopics]);

  const addChoice = () => {
    setChoices((prev) => {
      if (prev.length >= 10) return prev;
      const usedIds = new Set(prev.map((c) => c.id));
      const nextKey =
        CHOICE_KEYS.find((k) => !usedIds.has(k)) ?? `opt-${prev.length + 1}`;
      return [...prev, { id: nextKey, text: '' }];
    });
  };

  const removeChoice = (choiceId: string) => {
    setChoices((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((c) => c.id !== choiceId);
      if (singleCorrectId === choiceId && next[0]) {
        setSingleCorrectId(next[0].id);
      }
      setMultipleCorrectIds((curr) => curr.filter((id) => id !== choiceId));
      return next;
    });
  };

  const updateChoiceText = (choiceId: string, text: string) => {
    setChoices((prev) => prev.map((c) => (c.id === choiceId ? { ...c, text } : c)));
    setValidationError(null);
  };

  const toggleMultipleCorrect = (choiceId: string) => {
    setMultipleCorrectIds((prev) =>
      prev.includes(choiceId) ? prev.filter((id) => id !== choiceId) : [...prev, choiceId]
    );
    setValidationError(null);
  };

  const addMatchingPair = () => {
    setMatchingPairs((prev) => {
      if (prev.length >= 10) return prev;
      const usedIds = new Set(prev.map((p) => p.id));
      let idx = prev.length + 1;
      while (usedIds.has(`m${idx}`)) idx += 1;
      return [...prev, { id: `m${idx}`, left: '', right: '' }];
    });
  };

  const removeMatchingPair = (pairId: string) => {
    setMatchingPairs((prev) => (prev.length <= 2 ? prev : prev.filter((p) => p.id !== pairId)));
  };

  const updateMatchingPair = (pairId: string, field: 'left' | 'right', value: string) => {
    setMatchingPairs((prev) =>
      prev.map((p) => (p.id === pairId ? { ...p, [field]: value } : p))
    );
    setValidationError(null);
  };

  const buildValidatedPayload = (): CreateExamQuestionDto | null => {
    const trimmedTopic = topic.trim();
    const trimmedStem = stem.trim();
    const numericPoints = Number(points);

    if (!trimmedTopic) {
      setValidationError('Vui lòng nhập chuyên đề câu hỏi (ví dụ: An toàn khí mỏ & Thông gió hầm lò).');
      return null;
    }
    if (!trimmedStem) {
      setValidationError('Vui lòng nhập nội dung câu dẫn (đề bài) của câu hỏi.');
      return null;
    }
    if (!Number.isFinite(numericPoints) || numericPoints <= 0 || numericPoints > 100) {
      setValidationError('Điểm số câu hỏi phải lớn hơn 0 và không vượt quá 100.');
      return null;
    }

    let finalChoices: ExamChoiceDto[] = [];
    let finalMatchingPairs: MatchingPairDto[] = [];
    let finalCorrectAnswer: unknown = null;

    if (type === 'SINGLE' || type === 'MULTIPLE') {
      const cleanedChoices = choices.map((c) => ({
        id: c.id.trim(),
        text: c.text.trim(),
      }));
      if (cleanedChoices.some((c) => !c.text)) {
        setValidationError('Vui lòng nhập đầy đủ nội dung cho tất cả các phương án lựa chọn (hoặc xóa phương án trống).');
        return null;
      }
      if (cleanedChoices.length < 2) {
        setValidationError('Câu hỏi trắc nghiệm cần tối thiểu 2 phương án lựa chọn.');
        return null;
      }
      finalChoices = cleanedChoices;

      if (type === 'SINGLE') {
        const exists = finalChoices.some((c) => c.id === singleCorrectId);
        if (!exists) {
          setValidationError('Vui lòng chọn 1 phương án đúng cho câu hỏi.');
          return null;
        }
        finalCorrectAnswer = singleCorrectId;
      } else {
        const validCorrectIds = multipleCorrectIds.filter((id) =>
          finalChoices.some((c) => c.id === id)
        );
        if (validCorrectIds.length === 0) {
          setValidationError('Vui lòng tích chọn ít nhất 1 phương án đúng cho câu hỏi nhiều lựa chọn.');
          return null;
        }
        finalCorrectAnswer = validCorrectIds;
      }
    } else if (type === 'TRUE_FALSE') {
      finalChoices = [
        { id: 'true', text: 'Đúng' },
        { id: 'false', text: 'Sai' },
      ];
      finalCorrectAnswer = trueFalseCorrect;
    } else if (type === 'MATCHING') {
      const cleanedPairs = matchingPairs.map((p) => ({
        id: p.id.trim(),
        left: p.left.trim(),
        right: p.right.trim(),
      }));
      if (cleanedPairs.length < 2) {
        setValidationError('Câu hỏi ghép đôi cần tối thiểu 2 cặp vế trái – vế phải.');
        return null;
      }
      if (cleanedPairs.some((p) => !p.left || !p.right)) {
        setValidationError('Vui lòng nhập đầy đủ nội dung Vế trái và Vế phải cho tất cả các cặp ghép đôi.');
        return null;
      }
      finalMatchingPairs = cleanedPairs;
      finalCorrectAnswer = Object.fromEntries(
        cleanedPairs.map((pair) => [pair.id, pair.right])
      );
    } else if (type === 'ESSAY') {
      finalChoices = [];
      finalMatchingPairs = [];
      finalCorrectAnswer = null;
    }

    return {
      topic: trimmedTopic,
      courseId: courseId.trim() ? courseId.trim() : null,
      type,
      difficulty,
      stem: trimmedStem,
      points: Math.round(numericPoints * 100) / 100,
      choices: finalChoices,
      matchingPairs: finalMatchingPairs,
      correctAnswer: finalCorrectAnswer,
      explanation: explanation.trim() ? explanation.trim() : null,
      isShared,
      partialCredit: type === 'MULTIPLE' ? partialCredit : true,
    };
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = buildValidatedPayload();
      if (!payload) {
        throw new Error('__CLIENT_VALIDATION__');
      }
      if (isEdit && question) {
        const updatePayload: UpdateExamQuestionDto = {
          topic: payload.topic,
          courseId: payload.courseId,
          type: payload.type,
          difficulty: payload.difficulty,
          stem: payload.stem,
          points: payload.points,
          choices: payload.choices,
          matchingPairs: payload.matchingPairs,
          correctAnswer: payload.correctAnswer,
          explanation: payload.explanation,
          isShared: payload.isShared,
          partialCredit: payload.partialCredit,
        };
        const res = await apiClient.updateExamQuestion(question.id, updatePayload);
        return res.data;
      }
      const res = await apiClient.createExamQuestion(payload);
      return res.data;
    },
    onSuccess: (saved) => {
      toast.success(
        isEdit ? 'Đã cập nhật câu hỏi khảo thí' : 'Đã thêm câu hỏi mới vào ngân hàng đề',
        `${EXAM_QUESTION_TYPE_LABELS_VN[saved.type]} · ${saved.topic}`
      );
      onSaved(saved);
      onClose();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === '__CLIENT_VALIDATION__') return;
      toast.error(
        isEdit ? 'Không thể cập nhật câu hỏi' : 'Không thể thêm câu hỏi',
        extractOpsError(err).message
      );
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-3xl"
      title={isEdit ? 'Cập nhật câu hỏi khảo thí' : 'Thêm câu hỏi mới vào Ngân hàng đề'}
      description="Hỗ trợ đầy đủ 5 định dạng câu hỏi sát hạch VBS–TKV. Đáp án đúng và hướng dẫn chấm được bảo mật tuyệt đối khỏi phòng thi Học viên."
      footer={
        <>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={onClose}
            disabled={saveMutation.isPending}
          >
            Hủy
          </button>
          <button
            type="button"
            className="vbs-btn vbs-btn-primary"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || (isEdit && detailQuery.isLoading)}
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isEdit ? 'Lưu cập nhật' : 'Lưu vào ngân hàng đề'}
          </button>
        </>
      }
    >
      {isEdit && detailQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2.5 py-12 text-[13.5px] text-vbs-muted">
          <Loader2 className="h-5 w-5 animate-spin text-brand" />
          Đang tải chi tiết câu hỏi và đáp án gốc...
        </div>
      ) : (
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

          {/* Chọn định dạng câu hỏi (5 loại) */}
          <div>
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Định dạng câu hỏi <span className="text-danger">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {EXAM_QUESTION_TYPES.map((qType) => {
                const active = type === qType;
                return (
                  <button
                    key={qType}
                    type="button"
                    onClick={() => {
                      setType(qType);
                      setValidationError(null);
                    }}
                    className={cn(
                      'rounded-[9px] border px-3 py-2 text-center text-[12.5px] font-semibold transition-colors',
                      active
                        ? 'border-brand bg-brand-50 text-brand shadow-sm'
                        : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-vbs-text'
                    )}
                  >
                    {EXAM_QUESTION_TYPE_LABELS_VN[qType]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hàng thông tin phân loại: Chuyên đề + Khóa học */}
          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                Chuyên đề <span className="text-danger">*</span>
              </span>
              <input
                list={topicListId}
                className="vbs-input"
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value);
                  setValidationError(null);
                }}
                placeholder="VD: An toàn khí mỏ & Thông gió hầm lò"
              />
              <datalist id={topicListId}>
                {existingTopics.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                Khóa học liên kết
              </span>
              <select
                className="vbs-input"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value="">Dùng chung (không gắn riêng khóa học)</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code ? `${course.code} — ` : ''}
                    {course.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Độ khó + Điểm số + Dùng chung */}
          <div className="grid gap-3.5 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                Mức độ khó <span className="text-danger">*</span>
              </span>
              <select
                className="vbs-input"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as ExamDifficulty)}
              >
                {EXAM_DIFFICULTIES.map((diff) => (
                  <option key={diff} value={diff}>
                    {EXAM_DIFFICULTY_LABELS_VN[diff]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                Điểm số câu hỏi <span className="text-danger">*</span>
              </span>
              <input
                type="number"
                min="0.25"
                max="100"
                step="0.25"
                className="vbs-input vbs-tabular"
                value={points}
                onChange={(e) => {
                  setPoints(e.target.value);
                  setValidationError(null);
                }}
              />
            </label>

            <div className="flex items-end">
              <label className="flex h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 text-[12.5px] font-medium text-vbs-text">
                <input
                  type="checkbox"
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
                  className="h-4 w-4 accent-brand"
                />
                <span>Chia sẻ ngân hàng chung</span>
              </label>
            </div>
          </div>

          {/* Nội dung câu dẫn (Stem) */}
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Nội dung câu hỏi (Câu dẫn) <span className="text-danger">*</span>
            </span>
            <textarea
              rows={3}
              className="vbs-input min-h-[92px] py-2.5 leading-relaxed"
              value={stem}
              onChange={(e) => {
                setStem(e.target.value);
                setValidationError(null);
              }}
              placeholder="Nhập đầy đủ nội dung câu hỏi sát hạch theo quy chuẩn VBS–TKV..."
            />
          </label>

          {/* Vùng cấu hình đáp án chuyên biệt cho từng loại câu hỏi */}
          {(type === 'SINGLE' || type === 'MULTIPLE') && (
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13.5px] font-bold text-vbs-text">
                    {type === 'SINGLE'
                      ? 'Các phương án lựa chọn (Chọn 1 đáp án đúng)'
                      : 'Các phương án lựa chọn (Tích tất cả đáp án đúng)'}
                  </h3>
                  <p className="text-[12px] text-vbs-muted">
                    {type === 'SINGLE'
                      ? 'Nhấp vào nút tròn bên trái phương án để đánh dấu đáp án chính xác.'
                      : 'Tích chọn các ô vuông ở những phương án đúng.'}
                  </p>
                </div>

                {choices.length < 10 ? (
                  <button
                    type="button"
                    onClick={addChoice}
                    className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm phương án
                  </button>
                ) : null}
              </div>

              {type === 'MULTIPLE' ? (
                <label className="mb-3 flex cursor-pointer items-center justify-between gap-3 rounded-[9px] border border-brand/20 bg-brand-50/60 px-3.5 py-2.5 text-[12.5px]">
                  <div>
                    <span className="font-semibold text-brand">
                      Chấm điểm từng phần (Partial Credit)
                    </span>
                    <p className="text-[11.5px] text-vbs-muted">
                      Khi bật, thí sinh chọn đúng một phần các phương án được tính điểm theo tỷ lệ tương ứng (trừ điểm nếu chọn thừa phương án sai).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={partialCredit}
                    onChange={(e) => setPartialCredit(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-brand"
                  />
                </label>
              ) : null}

              <div className="space-y-2.5">
                {choices.map((choice, index) => {
                  const isCorrect =
                    type === 'SINGLE'
                      ? singleCorrectId === choice.id
                      : multipleCorrectIds.includes(choice.id);

                  return (
                    <div
                      key={choice.id}
                      className={cn(
                        'flex items-center gap-2.5 rounded-[10px] border bg-vbs-surface p-2 transition-colors',
                        isCorrect ? 'border-success bg-success-50/40' : 'border-vbs-border'
                      )}
                    >
                      {type === 'SINGLE' ? (
                        <input
                          type="radio"
                          name="single-correct-choice"
                          checked={isCorrect}
                          onChange={() => setSingleCorrectId(choice.id)}
                          aria-label={`Đặt phương án ${choice.id.toUpperCase()} làm đáp án đúng`}
                          className="ml-1.5 h-4 w-4 shrink-0 accent-success"
                        />
                      ) : (
                        <input
                          type="checkbox"
                          checked={isCorrect}
                          onChange={() => toggleMultipleCorrect(choice.id)}
                          aria-label={`Đánh dấu phương án ${choice.id.toUpperCase()} là đáp án đúng`}
                          className="ml-1.5 h-4 w-4 shrink-0 accent-success"
                        />
                      )}

                      <span
                        className={cn(
                          'grid h-7 w-7 shrink-0 place-items-center rounded-md text-[12px] font-bold uppercase',
                          isCorrect
                            ? 'bg-success text-white'
                            : 'bg-vbs-bg text-vbs-muted'
                        )}
                      >
                        {choice.id}
                      </span>

                      <input
                        className="vbs-input h-9 flex-1"
                        value={choice.text}
                        onChange={(e) => updateChoiceText(choice.id, e.target.value)}
                        placeholder={`Nhập nội dung phương án ${index + 1}...`}
                      />

                      <button
                        type="button"
                        disabled={choices.length <= 2}
                        onClick={() => removeChoice(choice.id)}
                        aria-label={`Xóa phương án ${choice.id}`}
                        className="rounded-lg p-2 text-vbs-faint transition-colors hover:bg-danger-50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {type === 'TRUE_FALSE' && (
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
              <h3 className="text-[13.5px] font-bold text-vbs-text">
                Chọn đáp án chuẩn cho nhận định Đúng / Sai
              </h3>
              <p className="mt-0.5 text-[12px] text-vbs-muted">
                Hệ thống tự động sinh 2 nút lựa chọn Đúng và Sai trên màn hình phòng thi của học viên.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {(['true', 'false'] as const).map((val) => {
                  const active = trueFalseCorrect === val;
                  const label = val === 'true' ? 'Nhận định ĐÚNG' : 'Nhận định SAI';
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTrueFalseCorrect(val)}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-[10px] border px-4 py-3 text-[13.5px] font-bold transition-colors',
                        active
                          ? 'border-success bg-success-50 text-success shadow-sm'
                          : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-vbs-text'
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          'h-4 w-4',
                          active ? 'text-success' : 'text-vbs-faint'
                        )}
                      />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {type === 'MATCHING' && (
            <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13.5px] font-bold text-vbs-text">
                    Các cặp ghép đôi chuẩn (Vế trái ↔ Vế phải)
                  </h3>
                  <p className="text-[12px] text-vbs-muted">
                    Nhập từng cặp tương ứng chính xác. Khi vào phòng thi, hệ thống sẽ tự động xáo trộn cột Vế phải để thí sinh lựa chọn ghép nối.
                  </p>
                </div>
                {matchingPairs.length < 10 ? (
                  <button
                    type="button"
                    onClick={addMatchingPair}
                    className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm cặp ghép
                  </button>
                ) : null}
              </div>

              <div className="space-y-2.5">
                {matchingPairs.map((pair, idx) => (
                  <div
                    key={pair.id}
                    className="grid items-start gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface p-2.5 sm:grid-cols-[32px_1fr_1fr_36px]"
                  >
                    <span className="mt-1.5 grid h-7 w-7 place-items-center rounded-md bg-brand-50 text-[12px] font-bold text-brand">
                      {idx + 1}
                    </span>
                    <div>
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Vế trái (Khái niệm / Đối tượng)
                      </span>
                      <input
                        className="vbs-input h-9"
                        value={pair.left}
                        onChange={(e) => updateMatchingPair(pair.id, 'left', e.target.value)}
                        placeholder={`VD: Khí mê-tan (CH4)`}
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Vế phải tương ứng đúng (Đặc tính / Quy chuẩn)
                      </span>
                      <input
                        className="vbs-input h-9"
                        value={pair.right}
                        onChange={(e) => updateMatchingPair(pair.id, 'right', e.target.value)}
                        placeholder={`VD: Nhẹ hơn không khí, tích tụ sát nóc lò...`}
                      />
                    </div>
                    <div className="flex justify-end sm:mt-6">
                      <button
                        type="button"
                        disabled={matchingPairs.length <= 2}
                        onClick={() => removeMatchingPair(pair.id)}
                        aria-label={`Xóa cặp ghép ${idx + 1}`}
                        className="rounded-lg p-2 text-vbs-faint transition-colors hover:bg-danger-50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Giải thích / Đáp án mẫu & Hướng dẫn chấm tự luận */}
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              {type === 'ESSAY'
                ? 'Đáp án mẫu & Hướng dẫn chấm điểm tự luận (Rubric cho Giảng viên)'
                : 'Lời giải thích & Căn cứ quy chuẩn (hiển thị khi mở xem lại đáp án)'}
            </span>
            <textarea
              rows={type === 'ESSAY' ? 4 : 2}
              className="vbs-input min-h-[76px] py-2.5 leading-relaxed"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder={
                type === 'ESSAY'
                  ? 'VD: Hướng dẫn chấm (2,0 điểm): (1) Nêu đủ 4 bước kiểm tra an toàn đầu ca (1,0đ); (2) Nêu đúng nguyên tắc đeo bình tự cứu <= 60s và rút lui ngược chiều gió bẩn (1,0đ)...'
                  : 'VD: Căn cứ Điều 18 QCVN 01:2011/BCT về an toàn trong khai thác than hầm lò...'
              }
            />
          </label>
        </div>
      )}
    </Modal>
  );
}
