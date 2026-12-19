'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  MANDATORY_VIDEO_COMPLETION_MIN_PCT,
  MANDATORY_VIDEO_MAX_PLAYBACK_RATE,
  type LearningLessonDto,
  type LearningLessonMaterialDto,
  type VideoHeartbeatResponseDto,
  type WatchedInterval,
} from '@lms/shared-types';
import { formatPercentVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';
import { cn } from '@/lib/cn';

export interface HlsAntiSkipPlayerProps {
  enrollmentId: string;
  lesson: LearningLessonDto;
  material: LearningLessonMaterialDto | null;
  preventFastForward: boolean;
  mandatoryVideoMinPct?: number;
  mandatoryMaxPlaybackRate?: number;
  seekRequest?: { seconds: number; nonce: number } | null;
  onCurrentTimeChange?: (seconds: number) => void;
  onProgressUpdated: (response: VideoHeartbeatResponseDto) => void;
}

const HEARTBEAT_INTERVAL_SEC = 10;
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function HlsAntiSkipPlayer({
  enrollmentId,
  lesson,
  material,
  preventFastForward,
  mandatoryVideoMinPct = MANDATORY_VIDEO_COMPLETION_MIN_PCT,
  mandatoryMaxPlaybackRate = MANDATORY_VIDEO_MAX_PLAYBACK_RATE,
  seekRequest,
  onCurrentTimeChange,
  onProgressUpdated,
}: HlsAntiSkipPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialDuration = useMemo(() => {
    const fromMaterial = material?.durationSeconds ?? 0;
    const fromProgress = lesson.progress?.durationSeconds ?? 0;
    const fromLesson = (lesson.durationMinutes ?? 0) * 60;
    return fromMaterial || fromProgress || fromLesson || 600;
  }, [material?.durationSeconds, lesson.progress?.durationSeconds, lesson.durationMinutes]);

  const videoSourceUrl = material
    ? material.hlsManifestUrl || material.downloadUrl
    : lesson.hlsManifestUrl;

  const [durationSeconds, setDurationSeconds] = useState<number>(initialDuration);
  const [currentTime, setCurrentTime] = useState<number>(
    Math.min(lesson.progress?.lastPositionSec ?? 0, initialDuration)
  );
  const [maxReachedSeconds, setMaxReachedSeconds] = useState<number>(
    Math.max(lesson.progress?.maxWatchedSecond ?? 0, lesson.progress?.lastPositionSec ?? 0)
  );
  const [watchedIntervals, setWatchedIntervals] = useState<WatchedInterval[]>(
    lesson.progress?.watchedIntervals ?? []
  );
  const [progressPct, setProgressPct] = useState<number>(lesson.progress?.progressPct ?? 0);
  const [isCompleted, setIsCompleted] = useState<boolean>(
    Boolean(lesson.progress?.isCompleted || lesson.progress?.status === 'COMPLETED')
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [antiSkipAlert, setAntiSkipAlert] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Ref theo dõi đoạn vừa xem để gửi heartbeat chính xác
  const segmentStartRef = useRef<number>(lesson.progress?.lastPositionSec ?? 0);

  const currentTimeRef = useRef<number>(currentTime);
  const maxReachedRef = useRef<number>(maxReachedSeconds);
  const durationRef = useRef<number>(durationSeconds);
  const playbackRateRef = useRef<number>(playbackRate);
  const alertTimeoutRef = useRef<number | null>(null);

  currentTimeRef.current = currentTime;
  maxReachedRef.current = maxReachedSeconds;
  durationRef.current = durationSeconds;
  playbackRateRef.current = playbackRate;

  // Reset trạng thái khi chuyển bài học khác
  useEffect(() => {
    const startPos = Math.min(lesson.progress?.lastPositionSec ?? 0, initialDuration);
    const maxSec = Math.max(lesson.progress?.maxWatchedSecond ?? 0, startPos);
    setDurationSeconds(initialDuration);
    setCurrentTime(startPos);
    setMaxReachedSeconds(maxSec);
    setWatchedIntervals(lesson.progress?.watchedIntervals ?? []);
    setProgressPct(lesson.progress?.progressPct ?? 0);
    setIsCompleted(Boolean(lesson.progress?.isCompleted || lesson.progress?.status === 'COMPLETED'));
    setIsPlaying(false);
    setPlaybackRate(1);
    setPlaybackFailed(false);
    setAntiSkipAlert(null);
    segmentStartRef.current = startPos;

    onCurrentTimeChange?.(startPos);
  }, [lesson.id, initialDuration, videoSourceUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const showAntiSkipWarning = useCallback((message: string) => {
    setAntiSkipAlert(message);
    toast.warning('Chế độ chống tua nhanh ATLĐ', message);
    if (alertTimeoutRef.current) {
      window.clearTimeout(alertTimeoutRef.current);
    }
    alertTimeoutRef.current = window.setTimeout(() => {
      setAntiSkipAlert(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (alertTimeoutRef.current) {
        window.clearTimeout(alertTimeoutRef.current);
      }
    };
  }, []);

  // Gửi Heartbeat lên Backend API
  const sendHeartbeat = useCallback(
    async (segStart: number, segEnd: number, curPos: number) => {
      const safeDur = Math.max(1, Math.round(durationRef.current));
      const safeStart = Math.max(0, Math.min(safeDur, Math.floor(segStart)));
      const safeEnd = Math.max(safeStart, Math.min(safeDur, Math.floor(segEnd)));
      const safePos = Math.max(0, Math.min(safeDur, Math.floor(curPos)));
      const effectiveRate = preventFastForward
        ? Math.min(playbackRateRef.current, mandatoryMaxPlaybackRate)
        : playbackRateRef.current;

      setIsSyncing(true);
      try {
        const res = await apiClient.sendVideoHeartbeat({
          enrollmentId,
          lessonId: lesson.id,
          materialId: material?.materialId ?? null,
          segmentStart: safeStart,
          segmentEnd: safeEnd,
          currentPosition: safePos,
          durationSeconds: safeDur,
          playbackRate: effectiveRate,
        });

        const payload = res.data;
        if (payload.fastForwardRejected) {
          const allowed = payload.allowedMaxPosition ?? maxReachedRef.current;
          setCurrentTime(allowed);
          if (videoRef.current) {
            videoRef.current.currentTime = allowed;
          }
          showAntiSkipWarning(
            payload.message ||
              `Không thể tua vượt quá mốc đã học (${formatClock(allowed)}). Hệ thống đã đưa về vị trí hợp lệ.`
          );
          return;
        }

        const lp = payload.lessonProgress;
        setWatchedIntervals(lp.watchedIntervals ?? []);
        setMaxReachedSeconds((prev) => Math.max(prev, lp.maxWatchedSecond ?? safeEnd));
        setProgressPct(lp.progressPct ?? 0);
        setIsCompleted(Boolean(lp.isCompleted || lp.status === 'COMPLETED'));
        setLastSyncedAt(
          new Date().toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        segmentStartRef.current = safePos;

        onProgressUpdated(payload);

        if (payload.unlockedNextLessonId) {
          toast.success(
            'Đã hoàn thành bài học & Mở khóa bài tiếp theo!',
            `Bạn đã đạt ${formatPercentVN(lp.progressPct, 0)} thời lượng yêu cầu.`
          );
        }
      } catch (error) {
        const errMsg = isLmsApiError(error)
          ? error.message
          : 'Không thể đồng bộ tiến độ xem video lên máy chủ.';
        toast.error('Lỗi đồng bộ tiến độ video', errMsg);
      } finally {
        setIsSyncing(false);
      }
    },
    [
      enrollmentId,
      lesson.id,
      material?.materialId,
      mandatoryMaxPlaybackRate,
      onProgressUpdated,
      preventFastForward,
      showAntiSkipWarning,
    ]
  );

  // Gửi Heartbeat định kỳ mỗi 10 giây khi đang phát
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused || video.seeking || video.error) return;
      const cur = video.currentTime;
      const start = segmentStartRef.current;
      if (cur > start) {
        void sendHeartbeat(start, cur, cur);
      }
    }, HEARTBEAT_INTERVAL_SEC * 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, sendHeartbeat]);

  // Áp dụng yêu cầu nhảy tới mốc thời gian từ Ghi chú cá nhân
  const attemptSeek = useCallback(
    (targetSec: number) => {
      if (!videoRef.current || videoRef.current.readyState === 0) return;
      const clamped = Math.max(0, Math.min(durationRef.current, targetSec));
      if (preventFastForward && !isCompleted && clamped > maxReachedRef.current + 2) {
        showAntiSkipWarning(
          `Khóa học bắt buộc bật chống tua: chỉ cho phép tua trong vùng đã học (00:00 – ${formatClock(maxReachedRef.current)}).`
        );
        if (videoRef.current) {
          videoRef.current.currentTime = maxReachedRef.current;
        }
        setCurrentTime(maxReachedRef.current);
        return;
      }

      setCurrentTime(clamped);
      segmentStartRef.current = clamped;
      onCurrentTimeChange?.(clamped);
      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
    },
    [isCompleted, onCurrentTimeChange, preventFastForward, showAntiSkipWarning]
  );

  useEffect(() => {
    if (!seekRequest) return;
    attemptSeek(seekRequest.seconds);
  }, [seekRequest, attemptSeek]);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      segmentStartRef.current = video.currentTime;
      void video.play().catch((error: Error) => {
        if (error.name === 'AbortError') return;
        setPlaybackFailed(true);
        setIsPlaying(false);
      });
    } else {
      video.pause();
    }
  };

  const handleChangeSpeed = (nextRate: number) => {
    if (preventFastForward && nextRate > mandatoryMaxPlaybackRate) {
      showAntiSkipWarning(
        `Bài giảng ATLĐ bắt buộc khóa tốc độ phát tối đa ${mandatoryMaxPlaybackRate.toFixed(1)}x.`
      );
      return;
    }
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen?.();
    }
  };

  const handleTimelineClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    attemptSeek(ratio * durationSeconds);
  };

  const currentPct = durationSeconds > 0 ? Math.min(100, (currentTime / durationSeconds) * 100) : 0;
  const maxReachedPct =
    durationSeconds > 0 ? Math.min(100, (maxReachedSeconds / durationSeconds) * 100) : 0;

  if (!videoSourceUrl || playbackFailed) {
    return (
      <div role="status" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-[12px] bg-vbs-surface2 px-4 text-center">
        <p className="text-sm text-vbs-text">
          {videoSourceUrl ? 'Không phát được video bài giảng.' : 'Bài học chưa có video để phát.'}
        </p>
        {videoSourceUrl && (
          <button type="button" className="vbs-btn vbs-btn-secondary" onClick={() => setPlaybackFailed(false)}>
            Thử lại
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="overflow-hidden rounded-[12px] border border-vbs-border bg-[#0C1628]">
      {/* Thanh thông tin quy chế chống tua ở đầu trình phát */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#11203B] px-4 py-2.5 text-[12px] text-white/90">
        <div className="flex flex-wrap items-center gap-2">
          {preventFastForward ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/50 bg-accent/20 px-2.5 py-0.5 font-semibold text-[#FCD98D]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Chống tua ATLĐ · Tối đa {mandatoryMaxPlaybackRate.toFixed(1)}x · Hoàn thành &gt;={' '}
              {mandatoryVideoMinPct}%
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-medium text-white/90">
              Video bài giảng HLS
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isCompleted ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã đạt {formatPercentVN(progressPct, 0)}
            </Badge>
          ) : (
            <span className="vbs-tabular text-[12px] font-semibold text-white/85">
              Tiến độ xem: <strong className="text-[#FCD98D]">{formatPercentVN(progressPct, 0)}</strong>{' '}
              / {mandatoryVideoMinPct}%
            </span>
          )}
        </div>
      </div>

      <div className="relative aspect-video w-full bg-gradient-to-br from-[#0F2447] via-[#153466] to-[#0B172B]">
        {antiSkipAlert ? (
          <div
            role="alert"
            className="absolute left-4 right-4 top-4 z-20 flex items-center gap-2 rounded-[10px] border border-accent/60 bg-[#1B2A4A]/95 px-3.5 py-2.5 text-[12.5px] font-medium text-[#FFE6B0] shadow-lg"
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-accent" />
            <span>{antiSkipAlert}</span>
          </div>
        ) : null}

        <video
          ref={videoRef}
          src={videoSourceUrl}
          playsInline
          muted={isMuted}
          className="h-full w-full object-contain"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDurationSeconds(Math.round(dur));
            }
            if (currentTime > 0 && currentTime < dur) {
              e.currentTarget.currentTime = currentTime;
            }
            if (preventFastForward && e.currentTarget.playbackRate > mandatoryMaxPlaybackRate) {
              e.currentTarget.playbackRate = mandatoryMaxPlaybackRate;
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            segmentStartRef.current = videoRef.current?.currentTime ?? currentTimeRef.current;
          }}
          onPause={() => {
            setIsPlaying(false);
            const cur = videoRef.current?.currentTime ?? currentTimeRef.current;
            if (cur > segmentStartRef.current) {
              void sendHeartbeat(segmentStartRef.current, cur, cur);
            }
          }}
          onRateChange={(e) => {
            if (preventFastForward && e.currentTarget.playbackRate > mandatoryMaxPlaybackRate) {
              e.currentTarget.playbackRate = mandatoryMaxPlaybackRate;
              setPlaybackRate(mandatoryMaxPlaybackRate);
              showAntiSkipWarning(
                `Tốc độ phát vượt quá mức cho phép (${mandatoryMaxPlaybackRate.toFixed(1)}x) đã bị đưa về 1.0x.`
              );
            }
          }}
          onSeeking={(e) => {
            const target = e.currentTarget.currentTime;
            if (preventFastForward && !isCompleted && target > maxReachedRef.current + 2) {
              e.currentTarget.currentTime = maxReachedRef.current;
              setCurrentTime(maxReachedRef.current);
              showAntiSkipWarning(
                `Không thể tua vượt mốc đã học (${formatClock(maxReachedRef.current)}).`
              );
            }
          }}
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime;
            if (preventFastForward && !isCompleted && cur > maxReachedRef.current + 3) {
              e.currentTarget.currentTime = maxReachedRef.current;
              return;
            }
            setCurrentTime(cur);
            if (cur > maxReachedRef.current) {
              setMaxReachedSeconds(cur);
            }
            onCurrentTimeChange?.(cur);
          }}
          onEnded={(event) => {
            setIsPlaying(false);
            const end = event.currentTarget.currentTime;
            if (end > segmentStartRef.current) void sendHeartbeat(segmentStartRef.current, end, end);
          }}
          onError={() => {
            setPlaybackFailed(true);
            setIsPlaying(false);
          }}
        />
      </div>

      {/* Thanh điều khiển & Trực quan hóa watched_intervals */}
      <div className="space-y-3 bg-[#0E1A30] px-4 py-3 text-white">
        {/* Timeline Track với các đoạn watched_intervals */}
        <div>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Thanh tiến trình video bài giảng"
            aria-valuemin={0}
            aria-valuemax={durationSeconds}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleTimelineClick}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                attemptSeek(currentTime - 5);
              } else if (e.key === 'ArrowRight') {
                attemptSeek(currentTime + 5);
              }
            }}
            className="group relative h-3 w-full cursor-pointer rounded-full bg-white/15"
          >
            {/* Vùng được phép tua (tới maxReachedSeconds) */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/25"
              style={{ width: `${maxReachedPct}%` }}
            />

            {/* Các đoạn watched_intervals đã được server xác nhận */}
            {watchedIntervals.map(([start, end], idx) => {
              const leftPct = durationSeconds > 0 ? (start / durationSeconds) * 100 : 0;
              const widthPct =
                durationSeconds > 0 ? Math.max(0.5, ((end - start) / durationSeconds) * 100) : 0;
              return (
                <div
                  key={`${start}-${end}-${idx}`}
                  title={`Đã xem: ${formatClock(start)} – ${formatClock(end)}`}
                  className="absolute inset-y-0 rounded-full bg-success/85"
                  style={{
                    left: `${Math.min(100, leftPct)}%`,
                    width: `${Math.min(100 - leftPct, widthPct)}%`,
                  }}
                />
              );
            })}

            {/* Vị trí con trỏ hiện tại */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-accent/80"
              style={{ width: `${currentPct}%` }}
            />
            <div
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow"
              style={{ left: `${currentPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/65">
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-success" />
              Vùng đã xem ({formatPercentVN(progressPct, 0)})
            </span>
            <span className="vbs-tabular">
              {formatClock(currentTime)} / {formatClock(durationSeconds)}
            </span>
          </div>
        </div>

        {/* Hàng nút điều khiển */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-700"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Tạm dừng' : 'Phát'}
            </button>

            <button
              type="button"
              onClick={() => attemptSeek(currentTime - 10)}
              title="Tua lùi 10 giây để ôn lại"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[12px] text-white/90 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              -10s
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-white/90 hover:bg-white/10"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Chọn tốc độ phát */}
            <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-[11.5px]">
              {PLAYBACK_RATES.map((rate) => {
                const lockedRate = preventFastForward && rate > mandatoryMaxPlaybackRate;
                const active = playbackRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleChangeSpeed(rate)}
                    title={
                      lockedRate
                        ? `Khóa tốc độ > ${mandatoryMaxPlaybackRate}x theo quy định ATLĐ`
                        : `Tốc độ phát ${rate}x`
                    }
                    className={cn(
                      'rounded-md px-2 py-1 font-semibold transition-colors',
                      active
                        ? 'bg-brand text-white'
                        : lockedRate
                          ? 'cursor-not-allowed text-white/30'
                          : 'text-white/80 hover:bg-white/10'
                    )}
                  >
                    {rate}x
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleFullscreen}
              title="Toàn màn hình"
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-white/90 hover:bg-white/10"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>


        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11.5px]">
          <div className="flex items-center gap-2 text-white/75">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            <span>
              {isSyncing
                ? 'Đang lưu tiến độ…'
                : 'Tự động lưu tiến độ sau mỗi 10 giây phát'}
            </span>
          </div>

          {lastSyncedAt && <span>Đã lưu lúc {lastSyncedAt}</span>}
        </div>
      </div>
    </div>
  );
}
