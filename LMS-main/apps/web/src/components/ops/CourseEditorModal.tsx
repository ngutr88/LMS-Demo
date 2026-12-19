'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Film,
  Layers,
  Link2,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  COURSE_STATUSES,
  COURSE_STATUS_LABELS_VN,
  DELIVERY_MODES,
  DELIVERY_MODE_LABELS_VN,
  MATERIAL_TYPE_LABELS_VN,
  type CourseChapterDto,
  type CourseDto,
  type CourseStatus,
  type CreateCourseDto,
  type DeliveryMode,
  type LessonDto,
  type MaterialDto,
  type ProgramDto,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { MaterialTypeBadge, extractOpsError } from './OpsUi';

export interface CourseEditorModalProps {
  open: boolean;
  courseId: string | null; // null = tạo mới
  defaultProgramId?: string | null;
  programs: ProgramDto[];
  allCourses: CourseDto[];
  onClose: () => void;
  onSaved: () => void;
}

interface EditableLesson {
  localId: string;
  id?: string;
  title: string;
  durationMinutes: number | null;
  isMandatory: boolean;
  materials: Array<{
    materialId: string;
    isRequired: boolean;
  }>;
}

interface EditableChapter {
  localId: string;
  id?: string;
  title: string;
  unlockSequentially: boolean;
  expanded: boolean;
  lessons: EditableLesson[];
}

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function mapChaptersToEditable(chapters: CourseChapterDto[] | undefined): EditableChapter[] {
  if (!chapters || chapters.length === 0) return [];
  return [...chapters]
    .sort((a, b) => a.chapterOrder - b.chapterOrder)
    .map((ch) => ({
      localId: ch.id || makeLocalId('ch'),
      id: ch.id,
      title: ch.title,
      unlockSequentially: ch.unlockSequentially ?? true,
      expanded: true,
      lessons: [...(ch.lessons ?? [])]
        .sort((a, b) => a.lessonOrder - b.lessonOrder)
        .map((ls: LessonDto) => ({
          localId: ls.id || makeLocalId('ls'),
          id: ls.id,
          title: ls.title,
          durationMinutes: ls.durationMinutes ?? 15,
          isMandatory: ls.isMandatory ?? true,
          materials: [...(ls.materials ?? [])]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((lm) => ({
              materialId: lm.materialId,
              isRequired: lm.isRequired ?? true,
            })),
        })),
    }));
}

