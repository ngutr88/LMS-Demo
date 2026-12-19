import { Global, Injectable, Module } from '@nestjs/common';
import {
  AuditAction,
  AuditCategory,
  AuditLogDto,
  AuditLogQueryParams,
  AuditOutcome,
  PaginationMeta,
} from '@lms/shared-types';
import { matchesSearchVN } from '@lms/design-tokens';
import { computeAuditIntegrityHash } from '../../common/crypto.util';
import { LmsStoreService } from '../../storage/lms-store.service';
import { AUDIT_GENESIS_HASH } from '../../storage/seed-data';
import { forwardWorkerAudit } from './exam-audit-ipc';

export interface AuditActorContext {
  actorId: string | null;
  actorUsername: string;
  actorFullName?: string | null;
  actorOrgId: string | null;
  actorOrgName?: string | null;
  ipAddress: string;
  userAgent: string | null;
}

export interface AppendAuditLogInput extends AuditActorContext {
  category: AuditCategory;
  action: AuditAction;
  targetType: string;
  targetId: string;
  targetLabel: string;
  changesDiff?: Record<string, unknown> | null;
  outcome: AuditOutcome;
}

/**
 * Dịch vụ Nhật ký Kiểm toán Bất biến (Immutable Audit Log — FR-ADM-06 & ATTT Cấp độ 2).
 * TUYỆT ĐỐI chỉ có các phương thức append / query / exportCsv / verifyChainIntegrity.
 * KHÔNG tồn tại bất kỳ phương thức sửa (update) hoặc xóa (delete/clear) bản ghi log nào!
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly store: LmsStoreService) {}

  // Interceptor chỉ cần biết đã ghi thành công, tránh gửi lại toàn bộ bản ghi qua IPC.
  public append(input: AppendAuditLogInput, ackOnly: true): Promise<void>;
  public append(input: AppendAuditLogInput): Promise<AuditLogDto>;
  public async append(input: AppendAuditLogInput, ackOnly = false): Promise<AuditLogDto | void> {
    if (process.env.EXAM_WORKER_INDEX) {
      return ackOnly ? forwardWorkerAudit(input, true) : forwardWorkerAudit(input);
    }
    const entry = this.store.appendAuditRecord({
      actorId: input.actorId,
      actorUsername: input.actorUsername,
      actorFullName: input.actorFullName ?? null,
      actorOrgId: input.actorOrgId,
      actorOrgName: input.actorOrgName ?? null,
      category: input.category,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      ipAddress: input.ipAddress || '127.0.0.1',
      userAgent: input.userAgent ?? null,
      changesDiff: input.changesDiff ?? null,
      outcome: input.outcome,
    });
    if (!ackOnly) return entry;
    await entry;
  }

  private filterLogs(params: AuditLogQueryParams): AuditLogDto[] {
    const snapshot = this.store.getAuditRecordsSnapshot();
    let fromMs: number | null = null;
    let toMs: number | null = null;

    if (params.from) {
      const d = new Date(params.from);
      if (!Number.isNaN(d.getTime())) {
        fromMs = d.getTime();
      }
    }
    if (params.to) {
      const rawTo = params.to.trim();
      const d = /^\d{4}-\d{2}-\d{2}$/.test(rawTo)
        ? new Date(`${rawTo}T23:59:59.999Z`)
        : new Date(rawTo);
      if (!Number.isNaN(d.getTime())) {
        toMs = d.getTime();
      }
    }

    const actorFilter = params.actor?.trim().toLocaleLowerCase('vi');
    const searchQuery = params.search?.trim();

    const matched: Array<{ item: AuditLogDto; index: number }> = [];
    for (let idx = 0; idx < snapshot.length; idx++) {
      const log = snapshot[idx];
      if (params.category && log.category !== params.category) continue;
      if (params.action && log.action !== params.action) continue;
      if (params.outcome && log.outcome !== params.outcome) continue;

      if (actorFilter) {
        const actorHaystack = [
          log.actorId ?? '',
          log.actorUsername,
          log.actorFullName ?? '',
        ]
          .join(' ')
          .toLocaleLowerCase('vi');
        if (!actorHaystack.includes(actorFilter) && !matchesSearchVN(actorHaystack, actorFilter)) {
          continue;
        }
      }

      if (fromMs !== null || toMs !== null) {
        const ts = new Date(log.createdAt).getTime();
        if (fromMs !== null && ts < fromMs) continue;
        if (toMs !== null && ts > toMs) continue;
      }

      if (searchQuery) {
        const haystack = [
          log.actorUsername,
          log.actorFullName ?? '',
          log.actorOrgName ?? '',
          log.category,
          log.action,
          log.targetType,
          log.targetId,
          log.targetLabel,
          log.ipAddress,
        ].join(' ');
        const lowerHay = haystack.toLocaleLowerCase('vi');
        const lowerQuery = searchQuery.toLocaleLowerCase('vi');
        if (!lowerHay.includes(lowerQuery) && !matchesSearchVN(haystack, searchQuery)) {
          continue;
        }
      }

      matched.push({ item: log, index: idx });
    }

    // Sắp xếp mới nhất lên đầu (createdAt DESC, index DESC)
    matched.sort((a, b) => {
      const diff = new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime();
      if (diff !== 0) return diff;
      return b.index - a.index;
    });

    return matched.map((m) => m.item);
  }

  public async query(
    params: AuditLogQueryParams = {},
  ): Promise<{ items: AuditLogDto[]; meta: PaginationMeta }> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(params.limit) || 20));

    const filtered = this.filterLogs(params);
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const offset = (page - 1) * limit;
    const items = filtered.slice(offset, offset + limit);

    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
      },
    };
  }

  public async exportCsv(
    params: AuditLogQueryParams,
    actor: AuditActorContext,
  ): Promise<string> {
    // Bản thân thao tác xuất nhật ký kiểm toán bắt buộc phải tự ghi 1 bản ghi action = 'EXPORT'
    await this.append({
      ...actor,
      category: 'SYSTEM',
      action: 'EXPORT',
      targetType: 'AUDIT_LOG',
      targetId: 'audit_logs_csv',
      targetLabel: 'Xuất báo cáo nhật ký kiểm toán hệ thống định dạng CSV (ATTT Cấp độ 2)',
      changesDiff: {
        summary: 'Quản trị viên kết xuất tệp CSV nhật ký kiểm toán.',
        after: { filters: params },
      },
      outcome: 'SUCCESS',
    });

    const rows = this.filterLogs(params);
    const escapeCsv = (val: unknown): string => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'id',
      'createdAt',
      'actorUsername',
      'actorFullName',
      'actorOrgName',
      'category',
      'action',
      'targetType',
      'targetId',
      'targetLabel',
      'ipAddress',
      'outcome',
      'integrityHash',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          escapeCsv(r.id),
          escapeCsv(r.createdAt),
          escapeCsv(r.actorUsername),
          escapeCsv(r.actorFullName),
          escapeCsv(r.actorOrgName),
          escapeCsv(r.category),
          escapeCsv(r.action),
          escapeCsv(r.targetType),
          escapeCsv(r.targetId),
          escapeCsv(r.targetLabel),
          escapeCsv(r.ipAddress),
          escapeCsv(r.outcome),
          escapeCsv(r.integrityHash),
        ].join(','),
      );
    }

    return lines.join('\n');
  }

  public verifyChainIntegrity(): { valid: boolean; totalChecked: number; brokenAtId?: string } {
    const snapshot = this.store.getAuditRecordsSnapshot();
    let prevHash = AUDIT_GENESIS_HASH;

    for (const entry of snapshot) {
      const expected = computeAuditIntegrityHash({
        previousHash: prevHash,
        id: entry.id,
        createdAt: entry.createdAt,
        actorId: entry.actorId,
        actorUsername: entry.actorUsername,
        category: entry.category,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        outcome: entry.outcome,
        changesDiff: entry.changesDiff,
      });
      if (entry.integrityHash !== expected) {
        return { valid: false, totalChecked: snapshot.length, brokenAtId: entry.id };
      }
      prevHash = expected;
    }

    return { valid: true, totalChecked: snapshot.length };
  }
}

@Global()
@Module({
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditModule {}
