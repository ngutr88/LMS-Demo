import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  API_ERROR_DEFAULT_MESSAGES_VN,
  ApiErrorCode,
  ApiErrorResponse,
} from '@lms/shared-types';
import { AppException } from '../exceptions/app.exception';
import { generateTraceId } from '../crypto.util';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { traceId?: string }>();
    const res = ctx.getResponse<Response>();

    const traceId = req.traceId || generateTraceId();
    res.setHeader('X-Trace-Id', traceId);

    if (exception instanceof AppException) {
      const status = exception.getStatus();
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: exception.errorCode,
          message: exception.message,
          ...(exception.details ? { details: exception.details } : {}),
          traceId,
        },
      };
      res.status(status).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const responsePayload = exception.getResponse();
      let code: ApiErrorCode | string = 'INTERNAL_SERVER_ERROR';
      let message = exception.message;
      let details: Record<string, unknown> | undefined;

      if (status === HttpStatus.NOT_FOUND) {
        code = 'RESOURCE_NOT_FOUND';
        message = API_ERROR_DEFAULT_MESSAGES_VN.RESOURCE_NOT_FOUND;
      } else if (status === HttpStatus.UNAUTHORIZED) {
        code = 'AUTH_UNAUTHORIZED';
        message = API_ERROR_DEFAULT_MESSAGES_VN.AUTH_UNAUTHORIZED;
      } else if (status === HttpStatus.FORBIDDEN) {
        code = 'RBAC_PERMISSION_DENIED';
        message = API_ERROR_DEFAULT_MESSAGES_VN.RBAC_PERMISSION_DENIED;
      } else if (status === HttpStatus.BAD_REQUEST) {
        code = 'VALIDATION_ERROR';
      } else if (status === HttpStatus.CONFLICT) {
        code = 'RESOURCE_CONFLICT';
      }

      if (typeof responsePayload === 'object' && responsePayload !== null) {
        const obj = responsePayload as Record<string, unknown>;
        if (typeof obj.code === 'string') {
          code = obj.code;
        }
        if (typeof obj.message === 'string') {
          message = obj.message;
        } else if (Array.isArray(obj.message)) {
          message = obj.message.join('; ');
        }
        if (obj.details && typeof obj.details === 'object') {
          details = obj.details as Record<string, unknown>;
        }
      }

      const body: ApiErrorResponse = {
        success: false,
        error: {
          code,
          message,
          ...(details ? { details } : {}),
          traceId,
        },
      };
      res.status(status).json(body);
      return;
    }

    this.logger.error(
      `Unhandled exception [${traceId}]: ${exception instanceof Error ? exception.message : String(exception)}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: API_ERROR_DEFAULT_MESSAGES_VN.INTERNAL_SERVER_ERROR,
        traceId,
      },
    };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
