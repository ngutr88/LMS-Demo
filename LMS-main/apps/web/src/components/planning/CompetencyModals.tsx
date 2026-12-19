'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMPETENCY_GROUPS,
  COMPETENCY_GROUP_LABELS_VN,
  CreateCompetencySchema,
  type CompetencyDto,
  type CourseDto,
  type CreateCompetencyDto,
  type PositionCompetencyFrameworkDto,
  type UpsertPositionCompetenciesDto,
  type UpsertPositionCompetencyItemInputDto,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { CompetencyGroupBadge } from './planning-helpers';

/* ============================================================================
 * 1. Modal Thêm Từ điển Năng lực mới (createCompetency)
 * ========================================================================== */

export interface CreateCompetencyModalProps {
  open: boolean;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateCompetencyDto) => Promise<void> | void;
}

export function CreateCompetencyModal({
  open,
  submitting = false,
  onClose,
  onSubmit,
}: CreateCompetencyModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateCompetencyDto>({
    resolver: zodResolver(CreateCompetencySchema),
    defaultValues: {
      code: '',
      name: '',
      groupType: 'CHUYEN_MON',
      maxLevel: 5,
      description: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      code: '',
      name: '',
      groupType: 'CHUYEN_MON',
      maxLevel: 5,
      description: '',
    });
  }, [open, reset]);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Thêm năng lực vào Từ điển Năng lực VBS–TKV"
      description="Khai báo năng lực chuẩn theo 3 nhóm cốt lõi và thang cấp độ yêu cầu 1..5 để ánh xạ cho các chức danh."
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
            form="create-competency-form"
            disabled={submitting}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu năng lực mới
          </button>
        </>
      }
    >
      <form
        id="create-competency-form"
        onSubmit={handleSubmit((vals) =>
          onSubmit({
            ...vals,
            code: vals.code.trim().toUpperCase(),
            name: vals.name.trim(),
            description: vals.description?.trim() ? vals.description.trim() : null,
          })
        )}
        className="space-y-4"
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="comp-code"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Mã năng lực <span className="text-danger">*</span>
            </label>
            <input
              id="comp-code"
              type="text"
              placeholder="Ví dụ: NL-ATLD-01"
              {...register('code')}
              className="vbs-input uppercase"
            />
            {errors.code ? (
              <p className="mt-1 text-[12px] text-danger">{errors.code.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="comp-max-level"
              className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
            >
              Thang cấp độ tối đa (1–5)
            </label>
            <select
              id="comp-max-level"
              {...register('maxLevel', { valueAsNumber: true })}
              className="vbs-input"
            >
              {[3, 4, 5].map((lv) => (
                <option key={lv} value={lv}>
                  Thang {lv} cấp độ (1..{lv})
                </option>
              ))}
            </select>
            {errors.maxLevel ? (
              <p className="mt-1 text-[12px] text-danger">{errors.maxLevel.message}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor="comp-name"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Tên năng lực chuẩn <span className="text-danger">*</span>
          </label>
          <input
            id="comp-name"
            type="text"
            placeholder="Ví dụ: Vận hành an toàn thiết bị khai thác hầm lò"
            {...register('name')}
            className="vbs-input"
          />
          {errors.name ? (
            <p className="mt-1 text-[12px] text-danger">{errors.name.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="comp-group"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Phân nhóm năng lực <span className="text-danger">*</span>
          </label>
          <select id="comp-group" {...register('groupType')} className="vbs-input">
            {COMPETENCY_GROUPS.map((grp) => (
              <option key={grp} value={grp}>
                {COMPETENCY_GROUP_LABELS_VN[grp]}
              </option>
            ))}
          </select>
          {errors.groupType ? (
            <p className="mt-1 text-[12px] text-danger">{errors.groupType.message}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="comp-desc"
            className="mb-1 block text-[12.5px] font-semibold text-vbs-text"
          >
            Mô tả tiêu chí đánh giá theo cấp độ
          </label>
          <textarea
            id="comp-desc"
            rows={3}
            placeholder="Mô tả chuẩn đầu ra kiến thức, kỹ năng và thái độ cần đạt ở từng bậc năng lực..."
            {...register('description')}
            className="w-full rounded-[10px] border border-vbs-borderStrong bg-vbs-surface px-3 py-2 text-[13.5px] text-vbs-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
          {errors.description ? (
            <p className="mt-1 text-[12px] text-danger">{errors.description.message}</p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

/* ============================================================================
 * 2. Modal Gán / Cập nhật Khung năng lực & Lộ trình khóa học cho Chức danh
 *    (updatePositionCompetencies)
 * ========================================================================== */

interface EditableCompetencyRow {
  competencyId: string;
  requiredLevel: number;
  isMandatory: boolean;
  courseIds: string[];
}

export interface PositionCompetenciesModalProps {
  open: boolean;
  framework: PositionCompetencyFrameworkDto | null;
  competencies: CompetencyDto[];
  courses: CourseDto[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (positionId: string, payload: UpsertPositionCompetenciesDto) => Promise<void> | void;
}

export function PositionCompetenciesModal({
  open,
  framework,
  competencies,
  courses,
  submitting = false,
  onClose,
  onSubmit,
}: PositionCompetenciesModalProps) {
  const [rows, setRows] = useState<EditableCompetencyRow[]>([]);
  const [selectedAddCompetencyId, setSelectedAddCompetencyId] = useState<string>('');
  const [coursePickerMap, setCoursePickerMap] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string>('');

  const competencyMap = useMemo(() => {
    const map = new Map<string, CompetencyDto>();
    for (const c of competencies) {
      map.set(c.id, c);
    }
    return map;
  }, [competencies]);

  const courseMap = useMemo(() => {
    const map = new Map<string, CourseDto>();
    for (const c of courses) {
      map.set(c.id, c);
    }
    return map;
  }, [courses]);

  useEffect(() => {
    if (!open || !framework) return;
    setValidationError('');
    setCoursePickerMap({});
    const initialRows: EditableCompetencyRow[] = [...(framework.items ?? [])]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((item) => ({
        competencyId: item.competencyId,
        requiredLevel: item.requiredLevel || 3,
        isMandatory: item.isMandatory ?? true,
        courseIds: [...(item.courses ?? [])]
          .sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0))
          .map((c) => c.courseId),
      }));
    setRows(initialRows);
  }, [open, framework]);

  const availableCompetencies = useMemo(() => {
    const assigned = new Set(rows.map((r) => r.competencyId));
    return competencies.filter((c) => !assigned.has(c.id));
  }, [competencies, rows]);

  useEffect(() => {
    if (availableCompetencies.length > 0) {
      if (
        !selectedAddCompetencyId ||
        !availableCompetencies.some((c) => c.id === selectedAddCompetencyId)
      ) {
        setSelectedAddCompetencyId(availableCompetencies[0].id);
      }
    } else {
      setSelectedAddCompetencyId('');
    }
  }, [availableCompetencies, selectedAddCompetencyId]);

  const handleAddCompetencyRow = () => {
    if (!selectedAddCompetencyId) return;
    const comp = competencyMap.get(selectedAddCompetencyId);
    setRows((prev) => [
      ...prev,
      {
        competencyId: selectedAddCompetencyId,
        requiredLevel: Math.min(3, comp?.maxLevel ?? 5),
        isMandatory: comp?.groupType === 'BAT_BUOC',
        courseIds: [],
      },
    ]);
    setValidationError('');
  };

  const handleRemoveRow = (competencyId: string) => {
    setRows((prev) => prev.filter((r) => r.competencyId !== competencyId));
  };

  const handleMoveRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    setRows((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleAddCourseToRow = (competencyId: string) => {
    const picked = coursePickerMap[competencyId];
    if (!picked) return;
    setRows((prev) =>
      prev.map((row) => {
        if (row.competencyId !== competencyId) return row;
        if (row.courseIds.includes(picked)) return row;
        return { ...row, courseIds: [...row.courseIds, picked] };
      })
    );
    setCoursePickerMap((prev) => ({ ...prev, [competencyId]: '' }));
  };

  const handleRemoveCourseFromRow = (competencyId: string, courseId: string) => {
    setRows((prev) =>
      prev.map((row) =>
        row.competencyId === competencyId
          ? { ...row, courseIds: row.courseIds.filter((id) => id !== courseId) }
          : row
      )
    );
  };

  const handleSave = async () => {
    if (!framework) return;
    const items: UpsertPositionCompetencyItemInputDto[] = rows.map((row, index) => ({
      competencyId: row.competencyId,
      requiredLevel: Math.min(5, Math.max(1, row.requiredLevel)),
      isMandatory: row.isMandatory,
      sortOrder: index + 1,
      courseIds: row.courseIds,
      courses: row.courseIds.map((cId, stepIdx) => ({
        courseId: cId,
        stepOrder: stepIdx + 1,
      })),
    }));
    setValidationError('');
    await onSubmit(framework.positionId, { items });
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={
        framework
          ? `Cấu hình Khung năng lực — ${framework.positionName}`
          : 'Cấu hình Khung năng lực theo chức danh'
      }
      description={
        framework
          ? `Mã chức danh: ${framework.positionCode}${
              framework.groupName ? ` · Nhóm: ${framework.groupName}` : ''
            }. Thiết lập năng lực yêu cầu cấp 1..5 và gán lộ trình khóa học gợi ý.`
          : undefined
      }
      maxWidthClassName="max-w-4xl"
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
            type="button"
            disabled={submitting || !framework}
            onClick={() => void handleSave()}
            className="vbs-btn vbs-btn-primary"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu khung năng lực ({formatNumberVN(rows.length, 0)} năng lực)
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Thanh thêm năng lực từ Từ điển */}
        <div className="rounded-vbs border border-brand/20 bg-brand-50/50 p-3.5">
          <label
            htmlFor="add-pos-comp"
            className="mb-1.5 block text-[12.5px] font-bold text-vbs-text"
          >
            Thêm năng lực từ Từ điển Năng lực VBS–TKV vào chức danh này
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              id="add-pos-comp"
              value={selectedAddCompetencyId}
              onChange={(e) => setSelectedAddCompetencyId(e.target.value)}
              disabled={availableCompetencies.length === 0}
              className="vbs-input flex-1"
            >
              {availableCompetencies.length === 0 ? (
                <option value="">
                  -- Đã gán toàn bộ năng lực hiện có trong từ điển --
                </option>
              ) : (
                availableCompetencies.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    [{comp.code}] {comp.name} — {COMPETENCY_GROUP_LABELS_VN[comp.groupType]}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              disabled={!selectedAddCompetencyId}
              onClick={handleAddCompetencyRow}
              className="vbs-btn vbs-btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" />
              Gán vào chức danh
            </button>
          </div>
        </div>

        {validationError ? (
          <p className="rounded-lg border border-danger/25 bg-danger-50 px-3 py-2 text-[12.5px] text-danger">
            {validationError}
          </p>
        ) : null}

        {/* Danh sách năng lực đã gán */}
        {rows.length === 0 ? (
          <div className="rounded-vbs border border-dashed border-vbs-borderStrong bg-vbs-surface2 px-4 py-8 text-center text-[13px] text-vbs-muted">
            Chức danh này chưa gắn năng lực nào. Hãy chọn năng lực ở thanh phía trên và bấm{' '}
            <strong>Gán vào chức danh</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row, idx) => {
              const compInfo = competencyMap.get(row.competencyId);
              const existingItem = framework?.items.find(
                (i) => i.competencyId === row.competencyId
              );
              const code = compInfo?.code ?? existingItem?.competencyCode ?? row.competencyId;
              const name = compInfo?.name ?? existingItem?.competencyName ?? 'Năng lực';
              const groupType = compInfo?.groupType ?? existingItem?.groupType ?? 'CHUYEN_MON';
              const maxLevel = compInfo?.maxLevel ?? existingItem?.maxLevel ?? 5;

              const unassignedCourses = courses.filter((c) => !row.courseIds.includes(c.id));

              return (
                <div
                  key={row.competencyId}
                  className="rounded-vbs border border-vbs-border bg-vbs-surface p-3.5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-grid h-6 w-6 place-items-center rounded-md bg-brand-50 text-[12px] font-bold text-brand">
                          {idx + 1}
                        </span>
                        <span className="font-mono text-[12px] font-semibold text-brand">
                          {code}
                        </span>
                        <strong className="text-[14px] text-vbs-text">{name}</strong>
                        <CompetencyGroupBadge group={groupType} />
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveRow(idx, -1)}
                        title="Đưa lên trước"
                        aria-label="Đưa năng lực lên trước"
                        className="rounded-md border border-vbs-border p-1.5 text-vbs-muted hover:border-brand hover:text-brand disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === rows.length - 1}
                        onClick={() => handleMoveRow(idx, 1)}
                        title="Đưa xuống sau"
                        aria-label="Đưa năng lực xuống sau"
                        className="rounded-md border border-vbs-border p-1.5 text-vbs-muted hover:border-brand hover:text-brand disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.competencyId)}
                        title="Gỡ năng lực khỏi chức danh"
                        aria-label="Gỡ năng lực khỏi chức danh"
                        className="rounded-md border border-danger/25 bg-danger-50 p-1.5 text-danger hover:bg-danger hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Cấu hình cấp độ yêu cầu & tính bắt buộc */}
                  <div className="mt-3 grid gap-3 border-t border-vbs-border pt-3 sm:grid-cols-12 sm:items-center">
                    <div className="sm:col-span-4">
                      <label className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Cấp độ năng lực yêu cầu (1..{maxLevel})
                      </label>
                      <select
                        value={row.requiredLevel}
                        onChange={(e) => {
                          const nextLv = Number(e.target.value);
                          setRows((prev) =>
                            prev.map((r) =>
                              r.competencyId === row.competencyId
                                ? { ...r, requiredLevel: nextLv }
                                : r
                            )
                          );
                        }}
                        className="vbs-input h-9 text-[13px]"
                      >
                        {Array.from({ length: maxLevel }).map((_, lvIdx) => {
                          const lv = lvIdx + 1;
                          return (
                            <option key={lv} value={lv}>
                              Cấp {lv}/{maxLevel} —{' '}
                              {lv === 1
                                ? 'Nhận biết cơ bản'
                                : lv === 2
                                  ? 'Thực hành có hướng dẫn'
                                  : lv === 3
                                    ? 'Thực hiện độc lập chuẩn mực'
                                    : lv === 4
                                      ? 'Thành thạo & hướng dẫn người khác'
                                      : 'Chuyên gia dẫn dắt toàn Tập đoàn'}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-vbs-text">
                        <input
                          type="checkbox"
                          checked={row.isMandatory}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setRows((prev) =>
                              prev.map((r) =>
                                r.competencyId === row.competencyId
                                  ? { ...r, isMandatory: checked }
                                  : r
                              )
                            );
                          }}
                          className="h-4 w-4 rounded border-vbs-borderStrong accent-brand"
                        />
                        <span>Năng lực bắt buộc đạt</span>
                      </label>
                    </div>

                    {/* Chọn gắn khóa học */}
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[11.5px] font-semibold text-vbs-muted">
                        Gán khóa học vào lộ trình bồi dưỡng
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={coursePickerMap[row.competencyId] ?? ''}
                          onChange={(e) =>
                            setCoursePickerMap((prev) => ({
                              ...prev,
                              [row.competencyId]: e.target.value,
                            }))
                          }
                          className="vbs-input h-9 flex-1 text-[12.5px]"
                        >
                          <option value="">-- Chọn khóa học gốc --</option>
                          {unassignedCourses.map((course) => (
                            <option key={course.id} value={course.id}>
                              [{course.code}] {course.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!coursePickerMap[row.competencyId]}
                          onClick={() => handleAddCourseToRow(row.competencyId)}
                          className="vbs-btn vbs-btn-secondary h-9 min-h-0 px-3 py-1 text-[12px]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Gán
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Danh sách khóa học đã gán theo thứ tự bước */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-vbs-faint">
                      <BookOpen className="h-3.5 w-3.5" />
                      Lộ trình khóa học ({row.courseIds.length}):
                    </span>
                    {row.courseIds.length === 0 ? (
                      <span className="text-[12px] italic text-vbs-faint">
                        Chưa gán khóa học gợi ý
                      </span>
                    ) : (
                      row.courseIds.map((cId, stepIdx) => {
                        const cInfo = courseMap.get(cId);
                        const existingCourse = existingItem?.courses.find(
                          (c) => c.courseId === cId
                        );
                        const label =
                          cInfo?.title ??
                          existingCourse?.courseTitle ??
                          existingCourse?.courseCode ??
                          cId;
                        const codeTag = cInfo?.code ?? existingCourse?.courseCode;
                        return (
                          <Badge key={cId} variant="brand" className="py-1 pr-1.5">
                            <span>
                              Bước {stepIdx + 1}: {codeTag ? `[${codeTag}] ` : ''}
                              {label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCourseFromRow(row.competencyId, cId)}
                              aria-label={`Gỡ khóa học ${label}`}
                              className="ml-1 rounded-full p-0.5 hover:bg-brand/15"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
