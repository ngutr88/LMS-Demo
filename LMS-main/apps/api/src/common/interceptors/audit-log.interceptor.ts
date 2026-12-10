import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { AUDITABLE_METADATA_KEY } from '../constants';
import { AuditableMetadata, AuthenticatedUserContext } from '../decorators';
import { buildAuditActorFromRequest } from '../request-context.util';
import { AuditLogService } from '../../modules/audit/audit-log.service';

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogService: AuditLogService,
  ) {}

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

    return next.handle().pipe(
      tap({
        next: (result: unknown) => {
          // Nếu tầng Service đã tự ghi AuditLog chi tiết kèm changesDiff cho request này thì không ghi trùng
          if (req.auditLogged) {
            return;
          }
          const targetId =
            (typeof req.params?.id === 'string' && req.params.id) ||
            (result &&
            typeof result === 'object' &&
            'id' in (result as Record<string, unknown>) &&
            typeof (result as { id: unknown }).id === 'string'
              ? (result as { id: string }).id
              : req.path);

          void this.auditLogService.append({
            ...buildAuditActorFromRequest(req),
            category: meta.category,
            action: meta.action,
            targetType: meta.targetType,
            targetId,
            targetLabel: meta.label ?? `${meta.action} ${meta.targetType}`,
            changesDiff: null,
            outcome: 'SUCCESS',
          });
        },
        error: (err: unknown) => {
          if (req.auditLogged) {
            return;
          }
          const errMessage = err instanceof Error ? err.message : 'Thao tác thất bại';
          void this.auditLogService.append({
            ...buildAuditActorFromRequest(req),
            category: meta.category,
            action: meta.action,
            targetType: meta.targetType,
            targetId: (typeof req.params?.id === 'string' && req.params.id) || req.path,
            targetLabel: `${meta.label ?? `${meta.action} ${meta.targetType}`} — Thất bại`,
            changesDiff: { summary: errMessage },
            outcome: 'FAILURE',
          });
        },
      }),
    );
  }
}
