'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  FolderKanban,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  type CreateProgramDto,
  type ProgramDto,
} from '@lms/shared-types';
import { formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import { ProgramFormModal } from '@/components/ops/ProgramFormModal';
import { CourseEditorModal } from '@/components/ops/CourseEditorModal';
import {
  CourseStatusBadge,
  DeliveryModeBadge,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsPageHeader,
  ProgramStatusBadge,
  extractOpsError,
} from '@/components/ops/OpsUi';

function ProgramsAndCoursesContent() {
  const queryClient = useQueryClient();

  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('');
  const [programSearch, setProgramSearch] = useState('');
  const [courseSearch, setCourseSearch] = useState('');

  // Program modal
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programModalMode, setProgramModalMode] = useState<'create' | 'edit'>('create');
  const [editingProgram, setEditingProgram] = useState<ProgramDto | null>(null);

  // Course editor modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);

  const programsQuery = useQuery({
    queryKey: ['ops-programs'],
    queryFn: () => apiClient.listPrograms({ page: 1, limit: 200 }),
  });

  const coursesQuery = useQuery({
    queryKey: ['ops-courses'],
    queryFn: () => apiClient.listCourses({ page: 1, limit: 200 }),
  });

  const programs = useMemo(() => programsQuery.data?.data ?? [], [programsQuery.data?.data]);
  const courses = useMemo(() => coursesQuery.data?.data ?? [], [coursesQuery.data?.data]);

  // Nhóm chủ đề (categories)
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of programs) {
      const cat = p.category || 'Chưa phân nhóm';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (programSearch.trim()) {
        return (
          matchesSearchVN(p.name, programSearch) ||
          matchesSearchVN(p.code, programSearch) ||
          matchesSearchVN(p.category, programSearch) ||
          matchesSearchVN(p.programType, programSearch)
        );
      }
      return true;
    });
  }, [programs, selectedCategory, programSearch]);

  const filteredCourses = useMemo(() => {
    const visibleProgramIds = new Set(filteredPrograms.map((p) => p.id));
    return courses.filter((c) => {
      if (selectedProgramId) {
        if (c.programId !== selectedProgramId) return false;
      } else if (selectedCategory) {
        if (!c.programId || !visibleProgramIds.has(c.programId)) return false;
      }
      if (courseSearch.trim()) {
        return (
          matchesSearchVN(c.title, courseSearch) ||
          matchesSearchVN(c.code, courseSearch) ||
          matchesSearchVN(c.programName, courseSearch)
        );
      }
      return true;
    });
  }, [courses, filteredPrograms, selectedCategory, selectedProgramId, courseSearch]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === selectedProgramId) ?? null,
    [programs, selectedProgramId]
  );

  const createProgramMutation = useMutation({
    mutationFn: (payload: CreateProgramDto) => apiClient.createProgram(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-programs'] });
      toast.success('Đã tạo chương trình đào tạo', `"${res.data.name}" (${res.data.code}).`);
      setProgramModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể tạo chương trình đào tạo.');
      toast.error('Tạo chương trình thất bại', info.message);
    },
  });

  const updateProgramMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateProgramDto }) =>
      apiClient.updateProgram(id, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-programs'] });
      toast.success('Đã cập nhật chương trình', `"${res.data.name}" đã được lưu.`);
      setProgramModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể cập nhật chương trình.');
      toast.error('Cập nhật chương trình thất bại', info.message);
    },
  });

  const handleProgramSubmit = async (values: CreateProgramDto) => {
    if (programModalMode === 'edit' && editingProgram) {
      await updateProgramMutation.mutateAsync({ id: editingProgram.id, payload: values });
    } else {
      await createProgramMutation.mutateAsync(values);
    }
  };

  return (
    <div>
      <OpsBreadcrumb items={[{ label: 'Chương trình & Năng lực' }, { label: 'Chủ đề & chương trình' }]} />

      <OpsPageHeader
        title="Chủ đề – Chương trình & Khóa học gốc"
        subtitle="Quản lý cấu trúc Chủ đề, Chương trình đào tạo và biên tập Khóa học gốc cùng cây Chương/Bài học gắn học liệu."
        badge={<Badge variant="brand">Chỉ dành cho CBQL &amp; AD</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void programsQuery.refetch();
                void coursesQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  programsQuery.isFetching || coursesQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => {
                setProgramModalMode('create');
                setEditingProgram(null);
                setProgramModalOpen(true);
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <Plus className="h-4 w-4" />
              Thêm chương trình
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCourseId(null);
                setCourseModalOpen(true);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Tạo khóa học gốc
            </button>
          </>
        }
      />

      {programsQuery.isError ? (
        <OpsErrorBanner error={programsQuery.error} onRetry={() => void programsQuery.refetch()} />
      ) : null}
      {coursesQuery.isError ? (
        <OpsErrorBanner error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
      ) : null}

      {/* Bố cục 2 cột */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Cột trái: Phân nhóm chủ đề */}
        <aside className="vbs-card p-4 lg:col-span-4 xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-vbs-text">
              <FolderKanban className="h-4 w-4 text-brand" />
              Phân nhóm chủ đề
            </h2>
            <span className="vbs-tabular text-[12px] font-semibold text-vbs-faint">
              {formatNumberVN(programs.length, 0)} CT
            </span>
          </div>

          {programsQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <nav className="space-y-1" aria-label="Danh sách phân nhóm chủ đề">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  setSelectedProgramId('');
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors ${
                  selectedCategory === ''
                    ? 'bg-brand-50 font-semibold text-brand'
                    : 'text-vbs-text hover:bg-vbs-surface2'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <BookOpen className="h-4 w-4 shrink-0" />
                  Tất cả chủ đề đào tạo
                </span>
                <Badge variant={selectedCategory === '' ? 'brand' : 'neutral'}>
                  {programs.length}
                </Badge>
              </button>

              {categories.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setSelectedProgramId('');
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors ${
                      active
                        ? 'bg-brand-50 font-semibold text-brand'
                        : 'text-vbs-text hover:bg-vbs-surface2'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <BookOpen
                        className={`h-4 w-4 shrink-0 ${active ? 'text-brand' : 'text-vbs-faint'}`}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <Badge variant={active ? 'brand' : 'neutral'}>{cat.count}</Badge>
                  </button>
                );
              })}
            </nav>
          )}
        </aside>

        {/* Cột phải: Chương trình & Trình biên tập Khóa học gốc */}
        <div className="space-y-5 lg:col-span-8 xl:col-span-9">
          {/* Card 1: Chương trình đào tạo */}
          <section className="vbs-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[16px] font-bold text-vbs-text">
                  {selectedCategory
                    ? `Chương trình — ${selectedCategory}`
                    : 'Danh sách Chương trình đào tạo'}
                </h2>
                <p className="text-[12px] text-vbs-muted">
                  Nhấn chọn một chương trình để lọc danh sách khóa học gốc bên dưới.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                <input
                  type="search"
                  value={programSearch}
                  onChange={(e) => setProgramSearch(e.target.value)}
                  placeholder="Tìm mã / tên chương trình..."
                  className="vbs-input h-9 pl-9 text-[13px]"
                />
              </div>
            </div>

            {programsQuery.isLoading ? (
              <div className="space-y-2 p-5">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : filteredPrograms.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Chưa có chương trình đào tạo phù hợp"
                  description="Tạo mới chương trình đào tạo để phân nhóm khóa học theo khung chuẩn VBS."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setProgramModalMode('create');
                        setEditingProgram(null);
                        setProgramModalOpen(true);
                      }}
                      className="vbs-btn vbs-btn-primary"
                    >
                      <Plus className="h-4 w-4" />
                      Thêm chương trình
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-4 py-2.5">Mã &amp; Tên chương trình</th>
                      <th className="px-4 py-2.5">Chủ đề / Loại hình</th>
                      <th className="px-4 py-2.5 text-center">Khóa học</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border">
                    {filteredPrograms.map((p) => {
                      const isSelected = selectedProgramId === p.id;
                      const courseCount =
                        p.courseCount ?? courses.filter((c) => c.programId === p.id).length;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedProgramId(isSelected ? '' : p.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-brand-50/70' : 'hover:bg-brand-50/30'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="font-bold text-vbs-text">{p.name}</div>
                            <div className="font-mono text-[11.5px] text-vbs-faint">{p.code}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-vbs-text">{p.category}</div>
                            <div className="text-[11.5px] text-vbs-faint">{p.programType}</div>
                          </td>
                          <td className="vbs-tabular px-4 py-3 text-center font-semibold text-brand">
                            {formatNumberVN(courseCount, 0)}
                          </td>
                          <td className="px-4 py-3">
                            <ProgramStatusBadge status={p.status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProgramModalMode('edit');
                                setEditingProgram(p);
                                setProgramModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-white px-2.5 py-1 text-[12px] font-semibold text-vbs-text hover:border-brand hover:text-brand"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Sửa
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Card 2: Khóa học gốc & Cây Chương/Bài học */}
          <section className="vbs-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[16px] font-bold text-vbs-text">
                    Khóa học gốc &amp; Đề cương Chương/Bài học
                  </h2>
                  {selectedProgram ? (
                    <Badge variant="brand">
                      Đang lọc: {selectedProgram.code}
                      <button
                        type="button"
                        onClick={() => setSelectedProgramId('')}
                        className="ml-1 underline"
                      >
                        (Bỏ lọc)
                      </button>
                    </Badge>
                  ) : null}
                </div>
                <p className="text-[12px] text-vbs-muted">
                  Biên tập khóa học gốc, gắn học liệu số vào từng bài học, thiết lập chống tua video
                  và khóa tiên quyết.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                  <input
                    type="search"
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    placeholder="Tìm mã / tên khóa học..."
                    className="vbs-input h-9 pl-9 text-[13px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourseId(null);
                    setCourseModalOpen(true);
                  }}
                  className="vbs-btn vbs-btn-primary py-1.5 text-[12.5px]"
                >
                  <Plus className="h-4 w-4" />
                  Thêm khóa học
                </button>
              </div>
            </div>

            {coursesQuery.isLoading ? (
              <div className="space-y-2 p-5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : filteredCourses.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<Layers className="h-6 w-6" />}
                  title="Chưa có khóa học gốc nào"
                  description="Tạo khóa học gốc và biên soạn cây Chương/Bài học gắn học liệu từ Thư viện."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourseId(null);
                        setCourseModalOpen(true);
                      }}
                      className="vbs-btn vbs-btn-primary"
                    >
                      <Plus className="h-4 w-4" />
                      Tạo khóa học gốc đầu tiên
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-4 py-2.5">Mã &amp; Tên khóa học gốc</th>
                      <th className="px-4 py-2.5">Hình thức / Thời lượng</th>
                      <th className="px-4 py-2.5">Cấu hình chuẩn VBS</th>
                      <th className="px-4 py-2.5">Đề cương</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5 text-right">Biên tập</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border">
                    {filteredCourses.map((c) => (
                      <tr key={c.id} className="hover:bg-brand-50/35">
                        <td className="px-4 py-3">
                          <div className="font-bold text-vbs-text">{c.title}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-vbs-faint">
                            <span className="font-mono font-semibold text-brand">{c.code}</span>
                            {c.programName ? <span>· {c.programName}</span> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <DeliveryModeBadge mode={c.defaultDeliveryMode} />
                          <div className="vbs-tabular mt-1 text-[11.5px] text-vbs-muted">
                            {formatNumberVN(c.estimatedHours, 1)} giờ đào tạo
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {c.preventFastForward ? (
                              <Badge variant="brand">
                                <Lock className="h-3 w-3" />
                                Chống tua nhanh
                              </Badge>
                            ) : null}
                            {c.hasCertificate ? (
                              <Badge variant="accent">
                                <Award className="h-3 w-3" />
                                {c.certValidityMonths
                                  ? `CC ${c.certValidityMonths} tháng`
                                  : 'Có chứng chỉ'}
                              </Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="vbs-tabular px-4 py-3 text-[12.5px] text-vbs-muted">
                          {c.chapterCount ?? 0} chương · {c.lessonCount ?? 0} bài
                        </td>
                        <td className="px-4 py-3">
                          <CourseStatusBadge status={c.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCourseId(c.id);
                              setCourseModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-50 px-3 py-1.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand hover:text-white"
                          >
                            <Layers className="h-3.5 w-3.5" />
                            Biên tập đề cương
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal Chương trình */}
      <ProgramFormModal
        open={programModalOpen}
        mode={programModalMode}
        initialProgram={editingProgram}
        defaultCategory={selectedCategory || undefined}
        submitting={createProgramMutation.isPending || updateProgramMutation.isPending}
        onClose={() => setProgramModalOpen(false)}
        onSubmit={handleProgramSubmit}
      />

      {/* Modal Trình biên tập Khóa học gốc & Cây Chương/Bài */}
      <CourseEditorModal
        open={courseModalOpen}
        courseId={editingCourseId}
        defaultProgramId={selectedProgramId || null}
        programs={programs}
        allCourses={courses}
        onClose={() => setCourseModalOpen(false)}
        onSaved={() => {
          void coursesQuery.refetch();
          void programsQuery.refetch();
        }}
      />
    </div>
  );
}

export default function OpsProgramsPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng chỉ dành cho CBQL Đào tạo & Quản trị Hệ thống"
          description="Trang Chủ đề – Chương trình đào tạo & Biên tập Khóa học gốc yêu cầu quyền PLAN_BUDGET và được ẩn đối với vai trò Giảng viên (GV) thuần túy."
        />
      }
    >
      <ProgramsAndCoursesContent />
    </PermissionGate>
  );
}
