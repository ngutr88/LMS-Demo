import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as path from 'path';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { MaterialType } from '@lms/shared-types';
import { AppException } from '../../common/exceptions/app.exception';

export const PRESIGNED_UPLOAD_TTL_SECONDS = 600;
export const PRESIGNED_READ_TTL_SECONDS = 900;

export const MAX_VIDEO_SCORM_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
export const MAX_DOCUMENT_SLIDE_BYTES = 20 * 1024 * 1024; // 20 MB

export const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.ps1',
  '.psm1',
  '.sh',
  '.bash',
  '.zsh',
  '.php',
  '.phtml',
  '.php5',
  '.jsp',
  '.jspx',
  '.dll',
  '.com',
  '.msi',
  '.vbs',
  '.vbe',
  '.scr',
  '.jar',
  '.aspx',
  '.asp',
  '.cgi',
  '.pl',
  '.py',
  '.rb',
]);

export interface PresignedUrlResult {
  url: string;
  method: 'PUT' | 'GET';
  expiresInSeconds: number;
  headers: Record<string, string>;
}

export interface ScormStaticAsset {
  buffer: Buffer;
  contentType: string;
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeS3Path(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeRfc3986(seg))
    .join('/');
}

@Injectable()
export class MinioStorageService {
  private readonly endpoint: string;
  private readonly publicEndpoint: string;
  private readonly accessKey: string;
  private readonly secretKey: string;
  private readonly bucket: string;
  private readonly submissionsBucket: string;
  private readonly region: string;

  /** In-memory static asset store for SCORM sandbox serving in dev/test */
  private readonly scormAssets = new Map<string, Map<string, ScormStaticAsset>>();

  constructor() {
    this.endpoint = process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT || 'http://localhost:9000';
    this.publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || process.env.MINIO_PUBLIC_ENDPOINT || this.endpoint;
    this.accessKey = process.env.S3_ACCESS_KEY || process.env.MINIO_ACCESS_KEY || 'lms_minio_admin';
    this.secretKey = process.env.S3_SECRET_KEY || process.env.MINIO_SECRET_KEY || 'lms_minio_secret_2026';
    this.bucket = process.env.S3_BUCKET_MATERIALS || process.env.MINIO_BUCKET || 'lms-materials';
    this.submissionsBucket = process.env.S3_BUCKET_SUBMISSIONS || 'lms-submissions';
    this.region = process.env.S3_REGION || process.env.MINIO_REGION || 'us-east-1';

    this.seedDefaultScormAssets();
  }

  private seedDefaultScormAssets(): void {
    const demoHtml12 = `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>SCORM 1.2 - Mô phỏng Bình tự cứu hầm lò</title></head>
<body>
  <h1>Gói SCORM 1.2: Mô phỏng xử lý sự cố cháy nổ khí mỏ &amp; sử dụng bình tự cứu</h1>
  <p>Môi trường SCORM Sandbox cô lập (VBS-TKV ATTT Cấp độ 2).</p>
</body>
</html>`;
    const demoHtml2004 = `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>SCORM 2004 - Nhận thức ATTT Cấp độ 2 TKV</title></head>
<body>
  <h1>Gói SCORM 2004: Nhận thức An toàn thông tin Cấp độ 2 &amp; Phòng chống Phishing TKV</h1>
  <p>Môi trường SCORM Sandbox cô lập (VBS-TKV ATTT Cấp độ 2).</p>
</body>
</html>`;

    this.putScormAsset(
      '0193b211-0000-7000-8000-000000000002',
      'index_lms.html',
      Buffer.from(demoHtml12, 'utf-8'),
      'text/html; charset=utf-8',
    );
    this.putScormAsset(
      '0193b211-0000-7000-8000-000000000006',
      'story.html',
      Buffer.from(demoHtml2004, 'utf-8'),
      'text/html; charset=utf-8',
    );
  }

  public getBucketName(): string {
    return this.bucket;
  }

  /**
   * Làm sạch tên tệp & sinh storageKey an toàn theo loại học liệu
   */
  public buildStorageKey(
    materialId: string,
    materialType: MaterialType,
    originalFilename: string,
  ): string {
    const baseName = path.basename(originalFilename.replace(/\\/g, '/'));
    const safeName = baseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();

    const finalName = safeName || 'material.bin';
    const prefixMap: Record<MaterialType, string> = {
      VIDEO_HLS: 'raw/videos',
      SCORM_12: 'scorm-packages',
      SCORM_2004: 'scorm-packages',
      PDF: 'documents',
      SLIDE: 'slides',
      ARCHIVE: 'archives',
    };
    return `${prefixMap[materialType]}/${materialId}/${finalName}`;
  }

