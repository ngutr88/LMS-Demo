'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePenLine,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import {
  ATTENDANCE_METHOD_LABELS_VN,
  ATTENDANCE_STATUS_LABELS_VN,
  ATTENDANCE_STATUSES,
  DELIVERY_MODE_LABELS_VN,
  type AttendanceMethod,
  type AttendanceSessionDto,
  type AttendanceStatus,
  type ClassDto,
  type ClassEnrollmentDto,
  type CreateAttendanceSessionDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import {
  formatDateTimeVN,
  formatDateVN,
  formatNumberVN,
  formatPercentVN,
  getInitialsVN,
  matchesSearchVN,
} from '@lms/design-tokens';
import { PermissionGate } from '@/components/shell/permission-gate';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import {
  ClassStatusBadge,
  DeliveryModeBadge,
  extractOpsError,
  OpsAccessDenied,
  OpsBreadcrumb,
  OpsErrorBanner,
  OpsKpiCard,
} from '@/components/ops/OpsUi';
import {
  CreateAttendanceSessionModal,
  DynamicQrPosterCard,
} from '@/components/attendance-proctor';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

interface MergedLearnerAttendanceRow {
  enrollmentId: string;
  learnerId: string;
  learnerFullName: string;
  learnerEmployeeCode: string | null;
  orgName: string;
  status: AttendanceStatus;
  originalStatus: AttendanceStatus;
  checkinMethod: AttendanceMethod;
  checkedAt: string | null;
  note: string;
  originalNote: string;
  progressPct: number;
  isDirty: boolean;
}

interface DraftAttendanceEdit {
  status: AttendanceStatus;
  note: string;
}

const STATUS_BUTTON_STYLES: Record<
  AttendanceStatus,
  { active: string; idle: string }
> = {
  PRESENT: {
    active: 'border-success bg-success text-white shadow-sm',
    idle: 'border-vbs-border bg-white text-vbs-muted hover:border-success/50 hover:text-success',
  },
  LATE: {
    active: 'border-[#D99A2B] bg-[#D99A2B] text-white shadow-sm',
    idle: 'border-vbs-border bg-white text-vbs-muted hover:border-accent/60 hover:text-[#B4791A]',
  },
  ABSENT: {
    active: 'border-danger bg-danger text-white shadow-sm',
    idle: 'border-vbs-border bg-white text-vbs-muted hover:border-danger/50 hover:text-danger',
  },
  EXCUSED: {
    active: 'border-brand bg-brand text-white shadow-sm',
    idle: 'border-vbs-border bg-white text-vbs-muted hover:border-brand/50 hover:text-brand',
  },
};

export default function ClassAttendanceGradingPage() {
  return (
    <PermissionGate
      permission="ATTENDANCE_GRADE"
      fallback={
        <OpsAccessDenied
          title="Không có quyền Điểm danh & Chấm điểm lớp học"
          description="Chức năng sinh Mã QR động điểm danh và cập nhật chuyên cần yêu cầu quyền Điểm danh & Chấm điểm (ATTENDANCE_GRADE) dành cho Giảng viên (GV) hoặc CBQL Đào tạo."
        />
      }
    >
      <AttendanceGradingWorkspace />
    </PermissionGate>
  );
}

