'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Eye,
  FilePenLine,
  FileText,
  Filter,
  Flag,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  EXAM_DIFFICULTIES,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_QUESTION_TYPES,
  QUESTION_REPORT_STATUS_LABELS_VN,
  type CourseDto,
  type ExamDifficulty,
  type ExamPaperDto,
  type ExamQuestionDto,
  type ExamQuestionReportDto,
  type ExamQuestionType,
  type QuestionReportStatus,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatDateTimeVN, formatNumberVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import {
  extractOpsError,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
} from '@/components/ops/OpsUi';
import {
  DifficultyBadge,
  matchesExamSearchVN,
  MatrixPaperGeneratorModal,
  PaperDetailModal,
  QuestionFormModal,
  QuestionReportStatusBadge,
  QuestionTypeBadge,
  ResolveQuestionReportModal,
} from '@/components/exams-ops';
import { cn } from '@/lib/cn';

type QuestionBankTabKey = 'questions' | 'papers' | 'reports';

function isChoiceCorrectForPreview(
  question: ExamQuestionDto,
  choiceId: string
): boolean {
  if (question.correctAnswer === undefined || question.correctAnswer === null) {
    return false;
  }
  if (question.type === 'SINGLE' || question.type === 'TRUE_FALSE') {
    return String(question.correctAnswer) === choiceId;
  }
  if (question.type === 'MULTIPLE' && Array.isArray(question.correctAnswer)) {
    return question.correctAnswer.map(String).includes(choiceId);
  }
  return false;
}