  /**
   * Kiểm tra phần mở rộng thực thi bị cấm tuyệt đối (bao gồm double extension như shell.php.pdf)
   */
  public assertSafeExtension(filename: string): void {
    const normalized = filename.trim().toLowerCase().replace(/\\/g, '/');
    if (!normalized || normalized.includes('\0')) {
      throw new AppException('MATERIAL_UNSAFE_EXTENSION', 'Tên tệp học liệu không hợp lệ.');
    }
    const base = path.posix.basename(normalized);
    const parts = base.split('.').filter(Boolean);
    if (parts.length < 2) {
      throw new AppException(
        'MATERIAL_UNSAFE_EXTENSION',
        'Tệp học liệu phải có phần mở rộng rõ ràng (ví dụ: .mp4, .zip, .pdf, .pptx).',
      );
    }

    const lastExt = `.${parts[parts.length - 1]}`;
    if (BLOCKED_EXECUTABLE_EXTENSIONS.has(lastExt)) {
      throw new AppException(
        'MATERIAL_UNSAFE_EXTENSION',
        `Tệp có phần mở rộng thực thi '${lastExt}' bị chặn tuyệt đối theo chính sách ATTT Cấp độ 2.`,
        { filename: base, extension: lastExt },
      );
    }

    // Chặn double-extension nguy hiểm như evil.php.jpg hoặc payload.exe.pdf
    for (let i = 1; i < parts.length - 1; i++) {
      const innerExt = `.${parts[i]}`;
      if (BLOCKED_EXECUTABLE_EXTENSIONS.has(innerExt)) {
        throw new AppException(
          'MATERIAL_UNSAFE_EXTENSION',
          `Phát hiện chuỗi phần mở rộng kép nguy hiểm '${innerExt}' trong tên tệp '${base}'.`,
          { filename: base, extension: innerExt },
        );
      }
    }
  }

  /**
   * Kiểm tra giới hạn kích thước theo loại học liệu (2GB Video/SCORM, 20MB PDF/Slide)
   */
  public assertFileSizeWithinLimit(materialType: MaterialType, fileSizeBytes: number): void {
    const limit =
      materialType === 'PDF' || materialType === 'SLIDE'
        ? MAX_DOCUMENT_SLIDE_BYTES
        : MAX_VIDEO_SCORM_BYTES;

    if (fileSizeBytes > limit) {
      const limitLabel =
        limit === MAX_DOCUMENT_SLIDE_BYTES ? '20 MB (PDF/Slide)' : '2 GB (Video/SCORM)';
      throw new AppException(
        'MATERIAL_FILE_TOO_LARGE',
        `Dung lượng tệp (${fileSizeBytes} bytes) vượt quá giới hạn cho phép ${limitLabel}.`,
        { materialType, fileSizeBytes, maxBytes: limit },
      );
    }
  }

  /**
   * Kiểm tra metadata trước khi cấp Presigned Upload URL
   */
  public validateUploadMetadata(
    filename: string,
    materialType: MaterialType,
    fileSizeBytes: number,
  ): void {
    this.assertSafeExtension(filename);
    this.assertFileSizeWithinLimit(materialType, fileSizeBytes);
  }

  /**
   * Kiểm tra chữ ký byte thực tế (Magic Bytes) chống giả mạo đuôi tệp (ATTT Cấp độ 2)
   */
  public validateFileMagicBytes(
    buffer: Buffer,
    filename: string,
    materialType: MaterialType,
  ): void {
    this.assertSafeExtension(filename);

    if (!buffer || buffer.length < 4) {
      throw new AppException(
        'MATERIAL_INVALID_MAGIC_BYTES',
        'Tệp học liệu quá ngắn hoặc rỗng, không thể xác thực chữ ký định dạng (Magic Bytes).',
        { filename, materialType },
      );
    }

    // Chặn các chữ ký tệp thực thi / script độc hại bất kể loại học liệu
    const isPeExe = buffer[0] === 0x4d && buffer[1] === 0x5a; // MZ (Windows PE/EXE/DLL)
    const isElf =
      buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46; // \x7fELF
    const isShebang = buffer[0] === 0x23 && buffer[1] === 0x21; // #!
    const headAscii = buffer.subarray(0, Math.min(32, buffer.length)).toString('ascii').trimStart();
    const isPhpTag = headAscii.toLowerCase().startsWith('<?php');

    if (isPeExe || isElf || isShebang || isPhpTag) {
      throw new AppException(
        'MATERIAL_INVALID_MAGIC_BYTES',
        'Phát hiện chữ ký mã thực thi hoặc script độc hại bên trong nội dung tệp tải lên.',
        { filename, materialType },
      );
    }

    const isPdf =
      buffer.length >= 5 &&
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46 &&
      buffer[4] === 0x2d; // %PDF-

    const isZip =
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
        (buffer[2] === 0x05 && buffer[3] === 0x06) ||
        (buffer[2] === 0x07 && buffer[3] === 0x08));

