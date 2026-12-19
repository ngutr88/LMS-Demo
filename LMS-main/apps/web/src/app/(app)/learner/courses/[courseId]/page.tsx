'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Info,
  Layers,
  Monitor,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  User,
  UserPlus,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DEFAULT_COMPLETION_THRESHOLDS,
  DEFAULT_COMPLETION_WEIGHTS,
  type ClassDto,
  type CourseInstructorSummaryDto,
  type MaterialDto,
} from '@lms/shared-types';
import {
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import {
  CourseClassesPanel,
  CourseCurriculumAccordion,
  DELIVERY_MODE_SHORT_VN,
  EnrollmentConfirmModal,
  LEARNER_STATUS_PILL_STYLE,
  LearnerAccessDeniedFallback,
  formatFileSizeVN,
  getDeliveryModeLabel,
  getMaterialTypeLabel,
  resolveCourseCoverUrl,
} from '@/components/learner';

type DetailTab = 'content' | 'instructors' | 'other';

function LearnerCourseDetailContent() {
  const params = useParams<{ courseId: string }>();
  const rawCourseId = params?.courseId;
  const courseId = Array.isArray(rawCourseId) ? rawCourseId[0] : (rawCourseId ?? '');

  const [activeTab, setActiveTab] = useState<DetailTab>('content');
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [showAllDocs, setShowAllDocs] = useState(false);

  const courseQuery = useQuery({
    queryKey: ['learner', 'course', courseId],
    queryFn: () => apiClient.getCourse(courseId),
    enabled: Boolean(courseId),
  });

  const classesQuery = useQuery({
    queryKey: ['learner', 'course-classes', courseId],
    queryFn: () => apiClient.listClasses({ courseId, limit: 50 }),
    enabled: Boolean(courseId),
  });

  const course = courseQuery.data?.data ?? null;

  // Hợp nhất danh sách lớp từ GET /classes?courseId=... và course.openClasses (ưu tiên dữ liệu mới nhất)
  const availableClasses: ClassDto[] = useMemo(() => {
    const map = new Map<string, ClassDto>();
    for (const cls of course?.openClasses ?? []) {
      map.set(cls.id, cls);
    }
    for (const cls of classesQuery.data?.data ?? []) {
      map.set(cls.id, cls);
    }
    const list = Array.from(map.values()).filter((cls) => cls.status !== 'CANCELLED' && cls.status !== 'DRAFT');
    // Ưu tiên lớp đang mở đăng ký lên đầu
    list.sort((a, b) => {
      const score = (c: ClassDto) =>
        c.status === 'OPEN_ENROLLMENT' ? 0 : c.status === 'IN_PROGRESS' ? 1 : 2;
      const diff = score(a) - score(b);
      if (diff !== 0) return diff;
      return (Date.parse(a.startDate) || 0) - (Date.parse(b.startDate) || 0);
    });
    return list;
  }, [course?.openClasses, classesQuery.data?.data]);

  useEffect(() => {
    if (availableClasses.length === 0) {
      setSelectedClassId(null);
      return;
    }
    setSelectedClassId((prev) => {
      if (prev && availableClasses.some((c) => c.id === prev)) return prev;
      const firstOpen = availableClasses.find((c) => c.status === 'OPEN_ENROLLMENT');
      return (firstOpen ?? availableClasses[0]).id;
    });
  }, [availableClasses]);

  const selectedClass = useMemo(
    () => availableClasses.find((c) => c.id === selectedClassId) ?? availableClasses[0] ?? null,
    [availableClasses, selectedClassId]
  );

  // Danh sách giảng viên từ course.instructors hoặc trích xuất từ các lớp học
  const instructors: CourseInstructorSummaryDto[] = useMemo(() => {
    const map = new Map<string, CourseInstructorSummaryDto>();
    for (const inst of course?.instructors ?? []) {
      map.set(inst.id, inst);
    }
    for (const cls of availableClasses) {
      if (cls.instructorId && cls.instructorName && !map.has(cls.instructorId)) {
        map.set(cls.instructorId, {
          id: cls.instructorId,
          fullName: cls.instructorName,
          email: cls.instructorEmail ?? null,
          orgName: cls.hostOrgName ?? null,
        });
      }
    }
    return Array.from(map.values());
  }, [course?.instructors, availableClasses]);

  // Tổng hợp tài liệu đính kèm trong đề cương khóa học
  const courseMaterials = useMemo(() => {
    const map = new Map<
      string,
      Pick<
        MaterialDto,
        'id' | 'title' | 'materialType' | 'durationSeconds' | 'pageCount' | 'fileSizeBytes'
      >
    >();
    for (const ch of course?.chapters ?? []) {
      for (const lesson of ch.lessons ?? []) {
        for (const lm of lesson.materials ?? []) {
          if (lm.material && !map.has(lm.material.id)) {
            map.set(lm.material.id, lm.material);
          }
        }
      }
    }
    return Array.from(map.values());
  }, [course?.chapters]);

  const totalLessons = useMemo(() => {
    if (!course) return 0;
    const fromChapters = (course.chapters ?? []).reduce(
      (sum, ch) => sum + (ch.lessons?.length ?? 0),
      0
    );
    return fromChapters || course.lessonCount || 0;
  }, [course]);

  if (courseQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-5">
        <Skeleton className="h-5 w-52" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-80" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2.1fr)_minmax(320px,0.95fr)]">
          <div className="space-y-4">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (courseQuery.isError || !course) {
    const errMsg = isLmsApiError(courseQuery.error)
      ? courseQuery.error.message
      : 'Không tìm thấy thông tin khóa học hoặc đã có lỗi kết nối máy chủ.';

    return (
      <div className="mx-auto max-w-[960px] space-y-4 py-6">
        <Link
          href="/learner/courses"
          className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-brand hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách khóa học
        </Link>
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6 text-danger" />}
          title="Không thể tải chi tiết khóa học"
          description={errMsg}
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void courseQuery.refetch()}
                className="vbs-btn vbs-btn-primary"
              >
                <RefreshCw className="h-4 w-4" />
                Thử lại
              </button>
              <Link href="/learner/courses" className="vbs-btn vbs-btn-secondary">
                Về danh sách khóa học
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const coverUrl = resolveCourseCoverUrl(course.coverImageUrl, `${course.code} ${course.title}`);
  const learnerStatus = course.learnerStatus ?? (availableClasses.some((c) => c.status === 'OPEN_ENROLLMENT') ? 'OPEN_ENROLLMENT' : 'NOT_ENROLLED');
  const statusMeta = LEARNER_STATUS_PILL_STYLE[learnerStatus];
  const isAlreadyEnrolled =
    learnerStatus === 'IN_PROGRESS' ||
    learnerStatus === 'COMPLETED' ||
    learnerStatus === 'OVERDUE' ||
    availableClasses.some(
      (c) =>
        c.myEnrollmentStatus &&
        ['ACTIVE', 'PENDING_APPROVAL', 'WAITLISTED', 'COMPLETED'].includes(c.myEnrollmentStatus)
    );

  const primaryInstructorName = instructors[0]?.fullName ?? 'Đội ngũ Giảng viên VBS';
  const weights = selectedClass?.completionWeights ?? DEFAULT_COMPLETION_WEIGHTS;
  const thresholds = selectedClass?.completionThresholds ?? DEFAULT_COMPLETION_THRESHOLDS;
  const visibleDocs = showAllDocs ? courseMaterials : courseMaterials.slice(0, 3);

  const handleOpenEnrollForClass = (cls: ClassDto) => {
    setSelectedClassId(cls.id);
    setEnrollModalOpen(true);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Breadcrumb & Nút quay lại */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-vbs-faint">
          <Link href="/learner/dashboard" className="hover:text-brand hover:underline">
            Học tập
          </Link>
          <span>›</span>
          <Link href="/learner/courses" className="hover:text-brand hover:underline">
            Khóa học của tôi
          </Link>
          <span>›</span>
          <span className="font-medium text-vbs-muted">{course.title}</span>
        </div>
        <Link
          href="/learner/courses"
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách khóa học
        </Link>
      </div>

      {/* Header / Banner Khóa học (khớp chi-tiet-khoa-hoc.html) */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-bold leading-tight tracking-tight text-vbs-text sm:text-[26px]">
            {course.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[13px] text-vbs-muted">
            <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
            {course.isMandatory ? <Badge variant="danger">Bắt buộc</Badge> : null}
            {course.preventFastForward ? (
              <Badge variant="warning">
                <ShieldAlert className="h-3.5 w-3.5" />
                Chống tua nhanh ATLĐ
              </Badge>
            ) : null}
            <span>
              Mã khóa học: <strong className="text-vbs-text">{course.code}</strong>
            </span>
            {course.updatedAt ? (
              <>
                <span className="hidden h-3.5 border-l border-vbs-borderStrong sm:inline-block" />
                <span>Cập nhật: {formatDateVN(course.updatedAt)}</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {isAlreadyEnrolled ? (
            <a href="#noi-dung" className="vbs-btn vbs-btn-primary px-5 py-2.5">
              <PlayCircle className="h-4 w-4" />
              Vào học ngay
            </a>
          ) : selectedClass && selectedClass.status === 'OPEN_ENROLLMENT' ? (
            <button
              type="button"
              onClick={() => handleOpenEnrollForClass(selectedClass)}
              className="vbs-btn vbs-btn-primary px-5 py-2.5"
            >
              <UserPlus className="h-4 w-4" />
              Đăng ký khóa học
            </button>
          ) : null}
        </div>
      </header>

      {/* Bố cục 2 cột (Cột trái 2.1fr, Cột phải 0.95fr) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2.1fr)_minmax(320px,0.95fr)]">
        {/* CỘT TRÁI */}
        <div className="space-y-4">
          {/* Giới thiệu khóa học + Ảnh bìa nội bộ */}
          <section className="vbs-card grid grid-cols-1 gap-5 p-5 md:grid-cols-[42%_1fr]">
            <figure className="relative min-h-[220px] overflow-hidden rounded-[10px] bg-brand-50">
              <img
                src={coverUrl}
                alt={course.title}
                className="h-full w-full object-cover"
              />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-[#0A1426]/80 to-transparent px-3.5 py-3 text-[12.5px] font-medium text-white">
                <BookOpen className="h-4 w-4 shrink-0 text-accent" />
                <span>
                  {course.programName ?? course.programCategory ?? 'Chương trình Đào tạo VBS – TKV'}
                </span>
              </figcaption>
            </figure>

            <div className="min-w-0">
              <h2 className="text-[16px] font-bold text-vbs-text">Giới thiệu khóa học</h2>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-vbs-text">
                {course.description ||
                  'Khóa học trang bị kiến thức chuyên môn và kỹ năng thực hành theo tiêu chuẩn đào tạo của Trường Quản trị Kinh doanh Vinacomin (VBS — TKV).'}
              </p>

              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex flex-wrap items-baseline gap-2">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-vbs-text">
                    <User className="h-3.5 w-3.5 text-brand" />
                    Giảng viên:
                  </dt>
                  <dd className="text-vbs-muted">{primaryInstructorName}</dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-vbs-text">
                    <Clock className="h-3.5 w-3.5 text-brand" />
                    Thời lượng:
                  </dt>
                  <dd className="vbs-tabular text-vbs-muted">
                    {formatNumberVN(course.estimatedHours, 1)} giờ
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-vbs-text">
                    <Monitor className="h-3.5 w-3.5 text-brand" />
                    Hình thức học:
                  </dt>
                  <dd className="text-vbs-muted">
                    {getDeliveryModeLabel(course.defaultDeliveryMode)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <dt className="inline-flex items-center gap-1.5 font-semibold text-vbs-text">
                    <Award className="h-3.5 w-3.5 text-brand" />
                    Cấp chứng nhận:
                  </dt>
                  <dd className="text-vbs-muted">
                    {course.hasCertificate
                      ? course.certValidityMonths
                        ? `Có (Hiệu lực ${course.certValidityMonths} tháng)`
                        : 'Có chứng nhận điện tử VBS'
                      : 'Không cấp chứng chỉ'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Dải tóm tắt 4 chỉ số */}
          <section className="vbs-card p-5">
            <h2 className="mb-3.5 text-[16px] font-bold text-vbs-text">Thông tin khóa học</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="flex items-center gap-3 xl:border-r xl:border-vbs-border xl:pr-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                  <User className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] text-vbs-muted">Giảng viên</div>
                  <div className="truncate text-[13.5px] font-semibold text-vbs-text">
                    {primaryInstructorName}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 xl:border-r xl:border-vbs-border xl:pr-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                  <Clock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] text-vbs-muted">Thời lượng</div>
                  <div className="vbs-tabular text-[13.5px] font-semibold text-vbs-text">
                    {formatNumberVN(course.estimatedHours, 1)} giờ
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 xl:border-r xl:border-vbs-border xl:pr-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] text-vbs-muted">Đề cương</div>
                  <div className="vbs-tabular text-[13.5px] font-semibold text-vbs-text">
                    {course.chapters?.length ?? course.chapterCount ?? 0} chương · {totalLessons} bài
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand">
                  <Monitor className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] text-vbs-muted">Hình thức học</div>
                  <div className="text-[13.5px] font-semibold text-vbs-text">
                    {DELIVERY_MODE_SHORT_VN[course.defaultDeliveryMode]}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Khối 3 Tab: Nội dung khóa học | Giảng viên | Thông tin khác & Điều kiện hoàn thành / Tiên quyết */}
          <section id="noi-dung" className="vbs-card overflow-hidden">
            <nav
              role="tablist"
              aria-label="Thông tin chi tiết khóa học"
              className="flex gap-6 overflow-x-auto border-b border-vbs-border px-5"
            >
              {(
                [
                  { id: 'content', label: 'Nội dung khóa học' },
                  { id: 'instructors', label: 'Giảng viên' },
                  { id: 'other', label: 'Thông tin khác & Điều kiện hoàn thành' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'shrink-0 border-b-2 py-3.5 text-[13.5px] font-semibold transition-colors',
                      isActive
                        ? 'border-brand text-brand'
                        : 'border-transparent text-vbs-muted hover:text-vbs-text'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            <div className="p-5">
              {activeTab === 'content' ? (
                <div>
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[16px] font-bold text-vbs-text">Nội dung khóa học</h2>
                    <span className="vbs-tabular text-[12.5px] text-vbs-muted">
                      {course.chapters?.length ?? 0} chương · {totalLessons} bài học
                    </span>
                  </div>
                  <CourseCurriculumAccordion chapters={course.chapters ?? []} />
                </div>
              ) : null}

              {activeTab === 'instructors' ? (
                <div>
                  <h2 className="mb-4 text-[16px] font-bold text-vbs-text">Giảng viên phụ trách</h2>
                  {instructors.length === 0 ? (
                    <EmptyState
                      icon={<User className="h-5 w-5" />}
                      title="Đang cập nhật giảng viên"
                      description="Thông tin giảng viên phụ trách sẽ hiển thị khi Phòng Đào tạo VBS phân công lớp học."
                    />
                  ) : (
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {instructors.map((inst) => (
                        <div
                          key={inst.id}
                          className="flex items-center gap-3.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-4"
                        >
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-[16px] font-bold text-white">
                            {getInitialsVN(inst.fullName)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[14.5px] font-bold text-vbs-text">
                              {inst.fullName}
                            </div>
                            {inst.positionName ? (
                              <div className="text-[12.5px] font-medium text-brand">
                                {inst.positionName}
                              </div>
                            ) : null}
                            {inst.orgName ? (
                              <div className="mt-0.5 flex items-center gap-1 text-[12px] text-vbs-muted">
                                <Building2 className="h-3.5 w-3.5 shrink-0 text-vbs-faint" />
                                <span className="truncate">{inst.orgName}</span>
                              </div>
                            ) : null}
                            {inst.email ? (
                              <div className="mt-0.5 truncate text-[12px] text-vbs-faint">
                                {inst.email}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {activeTab === 'other' ? (
                <div className="space-y-5">
                  {/* Tiêu chí & Trọng số hoàn thành */}
                  <div>
                    <h2 className="mb-2.5 text-[16px] font-bold text-vbs-text">
                      Điều kiện hoàn thành khóa học
                    </h2>
                    <p className="mb-3 text-[13px] text-vbs-muted">
                      {selectedClass
                        ? `Áp dụng cho lớp ${selectedClass.code} (${selectedClass.name}):`
                        : 'Cấu hình trọng số đánh giá mặc định theo quy chuẩn VBS – TKV:'}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-[9px] border border-vbs-border bg-vbs-surface2 p-3 text-center">
                        <div className="text-[11.5px] text-vbs-muted">Nội dung học liệu</div>
                        <div className="vbs-tabular mt-1 text-[18px] font-bold text-brand">
                          {weights.content}%
                        </div>
                        <div className="mt-0.5 text-[11px] text-vbs-faint">
                          Tối thiểu {thresholds.minContentPct ?? 80}%
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-vbs-border bg-vbs-surface2 p-3 text-center">
                        <div className="text-[11.5px] text-vbs-muted">Chuyên cần</div>
                        <div className="vbs-tabular mt-1 text-[18px] font-bold text-brand">
                          {weights.attendance}%
                        </div>
                        <div className="mt-0.5 text-[11px] text-vbs-faint">
                          Tối thiểu {thresholds.minAttendancePct ?? 80}%
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-vbs-border bg-vbs-surface2 p-3 text-center">
                        <div className="text-[11.5px] text-vbs-muted">Kiểm tra / Bài tập</div>
                        <div className="vbs-tabular mt-1 text-[18px] font-bold text-brand">
                          {weights.quiz}%
                        </div>
                        <div className="mt-0.5 text-[11px] text-vbs-faint">
                          {thresholds.minQuizScore ? `≥ ${thresholds.minQuizScore} điểm` : 'Theo bài'}
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-vbs-border bg-vbs-surface2 p-3 text-center">
                        <div className="text-[11.5px] text-vbs-muted">Thi cuối khóa</div>
                        <div className="vbs-tabular mt-1 text-[18px] font-bold text-brand">
                          {weights.finalExam}%
                        </div>
                        <div className="mt-0.5 text-[11px] text-vbs-faint">
                          Đạt ≥ {formatNumberVN(thresholds.minFinalScore ?? 7, 1)} điểm
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Điều kiện tiên quyết */}
                  <div className="border-t border-vbs-border pt-4">
                    <h3 className="mb-2.5 text-[14.5px] font-bold text-vbs-text">
                      Khóa học &amp; Năng lực tiên quyết
                    </h3>
                    {course.prerequisites.length === 0 ? (
                      <p className="text-[13px] text-vbs-muted">
                        Khóa học không yêu cầu khóa học tiên quyết. Học viên thuộc đối tượng đào tạo
                        có thể đăng ký trực tiếp.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {course.prerequisites.map((prereq, idx) => (
                          <li
                            key={prereq.id ?? prereq.prereqCourseId ?? idx}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[13px]"
                          >
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 shrink-0 text-brand" />
                              <span className="font-medium text-vbs-text">
                                {prereq.prereqCourseCode ? `[${prereq.prereqCourseCode}] ` : ''}
                                {prereq.prereqCourseTitle ??
                                  prereq.prereqCompetencyName ??
                                  'Điều kiện tiên quyết bắt buộc'}
                                {prereq.minCompetencyLevel
                                  ? ` (Mức năng lực ≥ ${prereq.minCompetencyLevel})`
                                  : ''}
                              </span>
                            </div>
                            {prereq.prereqCourseId ? (
                              <Link
                                href={`/learner/courses/${encodeURIComponent(prereq.prereqCourseId)}`}
                                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand hover:underline"
                              >
                                Xem khóa học
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Thông tin quy chế & hỗ trợ */}
                  <div className="space-y-2.5 border-t border-vbs-border pt-4 text-[13px] text-vbs-muted">
                    <div className="flex items-start gap-2.5">
                      <Award className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <div>
                        <strong className="text-vbs-text">Chứng nhận điện tử: </strong>
                        {course.hasCertificate
                          ? `Cấp sau khi CBQL phê duyệt xét hoàn thành${course.certValidityMonths ? ` (hiệu lực ${course.certValidityMonths} tháng)` : ''}.`
                          : 'Khóa học bồi dưỡng nội bộ, không cấp chứng chỉ.'}
                      </div>
                    </div>
                    {course.preventFastForward ? (
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <div>
                          <strong className="text-vbs-text">Chế độ chống tua ATLĐ: </strong>
                          Học viên bắt buộc xem tối thiểu 95% thời lượng video bài giảng, không được
                          tua vượt mốc đã học.
                        </div>
                      </div>
                    ) : null}
                    <div className="flex items-start gap-2.5">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <div>
                        <strong className="text-vbs-text">Hỗ trợ kỹ thuật &amp; Đào tạo: </strong>
                        Liên hệ Phòng Đào tạo Trường Quản trị Kinh doanh Vinacomin (VBS) trong giờ
                        hành chính khi cần hỗ trợ ghi danh hoặc học liệu.
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {/* Mục tiêu khóa học */}
          {course.objectives && course.objectives.length > 0 ? (
            <section className="vbs-card p-5">
              <div className="mb-3 flex items-center gap-2">
                <Target className="h-4 w-4 text-brand" />
                <h2 className="text-[16px] font-bold text-vbs-text">Mục tiêu khóa học</h2>
              </div>
              <ul className="space-y-2 text-[13.5px] text-vbs-muted">
                {course.objectives.map((obj, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* CỘT PHẢI */}
        <aside className="space-y-4">
          {/* Thẻ tóm tắt khóa học & tiến độ cá nhân */}
          <section className="vbs-card p-5">
            <h2 className="mb-3 text-[16px] font-bold text-vbs-text">Tóm tắt khóa học</h2>
            <dl className="space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Mã khóa học</dt>
                <dd className="font-semibold text-brand">{course.code}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Hình thức</dt>
                <dd className="font-semibold text-vbs-text">
                  {DELIVERY_MODE_SHORT_VN[course.defaultDeliveryMode]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Thời lượng dự kiến</dt>
                <dd className="vbs-tabular font-semibold text-vbs-text">
                  {formatNumberVN(course.estimatedHours, 1)} giờ
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-vbs-muted">Chứng chỉ</dt>
                <dd className="font-semibold text-vbs-text">
                  {course.hasCertificate
                    ? course.certValidityMonths
                      ? `Có (${course.certValidityMonths} tháng)`
                      : 'Có'
                    : 'Không'}
                </dd>
              </div>
              {typeof course.learnerProgressPct === 'number' && course.learnerProgressPct > 0 ? (
                <div className="border-t border-vbs-border pt-2.5">
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span className="text-vbs-muted">Tiến độ của bạn</span>
                    <span className="vbs-tabular font-bold text-success">
                      {formatPercentVN(course.learnerProgressPct, 0)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6EAF0]">
                    <div
                      className="h-full rounded-full bg-success"
                      style={{ width: `${Math.min(100, course.learnerProgressPct)}%` }}
                    />
                  </div>
                </div>
              ) : null}
            </dl>
          </section>

          {/* Danh sách lớp đang mở đăng ký & nút Đăng ký ngay */}
          <CourseClassesPanel
            classes={availableClasses}
            selectedClassId={selectedClassId}
            onSelectClass={setSelectedClassId}
            onOpenEnrollModal={handleOpenEnrollForClass}
            isLoading={classesQuery.isLoading && availableClasses.length === 0}
          />

          {/* Điều kiện tham gia / Tiên quyết */}
          <section className="vbs-card p-5">
            <h2 className="mb-3 text-[16px] font-bold text-vbs-text">Điều kiện tham gia</h2>
            <ul className="space-y-2.5 text-[13px] text-vbs-text">
              {course.prerequisites.length > 0 ? (
                course.prerequisites.map((p, idx) => (
                  <li key={p.id ?? p.prereqCourseId ?? idx} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <div>
                      Hoàn thành{' '}
                      {p.prereqCourseId ? (
                        <Link
                          href={`/learner/courses/${encodeURIComponent(p.prereqCourseId)}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          “{p.prereqCourseTitle ?? p.prereqCourseCode ?? 'Khóa học tiên quyết'}”
                        </Link>
                      ) : (
                        <strong>
                          {p.prereqCompetencyName ?? 'Năng lực tiên quyết'}
                          {p.minCompetencyLevel ? ` (Mức ${p.minCompetencyLevel})` : ''}
                        </strong>
                      )}
                    </div>
                  </li>
                ))
              ) : (
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>Không yêu cầu khóa học tiên quyết</span>
                </li>
              )}
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>Cán bộ, công nhân viên thuộc hệ thống VBS – TKV</span>
              </li>
              {course.preventFastForward ? (
                <li className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <span>Bắt buộc xem đủ thời lượng video (Chống tua ATLĐ)</span>
                </li>
              ) : null}
            </ul>
          </section>

          {/* Tài liệu khóa học */}
          {courseMaterials.length > 0 ? (
            <section className="vbs-card p-5">
              <h2 className="mb-3 text-[16px] font-bold text-vbs-text">Học liệu khóa học</h2>
              <ul className="space-y-2.5">
                {visibleDocs.map((mat) => (
                  <li key={mat.id} className="flex items-start gap-2.5 text-[13px]">
                    {mat.materialType === 'PDF' ? (
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                    ) : mat.materialType === 'SLIDE' ? (
                      <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    ) : (
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-medium text-vbs-text">{mat.title}</div>
                      <div className="text-[11.5px] text-vbs-muted">
                        {getMaterialTypeLabel(mat.materialType)}
                        {mat.fileSizeBytes ? ` · ${formatFileSizeVN(mat.fileSizeBytes)}` : ''}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {courseMaterials.length > 3 ? (
                <button
                  type="button"
                  onClick={() => setShowAllDocs((v) => !v)}
                  className="mt-3 text-[12.5px] font-semibold text-brand hover:underline"
                >
                  {showAllDocs
                    ? 'Thu gọn danh sách học liệu'
                    : `Xem tất cả ${courseMaterials.length} học liệu`}
                </button>
              ) : null}
            </section>
          ) : null}
        </aside>
      </div>

      {/* Popup Xác nhận đăng ký (Modal chuẩn + xử lý 409 PREREQ & WAITLIST) */}
      <EnrollmentConfirmModal
        open={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        course={course}
        selectedClass={selectedClass}
      />
    </div>
  );
}

export default function LearnerCourseDetailPage() {
  return (
    <PermissionGate permission="COURSE_LEARN" fallback={<LearnerAccessDeniedFallback />}>
      <LearnerCourseDetailContent />
    </PermissionGate>
  );
}
