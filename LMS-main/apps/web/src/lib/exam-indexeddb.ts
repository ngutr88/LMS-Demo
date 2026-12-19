import { apiClient, isLmsApiError } from '@lms/api-client';
import type { SaveExamAnswersResponseDto } from '@lms/shared-types';

export const EXAM_BUFFER_DB_NAME = 'vbs_lms_exam_buffer_v1';
export const EXAM_BUFFER_DB_VERSION = 1;
export const EXAM_BUFFER_STORE_NAME = 'attempt_buffers';

export interface ExamAttemptBufferRecord {
  attemptId: string;
  sessionId?: string;
  answers: Record<string, unknown>;
  flaggedQuestionIds: string[];
  pendingSync: boolean;
  updatedAt: string;
  lastSyncedAt?: string | null;
}

export interface ExamResyncBatchResult {
  syncedAttemptIds: string[];
  failedAttemptIds: string[];
  responses: Record<string, SaveExamAnswersResponseDto>;
}

const TERMINAL_SYNC_ERROR_CODES = new Set<string>([
  'EXAM_ATTEMPT_ALREADY_SUBMITTED',
  'EXAM_TIME_EXPIRED',
  'EXAM_ATTEMPT_SUSPENDED',
  'RESOURCE_NOT_FOUND',
  'RESOURCE_CONFLICT',
]);

/**
 * Bộ nhớ đệm dự phòng an toàn trong RAM khi trình duyệt khóa IndexedDB
 * (chế độ ẩn danh nghiêm ngặt, GPO doanh nghiệp hoặc môi trường SSR).
 */
const memoryFallbackStore = new Map<string, ExamAttemptBufferRecord>();
let idbPermanentlyUnavailable = false;
let dbOpenPromise: Promise<IDBDatabase | null> | null = null;
let resyncInFlight: Promise<ExamResyncBatchResult> | null = null;

function cloneBufferRecord(record: ExamAttemptBufferRecord): ExamAttemptBufferRecord {
  let clonedAnswers: Record<string, unknown> = { ...record.answers };
  try {
    clonedAnswers = JSON.parse(JSON.stringify(record.answers ?? {})) as Record<string, unknown>;
  } catch {
    clonedAnswers = { ...record.answers };
  }
  return {
    attemptId: record.attemptId,
    sessionId: record.sessionId,
    answers: clonedAnswers,
    flaggedQuestionIds: Array.isArray(record.flaggedQuestionIds)
      ? Array.from(new Set(record.flaggedQuestionIds))
      : [],
    pendingSync: Boolean(record.pendingSync),
    updatedAt: record.updatedAt,
    lastSyncedAt: record.lastSyncedAt ?? null,
  };
}

function openExamBufferDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || idbPermanentlyUnavailable) {
    return Promise.resolve(null);
  }
  if (typeof window.indexedDB === 'undefined' || !window.indexedDB) {
    idbPermanentlyUnavailable = true;
    return Promise.resolve(null);
  }
  if (dbOpenPromise) {
    return dbOpenPromise;
  }

  dbOpenPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(EXAM_BUFFER_DB_NAME, EXAM_BUFFER_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(EXAM_BUFFER_STORE_NAME)) {
          const store = db.createObjectStore(EXAM_BUFFER_STORE_NAME, {
            keyPath: 'attemptId',
          });
          store.createIndex('by_pending_sync', 'pendingSync', { unique: false });
          store.createIndex('by_updated_at', 'updatedAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbOpenPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        idbPermanentlyUnavailable = true;
        dbOpenPromise = null;
        resolve(null);
      };

      request.onblocked = () => {
        dbOpenPromise = null;
        resolve(null);
      };
    } catch {
      idbPermanentlyUnavailable = true;
      dbOpenPromise = null;
      resolve(null);
    }
  });

  return dbOpenPromise;
}

export function isIndexedDbFallbackMode(): boolean {
  return idbPermanentlyUnavailable;
}

/**
 * Đọc bản ghi đệm của một lượt thi từ IndexedDB (hoặc bộ đệm RAM dự phòng).
 */
