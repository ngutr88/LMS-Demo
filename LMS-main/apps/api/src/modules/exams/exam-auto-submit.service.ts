import { ownsExam } from './exam-shard';
import { Injectable, Logger, OnModuleDestroy, OnApplicationBootstrap } from '@nestjs/common';
import { AuditLogService } from '../audit/audit-log.service';
import { GamificationService } from '../phase3/gamification.service';
import { ExamStoreService, type StoredExamAttempt } from '../../storage/exam-store.service';
import type { StoredExamQuestionRecord } from '../../storage/sprint4-seed-data';
import { ExamAnswerBufferService } from './exam-answer-buffer.service';
import { gradeExamAttemptQuestions } from './exam-grading.util';

/**
 * Dịch vụ Hẹn giờ & Quét định kỳ tự động thu bài khi hết giờ (`AUTO_SUBMITTED` — docs/BE.md §4.3).
 * Kết hợp 2 lớp bảo vệ không phụ thuộc tiến trình Worker bên ngoài:
 * 1. Per-attempt exact timer hẹn đúng giây `expiresAt` ngay khi thí sinh mở đề (`scheduleAttemptExpiry`).
 * 2. Periodic sweep định kỳ quét các lượt thi `IN_PROGRESS` có `expiresAt <= now` để tự động
 *    flush `ExamAnswerBufferService`, chấm điểm các câu đã lưu và chuyển trạng thái `AUTO_SUBMITTED`
 *    kể cả khi thí sinh rớt mạng 4G hoàn toàn không gửi được request nộp bài!
 */
