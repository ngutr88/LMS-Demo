import type { ChildProcess } from 'node:child_process';
import type { DataScope, PermissionCode, RoleCode } from '@lms/shared-types';
import type { LmsStoreService } from '../../storage/lms-store.service';
import { startExamTiming } from '../../modules/exams/exam-timing';
import { AppException } from '../exceptions/app.exception';

const batchSize = 64;
// Set only by the worker's internal IPC adapter, never from HTTP headers.
export const examAccessSnapshot = Symbol('examAccessSnapshot');
export const examScopes = Symbol('examScopes');
export type ExamScopes = Partial<Record<PermissionCode, DataScope>>;

type Organization = { id: string; name: string; materializedPath: string };
// Chỉ tồn tại khi dựng một lô đồng bộ. V8 chuyển cùng một tham chiếu
// một lần dù cả lô có chung đơn vị và vai trò. Không giữ dữ liệu qua lô.
export class ExamAccessBatch {
  readonly organizations = new Map<string, Organization | undefined>();
  readonly scopes = new Map<RoleCode, ExamScopes>();
}

// Use the same coordinator state as the admin API. Only copy the fields used
// by the two guards, never password hashes, MFA secrets or refresh tokens.
export function snapshot(store: LmsStoreService, id: string, batch?: ExamAccessBatch) {
  const user = store.findUserRecordById(id);
  if (!user || user.id !== id || user.deletedAt) return null;
  const { username, fullName, orgId, hrSynced, authSource, status, lockedUntil } = user;
  const permissions: Partial<Record<RoleCode, ExamScopes>> = {};
  const orgIds = new Set([orgId]);
  const roleAssignments = user.roleAssignments.map(({ role, scopedOrgId }) => {
    if (scopedOrgId) orgIds.add(scopedOrgId);
    let scopes = batch?.scopes.get(role);
    if (!scopes) {
      scopes = {
        COURSE_LEARN: store.getLivePermissionScope(role, 'COURSE_LEARN'),
        EXAM_MANAGE: store.getLivePermissionScope(role, 'EXAM_MANAGE'),
        EXAM_PROCTOR: store.getLivePermissionScope(role, 'EXAM_PROCTOR'),
      };
      batch?.scopes.set(role, scopes);
    }
    permissions[role] = scopes;
    return { role, scopedOrgId };
  });
  const organizations = Array.from(orgIds, orgId => {
    if (batch?.organizations.has(orgId)) return batch.organizations.get(orgId);
    const org = store.getOrganizationById(orgId);
    const value = org && { id: org.id, name: org.name, materializedPath: org.materializedPath };
    batch?.organizations.set(orgId, value);
    return value;
  });
  return {
    user: { id, username, fullName, orgId, hrSynced, authSource, status, lockedUntil, roleAssignments },
    organizations, permissions,
  };
}

export type ExamAccessSnapshot = ReturnType<typeof snapshot>;
type Query = { type: 'exam-access'; id: number; subjects: string[] };
type Reply = { type: 'exam-access-result'; id: number; items?: ExamAccessSnapshot[] };

export function attachExamAccess(child: ChildProcess, store: LmsStoreService) {
  function receive(msg: Query) {
    if (msg?.type !== 'exam-access' || !Number.isSafeInteger(msg.id) ||
        !Array.isArray(msg.subjects) || msg.subjects.length > batchSize) return;
    const endBatch = startExamTiming('access.batch');
    const reply: Reply = { type: 'exam-access-result', id: msg.id };
    try {
      const batch = msg.subjects.length > 1 ? new ExamAccessBatch() : undefined;
      reply.items = msg.subjects.map(subject => snapshot(store, subject, batch));
    } catch { /* Missing items cause the entire batch to fail closed. */ }
    try {
      child.send(reply, () => { /* The worker times out on delivery failure. */ });
    } catch { /* Worker disconnected. */ }
    finally { endBatch?.(); }
  }
  child.on('message', receive);
  child.once('exit', () => child.off('message', receive));
}

type Lookup = { subject: string; resolve: (value: ExamAccessSnapshot) => void; reject: (err: Error) => void };
const unavailable = () => new AppException('INTERNAL_SERVER_ERROR', 'Tạm thời không xác minh được quyền thi.', undefined, 503);

// Only verified JWT subjects enter this queue. Replies are matched by batch
// and subject. Never use the startup snapshot if the coordinator is down.
export class ExamAccessLookup {
  private sequence = 0;
  private inFlight = 0;
  private readonly pending = new Map<number, (items?: ExamAccessSnapshot[]) => void>();
  private readonly queue: Lookup[] = [];
  private scheduled = false;

  constructor(private readonly channel: NodeJS.Process = process) {
    channel.on('message', this.receive);
    channel.once('disconnect', this.close);
  }

  private readonly receive = (msg: Reply) => {
    if (msg?.type === 'exam-access-result') this.pending.get(msg.id)?.(msg.items);
  };

  private readonly close = () => {
    this.channel.off('message', this.receive);
    for (const finish of this.pending.values()) finish();
    for (const task of this.queue.splice(0)) task.reject(unavailable());
  };

  lookup(subject: string): Promise<ExamAccessSnapshot> {
    if (!this.channel.connected || !this.channel.send || this.queue.length + this.inFlight >= 1024) {
      return Promise.reject(unavailable());
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ subject, resolve, reject });
      // Khi cả phòng vào cùng lúc, đừng chờ Node đọc hết socket mới hỏi quyền.
      if (this.queue.length === batchSize) this.flush();
      else if (!this.scheduled) {
        this.scheduled = true;
        setImmediate(() => {
          this.scheduled = false;
          this.flush();
        });
      }
    });
  }

  private flush() {
    while (this.queue.length) {
      const batch = this.queue.splice(0, batchSize);
      this.inFlight += batch.length;
      const id = ++this.sequence;
      const finish = (items?: ExamAccessSnapshot[]) => {
        if (!this.pending.delete(id)) return;
        this.inFlight -= batch.length;
        clearTimeout(timer);
        const complete = Array.isArray(items) && items.length === batch.length;
        batch.forEach((task, i) => {
          const item = complete ? items[i] : undefined;
          if (item === null || item?.user?.id === task.subject) task.resolve(item);
          else task.reject(unavailable());
        });
      };
      const timer = setTimeout(finish, 5000);
      this.pending.set(id, finish);
      const query: Query = { type: 'exam-access', id, subjects: batch.map(task => task.subject) };
      try {
        this.channel.send!(query, err => { if (err) finish(); });
      } catch { finish(); }
    }
  }
}