export function CourseEditorModal({
  open,
  courseId,
  defaultProgramId,
  programs,
  allCourses,
  onClose,
  onSaved,
}: CourseEditorModalProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(courseId);

  const [activeTab, setActiveTab] = useState<'general' | 'curriculum'>('general');
  const [formError, setFormError] = useState<string | null>(null);

  // Course core fields
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [programId, setProgramId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [estimatedHours, setEstimatedHours] = useState<number>(8);
  const [defaultDeliveryMode, setDefaultDeliveryMode] = useState<DeliveryMode>('ONLINE');
  const [status, setStatus] = useState<CourseStatus>('DRAFT');
  const [hasCertificate, setHasCertificate] = useState(true);
  const [certValidityMonths, setCertValidityMonths] = useState<number | ''>(24);
  const [preventFastForward, setPreventFastForward] = useState(true);
  const [isMandatory, setIsMandatory] = useState(false);

  // Prerequisites (course IDs)
  const [prereqCourseIds, setPrereqCourseIds] = useState<string[]>([]);

  // Curriculum tree
  const [chapters, setChapters] = useState<EditableChapter[]>([]);

  // Load course detail when editing
  const courseDetailQuery = useQuery({
    queryKey: ['ops-course-detail', courseId],
    queryFn: () => apiClient.getCourse(courseId!),
    enabled: open && Boolean(courseId),
  });

  // Load materials library for attachment picker
  const materialsQuery = useQuery({
    queryKey: ['ops-materials-picker'],
    queryFn: () => apiClient.listMaterials({ page: 1, limit: 200 }),
    enabled: open,
  });

  const materials = useMemo(() => materialsQuery.data?.data ?? [], [materialsQuery.data?.data]);
  const materialById = useMemo(() => {
    const map = new Map<string, MaterialDto>();
    for (const m of materials) map.set(m.id, m);
    return map;
  }, [materials]);

  // Populate state on open / detail loaded
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setActiveTab('general');

    if (!courseId) {
      setCode('');
      setTitle('');
      setProgramId(defaultProgramId ?? '');
      setDescription('');
      setObjectivesText('');
      setEstimatedHours(8);
      setDefaultDeliveryMode('ONLINE');
      setStatus('DRAFT');
      setHasCertificate(true);
      setCertValidityMonths(24);
      setPreventFastForward(true);
      setIsMandatory(false);
      setPrereqCourseIds([]);
      setChapters([
        {
          localId: makeLocalId('ch'),
          title: 'Chương 1: Tổng quan & Quy chuẩn an toàn',
          unlockSequentially: true,
          expanded: true,
          lessons: [
            {
              localId: makeLocalId('ls'),
              title: 'Bài 1.1: Giới thiệu mục tiêu và yêu cầu khóa học',
              durationMinutes: 20,
              isMandatory: true,
              materials: [],
            },
          ],
        },
      ]);
      return;
    }

    const detail = courseDetailQuery.data?.data;
    if (detail) {
      setCode(detail.code);
      setTitle(detail.title);
      setProgramId(detail.programId ?? '');
      setDescription(detail.description ?? '');
      setObjectivesText((detail.objectives ?? []).join('\n'));
      setEstimatedHours(detail.estimatedHours ?? 8);
      setDefaultDeliveryMode(detail.defaultDeliveryMode ?? 'ONLINE');
      setStatus(detail.status ?? 'DRAFT');
      setHasCertificate(Boolean(detail.hasCertificate));
      setCertValidityMonths(detail.certValidityMonths ?? '');
      setPreventFastForward(Boolean(detail.preventFastForward));
      setIsMandatory(Boolean(detail.isMandatory));
      setPrereqCourseIds(
        (detail.prerequisites ?? [])
          .map((p) => p.prereqCourseId)
          .filter((id): id is string => Boolean(id))
      );
      setChapters(mapChaptersToEditable(detail.chapters));
    }
  }, [open, courseId, defaultProgramId, courseDetailQuery.data?.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedCode = code.trim();
      const trimmedTitle = title.trim();
      if (trimmedCode.length < 2) {
        throw new Error('Mã khóa học phải có ít nhất 2 ký tự.');
      }
      if (trimmedTitle.length < 2) {
        throw new Error('Tên khóa học phải có ít nhất 2 ký tự.');
      }
      if (!Number.isFinite(estimatedHours) || estimatedHours < 0.5) {
        throw new Error('Thời lượng dự kiến phải tối thiểu 0,5 giờ.');
      }

      for (let i = 0; i < chapters.length; i += 1) {
        if (chapters[i].title.trim().length < 2) {
          throw new Error(`Tên Chương ${i + 1} phải có ít nhất 2 ký tự.`);
        }
        for (let j = 0; j < chapters[i].lessons.length; j += 1) {
          if (chapters[i].lessons[j].title.trim().length < 2) {
            throw new Error(`Tên Bài ${j + 1} trong Chương ${i + 1} phải có ít nhất 2 ký tự.`);
          }
        }
      }

      const payload: CreateCourseDto = {
        code: trimmedCode,
        title: trimmedTitle,
        programId: programId || null,
        description: description.trim() || null,
        objectives: objectivesText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        estimatedHours: Number(estimatedHours),
        defaultDeliveryMode,
        hasCertificate,
        certValidityMonths:
          hasCertificate && certValidityMonths !== '' && Number(certValidityMonths) > 0
            ? Number(certValidityMonths)
            : null,
        preventFastForward,
        isMandatory,
        status,
        prerequisites: prereqCourseIds.map((id) => ({ prereqCourseId: id })),
        chapters: chapters.map((ch, cIdx) => ({
          id: ch.id,
          chapterOrder: cIdx + 1,
          title: ch.title.trim(),
          unlockSequentially: ch.unlockSequentially,
          lessons: ch.lessons.map((ls, lIdx) => ({
            id: ls.id,
            lessonOrder: lIdx + 1,
            title: ls.title.trim(),
            durationMinutes: ls.durationMinutes ?? 15,
            isMandatory: ls.isMandatory,
            materials: ls.materials.map((m, mIdx) => ({
              materialId: m.materialId,
              sortOrder: mIdx,
              isRequired: m.isRequired,
            })),
          })),
        })),
      };

      if (isEdit && courseId) {
        return apiClient.updateCourse(courseId, payload);
      }
      return apiClient.createCourse(payload);
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['ops-courses'] });
      void queryClient.invalidateQueries({ queryKey: ['ops-programs'] });
      if (courseId) {
        void queryClient.invalidateQueries({ queryKey: ['ops-course-detail', courseId] });
      }
      toast.success(
        isEdit ? 'Đã cập nhật khóa học gốc' : 'Đã tạo khóa học gốc mới',
        `"${res.data.title}" (${res.data.code}) đã được lưu cùng đề cương chương/bài học.`
      );
      onSaved();
      onClose();
    },
    onError: (err) => {
      const info = extractOpsError(err, 'Không thể lưu khóa học. Vui lòng kiểm tra lại dữ liệu.');
      setFormError(info.message);
      toast.error('Lưu khóa học thất bại', info.message);
    },
  });

  // Curriculum tree mutations (local state)
  const addChapter = () => {
    setChapters((prev) => [
      ...prev,
      {
        localId: makeLocalId('ch'),
        title: `Chương ${prev.length + 1}: `,
        unlockSequentially: true,
        expanded: true,
        lessons: [],
      },
    ]);
  };

  const removeChapter = (chLocalId: string) => {
    setChapters((prev) => prev.filter((ch) => ch.localId !== chLocalId));
  };

  const updateChapter = (chLocalId: string, patch: Partial<EditableChapter>) => {
    setChapters((prev) =>
      prev.map((ch) => (ch.localId === chLocalId ? { ...ch, ...patch } : ch))
    );
  };

  const addLesson = (chLocalId: string) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.localId !== chLocalId) return ch;
        return {
          ...ch,
          expanded: true,
          lessons: [
            ...ch.lessons,
            {
              localId: makeLocalId('ls'),
              title: `Bài ${ch.lessons.length + 1}: `,
              durationMinutes: 20,
              isMandatory: true,
              materials: [],
            },
          ],
        };
      })
    );
  };

  const updateLesson = (
    chLocalId: string,
    lsLocalId: string,
    patch: Partial<EditableLesson>
  ) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.localId !== chLocalId) return ch;
        return {
          ...ch,
          lessons: ch.lessons.map((ls) => (ls.localId === lsLocalId ? { ...ls, ...patch } : ls)),
        };
      })
    );
  };

  const removeLesson = (chLocalId: string, lsLocalId: string) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.localId !== chLocalId) return ch;
        return {
          ...ch,
          lessons: ch.lessons.filter((ls) => ls.localId !== lsLocalId),
        };
      })
    );
  };

  const attachMaterial = (chLocalId: string, lsLocalId: string, materialId: string) => {
    if (!materialId) return;
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.localId !== chLocalId) return ch;
        return {
          ...ch,
          lessons: ch.lessons.map((ls) => {
            if (ls.localId !== lsLocalId) return ls;
            if (ls.materials.some((m) => m.materialId === materialId)) return ls;
            return {
              ...ls,
              materials: [...ls.materials, { materialId, isRequired: true }],
            };
          }),
        };
      })
    );
  };

  const detachMaterial = (chLocalId: string, lsLocalId: string, materialId: string) => {
    setChapters((prev) =>
      prev.map((ch) => {
        if (ch.localId !== chLocalId) return ch;
        return {
          ...ch,
          lessons: ch.lessons.map((ls) => {
            if (ls.localId !== lsLocalId) return ls;
            return {
              ...ls,
              materials: ls.materials.filter((m) => m.materialId !== materialId),
            };
          }),
        };
      })
    );
  };

  const totalLessons = chapters.reduce((acc, ch) => acc + ch.lessons.length, 0);
  const totalMaterialsAttached = chapters.reduce(
    (acc, ch) => acc + ch.lessons.reduce((lAcc, ls) => lAcc + ls.materials.length, 0),
    0
  );

  const candidatePrereqs = useMemo(
    () => allCourses.filter((c) => c.id !== courseId),
    [allCourses, courseId]
  );

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saveMutation.isPending) onClose();
      }}
      title={isEdit ? 'Biên tập Khóa học gốc & Đề cương Chương/Bài' : 'Tạo Khóa học gốc mới'}
      description="Thiết lập thông số chứng chỉ, chế độ chống tua nhanh video, khóa học tiên quyết và cây Chương/Bài học gắn học liệu từ thư viện."
      maxWidthClassName="max-w-4xl"
      footer={
        <>
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={onClose}
            className="vbs-btn vbs-btn-secondary"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending || courseDetailQuery.isLoading}
            onClick={() => {
              setFormError(null);
              saveMutation.mutate();
            }}
            className="vbs-btn vbs-btn-primary"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isEdit ? 'Lưu cập nhật khóa học' : 'Tạo khóa học'}
          </button>
        </>
      }
    >
      {isEdit && courseDetailQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2.5 py-14 text-[13.5px] text-vbs-muted">
          <Loader2 className="h-5 w-5 animate-spin text-brand" />
          Đang tải chi tiết khóa học và đề cương bài giảng...
        </div>
      ) : (
        <div className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {/* Tabs */}
          <div className="flex items-center gap-2 border-b border-vbs-border">
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'general'
                  ? 'border-brand text-brand'
                  : 'border-transparent text-vbs-muted hover:text-vbs-text'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              Thông tin &amp; Cấu hình khóa học
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('curriculum')}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'curriculum'
                  ? 'border-brand text-brand'
                  : 'border-transparent text-vbs-muted hover:text-vbs-text'
              }`}
            >
              <Layers className="h-4 w-4" />
              Cây Chương &amp; Bài học
              <Badge variant="brand">
                {chapters.length} chương · {totalLessons} bài · {totalMaterialsAttached} học liệu
              </Badge>
            </button>
          </div>

          {activeTab === 'general' ? (
            <div className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Mã khóa học <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ví dụ: ATLD-HL-01"
                    className="vbs-input"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Tên khóa học gốc <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: An toàn lao động trong khai thác hầm lò"
                    className="vbs-input"
                  />
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Thuộc Chương trình đào tạo
                  </label>
                  <select
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                    className="vbs-input"
                  >
                    <option value="">— Chưa gắn chương trình —</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Hình thức mặc định
                  </label>
                  <select
                    value={defaultDeliveryMode}
                    onChange={(e) => setDefaultDeliveryMode(e.target.value as DeliveryMode)}
                    className="vbs-input"
                  >
                    {DELIVERY_MODES.map((m) => (
                      <option key={m} value={m}>
                        {DELIVERY_MODE_LABELS_VN[m]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Trạng thái phát hành
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CourseStatus)}
                    className="vbs-input"
                  >
                    {COURSE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {COURSE_STATUS_LABELS_VN[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Thời lượng dự kiến (giờ) <span className="text-danger">*</span>
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={estimatedHours}
                    onChange={(e) => setEstimatedHours(Number(e.target.value))}
                    className="vbs-input vbs-tabular"
                  />
                </div>

                <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={hasCertificate}
                      onChange={(e) => setHasCertificate(e.target.checked)}
                      className="h-4 w-4 accent-brand"
                    />
                    <span className="text-[12.5px] font-medium text-vbs-text">
                      <Award className="mr-1 inline h-3.5 w-3.5 text-accent" />
                      Cấp chứng chỉ hoàn thành
                    </span>
                  </label>

                  <div>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      disabled={!hasCertificate}
                      value={certValidityMonths}
                      onChange={(e) =>
                        setCertValidityMonths(e.target.value === '' ? '' : Number(e.target.value))
                      }
                      placeholder="Hiệu lực chứng chỉ (tháng, VD: 24)"
                      className="vbs-input vbs-tabular"
                    />
                  </div>
                </div>
              </div>

              {/* Chính sách học tập bắt buộc */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-brand/20 bg-brand-50/40 p-3">
                  <input
                    type="checkbox"
                    checked={preventFastForward}
                    onChange={(e) => setPreventFastForward(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-brand"
                  />
                  <div>
                    <div className="text-[13px] font-semibold text-vbs-text">
                      Bật khóa chống tua nhanh Video HLS (preventFastForward)
                    </div>
                    <div className="text-[11.5px] text-vbs-muted">
                      Bắt buộc học viên xem tuần tự tối thiểu 95% thời lượng bài giảng (chuẩn ATLĐ).
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 p-3">
                  <input
                    type="checkbox"
                    checked={isMandatory}
                    onChange={(e) => setIsMandatory(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-brand"
                  />
                  <div>
                    <div className="text-[13px] font-semibold text-vbs-text">
                      Khóa học bắt buộc theo quy định TKV
                    </div>
                    <div className="text-[11.5px] text-vbs-muted">
                      Hiển thị nhãn Bắt buộc và ưu tiên nhắc hạn hoàn thành cho học viên.
                    </div>
                  </div>
                </label>
              </div>

              {/* Khóa học tiên quyết */}
              <div className="rounded-vbs-sm border border-vbs-border bg-vbs-surface2 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold text-vbs-text">
                    <ShieldAlert className="h-4 w-4 text-accent" />
                    Khóa học tiên quyết ({prereqCourseIds.length})
                  </span>
                  <span className="text-[11.5px] text-vbs-muted">
                    Học viên phải hoàn thành trước khi ghi danh lớp của khóa này
                  </span>
                </div>

                {candidatePrereqs.length === 0 ? (
                  <p className="text-[12.5px] text-vbs-faint">
                    Chưa có khóa học khác để thiết lập điều kiện tiên quyết.
                  </p>
                ) : (
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {candidatePrereqs.map((c) => {
                      const checked = prereqCourseIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] ${
                            checked
                              ? 'border-brand/40 bg-brand-50/70 text-brand'
                              : 'border-vbs-border bg-white text-vbs-text hover:border-brand/30'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPrereqCourseIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id]
                                )
                              }
                              className="h-3.5 w-3.5 accent-brand"
                            />
                            <span className="font-mono text-[11.5px] font-semibold">{c.code}</span>
                            <span className="truncate">{c.title}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Mô tả khóa học
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tóm tắt nội dung, đối tượng đào tạo..."
                    className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12.5px] font-semibold text-vbs-text">
                    Mục tiêu đầu ra (mỗi dòng 1 mục tiêu)
                  </label>
                  <textarea
                    rows={3}
                    value={objectivesText}
                    onChange={(e) => setObjectivesText(e.target.value)}
                    placeholder={'Nắm vững quy chuẩn QCVN 01:2011/BCT\nXử lý sự cố khí mỏ hầm lò'}
                    className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-vbs-sm border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5">
                <div className="text-[12.5px] text-vbs-muted">
                  Xây dựng cây <strong className="text-vbs-text">Chương → Bài học</strong> và gắn{' '}
                  <strong className="text-vbs-text">Học liệu số</strong> từ Thư viện ({materials.length}{' '}
                  học liệu khả dụng).
                </div>
                <button
                  type="button"
                  onClick={addChapter}
                  className="vbs-btn vbs-btn-primary py-1.5 text-[12.5px]"
                >
                  <Plus className="h-4 w-4" />
                  Thêm chương mới
                </button>
              </div>

              {chapters.length === 0 ? (
                <div className="rounded-vbs border border-dashed border-vbs-borderStrong py-10 text-center text-[13px] text-vbs-muted">
                  Chưa có chương học nào. Nhấn <strong>&ldquo;Thêm chương mới&rdquo;</strong> để
                  bắt đầu biên soạn đề cương.
                </div>
              ) : (
                <div className="space-y-3">
                  {chapters.map((ch, cIdx) => (
                    <div
                      key={ch.localId}
                      className="overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface"
                    >
                      <div className="flex flex-wrap items-center gap-2 border-b border-vbs-border bg-brand-50/40 px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => updateChapter(ch.localId, { expanded: !ch.expanded })}
                          className="rounded p-1 text-brand hover:bg-brand-50"
                          aria-label={ch.expanded ? 'Thu gọn chương' : 'Mở rộng chương'}
                        >
                          {ch.expanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                        <span className="rounded bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
                          Chương {cIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={ch.title}
                          onChange={(e) => updateChapter(ch.localId, { title: e.target.value })}
                          placeholder="Nhập tên chương học..."
                          className="h-8 flex-1 min-w-[200px] rounded-lg border border-vbs-borderStrong bg-white px-2.5 text-[13px] font-semibold text-vbs-text focus:border-brand focus:outline-none"
                        />
                        <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-vbs-muted">
                          <input
                            type="checkbox"
                            checked={ch.unlockSequentially}
                            onChange={(e) =>
                              updateChapter(ch.localId, { unlockSequentially: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-brand"
                          />
                          Học tuần tự
                        </label>
                        <button
                          type="button"
                          onClick={() => addLesson(ch.localId)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-brand/30 bg-white px-2.5 text-[12px] font-semibold text-brand hover:bg-brand-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Thêm bài
                        </button>
                        <button
                          type="button"
                          onClick={() => removeChapter(ch.localId)}
                          aria-label="Xóa chương"
                          className="rounded-lg p-1.5 text-vbs-faint hover:bg-danger-50 hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {ch.expanded ? (
                        <div className="divide-y divide-vbs-border px-3.5 py-2">
                          {ch.lessons.length === 0 ? (
                            <p className="py-3 text-center text-[12.5px] text-vbs-faint">
                              Chưa có bài học trong chương này.
                            </p>
                          ) : (
                            ch.lessons.map((ls, lIdx) => (
                              <div key={ls.localId} className="space-y-2.5 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[12px] font-bold text-vbs-muted">
                                    Bài {cIdx + 1}.{lIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={ls.title}
                                    onChange={(e) =>
                                      updateLesson(ch.localId, ls.localId, {
                                        title: e.target.value,
                                      })
                                    }
                                    placeholder="Nhập tiêu đề bài giảng..."
                                    className="h-8 flex-1 min-w-[200px] rounded-lg border border-vbs-borderStrong bg-vbs-surface px-2.5 text-[13px] text-vbs-text focus:border-brand focus:outline-none"
                                  />
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={0}
                                      value={ls.durationMinutes ?? ''}
                                      onChange={(e) =>
                                        updateLesson(ch.localId, ls.localId, {
                                          durationMinutes:
                                            e.target.value === '' ? null : Number(e.target.value),
                                        })
                                      }
                                      className="h-8 w-16 rounded-lg border border-vbs-borderStrong bg-vbs-surface px-2 text-center text-[12.5px] vbs-tabular"
                                    />
                                    <span className="text-[11.5px] text-vbs-muted">phút</span>
                                  </div>
                                  <label className="flex cursor-pointer items-center gap-1 text-[12px] text-vbs-muted">
                                    <input
                                      type="checkbox"
                                      checked={ls.isMandatory}
                                      onChange={(e) =>
                                        updateLesson(ch.localId, ls.localId, {
                                          isMandatory: e.target.checked,
                                        })
                                      }
                                      className="h-3.5 w-3.5 accent-brand"
                                    />
                                    Bắt buộc
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => removeLesson(ch.localId, ls.localId)}
                                    aria-label="Xóa bài học"
                                    className="rounded-lg p-1 text-vbs-faint hover:bg-danger-50 hover:text-danger"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                {/* Học liệu gắn với bài học */}
                                <div className="ml-6 space-y-2 rounded-lg border border-vbs-border bg-vbs-surface2 p-2.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link2 className="h-3.5 w-3.5 text-brand" />
                                    <select
                                      defaultValue=""
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          attachMaterial(ch.localId, ls.localId, e.target.value);
                                          e.target.value = '';
                                        }
                                      }}
                                      className="h-8 flex-1 min-w-[220px] rounded-lg border border-vbs-borderStrong bg-white px-2.5 text-[12.5px] text-vbs-text focus:border-brand focus:outline-none"
                                    >
                                      <option value="">
                                        + Chọn học liệu từ Thư viện để gắn vào bài học...
                                      </option>
                                      {materials.map((m) => (
                                        <option key={m.id} value={m.id}>
                                          [{MATERIAL_TYPE_LABELS_VN[m.materialType]}] {m.title}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  {ls.materials.length > 0 ? (
                                    <ul className="space-y-1.5">
                                      {ls.materials.map((lm) => {
                                        const mat = materialById.get(lm.materialId);
                                        return (
                                          <li
                                            key={lm.materialId}
                                            className="flex items-center justify-between gap-2 rounded-md border border-vbs-border bg-white px-2.5 py-1.5 text-[12.5px]"
                                          >
                                            <div className="flex min-w-0 items-center gap-2">
                                              <Film className="h-3.5 w-3.5 shrink-0 text-brand" />
                                              <span className="truncate font-medium text-vbs-text">
                                                {mat?.title ?? `Học liệu #${lm.materialId.slice(0, 8)}`}
                                              </span>
                                              {mat ? (
                                                <MaterialTypeBadge type={mat.materialType} />
                                              ) : null}
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                detachMaterial(
                                                  ch.localId,
                                                  ls.localId,
                                                  lm.materialId
                                                )
                                              }
                                              className="text-[11.5px] font-semibold text-danger hover:underline"
                                            >
                                              Gỡ bỏ
                                            </button>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  ) : (
                                    <p className="text-[11.5px] text-vbs-faint">
                                      Chưa gắn học liệu nào cho bài học này.
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
