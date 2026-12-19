import type { ExamGradeRank, MatchingPairDto } from '@lms/shared-types';
import type {
  StoredExamAttemptAnswerRecord,
  StoredExamAttemptResult,
  StoredExamAttemptResultDetail,
  StoredExamQuestionRecord,
} from '../../storage/sprint4-seed-data';

export interface GradeSingleQuestionOutcome {
  questionId: string;
  points: number;
  earnedPoints: number;
  correct: boolean | null;
  requiresManualGrading: boolean;
  feedback?: string | null;
}

export interface GradeExamAttemptOutcome {
  result: StoredExamAttemptResult;
  requiresManualGrading: boolean;
  gradeRank: ExamGradeRank;
  gradedAnswers: Array<{
    questionId: string;
    earnedPoints: number | null;
    isCorrect: boolean | null;
    graderFeedback?: string | null;
  }>;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeScalarString(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.trim();
  return '';
}

function normalizeStringSet(value: unknown): Set<string> {
  if (!Array.isArray(value)) return new Set();
  const out = new Set<string>();
  for (const item of value) {
    if (item === null || item === undefined) continue;
    const str = String(item).trim();
    if (str.length > 0) out.add(str);
  }
  return out;
}

function buildExpectedMatchingMap(
  correctAnswer: unknown,
  matchingPairs: MatchingPairDto[],
): Map<string, string> {
  const expected = new Map<string, string>();

  if (
    correctAnswer &&
    typeof correctAnswer === 'object' &&
    !Array.isArray(correctAnswer)
  ) {
    for (const [k, v] of Object.entries(correctAnswer as Record<string, unknown>)) {
      if (v !== null && v !== undefined) {
        expected.set(k.trim(), String(v).trim());
      }
    }
  }

  if (expected.size === 0 && Array.isArray(matchingPairs)) {
    for (const pair of matchingPairs) {
      if (pair && pair.id) {
        expected.set(pair.id.trim(), String(pair.right ?? '').trim());
      }
    }
  }

  return expected;
}

function normalizeLearnerMatchingMap(
  learnerAnswer: unknown,
  matchingPairs: MatchingPairDto[],
): Map<string, string> {
  const actual = new Map<string, string>();
  if (!learnerAnswer || typeof learnerAnswer !== 'object') {
    return actual;
  }

  const leftTextToId = new Map<string, string>();
  for (const pair of matchingPairs) {
    leftTextToId.set(pair.left.trim(), pair.id.trim());
  }

  if (Array.isArray(learnerAnswer)) {
    for (const entry of learnerAnswer) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const rawKey = String(obj.id ?? obj.leftId ?? obj.left ?? '').trim();
      const rawVal = String(obj.right ?? obj.rightId ?? '').trim();
      if (!rawKey) continue;
      const resolvedKey = leftTextToId.get(rawKey) ?? rawKey;
      actual.set(resolvedKey, rawVal);
    }
    return actual;
  }

  for (const [rawK, rawV] of Object.entries(learnerAnswer as Record<string, unknown>)) {
    if (rawV === null || rawV === undefined) continue;
    const trimmedKey = rawK.trim();
    const resolvedKey = leftTextToId.get(trimmedKey) ?? trimmedKey;
    const rawValStr = String(rawV).trim();
    actual.set(resolvedKey, rawValStr);
  }

  return actual;
}

/**
 * Chấm điểm chuẩn xác 1 câu hỏi cho cả 5 định dạng khảo thí VBS–TKV:
 * - SINGLE & TRUE_FALSE: Đúng = đủ points, sai = 0.
 * - MULTIPLE:
 *   + partialCredit = true: max(0, (số ý chọn đúng - số ý chọn sai) / tổng số ý đúng) * points
 *     (chặn hoàn toàn mẹo tích bừa tất cả đáp án!).
 *   + partialCredit = false: khớp tuyệt đối tập đáp án đúng.
 * - MATCHING: Tính điểm theo tỷ lệ số cặp { id/left -> right } ghép đúng trên tổng số cặp của câu.
 * - ESSAY: Nếu chưa có điểm giảng viên chấm tay thì earnedPoints = 0, correct = null, requiresManualGrading = true.
 */
