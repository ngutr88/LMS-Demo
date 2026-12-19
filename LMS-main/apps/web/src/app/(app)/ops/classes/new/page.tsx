'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Film,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Target,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  CLASS_STATUSES,
  CLASS_STATUS_LABELS_VN,
  CreateClassSchema,
  DEFAULT_COMPLETION_THRESHOLDS,
  DEFAULT_COMPLETION_WEIGHTS,
  DELIVERY_MODES,
  DELIVERY_MODE_LABELS_VN,
  MATERIAL_TYPE_LABELS_VN,
  type CreateClassDto,
  type MaterialType,
  type OrganizationTreeNodeDto,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { useAuthStore } from '@/stores/auth-store';
import {
  DeliveryModeBadge,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsPageHeader,
  extractOpsError,
} from '@/components/ops/OpsUi';

function flattenOrgs(
  nodes: OrganizationTreeNodeDto[] | undefined,
  depth = 0
): Array<{ id: string; label: string }> {
  if (!nodes || nodes.length === 0) return [];
  const list: Array<{ id: string; label: string }> = [];
  for (const n of nodes) {
    const prefix = depth === 0 ? '' : `${'\u00A0\u00A0'.repeat(Math.max(0, depth - 1))}└ `;
    list.push({ id: n.id, label: `${prefix}${n.name} (${n.code})` });
    if (n.children && n.children.length > 0) {
      list.push(...flattenOrgs(n.children, depth + 1));
    }
  }
  return list;
}

function toIsoDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function NewClassFormContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const defaultDates = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() + 3);
    const end = new Date(start);
    end.setDate(end.getDate() + 25);
    const deadline = new Date(start);
    deadline.setDate(deadline.getDate() - 1);
    return {
      startDate: toIsoDateInput(start),
      endDate: toIsoDateInput(end),
      registrationDeadline: toIsoDateInput(deadline),
    };
  }, []);

  const userOrgId = user?.organization?.id ?? user?.orgId ?? '';
  const userOrgName = user?.organization?.name ?? user?.orgName ?? 'Đơn vị của tôi';

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateClassDto>({
    resolver: zodResolver(CreateClassSchema),
    defaultValues: {
      code: '',
      name: '',
      courseId: '',
      hostOrgId: userOrgId,
      instructorId: user?.roles?.includes('GV') ? user.id : '',
      deliveryMode: 'ONLINE',
      roomLocation: '',
      meetingUrl: '',
      startDate: defaultDates.startDate,
      endDate: defaultDates.endDate,
      registrationDeadline: defaultDates.registrationDeadline,
      maxLearners: 45,
      allowWaitlist: true,
      enrollmentApprovalRequired: false,
      status: 'OPEN_ENROLLMENT',
      completionWeights: { ...DEFAULT_COMPLETION_WEIGHTS },
      completionThresholds: {
        minContentPct: DEFAULT_COMPLETION_THRESHOLDS.minContentPct,
        minAttendancePct: DEFAULT_COMPLETION_THRESHOLDS.minAttendancePct,
        minFinalScore: DEFAULT_COMPLETION_THRESHOLDS.minFinalScore,
      },
    },
  });

  const selectedCourseId = watch('courseId');
  const deliveryMode = watch('deliveryMode');
  const weights = watch('completionWeights');

  // Danh sách khóa học gốc
  const coursesQuery = useQuery({
    queryKey: ['ops-courses-for-class'],
    queryFn: () => apiClient.listCourses({ page: 1, limit: 200 }),
  });

  // Chi tiết khóa học đã chọn (để hiển thị Khối 3: Tóm tắt học liệu & tiên quyết)
  const courseDetailQuery = useQuery({
    queryKey: ['ops-course-detail', selectedCourseId],
    queryFn: () => apiClient.getCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  // Danh sách đơn vị tổ chức (graceful fallback nếu GV không có quyền admin)
  const orgsQuery = useQuery({
    queryKey: ['ops-orgs-tree-for-class'],
    queryFn: () => apiClient.admin.getOrganizationsTree(),
    retry: false,
  });

  // Danh sách giảng viên (graceful fallback nếu GV không có quyền admin)
  const instructorsQuery = useQuery({
    queryKey: ['ops-instructors-for-class'],
    queryFn: () => apiClient.admin.listUsers({ role: 'GV', limit: 100 }),
    retry: false,
  });

  const courses = useMemo(() => coursesQuery.data?.data ?? [], [coursesQuery.data?.data]);
  const orgOptions = useMemo(() => {
    const tree = flattenOrgs(orgsQuery.data?.data);
    if (tree.length > 0) return tree;
    if (userOrgId) return [{ id: userOrgId, label: userOrgName }];
    return [];
  }, [orgsQuery.data?.data, userOrgId, userOrgName]);

  const instructorOptions = useMemo(() => {
    const users = instructorsQuery.data?.data ?? [];
    if (users.length > 0) {
      return users.map((u) => ({
        id: u.id,
        label: `${u.fullName}${u.employeeCode ? ` (${u.employeeCode})` : ''}`,
      }));
    }
    if (user) {
      return [{ id: user.id, label: `${user.fullName} (Tài khoản hiện tại)` }];
    }
    return [];
  }, [instructorsQuery.data?.data, user]);

  // Set default hostOrgId once orgOptions load
  useEffect(() => {
    if (!watch('hostOrgId') && orgOptions.length > 0) {
      setValue('hostOrgId', orgOptions[0].id);
    }
  }, [orgOptions, setValue, watch]);

  // Auto-suggest deliveryMode when selecting a course
  const courseDetail = courseDetailQuery.data?.data ?? null;
  useEffect(() => {
    if (!courseDetail) return;
    setValue('deliveryMode', courseDetail.defaultDeliveryMode ?? 'ONLINE');
  }, [courseDetail, setValue]);

  // Tính tổng trọng số hoàn thành
  const wContent = Number(weights?.content ?? 0) || 0;
  const wAttendance = Number(weights?.attendance ?? 0) || 0;
  const wQuiz = Number(weights?.quiz ?? 0) || 0;
  const wFinal = Number(weights?.finalExam ?? 0) || 0;
  const totalWeight = wContent + wAttendance + wQuiz + wFinal;
  const weightsValid = totalWeight === 100;

  // Tổng hợp học liệu theo loại từ courseDetail
  const courseSummary = useMemo(() => {
    if (!courseDetail) return null;
    const chapters = courseDetail.chapters ?? [];
    let lessonCount = 0;
    const byType = new Map<MaterialType, number>();
    let totalMaterials = 0;

    for (const ch of chapters) {
      for (const ls of ch.lessons ?? []) {
        lessonCount += 1;
        for (const lm of ls.materials ?? []) {
          totalMaterials += 1;
          const mType = lm.material?.materialType;
          if (mType) {
            byType.set(mType, (byType.get(mType) ?? 0) + 1);
          }
        }
      }
    }

    return {
      chapterCount: chapters.length,
      lessonCount,
      totalMaterials,
      byType: Array.from(byType.entries()),
      prerequisites: courseDetail.prerequisites ?? [],
    };
  }, [courseDetail]);

  const createClassMutation = useMutation({
    mutationFn: (payload: CreateClassDto) => apiClient.createClass(payload),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-classes'] });
      toast.success(
        'Đã tạo lớp học mới thành công',
        `Lớp ${res.data.code} — "${res.data.name}" đã được lưu vào hệ thống.`
      );
      router.push('/ops/classes');
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể tạo lớp học mới. Vui lòng kiểm tra lại.');
      toast.error('Tạo lớp học thất bại', info.message);
    },
  });

  const onSubmit = (values: CreateClassDto) => {
    const cleanPayload: CreateClassDto = {
      ...values,
      instructorId: values.instructorId?.trim() ? values.instructorId.trim() : null,
      roomLocation: values.roomLocation?.trim() ? values.roomLocation.trim() : null,
      meetingUrl: values.meetingUrl?.trim() ? values.meetingUrl.trim() : null,
      registrationDeadline: values.registrationDeadline?.trim()
        ? values.registrationDeadline.trim()
        : null,
      completionThresholds: {
        minContentPct: values.completionThresholds?.minContentPct ?? 80,
        minAttendancePct: values.completionThresholds?.minAttendancePct ?? 80,
        minFinalScore: values.completionThresholds?.minFinalScore ?? 7.0,
        minQuizScore:
          values.completionThresholds?.minQuizScore !== undefined &&
          !Number.isNaN(values.completionThresholds.minQuizScore)
            ? values.completionThresholds.minQuizScore
            : undefined,
      },
    };
    createClassMutation.mutate(cleanPayload);
  };

  return (
    <div>
      <OpsBreadcrumb
        items={[
          { label: 'Quản lý lớp học', href: '/ops/classes' },
          { label: 'Thêm lớp học mới' },
        ]}
      />

      <OpsPageHeader
        title="Tổ chức & Mở lớp học mới"
        subtitle="Thiết lập thông tin đợt đào tạo, khóa học gốc, điều kiện ghi danh (Waitlist / Phê duyệt) và ma trận tỷ trọng hoàn thành."
        actions={
          <>
            <Link href="/ops/classes" className="vbs-btn vbs-btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Quay lại danh sách
            </Link>
            <button
              type="submit"
              form="create-class-form"
              disabled={createClassMutation.isPending || !weightsValid}
              className="vbs-btn vbs-btn-primary"
            >
              {createClassMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Lưu &amp; Mở lớp học
            </button>
          </>
        }
      />

      <form
        id="create-class-form"
        onSubmit={handleSubmit(onSubmit)}
        className="grid items-start gap-5 lg:grid-cols-12"
      >
        {/* ================= CỘT TRÁI (Khối 1 + Khối 2) ================= */}
        <div className="space-y-5 lg:col-span-7 xl:col-span-8">
          {/* KHỐI 1: Thông tin chung & Sĩ số tối đa */}
          <section className="vbs-card p-5">
            <div className="mb-4 flex items-center justify-between border-b border-vbs-border pb-3">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
                <BookOpen className="h-4 w-4 text-brand" />
                1. Thông tin chung &amp; Sĩ số tối đa
              </h2>
              <Badge variant="brand">Bắt buộc</Badge>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="cls-code" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Mã lớp học <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cls-code"
                    type="text"
                    placeholder="Ví dụ: AT-2026-13"
                    {...register('code')}
                    className="vbs-input font-mono"
                  />
                  {errors.code ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.code.message}</p>
                  ) : null}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cls-name" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Tên lớp học <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cls-name"
                    type="text"
                    placeholder="Ví dụ: An toàn lao động mỏ hầm lò — Đợt 2/2026"
                    {...register('name')}
                    className="vbs-input"
                  />
                  {errors.name ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.name.message}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="cls-mode" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Hình thức đào tạo <span className="text-danger">*</span>
                  </label>
                  <select id="cls-mode" {...register('deliveryMode')} className="vbs-input">
                    {DELIVERY_MODES.map((m) => (
                      <option key={m} value={m}>
                        {DELIVERY_MODE_LABELS_VN[m]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="cls-max" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Sĩ số tối đa (học viên) <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cls-max"
                    type="number"
                    min={1}
                    max={5000}
                    {...register('maxLearners', { valueAsNumber: true })}
                    className="vbs-input vbs-tabular"
                  />
                  {errors.maxLearners ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.maxLearners.message}</p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="cls-status" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Trạng thái khởi tạo
                  </label>
                  <select id="cls-status" {...register('status')} className="vbs-input">
                    {CLASS_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {CLASS_STATUS_LABELS_VN[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cls-start" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Ngày khai giảng <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cls-start"
                    type="date"
                    {...register('startDate')}
                    className="vbs-input vbs-tabular"
                  />
                  {errors.startDate ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.startDate.message}</p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="cls-end" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Ngày kết thúc <span className="text-danger">*</span>
                  </label>
                  <input
                    id="cls-end"
                    type="date"
                    {...register('endDate')}
                    className="vbs-input vbs-tabular"
                  />
                  {errors.endDate ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.endDate.message}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {deliveryMode !== 'ONLINE' ? (
                  <div>
                    <label htmlFor="cls-room" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                      Địa điểm / Phòng học tập trung
                    </label>
                    <input
                      id="cls-room"
                      type="text"
                      placeholder="Hội trường A2 — Trường QTKD Vinacomin"
                      {...register('roomLocation')}
                      className="vbs-input"
                    />
                  </div>
                ) : null}

                {deliveryMode !== 'OFFLINE' ? (
                  <div className={deliveryMode === 'ONLINE' ? 'sm:col-span-2' : ''}>
                    <label htmlFor="cls-meeting" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                      Liên kết phòng học trực tuyến (nếu có)
                    </label>
                    <input
                      id="cls-meeting"
                      type="text"
                      placeholder="https://meet.vbs.tkv.vn/at-2026-13"
                      {...register('meetingUrl')}
                      className="vbs-input"
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* KHỐI 2: Chọn khóa học, đơn vị tổ chức, giảng viên, hạn ĐK, Waitlist & Phê duyệt */}
          <section className="vbs-card p-5">
            <div className="mb-4 flex items-center justify-between border-b border-vbs-border pb-3">
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-vbs-text">
                <Building2 className="h-4 w-4 text-brand" />
                2. Khóa học gốc, Tổ chức &amp; Quy chế ghi danh
              </h2>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="cls-course" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                  Chọn Khóa học gốc <span className="text-danger">*</span>
                </label>
                <select id="cls-course" {...register('courseId')} className="vbs-input">
                  <option value="">— Chọn khóa học gốc từ danh mục VBS —</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.title} ({c.estimatedHours} giờ)
                    </option>
                  ))}
                </select>
                {errors.courseId ? (
                  <p className="mt-1 text-[12px] text-danger">{errors.courseId.message}</p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cls-org" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Đơn vị chủ trì tổ chức <span className="text-danger">*</span>
                  </label>
                  <select id="cls-org" {...register('hostOrgId')} className="vbs-input">
                    <option value="">— Chọn đơn vị tổ chức —</option>
                    {orgOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {errors.hostOrgId ? (
                    <p className="mt-1 text-[12px] text-danger">{errors.hostOrgId.message}</p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="cls-instructor" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Giảng viên phụ trách
                  </label>
                  <select id="cls-instructor" {...register('instructorId')} className="vbs-input">
                    <option value="">— Chưa phân công giảng viên —</option>
                    {instructorOptions.map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cls-deadline" className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Hạn chót đăng ký ghi danh
                  </label>
                  <input
                    id="cls-deadline"
                    type="date"
                    {...register('registrationDeadline')}
                    className="vbs-input vbs-tabular"
                  />
                </div>
              </div>

              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5 hover:border-brand/40">
                  <input
                    type="checkbox"
                    {...register('allowWaitlist')}
                    className="mt-0.5 h-4 w-4 accent-brand"
                  />
                  <div>
                    <div className="text-[13px] font-semibold text-vbs-text">
                      Bật danh sách chờ (Waitlist)
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-vbs-muted">
                      Khi đủ sĩ số tối đa, học viên đăng ký thêm sẽ tự động vào hàng chờ.
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3.5 hover:border-brand/40">
                  <input
                    type="checkbox"
                    {...register('enrollmentApprovalRequired')}
                    className="mt-0.5 h-4 w-4 accent-brand"
                  />
                  <div>
                    <div className="text-[13px] font-semibold text-vbs-text">
                      Yêu cầu CBQL phê duyệt đăng ký
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-vbs-muted">
                      Học viên tự đăng ký ở trạng thái Chờ duyệt cho tới khi CBQL xác nhận.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </section>
        </div>

        {/* ================= CỘT PHẢI (Khối 3 + Khối 4) ================= */}
        <div className="space-y-5 lg:col-span-5 xl:col-span-4">
          {/* KHỐI 3: Tóm tắt học liệu & Điều kiện tiên quyết của khóa đã chọn */}
          <section className="vbs-card p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-vbs-border pb-3">
              <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
                <Layers className="h-4 w-4 text-brand" />
                3. Học liệu &amp; Tiên quyết khóa học
              </h2>
            </div>

            {!selectedCourseId ? (
              <div className="rounded-vbs-sm border border-dashed border-vbs-borderStrong bg-vbs-surface2 p-4 text-center text-[12.5px] text-vbs-muted">
                Chọn một <strong>Khóa học gốc</strong> ở cột trái để xem tóm tắt đề cương học liệu
                và điều kiện tiên quyết.
              </div>
            ) : courseDetailQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[13px] text-vbs-muted">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                Đang tải đề cương khóa học...
              </div>
            ) : courseDetail && courseSummary ? (
              <div className="space-y-3.5">
                <div className="rounded-vbs-sm border border-brand/20 bg-brand-50/40 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-bold text-brand">
                      {courseDetail.code}
                    </span>
                    <DeliveryModeBadge mode={courseDetail.defaultDeliveryMode} />
                  </div>
                  <div className="mt-1 text-[13.5px] font-bold text-vbs-text">
                    {courseDetail.title}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {courseDetail.preventFastForward ? (
                      <Badge variant="brand">
                        <Lock className="h-3 w-3" />
                        Chống tua nhanh HLS
                      </Badge>
                    ) : null}
                    {courseDetail.hasCertificate ? (
                      <Badge variant="accent">
                        <Award className="h-3 w-3" />
                        {courseDetail.certValidityMonths
                          ? `Chứng chỉ ${courseDetail.certValidityMonths} tháng`
                          : 'Có cấp chứng chỉ'}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {/* Số liệu học liệu */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-vbs-border bg-vbs-surface2 p-2.5">
                    <div className="vbs-tabular text-[18px] font-bold text-brand">
                      {formatNumberVN(courseSummary.chapterCount, 0)}
                    </div>
                    <div className="text-[11px] text-vbs-muted">Chương</div>
                  </div>
                  <div className="rounded-lg border border-vbs-border bg-vbs-surface2 p-2.5">
                    <div className="vbs-tabular text-[18px] font-bold text-brand">
                      {formatNumberVN(courseSummary.lessonCount, 0)}
                    </div>
                    <div className="text-[11px] text-vbs-muted">Bài học</div>
                  </div>
                  <div className="rounded-lg border border-vbs-border bg-vbs-surface2 p-2.5">
                    <div className="vbs-tabular text-[18px] font-bold text-brand">
                      {formatNumberVN(courseSummary.totalMaterials, 0)}
                    </div>
                    <div className="text-[11px] text-vbs-muted">Học liệu</div>
                  </div>
                </div>

                {courseSummary.byType.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-semibold text-vbs-muted">
                      Phân bổ học liệu đã gắn:
                    </div>
                    {courseSummary.byType.map(([type, count]) => (
                      <div
                        key={type}
                        className="flex items-center justify-between rounded-lg border border-vbs-border bg-white px-3 py-1.5 text-[12.5px]"
                      >
                        <span className="flex items-center gap-1.5 text-vbs-text">
                          <Film className="h-3.5 w-3.5 text-brand" />
                          {MATERIAL_TYPE_LABELS_VN[type]}
                        </span>
                        <span className="vbs-tabular font-bold text-brand">{count}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Điều kiện tiên quyết */}
                <div className="rounded-vbs-sm border border-accent/30 bg-accent-50/60 p-3">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#9A6710]">
                    <ShieldAlert className="h-4 w-4" />
                    Điều kiện tiên quyết ({courseSummary.prerequisites.length})
                  </div>
                  {courseSummary.prerequisites.length === 0 ? (
                    <p className="mt-1 text-[12px] text-vbs-muted">
                      Không yêu cầu khóa học tiên quyết. Học viên có thể ghi danh trực tiếp.
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[12px] text-vbs-text">
                      {courseSummary.prerequisites.map((pr, idx) => (
                        <li key={pr.id || idx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>
                            {pr.prereqCourseCode ? (
                              <strong className="font-mono">{pr.prereqCourseCode}</strong>
                            ) : null}{' '}
                            {pr.prereqCourseTitle ||
                              pr.prereqCompetencyName ||
                              'Điều kiện tiên quyết bắt buộc'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </section>

          {/* KHỐI 4: Cấu hình tỷ trọng hoàn thành (%) & Điểm đạt tối thiểu */}
          <section className="vbs-card p-5">
            <div className="mb-3.5 flex items-center justify-between border-b border-vbs-border pb-3">
              <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-vbs-text">
                <Sliders className="h-4 w-4 text-brand" />
                4. Tiêu chí hoàn thành lớp học
              </h2>
              <button
                type="button"
                onClick={() => {
                  setValue('completionWeights', { ...DEFAULT_COMPLETION_WEIGHTS });
                  setValue('completionThresholds', { ...DEFAULT_COMPLETION_THRESHOLDS });
                }}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Mặc định
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-vbs-muted">
                  Tổng trọng số (bắt buộc = 100%)
                </span>
                <Badge variant={weightsValid ? 'success' : 'danger'}>
                  {formatNumberVN(totalWeight, 0)}% / 100%
                </Badge>
              </div>

              {/* Thanh trực quan 4 phần */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EAEEF6]">
                <div
                  style={{ width: `${Math.min(100, wContent)}%` }}
                  className="bg-brand transition-all"
                  title={`Nội dung: ${wContent}%`}
                />
                <div
                  style={{ width: `${Math.min(100, wAttendance)}%` }}
                  className="bg-success transition-all"
                  title={`Điểm danh: ${wAttendance}%`}
                />
                <div
                  style={{ width: `${Math.min(100, wQuiz)}%` }}
                  className="bg-[#4353B5] transition-all"
                  title={`Bài kiểm tra: ${wQuiz}%`}
                />
                <div
                  style={{ width: `${Math.min(100, wFinal)}%` }}
                  className="bg-accent transition-all"
                  title={`Thi cuối khóa: ${wFinal}%`}
                />
              </div>

              {!weightsValid ? (
                <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-50 p-2.5 text-[12px] text-danger">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Tổng trọng số hiện tại là <strong>{totalWeight}%</strong>. Vui lòng điều chỉnh
                    để tổng bằng đúng <strong>100%</strong>.
                  </span>
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-vbs-text">
                    Nội dung bài giảng (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    {...register('completionWeights.content', { valueAsNumber: true })}
                    className="vbs-input h-9 vbs-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-vbs-text">
                    Chuyên cần / Điểm danh (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    {...register('completionWeights.attendance', { valueAsNumber: true })}
                    className="vbs-input h-9 vbs-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-vbs-text">
                    Bài kiểm tra / Tự luận (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    {...register('completionWeights.quiz', { valueAsNumber: true })}
                    className="vbs-input h-9 vbs-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-vbs-text">
                    Thi cuối khóa (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    {...register('completionWeights.finalExam', { valueAsNumber: true })}
                    className="vbs-input h-9 vbs-tabular"
                  />
                </div>
              </div>

              {errors.completionWeights?.message ? (
                <p className="text-[12px] text-danger">{errors.completionWeights.message}</p>
              ) : null}

              {/* Ngưỡng đạt tối thiểu */}
              <div className="border-t border-vbs-border pt-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-vbs-text">
                  <Target className="h-4 w-4 text-accent" />
                  Ngưỡng đạt tối thiểu
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-vbs-muted">
                      Điểm thi tối thiểu (/10)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      {...register('completionThresholds.minFinalScore', { valueAsNumber: true })}
                      className="vbs-input h-9 vbs-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-vbs-muted">
                      Hoàn thành nội dung (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      {...register('completionThresholds.minContentPct', { valueAsNumber: true })}
                      className="vbs-input h-9 vbs-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-vbs-muted">
                      Chuyên cần tối thiểu (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      {...register('completionThresholds.minAttendancePct', {
                        valueAsNumber: true,
                      })}
                      className="vbs-input h-9 vbs-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold text-vbs-muted">
                      Điểm kiểm tra (tùy chọn)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      placeholder="VD: 5.0"
                      {...register('completionThresholds.minQuizScore', {
                        setValueAs: (v) => (v === '' || v === null ? undefined : Number(v)),
                      })}
                      className="vbs-input h-9 vbs-tabular"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-brand/15 bg-brand-50/40 p-3 text-[12px] text-vbs-muted">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>
                  Hệ thống sẽ dùng ma trận tỷ trọng này để đối chiếu tự động ở bước{' '}
                  <strong className="text-vbs-text">Xét hoàn thành &amp; Cấp chứng chỉ</strong>.
                </span>
              </div>
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}

export default function OpsNewClassPage() {
  return (
    <PermissionGate
      permission="CLASS_MANAGE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền mở lớp học mới"
          description="Chức năng tạo lớp học yêu cầu quyền CLASS_MANAGE."
        />
      }
    >
      <NewClassFormContent />
    </PermissionGate>
  );
}
