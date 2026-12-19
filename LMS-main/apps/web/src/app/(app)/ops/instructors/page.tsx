'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Building2,
  Eye,
  GraduationCap,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  type InstructorProfileDto,
  type InstructorType,
  type UpsertInstructorProfileDto,
} from '@lms/shared-types';
import { formatNumberVN, getInitialsVN, matchesSearchVN } from '@lms/design-tokens';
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
  InstructorDetailModal,
  InstructorFormModal,
  InstructorTypeBadge,
  StarRatingDisplay,
  formatVndFull,
} from '@/components/planning';

function InstructorsPageContent() {
  const queryClient = useQueryClient();

  const [typeFilter, setTypeFilter] = useState<InstructorType | 'ALL'>('ALL');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [editingInstructor, setEditingInstructor] = useState<InstructorProfileDto | null>(null);
  const [viewingInstructor, setViewingInstructor] = useState<InstructorProfileDto | null>(null);

  // 1. Danh sách đội ngũ giảng viên cơ hữu VBS & chuyên gia thỉnh giảng
  const instructorsQuery = useQuery({
    queryKey: ['ops-planning-instructors'],
    queryFn: () => apiClient.planning.listInstructors({ page: 1, limit: 200 }),
  });

  // 2. Danh sách tài khoản vai trò GV phục vụ chọn khi thêm mới hồ sơ (graceful fallback)
  const candidateUsersQuery = useQuery({
    queryKey: ['ops-planning-gv-users-lookup'],
    queryFn: () => apiClient.admin.listUsers({ role: 'GV', limit: 200 }),
    retry: false,
  });

  const instructors = useMemo(
    () => instructorsQuery.data?.data ?? [],
    [instructorsQuery.data?.data]
  );
  const candidateUsers = useMemo(
    () => candidateUsersQuery.data?.data ?? [],
    [candidateUsersQuery.data?.data]
  );

  // Các lĩnh vực chuyên môn hiện có để lọc nhanh
  const specialties = useMemo(() => {
    const set = new Set<string>();
    for (const inst of instructors) {
      if (inst.specialty && inst.specialty.trim()) {
        set.add(inst.specialty.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [instructors]);

  const filteredInstructors = useMemo(() => {
    return instructors.filter((inst) => {
      if (typeFilter !== 'ALL' && inst.instructorType !== typeFilter) return false;
      if (specialtyFilter !== 'ALL' && inst.specialty !== specialtyFilter) return false;
      if (searchQuery.trim()) {
        return (
          matchesSearchVN(inst.fullName, searchQuery) ||
          matchesSearchVN(inst.employeeCode, searchQuery) ||
          matchesSearchVN(inst.specialty, searchQuery) ||
          matchesSearchVN(inst.orgName, searchQuery) ||
          matchesSearchVN(inst.email, searchQuery)
        );
      }
      return true;
    });
  }, [instructors, typeFilter, specialtyFilter, searchQuery]);

  // Tổng hợp KPI đội ngũ giảng viên
  const stats = useMemo(() => {
    const total = instructors.length;
    const internalCount = instructors.filter((i) => i.instructorType === 'INTERNAL').length;
    const visitingCount = instructors.filter((i) => i.instructorType === 'VISITING').length;
    const rated = instructors.filter(
      (i) => i.avgRating !== null && i.avgRating !== undefined && i.avgRating > 0
    );
    const avgStars =
      rated.length > 0
        ? rated.reduce((sum, i) => sum + (i.avgRating ?? 0), 0) / rated.length
        : 0;
    const totalLearners = instructors.reduce(
      (sum, i) => sum + (i.totalLearnersTaught ?? 0),
      0
    );

    return {
      total,
      internalCount,
      visitingCount,
      avgStars,
      ratedCount: rated.length,
      totalLearners,
    };
  }, [instructors]);

  // Mutation: Thêm / Cập nhật hồ sơ giảng viên
  const upsertMutation = useMutation({
    mutationFn: (payload: UpsertInstructorProfileDto) =>
      apiClient.planning.upsertInstructor(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-planning-instructors'] });
      toast.success(
        editingInstructor ? 'Đã cập nhật hồ sơ giảng viên' : 'Đã lưu hồ sơ giảng viên',
        `${res.data.fullName} — ${res.data.specialty}.`
      );
      setFormModalOpen(false);
      setEditingInstructor(null);
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể lưu hồ sơ giảng viên.');
      toast.error('Cập nhật hồ sơ thất bại', info.message);
    },
  });

  return (
    <div>
      <OpsBreadcrumb
        items={[{ label: 'Chương trình & Năng lực' }, { label: 'Quản lý giảng viên' }]}
      />

      <OpsPageHeader
        title="Quản lý Đội ngũ Giảng viên Cơ hữu & Thỉnh giảng"
        subtitle="Hồ sơ năng lực giảng dạy, lĩnh vực chuyên môn, định mức thù lao và điểm đánh giá chất lượng sau đào tạo của giảng viên VBS–TKV."
        badge={<Badge variant="brand">FR-PLN-06 · CBQL / AD / LĐ</Badge>}
        actions={
          <>
            <button
              type="button"
              onClick={() => void instructorsQuery.refetch()}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw
                className={`h-4 w-4 ${instructorsQuery.isFetching ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingInstructor(null);
                setFormModalOpen(true);
              }}
              className="vbs-btn vbs-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Thêm / Cập nhật giảng viên
            </button>
          </>
        }
      />

      {instructorsQuery.isError ? (
        <OpsErrorBanner
          error={instructorsQuery.error}
          onRetry={() => void instructorsQuery.refetch()}
          title="Không thể tải danh sách hồ sơ giảng viên"
        />
      ) : null}

      {/* 4 Thẻ KPI Đội ngũ Giảng viên */}
      <section className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OpsKpiCard
          label="Tổng đội ngũ giảng viên"
          value={stats.total}
          subtitle={`${formatNumberVN(stats.totalLearners, 0)} lượt học viên đã đào tạo`}
          tone="brand"
          icon={<Users className="h-5 w-5" />}
          loading={instructorsQuery.isLoading}
        />
        <OpsKpiCard
          label="Giảng viên cơ hữu (VBS/TKV)"
          value={stats.internalCount}
          subtitle="Biên chế Trường VBS & cán bộ kỹ thuật TKV"
          tone="brand"
          icon={<UserCheck className="h-5 w-5" />}
          loading={instructorsQuery.isLoading}
        />
        <OpsKpiCard
          label="Chuyên gia thỉnh giảng"
          value={stats.visitingCount}
          subtitle="Viện nghiên cứu, trường đại học & đối tác"
          tone="amber"
          icon={<GraduationCap className="h-5 w-5" />}
          loading={instructorsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đánh giá sao trung bình"
          value={stats.avgStars > 0 ? `★ ${formatNumberVN(stats.avgStars, 2)} / 5` : '—'}
          subtitle={`Tổng hợp từ ${formatNumberVN(stats.ratedCount, 0)} hồ sơ có đánh giá`}
          tone="green"
          icon={<Star className="h-5 w-5" />}
          loading={instructorsQuery.isLoading}
        />
      </section>

      {/* Thanh công cụ tìm kiếm, lọc phân loại & lọc chuyên môn */}
      <section className="vbs-card mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[230px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm họ tên, mã NV, chuyên môn, đơn vị..."
              className="vbs-input pl-9"
            />
          </div>

          {/* Chip lọc INTERNAL / VISITING (kế thừa quan-ly-giang-vien.html) */}
          <div className="inline-flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: `Tất cả (${instructors.length})` },
                { key: 'INTERNAL', label: `Cơ hữu (${stats.internalCount})` },
                { key: 'VISITING', label: `Thỉnh giảng (${stats.visitingCount})` },
              ] as const
            ).map((chip) => {
              const active = typeFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setTypeFilter(chip.key)}
                  className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'border-brand bg-brand text-white'
                      : 'border-vbs-borderStrong bg-vbs-surface text-vbs-muted hover:border-brand hover:text-brand'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Lọc theo lĩnh vực chuyên môn"
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="vbs-input w-auto min-w-[200px]"
          >
            <option value="ALL">Tất cả lĩnh vực chuyên môn</option>
            {specialties.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex rounded-[9px] border border-vbs-border bg-vbs-surface2 p-1">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Chế độ lưới thẻ"
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[12px] font-semibold ${
              viewMode === 'grid' ? 'bg-brand text-white' : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Thẻ
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Chế độ bảng danh sách"
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[12px] font-semibold ${
              viewMode === 'table' ? 'bg-brand text-white' : 'text-vbs-muted hover:text-vbs-text'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Bảng
          </button>
        </div>
      </section>

      {/* Danh sách Giảng viên */}
      {instructorsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-56 w-full" />
          ))}
        </div>
      ) : filteredInstructors.length === 0 ? (
        <div className="vbs-card p-6">
          <EmptyState
            icon={<Award className="h-6 w-6" />}
            title="Không tìm thấy hồ sơ giảng viên phù hợp"
            description="Thiết lập hồ sơ giảng viên cơ hữu VBS hoặc chuyên gia thỉnh giảng để phân công giảng dạy và tính định mức thù lao."
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingInstructor(null);
                  setFormModalOpen(true);
                }}
                className="vbs-btn vbs-btn-primary"
              >
                <Plus className="h-4 w-4" />
                Thêm hồ sơ giảng viên
              </button>
            }
          />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredInstructors.map((inst) => (
            <article
              key={inst.userId}
              className="vbs-card flex flex-col justify-between p-5 transition-shadow hover:shadow-vbs-lg"
            >
              <div>
                <div className="flex items-start gap-3.5">
                  <div
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-[15px] font-bold text-white ${
                      inst.instructorType === 'INTERNAL' ? 'bg-brand' : 'bg-accent'
                    }`}
                  >
                    {getInitialsVN(inst.fullName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <h2 className="truncate text-[15.5px] font-bold text-vbs-text">
                        {inst.fullName}
                      </h2>
                      <InstructorTypeBadge type={inst.instructorType} />
                    </div>
                    <p className="mt-1 line-clamp-1 text-[13px] font-semibold text-brand">
                      {inst.specialty}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-vbs-faint">
                      {inst.employeeCode ? (
                        <span className="font-mono">{inst.employeeCode}</span>
                      ) : null}
                      {inst.orgName ? (
                        <span className="inline-flex items-center gap-1 truncate">
                          <Building2 className="h-3 w-3" />
                          {inst.orgName}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {inst.bio ? (
                  <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-vbs-muted">
                    {inst.bio}
                  </p>
                ) : null}

                {/* Chỉ số Lớp dạy, Học viên, Đánh giá sao & Định mức thù lao */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-vbs border border-vbs-border bg-vbs-surface2 px-3 py-2.5 text-[12px]">
                  <div>
                    <div className="text-[11px] text-vbs-faint">Lớp đã giảng</div>
                    <strong className="vbs-tabular text-[14px] font-bold text-vbs-text">
                      {formatNumberVN(inst.totalClassesTaught ?? 0, 0)}
                    </strong>
                    {inst.activeClassesCount ? (
                      <span className="ml-1 text-[10.5px] text-brand">
                        ({inst.activeClassesCount} đang mở)
                      </span>
                    ) : null}
                  </div>
                  <div>
                    <div className="text-[11px] text-vbs-faint">Học viên</div>
                    <strong className="vbs-tabular text-[14px] font-bold text-vbs-text">
                      {formatNumberVN(inst.totalLearnersTaught ?? 0, 0)}
                    </strong>
                  </div>
                  <div>
                    <div className="text-[11px] text-vbs-faint">Đánh giá</div>
                    <StarRatingDisplay rating={inst.avgRating} />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[12px] text-vbs-muted">
                  <span>Định mức thù lao giờ giảng:</span>
                  <strong className="vbs-tabular font-semibold text-brand">
                    {formatVndFull(inst.hourlyRate)} / giờ
                  </strong>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-vbs-border pt-3">
                <button
                  type="button"
                  onClick={() => setViewingInstructor(inst)}
                  className="vbs-btn vbs-btn-secondary flex-1 py-1.5 text-[12.5px]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Chi tiết hồ sơ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingInstructor(inst);
                    setFormModalOpen(true);
                  }}
                  className="vbs-btn vbs-btn-primary py-1.5 text-[12.5px]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Cập nhật
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="vbs-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                  <th className="px-4 py-2.5">Giảng viên &amp; Đơn vị</th>
                  <th className="px-3 py-2.5">Phân loại</th>
                  <th className="px-4 py-2.5">Lĩnh vực chuyên môn</th>
                  <th className="px-3 py-2.5 text-center">Lớp / Học viên</th>
                  <th className="px-3 py-2.5">Đánh giá TB</th>
                  <th className="px-4 py-2.5 text-right">Thù lao / giờ</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-vbs-border">
                {filteredInstructors.map((inst) => (
                  <tr key={inst.userId} className="hover:bg-brand-50/35">
                    <td className="px-4 py-3">
                      <div className="font-bold text-vbs-text">{inst.fullName}</div>
                      <div className="text-[11.5px] text-vbs-faint">
                        {inst.employeeCode ? `${inst.employeeCode} · ` : ''}
                        {inst.orgName || 'Trường QTKD Vinacomin (VBS)'}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <InstructorTypeBadge type={inst.instructorType} />
                    </td>
                    <td className="px-4 py-3 font-medium text-brand">{inst.specialty}</td>
                    <td className="vbs-tabular px-3 py-3 text-center">
                      <strong>{formatNumberVN(inst.totalClassesTaught ?? 0, 0)}</strong> lớp ·{' '}
                      {formatNumberVN(inst.totalLearnersTaught ?? 0, 0)} HV
                    </td>
                    <td className="px-3 py-3">
                      <StarRatingDisplay rating={inst.avgRating} />
                    </td>
                    <td className="vbs-tabular px-4 py-3 text-right font-semibold text-vbs-text">
                      {formatVndFull(inst.hourlyRate)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInstructor(inst);
                          setFormModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-vbs-border bg-white px-2.5 py-1 text-[12px] font-semibold text-vbs-text hover:border-brand hover:text-brand"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modals */}
      <InstructorFormModal
        open={formModalOpen}
        editingInstructor={editingInstructor}
        existingInstructors={instructors}
        candidateUsers={candidateUsers}
        submitting={upsertMutation.isPending}
        onClose={() => {
          setFormModalOpen(false);
          setEditingInstructor(null);
        }}
        onSubmit={async (payload) => {
          await upsertMutation.mutateAsync(payload);
        }}
      />

      <InstructorDetailModal
        open={Boolean(viewingInstructor)}
        instructor={viewingInstructor}
        onClose={() => setViewingInstructor(null)}
        onEdit={(inst) => {
          setEditingInstructor(inst);
          setFormModalOpen(true);
        }}
      />
    </div>
  );
}

export default function OpsInstructorsPage() {
  return (
    <PermissionGate
      permission="PLAN_BUDGET"
      fallback={
        <OpsAccessDenied
          title="Chức năng Quản lý giảng viên chỉ dành cho CBQL, Quản trị & Lãnh đạo"
          description="Phân hệ Quản lý hồ sơ đội ngũ giảng viên cơ hữu & thỉnh giảng (FR-PLN-06) yêu cầu quyền PLAN_BUDGET và được ẩn đối với vai trò Giảng viên (GV) thuần túy."
        />
      }
    >
      <InstructorsPageContent />
    </PermissionGate>
  );
}