export function gradeSingleExamQuestion(
  question: StoredExamQuestionRecord,
  learnerAnswer: unknown,
  existingManualGrade?: {
    earnedPoints: number | null;
    isCorrect: boolean | null;
    graderFeedback?: string | null;
  },
): GradeSingleQuestionOutcome {
  const points = Number(question.points ?? 1);

  switch (question.type) {
    case 'ESSAY': {
      if (
        existingManualGrade &&
        existingManualGrade.earnedPoints !== null &&
        existingManualGrade.earnedPoints !== undefined
      ) {
        const clamped = round2(Math.min(points, Math.max(0, existingManualGrade.earnedPoints)));
        return {
          questionId: question.id,
          points,
          earnedPoints: clamped,
          correct: existingManualGrade.isCorrect ?? clamped > 0,
          requiresManualGrading: false,
          feedback: existingManualGrade.graderFeedback ?? null,
        };
      }
      return {
        questionId: question.id,
        points,
        earnedPoints: 0,
        correct: null,
        requiresManualGrading: true,
        feedback: existingManualGrade?.graderFeedback ?? null,
      };
    }

    case 'SINGLE': {
      const expected = normalizeScalarString(question.correctAnswer);
      const actual = normalizeScalarString(learnerAnswer);
      const isCorrect = expected.length > 0 && actual === expected;
      return {
        questionId: question.id,
        points,
        earnedPoints: isCorrect ? points : 0,
        correct: isCorrect,
        requiresManualGrading: false,
      };
    }

    case 'TRUE_FALSE': {
      const expected = normalizeScalarString(question.correctAnswer).toLowerCase();
      const actual = normalizeScalarString(learnerAnswer).toLowerCase();
      const isCorrect = expected.length > 0 && actual === expected;
      return {
        questionId: question.id,
        points,
        earnedPoints: isCorrect ? points : 0,
        correct: isCorrect,
        requiresManualGrading: false,
      };
    }

    case 'MULTIPLE': {
      const expectedSet = normalizeStringSet(question.correctAnswer);
      const selectedSet = normalizeStringSet(learnerAnswer);

      if (expectedSet.size === 0) {
        return {
          questionId: question.id,
          points,
          earnedPoints: 0,
          correct: false,
          requiresManualGrading: false,
        };
      }

      let correctSelected = 0;
      let wrongSelected = 0;
      for (const sel of selectedSet) {
        if (expectedSet.has(sel)) {
          correctSelected += 1;
        } else {
          wrongSelected += 1;
        }
      }

      const exactMatch =
        correctSelected === expectedSet.size && wrongSelected === 0;

      const allowPartial = question.partialCredit !== false;
      if (!allowPartial) {
        return {
          questionId: question.id,
          points,
          earnedPoints: exactMatch ? points : 0,
          correct: exactMatch,
          requiresManualGrading: false,
        };
      }

      if (exactMatch) {
        return {
          questionId: question.id,
          points,
          earnedPoints: points,
          correct: true,
          requiresManualGrading: false,
        };
      }

      const netRatio = Math.max(
        0,
        (correctSelected - wrongSelected) / expectedSet.size,
      );
      const earnedPoints = round2(netRatio * points);
      return {
        questionId: question.id,
        points,
        earnedPoints,
        correct: false,
        requiresManualGrading: false,
      };
    }

    case 'MATCHING': {
      const expectedMap = buildExpectedMatchingMap(
        question.correctAnswer,
        question.matchingPairs ?? [],
      );
      if (expectedMap.size === 0) {
        return {
          questionId: question.id,
          points,
          earnedPoints: 0,
          correct: false,
          requiresManualGrading: false,
        };
      }

      const actualMap = normalizeLearnerMatchingMap(
        learnerAnswer,
        question.matchingPairs ?? [],
      );
      const pairRightById = new Map(
        (question.matchingPairs ?? []).map((p) => [p.id.trim(), p.right.trim()]),
      );

      let matchedPairs = 0;
      for (const [pairKey, expectedRight] of expectedMap.entries()) {
        const candidate = actualMap.get(pairKey);
        if (candidate === undefined) continue;
        const resolvedCandidate = pairRightById.get(candidate) ?? candidate;
        const resolvedExpected = pairRightById.get(expectedRight) ?? expectedRight;
        if (resolvedCandidate === resolvedExpected) {
          matchedPairs += 1;
        }
      }

      const totalPairs = expectedMap.size;
      const exact = matchedPairs === totalPairs;
      const earnedPoints = exact
        ? points
        : round2((matchedPairs / totalPairs) * points);

      return {
        questionId: question.id,
        points,
        earnedPoints,
        correct: exact,
        requiresManualGrading: false,
      };
    }

    default: {
      const isCorrect =
        JSON.stringify(question.correctAnswer) === JSON.stringify(learnerAnswer);
      return {
        questionId: question.id,
        points,
        earnedPoints: isCorrect ? points : 0,
        correct: isCorrect,
        requiresManualGrading: false,
      };
    }
  }
}