function AttendanceGradingWorkspace() {
  const params = useParams<{ classId?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const routeClassParam = decodeURIComponent(String(params?.classId ?? '')).trim();

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [draftEdits, setDraftEdits] = useState<Record<string, DraftAttendanceEdit>>({});

  // 1. Tải danh sách lớp học trong phạm vi phụ trách (hỗ trợ tự fallback khi URL là /ops/classes/atld-2026/attendance-grading)
  const classesQuery = useQuery({
    queryKey: ['ops-attendance-classes'],
    queryFn: async () => (await apiClient.listClasses({ limit: 100 })).data ?? [],
  });

  const classes: ClassDto[] = useMemo(
    () => classesQuery.data ?? [],
    [classesQuery.data]
  );

  // Tự động khớp UUID / mã lớp trên URL hoặc chọn lớp đầu tiên (ưu tiên lớp OFFLINE/BLENDED đang diễn ra)
  useEffect(() => {
    if (classes.length === 0) return;

    if (selectedClassId && classes.some((c) => c.id === selectedClassId)) {
      return;
    }

    const directMatch = classes.find(
      (c) =>
        c.id === routeClassParam ||
        c.code.toLocaleLowerCase('vi') === routeClassParam.toLocaleLowerCase('vi')
    );

    if (directMatch) {
      setSelectedClassId(directMatch.id);
      return;
    }

    const preferredOfflineOrBlended =
      classes.find(
        (c) =>
          (c.deliveryMode === 'OFFLINE' || c.deliveryMode === 'BLENDED') &&
          c.status === 'IN_PROGRESS'
      ) ??
      classes.find(
        (c) => c.deliveryMode === 'OFFLINE' || c.deliveryMode === 'BLENDED'
      ) ??
      classes[0];

    if (preferredOfflineOrBlended) {
      setSelectedClassId(preferredOfflineOrBlended.id);
    }
  }, [classes, routeClassParam, selectedClassId]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId]
  );

  // 2. Danh sách các buổi điểm danh của lớp đang chọn
  const sessionsQuery = useQuery({
    queryKey: ['ops-class-attendance-sessions', selectedClassId],
    queryFn: async () =>
      (await apiClient.listClassAttendanceSessions(selectedClassId)).data ?? [],
    enabled: Boolean(selectedClassId),
    refetchInterval: 15000,
  });

  // 3. Danh sách học viên ghi danh của lớp để đảm bảo đầy đủ bảng điểm danh
  const enrollmentsQuery = useQuery({
    queryKey: ['ops-class-enrollments-for-attendance', selectedClassId],
    queryFn: async () =>
      (await apiClient.listClassEnrollments(selectedClassId, { limit: 200 })).data ?? [],
    enabled: Boolean(selectedClassId),
  });

  // 4. Danh sách bài tập tự luận của lớp để kết nối nhanh sang luồng chấm điểm
  const assignmentsQuery = useQuery({
    queryKey: ['ops-class-assignments-summary', selectedClassId],
    queryFn: async () =>
      (await apiClient.learning.listAssignments({ classId: selectedClassId })).data ?? [],
    enabled: Boolean(selectedClassId),
  });

  const sessions: AttendanceSessionDto[] = useMemo(
    () => sessionsQuery.data ?? [],
    [sessionsQuery.data]
  );

  // Tự động chọn buổi học mới nhất khi đổi lớp hoặc tải xong danh sách buổi
  useEffect(() => {
    if (sessions.length === 0) {
      setSelectedSessionId('');
      return;
    }
    if (!selectedSessionId || !sessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  // Xóa bản nháp chưa lưu khi chuyển sang buổi điểm danh khác
  useEffect(() => {
    setDraftEdits({});
  }, [selectedSessionId, selectedClassId]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const activeEnrollments: ClassEnrollmentDto[] = useMemo(() => {
    const all = enrollmentsQuery.data ?? [];
    return all.filter((e) => e.status === 'ACTIVE' || e.status === 'COMPLETED');
  }, [enrollmentsQuery.data]);

  // Hợp nhất danh sách học viên ghi danh & bản ghi điểm danh của buổi hiện tại
  const rosterRows: MergedLearnerAttendanceRow[] = useMemo(() => {
    if (!activeSession) return [];
    const recordByEnrollment = new Map(
      (activeSession.records ?? []).map((rec) => [rec.enrollmentId, rec])
    );

    const merged: MergedLearnerAttendanceRow[] = [];
    const seenEnrollmentIds = new Set<string>();

    for (const enr of activeEnrollments) {
      seenEnrollmentIds.add(enr.id);
      const rec = recordByEnrollment.get(enr.id);
      const baseStatus: AttendanceStatus = rec?.status ?? 'ABSENT';
      const baseNote = rec?.note ?? '';
      const draft = draftEdits[enr.id];
      const currentStatus = draft?.status ?? baseStatus;
      const currentNote = draft?.note ?? baseNote;

      merged.push({
        enrollmentId: enr.id,
        learnerId: enr.learnerId,
        learnerFullName: enr.learnerFullName || rec?.learnerFullName || enr.learnerUsername || enr.learnerId,
        learnerEmployeeCode: enr.learnerEmployeeCode ?? rec?.learnerEmployeeCode ?? null,
        orgName: enr.learnerOrgName || rec?.orgName || 'Đơn vị thành viên TKV',
        status: currentStatus,
        originalStatus: baseStatus,
        checkinMethod: draft && draft.status !== baseStatus ? 'MANUAL' : (rec?.checkinMethod ?? 'MANUAL'),
        checkedAt: rec?.checkedAt ?? null,
        note: currentNote,
        originalNote: baseNote,
        progressPct: enr.progressPct ?? 0,
        isDirty: currentStatus !== baseStatus || currentNote !== baseNote,
      });
    }

    for (const rec of activeSession.records ?? []) {
      if (seenEnrollmentIds.has(rec.enrollmentId)) continue;
      const baseStatus = rec.status;
      const baseNote = rec.note ?? '';
      const draft = draftEdits[rec.enrollmentId];
      const currentStatus = draft?.status ?? baseStatus;
      const currentNote = draft?.note ?? baseNote;

      merged.push({
        enrollmentId: rec.enrollmentId,
        learnerId: rec.learnerId ?? rec.enrollmentId,
        learnerFullName: rec.learnerFullName || rec.enrollmentId,
        learnerEmployeeCode: rec.learnerEmployeeCode ?? null,
        orgName: rec.orgName || 'Đơn vị thành viên TKV',
        status: currentStatus,
        originalStatus: baseStatus,
        checkinMethod: draft && draft.status !== baseStatus ? 'MANUAL' : rec.checkinMethod,
        checkedAt: rec.checkedAt,
        note: currentNote,
        originalNote: baseNote,
        progressPct: 0,
        isDirty: currentStatus !== baseStatus || currentNote !== baseNote,
      });
    }

    return merged;
  }, [activeSession, activeEnrollments, draftEdits]);

  const dirtyRows = useMemo(
    () => rosterRows.filter((row) => row.isDirty),
    [rosterRows]
  );

  // Thống kê chuyên cần tức thời trên giao diện (phản ánh ngay cả thao tác nháp)
  const attendanceStats = useMemo(() => {
    if (!activeSession) {
      return {
        total: activeEnrollments.length,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        attendanceRatePct: 0,
      };
    }

    if (rosterRows.length === 0) {
      const total =
        activeSession.totalEnrolledCount ??
        activeSession.presentCount +
          activeSession.lateCount +
          activeSession.absentCount +
          (activeSession.excusedCount ?? 0);
      const attended = activeSession.presentCount + activeSession.lateCount;
      return {
        total,
        present: activeSession.presentCount,
        late: activeSession.lateCount,
        absent: activeSession.absentCount,
        excused: activeSession.excusedCount ?? 0,
        attendanceRatePct: total > 0 ? (attended / total) * 100 : 0,
      };
    }

    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;
    for (const row of rosterRows) {
      if (row.status === 'PRESENT') present += 1;
      else if (row.status === 'LATE') late += 1;
      else if (row.status === 'EXCUSED') excused += 1;
      else absent += 1;
    }
    const total = rosterRows.length;
    const attendanceRatePct = total > 0 ? ((present + late) / total) * 100 : 0;
    return { total, present, late, absent, excused, attendanceRatePct };
  }, [activeSession, rosterRows, activeEnrollments.length]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('vi');
    return rosterRows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (q) {
        const haystack = `${row.learnerFullName} ${row.learnerEmployeeCode ?? ''} ${row.orgName} ${row.note}`;
        if (!haystack.toLocaleLowerCase('vi').includes(q) && !matchesSearchVN(haystack, q)) {
          return false;
        }
      }
      return true;
    });
  }, [rosterRows, statusFilter, searchQuery]);

  // Mutations: Tạo buổi điểm danh QR, Làm mới mã QR động & Lưu điểm danh hàng loạt
  const createSessionMutation = useMutation({
    mutationFn: (payload: CreateAttendanceSessionDto) =>
      apiClient.createClassAttendanceSession(selectedClassId, payload),
    onSuccess: (res) => {
      toast.success(
        'Đã tạo buổi điểm danh & sinh Mã QR động',
        res.data.sessionTitle
      );
      setCreateModalOpen(false);
      setSelectedSessionId(res.data.id);
      void queryClient.invalidateQueries({
        queryKey: ['ops-class-attendance-sessions', selectedClassId],
      });
    },
    onError: (err) => {
      toast.error('Không thể tạo buổi điểm danh mới', extractOpsError(err).message);
    },
  });

  const refreshQrMutation = useMutation({
    mutationFn: (qrTtlMinutes: number) => {
      if (!activeSession) throw new Error('Chưa chọn buổi điểm danh.');
      return apiClient.refreshAttendanceSessionQr(activeSession.id, { qrTtlMinutes });
    },
    onSuccess: (res) => {
      toast.success(
        'Đã cấp lại Mã QR động mới',
        `Hiệu lực tới ${formatDateTimeVN(res.data.qrExpiresAt)}`
      );
      void queryClient.invalidateQueries({
        queryKey: ['ops-class-attendance-sessions', selectedClassId],
      });
    },
    onError: (err) => {
      toast.error('Không thể làm mới mã QR động', extractOpsError(err).message);
    },
  });

  const bulkSaveMutation = useMutation({
    mutationFn: async () => {
      if (!activeSession) throw new Error('Chưa chọn buổi điểm danh.');
      const targetRows = dirtyRows.length > 0 ? dirtyRows : rosterRows;
      if (targetRows.length === 0) {
        throw new Error('Không có học viên nào trong danh sách để lưu điểm danh.');
      }
      return apiClient.updateAttendanceSessionRecords(activeSession.id, {
        records: targetRows.map((row) => ({
          enrollmentId: row.enrollmentId,
          status: row.status,
          note: row.note.trim() ? row.note.trim() : null,
        })),
      });
    },
    onSuccess: () => {
      toast.success(
        'Đã lưu bảng điểm danh lớp học',
        `Cập nhật thành công cho buổi "${activeSession?.sessionTitle ?? ''}"`
      );
      setDraftEdits({});
      void queryClient.invalidateQueries({
        queryKey: ['ops-class-attendance-sessions', selectedClassId],
      });
    },
    onError: (err) => {
      toast.error('Lưu điểm danh hàng loạt thất bại', extractOpsError(err).message);
    },
  });

  const handleSelectClass = (nextClassId: string) => {
    setSelectedClassId(nextClassId);
    setSelectedSessionId('');
    setDraftEdits({});
    router.replace(`/ops/classes/${encodeURIComponent(nextClassId)}/attendance-grading`);
  };

  const handleUpdateRowStatus = (row: MergedLearnerAttendanceRow, nextStatus: AttendanceStatus) => {
    setDraftEdits((prev) => ({
      ...prev,
      [row.enrollmentId]: {
        status: nextStatus,
        note: prev[row.enrollmentId]?.note ?? row.note,
      },
    }));
  };

  const handleUpdateRowNote = (row: MergedLearnerAttendanceRow, nextNote: string) => {
    setDraftEdits((prev) => ({
      ...prev,
      [row.enrollmentId]: {
        status: prev[row.enrollmentId]?.status ?? row.status,
        note: nextNote,
      },
    }));
  };

  const handleBulkSetStatus = (nextStatus: AttendanceStatus, onlyUnscanned = false) => {
    setDraftEdits((prev) => {
      const next = { ...prev };
      for (const row of rosterRows) {
        if (onlyUnscanned && row.checkinMethod === 'QR' && row.checkedAt) {
          continue;
        }
        next[row.enrollmentId] = {
          status: nextStatus,
          note: prev[row.enrollmentId]?.note ?? row.note,
        };
      }
      return next;
    });
  };

  const isRefreshingAll =
    classesQuery.isFetching || sessionsQuery.isFetching || enrollmentsQuery.isFetching;

  const refreshAllData = () => {
    void Promise.all([
      classesQuery.refetch(),
      selectedClassId ? sessionsQuery.refetch() : Promise.resolve(),
      selectedClassId ? enrollmentsQuery.refetch() : Promise.resolve(),
      selectedClassId ? assignmentsQuery.refetch() : Promise.resolve(),
    ]);
  };

  return (
    <div className="mx-auto max-w-[1420px] space-y-5">
      <OpsBreadcrumb
        items={[
          { label: 'Quản lý lớp học', href: '/ops/classes' },
          {
            label: activeClass
              ? `${activeClass.code} — Điểm danh QR & Chấm điểm`
              : 'Điểm danh QR & Chấm điểm',
          },
        ]}
      />

      {/* Header kèm bộ chọn đổi lớp ngay trên đầu trang */}
      <header className="vbs-card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-tight text-vbs-text">
                Điểm danh Mã QR Động &amp; Chấm điểm Lớp học
              </h1>
              {activeClass ? (
                <>
                  <DeliveryModeBadge mode={activeClass.deliveryMode} />
                  <ClassStatusBadge status={activeClass.status} />
                </>
              ) : null}
            </div>
            <p className="mt-1 text-[13.5px] text-vbs-muted">
              {activeClass ? (
                <>
                  Lớp <strong>{activeClass.code}</strong> · {activeClass.name} (
                  {formatDateVN(activeClass.startDate)} – {formatDateVN(activeClass.endDate)})
                  {activeClass.roomLocation ? ` · Địa điểm: ${activeClass.roomLocation}` : ''}
                </>
              ) : (
                'Sinh mã QR động chống điểm danh hộ cho lớp Tập trung / Kết hợp và cập nhật chuyên cần, kết quả bài tập học viên.'
              )}
            </p>
          </div>

          {/* Dropdown chuyển lớp trực tiếp + các nút tác vụ chính */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="header-class-switcher"
                className="whitespace-nowrap text-[12.5px] font-semibold text-vbs-muted"
              >
                Lớp phụ trách:
              </label>
              <select
                id="header-class-switcher"
                value={selectedClassId}
                onChange={(e) => handleSelectClass(e.target.value)}
                disabled={classesQuery.isLoading || classes.length === 0}
                className="vbs-input h-10 min-w-[240px] max-w-[340px] font-semibold text-vbs-text"
              >
                {classes.length === 0 ? (
                  <option value="">Chưa có lớp học khả dụng</option>
                ) : (
                  classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.code} — {cls.name} ({DELIVERY_MODE_LABELS_VN[cls.deliveryMode]})
                    </option>
                  ))
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={refreshAllData}
              disabled={isRefreshingAll}
              className="vbs-btn vbs-btn-secondary"
            >
              <RefreshCw className={cn('h-4 w-4', isRefreshingAll && 'animate-spin')} />
              Làm mới
            </button>

            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              disabled={!selectedClassId}
              className="vbs-btn vbs-btn-primary"
            >
              <QrCode className="h-4 w-4" />
              Tạo buổi điểm danh QR
            </button>
          </div>
        </div>
      </header>

      {classesQuery.isError ? (
        <OpsErrorBanner
          error={classesQuery.error}
          onRetry={() => void classesQuery.refetch()}
        />
      ) : null}

      {sessionsQuery.isError ? (
        <OpsErrorBanner
          error={sessionsQuery.error}
          onRetry={() => void sessionsQuery.refetch()}
        />
      ) : null}

      {/* 4 Thẻ KPI chuyên cần buổi học */}
      <section className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <OpsKpiCard
          label="Có mặt"
          value={attendanceStats.present}
          subtitle={`Trên tổng sĩ số ${formatNumberVN(attendanceStats.total, 0)} học viên`}
          tone="green"
          icon={<UserCheck className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Đi muộn"
          value={attendanceStats.late}
          subtitle="Quét QR sau giờ quy định hoặc ghi nhận thủ công"
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Vắng không phép"
          value={attendanceStats.absent}
          subtitle={
            attendanceStats.excused > 0
              ? `Kèm ${formatNumberVN(attendanceStats.excused, 0)} học viên vắng có phép`
              : 'Chưa có học viên báo vắng có phép'
          }
          tone="red"
          icon={<UserX className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
        <OpsKpiCard
          label="Tỷ lệ chuyên cần buổi học"
          value={formatPercentVN(attendanceStats.attendanceRatePct, 1)}
          subtitle={
            activeClass
              ? `Ngưỡng xét đạt lớp ≥ ${formatPercentVN(activeClass.completionThresholds?.minAttendancePct ?? 80, 0)} (Trọng số ${formatPercentVN(activeClass.completionWeights?.attendance ?? 20, 0)})`
              : 'Tỷ lệ học viên tham dự buổi học'
          }
          tone="brand"
          icon={<ClipboardCheck className="h-5 w-5" />}
          loading={sessionsQuery.isLoading}
        />
      </section>

      {/* Thanh chọn các buổi điểm danh trong lớp */}
      {selectedClassId ? (
        <section className="vbs-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-bold uppercase tracking-wider text-vbs-muted">
                Buổi học đã mở ({formatNumberVN(sessions.length, 0)}):
              </span>

              {sessionsQuery.isLoading ? (
                <Skeleton className="h-9 w-56" />
              ) : sessions.length === 0 ? (
                <span className="text-[13px] text-vbs-faint">
                  Chưa có phiên điểm danh nào cho lớp này.
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {sessions.map((s) => {
                    const isSelected = s.id === selectedSessionId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className={cn(
                          'inline-flex items-center gap-2 rounded-vbs-sm border px-3 py-1.5 text-[12.5px] font-semibold transition-all',
                          isSelected
                            ? 'border-brand bg-brand text-white shadow-sm'
                            : 'border-vbs-border bg-vbs-surface2 text-vbs-text hover:border-brand/40 hover:text-brand'
                        )}
                      >
                        <span>{s.sessionTitle}</span>
                        <span
                          className={cn(
                            'vbs-tabular rounded px-1.5 py-0.5 text-[11px]',
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-vbs-muted'
                          )}
                        >
                          {formatDateVN(s.sessionDate)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Liên kết nhanh chấm bài tự luận & xét hoàn thành của lớp */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/ops/assignments"
                className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px]"
              >
                <FilePenLine className="h-3.5 w-3.5 text-brand" />
                Chấm bài tự luận (
                {formatNumberVN((assignmentsQuery.data ?? []).length, 0)} bài)
              </Link>
              <Link
                href="/ops/completion-reviews"
                className="vbs-btn vbs-btn-secondary min-h-[36px] px-3 py-1.5 text-[12.5px]"
              >
                <BookOpen className="h-3.5 w-3.5 text-accent" />
                Xét hoàn thành lớp
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Nội dung chính: Cột trái Mã QR Động SVG lớn + Cột phải Bảng điểm danh học viên hàng loạt */}
      {classesQuery.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-[460px] lg:col-span-4" />
          <Skeleton className="h-[460px] lg:col-span-8" />
        </div>
      ) : !activeClass ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Chưa có lớp học nào trong phạm vi phụ trách"
          description="Khi được phân công giảng dạy hoặc quản lý lớp học tại VBS / Đơn vị thành viên TKV, bạn có thể tạo buổi điểm danh QR động tại đây."
        />
      ) : !activeSession ? (
        <div className="vbs-card p-10 text-center">
          <div className="mx-auto mb-3.5 grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand">
            <QrCode className="h-7 w-7" />
          </div>
          <h2 className="text-[17px] font-bold text-vbs-text">
            Lớp {activeClass.code} chưa có buổi điểm danh nào
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-[13.5px] text-vbs-muted">
            Khởi tạo buổi điểm danh Tập trung (Offline) hoặc Kết hợp (Blended) đầu tiên để phát{' '}
            <strong>Mã QR Động SVG</strong> cho học viên quét trực tiếp trên điện thoại hoặc điểm danh thủ công hàng loạt.
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="vbs-btn vbs-btn-primary"
            >
              <CalendarPlus className="h-4 w-4" />
              Tạo buổi điểm danh đầu tiên
            </button>
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Cột trái (4/12): Mã QR Động SVG kích thước lớn + Đếm ngược + Làm mới QR */}
          <div className="lg:col-span-4">
            <DynamicQrPosterCard
              session={activeSession}
              classCode={activeClass.code}
              classNameTitle={activeClass.name}
              isRefreshingQr={refreshQrMutation.isPending}
              onRefreshQr={(ttl) => refreshQrMutation.mutate(ttl)}
            />
          </div>

          {/* Cột phải (8/12): Bảng danh sách học viên cập nhật điểm danh thủ công hàng loạt */}
          <section className="vbs-card overflow-hidden lg:col-span-8">
            <div className="border-b border-vbs-border p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16.5px] font-bold text-vbs-text">
                      Danh sách học viên &amp; Cập nhật điểm danh hàng loạt
                    </h2>
                    {dirtyRows.length > 0 ? (
                      <Badge variant="warning">
                        {formatNumberVN(dirtyRows.length, 0)} thay đổi chưa lưu
                      </Badge>
                    ) : (
                      <Badge variant="success">Đã đồng bộ</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12.5px] text-vbs-muted">
                    Tự động cập nhật khi học viên quét QR động hoặc chỉnh sửa thủ công từng người / hàng loạt bên dưới.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dirtyRows.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setDraftEdits({})}
                      disabled={bulkSaveMutation.isPending}
                      className="vbs-btn vbs-btn-secondary min-h-[38px] px-3 text-[12.5px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Hoàn tác
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => bulkSaveMutation.mutate()}
                    disabled={bulkSaveMutation.isPending || rosterRows.length === 0}
                    className="vbs-btn vbs-btn-primary min-h-[38px]"
                  >
                    {bulkSaveMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Lưu điểm danh (
                    {formatNumberVN(
                      dirtyRows.length > 0 ? dirtyRows.length : rosterRows.length,
                      0
                    )}
                    )
                  </button>
                </div>
              </div>

              {/* Thanh công cụ tìm kiếm tiếng Việt, lọc trạng thái & gán nhanh hàng loạt */}
              <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ALL')}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                      statusFilter === 'ALL'
                        ? 'border-brand bg-brand text-white'
                        : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40'
                    )}
                  >
                    Tất cả ({formatNumberVN(rosterRows.length, 0)})
                  </button>
                  {ATTENDANCE_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors',
                        statusFilter === st
                          ? 'border-brand bg-brand text-white'
                          : 'border-vbs-border bg-vbs-surface text-vbs-muted hover:border-brand/40'
                      )}
                    >
                      {ATTENDANCE_STATUS_LABELS_VN[st]}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleBulkSetStatus('PRESENT', false)}
                    disabled={rosterRows.length === 0}
                    className="inline-flex h-9 items-center gap-1.5 rounded-vbs-sm border border-success/35 bg-success-50 px-3 text-[12px] font-semibold text-success transition-colors hover:bg-success hover:text-white disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Tất cả Có mặt
                  </button>

                  <label className="relative block min-w-[220px] flex-1 sm:w-60">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vbs-faint" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm họ tên, mã NV, đơn vị..."
                      className="vbs-input h-9 pl-9 text-[13px]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Bảng học viên */}
            {rosterRows.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="Lớp học chưa có học viên đang theo học"
                  description="Vui lòng phê duyệt hoặc nhập danh sách học viên tại trang Quản lý lớp học trước khi ghi nhận điểm danh."
                />
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={<AlertCircle className="h-5 w-5" />}
                  title="Không tìm thấy học viên khớp bộ lọc"
                  description="Thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc trạng thái về Tất cả."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                      <th className="px-4 py-2.5">Học viên &amp; Đơn vị</th>
                      <th className="px-3 py-2.5">Hình thức ghi nhận</th>
                      <th className="px-3 py-2.5">Trạng thái điểm danh</th>
                      <th className="px-4 py-2.5">Ghi chú chuyên cần</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vbs-border bg-vbs-surface">
                    {filteredRows.map((row) => (
                      <tr
                        key={row.enrollmentId}
                        className={cn(
                          'transition-colors hover:bg-brand-50/30',
                          row.isDirty && 'bg-accent-50/35'
                        )}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">
                              {getInitialsVN(row.learnerFullName)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-bold text-vbs-text">
                                <span className="truncate">{row.learnerFullName}</span>
                                {row.isDirty ? (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full bg-accent"
                                    title="Đã sửa, chờ lưu"
                                  />
                                ) : null}
                              </div>
                              <div className="text-[11.5px] text-vbs-muted">
                                {row.learnerEmployeeCode
                                  ? `MS: ${row.learnerEmployeeCode} · `
                                  : ''}
                                {row.orgName}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <Badge
                              variant={row.checkinMethod === 'QR' ? 'brand' : 'neutral'}
                            >
                              {row.checkinMethod === 'QR' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : null}
                              {ATTENDANCE_METHOD_LABELS_VN[row.checkinMethod]}
                            </Badge>
                            {row.checkedAt ? (
                              <span className="vbs-tabular text-[11px] text-vbs-faint">
                                {formatDateTimeVN(row.checkedAt)}
                              </span>
                            ) : (
                              <span className="text-[11px] text-vbs-faint">
                                Chưa quét QR
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          <div
                            role="group"
                            aria-label={`Chọn trạng thái điểm danh cho ${row.learnerFullName}`}
                            className="flex flex-wrap items-center gap-1"
                          >
                            {ATTENDANCE_STATUSES.map((statusOption) => {
                              const active = row.status === statusOption;
                              const style = STATUS_BUTTON_STYLES[statusOption];
                              return (
                                <button
                                  key={statusOption}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateRowStatus(row, statusOption)
                                  }
                                  className={cn(
                                    'rounded-[7px] border px-2.5 py-1 text-[11.5px] font-semibold transition-all',
                                    active ? style.active : style.idle
                                  )}
                                >
                                  {ATTENDANCE_STATUS_LABELS_VN[statusOption]}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={row.note}
                            onChange={(e) => handleUpdateRowNote(row, e.target.value)}
                            placeholder="Lý do muộn / giấy phép nghỉ..."
                            maxLength={500}
                            className="vbs-input h-8 min-w-[170px] text-[12.5px]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal tạo buổi điểm danh mới */}
      <CreateAttendanceSessionModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        classCode={activeClass?.code}
        classNameTitle={activeClass?.name}
        sessionNumberHint={sessions.length + 1}
        isSubmitting={createSessionMutation.isPending}
        onSubmit={(payload) => createSessionMutation.mutate(payload)}
      />
    </div>
  );
}
