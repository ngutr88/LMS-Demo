'use client';

import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarClock,
  Loader2,
  Save,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import {
  DEFAULT_EXAM_DURATION_MINUTES,
  DEFAULT_EXAM_MAX_ATTEMPTS,
  DEFAULT_EXAM_MAX_VIOLATIONS,
  DEFAULT_EXAM_PASSING_SCORE_PCT,
  DEFAULT_EXAM_PROCTORING_MODE,
  EXAM_SESSION_STATUS_LABELS_VN,
  EXAM_SESSION_STATUSES,
  type ClassDto,
  type CreateExamSessionDto,
  type ExamPaperDto,
  type ExamProctoringMode,
  type ExamSessionDto,
  type ExamSessionStatus,
  type UpdateExamSessionDto,
} from '@lms/shared-types';
import { apiClient } from '@lms/api-client';
import { formatNumberVN } from '@lms/design-tokens';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/stores/toast-store';
import { extractOpsError } from '@/components/ops/OpsUi';
import { cn } from '@/lib/cn';
import {
  createDefaultSessionWindow,
  fromDatetimeLocalToIso,
  toDatetimeLocalValue,
} from './exam-ops-helpers';

export interface ExamSessionFormModalProps {
  open: boolean;
  onClose: () => void;
  session?: ExamSessionDto | null;
  classes: ClassDto[];
  papers: ExamPaperDto[];
  onSaved: (saved: ExamSessionDto) => void;
}

