'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertOctagon, AlertTriangle, ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  DEFAULT_EXAM_MAX_VIOLATIONS,
  EXAM_VIOLATION_TYPE_LABELS_VN,
  type ExamAttemptStatus,
  type ExamProctoringMode,
  type ExamViolationType,
  type RecordExamViolationResponseDto,
} from '@lms/shared-types';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/cn';
import { createProctoringSocket, type AttemptSuspendedPayload } from '@/lib/proctoring-socket';

/** Ngưỡng chống bắn trùng sự kiện chuyển tab & blur cửa sổ liên tiếp: 2.000ms (2 giây) */
const VIOLATION_DEBOUNCE_MS = 2000;

export interface BrowserGuardMonitorProps {
  attemptId: string;
  proctoringMode: ExamProctoringMode;
  initialViolationCount?: number;
  maxViolations?: number;
  /** Khi bài thi đang nộp hoặc đã kết thúc thì ngừng bắt sự kiện */
  active: boolean;
  isSuspended: boolean;
  onViolationUpdated: (state: {
    violationCount: number;
    maxViolations: number;
    suspended: boolean;
    status?: ExamAttemptStatus;
    lastViolationType?: ExamViolationType;
  }) => void;
  /** Nhận `attempt:suspended` tức thời qua WebSocket /ws/proctoring (tự động ngưỡng hoặc giám thị bấm) */
  onRealtimeSuspended?: (payload: AttemptSuspendedPayload) => void;
}

