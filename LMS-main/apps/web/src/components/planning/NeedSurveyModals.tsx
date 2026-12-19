'use client';

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CreateTrainingNeedRequestSchema,
  DecideTrainingNeedRequestSchema,
  NEED_SURVEY_QUESTION_TYPES,
  NEED_SURVEY_QUESTION_TYPE_LABELS_VN,
  NEED_SURVEY_STATUSES,
  NEED_SURVEY_STATUS_LABELS_VN,
  PLAN_QUARTERS,
  PLAN_QUARTER_LABELS_VN,
  type AnnualPlanDto,
  type CreateNeedSurveyDto,
  type CreateTrainingNeedRequestDto,
  type DecideTrainingNeedRequestDto,
  type NeedSurveyAnswerItemDto,
  type NeedSurveyDto,
  type NeedSurveyProposedTopicDto,
  type NeedSurveyQuestionType,
  type NeedSurveyStatus,
  type PlanQuarter,
  type ProgramDto,
  type SubmitNeedSurveyResponseDto,
  type TrainingNeedRequestDto,
} from '@lms/shared-types';
import { formatDateTimeVN, formatDateVN, formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import {
  NeedSurveyQuestionTypeBadge,
  NeedSurveyStatusBadge,
  PlanQuarterBadge,
  formatVndFull,
  type FlatOrgOption,
} from './planning-helpers';

/* ============================================================================
 * 1. Modal Tạo Bộ Khảo sát Nhu cầu Đào tạo gửi 42+ Đơn vị (createNeedSurvey)
 * ========================================================================== */

interface DraftSurveyQuestion {
  localId: string;
  prompt: string;
  type: NeedSurveyQuestionType;
  required: boolean;
  optionsText: string;
}

const DEFAULT_SURVEY_QUESTIONS: DraftSurveyQuestion[] = [
  {
    localId: 'q_1',
    prompt: 'Đơn vị có nhu cầu bồi dưỡng tập trung về nhóm lĩnh vực nào trong năm tới?',
    type: 'MULTIPLE_CHOICE',
    required: true,
    optionsText:
      'An toàn lao động & kỹ thuật mỏ\nQuản trị sản xuất & chi phí\nKỹ năng quản lý cấp phòng / phân xưởng\nChuyển đổi số & tự động hóa mỏ',
  },
  {
    localId: 'q_2',
    prompt: 'Tổng số lượt cán bộ, kỹ sư, công nhân dự kiến cử tham gia đào tạo tại VBS?',
    type: 'NUMBER',
    required: true,
    optionsText: '',
  },
  {
    localId: 'q_3',
    prompt: 'Thời điểm ưu tiên tổ chức các lớp tập trung không ảnh hưởng cao điểm sản xuất?',
    type: 'SINGLE_CHOICE',
    required: true,
    optionsText: 'Quý I\nQuý II\nQuý III\nQuý IV',
  },
  {
    localId: 'q_4',
    prompt: 'Đề xuất bổ sung chuyên đề đặc thù hoặc yêu cầu giảng viên thực địa tại mỏ:',
    type: 'TEXT',
    required: false,
    optionsText: '',
  },
];

export interface CreateNeedSurveyModalProps {
  open: boolean;
  orgOptions: FlatOrgOption[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateNeedSurveyDto) => Promise<void> | void;
}

export function CreateNeedSurveyModal({
  open,
  orgOptions,
  submitting = false,
  onClose,
  onSubmit,
}: CreateNeedSurveyModalProps) {
  const nextYear = new Date().getFullYear() + 1;
  const defaultDeadline = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  })();

  const [title, setTitle] = useState(`Khảo sát nhu cầu đào tạo & bồi dưỡng TKV năm ${nextYear}`);
  const [surveyYear, setSurveyYear] = useState<number>(nextYear);
  const [deadline, setDeadline] = useState<string>(defaultDeadline);
  const [status, setStatus] = useState<NeedSurveyStatus>('OPEN');
  const [description, setDescription] = useState<string>(
    'Đề nghị các đơn vị thành viên rà soát định biên nhân sự, khung năng lực chức danh và đăng ký chỉ tiêu đào tạo về Trường QTKD Vinacomin (VBS).'
  );
  const [targetAllOrgs, setTargetAllOrgs] = useState<boolean>(true);
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<DraftSurveyQuestion[]>(DEFAULT_SURVEY_QUESTIONS);
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setTitle(`Khảo sát nhu cầu đào tạo & bồi dưỡng TKV năm ${nextYear}`);
    setSurveyYear(nextYear);
    setDeadline(defaultDeadline);
    setStatus('OPEN');
    setDescription(
      'Đề nghị các đơn vị thành viên rà soát định biên nhân sự, khung năng lực chức danh và đăng ký chỉ tiêu đào tạo về Trường QTKD Vinacomin (VBS).'
    );
    setTargetAllOrgs(true);
    setSelectedOrgIds([]);
    setQuestions(DEFAULT_SURVEY_QUESTIONS.map((q) => ({ ...q })));
    setFormError('');
  }, [open, nextYear, defaultDeadline]);

  const handleAddQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        localId: `q_${Date.now()}_${prev.length + 1}`,
        prompt: '',
        type: 'TEXT',
        required: true,
        optionsText: '',
      },
    ]);
  };

  const handleRemoveQuestion = (localId: string) => {
    setQuestions((prev) => prev.filter((q) => q.localId !== localId));
  };

  const handleToggleOrg = (orgId: string) => {
    setSelectedOrgIds((prev) =>
      prev.includes(orgId) ? prev.filter((id) => id !== orgId) : [...prev, orgId]
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setFormError('Vui lòng nhập tiêu đề đợt khảo sát (tối thiểu 3 ký tự).');
      return;
    }
    if (!deadline) {
      setFormError('Vui lòng chọn thời hạn phản hồi khảo sát.');
      return;
    }
    if (questions.length === 0) {
      setFormError('Bộ khảo sát phải có ít nhất 1 câu hỏi.');
      return;
    }

    const builtQuestions: CreateNeedSurveyDto['questions'] = [];
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (q.prompt.trim().length < 3) {
        setFormError(`Câu hỏi số ${i + 1} cần nhập nội dung tối thiểu 3 ký tự.`);
        return;
      }
      const opts =
        q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE'
          ? q.optionsText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
          : undefined;
      if (
        (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') &&
        (!opts || opts.length < 2)
      ) {
        setFormError(`Câu hỏi số ${i + 1} cần ít nhất 2 phương án lựa chọn (mỗi dòng 1 phương án).`);
        return;
      }
      builtQuestions.push({
        id: `q-${i + 1}`,
        questionOrder: i + 1,
        prompt: q.prompt.trim(),
        type: q.type,
        required: q.required,
        options: opts,
      });
    }

    setFormError('');
    await onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      surveyYear: Number.isFinite(surveyYear) ? surveyYear : null,
      deadline,
      status,
      targetOrgIds: targetAllOrgs ? [] : selectedOrgIds,
      questions: builtQuestions,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Thiết kế & Phát hành Khảo sát Nhu cầu Đào tạo"
      description="Tạo bộ phiếu khảo sát định kỳ gửi tới 42+ đơn vị thành viên Tập đoàn TKV để tổng hợp kế hoạch đào tạo năm."
      maxWidthClassName="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="create-need-survey-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {status === 'OPEN' ? 'Phát hành đợt khảo sát' : 'Lưu bản nháp khảo sát'}
          </button>
        </>
      }
    >
      <form id="create-need-survey-form" onSubmit={handleFormSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-lg border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] font-medium text-danger">
            {formError}
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <label
              htmlFor="survey-title"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Tên đợt khảo sát nhu cầu <span className="text-danger">*</span>
            </label>
            <input
              id="survey-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="vbs-input"
              placeholder="Ví dụ: Khảo sát nhu cầu đào tạo năm 2027"
            />
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="survey-year"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Năm kế hoạch mục tiêu
            </label>
            <input
              id="survey-year"
              type="number"
              min={2024}
              max={2100}
              value={surveyYear}
              onChange={(e) => setSurveyYear(Number(e.target.value))}
              className="vbs-input"
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="survey-deadline"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Thời hạn đơn vị gửi phản hồi <span className="text-danger">*</span>
            </label>
            <input
              id="survey-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="vbs-input"
            />
          </div>

          <div>
            <label
              htmlFor="survey-status"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Trạng thái phát hành
            </label>
            <select
              id="survey-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as NeedSurveyStatus)}
              className="vbs-input"
            >
              {NEED_SURVEY_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {NEED_SURVEY_STATUS_LABELS_VN[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="survey-desc"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Hướng dẫn thực hiện cho đơn vị thành viên
          </label>
          <textarea
            id="survey-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </div>

        {/* Đối tượng đơn vị nhận khảo sát */}
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-vbs-text">
              Phạm vi đơn vị nhận khảo sát
            </span>
            <div className="flex items-center gap-3 text-[12.5px]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={targetAllOrgs}
                  onChange={() => setTargetAllOrgs(true)}
                  className="accent-brand"
                />
                <span>Toàn bộ 42+ đơn vị thành viên TKV</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={!targetAllOrgs}
                  onChange={() => setTargetAllOrgs(false)}
                  className="accent-brand"
                />
                <span>Chọn đơn vị cụ thể</span>
              </label>
            </div>
          </div>

          {!targetAllOrgs && orgOptions.length > 0 ? (
            <div className="mt-2.5 grid max-h-36 gap-1.5 overflow-y-auto rounded-lg border border-vbs-border bg-white p-2.5 sm:grid-cols-2">
              {orgOptions.map((org) => (
                <label
                  key={org.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[12px] hover:bg-brand-50/50"
                >
                  <input
                    type="checkbox"
                    checked={selectedOrgIds.includes(org.id)}
                    onChange={() => handleToggleOrg(org.id)}
                    className="rounded accent-brand"
                  />
                  <span className="truncate">
                    {org.name} ({org.code})
                  </span>
                </label>
              ))}
            </div>
          ) : null}
        </div>

        {/* Trình thiết kế bộ câu hỏi */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[13.5px] font-bold text-vbs-text">
              Bộ câu hỏi khảo sát ({questions.length} câu)
            </h3>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="vbs-btn vbs-btn-secondary h-8 min-h-0 px-3 py-1 text-[12px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm câu hỏi
            </button>
          </div>

          <div className="space-y-3">
            {questions.map((q, index) => (
              <div
                key={q.localId}
                className="rounded-vbs border border-vbs-border bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-brand">
                    Câu hỏi {index + 1}
                  </span>
                  {questions.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.localId)}
                      aria-label={`Xóa câu hỏi ${index + 1}`}
                      className="rounded p-1 text-vbs-faint hover:bg-danger-50 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <div className="mt-2 grid gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.localId === q.localId ? { ...item, prompt: val } : item
                          )
                        );
                      }}
                      placeholder="Nhập nội dung câu hỏi khảo sát..."
                      className="vbs-input h-9 text-[13px]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const nextType = e.target.value as NeedSurveyQuestionType;
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.localId === q.localId ? { ...item, type: nextType } : item
                          )
                        );
                      }}
                      className="vbs-input h-9 text-[12.5px]"
                    >
                      {NEED_SURVEY_QUESTION_TYPES.map((qt) => (
                        <option key={qt} value={qt}>
                          {NEED_SURVEY_QUESTION_TYPE_LABELS_VN[qt]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && (
                  <div className="mt-2.5">
                    <label className="mb-1 block text-[11.5px] font-medium text-vbs-muted">
                      Danh sách phương án lựa chọn (mỗi dòng 1 phương án)
                    </label>
                    <textarea
                      rows={3}
                      value={q.optionsText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.localId === q.localId ? { ...item, optionsText: val } : item
                          )
                        );
                      }}
                      placeholder={'An toàn lao động\nKỹ thuật khai thác mỏ\nQuản trị doanh nghiệp'}
                      className="w-full rounded-lg border border-vbs-borderStrong px-3 py-1.5 text-[12.5px] text-vbs-text focus:border-brand focus:outline-none"
                    />
                  </div>
                )}

                <div className="mt-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-vbs-muted">
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.localId === q.localId ? { ...item, required: checked } : item
                          )
                        );
                      }}
                      className="rounded accent-brand"
                    />
                    <span>Câu hỏi bắt buộc trả lời</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

