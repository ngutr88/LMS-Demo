import { HttpException } from '@nestjs/common';
import {
  API_ERROR_DEFAULT_MESSAGES_VN,
  API_ERROR_HTTP_STATUS,
  ApiErrorCode,
} from '@lms/shared-types';

export class AppException extends HttpException {
  public readonly errorCode: ApiErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    errorCode: ApiErrorCode,
    customMessage?: string,
    details?: Record<string, unknown>,
    statusOverride?: number,
  ) {
    const status = statusOverride ?? API_ERROR_HTTP_STATUS[errorCode] ?? 400;
    const message = customMessage ?? API_ERROR_DEFAULT_MESSAGES_VN[errorCode];
    super(
      {
        code: errorCode,
        message,
        details,
      },
      status,
    );
    this.errorCode = errorCode;
    this.details = details;
  }
}
