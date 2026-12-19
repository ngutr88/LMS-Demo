import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { AiPdfTextDto } from '@lms/shared-types';
import { AppException } from '../../common/exceptions/app.exception';

let running = 0;

export async function extractAiPdfText(file?: Express.Multer.File): Promise<AiPdfTextDto> {
  if (file?.mimetype !== 'application/pdf' || file.buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw new AppException('VALIDATION_ERROR', 'Vui lòng chọn tệp PDF hợp lệ.');
  }
  if (running >= 2) {
    throw new AppException('VALIDATION_ERROR', 'Hệ thống đang đọc tài liệu khác. Vui lòng thử lại sau.');
  }
  const worker = new Worker(join(__dirname, 'pdf-text.worker.mjs'), {
    workerData: new Uint8Array(file.buffer),
    resourceLimits: { maxOldGenerationSizeMb: 128 },
  });
  running++;
  const invalidPdf = new AppException('VALIDATION_ERROR', 'Không đọc được PDF. Hãy kiểm tra tệp và gỡ mật khẩu nếu có.');
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise<AiPdfTextDto>((resolve, reject) => {
      timer = setTimeout(() => reject(new AppException('VALIDATION_ERROR', 'Đọc PDF quá thời gian. Hãy chọn tệp nhỏ hơn.')), 15000);
      worker.once('message', (data: AiPdfTextDto | { error: string }) => {
        if ('error' in data) reject(new AppException('VALIDATION_ERROR', data.error));
        else resolve(data);
      });
      worker.once('error', () => reject(invalidPdf));
      worker.once('exit', () => reject(invalidPdf));
    });
  } finally {
    clearTimeout(timer);
    running--;
    await worker.terminate();
  }
}