/* ============================================================================
 * 2. Modal Đơn vị Gửi Phản hồi Phiếu Khảo sát Nhu cầu (respondNeedSurvey)
 * ========================================================================== */

export interface RespondNeedSurveyModalProps {
  open: boolean;
  survey: NeedSurveyDto | null;
  orgOptions: FlatOrgOption[];
  programs: ProgramDto[];
  defaultOrgId?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (surveyId: string, payload: SubmitNeedSurveyResponseDto) => Promise<void> | void;
}

export function RespondNeedSurveyModal({
  open,
  survey,
  orgOptions,
  programs,
  defaultOrgId = '',
  submitting = false,
  onClose,
  onSubmit,
}: RespondNeedSurveyModalProps) {
  const [orgId, setOrgId] = useState<string>(defaultOrgId);
  const [answersMap, setAnswersMap] = useState<Record<string, string | number | string[]>>({});
  const [proposedTopics, setProposedTopics] = useState<NeedSurveyProposedTopicDto[]>([]);
  const [note, setNote] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!open || !survey) return;
    setOrgId(defaultOrgId || orgOptions[0]?.id || '');
    const initAnswers: Record<string, string | number | string[]> = {};
    for (const q of survey.questions) {
      if (q.type === 'MULTIPLE_CHOICE') {
        initAnswers[q.id] = [];
      } else if (q.type === 'SINGLE_CHOICE') {
        initAnswers[q.id] = q.options?.[0] ?? '';
      } else if (q.type === 'NUMBER') {
        initAnswers[q.id] = 30;
      } else {
        initAnswers[q.id] = '';
      }
    }
    setAnswersMap(initAnswers);
    setProposedTopics([
      {
        programId: programs[0]?.id ?? null,
        topicName: programs[0]?.name ?? 'Huấn luyện định kỳ An toàn vệ sinh lao động',
        expectedLearners: 35,
        preferredQuarter: 'Q2',
        note: '',
      },
    ]);
    setNote('');
    setErrorMsg('');
  }, [open, survey, defaultOrgId, orgOptions, programs]);

  const handleToggleMultiOption = (questionId: string, option: string) => {
    setAnswersMap((prev) => {
      const current = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
      const next = current.includes(option)
        ? current.filter((o) => o !== option)
        : [...current, option];
      return { ...prev, [questionId]: next };
    });
  };

  const handleAddProposedTopic = () => {
    setProposedTopics((prev) => [
      ...prev,
      {
        programId: null,
        topicName: '',
        expectedLearners: 25,
        preferredQuarter: 'Q2',
        note: '',
      },
    ]);
  };

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!survey) return;

    const answers: NeedSurveyAnswerItemDto[] = [];
    for (const q of survey.questions) {
      const val = answersMap[q.id];
      if (q.required) {
        if (
          val === undefined ||
          val === null ||
          val === '' ||
          (Array.isArray(val) && val.length === 0)
        ) {
          setErrorMsg(`Vui lòng trả lời câu hỏi bắt buộc: "${q.prompt}"`);
          return;
        }
      }
      answers.push({
        questionId: q.id,
        value: val ?? null,
      });
    }

    const validTopics = proposedTopics
      .filter((t) => t.topicName.trim().length >= 2)
      .map((t) => ({
        programId: t.programId || null,
        topicName: t.topicName.trim(),
        expectedLearners: Math.max(1, Number(t.expectedLearners) || 1),
        preferredQuarter: t.preferredQuarter ?? 'Q2',
        note: t.note?.trim() || null,
      }));

    setErrorMsg('');
    await onSubmit(survey.id, {
      orgId: orgId || undefined,
      answers,
      proposedTopics: validTopics.length > 0 ? validTopics : undefined,
      note: note.trim() || null,
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={survey ? `Gửi phản hồi khảo sát — ${survey.title}` : 'Gửi phản hồi khảo sát'}
      description="Điền phiếu đăng ký nhu cầu đào tạo của đơn vị thành viên và đề xuất danh mục chuyên đề cần mở lớp."
      maxWidthClassName="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="submit"
            form="respond-need-survey-form"
            disabled={submitting || !survey}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Gửi phiếu phản hồi đơn vị
          </button>
        </>
      }
    >
      {survey ? (
        <form id="respond-need-survey-form" onSubmit={handleSubmitResponse} className="space-y-4">
          {errorMsg ? (
            <div className="rounded-lg border border-danger/30 bg-danger-50 px-3.5 py-2 text-[13px] font-medium text-danger">
              {errorMsg}
            </div>
          ) : null}

          {orgOptions.length > 0 ? (
            <div>
              <label
                htmlFor="resp-org"
                className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
              >
                Đơn vị gửi đăng ký nhu cầu
              </label>
              <select
                id="resp-org"
                value={orgId}
                onChange={(e) => setOrgId(e.target.value)}
                className="vbs-input"
              >
                {orgOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Danh sách câu hỏi khảo sát */}
          <div className="space-y-3">
            {survey.questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-vbs-text">
                    {idx + 1}. {q.prompt}
                    {q.required ? <span className="ml-1 text-danger">*</span> : null}
                  </div>
                  <NeedSurveyQuestionTypeBadge type={q.type} />
                </div>

                {q.type === 'SINGLE_CHOICE' && (
                  <div className="flex flex-wrap gap-2">
                    {(q.options ?? []).map((opt) => {
                      const active = answersMap[q.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswersMap((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                            active
                              ? 'border-brand bg-brand text-white'
                              : 'border-vbs-borderStrong bg-white text-vbs-text hover:border-brand'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.type === 'MULTIPLE_CHOICE' && (
                  <div className="flex flex-wrap gap-2">
                    {(q.options ?? []).map((opt) => {
                      const arr = Array.isArray(answersMap[q.id])
                        ? (answersMap[q.id] as string[])
                        : [];
                      const active = arr.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleToggleMultiOption(q.id, opt)}
                          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                            active
                              ? 'border-brand bg-brand-50 font-semibold text-brand'
                              : 'border-vbs-borderStrong bg-white text-vbs-text hover:border-brand'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.type === 'NUMBER' && (
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={String(answersMap[q.id] ?? '')}
                    onChange={(e) =>
                      setAnswersMap((prev) => ({ ...prev, [q.id]: Number(e.target.value) }))
                    }
                    placeholder={q.placeholder ?? 'Nhập số lượng dự kiến...'}
                    className="vbs-input max-w-xs"
                  />
                )}

                {q.type === 'TEXT' && (
                  <textarea
                    rows={2}
                    value={String(answersMap[q.id] ?? '')}
                    onChange={(e) =>
                      setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder={q.placeholder ?? 'Nhập ý kiến / đề xuất chi tiết của đơn vị...'}
                    className="w-full rounded-lg border border-vbs-borderStrong bg-white px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
                  />
                )}
              </div>
            ))}
          </div>

          {/* Chuyên đề đề xuất kèm theo phiếu khảo sát */}
          <div className="rounded-vbs border border-brand/20 bg-brand-50/40 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[13px] font-bold text-vbs-text">
                Danh mục chuyên đề đơn vị đăng ký mở lớp
              </span>
              <button
                type="button"
                onClick={handleAddProposedTopic}
                className="vbs-btn vbs-btn-secondary h-8 min-h-0 px-2.5 py-1 text-[12px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm chuyên đề
              </button>
            </div>

            <div className="space-y-2.5">
              {proposedTopics.map((topic, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-lg border border-vbs-border bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={topic.topicName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProposedTopics((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, topicName: val } : t))
                        );
                      }}
                      placeholder="Tên chuyên đề đề xuất..."
                      className="vbs-input h-9 text-[12.5px]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={topic.expectedLearners}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setProposedTopics((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, expectedLearners: val } : t))
                        );
                      }}
                      placeholder="Số HV"
                      className="vbs-input h-9 text-[12.5px]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 sm:col-span-3">
                    <select
                      value={topic.preferredQuarter ?? 'Q2'}
                      onChange={(e) => {
                        const q = e.target.value as PlanQuarter;
                        setProposedTopics((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, preferredQuarter: q } : t))
                        );
                      }}
                      className="vbs-input h-9 flex-1 text-[12.5px]"
                    >
                      {PLAN_QUARTERS.map((q) => (
                        <option key={q} value={q}>
                          {PLAN_QUARTER_LABELS_VN[q]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setProposedTopics((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Xóa dòng đề xuất"
                      className="rounded p-1.5 text-vbs-faint hover:bg-danger-50 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="resp-note"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ghi chú bổ sung của đơn vị
            </label>
            <textarea
              id="resp-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú về thời gian giao ca, địa điểm huấn luyện thực tế tại khai trường..."
              className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
            />
          </div>
        </form>
      ) : null}
    </Modal>
  );
}

/* ============================================================================
 * 3. Modal Xem Chi tiết Kết quả Khảo sát & Phản hồi các Đơn vị
 * ========================================================================== */

export interface NeedSurveyDetailModalProps {
  open: boolean;
  survey: NeedSurveyDto | null;
  onClose: () => void;
  onRespondClick?: (survey: NeedSurveyDto) => void;
}

export function NeedSurveyDetailModal({
  open,
  survey,
  onClose,
  onRespondClick,
}: NeedSurveyDetailModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={survey ? survey.title : 'Chi tiết đợt khảo sát nhu cầu'}
      description={
        survey
          ? `Hạn phản hồi: ${formatDateVN(survey.deadline)} · Tỷ lệ hoàn thành: ${formatNumberVN(
              survey.respondedOrgCount,
              0
            )}/${formatNumberVN(survey.targetOrgCount, 0)} đơn vị (${formatNumberVN(
              survey.responseRatePct,
              1
            )}%)`
          : undefined
      }
      maxWidthClassName="max-w-3xl"
      footer={
        <>
          {survey && survey.status === 'OPEN' && onRespondClick ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRespondClick(survey);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Send className="h-4 w-4" />
              Gửi phản hồi đơn vị
            </button>
          ) : null}
          <button type="button" onClick={onClose} className="vbs-btn vbs-btn-secondary">
            Đóng
          </button>
        </>
      }
    >
      {survey ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-vbs border border-vbs-border bg-vbs-surface2 px-4 py-3">
            <div className="flex items-center gap-2">
              <NeedSurveyStatusBadge status={survey.status} />
              {survey.surveyYear ? (
                <Badge variant="brand">Kế hoạch năm {survey.surveyYear}</Badge>
              ) : null}
            </div>
            <span className="text-[12px] text-vbs-muted">
              Ngày phát hành: <strong>{formatDateVN(survey.createdAt)}</strong>
            </span>
          </div>

          {survey.description ? (
            <p className="text-[13px] leading-relaxed text-vbs-muted">{survey.description}</p>
          ) : null}

          <div>
            <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-vbs-text">
              <ClipboardList className="h-4 w-4 text-brand" />
              Cấu trúc câu hỏi ({survey.questions.length} câu)
            </h3>
            <div className="space-y-2">
              {survey.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-vbs-border bg-white px-3.5 py-2.5 text-[13px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-vbs-text">
                      {idx + 1}. {q.prompt}
                    </span>
                    <NeedSurveyQuestionTypeBadge type={q.type} />
                  </div>
                  {q.options && q.options.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {q.options.map((opt) => (
                        <Badge key={opt} variant="neutral">
                          {opt}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-vbs-text">
              <Building2 className="h-4 w-4 text-brand" />
              Phản hồi từ các đơn vị thành viên ({survey.responses?.length ?? survey.respondedOrgCount})
            </h3>
            {!survey.responses || survey.responses.length === 0 ? (
              <div className="rounded-lg border border-dashed border-vbs-borderStrong bg-vbs-surface2 p-5 text-center text-[13px] text-vbs-muted">
                Chưa có bản ghi chi tiết phản hồi hiển thị hoặc đang chờ các đơn vị gửi phiếu về VBS.
              </div>
            ) : (
              <div className="space-y-2.5">
                {survey.responses.map((resp) => (
                  <div
                    key={resp.id}
                    className="rounded-vbs border border-vbs-border bg-white p-3.5 text-[13px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-brand">
                        {resp.orgName || resp.orgCode || resp.orgId}
                      </div>
                      <span className="text-[11.5px] text-vbs-faint">
                        {resp.submittedByName ? `${resp.submittedByName} · ` : ''}
                        {formatDateTimeVN(resp.submittedAt)}
                      </span>
                    </div>

                    {resp.proposedTopics && resp.proposedTopics.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {resp.proposedTopics.map((pt, i) => (
                          <Badge key={i} variant="brand">
                            {pt.topicName} ({formatNumberVN(pt.expectedLearners, 0)} HV
                            {pt.preferredQuarter
                              ? ` · ${PLAN_QUARTER_LABELS_VN[pt.preferredQuarter]}`
                              : ''}
                            )
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {resp.note ? (
                      <p className="mt-1.5 text-[12.5px] text-vbs-muted">Ghi chú: {resp.note}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

/* ============================================================================
 * 4. Modal Tạo Đề xuất Mở lớp Phát sinh từ Đơn vị (createNeedRequest)
 * ========================================================================== */

export interface CreateNeedRequestModalProps {
  open: boolean;
  orgOptions: FlatOrgOption[];
  programs: ProgramDto[];
  defaultOrgId?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateTrainingNeedRequestDto) => Promise<void> | void;
}

export function CreateNeedRequestModal({
  open,
  orgOptions,
  programs,
  defaultOrgId = '',
  submitting = false,
  onClose,
  onSubmit,
}: CreateNeedRequestModalProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateTrainingNeedRequestDto>({
    resolver: zodResolver(CreateTrainingNeedRequestSchema),
    defaultValues: {
      orgId: defaultOrgId,
      programId: '',
      topicName: '',
      expectedLearners: 30,
      preferredQuarter: 'Q2',
      estimatedBudget: 65_000_000,
      reason: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      orgId: defaultOrgId || orgOptions[0]?.id || '',
      programId: programs[0]?.id || '',
      topicName: '',
      expectedLearners: 30,
      preferredQuarter: 'Q2',
      estimatedBudget: 65_000_000,
      reason: '',
    });
  }, [open, defaultOrgId, orgOptions, programs, reset]);

  const watchedBudget = watch('estimatedBudget');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Tạo Đề xuất Mở lớp Phát sinh từ Đơn vị"
      description="Gửi yêu cầu bồi dưỡng / huấn luyện bổ sung ngoài đợt khảo sát định kỳ để Phòng Đào tạo VBS thẩm định."
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="create-need-request-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Gửi đề xuất mở lớp
          </button>
        </>
      }
    >
      <form
        id="create-need-request-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            ...vals,
            orgId: vals.orgId && vals.orgId.trim() ? vals.orgId.trim() : undefined,
            programId: vals.programId && vals.programId.trim() ? vals.programId.trim() : null,
            estimatedBudget:
              vals.estimatedBudget !== null &&
              vals.estimatedBudget !== undefined &&
              Number.isFinite(Number(vals.estimatedBudget))
                ? Number(vals.estimatedBudget)
                : null,
            reason: vals.reason?.trim() ? vals.reason.trim() : null,
          })
        )}
        className="space-y-3.5"
      >
        {orgOptions.length > 0 ? (
          <div>
            <label
              htmlFor="req-org"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Đơn vị thành viên đề xuất
            </label>
            <select id="req-org" {...register('orgId')} className="vbs-input">
              {orgOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="req-program"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Thuộc Chương trình đào tạo (tùy chọn)
          </label>
          <select id="req-program" {...register('programId')} className="vbs-input">
            <option value="">-- Chuyên đề mới / Chưa gắn chương trình --</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.code}] {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="req-topic"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tên chuyên đề / Lớp học đề xuất mở <span className="text-danger">*</span>
          </label>
          <input
            id="req-topic"
            type="text"
            placeholder="Ví dụ: Bồi dưỡng vận hành tời trục giếng đứng & an toàn phòng nổ khí Mê-tan"
            {...register('topicName')}
            className="vbs-input"
          />
          {errors.topicName ? (
            <p className="mt-1 text-[12px] text-danger">{errors.topicName.message}</p>
          ) : null}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="req-learners"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Số học viên dự kiến <span className="text-danger">*</span>
            </label>
            <input
              id="req-learners"
              type="number"
              min={1}
              max={10000}
              {...register('expectedLearners', { valueAsNumber: true })}
              className="vbs-input"
            />
            {errors.expectedLearners ? (
              <p className="mt-1 text-[12px] text-danger">{errors.expectedLearners.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="req-quarter"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Quý mong muốn <span className="text-danger">*</span>
            </label>
            <select id="req-quarter" {...register('preferredQuarter')} className="vbs-input">
              {PLAN_QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {PLAN_QUARTER_LABELS_VN[q]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-budget"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Dự toán (VNĐ)
            </label>
            <input
              id="req-budget"
              type="number"
              min={0}
              step={5_000_000}
              {...register('estimatedBudget', { valueAsNumber: true })}
              className="vbs-input"
            />
            <p className="vbs-tabular mt-1 text-[11px] text-brand">
              {formatVndFull(Number(watchedBudget) || 0)}
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="req-reason"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Thuyết minh lý do cấp thiết mở lớp
          </label>
          <textarea
            id="req-reason"
            rows={3}
            placeholder="Ví dụ: Đưa dây chuyền cơ giới hóa đồng bộ mới vào khai thác lò chợ từ Quý II, cần huấn luyện sát hạch cho kíp vận hành..."
            {...register('reason')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.reason ? (
            <p className="mt-1 text-[12px] text-danger">{errors.reason.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

/* ============================================================================
 * 5. Modal Phê duyệt / Từ chối Đề xuất Mở lớp (decideNeedRequest)
 * ========================================================================== */

export interface DecideNeedRequestModalProps {
  open: boolean;
  request: TrainingNeedRequestDto | null;
  defaultDecision: 'APPROVED' | 'REJECTED';
  annualPlans?: AnnualPlanDto[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (requestId: string, payload: DecideTrainingNeedRequestDto) => Promise<void> | void;
}

export function DecideNeedRequestModal({
  open,
  request,
  defaultDecision,
  annualPlans = [],
  submitting = false,
  onClose,
  onSubmit,
}: DecideNeedRequestModalProps) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<DecideTrainingNeedRequestDto>({
    resolver: zodResolver(DecideTrainingNeedRequestSchema),
    defaultValues: {
      decision: defaultDecision,
      planId: '',
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      decision: defaultDecision,
      planId: annualPlans[0]?.id ?? '',
      note: '',
    });
  }, [open, defaultDecision, annualPlans, reset]);

  const watchedDecision = watch('decision');

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={
        watchedDecision === 'APPROVED'
          ? 'Phê duyệt Đề xuất Mở lớp Đào tạo'
          : 'Từ chối Đề xuất Mở lớp Đào tạo'
      }
      description="Xét duyệt nhu cầu phát sinh từ đơn vị thành viên và tự động kết nối vào Kế hoạch đào tạo năm."
      maxWidthClassName="max-w-lg"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="decide-need-request-form"
            disabled={submitting || !request}
            className={`vbs-btn ${
              watchedDecision === 'REJECTED'
                ? 'bg-danger text-white hover:bg-danger/90'
                : 'vbs-btn-primary'
            }`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : watchedDecision === 'REJECTED' ? (
              <XCircle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {watchedDecision === 'REJECTED' ? 'Xác nhận từ chối' : 'Xác nhận phê duyệt'}
          </button>
        </>
      }
    >
      <form
        id="decide-need-request-form"
        onSubmit={handleSubmit((vals) => {
          if (!request) return;
          return onSubmit(request.id, {
            decision: vals.decision,
            planId:
              vals.decision === 'APPROVED' && vals.planId && vals.planId.trim()
                ? vals.planId.trim()
                : null,
            note: vals.note?.trim() ? vals.note.trim() : null,
          });
        })}
        className="space-y-4"
      >
        {request ? (
          <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-brand">
                {request.orgName || request.orgCode || 'Đơn vị thành viên TKV'}
              </strong>
              <PlanQuarterBadge quarter={request.preferredQuarter} />
            </div>
            <div className="mt-1 font-semibold text-vbs-text">{request.topicName}</div>
            <div className="vbs-tabular mt-1 text-[12px] text-vbs-muted">
              Dự kiến: <strong>{formatNumberVN(request.expectedLearners, 0)} học viên</strong>
              {request.estimatedBudget
                ? ` · Kinh phí dự kiến: ${formatVndFull(request.estimatedBudget)}`
                : ''}
            </div>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="decide-action"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Quyết định thẩm định <span className="text-danger">*</span>
          </label>
          <select id="decide-action" {...register('decision')} className="vbs-input">
            <option value="APPROVED">Phê duyệt đưa vào kế hoạch tổ chức lớp</option>
            <option value="REJECTED">Từ chối / Đề nghị gộp sang đợt kế tiếp</option>
          </select>
        </div>

        {watchedDecision === 'APPROVED' && annualPlans.length > 0 ? (
          <div>
            <label
              htmlFor="decide-plan-id"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Ghép vào Kế hoạch đào tạo năm (tùy chọn)
            </label>
            <select id="decide-plan-id" {...register('planId')} className="vbs-input">
              <option value="">-- Không tự động ghép dòng kế hoạch --</option>
              {annualPlans.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  Năm {pl.year} — {pl.title || `Kế hoạch đào tạo ${pl.year}`}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="decide-note"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Ý kiến phản hồi gửi đơn vị đề xuất
          </label>
          <textarea
            id="decide-note"
            rows={3}
            placeholder="Nhập ý kiến phê duyệt, dự kiến lịch mở lớp hoặc lý do từ chối..."
            {...register('note')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.note ? (
            <p className="mt-1 text-[12px] text-danger">{errors.note.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