export function ExamSessionFormModal({
  open,
  onClose,
  session,
  classes,
  papers,
  onSaved,
}: ExamSessionFormModalProps) {
  const isEdit = Boolean(session?.id);

  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [paperId, setPaperId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(String(DEFAULT_EXAM_DURATION_MINUTES));
  const [passingScorePct, setPassingScorePct] = useState(String(DEFAULT_EXAM_PASSING_SCORE_PCT));
  const [maxAttempts, setMaxAttempts] = useState(String(DEFAULT_EXAM_MAX_ATTEMPTS));
  const [proctoringMode, setProctoringMode] = useState<ExamProctoringMode>(
    DEFAULT_EXAM_PROCTORING_MODE
  );
  const [maxViolations, setMaxViolations] = useState(String(DEFAULT_EXAM_MAX_VIOLATIONS));
  const [allowReviewAnswers, setAllowReviewAnswers] = useState(false);
  const [status, setStatus] = useState<ExamSessionStatus>('SCHEDULED');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (!session) {
      const windowRange = createDefaultSessionWindow();
      setTitle('Ca thi sát hạch cuối khóa');
      setClassId(classes[0]?.id ?? '');
      setPaperId(papers[0]?.id ?? '');
      setStartsAt(windowRange.startsAt);
      setEndsAt(windowRange.endsAt);
      setDurationMinutes(String(DEFAULT_EXAM_DURATION_MINUTES));
      setPassingScorePct(String(DEFAULT_EXAM_PASSING_SCORE_PCT));
      setMaxAttempts(String(DEFAULT_EXAM_MAX_ATTEMPTS));
      setProctoringMode(DEFAULT_EXAM_PROCTORING_MODE);
      setMaxViolations(String(DEFAULT_EXAM_MAX_VIOLATIONS));
      setAllowReviewAnswers(false);
      setStatus('SCHEDULED');
      return;
    }

    setTitle(session.title ?? 'Ca thi cuối khóa');
    setClassId(session.classId);
    setPaperId(session.paperId);
    setStartsAt(toDatetimeLocalValue(session.startsAt));
    setEndsAt(toDatetimeLocalValue(session.endsAt));
    setDurationMinutes(String(session.durationMinutes ?? DEFAULT_EXAM_DURATION_MINUTES));
    setPassingScorePct(String(session.passingScorePct ?? DEFAULT_EXAM_PASSING_SCORE_PCT));
    setMaxAttempts(String(session.maxAttempts ?? DEFAULT_EXAM_MAX_ATTEMPTS));
    setProctoringMode(session.proctoringMode ?? DEFAULT_EXAM_PROCTORING_MODE);
    setMaxViolations(String(session.maxViolations ?? DEFAULT_EXAM_MAX_VIOLATIONS));
    setAllowReviewAnswers(Boolean(session.allowReviewAnswers));
    setStatus(session.status ?? 'SCHEDULED');
  }, [open, session, classes, papers]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedTitle = title.trim();
      const trimmedClassId = classId.trim();
      const trimmedPaperId = paperId.trim();

      if (!trimmedTitle) {
        setValidationError('Vui lòng nhập tên ca thi.');
        throw new Error('__CLIENT_VALIDATION__');
      }
      if (!isEdit && !trimmedClassId) {
        setValidationError('Vui lòng chọn lớp học tổ chức ca thi.');
        throw new Error('__CLIENT_VALIDATION__');
      }
      if (!trimmedPaperId) {
        setValidationError('Vui lòng chọn mã đề khảo thí.');
        throw new Error('__CLIENT_VALIDATION__');
      }
      if (!startsAt || !endsAt) {
        setValidationError('Vui lòng chọn đầy đủ thời điểm bắt đầu và kết thúc ca thi.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const isoStarts = fromDatetimeLocalToIso(startsAt);
      const isoEnds = fromDatetimeLocalToIso(endsAt);
      if (Date.parse(isoEnds) <= Date.parse(isoStarts)) {
        setValidationError('Thời điểm kết thúc ca thi phải sau thời điểm bắt đầu.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const dur = Math.floor(Number(durationMinutes));
      if (!Number.isFinite(dur) || dur < 1 || dur > 300) {
        setValidationError('Thời lượng làm bài phải từ 1 đến 300 phút.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const passPct = Number(passingScorePct);
      if (!Number.isFinite(passPct) || passPct < 0 || passPct > 100) {
        setValidationError('Ngưỡng điểm đạt phải nằm trong khoảng 0% đến 100%.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const attempts = Math.floor(Number(maxAttempts));
      if (!Number.isFinite(attempts) || attempts < 1 || attempts > 10) {
        setValidationError('Số lượt làm bài tối đa phải từ 1 đến 10 lượt.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      const violations = Math.floor(Number(maxViolations));
      if (!Number.isFinite(violations) || violations < 1 || violations > 20) {
        setValidationError('Ngưỡng vi phạm đình chỉ phải từ 1 đến 20 lần.');
        throw new Error('__CLIENT_VALIDATION__');
      }

      if (isEdit && session) {
        const updatePayload: UpdateExamSessionDto = {
          title: trimmedTitle,
          paperId: trimmedPaperId,
          startsAt: isoStarts,
          endsAt: isoEnds,
          durationMinutes: dur,
          passingScorePct: passPct,
          maxAttempts: attempts,
          proctoringMode,
          maxViolations: violations,
          allowReviewAnswers,
          status,
        };
        const res = await apiClient.updateExamSession(session.id, updatePayload);
        return res.data;
      }

      const createPayload: CreateExamSessionDto = {
        title: trimmedTitle,
        classId: trimmedClassId,
        paperId: trimmedPaperId,
        startsAt: isoStarts,
        endsAt: isoEnds,
        durationMinutes: dur,
        passingScorePct: passPct,
        maxAttempts: attempts,
        proctoringMode,
        maxViolations: violations,
        allowReviewAnswers,
      };
      const res = await apiClient.createExamSession(createPayload);
      return res.data;
    },
    onSuccess: (saved) => {
      toast.success(
        isEdit ? 'Đã cập nhật cấu hình ca thi' : 'Đã lập ca thi mới thành công',
        saved.title ?? saved.id
      );
      onSaved(saved);
      onClose();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === '__CLIENT_VALIDATION__') return;
      toast.error(
        isEdit ? 'Không thể cập nhật ca thi' : 'Không thể lập ca thi',
        extractOpsError(err).message
      );
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
      title={isEdit ? 'Cập nhật Ca thi khảo thí' : 'Lập Ca thi trực tuyến mới'}
      description="Thiết lập khung thời gian mở phòng thi, thời lượng làm bài, ngưỡng điểm đạt và chế độ giám sát Browser Guard."
      footer={
        <>
          <button
            type="button"
            className="vbs-btn vbs-btn-secondary"
            onClick={onClose}
            disabled={saveMutation.isPending}
          >
            Hủy
          </button>
          <button
            type="button"
            className="vbs-btn vbs-btn-primary"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isEdit ? (
              <Save className="h-4 w-4" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
            {isEdit ? 'Lưu cập nhật ca thi' : 'Lập ca thi'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {validationError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-vbs-sm border border-danger/30 bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        ) : null}

        {/* Tên ca thi & Trạng thái (khi sửa) */}
        <div className={cn('grid gap-3.5', isEdit ? 'sm:grid-cols-12' : '')}>
          <label className={cn('block', isEdit ? 'sm:col-span-8' : '')}>
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Tên ca thi <span className="text-danger">*</span>
            </span>
            <input
              className="vbs-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setValidationError(null);
              }}
              placeholder="VD: Ca thi sát hạch ATLĐ mỏ hầm lò — Đợt 1"
            />
          </label>

          {isEdit ? (
            <label className="block sm:col-span-4">
              <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
                Trạng thái ca thi
              </span>
              <select
                className="vbs-input"
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamSessionStatus)}
              >
                {EXAM_SESSION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {EXAM_SESSION_STATUS_LABELS_VN[st]}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {/* Chọn Lớp học & Mã đề */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Lớp học dự thi <span className="text-danger">*</span>
            </span>
            {classes.length > 0 ? (
              <select
                className="vbs-input"
                value={classId}
                disabled={isEdit}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setValidationError(null);
                }}
              >
                <option value="">-- Chọn lớp học --</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.code} — {cls.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="vbs-input"
                value={classId}
                disabled={isEdit}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setValidationError(null);
                }}
                placeholder="Nhập mã định danh (UUID) lớp học"
              />
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Mã đề khảo thí <span className="text-danger">*</span>
            </span>
            {papers.length > 0 ? (
              <select
                className="vbs-input"
                value={paperId}
                onChange={(e) => {
                  setPaperId(e.target.value);
                  setValidationError(null);
                }}
              >
                <option value="">-- Chọn mã đề --</option>
                {papers.map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.code}
                    {paper.title ? ` — ${paper.title}` : ''} (
                    {formatNumberVN(paper.questionIds?.length ?? 0, 0)} câu)
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="vbs-input"
                value={paperId}
                onChange={(e) => {
                  setPaperId(e.target.value);
                  setValidationError(null);
                }}
                placeholder="Nhập mã định danh (UUID) mã đề"
              />
            )}
          </label>
        </div>

        {/* Khung thời gian mở - đóng phòng thi */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Thời điểm mở ca thi <span className="text-danger">*</span>
            </span>
            <input
              type="datetime-local"
              className="vbs-input vbs-tabular"
              value={startsAt}
              onChange={(e) => {
                setStartsAt(e.target.value);
                setValidationError(null);
              }}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Thời điểm đóng ca thi <span className="text-danger">*</span>
            </span>
            <input
              type="datetime-local"
              className="vbs-input vbs-tabular"
              value={endsAt}
              onChange={(e) => {
                setEndsAt(e.target.value);
                setValidationError(null);
              }}
            />
          </label>
        </div>

        {/* Thời lượng, Điểm đạt, Số lượt làm bài */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Thời lượng làm bài (phút)
            </span>
            <input
              type="number"
              min="1"
              max="300"
              className="vbs-input vbs-tabular"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Ngưỡng điểm đạt (%)
            </span>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              className="vbs-input vbs-tabular"
              value={passingScorePct}
              onChange={(e) => setPassingScorePct(e.target.value)}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-semibold text-vbs-text">
              Số lượt thi tối đa
            </span>
            <input
              type="number"
              min="1"
              max="10"
              className="vbs-input vbs-tabular"
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(e.target.value)}
            />
          </label>
        </div>

        {/* Chế độ giám sát thi Proctoring Mode */}
        <div className="rounded-vbs border border-vbs-border bg-vbs-surface2 p-4">
          <span className="mb-2 block text-[13px] font-bold text-vbs-text">
            Chế độ giám sát quy chế phòng thi (Proctoring)
          </span>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setProctoringMode('BROWSER_GUARD')}
              className={cn(
                'flex items-start gap-2.5 rounded-[10px] border p-3 text-left transition-colors',
                proctoringMode === 'BROWSER_GUARD'
                  ? 'border-brand bg-brand-50/70 shadow-sm'
                  : 'border-vbs-border bg-vbs-surface hover:border-brand/40'
              )}
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <div>
                <div className="text-[13px] font-bold text-vbs-text">
                  Browser Guard (Khuyên dùng)
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug text-vbs-muted">
                  Theo dõi chuyển tab, rời cửa sổ phòng thi; tự động cảnh báo và đình chỉ khi chạm ngưỡng.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setProctoringMode('NONE')}
              className={cn(
                'flex items-start gap-2.5 rounded-[10px] border p-3 text-left transition-colors',
                proctoringMode === 'NONE'
                  ? 'border-brand bg-brand-50/70 shadow-sm'
                  : 'border-vbs-border bg-vbs-surface hover:border-brand/40'
              )}
            >
              <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-vbs-muted" />
              <div>
                <div className="text-[13px] font-bold text-vbs-text">
                  Không giám sát trình duyệt
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug text-vbs-muted">
                  Dùng cho bài kiểm tra ôn tập mở tài liệu, không khóa lỗi chuyển cửa sổ.
                </p>
              </div>
            </button>
          </div>

          {proctoringMode === 'BROWSER_GUARD' ? (
            <div className="mt-3 flex flex-col gap-2 rounded-lg border border-vbs-border bg-vbs-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-[12.5px] font-semibold text-vbs-text">
                  Ngưỡng số lần vi phạm tự động đình chỉ thi
                </span>
                <p className="text-[11.5px] text-vbs-muted">
                  Mặc định 3 lần vi phạm (cảnh báo ở lần 1 &amp; 2, đình chỉ ở lần thứ 3 theo quy chế P0.4).
                </p>
              </div>
              <input
                type="number"
                min="1"
                max="20"
                className="vbs-input vbs-tabular h-9 w-24"
                value={maxViolations}
                onChange={(e) => setMaxViolations(e.target.value)}
                aria-label="Ngưỡng vi phạm tối đa"
              />
            </div>
          ) : null}
        </div>

        {/* Quyền xem lại đáp án sau khi nộp */}
        <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-vbs-border bg-vbs-surface2 px-3.5 py-2.5 text-[13px] text-vbs-text">
          <input
            type="checkbox"
            checked={allowReviewAnswers}
            onChange={(e) => setAllowReviewAnswers(e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          <div>
            <span className="font-semibold">
              Cho phép thí sinh xem lại đáp án chi tiết và lời giải sau khi nộp bài
            </span>
            <p className="text-[11.5px] text-vbs-muted">
              Khi tắt, trang kết quả chỉ hiển thị tổng điểm và trạng thái Đạt / Chưa đạt để bảo mật đề cho các ca thi kế tiếp.
            </p>
          </div>
        </label>
      </div>
    </Modal>
  );
}