export function computeExamGradeRank(params: {
  percentage: number;
  passed: boolean;
  requiresManualGrading: boolean;
}): ExamGradeRank {
  if (params.requiresManualGrading) return 'CHO_CHAM';
  if (!params.passed) return 'CHUA_DAT';
  if (params.percentage >= 90) return 'XUAT_SAC';
  if (params.percentage >= 80) return 'GIOI';
  if (params.percentage >= 70) return 'KHA';
  return 'DAT';
}

export function gradeExamAttemptQuestions(params: {
  questions: StoredExamQuestionRecord[];
  answers: Record<string, unknown>;
  passingScorePct: number;
  existingAnswerRecords?: StoredExamAttemptAnswerRecord[] | ReadonlyMap<string, StoredExamAttemptAnswerRecord>;
}): GradeExamAttemptOutcome {
  const records = params.existingAnswerRecords;
  const existingByQ = Array.isArray(records)
    ? new Map(records.map(record => [record.questionId, record]))
    : records;

  const details: StoredExamAttemptResultDetail[] = [];
  const gradedAnswers: GradeExamAttemptOutcome['gradedAnswers'] = [];

  let maxScore = 0;
  let objectiveScore = 0;
  let essayScoreTotal = 0;
  let hasEssay = false;
  let requiresManualGrading = false;

  for (const question of params.questions) {
    const existingRec = existingByQ?.get(question.id);
    const learnerAnswer =
      params.answers[question.id] !== undefined
        ? params.answers[question.id]
        : existingRec?.answer;

    const outcome = gradeSingleExamQuestion(question, learnerAnswer, existingRec);

    maxScore += outcome.points;
    if (question.type === 'ESSAY') {
      hasEssay = true;
      if (outcome.requiresManualGrading) {
        requiresManualGrading = true;
      } else {
        essayScoreTotal += outcome.earnedPoints;
      }
    } else {
      objectiveScore += outcome.earnedPoints;
    }

    details.push({
      questionId: question.id,
      points: outcome.points,
      earnedPoints: outcome.earnedPoints,
      correct: outcome.correct,
      explanation: question.explanation,
      feedback: outcome.feedback ?? undefined,
    });

    gradedAnswers.push({
      questionId: question.id,
      earnedPoints: outcome.requiresManualGrading ? null : outcome.earnedPoints,
      isCorrect: outcome.correct,
      graderFeedback: outcome.feedback ?? null,
    });
  }

  const roundedMax = round2(maxScore);
  const roundedObjective = round2(objectiveScore);
  const roundedEssay = hasEssay
    ? requiresManualGrading
      ? null
      : round2(essayScoreTotal)
    : 0;
  const totalScore = round2(roundedObjective + (roundedEssay ?? 0));
  const percentage =
    roundedMax > 0 ? round2((totalScore / roundedMax) * 100) : 0;
  const threshold = Number.isFinite(params.passingScorePct)
    ? params.passingScorePct
    : 70;
  const passed = !requiresManualGrading && roundedMax > 0 && percentage >= threshold;
  const gradeRank = computeExamGradeRank({
    percentage,
    passed,
    requiresManualGrading,
  });

  return {
    result: {
      score: totalScore,
      objectiveScore: roundedObjective,
      essayScore: hasEssay ? roundedEssay : 0,
      maxScore: roundedMax,
      percentage,
      passed,
      requiresManualGrading,
      details,
    },
    requiresManualGrading,
    gradeRank,
    gradedAnswers,
  };
}