function QuestionBankContent() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<QuestionBankTabKey>('questions');

  // Bộ lọc Tab 1: Ngân hàng 5 loại câu hỏi
  const [questionSearch, setQuestionSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<ExamDifficulty | ''>('');
  const [typeFilter, setTypeFilter] = useState<ExamQuestionType | ''>('');

  // Bộ lọc Tab 2: Danh sách Mã đề
  const [paperSearch, setPaperSearch] = useState('');
  const [paperCourseFilter, setPaperCourseFilter] = useState('');

  // Bộ lọc Tab 3: Báo lỗi câu hỏi từ phòng thi
  const [reportStatusFilter, setReportStatusFilter] = useState<'ALL' | QuestionReportStatus>('ALL');
  const [reportSearch, setReportSearch] = useState('');

  // Trạng thái Modals
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<ExamQuestionDto | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState<ExamQuestionDto | null>(null);

  const [matrixModalOpen, setMatrixModalOpen] = useState(false);
  const [viewingPaper, setViewingPaper] = useState<ExamPaperDto | null>(null);

  const [resolvingReport, setResolvingReport] = useState<ExamQuestionReportDto | null>(null);

  // Tải danh mục khóa học để lọc & gắn câu hỏi / mã đề
  const coursesQuery = useQuery({
    queryKey: ['ops-courses-for-exams'],
    queryFn: () => apiClient.listCourses({ limit: 100 }),
  });
  const courses: CourseDto[] = useMemo(
    () => coursesQuery.data?.data ?? [],
    [coursesQuery.data?.data]
  );
  const courseMap = useMemo(
    () => new Map(courses.map((c) => [c.id, c])),
    [courses]
  );

  // Tải toàn bộ câu hỏi trong phạm vi EXAM_MANAGE
  const questionsQuery = useQuery({
    queryKey: ['ops-exam-questions'],
    queryFn: () => apiClient.listExamQuestions({ limit: 200 }),
  });
  const allQuestions: ExamQuestionDto[] = useMemo(
    () => questionsQuery.data?.data ?? [],
    [questionsQuery.data?.data]
  );
  const questionMap = useMemo(
    () => new Map(allQuestions.map((q) => [q.id, q])),
    [allQuestions]
  );

  // Tải danh sách mã đề
  const papersQuery = useQuery({
    queryKey: ['ops-exam-papers'],
    queryFn: () => apiClient.listExamPapers(),
  });
  const allPapers: ExamPaperDto[] = useMemo(
    () => papersQuery.data?.data ?? [],
    [papersQuery.data?.data]
  );

  // Tải danh sách báo lỗi câu hỏi từ phòng thi
  const reportsQuery = useQuery({
    queryKey: ['ops-exam-question-reports'],
    queryFn: () => apiClient.listExamQuestionReports(),
  });
  const allReports: ExamQuestionReportDto[] = useMemo(
    () => reportsQuery.data?.data ?? [],
    [reportsQuery.data?.data]
  );

  const existingTopics = useMemo(
    () =>
      Array.from(
        new Set(allQuestions.map((q) => q.topic).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, 'vi')),
    [allQuestions]
  );

  // Lọc câu hỏi phía client với .toLocaleLowerCase('vi')
  const filteredQuestions = useMemo(() => {
    const normalizedSearch = questionSearch.trim().toLocaleLowerCase('vi');
    return allQuestions.filter((q) => {
      if (topicFilter && q.topic !== topicFilter) return false;
      if (courseFilter && q.courseId !== courseFilter) return false;
      if (difficultyFilter && q.difficulty !== difficultyFilter) return false;
      if (typeFilter && q.type !== typeFilter) return false;
      if (normalizedSearch) {
        const courseName = q.courseId ? courseMap.get(q.courseId)?.title ?? '' : '';
        const haystack = `${q.topic} ${q.stem} ${q.explanation ?? ''} ${courseName}`.toLocaleLowerCase('vi');
        if (!haystack.includes(normalizedSearch) && !matchesExamSearchVN(haystack, normalizedSearch)) {
          return false;
        }
      }
      return true;
    });
  }, [
    allQuestions,
    topicFilter,
    courseFilter,
    difficultyFilter,
    typeFilter,
    questionSearch,
    courseMap,
  ]);

  // Lọc mã đề
  const filteredPapers = useMemo(() => {
    const normalizedSearch = paperSearch.trim().toLocaleLowerCase('vi');
    return allPapers.filter((p) => {
      if (paperCourseFilter && p.courseId !== paperCourseFilter) return false;
      if (normalizedSearch) {
        const courseName = p.courseId ? courseMap.get(p.courseId)?.title ?? '' : '';
        const haystack = `${p.code} ${p.title ?? ''} ${courseName}`.toLocaleLowerCase('vi');
        if (!haystack.includes(normalizedSearch) && !matchesExamSearchVN(haystack, normalizedSearch)) {
          return false;
        }
      }
      return true;
    });
  }, [allPapers, paperCourseFilter, paperSearch, courseMap]);

  // Lọc báo lỗi câu hỏi
  const filteredReports = useMemo(() => {
    const normalizedSearch = reportSearch.trim().toLocaleLowerCase('vi');
    return allReports.filter((r) => {
      if (reportStatusFilter !== 'ALL' && r.status !== reportStatusFilter) return false;
      if (normalizedSearch) {
        const linkedQuestion = questionMap.get(r.questionId);
        const haystack = `${r.reason} ${r.details ?? ''} ${r.questionStem ?? linkedQuestion?.stem ?? ''} ${r.questionTopic ?? linkedQuestion?.topic ?? ''} ${r.reportedByName ?? ''}`.toLocaleLowerCase('vi');
        if (!haystack.includes(normalizedSearch) && !matchesExamSearchVN(haystack, normalizedSearch)) {
          return false;
        }
      }
      return true;
    });
  }, [allReports, reportStatusFilter, reportSearch, questionMap]);

  const openReportCount = useMemo(
    () => allReports.filter((r) => r.status === 'OPEN').length,
    [allReports]
  );

  // Xóa câu hỏi
  const deleteQuestionMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteExamQuestion(id),
    onSuccess: () => {
      toast.success('Đã xóa câu hỏi khỏi ngân hàng đề');
      setDeletingQuestion(null);
      void queryClient.invalidateQueries({ queryKey: ['ops-exam-questions'] });
    },
    onError: (err) => {
      toast.error('Không thể xóa câu hỏi', extractOpsError(err).message);
    },
  });

  const handleOpenCreateQuestion = () => {
    setEditingQuestion(null);
    setQuestionModalOpen(true);
  };

  const handleOpenEditQuestion = (question: ExamQuestionDto) => {
    setEditingQuestion(question);
    setQuestionModalOpen(true);
  };

  const handleOpenEditQuestionById = (questionId: string) => {
    const existing = questionMap.get(questionId);
    if (existing) {
      handleOpenEditQuestion(existing);
      return;
    }
    // Trường hợp câu hỏi chưa nằm trong trang cache hiện tại, tạo stub có id để QuestionFormModal tự gọi getExamQuestion(id)
    setEditingQuestion({
      id: questionId,
      topic: '',
      type: 'SINGLE',
      difficulty: 'MEDIUM',
      stem: '',
      choices: [],
      points: 1,
    });
    setQuestionModalOpen(true);
  };

  const refreshAllData = () => {
    void Promise.all([
      questionsQuery.refetch(),
      papersQuery.refetch(),
      reportsQuery.refetch(),
    ]);
  };

  const isRefreshing =
    questionsQuery.isFetching || papersQuery.isFetching || reportsQuery.isFetching;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <OpsBreadcrumb items={[{ label: 'Ngân hàng câu hỏi & Đề thi' }]} />

      <OpsPageHeader
        title="Ngân hàng câu hỏi & Ma trận đề thi"
        subtitle="Quản trị 5 định dạng câu hỏi sát hạch VBS–TKV, sinh mã đề tự động theo ma trận đa quy tắc và xử lý phản ánh câu hỏi từ phòng thi."
        actions={
          <>
            <button
              type="button"
              onClick={refreshAllData}
              disabled={isRefreshing}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => setMatrixModalOpen(true)}
              className="vbs-btn vbs-btn-secondary"
            >
              <Sparkles className="h-4 w-4 text-accent" />
              Sinh đề theo ma trận
            </button>
            <button
              type="button"
              onClick={handleOpenCreateQuestion}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Thêm câu hỏi
            </button>
          </>
        }
      />

      {/* 4 Thẻ KPI tổng quan ngân hàng khảo thí */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng số câu hỏi"
          value={allQuestions.length}
          subtitle={`${formatNumberVN(existingTopics.length, 0)} chuyên đề đào tạo`}
          tone="brand"
          icon={<BookOpenCheck className="h-5 w-5" />}
          loading={questionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Câu tự luận & ghép đôi"
          value={
            allQuestions.filter((q) => q.type === 'ESSAY' || q.type === 'MATCHING').length
          }
          subtitle="Đánh giá chuyên sâu thực hành mỏ"
          tone="green"
          icon={<Layers className="h-5 w-5" />}
          loading={questionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Mã đề khảo thí đã sinh"
          value={allPapers.length}
          subtitle="Sẵn sàng gắn vào ca thi trực tuyến"
          tone="amber"
          icon={<ClipboardList className="h-5 w-5" />}
          loading={papersQuery.isLoading}
        />
        <OpsKpiCard
          label="Báo lỗi câu hỏi chờ xử lý"
          value={openReportCount}
          subtitle={`Tổng ${formatNumberVN(allReports.length, 0)} phản ánh từ phòng thi`}
          tone={openReportCount > 0 ? 'red' : 'green'}
          icon={<Flag className="h-5 w-5" />}
          loading={reportsQuery.isLoading}
        />
      </section>

      {/* Thanh chuyển 3 Tab rõ ràng */}
      <div
        role="tablist"
        aria-label="Phân mục Ngân hàng câu hỏi và Đề thi"
        className="flex flex-wrap items-center gap-2 border-b border-vbs-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'questions'}
          onClick={() => setActiveTab('questions')}
          className={cn(
            'inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border px-4 py-2 text-[13.5px] font-semibold transition-colors',
            activeTab === 'questions'
              ? 'border-brand bg-brand text-white shadow-sm'
              : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
          )}
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>Ngân hàng 5 loại câu hỏi</span>
          <span
            className={cn(
              'vbs-tabular rounded-full px-2 py-0.5 text-[11.5px] font-bold',
              activeTab === 'questions'
                ? 'bg-white/20 text-white'
                : 'bg-vbs-bg text-vbs-muted'
            )}
          >
            {formatNumberVN(allQuestions.length, 0)}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'papers'}
          onClick={() => setActiveTab('papers')}
          className={cn(
            'inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border px-4 py-2 text-[13.5px] font-semibold transition-colors',
            activeTab === 'papers'
              ? 'border-brand bg-brand text-white shadow-sm'
              : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
          )}
        >
          <ClipboardList className="h-4 w-4" />
          <span>Danh sách Mã đề &amp; Ma trận</span>
          <span
            className={cn(
              'vbs-tabular rounded-full px-2 py-0.5 text-[11.5px] font-bold',
              activeTab === 'papers'
                ? 'bg-white/20 text-white'
                : 'bg-vbs-bg text-vbs-muted'
            )}
          >
            {formatNumberVN(allPapers.length, 0)}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reports'}
          onClick={() => setActiveTab('reports')}
          className={cn(
            'inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border px-4 py-2 text-[13.5px] font-semibold transition-colors',
            activeTab === 'reports'
              ? 'border-brand bg-brand text-white shadow-sm'
              : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
          )}
        >
          <Flag className="h-4 w-4" />
          <span>Báo lỗi câu hỏi từ phòng thi</span>
          <span
            className={cn(
              'vbs-tabular rounded-full px-2 py-0.5 text-[11.5px] font-bold',
              activeTab === 'reports'
                ? 'bg-white/20 text-white'
                : openReportCount > 0
                  ? 'bg-danger-50 text-danger'
                  : 'bg-vbs-bg text-vbs-muted'
            )}
          >
            {formatNumberVN(openReportCount, 0)}
          </span>
        </button>
      </div>

      {/* =====================================================================
       * TAB 1: NGÂN HÀNG 5 LOẠI CÂU HỎI
       * =================================================================== */}
      {activeTab === 'questions' && (
        <section className="space-y-4">
          {questionsQuery.isError ? (
            <OpsErrorBanner
              error={questionsQuery.error}
              onRetry={() => void questionsQuery.refetch()}
            />
          ) : null}

          {/* Bộ lọc đa chiều */}
          <div className="vbs-card space-y-3 p-4">
            <div className="grid gap-3 md:grid-cols-12">
              <label className="relative block md:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  className="vbs-input pl-9"
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  placeholder="Tìm nội dung câu hỏi, chuyên đề, giải thích..."
                />
              </label>

              <select
                className="vbs-input md:col-span-3"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                aria-label="Lọc theo chuyên đề"
              >
                <option value="">Tất cả chuyên đề</option>
                {existingTopics.map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>

              <select
                className="vbs-input md:col-span-2"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                aria-label="Lọc theo khóa học"
              >
                <option value="">Tất cả khóa học</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code ? `${course.code} — ` : ''}
                    {course.title}
                  </option>
                ))}
              </select>

              <select
                className="vbs-input md:col-span-2"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as ExamDifficulty | '')}
                aria-label="Lọc theo độ khó"
              >
                <option value="">Mọi độ khó</option>
                {EXAM_DIFFICULTIES.map((diff) => (
                  <option key={diff} value={diff}>
                    {EXAM_DIFFICULTY_LABELS_VN[diff]}
                  </option>
                ))}
              </select>
            </div>

            {/* Phím lọc nhanh 5 loại câu hỏi */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTypeFilter('')}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                    typeFilter === ''
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
                  )}
                >
                  Tất cả định dạng ({formatNumberVN(allQuestions.length, 0)})
                </button>

                {EXAM_QUESTION_TYPES.map((qType) => {
                  const count = allQuestions.filter((q) => q.type === qType).length;
                  const active = typeFilter === qType;
                  return (
                    <button
                      key={qType}
                      type="button"
                      onClick={() => setTypeFilter(active ? '' : qType)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                        active
                          ? 'border-brand bg-brand text-white'
                          : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
                      )}
                    >
                      {EXAM_QUESTION_TYPE_LABELS_VN[qType]} ({formatNumberVN(count, 0)})
                    </button>
                  );
                })}
              </div>

              {(questionSearch ||
                topicFilter ||
                courseFilter ||
                difficultyFilter ||
                typeFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuestionSearch('');
                    setTopicFilter('');
                    setCourseFilter('');
                    setDifficultyFilter('');
                    setTypeFilter('');
                  }}
                  className="text-[12px] font-semibold text-brand hover:underline"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          </div>

          {/* Danh sách thẻ câu hỏi */}
          {questionsQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((item) => (
                <Skeleton key={item} className="h-48" />
              ))}
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="vbs-card p-6">
              <EmptyState
                icon={<BookOpenCheck className="h-5 w-5" />}
                title="Không có câu hỏi phù hợp"
                description="Thay đổi tiêu chí lọc hoặc thêm câu hỏi mới vào ngân hàng đề khảo thí."
                action={
                  <button
                    type="button"
                    className="vbs-btn vbs-btn-primary"
                    onClick={handleOpenCreateQuestion}
                  >
                    <Plus className="h-4 w-4" />
                    Thêm câu hỏi mới
                  </button>
                }
              />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredQuestions.map((question, idx) => {
                const course = question.courseId ? courseMap.get(question.courseId) : null;
                return (
                  <article
                    key={question.id}
                    className="vbs-card flex flex-col justify-between p-5 transition-colors hover:border-brand/35"
                  >
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-vbs-bg px-2 py-0.5 text-[11.5px] font-bold text-vbs-muted">
                            #{idx + 1}
                          </span>
                          <QuestionTypeBadge type={question.type} />
                          <DifficultyBadge difficulty={question.difficulty} />
                          {question.type === 'MULTIPLE' &&
                          question.partialCredit !== false ? (
                            <Badge variant="brand">Chấm từng phần</Badge>
                          ) : null}
                          {question.isShared === false ? (
                            <Badge variant="neutral">Nội bộ đơn vị</Badge>
                          ) : null}
                        </div>
                        <span className="vbs-tabular shrink-0 rounded-md bg-brand-50 px-2.5 py-0.5 text-[12px] font-bold text-brand">
                          {formatNumberVN(question.points, 2)} điểm
                        </span>
                      </div>

                      <h2 className="mt-3 text-[14.5px] font-bold leading-relaxed text-vbs-text">
                        {question.stem}
                      </h2>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-vbs-muted">
                        <span className="inline-flex items-center gap-1 font-medium text-brand">
                          <Filter className="h-3.5 w-3.5" />
                          {question.topic}
                        </span>
                        {course ? (
                          <>
                            <span>·</span>
                            <span>
                              {course.code ? `${course.code}: ` : ''}
                              {course.title}
                            </span>
                          </>
                        ) : null}
                      </div>

                      {/* Xem trước phương án / cặp ghép / hướng dẫn chấm */}
                      {question.choices && question.choices.length > 0 ? (
                        <ul className="mt-3 space-y-1.5 text-[12.5px]">
                          {question.choices.slice(0, 5).map((choice) => {
                            const correct = isChoiceCorrectForPreview(question, choice.id);
                            return (
                              <li
                                key={choice.id}
                                className={cn(
                                  'flex items-start gap-2 rounded-lg border px-2.5 py-1.5',
                                  correct
                                    ? 'border-success/35 bg-success-50/65 font-semibold text-success'
                                    : 'border-vbs-border bg-vbs-surface2 text-vbs-muted'
                                )}
                              >
                                <span className="font-bold uppercase">{choice.id}.</span>
                                <span className="flex-1">{choice.text}</span>
                                {correct ? (
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}

                      {question.type === 'MATCHING' &&
                      question.matchingPairs &&
                      question.matchingPairs.length > 0 ? (
                        <div className="mt-3 space-y-1.5 text-[12px]">
                          {question.matchingPairs.slice(0, 4).map((pair) => (
                            <div
                              key={pair.id}
                              className="grid gap-2 rounded-lg border border-vbs-border bg-vbs-surface2 px-2.5 py-1.5 sm:grid-cols-2"
                            >
                              <span className="font-semibold text-vbs-text">{pair.left}</span>
                              <span className="text-vbs-muted">↔ {pair.right}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {question.explanation ? (
                        <div className="mt-3 rounded-lg border border-vbs-border bg-vbs-surface2 px-3 py-2 text-[12px] leading-relaxed text-vbs-muted">
                          <strong className="text-vbs-text">
                            {question.type === 'ESSAY'
                              ? 'Đáp án mẫu / Hướng dẫn chấm:'
                              : 'Giải thích:'}
                          </strong>{' '}
                          {question.explanation}
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-vbs-border pt-3">
                      <span className="font-mono text-[11px] text-vbs-faint">
                        ID: {question.id.slice(-12)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditQuestion(question)}
                          className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
                        >
                          <FilePenLine className="h-3.5 w-3.5" />
                          Sửa câu hỏi
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingQuestion(question)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] border border-danger/30 bg-vbs-surface px-3 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
       * TAB 2: DANH SÁCH MÃ ĐỀ & SINH ĐỀ THEO MA TRẬN
       * =================================================================== */}
      {activeTab === 'papers' && (
        <section className="space-y-4">
          {papersQuery.isError ? (
            <OpsErrorBanner
              error={papersQuery.error}
              onRetry={() => void papersQuery.refetch()}
            />
          ) : null}

          <div className="vbs-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  className="vbs-input pl-9"
                  value={paperSearch}
                  onChange={(e) => setPaperSearch(e.target.value)}
                  placeholder="Tìm mã đề (VD: VBS-ATLD-2026-A), tiêu đề đề thi..."
                />
              </label>

              <select
                className="vbs-input"
                value={paperCourseFilter}
                onChange={(e) => setPaperCourseFilter(e.target.value)}
                aria-label="Lọc mã đề theo khóa học"
              >
                <option value="">Tất cả khóa học</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code ? `${course.code} — ` : ''}
                    {course.title}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setMatrixModalOpen(true)}
              className="vbs-btn vbs-btn-primary shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              Sinh 1–10 mã đề theo ma trận
            </button>
          </div>

          {papersQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((k) => (
                <Skeleton key={k} className="h-24 w-full" />
              ))}
            </div>
          ) : filteredPapers.length === 0 ? (
            <div className="vbs-card p-6">
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="Chưa có mã đề khảo thí"
                description="Thiết lập ma trận chuyên đề và độ khó để hệ thống bốc câu hỏi tự động sinh nhiều mã đề cho ca thi."
                action={
                  <button
                    type="button"
                    onClick={() => setMatrixModalOpen(true)}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Sparkles className="h-4 w-4" />
                    Sinh mã đề theo ma trận
                  </button>
                }
              />
            </div>
          ) : (
            <div className="vbs-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-4 py-3">Mã đề &amp; Tiêu đề</th>
                      <th className="px-4 py-3">Khóa học</th>
                      <th className="px-4 py-3">Số câu &amp; Tổng điểm</th>
                      <th className="px-4 py-3">Cấu hình đảo đề</th>
                      <th className="px-4 py-3">Ngày khởi tạo</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border">
                    {filteredPapers.map((paper) => {
                      const course = paper.courseId
                        ? courseMap.get(paper.courseId)
                        : null;
                      const questionCount =
                        paper.questionIds?.length || paper.questions?.length || 0;
                      const computedPoints =
                        paper.totalPoints && paper.totalPoints > 0
                          ? paper.totalPoints
                          : (paper.questionIds ?? []).reduce(
                              (sum, qId) => sum + (questionMap.get(qId)?.points ?? 1),
                              0
                            );

                      return (
                        <tr key={paper.id} className="hover:bg-brand-50/30">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <Badge variant="brand">{paper.code}</Badge>
                              {paper.rules && paper.rules.length > 0 ? (
                                <Badge variant="neutral">
                                  {formatNumberVN(paper.rules.length, 0)} quy tắc ma trận
                                </Badge>
                              ) : null}
                            </div>
                            <div className="mt-1 font-bold text-vbs-text">
                              {paper.title || `Đề khảo thí ${paper.code}`}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-vbs-muted">
                            {course ? (
                              <div>
                                <div className="font-semibold text-vbs-text">
                                  {course.code}
                                </div>
                                <div className="text-[12px]">{course.title}</div>
                              </div>
                            ) : (
                              <span className="text-vbs-faint">Ngân hàng chung</span>
                            )}
                          </td>

                          <td className="vbs-tabular px-4 py-3.5">
                            <div className="font-bold text-vbs-text">
                              {formatNumberVN(questionCount, 0)} câu hỏi
                            </div>
                            <div className="text-[12px] text-vbs-muted">
                              Thang điểm: {formatNumberVN(computedPoints, 2)} đ
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-[12px] text-vbs-muted">
                            <div className="inline-flex items-center gap-1.5">
                              <Shuffle className="h-3.5 w-3.5 text-brand" />
                              <span>
                                {paper.shuffleQuestions !== false
                                  ? 'Đảo câu'
                                  : 'Cố định câu'}{' '}
                                ·{' '}
                                {paper.shuffleChoices !== false
                                  ? 'Đảo đáp án'
                                  : 'Cố định đáp án'}
                              </span>
                            </div>
                          </td>

                          <td className="vbs-tabular px-4 py-3.5 text-vbs-muted">
                            {formatDateTimeVN(paper.createdAt)}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => setViewingPaper(paper)}
                              className="vbs-btn vbs-btn-secondary min-h-[34px] px-3 py-1.5 text-[12px]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Xem chi tiết đề
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
       * TAB 3: BÁO LỖI CÂU HỎI TỪ PHÒNG THI
       * =================================================================== */}
      {activeTab === 'reports' && (
        <section className="space-y-4">
          {reportsQuery.isError ? (
            <OpsErrorBanner
              error={reportsQuery.error}
              onRetry={() => void reportsQuery.refetch()}
            />
          ) : null}

          <div className="vbs-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'ALL', label: `Tất cả (${formatNumberVN(allReports.length, 0)})` },
                  {
                    key: 'OPEN',
                    label: `${QUESTION_REPORT_STATUS_LABELS_VN.OPEN} (${formatNumberVN(openReportCount, 0)})`,
                  },
                  {
                    key: 'RESOLVED',
                    label: `${QUESTION_REPORT_STATUS_LABELS_VN.RESOLVED} (${formatNumberVN(allReports.length - openReportCount, 0)})`,
                  },
                ] as const
              ).map((tab) => {
                const active = reportStatusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setReportStatusFilter(tab.key)}
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40 hover:text-brand'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <label className="relative block w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                className="vbs-input pl-9"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Tìm lý do báo lỗi, nội dung câu hỏi, người gửi..."
              />
            </label>
          </div>

          {reportsQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((k) => (
                <Skeleton key={k} className="h-28 w-full" />
              ))}
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="vbs-card p-6">
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="Không có báo lỗi câu hỏi nào"
                description="Mọi phản ánh về câu hỏi do thí sinh gửi trực tiếp từ phòng thi trực tuyến sẽ xuất hiện tại đây để Giảng viên rà soát."
              />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((report) => {
                const linkedQuestion = questionMap.get(report.questionId);
                const stemText =
                  report.questionStem ||
                  linkedQuestion?.stem ||
                  `Mã câu hỏi: ${report.questionId}`;
                const topicText =
                  report.questionTopic || linkedQuestion?.topic || 'Chuyên đề khảo thí';

                return (
                  <article
                    key={report.id}
                    className="vbs-card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <QuestionReportStatusBadge status={report.status} />
                        <Badge variant="brand">{topicText}</Badge>
                        <span className="vbs-tabular text-[12px] text-vbs-faint">
                          Phản ánh lúc: {formatDateTimeVN(report.createdAt)}
                        </span>
                      </div>

                      <h3 className="text-[14.5px] font-bold leading-snug text-vbs-text">
                        {stemText}
                      </h3>

                      <div className="rounded-lg border border-warning/30 bg-warning-50/60 px-3.5 py-2.5 text-[13px]">
                        <div className="font-semibold text-[#B4791A]">
                          Nội dung báo lỗi ({report.reportedByName || report.reportedBy}):{' '}
                          <span className="text-vbs-text">{report.reason}</span>
                        </div>
                        {report.details ? (
                          <p className="mt-1 text-[12.5px] text-vbs-muted">
                            {report.details}
                          </p>
                        ) : null}
                      </div>

                      {report.status === 'RESOLVED' && report.resolutionNote ? (
                        <div className="rounded-lg border border-success/30 bg-success-50/60 px-3.5 py-2 text-[12.5px] text-vbs-text">
                          <strong className="text-success">
                            Kết quả xử lý
                            {report.resolvedByName ? ` (${report.resolvedByName})` : ''}:
                          </strong>{' '}
                          {report.resolutionNote}
                          {report.resolvedAt ? (
                            <span className="vbs-tabular ml-2 text-[11.5px] text-vbs-faint">
                              ({formatDateTimeVN(report.resolvedAt)})
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEditQuestionById(report.questionId)}
                        className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px]"
                      >
                        <FilePenLine className="h-3.5 w-3.5" />
                        Sửa câu hỏi
                      </button>

                      <button
                        type="button"
                        onClick={() => setResolvingReport(report)}
                        className={cn(
                          'vbs-btn min-h-[36px] px-3.5 py-1.5 text-[12.5px]',
                          report.status === 'OPEN'
                            ? 'vbs-btn-primary'
                            : 'vbs-btn-secondary'
                        )}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {report.status === 'OPEN' ? 'Xử lý báo lỗi' : 'Xem ghi chú xử lý'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal Tạo / Cập nhật đủ 5 dạng câu hỏi */}
      <QuestionFormModal
        open={questionModalOpen}
        onClose={() => {
          setQuestionModalOpen(false);
          setEditingQuestion(null);
        }}
        question={editingQuestion}
        courses={courses}
        existingTopics={existingTopics}
        onSaved={() => {
          void Promise.all([
            queryClient.invalidateQueries({ queryKey: ['ops-exam-questions'] }),
            queryClient.invalidateQueries({ queryKey: ['ops-exam-papers'] }),
            queryClient.invalidateQueries({ queryKey: ['ops-exam-question-reports'] }),
          ]);
        }}
      />

      {/* Modal Xác nhận xóa câu hỏi */}
      <Modal
        open={Boolean(deletingQuestion)}
        onClose={() => setDeletingQuestion(null)}
        maxWidthClassName="max-w-md"
        title="Xác nhận xóa câu hỏi khỏi ngân hàng đề"
        description="Câu hỏi sẽ được đánh dấu xóa mềm để không ảnh hưởng đến lịch sử các bài thi đã nộp trước đó."
        footer={
          <>
            <button
              type="button"
              className="vbs-btn vbs-btn-secondary"
              onClick={() => setDeletingQuestion(null)}
              disabled={deleteQuestionMutation.isPending}
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() =>
                deletingQuestion && deleteQuestionMutation.mutate(deletingQuestion.id)
              }
              disabled={deleteQuestionMutation.isPending}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-[10px] bg-danger px-4 py-2 text-[13.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-55"
            >
              {deleteQuestionMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Xóa câu hỏi
            </button>
          </>
        }
      >
        {deletingQuestion ? (
          <div className="flex items-start gap-3 rounded-vbs border border-danger/25 bg-danger-50/70 p-3.5 text-[13px] text-vbs-text">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div>
              <div className="font-semibold text-danger">{deletingQuestion.topic}</div>
              <p className="mt-1 line-clamp-3">{deletingQuestion.stem}</p>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modal Sinh 1..10 Mã đề tự động theo Ma trận */}
      <MatrixPaperGeneratorModal
        open={matrixModalOpen}
        onClose={() => setMatrixModalOpen(false)}
        courses={courses}
        allQuestions={allQuestions}
        existingTopics={existingTopics}
        onGenerated={() => {
          setActiveTab('papers');
          void queryClient.invalidateQueries({ queryKey: ['ops-exam-papers'] });
        }}
      />

      {/* Modal Xem chi tiết Mã đề */}
      <PaperDetailModal
        open={Boolean(viewingPaper)}
        onClose={() => setViewingPaper(null)}
        paper={viewingPaper}
        fallbackQuestionMap={questionMap}
      />

      {/* Modal Xử lý báo lỗi câu hỏi */}
      <ResolveQuestionReportModal
        open={Boolean(resolvingReport)}
        onClose={() => setResolvingReport(null)}
        report={resolvingReport}
        onEditQuestion={(questionId) => handleOpenEditQuestionById(questionId)}
        onResolved={() => {
          void queryClient.invalidateQueries({
            queryKey: ['ops-exam-question-reports'],
          });
        }}
      />
    </div>
  );
}

export default function QuestionBankPage() {
  return (
    <PermissionGate
      permission="EXAM_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền quản lý ngân hàng câu hỏi & đề thi"
          description="Chức năng này yêu cầu quyền EXAM_MANAGE dành cho Giảng viên (GV), Cán bộ Quản lý Đào tạo (CBQL) và Quản trị hệ thống (AD)."
        />
      }
    >
      <QuestionBankContent />
    </PermissionGate>
  );
}