@Injectable()
export class ExamAutoSubmitService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ExamAutoSubmitService.name);
  private readonly timersByAttemptId = new Map<string, NodeJS.Timeout>();
  private readonly inFlightAttemptIds = new Set<string>();
  private sweepIntervalTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly examStore: ExamStoreService,
    private readonly answerBuffer: ExamAnswerBufferService,
    private readonly auditLogService: AuditLogService,
    private readonly gamification: GamificationService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Lên lịch cho mọi lượt thi IN_PROGRESS đang tồn tại khi khởi động Server
    for (const attempt of this.examStore.listInProgressAttempts()) {
      if (!ownsExam(attempt.learnerId)) continue;
      if (process.env.EXAM_CLUSTER_ID) await this.answerBuffer.recoverAttempt(attempt.id);
      this.scheduleAttemptExpiry(attempt.id, attempt.expiresAt);
    }

    if (process.env.EXAM_CLUSTER_ID && process.env.EXAM_WORKER_INDEX === undefined) return;
    const rawSweepMs = Number(process.env.EXAM_AUTO_SUBMIT_SWEEP_MS || 2000);
    const sweepMs = Number.isFinite(rawSweepMs)
      ? Math.min(30000, Math.max(500, rawSweepMs))
      : 2000;

    this.sweepIntervalTimer = setInterval(() => {
      void this.sweepExpiredAttempts().catch((err: unknown) => {
        this.logger.error(
          `Lỗi quét tự động thu bài hết giờ: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }, sweepMs);

    if (typeof this.sweepIntervalTimer.unref === 'function') {
      this.sweepIntervalTimer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.sweepIntervalTimer) {
      clearInterval(this.sweepIntervalTimer);
      this.sweepIntervalTimer = null;
    }
    for (const timer of this.timersByAttemptId.values()) {
      clearTimeout(timer);
    }
    this.timersByAttemptId.clear();
  }

  public scheduleAttemptExpiry(attemptId: string, expiresAtIso: string): void {
    this.cancelAttemptExpiry(attemptId);
    const delayMs = Date.parse(expiresAtIso) - Date.now();
    if (!Number.isFinite(delayMs)) return;

    // setTimeout giới hạn tối đa ~24.8 ngày (2^31 - 1 ms)
    const clampedDelay = Math.min(2_147_000_000, Math.max(10, delayMs + 25));
    const timer = setTimeout(() => {
      this.timersByAttemptId.delete(attemptId);
      void this.autoSubmitIfExpired(attemptId).catch((err: unknown) => {
        this.logger.error(
          `Lỗi hẹn giờ thu bài tự động cho attempt ${attemptId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }, clampedDelay);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.timersByAttemptId.set(attemptId, timer);
  }

  public cancelAttemptExpiry(attemptId: string): void {
    const existing = this.timersByAttemptId.get(attemptId);
    if (existing) {
      clearTimeout(existing);
      this.timersByAttemptId.delete(attemptId);
    }
  }

  public async sweepExpiredAttempts(nowMs = Date.now()): Promise<StoredExamAttempt[]> {
    const expired = this.examStore.listExpiredInProgressAttempts(nowMs);
    if (expired.length === 0) return [];

    const finalized: StoredExamAttempt[] = [];
    for (const attempt of expired) {
      if (!ownsExam(attempt.learnerId)) continue;
      const updated = await this.autoSubmitIfExpired(attempt.id, nowMs);
      if (updated && updated.status === 'AUTO_SUBMITTED') {
        finalized.push(updated);
      }
    }
    return finalized;
  }

  public async autoSubmitIfExpired(
    attemptId: string,
    nowMs = Date.now(),
  ): Promise<StoredExamAttempt | undefined> {
    this.cancelAttemptExpiry(attemptId);

    const attempt = this.examStore.getAttempt(attemptId);
    if (!attempt) return undefined;
    if (!ownsExam(attempt.learnerId) || attempt.status !== 'IN_PROGRESS') return attempt;

    const expiresMs = Date.parse(attempt.expiresAt);
    if (Number.isFinite(expiresMs) && nowMs < expiresMs) {
      this.scheduleAttemptExpiry(attempt.id, attempt.expiresAt);
      return attempt;
    }

    if (this.inFlightAttemptIds.has(attemptId)) {
      return this.examStore.getAttempt(attemptId);
    }

    this.inFlightAttemptIds.add(attemptId);
    try {
      // 1. Flush toàn bộ đáp án đã lưu trong Buffer xuống Store trước khi chấm
      await this.answerBuffer.flushAttempt(attemptId, true);

      const refreshedAttempt = this.examStore.getAttempt(attemptId);
      if (!refreshedAttempt || refreshedAttempt.status !== 'IN_PROGRESS') {
        return refreshedAttempt;
      }

      const session = this.examStore.getSession(refreshedAttempt.sessionId);
      const paper = session ? this.examStore.getPaper(session.paperId) : undefined;
      const orderedIds =
        refreshedAttempt.paperQuestionOrder.length > 0
          ? refreshedAttempt.paperQuestionOrder
          : (paper?.questionIds ?? []);

      const questions = orderedIds
        .map((qid) => this.examStore.getQuestion(qid))
        .filter((q): q is StoredExamQuestionRecord => Boolean(q));

      const answerRecords = this.examStore.getAttemptAnswerRecords(attemptId);
      const graded = gradeExamAttemptQuestions({
        questions,
        answers: refreshedAttempt.answers,
        passingScorePct: session?.passingScorePct ?? 70,
        existingAnswerRecords: answerRecords,
      });

      const submittedAt = Number.isFinite(expiresMs)
        ? new Date(Math.max(expiresMs, Date.parse(refreshedAttempt.startedAt))).toISOString()
        : new Date(nowMs).toISOString();

      const saved = await this.examStore.finalizeAttemptSubmission({
        attemptId,
        status: 'AUTO_SUBMITTED',
        submittedAt,
        requiresManualGrading: graded.requiresManualGrading,
        result: graded.result,
        gradedAnswers: graded.gradedAnswers,
      });
      await this.gamification.examGraded(saved);

      await this.auditLogService
        .append({
          actorId: null,
          actorUsername: 'system.auto-submit',
          actorFullName: 'Hệ thống Thu bài Tự động (ExamAutoSubmitWorker)',
          actorOrgId: null,
          actorOrgName: null,
          ipAddress: '127.0.0.1',
          userAgent: 'ExamAutoSubmitService/1.0',
          category: 'EXAM',
          action: 'UPDATE',
          targetType: 'EXAM_ATTEMPT',
          targetId: saved.id,
          targetLabel: `Thu bài thi tự động khi hết giờ (AUTO_SUBMITTED — điểm tạm tính ${graded.result.score}/${graded.result.maxScore})`,
          changesDiff: {
            summary: 'Hệ thống tự động thu và chấm phần đáp án đã lưu đúng thời điểm hết giờ server.',
            before: { status: 'IN_PROGRESS' },
            after: {
              status: 'AUTO_SUBMITTED',
              score: graded.result.score,
              maxScore: graded.result.maxScore,
              requiresManualGrading: graded.requiresManualGrading,
              submittedAt,
            },
          },
          outcome: 'SUCCESS',
        })
        .catch(() => undefined);

      return saved;
    } finally {
      this.inFlightAttemptIds.delete(attemptId);
    }
  }
}