export async function getExamAttemptBuffer(
  attemptId: string
): Promise<ExamAttemptBufferRecord | null> {
  if (!attemptId) return null;
  const memRecord = memoryFallbackStore.get(attemptId) ?? null;
  const db = await openExamBufferDb();
  if (!db) {
    return memRecord ? cloneBufferRecord(memRecord) : null;
  }

  return new Promise<ExamAttemptBufferRecord | null>((resolve) => {
    try {
      const tx = db.transaction(EXAM_BUFFER_STORE_NAME, 'readonly');
      const store = tx.objectStore(EXAM_BUFFER_STORE_NAME);
      const req = store.get(attemptId);

      req.onsuccess = () => {
        const idbRecord = (req.result as ExamAttemptBufferRecord | undefined) ?? null;
        if (idbRecord && memRecord) {
          const newer =
            Date.parse(memRecord.updatedAt) > Date.parse(idbRecord.updatedAt)
              ? memRecord
              : idbRecord;
          memoryFallbackStore.set(attemptId, cloneBufferRecord(newer));
          resolve(cloneBufferRecord(newer));
          return;
        }
        const chosen = idbRecord ?? memRecord;
        if (chosen) {
          memoryFallbackStore.set(attemptId, cloneBufferRecord(chosen));
          resolve(cloneBufferRecord(chosen));
        } else {
          resolve(null);
        }
      };

      req.onerror = () => {
        resolve(memRecord ? cloneBufferRecord(memRecord) : null);
      };
    } catch {
      resolve(memRecord ? cloneBufferRecord(memRecord) : null);
    }
  });
}

/**
 * Lưu tức thì trạng thái bài làm `{ answers, flaggedQuestionIds, pendingSync, updatedAt }`
 * vào IndexedDB (`vbs_lms_exam_buffer_v1`) và bản sao dự phòng trong RAM.
 */
