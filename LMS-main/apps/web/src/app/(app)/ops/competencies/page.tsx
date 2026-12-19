'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers,
  Library,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  COMPETENCY_GROUPS,
  COMPETENCY_GROUP_LABELS_VN,
  type CompetencyGroup,
  type CreateCompetencyDto,
  type UpsertPositionCompetenciesDto,
} from '@lms/shared-types';
import { formatNumberVN, matchesSearchVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { toast } from '@/stores/toast-store';
import {
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
  OpsPageHeader,
  extractOpsError,
} from '@/components/ops/OpsUi';
import {
  CompetencyGroupBadge,
  CompetencyLevelBar,
  CreateCompetencyModal,
  PositionCompetenciesModal,
} from '@/components/planning';

function CompetenciesPageContent() {
  const queryClient = useQueryClient();

  const [activeView, setActiveView] = useState<'framework' | 'dictionary'>('framework');
  const [selectedPositionId, setSelectedPositionId] = useState<string>('');
  const [positionSearch, setPositionSearch] = useState<string>('');
  const [groupFilter, setGroupFilter] = useState<CompetencyGroup | 'ALL'>('ALL');
  const [itemSearch, setItemSearch] = useState<string>('');

  const [createCompModalOpen, setCreateCompModalOpen] = useState<boolean>(false);
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);

  // 1. Danh sách khung năng lực theo chức danh TKV
  const frameworksQuery = useQuery({
    queryKey: ['ops-planning-competency-frameworks'],
    queryFn: () => apiClient.planning.listCompetencyFrameworks(),
  });

  // 2. Từ điển năng lực chuẩn VBS–TKV
  const competenciesQuery = useQuery({
    queryKey: ['ops-planning-competencies'],
    queryFn: () => apiClient.planning.listCompetencies(),
  });

  // 3. Danh sách khóa học gốc phục vụ ánh xạ lộ trình
  const coursesQuery = useQuery({
    queryKey: ['ops-planning-courses-lookup'],
    queryFn: () => apiClient.courses.list({ page: 1, limit: 200 }),
    retry: false,
  });

  const frameworks = useMemo(
    () => frameworksQuery.data?.data ?? [],
    [frameworksQuery.data?.data]
  );
  const competencies = useMemo(
    () => competenciesQuery.data?.data ?? [],
    [competenciesQuery.data?.data]
  );
  const courses = useMemo(() => coursesQuery.data?.data ?? [], [coursesQuery.data?.data]);

  const filteredFrameworks = useMemo(() => {
    if (!positionSearch.trim()) return frameworks;
    return frameworks.filter(
      (fw) =>
        matchesSearchVN(fw.positionName, positionSearch) ||
        matchesSearchVN(fw.positionCode, positionSearch) ||
        matchesSearchVN(fw.groupName, positionSearch)
    );
  }, [frameworks, positionSearch]);

  // Tự động chọn chức danh đầu tiên
  useEffect(() => {
    if (frameworks.length === 0) return;
    if (!selectedPositionId || !frameworks.some((f) => f.positionId === selectedPositionId)) {
      const preferred =
        frameworks.find((f) => (f.totalCompetencies ?? f.items.length) > 0) ?? frameworks[0];
      if (preferred) {
        setSelectedPositionId(preferred.positionId);
      }
    }
  }, [frameworks, selectedPositionId]);

  const activeFramework = useMemo(
    () => frameworks.find((f) => f.positionId === selectedPositionId) ?? null,
    [frameworks, selectedPositionId]
  );

  const filteredFrameworkItems = useMemo(() => {
    if (!activeFramework) return [];
    return [...activeFramework.items]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .filter((item) => {
        if (groupFilter !== 'ALL' && item.groupType !== groupFilter) return false;
        if (itemSearch.trim()) {
          return (
            matchesSearchVN(item.competencyName, itemSearch) ||
            matchesSearchVN(item.competencyCode, itemSearch) ||
            item.courses.some(
              (c) =>
                matchesSearchVN(c.courseTitle, itemSearch) ||
                matchesSearchVN(c.courseCode, itemSearch)
            )
          );
        }
        return true;
      });
  }, [activeFramework, groupFilter, itemSearch]);

  // Tổng hợp lộ trình khóa học gợi ý theo thứ tự năng lực & stepOrder (khử trùng khóa học)
  const roadmapSteps = useMemo(() => {
    if (!activeFramework) return [];
    const seen = new Set<string>();
    const steps: Array<{
      courseId: string;
      courseCode: string;
      courseTitle: string;
      estimatedHours: number | null;
      competencyName: string;
      requiredLevel: number;
      isMandatory: boolean;
    }> = [];

    const sortedItems = [...activeFramework.items].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    for (const item of sortedItems) {
      const sortedCourses = [...(item.courses ?? [])].sort(
        (a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0)
      );
      for (const c of sortedCourses) {
        if (seen.has(c.courseId)) continue;
        seen.add(c.courseId);
        const fallbackCourse = courses.find((fc) => fc.id === c.courseId);
        steps.push({
          courseId: c.courseId,
          courseCode: c.courseCode ?? fallbackCourse?.code ?? 'KH-VBS',
          courseTitle:
            c.courseTitle ?? fallbackCourse?.title ?? `Khóa học (${c.courseId})`,
          estimatedHours: c.estimatedHours ?? fallbackCourse?.estimatedHours ?? null,
          competencyName: item.competencyName,
          requiredLevel: item.requiredLevel,
          isMandatory: item.isMandatory,
        });
      }
    }
    return steps;
  }, [activeFramework, courses]);

  const filteredDictionary = useMemo(() => {
    return competencies.filter((comp) => {
      if (groupFilter !== 'ALL' && comp.groupType !== groupFilter) return false;
      if (itemSearch.trim()) {
        return (
          matchesSearchVN(comp.name, itemSearch) ||
          matchesSearchVN(comp.code, itemSearch) ||
          matchesSearchVN(comp.description, itemSearch)
        );
      }
      return true;
    });
  }, [competencies, groupFilter, itemSearch]);

  const summaryStats = useMemo(() => {
    const totalPositions = frameworks.length;
    const configuredPositions = frameworks.filter(
      (f) => (f.totalCompetencies ?? f.items.length) > 0
    ).length;
    const totalDict = competencies.length;
    const mandatoryDict = competencies.filter((c) => c.groupType === 'BAT_BUOC').length;
    return {
      totalPositions,
      configuredPositions,
      totalDict,
      mandatoryDict,
    };
  }, [frameworks, competencies]);

  // Mutation: Tạo năng lực mới trong từ điển
  const createCompetencyMutation = useMutation({
    mutationFn: (payload: CreateCompetencyDto) => apiClient.planning.createCompetency(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-competencies'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-competency-frameworks'] });
      toast.success(
        'Đã thêm năng lực vào từ điển',
        `[${res.data.code}] ${res.data.name} (Thang 1..${res.data.maxLevel}).`
      );
      setCreateCompModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể tạo năng lực mới.');
      toast.error('Thêm năng lực thất bại', info.message);
    },
  });

  // Mutation: Cập nhật khung năng lực & lộ trình khóa học cho chức danh
  const updatePositionMutation = useMutation({
    mutationFn: ({
      positionId,
      payload,
    }: {
      positionId: string;
      payload: UpsertPositionCompetenciesDto;
    }) => apiClient.planning.updatePositionCompetencies(positionId, payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-competency-frameworks'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-competencies'] });
      toast.success(
        'Đã lưu khung năng lực chức danh',
        `${res.data.positionName}: ${formatNumberVN(
          res.data.totalCompetencies,
          0
        )} năng lực · ${formatNumberVN(res.data.mappedCoursesCount, 0)} khóa học gợi ý.`
      );
      setAssignModalOpen(false);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể cập nhật khung năng lực chức danh.');
      toast.error('Lưu khung năng lực thất bại', info.message);
    },
  });

  return (
    <div>
      <OpsBreadcrumb
        items={[{ label: 'Chương trình & Năng lực' }, { label: 'Khung năng lực theo chức danh' }]}
      />

      <OpsPageHeader
        title="Khung năng lực theo Chức danh & Lộ trình Đào tạo"
        subtitle="Thiết lập tiêu chuẩn năng lực cấp 1..5 (Chuyên môn, Kỹ năng mềm, Bắt buộc ATLĐ) và ánh xạ lộ trình khóa học bồi dưỡng cho từng chức danh TKV."
        badge={<Badge variant="brand">FR-PLN-02 · CBQL / AD / LĐ</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void frameworksQuery.refetch();
                void competenciesQuery.refetch();
              }}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  frameworksQuery.isFetching || competenciesQuery.isFetching ? 'animate-spin' : ''
                }`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => setCreateCompModalOpen(true)}
              className="vbs-btn vbs-btn-secondary"
            >
              <Plus className="h-4 w-4" />
              Thêm từ điển năng lực
            </button>

            <button
              type="button"
              disabled={!activeFramework}
              onClick={() => setAssignModalOpen(true)}
              className="vbs-btn vbs-btn-primary"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Gán năng lực chức danh
            </button>
          </>
        }
      />

      {frameworksQuery.isError ? (
        <OpsErrorBanner
          error={frameworksQuery.error}
          onRetry={() => void frameworksQuery.refetch()}
          title="Không thể tải khung năng lực theo chức danh"
        />
      ) : null}

      {competenciesQuery.isError ? (
        <OpsErrorBanner
          error={competenciesQuery.error}
          onRetry={() => void competenciesQuery.refetch()}
          title="Không thể tải từ điển năng lực VBS–TKV"
        />
      ) : null}

      {/* 4 Thẻ KPI Tổng quan */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Chức danh chuẩn TKV"
          value={summaryStats.totalPositions}
          subtitle={`${formatNumberVN(summaryStats.configuredPositions, 0)} chức danh đã gắn khung`}
          tone="brand"
          icon={<Target className="h-5 w-5" />}
          loading={frameworksQuery.isLoading}
        />
        <OpsKpiCard
          label="Từ điển năng lực gốc"
          value={summaryStats.totalDict}
          subtitle={`${formatNumberVN(summaryStats.mandatoryDict, 0)} năng lực bắt buộc ATLĐ`}
          tone="amber"
          icon={<Library className="h-5 w-5" />}
          loading={competenciesQuery.isLoading}
        />
        <OpsKpiCard
          label="Năng lực chức danh đang chọn"
          value={activeFramework?.totalCompetencies ?? activeFramework?.items.length ?? 0}
          subtitle={`${formatNumberVN(
            activeFramework?.mandatoryCompetencies ?? 0,
            0
          )} yêu cầu bắt buộc đạt`}
          tone="green"
          icon={<ShieldCheck className="h-5 w-5" />}
          loading={frameworksQuery.isLoading}
        />
        <OpsKpiCard
          label="Khóa học trong lộ trình"
          value={activeFramework?.mappedCoursesCount ?? roadmapSteps.length}
          subtitle={
            activeFramework ? `Chức danh: ${activeFramework.positionName}` : 'Chưa chọn chức danh'
          }
          tone="brand"
          icon={<BookOpen className="h-5 w-5" />}
          loading={frameworksQuery.isLoading}
        />
      </section>

      {/* Thanh chuyển Góc nhìn: Khung năng lực chức danh vs Từ điển năng lực */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Chuyển góc nhìn quản lý khung năng lực"
          className="inline-flex rounded-[10px] border border-vbs-border bg-vbs-surface p-1 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'framework'}
            onClick={() => setActiveView('framework')}
            className={`inline-flex items-center gap-2 rounded-[8px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              activeView === 'framework'
                ? 'bg-brand text-white shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <Target className="h-4 w-4" />
            Khung năng lực &amp; Lộ trình chức danh
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'dictionary'}
            onClick={() => setActiveView('dictionary')}
            className={`inline-flex items-center gap-2 rounded-[8px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              activeView === 'dictionary'
                ? 'bg-brand text-white shadow-sm'
                : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <Library className="h-4 w-4" />
            Từ điển năng lực gốc ({formatNumberVN(competencies.length, 0)})
          </button>
        </div>

        {/* Bộ lọc nhóm năng lực dùng chung */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Tìm mã / tên năng lực, khóa học..."
              className="vbs-input h-9 pl-9 text-[13px]"
            />
          </div>

          <select
            aria-label="Lọc theo nhóm năng lực"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as CompetencyGroup | 'ALL')}
            className="vbs-input h-9 w-auto min-w-[195px] text-[13px]"
          >
            <option value="ALL">Tất cả nhóm năng lực</option>
            {COMPETENCY_GROUPS.map((grp) => (
              <option key={grp} value={grp}>
                {COMPETENCY_GROUP_LABELS_VN[grp]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeView === 'framework' ? (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Cột trái: Danh mục Chức danh TKV */}
          <aside className="vbs-card p-4 lg:col-span-4 xl:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-vbs-text">
                <Target className="h-4 w-4 text-brand" />
                Chức danh TKV
              </h2>
              <span className="vbs-tabular text-[12px] font-semibold text-vbs-faint">
                {formatNumberVN(frameworks.length, 0)} chức danh
              </span>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
              <input
                type="search"
                value={positionSearch}
                onChange={(e) => setPositionSearch(e.target.value)}
                placeholder="Tìm chức danh / mã..."
                className="vbs-input h-9 pl-9 text-[12.5px]"
              />
            </div>

            {frameworksQuery.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-12 w-full" />
                ))}
              </div>
            ) : filteredFrameworks.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-vbs-muted">
                Không tìm thấy chức danh phù hợp.
              </p>
            ) : (
              <nav className="max-h-[540px] space-y-1.5 overflow-y-auto pr-0.5" aria-label="Danh sách chức danh">
                {filteredFrameworks.map((fw) => {
                  const active = fw.positionId === selectedPositionId;
                  const count = fw.totalCompetencies ?? fw.items.length;
                  return (
                    <button
                      key={fw.positionId}
                      type="button"
                      onClick={() => setSelectedPositionId(fw.positionId)}
                      className={`flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-brand/30 bg-brand-50 text-brand'
                          : 'border-transparent bg-vbs-surface text-vbs-text hover:bg-vbs-surface2'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-semibold">
                          {fw.positionName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-vbs-faint">
                          <span className="font-mono">{fw.positionCode}</span>
                          {fw.groupName ? <span>· {fw.groupName}</span> : null}
                        </div>
                      </div>
                      <Badge variant={active ? 'brand' : 'neutral'}>{count}</Badge>
                    </button>
                  );
                })}
              </nav>
            )}
          </aside>

          {/* Cột phải: Khung năng lực yêu cầu & Lộ trình khóa học gợi ý */}
          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {/* Khối 1: Bảng năng lực yêu cầu cấp 1..5 */}
            <section className="vbs-card overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-bold text-vbs-text">
                      {activeFramework
                        ? `Năng lực yêu cầu — ${activeFramework.positionName}`
                        : 'Năng lực yêu cầu theo chức danh'}
                    </h2>
                    {activeFramework ? (
                      <Badge variant="neutral">{activeFramework.positionCode}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                    Tiêu chuẩn đánh giá năng lực cấp 1..5 và danh sách khóa học gốc tương ứng cho chức
                    danh.
                  </p>
                </div>

                {activeFramework ? (
                  <button
                    type="button"
                    onClick={() => setAssignModalOpen(true)}
                    className="vbs-btn vbs-btn-secondary py-1.5 text-[12.5px]"
                  >
                    <Plus className="h-4 w-4" />
                    Gán / Cập nhật năng lực
                  </button>
                ) : null}
              </div>

              {frameworksQuery.isLoading ? (
                <div className="space-y-2.5 p-5">
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ) : !activeFramework ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Target className="h-6 w-6" />}
                    title="Chưa chọn chức danh"
                    description="Chọn một chức danh ở danh sách bên trái để xem khung năng lực yêu cầu và lộ trình đào tạo."
                  />
                </div>
              ) : filteredFrameworkItems.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Layers className="h-6 w-6" />}
                    title={
                      activeFramework.items.length === 0
                        ? 'Chức danh chưa gắn yêu cầu năng lực'
                        : 'Không có năng lực khớp bộ lọc'
                    }
                    description={
                      activeFramework.items.length === 0
                        ? 'Bấm "Gán / Cập nhật năng lực" để chọn năng lực từ Từ điển VBS–TKV và gắn khóa học bồi dưỡng.'
                        : 'Thử chuyển bộ lọc nhóm năng lực về "Tất cả" hoặc xóa từ khóa tìm kiếm.'
                    }
                    action={
                      activeFramework.items.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setAssignModalOpen(true)}
                          className="vbs-btn vbs-btn-primary"
                        >
                          <Plus className="h-4 w-4" />
                          Thiết lập khung năng lực ngay
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                        <th className="px-4 py-2.5">Mã &amp; Tên năng lực</th>
                        <th className="px-4 py-2.5">Nhóm năng lực</th>
                        <th className="px-4 py-2.5">Cấp độ yêu cầu</th>
                        <th className="px-4 py-2.5">Tính chất</th>
                        <th className="px-4 py-2.5">Khóa học bồi dưỡng ánh xạ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-vbs-border">
                      {filteredFrameworkItems.map((item) => (
                        <tr key={item.competencyId} className="hover:bg-brand-50/35">
                          <td className="px-4 py-3">
                            <div className="font-bold text-vbs-text">{item.competencyName}</div>
                            <div className="mt-0.5 font-mono text-[11.5px] text-brand">
                              {item.competencyCode}
                            </div>
                            {item.description ? (
                              <p className="mt-0.5 line-clamp-1 text-[11.5px] text-vbs-muted">
                                {item.description}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <CompetencyGroupBadge group={item.groupType} />
                          </td>
                          <td className="px-4 py-3">
                            <CompetencyLevelBar
                              requiredLevel={item.requiredLevel}
                              maxLevel={item.maxLevel}
                            />
                          </td>
                          <td className="px-4 py-3">
                            {item.isMandatory ? (
                              <Badge variant="success">Bắt buộc đạt</Badge>
                            ) : (
                              <Badge variant="neutral">Khuyến nghị</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {item.courses.length === 0 ? (
                              <span className="text-[12px] italic text-vbs-faint">
                                Chưa gắn khóa học
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {item.courses.map((course) => (
                                  <Badge key={course.courseId} variant="brand">
                                    <BookOpen className="h-3 w-3" />
                                    {course.courseCode ? `${course.courseCode} · ` : ''}
                                    {course.courseTitle ?? course.courseId}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Khối 2: Sơ đồ Lộ trình học tập gợi ý theo chức danh (kế thừa khung-nang-luc.html) */}
            <section className="vbs-card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-bold text-vbs-text">
                    Lộ trình khóa học gợi ý theo chức danh
                  </h2>
                  <p className="text-[12.5px] text-vbs-muted">
                    Trình tự bồi dưỡng chuẩn hóa từ khóa nền tảng bắt buộc tới chuyên sâu để công nhận
                    đạt chuẩn chức danh TKV.
                  </p>
                </div>
                <Badge variant="accent">
                  {formatNumberVN(roadmapSteps.length, 0)} bước khóa học
                </Badge>
              </div>

              {roadmapSteps.length === 0 ? (
                <div className="rounded-vbs border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-6 text-center text-[13px] text-vbs-muted">
                  Chưa có khóa học nào được ánh xạ vào lộ trình chức danh này. Bấm{' '}
                  <strong>Gán năng lực chức danh</strong> để thiết lập các bước khóa học gợi ý.
                </div>
              ) : (
                <div className="flex items-stretch gap-2.5 overflow-x-auto pb-2 pt-1">
                  {roadmapSteps.map((step, index) => (
                    <React.Fragment key={step.courseId}>
                      <div className="flex w-[215px] shrink-0 flex-col justify-between rounded-vbs border border-vbs-border bg-vbs-surface2 p-3.5 transition-colors hover:border-brand/40">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-grid h-8 w-8 place-items-center rounded-[10px] text-[13px] font-bold text-white ${
                                step.isMandatory ? 'bg-brand' : 'bg-[#2D65B5]'
                              }`}
                            >
                              {index + 1}
                            </span>
                            <Badge variant={step.isMandatory ? 'danger' : 'brand'}>
                              {step.isMandatory ? 'Bắt buộc' : `Cấp ${step.requiredLevel}/5`}
                            </Badge>
                          </div>
                          <div className="mt-2.5 font-mono text-[11px] font-semibold text-brand">
                            {step.courseCode}
                          </div>
                          <h3 className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-snug text-vbs-text">
                            {step.courseTitle}
                          </h3>
                        </div>

                        <div className="mt-3 border-t border-vbs-border pt-2 text-[11.5px] text-vbs-muted">
                          <div className="truncate" title={step.competencyName}>
                            Đáp ứng: <strong className="text-vbs-text">{step.competencyName}</strong>
                          </div>
                          {step.estimatedHours ? (
                            <div className="vbs-tabular mt-0.5 text-[11px] text-vbs-faint">
                              Thời lượng: {formatNumberVN(step.estimatedHours, 1)} giờ
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center text-vbs-faint" aria-hidden="true">
                        <ChevronRight className="h-5 w-5" />
                      </div>
                    </React.Fragment>
                  ))}

                  {/* Đích cuối lộ trình: Đạt chuẩn chức danh */}
                  <div className="flex w-[185px] shrink-0 flex-col items-center justify-center rounded-vbs border border-accent/35 bg-accent-50/70 p-4 text-center">
                    <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-white shadow-sm">
                      <Award className="h-5 w-5" />
                    </div>
                    <strong className="mt-2.5 text-[13px] font-bold text-[#94620E]">
                      Đạt chuẩn chức danh
                    </strong>
                    <span className="mt-1 text-[11.5px] text-vbs-muted">
                      {activeFramework?.positionName}
                    </span>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đủ tiêu chuẩn VBS–TKV
                    </span>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* Góc nhìn 2: Bảng Từ điển năng lực gốc VBS–TKV */
        <section className="vbs-card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-vbs-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-vbs-text">
                Từ điển Năng lực Chuẩn VBS–TKV
              </h2>
              <p className="text-[12.5px] text-vbs-muted">
                Danh mục năng lực dùng chung toàn Tập đoàn phân theo 3 nhóm Chuyên môn, Kỹ năng mềm
                và Bắt buộc.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateCompModalOpen(true)}
              className="vbs-btn vbs-btn-primary py-1.5 text-[12.5px]"
            >
              <Plus className="h-4 w-4" />
              Thêm năng lực mới
            </button>
          </div>

          {competenciesQuery.isLoading ? (
            <div className="space-y-2.5 p-5">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          ) : filteredDictionary.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Library className="h-6 w-6" />}
                title="Chưa có năng lực khớp điều kiện lọc"
                description="Tạo năng lực mới vào từ điển chuẩn VBS–TKV để gán cho các chức danh."
                action={
                  <button
                    type="button"
                    onClick={() => setCreateCompModalOpen(true)}
                    className="vbs-btn vbs-btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Thêm từ điển năng lực
                  </button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                    <th className="px-4 py-2.5">Mã năng lực</th>
                    <th className="px-4 py-2.5">Tên năng lực &amp; Mô tả</th>
                    <th className="px-4 py-2.5">Phân nhóm</th>
                    <th className="px-4 py-2.5 text-center">Thang cấp độ</th>
                    <th className="px-4 py-2.5 text-center">Chức danh áp dụng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-vbs-border">
                  {filteredDictionary.map((comp) => {
                    const mappedCount =
                      comp.mappedPositionCount ??
                      frameworks.filter((fw) =>
                        fw.items.some((it) => it.competencyId === comp.id)
                      ).length;
                    return (
                      <tr key={comp.id} className="hover:bg-brand-50/35">
                        <td className="px-4 py-3 font-mono font-bold text-brand">{comp.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-vbs-text">{comp.name}</div>
                          {comp.description ? (
                            <p className="mt-0.5 text-[12px] text-vbs-muted">{comp.description}</p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <CompetencyGroupBadge group={comp.groupType} />
                        </td>
                        <td className="vbs-tabular px-4 py-3 text-center font-semibold text-vbs-text">
                          Cấp 1..{comp.maxLevel}
                        </td>
                        <td className="vbs-tabular px-4 py-3 text-center">
                          <Badge variant={mappedCount > 0 ? 'brand' : 'neutral'}>
                            {formatNumberVN(mappedCount, 0)} chức danh
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modal 1: Thêm Từ điển Năng lực */}
      <CreateCompetencyModal
        open={createCompModalOpen}
        submitting={createCompetencyMutation.isPending}
        onClose={() => setCreateCompModalOpen(false)}
        onSubmit={async (payload) => {
          await createCompetencyMutation.mutateAsync(payload);
        }}
      />

      {/* Modal 2: Gán & Cập nhật Khung năng lực cho Chức danh */}
      <PositionCompetenciesModal
        open={assignModalOpen}
        framework={activeFramework}
        competencies={competencies}
        courses={courses}
        submitting={updatePositionMutation.isPending}
        onClose={() => setAssignModalOpen(false)}
        onSubmit={async (positionId, payload) => {
          await updatePositionMutation.mutateAsync({ positionId, payload });
        }}
      />
    </div>
  );
}

export default function OpsCompetenciesPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng quản trị Khung năng lực chỉ dành cho CBQL, Quản trị & Lãnh đạo"
          description="Phân hệ Khung năng lực chức danh & Lộ trình đào tạo (FR-PLN-02) yêu cầu quyền PLAN_BUDGET và được ẩn đối với vai trò Giảng viên (GV) thuần túy."
        />
      }
    >
      <CompetenciesPageContent />
    </PermissionGate>
  );
}