export function BrowserGuardMonitor({
  attemptId,
  proctoringMode,
  initialViolationCount = 0,
  maxViolations = DEFAULT_EXAM_MAX_VIOLATIONS,
  active,
  isSuspended,
  onViolationUpdated,
  onRealtimeSuspended,
}: BrowserGuardMonitorProps) {
  const effectiveMax = maxViolations > 0 ? maxViolations : DEFAULT_EXAM_MAX_VIOLATIONS;
  const [violationCount, setViolationCount] = useState<number>(initialViolationCount);
  const [warningModalState, setWarningModalState] = useState<{
    open: boolean;
    violationType: ExamViolationType;
    count: number;
    max: number;
  } | null>(null);

  const lastFiredAtRef = useRef<number>(0);
  const countRef = useRef<number>(initialViolationCount);
  const onViolationUpdatedRef = useRef(onViolationUpdated);
  onViolationUpdatedRef.current = onViolationUpdated;
  const onRealtimeSuspendedRef = useRef(onRealtimeSuspended);
  onRealtimeSuspendedRef.current = onRealtimeSuspended;

  // Kênh WebSocket: khóa màn hình ngay khi máy chủ đình chỉ lượt thi (kể cả giám thị đình chỉ thủ công
  // khi thí sinh không phát sinh thao tác nào). Mất kết nối thì tự thử lại; REST vẫn trả 423 dự phòng.
  useEffect(() => {
    if (!attemptId || !active || isSuspended) return;
    const socket = createProctoringSocket();
    const off = socket.on('attempt:suspended', (payload) => {
      if (payload.attemptId !== attemptId) return;
      const nextMax = payload.maxViolations || effectiveMax;
      countRef.current = payload.violationCount;
      setViolationCount(payload.violationCount);
      setWarningModalState(null);
      onViolationUpdatedRef.current({
        violationCount: payload.violationCount,
        maxViolations: nextMax,
        suspended: true,
        status: 'SUSPENDED',
        lastViolationType: payload.lastViolationType ?? undefined,
      });
      onRealtimeSuspendedRef.current?.(payload);
    });
    socket.joinAttempt(attemptId);
    socket.connect();
    return () => {
      off();
      socket.disconnect();
    };
  }, [attemptId, active, isSuspended, effectiveMax]);

  useEffect(() => {
    setViolationCount(initialViolationCount);
    countRef.current = initialViolationCount;
  }, [initialViolationCount, attemptId]);

  const recordViolation = useCallback(
    async (violationType: ExamViolationType, details: string) => {
      if (!attemptId || proctoringMode !== 'BROWSER_GUARD' || !active || isSuspended) {
        return;
      }

      const now = Date.now();
      if (now - lastFiredAtRef.current < VIOLATION_DEBOUNCE_MS) {
        return;
      }
      lastFiredAtRef.current = now;

      try {
        const res = await apiClient.recordExamViolation(attemptId, {
          violationType,
          details,
          clientTimestamp: new Date(now).toISOString(),
        });
        const data: RecordExamViolationResponseDto = res.data;
        const nextCount = data.violationCount;
        const nextMax = data.maxViolations || effectiveMax;
        const nextSuspended =
          Boolean(data.suspended) || data.status === 'SUSPENDED' || nextCount >= nextMax;

        countRef.current = nextCount;
        setViolationCount(nextCount);

        onViolationUpdatedRef.current({
          violationCount: nextCount,
          maxViolations: nextMax,
          suspended: nextSuspended,
          status: nextSuspended ? 'SUSPENDED' : data.status,
          lastViolationType: violationType,
        });

        if (nextSuspended) {
          setWarningModalState(null);
        } else {
          setWarningModalState({
            open: true,
            violationType,
            count: nextCount,
            max: nextMax,
          });
        }
      } catch (err) {
        if (isLmsApiError(err) && err.code === 'EXAM_ATTEMPT_SUSPENDED') {
          countRef.current = effectiveMax;
          setViolationCount(effectiveMax);
          setWarningModalState(null);
          onViolationUpdatedRef.current({
            violationCount: effectiveMax,
            maxViolations: effectiveMax,
            suspended: true,
            status: 'SUSPENDED',
            lastViolationType: violationType,
          });
          return;
        }

        // Trường hợp mất mạng tạm thời: vẫn cộng cảnh báo cục bộ và khóa nếu chạm ngưỡng ATTT
        const fallbackCount = countRef.current + 1;
        const fallbackSuspended = fallbackCount >= effectiveMax;
        countRef.current = fallbackCount;
        setViolationCount(fallbackCount);

        onViolationUpdatedRef.current({
          violationCount: fallbackCount,
          maxViolations: effectiveMax,
          suspended: fallbackSuspended,
          status: fallbackSuspended ? 'SUSPENDED' : 'IN_PROGRESS',
          lastViolationType: violationType,
        });

        if (fallbackSuspended) {
          setWarningModalState(null);
        } else {
          setWarningModalState({
            open: true,
            violationType,
            count: fallbackCount,
            max: effectiveMax,
          });
        }
      }
    },
    [attemptId, proctoringMode, active, isSuspended, effectiveMax]
  );

  useEffect(() => {
    if (proctoringMode !== 'BROWSER_GUARD' || !active || isSuspended || !attemptId) {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void recordViolation(
          'TAB_SWITCH',
          'Thí sinh chuyển sang tab khác hoặc thu nhỏ trình duyệt trong giờ làm bài.'
        );
      }
    };

    const handleWindowBlur = () => {
      // Nếu tab đã ẩn thì sự kiện visibilitychange đã xử lý với mã TAB_SWITCH
      if (document.visibilityState === 'hidden') {
        return;
      }
      void recordViolation(
        'WINDOW_BLUR',
        'Cửa sổ phòng thi mất tiêu điểm (chuyển sang ứng dụng khác ngoài trình duyệt).'
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [proctoringMode, active, isSuspended, attemptId, recordViolation]);

  if (proctoringMode !== 'BROWSER_GUARD') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-vbs-border bg-vbs-surface2 px-2.5 py-1 text-[11.5px] font-semibold text-vbs-muted">
        <ShieldCheck className="h-3.5 w-3.5 text-vbs-muted" />
        Chế độ tự luyện (Không khóa trình duyệt)
      </span>
    );
  }

  const remainingWarnings = Math.max(0, effectiveMax - violationCount);

  return (
    <>
      {/* Huy hiệu giám sát Browser Guard trên thanh trạng thái phòng thi */}
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold',
          violationCount === 0
            ? 'border-brand/20 bg-brand-50 text-brand'
            : violationCount >= effectiveMax - 1
              ? 'border-danger/35 bg-danger-50 text-danger'
              : 'border-warning/40 bg-warning-50 text-[#9A6310]'
        )}
        title="Hệ thống Browser Guard đang giám sát chuyển tab và rời cửa sổ phòng thi"
      >
        {violationCount === 0 ? (
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>
          Browser Guard:{' '}
          <strong className="vbs-tabular">
            {violationCount}/{effectiveMax}
          </strong>{' '}
          vi phạm
        </span>
      </div>

      {/* Modal Cảnh báo Vi phạm Quy chế Khảo thí */}
      <Modal
        open={Boolean(warningModalState?.open) && !isSuspended}
        onClose={() => setWarningModalState(null)}
        title={`Cảnh báo vi phạm quy chế phòng thi (${warningModalState?.count ?? violationCount}/${warningModalState?.max ?? effectiveMax})`}
        description="Hệ thống Giám sát Khảo thí Trực tuyến VBS (Browser Guard) vừa ghi nhận hành vi rời khỏi màn hình làm bài."
        maxWidthClassName="max-w-md"
        footer={
          <button
            type="button"
            onClick={() => setWarningModalState(null)}
            className="vbs-btn vbs-btn-primary w-full justify-center"
          >
            Tôi đã hiểu và quay lại làm bài nghiêm túc
          </button>
        }
      >
        {warningModalState ? (
          <div className="space-y-3.5">
            <div className="flex items-start gap-3 rounded-[11px] border border-warning/40 bg-warning-50 p-3.5 text-[13px] text-[#8E5B0B]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div className="space-y-1">
                <div className="font-bold">
                  Hành vi phát hiện: {EXAM_VIOLATION_TYPE_LABELS_VN[warningModalState.violationType]}
                </div>
                <p>
                  Mọi sự kiện chuyển tab hoặc rời cửa sổ trình duyệt đều được lưu tự động vào Nhật ký
                  giám sát ca thi của Hội đồng khảo thí Trường VBS.
                </p>
              </div>
            </div>

            <div className="rounded-[10px] border border-vbs-border bg-vbs-surface2 px-4 py-3 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-vbs-muted">Số lần cảnh báo đã ghi nhận:</span>
                <strong className="vbs-tabular text-danger">
                  {warningModalState.count} / {warningModalState.max} lần
                </strong>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-vbs-muted">Số lần còn lại trước khi đình chỉ:</span>
                <strong className="vbs-tabular text-vbs-text">
                  {Math.max(0, warningModalState.max - warningModalState.count)} lần
                </strong>
              </div>
            </div>

            <p className="text-[12.5px] leading-relaxed text-vbs-muted">
              Lưu ý: Khi chạm ngưỡng{' '}
              <strong className="text-danger">{warningModalState.max} lần vi phạm</strong>, hệ thống
              sẽ tự động khóa bài làm và chuyển trạng thái sang{' '}
              <strong className="text-danger">Đình chỉ thi</strong> theo quy chế khảo thí.
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

/**
 * Màn hình khóa cứng giao diện khi lượt thi chạm ngưỡng vi phạm hoặc bị Giám thị đình chỉ (`SUSPENDED`).
 */
export function ExamSuspendedLockScreen({
  sessionTitle,
  violationCount,
  maxViolations = DEFAULT_EXAM_MAX_VIOLATIONS,
  lastViolationType,
  attemptId,
}: {
  sessionTitle?: string;
  violationCount: number;
  maxViolations?: number;
  lastViolationType?: ExamViolationType | null;
  attemptId?: string;
}) {
  return (
    <section
      role="alert"
      aria-live="assertive"
      className="vbs-card mx-auto my-6 max-w-2xl border-danger/35 p-6 text-center sm:p-8"
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-danger-50 text-danger">
        <AlertOctagon className="h-8 w-8" />
      </div>

      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger-50 px-3 py-1 text-[12px] font-bold text-danger">
        TRẠNG THÁI: ĐÌNH CHỈ THI (SUSPENDED)
      </span>

      <h1 className="mt-3 text-[21px] font-bold text-vbs-text">
        Bài thi của bạn đã bị khóa và đình chỉ theo quy chế
      </h1>

      {sessionTitle ? (
        <p className="mt-1 text-[13.5px] font-semibold text-brand">{sessionTitle}</p>
      ) : null}

      <p className="mx-auto mt-3 max-w-xl text-[13.5px] leading-relaxed text-vbs-muted">
        Bạn không thể tiếp tục chọn đáp án hoặc nộp bài. Vui lòng liên hệ giám thị và cung cấp
        mã lượt thi để kiểm tra lý do đình chỉ.
      </p>

      <div className="mx-auto mt-5 max-w-md space-y-2 rounded-[11px] border border-danger/25 bg-danger-50/55 px-4 py-3.5 text-left text-[13px]">
        <div className="flex items-center justify-between">
          <span className="text-vbs-muted">Số lần vi phạm ghi nhận:</span>
          <strong className="vbs-tabular text-danger">
            {violationCount} / {maxViolations} lần
          </strong>
        </div>
        {lastViolationType ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-vbs-muted">Vi phạm gần nhất:</span>
            <strong className="text-vbs-text">
              {EXAM_VIOLATION_TYPE_LABELS_VN[lastViolationType]}
            </strong>
          </div>
        ) : null}
        {attemptId ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-vbs-muted">Mã lượt thi:</span>
            <code className="rounded bg-white px-2 py-0.5 text-[11.5px] text-vbs-text">
              {attemptId}
            </code>
          </div>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link href="/learner/exams" className="vbs-btn vbs-btn-primary">
          <ArrowLeft className="h-4 w-4" />
          Quay về Danh sách Ca thi
        </Link>
        <Link href="/learner/schedule" className="vbs-btn vbs-btn-secondary">
          Xem Lịch học &amp; thi
        </Link>
      </div>
    </section>
  );
}
