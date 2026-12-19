import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { AUDITABLE_METADATA_KEY } from '../constants';
import { AuditableMetadata, AuthenticatedUserContext } from '../decorators';
import { buildAuditActorFromRequest } from '../request-context.util';
import { AuditLogService } from '../../modules/audit/audit-log.service';
import { LmsStoreService } from '../../storage/lms-store.service';

function extractTargetIdFromResult(result: unknown): string | null {
  if (!result || typeof result !== 'object') {
    return null;
  }
  const obj = result as Record<string, unknown>;
  if (typeof obj.id === 'string' && obj.id.trim().length > 0) {
    return obj.id.trim();
  }
  if (obj.data && typeof obj.data === 'object') {
    const nested = obj.data as Record<string, unknown>;
    if (typeof nested.id === 'string' && nested.id.trim().length > 0) {
      return nested.id.trim();
    }
  }
  return null;
}

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditLogInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogService: AuditLogService,
    private readonly store: LmsStoreService,
  ) {}

  private resolveTargetId(
    req: Request & { auth?: AuthenticatedUserContext },
    meta: AuditableMetadata,
    result?: unknown,
  ): string {
    // Khi tạo bản ghi con, :id trên URL là mã bản ghi cha.
    if (meta.targetIdFromResultKey && result && typeof result === 'object') {
      const data = 'data' in result ? result.data : result;
      if (data && typeof data === 'object') {
        const id = extractTargetIdFromResult((data as Record<string, unknown>)[meta.targetIdFromResultKey]);
        if (id) return id;
      }
    }
    const paramName = meta.targetIdParam ?? 'id';
    const paramValue = req.params?.[paramName];
    if (typeof paramValue === 'string' && paramValue.trim().length > 0) {
      return paramValue.trim();
    }

    const fromResult = extractTargetIdFromResult(result);
    if (fromResult) {
      return fromResult;
    }

    if (req.auth?.userId && req.path.includes('/me')) {
      return req.auth.userId;
    }

    return req.path;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.getAllAndOverride<AuditableMetadata | undefined>(
      AUDITABLE_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!meta) {
      return next.handle();
    }

    const req = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthenticatedUserContext; auditLogged?: boolean }>();

    const auditCountBefore = this.store.getAuditRecordCount();

    const alreadyLoggedManually = (): boolean => {
      if (req.auditLogged) {
        return true;
      }
      // Nhật ký của yêu cầu đồng thời không được làm mất bản ghi tự động.
      if (meta.automaticOnly) return false;
      return this.store.getAuditRecordCount() > auditCountBefore;
    };

    return next.handle().pipe(
      tap({
        next: (result: unknown) => {
          // Nếu tầng Service đã tự ghi AuditLog chi tiết kèm changesDiff cho request này thì không ghi trùng
          if (alreadyLoggedManually()) {
            return;
          }
          req.auditLogged = true;
          const targetId = this.resolveTargetId(req, meta, result);

          void this.auditLogService
            .append({
              ...buildAuditActorFromRequest(req),
              category: meta.category,
              action: meta.action,
              targetType: meta.targetType,
              targetId,
              targetLabel: meta.label ?? `${meta.action} ${meta.targetType}`,
              changesDiff: null,
              outcome: 'SUCCESS',
            }, true)
            .catch((appendErr: unknown) => {
              this.logger.error(
                `Không thể ghi AuditLog tự động cho ${req.method} ${req.path}: ${
                  appendErr instanceof Error ? appendErr.message : String(appendErr)
                }`,
              );
            });
        },
        error: (err: unknown) => {
          if (meta.logOnError === false || alreadyLoggedManually()) {
            return;
          }
          req.auditLogged = true;
          const errMessage = err instanceof Error ? err.message : 'Thao tác thất bại';
          const targetId = this.resolveTargetId(req, meta);

          void this.auditLogService
            .append({
              ...buildAuditActorFromRequest(req),
              category: meta.category,
              action: meta.action,
              targetType: meta.targetType,
              targetId,
              targetLabel: `${meta.label ?? `${meta.action} ${meta.targetType}`} — Thất bại`,
              changesDiff: { summary: errMessage },
              outcome: 'FAILURE',
            }, true)
            .catch((appendErr: unknown) => {
              this.logger.error(
                `Không thể ghi AuditLog lỗi cho ${req.method} ${req.path}: ${
                  appendErr instanceof Error ? appendErr.message : String(appendErr)
                }`,
              );
            });
        },
      }),
    );
  }
}
