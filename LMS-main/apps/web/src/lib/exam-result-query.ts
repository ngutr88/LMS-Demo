import type { RoleCode } from '@lms/shared-types';

export function examResultKey(attemptId: string, userId: string | undefined, role: RoleCode | null) {
  return ['learner-exam-result', attemptId, userId, role] as const;
}
