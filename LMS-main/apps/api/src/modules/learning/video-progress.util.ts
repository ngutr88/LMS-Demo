import { WatchedInterval } from '@lms/shared-types';

export const MAX_HEARTBEAT_SEGMENT_SECONDS = 30;
export const MAX_FAST_FORWARD_LEAD_SECONDS = 15;
export const NORMAL_VIDEO_COMPLETION_MIN_PCT = 80;

export interface MergedVideoProgressResult {
  intervals: WatchedInterval[];
  watchedSeconds: number;
  completionPercent: number;
  maxWatchedSecond: number;
}

/**
 * Hợp nhất các khoảng thời gian đã xem (`watched_intervals`) chồng lấp hoặc liền kề,
 * đảm bảo xem lại cùng một đoạn KHÔNG bị cộng trùng `watchedSeconds`.
 */
export function mergeWatchedIntervals(
  existing: readonly WatchedInterval[],
  nextSegment: WatchedInterval | null,
  durationSeconds: number,
): MergedVideoProgressResult {
  const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;

  const normalized: WatchedInterval[] = [];

  const pushInterval = (raw: WatchedInterval) => {
    if (!Array.isArray(raw) || raw.length < 2) return;
    let start = Number(raw[0]);
    let end = Number(raw[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    start = Math.max(0, start);
    if (safeDuration > 0) {
      start = Math.min(start, safeDuration);
      end = Math.min(end, safeDuration);
    }
    if (end <= start) return;
    normalized.push([start, end]);
  };

  for (const item of existing) {
    pushInterval(item);
  }
  if (nextSegment) {
    pushInterval(nextSegment);
  }

  if (normalized.length === 0) {
    return {
      intervals: [],
      watchedSeconds: 0,
      completionPercent: 0,
      maxWatchedSecond: 0,
    };
  }

  normalized.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged: WatchedInterval[] = [];
  for (const [start, end] of normalized) {
    if (merged.length === 0) {
      merged.push([start, end]);
      continue;
    }
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      if (end > last[1]) {
        last[1] = end;
      }
    } else {
      merged.push([start, end]);
    }
  }

  let totalSeconds = 0;
  let maxEnd = 0;
  for (const [start, end] of merged) {
    totalSeconds += end - start;
    if (end > maxEnd) maxEnd = end;
  }

  const clampedTotal = safeDuration > 0 ? Math.min(safeDuration, totalSeconds) : totalSeconds;
  const watchedSeconds = Math.round(clampedTotal);
  const completionPercent =
    safeDuration > 0
      ? Math.min(100, Number(((clampedTotal / safeDuration) * 100).toFixed(2)))
      : 0;

  return {
    intervals: merged,
    watchedSeconds,
    completionPercent,
    maxWatchedSecond: Math.round(maxEnd),
  };
}
