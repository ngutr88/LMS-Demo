// Stable for the lifetime of an exam, including token refresh and reconnects.
export function examShard(learnerId: string, workers: number): number {
  if (!Number.isInteger(workers) || workers < 1 || workers > 8) throw new Error('Invalid exam worker count');
  const tail = learnerId.slice(-8);
  if (!/^[a-f0-9]{8}$/i.test(tail)) throw new Error('Invalid learner ID');
  return parseInt(tail, 16) % workers;
}

export function ownsExam(learnerId: string): boolean {
  if (!process.env.EXAM_CLUSTER_ID) return true;
  const index = process.env.EXAM_WORKER_INDEX;
  return index !== undefined && examShard(learnerId, Number(process.env.EXAM_WORKER_COUNT)) === Number(index);
}
