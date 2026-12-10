import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RAW_RESPONSE_KEY } from '../constants';
import { generateTraceId } from '../crypto.util';
import { PaginatedResult } from '../request-context.util';

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { traceId?: string }>();
    const res = http.getResponse<Response>();

    if (!req.traceId) {
      req.traceId = generateTraceId();
    }
    res.setHeader('X-Trace-Id', req.traceId);

    const isRaw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isRaw) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload &&
          typeof payload === 'object' &&
          '__paginated' in (payload as Record<string, unknown>) &&
          (payload as PaginatedResult<unknown>).__paginated === true
        ) {
          const paged = payload as PaginatedResult<unknown>;
          return {
            success: true,
            data: paged.data,
            meta: paged.meta,
          };
        }

        if (
          payload &&
          typeof payload === 'object' &&
          'success' in (payload as Record<string, unknown>) &&
          typeof (payload as { success: unknown }).success === 'boolean'
        ) {
          return payload;
        }

        return {
          success: true,
          data: payload ?? null,
        };
      }),
    );
  }
}
