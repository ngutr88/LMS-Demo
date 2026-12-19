'use client';

import React from 'react';
import {
  EXAM_ATTEMPT_STATUS_LABELS_VN,
  EXAM_DIFFICULTY_LABELS_VN,
  EXAM_PROCTORING_MODE_LABELS_VN,
  EXAM_QUESTION_TYPE_LABELS_VN,
  EXAM_SESSION_STATUS_LABELS_VN,
  EXAM_VIOLATION_TYPE_LABELS_VN,
  QUESTION_REPORT_STATUS_LABELS_VN,
  type ExamAttemptStatus,
  type ExamDifficulty,
  type ExamProctoringMode,
  type ExamQuestionType,
  type ExamSessionStatus,
  type ExamViolationType,
  type QuestionReportStatus,
} from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

/* ============================================================================
 * Tìm kiếm Tiếng Việt chuẩn VBS–TKV (.toLocaleLowerCase('vi') + không dấu)
 * ========================================================================== */

export function matchesExamSearchVN(
  source: string | null | undefined,
  query: string | null | undefined
): boolean {
  const rawQuery = (query ?? '').trim().toLocaleLowerCase('vi');
  if (!rawQuery) return true;
  const rawSource = (source ?? '').toLocaleLowerCase('vi');
  if (!rawSource) return false;
  if (rawSource.includes(rawQuery)) return true;
  return matchesSearchVN(rawSource, rawQuery);
}

/* ============================================================================
 * Chuyển đổi ISO <-> input[type="datetime-local"] theo giờ địa phương
 * ========================================================================== */

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function fromDatetimeLocalToIso(localValue: string): string {
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  return date.toISOString();
}

export function createDefaultSessionWindow(): { startsAt: string; endsAt: string } {
  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return {
    startsAt: toDatetimeLocalValue(start.toISOString()),
    endsAt: toDatetimeLocalValue(end.toISOString()),
  };
}

/* ============================================================================
 * Huy hiệu trạng thái Khảo thí & Giám sát (100% Tiếng Việt chuẩn VBS–TKV)
 * ========================================================================== */

export const QUESTION_TYPE_VARIANTS: Record<ExamQuestionType, BadgeVariant> = {
  SINGLE: 'brand',
  MULTIPLE: 'accent',
  TRUE_FALSE: 'success',
  MATCHING: 'neutral',
  ESSAY: 'warning',
};

export function QuestionTypeBadge({ type }: { type: ExamQuestionType }) {
  return (
    <Badge variant={QUESTION_TYPE_VARIANTS[type] ?? 'neutral'}>
      {EXAM_QUESTION_TYPE_LABELS_VN[type] ?? type}
    </Badge>
  );
}

export const DIFFICULTY_VARIANTS: Record<ExamDifficulty, BadgeVariant> = {
  EASY: 'success',
  MEDIUM: 'warning',
  HARD: 'danger',
};

export function DifficultyBadge({ difficulty }: { difficulty: ExamDifficulty }) {
  return (
    <Badge variant={DIFFICULTY_VARIANTS[difficulty] ?? 'neutral'}>
      {EXAM_DIFFICULTY_LABELS_VN[difficulty] ?? difficulty}
    </Badge>
  );
}

export const SESSION_STATUS_VARIANTS: Record<ExamSessionStatus, BadgeVariant> = {
  SCHEDULED: 'brand',
  OPEN: 'success',
  CLOSED: 'neutral',
};

export function SessionStatusBadge({ status }: { status: ExamSessionStatus }) {
  return (
    <Badge variant={SESSION_STATUS_VARIANTS[status] ?? 'neutral'}>
      {EXAM_SESSION_STATUS_LABELS_VN[status] ?? status}
    </Badge>
  );
}

export const ATTEMPT_STATUS_VARIANTS: Record<ExamAttemptStatus, BadgeVariant> = {
  IN_PROGRESS: 'brand',
  SUBMITTED: 'success',
  AUTO_SUBMITTED: 'accent',
  SUSPENDED: 'danger',
};

export function AttemptStatusBadge({ status }: { status: ExamAttemptStatus }) {
  return (
    <Badge variant={ATTEMPT_STATUS_VARIANTS[status] ?? 'neutral'}>
      {EXAM_ATTEMPT_STATUS_LABELS_VN[status] ?? status}
    </Badge>
  );
}

export function QuestionReportStatusBadge({ status }: { status: QuestionReportStatus }) {
  return (
    <Badge variant={status === 'OPEN' ? 'warning' : 'success'}>
      {QUESTION_REPORT_STATUS_LABELS_VN[status] ?? status}
    </Badge>
  );
}

export function ProctoringModeBadge({ mode }: { mode: ExamProctoringMode }) {
  return (
    <Badge variant={mode === 'BROWSER_GUARD' ? 'brand' : 'neutral'}>
      {mode === 'BROWSER_GUARD'
        ? 'Browser Guard'
        : EXAM_PROCTORING_MODE_LABELS_VN[mode] ?? 'Không giám sát'}
    </Badge>
  );
}

export function formatViolationTypeVN(type?: ExamViolationType | null): string {
  if (!type) return 'Chưa ghi nhận';
  return EXAM_VIOLATION_TYPE_LABELS_VN[type] ?? type;
}

export function formatLearnerEssayAnswer(answer: unknown): string {
  if (answer === null || answer === undefined) return '';
  if (typeof answer === 'string') return answer.trim();
  if (typeof answer === 'number' || typeof answer === 'boolean') return String(answer);
  if (typeof answer === 'object' && 'text' in (answer as Record<string, unknown>)) {
    return String((answer as Record<string, unknown>).text ?? '').trim();
  }
  try {
    return JSON.stringify(answer, null, 2);
  } catch {
    return String(answer);
  }
}
