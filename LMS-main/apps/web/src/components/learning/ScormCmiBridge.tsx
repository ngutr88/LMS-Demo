'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Layers,
  RefreshCw,
} from 'lucide-react';
import { apiClient, isLmsApiError } from '@lms/api-client';
import {
  SCORM_VERSION_LABELS_VN,
  type LearningLessonDto,
  type LearningLessonMaterialDto,
  type ScormCommitResponseDto,
  type ScormVersion,
} from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/stores/toast-store';

export interface ScormCmiBridgeProps {
  enrollmentId: string;
  lesson: LearningLessonDto;
  material: LearningLessonMaterialDto;
  onProgressUpdated: (response: ScormCommitResponseDto) => void;
}

interface Scorm12Api {
  LMSInitialize: (param?: string) => string;
  LMSFinish: (param?: string) => string;
  LMSGetValue: (element: string) => string;
  LMSSetValue: (element: string, value: string) => string;
  LMSCommit: (param?: string) => string;
  LMSGetLastError: () => string;
  LMSGetErrorString: (code: string) => string;
  LMSGetDiagnostic: (code: string) => string;
}

interface Scorm2004Api {
  Initialize: (param?: string) => string;
  Terminate: (param?: string) => string;
  GetValue: (element: string) => string;
  SetValue: (element: string, value: string) => string;
  Commit: (param?: string) => string;
  GetLastError: () => string;
  GetErrorString: (code: string) => string;
  GetDiagnostic: (code: string) => string;
}

declare global {
  interface Window {
    API?: Scorm12Api;
    API_1484_11?: Scorm2004Api;
  }
}

function getStatusBadgeMeta(status: string | null | undefined): {
  label: string;
  variant: 'success' | 'warning' | 'brand' | 'danger' | 'neutral';
} {
  const normalized = (status ?? '').toLowerCase();
  if (normalized === 'completed' || normalized === 'passed') {
    return { label: normalized === 'passed' ? 'Đạt (Passed)' : 'Hoàn thành (Completed)', variant: 'success' };
  }
  if (normalized === 'failed') {
    return { label: 'Chưa đạt (Failed)', variant: 'danger' };
  }
  if (normalized === 'incomplete' || normalized === 'browsed') {
    return { label: 'Đang học (Incomplete)', variant: 'warning' };
  }
  return { label: 'Chưa khởi tạo', variant: 'neutral' };
}

