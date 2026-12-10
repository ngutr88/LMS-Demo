import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';
import { AppException } from '../exceptions/app.exception';

@Injectable()
export class ZodValidationPipe<T = unknown> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown, _metadata: ArgumentMetadata): T {
    const parsed = this.schema.safeParse(value ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const message =
        firstIssue?.message || 'Dữ liệu đầu vào không hợp lệ theo quy chuẩn hệ thống.';
      throw new AppException('VALIDATION_ERROR', message, {
        issues: parsed.error.issues.map((iss) => ({
          path: iss.path.join('.'),
          message: iss.message,
        })),
      });
    }
    return parsed.data;
  }
}
