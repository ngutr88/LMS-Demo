import type {
  ExamAttemptStatus,
  ExamSessionProctoringItemDto,
  ExamViolationType,
} from '@lms/shared-types';

/**
 * Hợp đồng sự kiện WebSocket Giám sát Thi `/ws/proctoring` (docs/API.md §3.2 — FR-EXM-04).
 *
 * Khung tin nhắn (cả 2 chiều) theo chuẩn `@nestjs/platform-ws`: `{ "event": string, "data": object }`.
 *
 * Client → Server:
 *  - `proctor:join`   { sessionId }                 — Giám thị (EXAM_PROCTOR/EXAM_MANAGE + DataScope lớp ca thi)
 *  - `proctor:leave`  { sessionId }
 *  - `attempt:join`   { attemptId }                 — Thí sinh chỉ được nghe lượt thi của CHÍNH MÌNH
 *  - `attempt:leave`  { attemptId }
 *  - `exam:violation` { attemptId, type, details?, occurredAt? } — kênh ghi vi phạm thay thế REST
 *  - `ping`           {}
 *
 * Server → Client:
 *  - `ws:ready`               { userId, activeRole, serverNow }
 *  - `proctor:joined`         { sessionId, snapshot: ExamSessionMonitorDto }
 *  - `proctor:session-update` ProctorSessionUpdatePayload
 *  - `attempt:joined`         { attemptId, sessionId, status, violationCount, maxViolations }
 *  - `attempt:suspended`      AttemptSuspendedPayload
 *  - `exam:violation-ack`     RecordExamViolationResponseDto
 *  - `ws:error`               { event, code, message }
 *  - `pong`                   { serverNow }
 */

export const PROCTORING_WS_PATH = '/ws/proctoring';

/** Mã đóng kết nối WebSocket (dải 4000-4999 dành cho ứng dụng) */
export const WS_CLOSE_CODES = {
  UNAUTHORIZED: 4401,
  FORBIDDEN: 4403,
} as const;

export type ProctorCandidateEventKind =
  | 'STARTED'
  | 'VIOLATION'
  | 'SUSPENDED'
  | 'SUBMITTED'
  | 'AUTO_SUBMITTED';

export type ProctorSuspendedBy = 'SYSTEM_AUTO' | 'PROCTOR';

export interface ProctorSessionCounters {
  totalAttempts: number;
  inProgress: number;
  submitted: number;
  warned: number;
  suspended: number;
  pendingEssayGrading: number;
}

export interface ProctorCandidateEvent {
  kind: ProctorCandidateEventKind;
  attemptId: string;
  learnerId: string;
  learnerName: string;
  unitName: string | null;
  employeeCode: string | null;
  answeredCount: number;
  totalQuestions: number;
  violationCount: number;
  maxViolations: number;
  lastViolationType: ExamViolationType | null;
  status: ExamAttemptStatus;
  occurredAt: string;
}

export interface ProctorSessionUpdatePayload {
  sessionId: string;
  serverNow: string;
  counters: ProctorSessionCounters;
  candidateEvent: ProctorCandidateEvent;
  /** Bản ghi đầy đủ của thí sinh để màn hình giám thị vá trực tiếp (không cần gọi lại REST) */
  attempt: ExamSessionProctoringItemDto;
}

export interface AttemptSuspendedPayload {
  attemptId: string;
  sessionId: string;
  reason: string;
  suspendedBy: ProctorSuspendedBy;
  violationCount: number;
  maxViolations: number;
  lastViolationType: ExamViolationType | null;
  suspendedAt: string;
}

/** Sự kiện nội bộ phát từ ExamsService sang Gateway qua ProctoringEventBus */
export interface ProctoringBusEvent {
  sessionId: string;
  attemptId: string;
  learnerId: string;
  sessionUpdate: ProctorSessionUpdatePayload;
  suspended?: AttemptSuspendedPayload;
}