export function ScormCmiBridge({
  enrollmentId,
  lesson,
  material,
  onProgressUpdated,
}: ScormCmiBridgeProps) {
  const scormVersion: ScormVersion = useMemo(() => {
    if (material.scormVersion) return material.scormVersion;
    if (material.materialType === 'SCORM_2004') return 'SCORM_2004';
    return 'SCORM_12';
  }, [material.materialType, material.scormVersion]);

  const initialCmi = useMemo<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    const saved = material.scormState?.cmiData ?? {};
    for (const [k, v] of Object.entries(saved)) {
      if (v !== null && v !== undefined) {
        base[k] = String(v);
      }
    }
    if (material.scormState?.lessonStatus) {
      const isSuccessStatus = ['passed', 'failed'].includes(material.scormState.lessonStatus);
      const statusKey = scormVersion === 'SCORM_12' ? 'cmi.core.lesson_status'
        : isSuccessStatus ? 'cmi.success_status' : 'cmi.completion_status';
      base[statusKey] ??= material.scormState.lessonStatus;
    }
    if (material.scormState?.lessonLocation) {
      base[scormVersion === 'SCORM_12' ? 'cmi.core.lesson_location' : 'cmi.location'] ??= material.scormState.lessonLocation;
    }
    if (typeof material.scormState?.scoreRaw === 'number') {
      base[scormVersion === 'SCORM_12' ? 'cmi.core.score.raw' : 'cmi.score.raw'] ??= String(material.scormState.scoreRaw);
    }
    if (material.scormState?.suspendData) {
      base['cmi.suspend_data'] = material.scormState.suspendData;
    }
    return base;
  }, [material.scormState, scormVersion]);

  const cmiBufferRef = useRef<Record<string, string>>({ ...initialCmi });
  const dirtyRef = useRef<boolean>(false);

  const [lessonStatus, setLessonStatus] = useState<string>(
    material.scormState?.lessonStatus ?? 'not attempted'
  );
  const [lessonLocation, setLessonLocation] = useState<string>(
    material.scormState?.lessonLocation ?? ''
  );
  const [scoreRaw, setScoreRaw] = useState<number | null>(
    typeof material.scormState?.scoreRaw === 'number' ? material.scormState.scoreRaw : null
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const savingRef = useRef(false);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const commitToServer = useCallback(
    async (silent = true) => {
      if (savingRef.current || !dirtyRef.current) return;
      savingRef.current = true;
      setIsSyncing(true);
      try {
        // A SCO can keep writing while a previous commit is awaiting the server.
        do {
          dirtyRef.current = false;
          const res = await apiClient.commitScormCmi({
            enrollmentId,
            lessonId: lesson.id,
            materialId: material.materialId,
            scormVersion,
            cmiData: { ...cmiBufferRef.current },
          });
          if (!dirtyRef.current) {
            const attempt = res.data.scormAttempt;
            setLessonStatus(attempt.lessonStatus ?? 'not attempted');
            setLessonLocation(attempt.lessonLocation ?? '');
            setScoreRaw(attempt.scoreRaw);
          }
          setLastSyncTime(new Date().toLocaleTimeString('vi-VN'));
          setSyncError(null);
          onProgressUpdated(res.data);
        } while (dirtyRef.current);
        setHasChanges(false);
        if (!silent) toast.success('Đã lưu tiến độ học liệu');
      } catch (error) {
        dirtyRef.current = true;
        setSyncError(isLmsApiError(error) ? error.message : 'Chưa lưu được tiến độ học liệu. Hệ thống sẽ thử lại.');
      } finally {
        savingRef.current = false;
        setIsSyncing(false);
      }
    },
    [enrollmentId, lesson.id, material.materialId, onProgressUpdated, scormVersion]
  );

  // Gắn SCORM 1.2 (window.API) & SCORM 2004 (window.API_1484_11) vào cửa sổ cha
  useEffect(() => {
    const setCmiValue = (element: string, value: string): string => {
      cmiBufferRef.current[element] = String(value);
      dirtyRef.current = true;
      setHasChanges(true);

      if (
        element === 'cmi.core.lesson_status' ||
        element === 'cmi.completion_status' ||
        element === 'cmi.success_status'
      ) {
        setLessonStatus(String(value));
      } else if (element === 'cmi.core.lesson_location' || element === 'cmi.location') {
        setLessonLocation(String(value));
      } else if (element === 'cmi.core.score.raw' || element === 'cmi.score.raw') {
        const num = Number(value);
        if (Number.isFinite(num)) {
          setScoreRaw(num);
        }
      }
      return 'true';
    };

    const getCmiValue = (element: string): string => {
      return cmiBufferRef.current[element] ?? '';
    };

    const scorm12: Scorm12Api = {
      LMSInitialize: () => 'true',
      LMSFinish: () => {
        void commitToServer();
        return 'true';
      },
      LMSGetValue: getCmiValue,
      LMSSetValue: setCmiValue,
      LMSCommit: () => {
        void commitToServer();
        return 'true';
      },
      LMSGetLastError: () => '0',
      LMSGetErrorString: () => 'No error',
      LMSGetDiagnostic: () => '',
    };

    const scorm2004: Scorm2004Api = {
      Initialize: () => 'true',
      Terminate: () => {
        void commitToServer();
        return 'true';
      },
      GetValue: getCmiValue,
      SetValue: setCmiValue,
      Commit: () => {
        void commitToServer();
        return 'true';
      },
      GetLastError: () => '0',
      GetErrorString: () => 'No error',
      GetDiagnostic: () => '',
    };

    window.API = scorm12;
    window.API_1484_11 = scorm2004;
    setRuntimeReady(true);

    // Đồng bộ định kỳ mỗi 15 giây nếu có dữ liệu thay đổi từ iframe SCORM
    const flushTimer = window.setInterval(() => {
      if (dirtyRef.current) {
        void commitToServer();
      }
    }, 15000);

    return () => {
      window.clearInterval(flushTimer);
      if (dirtyRef.current) void commitToServer();
      delete window.API;
      delete window.API_1484_11;
    };
  }, [commitToServer]);

  const launchUrl = material.scormLaunchUrl;
  const statusMeta = getStatusBadgeMeta(lessonStatus);

  return (
    <div className="overflow-hidden rounded-[12px] border border-vbs-border bg-vbs-surface">
      {/* Thanh trạng thái SCORM CMI */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-vbs-border bg-vbs-surface2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">
            <Layers className="h-3.5 w-3.5" />
            {SCORM_VERSION_LABELS_VN[scormVersion]}
          </Badge>
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          {scoreRaw !== null ? (
            <Badge variant="accent">Điểm CMI: {formatNumberVN(scoreRaw, 1)}/100</Badge>
          ) : null}
          {lessonLocation ? (
            <span className="text-[12px] text-vbs-muted">
              Vị trí: <code className="text-[11.5px] font-semibold text-brand">{lessonLocation}</code>
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastSyncTime ? (
            <span className="text-[11.5px] text-vbs-faint">Đồng bộ lúc {lastSyncTime}</span>
          ) : null}
          <button
            type="button"
            disabled={isSyncing || !hasChanges}
            onClick={() => void commitToServer(false)}
            className="vbs-btn vbs-btn-secondary px-2.5 py-1 text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Đồng bộ CMI
          </button>
        </div>
      </div>

      {/* Khung chạy gói SCORM */}
      {runtimeReady && launchUrl ? (
        <div className="relative aspect-video w-full bg-white">
          <iframe
            title={`Gói học liệu ${SCORM_VERSION_LABELS_VN[scormVersion]} - ${material.title}`}
            src={launchUrl}
            sandbox="allow-scripts allow-same-origin allow-forms"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <p className="p-6 text-sm text-vbs-muted">
          {launchUrl ? 'Đang mở học liệu…' : 'Học liệu SCORM chưa có nội dung để mở.'}
        </p>
      )}
      {syncError && <p role="alert" className="px-4 py-2 text-sm text-danger">{syncError}</p>}
    </div>
  );
}