export async function saveExamAttemptBuffer(input: {
  attemptId: string;
  sessionId?: string;
  answers: Record<string, unknown>;
  flaggedQuestionIds: string[];
  pendingSync: boolean;
  updatedAt?: string;
  lastSyncedAt?: string | null;
}): Promise<ExamAttemptBufferRecord> {
  const existing = memoryFallbackStore.get(input.attemptId);
  const record = cloneBufferRecord({
    attemptId: input.attemptId,
    sessionId: input.sessionId ?? existing?.sessionId,
    answers: input.answers,
    flaggedQuestionIds: input.flaggedQuestionIds,
    pendingSync: input.pendingSync,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    lastSyncedAt: input.lastSyncedAt ?? existing?.lastSyncedAt ?? null,
  });

  memoryFallbackStore.set(record.attemptId, record);

  const db = await openExamBufferDb();
  if (!db) {
    return cloneBufferRecord(record);
  }

  return new Promise<ExamAttemptBufferRecord>((resolve) => {
    try {
      const tx = db.transaction(EXAM_BUFFER_STORE_NAME, 'readwrite');
      const store = tx.objectStore(EXAM_BUFFER_STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(cloneBufferRecord(record));
      req.onerror = () => resolve(cloneBufferRecord(record));
    } catch {
      resolve(cloneBufferRecord(record));
    }
  });
}

/**
 * Đánh dấu bản ghi đệm đã được đồng bộ thành công lên Server.
 * Chỉ hạ cờ `pendingSync = false` nếu thí sinh chưa phát sinh thao tác mới hơn `syncedSnapshotUpdatedAt`.
 */
export async function markExamAttemptSynced(
  attemptId: string,
  options?: {
    syncedSnapshotUpdatedAt?: string;
    serverSavedAt?: string;
  }
): Promise<ExamAttemptBufferRecord | null> {
  const current = await getExamAttemptBuffer(attemptId);
  if (!current) return null;

  const snapshotTs = options?.syncedSnapshotUpdatedAt
    ? Date.parse(options.syncedSnapshotUpdatedAt)
    : Number.POSITIVE_INFINITY;
  const currentTs = Date.parse(current.updatedAt);

  const hasNewerLocalEdits =
    Number.isFinite(snapshotTs) && Number.isFinite(currentTs) && currentTs > snapshotTs;

  return saveExamAttemptBuffer({
    attemptId: current.attemptId,
    sessionId: current.sessionId,
    answers: current.answers,
    flaggedQuestionIds: current.flaggedQuestionIds,
    pendingSync: hasNewerLocalEdits,
    updatedAt: current.updatedAt,
    lastSyncedAt: options?.serverSavedAt ?? new Date().toISOString(),
  });
}

/**
 * Xóa bản ghi đệm cục bộ của lượt thi (sau khi đã nộp bài thành công).
 */
export async function clearExamAttemptBuffer(attemptId: string): Promise<void> {
  if (!attemptId) return;
  memoryFallbackStore.delete(attemptId);
  const db = await openExamBufferDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(EXAM_BUFFER_STORE_NAME, 'readwrite');
      const store = tx.objectStore(EXAM_BUFFER_STORE_NAME);
      const req = store.delete(attemptId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Liệt kê toàn bộ lượt thi đang có dữ liệu chờ đồng bộ (`pendingSync === true`).
 */
export async function listPendingExamAttemptBuffers(): Promise<ExamAttemptBufferRecord[]> {
  const merged = new Map<string, ExamAttemptBufferRecord>();

  for (const [id, rec] of memoryFallbackStore.entries()) {
    merged.set(id, cloneBufferRecord(rec));
  }

  const db = await openExamBufferDb();
  if (db) {
    const idbRecords = await new Promise<ExamAttemptBufferRecord[]>((resolve) => {
      try {
        const tx = db.transaction(EXAM_BUFFER_STORE_NAME, 'readonly');
        const store = tx.objectStore(EXAM_BUFFER_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          resolve(Array.isArray(req.result) ? (req.result as ExamAttemptBufferRecord[]) : []);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

    for (const rec of idbRecords) {
      if (!rec?.attemptId) continue;
      const existing = merged.get(rec.attemptId);
      if (!existing || Date.parse(rec.updatedAt) >= Date.parse(existing.updatedAt)) {
        merged.set(rec.attemptId, cloneBufferRecord(rec));
      }
    }
  }

  return Array.from(merged.values())
    .filter((rec) => rec.pendingSync)
    .sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
}

/**
 * Đồng bộ bù hàng loạt toàn bộ các bản ghi `pendingSync: true` lên Server
 * với `syncSource: 'INDEXEDDB_RESYNC'`.
 */
export async function resyncPendingExamAttemptBuffers(options?: {
  attemptIdFilter?: string;
  onAttemptSynced?: (attemptId: string, response: SaveExamAnswersResponseDto) => void;
}): Promise<ExamResyncBatchResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { syncedAttemptIds: [], failedAttemptIds: [], responses: {} };
  }

  if (resyncInFlight) {
    return resyncInFlight;
  }

  resyncInFlight = (async (): Promise<ExamResyncBatchResult> => {
    const pendingList = await listPendingExamAttemptBuffers();
    const targets = options?.attemptIdFilter
      ? pendingList.filter((item) => item.attemptId === options.attemptIdFilter)
      : pendingList;

    const syncedAttemptIds: string[] = [];
    const failedAttemptIds: string[] = [];
    const responses: Record<string, SaveExamAnswersResponseDto> = {};

    for (const item of targets) {
      const hasAnswers = Object.keys(item.answers ?? {}).length > 0;
      const hasFlags = Array.isArray(item.flaggedQuestionIds);
      if (!hasAnswers && !hasFlags) {
        await markExamAttemptSynced(item.attemptId, {
          syncedSnapshotUpdatedAt: item.updatedAt,
        });
        continue;
      }

      try {
        const res = await apiClient.saveExamAnswers(item.attemptId, {
          answers: item.answers ?? {},
          flaggedQuestionIds: item.flaggedQuestionIds ?? [],
          clientTimestamp: item.updatedAt,
          syncSource: 'INDEXEDDB_RESYNC',
        });

        await markExamAttemptSynced(item.attemptId, {
          syncedSnapshotUpdatedAt: item.updatedAt,
          serverSavedAt: res.data.savedAt,
        });

        syncedAttemptIds.push(item.attemptId);
        responses[item.attemptId] = res.data;
        options?.onAttemptSynced?.(item.attemptId, res.data);
      } catch (err) {
        if (isLmsApiError(err) && TERMINAL_SYNC_ERROR_CODES.has(String(err.code))) {
          // Lượt thi đã đóng / đã nộp / bị đình chỉ trên Server -> hạ cờ pendingSync để không lặp vô hạn
          await markExamAttemptSynced(item.attemptId, {
            syncedSnapshotUpdatedAt: item.updatedAt,
          });
        } else {
          failedAttemptIds.push(item.attemptId);
        }
      }
    }

    return {
      syncedAttemptIds,
      failedAttemptIds,
      responses,
    };
  })().finally(() => {
    resyncInFlight = null;
  });

  return resyncInFlight;
}

/**
 * Đăng ký lắng nghe sự kiện `window.addEventListener('online')` để tự động đẩy bù
 * toàn bộ đáp án lưu trong IndexedDB lên Server với `syncSource: 'INDEXEDDB_RESYNC'`.
 */
export function subscribeExamBufferOnlineResync(callbacks?: {
  onOnlineDetected?: () => void;
  onResyncCompleted?: (result: ExamResyncBatchResult) => void;
  attemptIdFilter?: string;
}): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  const handleOnline = () => {
    callbacks?.onOnlineDetected?.();
    void resyncPendingExamAttemptBuffers({
      attemptIdFilter: callbacks?.attemptIdFilter,
    }).then((result) => {
      callbacks?.onResyncCompleted?.(result);
    });
  };

  window.addEventListener('online', handleOnline);
  return () => {
    window.removeEventListener('online', handleOnline);
  };
}