    const isOle2 =
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0 &&
      buffer[4] === 0xa1 &&
      buffer[5] === 0xb1 &&
      buffer[6] === 0x1a &&
      buffer[7] === 0xe1;

    const boxType = buffer.length >= 8 ? buffer.subarray(4, 8).toString('ascii') : '';
    const isMp4OrMov =
      boxType === 'ftyp' ||
      boxType === 'moov' ||
      boxType === 'mdat' ||
      boxType === 'wide' ||
      boxType === 'free';
    const isWebmMkv =
      buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;

    switch (materialType) {
      case 'PDF':
        if (!isPdf) {
          throw new AppException(
            'MATERIAL_INVALID_MAGIC_BYTES',
            'Tệp PDF không có chữ ký chuẩn %PDF- (Magic Bytes không khớp).',
            { filename, materialType },
          );
        }
        return;

      case 'SLIDE':
        if (!isPdf && !isZip && !isOle2) {
          throw new AppException(
            'MATERIAL_INVALID_MAGIC_BYTES',
            'Tệp Slide/Tài liệu không khớp định dạng PDF, PPTX/DOCX hoặc PPT/DOC hợp lệ.',
            { filename, materialType },
          );
        }
        return;

      case 'SCORM_12':
      case 'SCORM_2004':
      case 'ARCHIVE':
        if (!isZip) {
          throw new AppException(
            'MATERIAL_INVALID_MAGIC_BYTES',
            'Gói SCORM/Archive bắt buộc phải là tệp nén ZIP hợp lệ (chữ ký PK\\x03\\x04).',
            { filename, materialType },
          );
        }
        return;

      case 'VIDEO_HLS':
        if (!isMp4OrMov && !isWebmMkv) {
          throw new AppException(
            'MATERIAL_INVALID_MAGIC_BYTES',
            'Tệp Video không khớp chữ ký định dạng MP4/MOV/WebM hợp lệ.',
            { filename, materialType },
          );
        }
        return;
    }
  }

  public validateMagicBytesHex(
    magicBytesHex: string,
    filename: string,
    materialType: MaterialType,
  ): void {
    const cleaned = magicBytesHex.replace(/[^0-9a-fA-F]/g, '');
    if (cleaned.length < 8 || cleaned.length % 2 !== 0) {
      throw new AppException(
        'MATERIAL_INVALID_MAGIC_BYTES',
        'Chuỗi Magic Bytes không hợp lệ để xác thực định dạng tệp.',
        { filename, materialType },
      );
    }
    const buf = Buffer.from(cleaned, 'hex');
    this.validateFileMagicBytes(buf, filename, materialType);
  }

  /**
   * Sinh Presigned Upload URL chuẩn AWS S3 SigV4 (TTL mặc định 600 giây) dùng Node crypto nội bộ
   */
  public generatePresignedUploadUrl(
    storageKey: string,
    mimeType: string,
    expiresInSeconds = PRESIGNED_UPLOAD_TTL_SECONDS,
  ): PresignedUrlResult {
    const url = this.signS3Url('PUT', storageKey, expiresInSeconds);
    return {
      url,
      method: 'PUT',
      expiresInSeconds,
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
      },
    };
  }

  /**
   * Sinh Presigned Read URL chuẩn AWS S3 SigV4 (GET)
   */
  public generatePresignedReadUrl(
    storageKey: string,
    expiresInSeconds = PRESIGNED_READ_TTL_SECONDS,
  ): PresignedUrlResult {
    const url = this.signS3Url('GET', storageKey, expiresInSeconds);
    return {
      url,
      method: 'GET',
      expiresInSeconds,
      headers: {},
    };
  }

  public async verifySubmissionFile(storageKey: string, sizeBytes: number): Promise<void> {
    const url = this.signS3Url('HEAD', storageKey, 60, this.endpoint);
    let result: Response;
    try {
      result = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000), redirect: 'error' });
    } catch {
      throw new AppException('INTERNAL_SERVER_ERROR', 'Không kết nối được kho tệp. Vui lòng thử nộp lại.');
    }
    if (result.status === 404) {
      throw new AppException('VALIDATION_ERROR', 'Không tìm thấy tệp đính kèm đã tải lên.');
    }
    if (!result.ok) {
      throw new AppException('INTERNAL_SERVER_ERROR', 'Kho tệp chưa xác nhận được tệp đính kèm.');
    }
    if (result.headers.get('content-length') !== String(sizeBytes)) {
      throw new AppException('VALIDATION_ERROR', 'Dung lượng tệp đã tải lên khác với thông tin bài nộp.');
    }
  }

  /** Đọc tệp từ endpoint nội bộ để worker kiểm tra nội dung sau khi upload. */
  public async downloadObject(storageKey: string, maxBytes = MAX_VIDEO_SCORM_BYTES): Promise<Buffer> {
    const chunks: Uint8Array[] = [];
    for await (const chunk of this.readObject(storageKey, maxBytes, 30_000)) chunks.push(chunk);
    return Buffer.concat(chunks);
  }

  public async downloadVideo(storageKey: string, destination: string): Promise<void> {
    await pipeline(
      this.readObject(storageKey, MAX_VIDEO_SCORM_BYTES, 600_000),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }

  public async uploadHlsObject(storageKey: string, data: Buffer): Promise<void> {
    const url = this.signS3Url('PUT', storageKey, PRESIGNED_UPLOAD_TTL_SECONDS, this.endpoint);
    const result = await fetch(url, {
      method: 'PUT', redirect: 'error', signal: AbortSignal.timeout(60_000),
      headers: { 'Content-Type': storageKey.endsWith('.ts') ? 'video/mp2t' : 'application/vnd.apple.mpegurl' },
      body: new Uint8Array(data),
    });
    if (!result.ok) throw new AppException('INTERNAL_SERVER_ERROR', 'Không thể lưu tệp HLS vào kho nội bộ.');
  }

  private async *readObject(storageKey: string, maxBytes: number, timeout: number) {
    const url = this.signS3Url('GET', storageKey, PRESIGNED_READ_TTL_SECONDS, this.endpoint);
    let result: Response;
    try {
      result = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeout),
        redirect: 'error',
      });
    } catch {
      throw new AppException('INTERNAL_SERVER_ERROR', 'Không kết nối được kho học liệu để kiểm tra tệp.');
    }
    if (result.status === 404) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Không tìm thấy tệp học liệu đã tải lên.');
    }
    if (!result.ok) {
      throw new AppException('INTERNAL_SERVER_ERROR', 'Kho học liệu không thể đọc tệp đã tải lên.');
    }
    const contentLength = Number(result.headers.get('content-length') ?? 0);
    const tooLarge = () => new AppException('MATERIAL_FILE_TOO_LARGE', 'Tệp học liệu vượt quá giới hạn cho phép.');
    if (contentLength > maxBytes) {
      await result.body?.cancel();
      throw tooLarge();
    }
    if (!result.body) throw new AppException('RESOURCE_NOT_FOUND');
    const reader = result.body.getReader();
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) return;
        size += value.length;
        if (size > maxBytes) throw tooLarge();
        yield value;
      }
    } finally {
      await reader.cancel();
    }
  }

  private signS3Url(
    method: 'PUT' | 'GET' | 'HEAD',
    storageKey: string,
    expiresInSeconds: number,
    endpoint = this.publicEndpoint,
  ): string {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const service = 's3';

    const parsedEndpoint = new URL(endpoint);
    const host = parsedEndpoint.host;
    const normalizedKey = storageKey.replace(/^\/+/, '');
    // Các tệp bài nộp cũ vẫn nằm trong bucket học liệu.
    const bucket = normalizedKey.startsWith('submissions/v2/') ? this.submissionsBucket : this.bucket;
    const canonicalUri = `/${encodeRfc3986(bucket)}/${encodeS3Path(normalizedKey)}`;

    const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const queryParams: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.accessKey}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(Math.max(1, Math.min(expiresInSeconds, 604800)))],
      ['X-Amz-SignedHeaders', 'host'],
    ];

    queryParams.sort((a, b) => a[0].localeCompare(b[0]));
    const canonicalQueryString = queryParams
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalHeaders = `host:${host}\n`;
    const signedHeaders = 'host';
    const payloadHash = 'UNSIGNED-PAYLOAD';

    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, service);
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    const publicPrefix = parsedEndpoint.pathname.replace(/\/+$/, '');
    return `${parsedEndpoint.origin}${publicPrefix}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  }

  // ===========================================================================
  // SCORM Static Asset Sandbox Store
  // ===========================================================================

  public putScormAsset(
    materialId: string,
    relativePath: string,
    buffer: Buffer,
    contentType: string,
  ): void {
    const cleanKey = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
    let pkgMap = this.scormAssets.get(materialId);
    if (!pkgMap) {
      pkgMap = new Map<string, ScormStaticAsset>();
      this.scormAssets.set(materialId, pkgMap);
    }
    pkgMap.set(cleanKey, { buffer, contentType });
  }

  public getScormAsset(materialId: string, relativePath: string): ScormStaticAsset | null {
    const cleanKey = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
    const pkgMap = this.scormAssets.get(materialId);
    if (!pkgMap) return null;
    return pkgMap.get(cleanKey) ?? null;
  }
}
