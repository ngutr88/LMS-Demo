import { Injectable, Logger } from '@nestjs/common';
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { tmpdir } from 'node:os';
import { promisify } from 'util';
import * as zlib from 'zlib';
import { generateUuidV7, TranscodeStatus } from '@lms/shared-types';
import { AppException } from '../../common/exceptions/app.exception';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { MinioStorageService } from './minio-storage.service';

const execFileAsync = promisify(execFile);

export const SCORM_MAX_FILES = 2000;
export const SCORM_MAX_UNCOMPRESSED_BYTES = 500 * 1024 * 1024; // 500 MB
export const SCORM_MAX_COMPRESSION_RATIO = 100;

export const SCORM_ALLOWED_STATIC_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.js',
  '.css',
  '.xml',
  '.xsd',
  '.dtd',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.webp',
  '.ico',
  '.mp4',
  '.mp3',
  '.wav',
  '.ogg',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.pdf',
  '.txt',
  '.vtt',
  '.srt',
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.xsd': 'application/xml; charset=utf-8',
  '.dtd': 'application/xml-dtd; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
};

export interface VideoTranscodeJobResult {
  jobId: string;
  materialId: string;
  hlsManifestKey: string;
  renditions: string[];
  status: TranscodeStatus;
  usedFfmpeg: boolean;
}

export interface ScormExtractionResult {
  scormVersion: 'SCORM_12' | 'SCORM_2004';
  launchFile: string;
  scormLaunchUrl: string;
  manifestTitle: string | null;
  fileCount: number;
  totalUncompressedBytes: number;
}

interface ParsedZipEntry {
  rawName: string;
  normalizedPath: string;
  isDirectory: boolean;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

@Injectable()
export class MediaWorkerService {
  private readonly logger = new Logger(MediaWorkerService.name);

  constructor(
    private readonly sprint2Store: Sprint2StoreService,
    private readonly minioStorage: MinioStorageService,
  ) {}

  /**
   * Hàng đợi chuyển mã Video sang HLS đa chất lượng (360p / 720p .m3u8)
   * Chạy in-process async (sẵn sàng cắm BullMQ Queue khi bật Redis Worker riêng).
   */
  public async enqueueVideoTranscode(
    materialId: string,
    options?: {
      localInputPath?: string;
      outputDir?: string;
      awaitCompletion?: boolean;
    },
  ): Promise<VideoTranscodeJobResult> {
    const jobId = generateUuidV7();
    const hlsManifestKey = `hls/${materialId}/master.m3u8`;
    const renditions = ['360p', '720p'];

    await this.sprint2Store.updateMaterial(materialId, {
      transcodeStatus: 'PROCESSING',
      transcodeError: null,
      metadata: {
        transcodeJobId: jobId,
        queuedAt: new Date().toISOString(),
        renditions,
      },
    });

    const runPipeline = async (): Promise<VideoTranscodeJobResult> => {
      let usedFfmpeg = false;
      let temporaryDir: string | undefined;
      try {
        const material = this.sprint2Store.getMaterialById(materialId);
        if (material?.materialType !== 'VIDEO_HLS') throw new Error('Không tìm thấy video cần chuyển mã.');
        temporaryDir = await fs.promises.mkdtemp(path.join(tmpdir(), 'lms-transcode-'));
        const input = options?.localInputPath ?? path.join(temporaryDir, 'source');
        const output = options?.outputDir ?? path.join(temporaryDir, 'hls');
        if (!options?.localInputPath) await this.minioStorage.downloadVideo(material.storageKey, input);
        await this.transcodeHls(input, output);
        usedFfmpeg = true;
        const files = await fs.promises.readdir(output);
        const segments = files.filter((name) => /^(360|720)p\d+\.ts$/.test(name));
        let durationSeconds = 0;
        for (const variant of renditions) {
          const playlist = await fs.promises.readFile(path.join(output, variant + '.m3u8'), 'utf8');
          const names = playlist.split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
          if (!names.length || names.some((name) => !name.startsWith(variant) || !segments.includes(name))) {
            throw new Error('Thiếu phân đoạn video HLS.');
          }
          const duration = Array.from(playlist.matchAll(/^#EXTINF:([\d.]+),/gm))
            .reduce((sum, match) => sum + Number(match[1]), 0);
          if (!duration || (durationSeconds && Math.abs(duration - durationSeconds) > 1)) {
            throw new Error('Thời lượng các phiên bản HLS không khớp.');
          }
          durationSeconds = Math.max(1, Math.round(duration));
        }
        // Xuất bản master cuối cùng để không cung cấp danh sách phát còn thiếu tệp.
        for (const name of [...segments, '360p.m3u8', '720p.m3u8', 'master.m3u8']) {
          const bytes = await fs.promises.readFile(path.join(output, name));
          await this.minioStorage.uploadHlsObject('hls/' + materialId + '/' + name, bytes);
        }

        await this.sprint2Store.updateMaterial(materialId, {
          hlsManifestKey,
          durationSeconds,
          transcodeStatus: 'READY',
          transcodeError: null,
          metadata: {
            transcodeJobId: jobId,
            renditions,
            codec: 'h264',
            segmentSeconds: 6,
            usedFfmpeg,
            transcodedAt: new Date().toISOString(),
          },
        });

        return {
          jobId,
          materialId,
          hlsManifestKey,
          renditions,
          status: 'READY',
          usedFfmpeg,
        };
      } catch (err) {
        const message = err instanceof AppException ? err.message : 'Không thể tạo hoặc lưu đầy đủ video HLS.';
        this.logger.error(`Chuyển mã HLS thất bại cho material ${materialId}: ${message}`);
        await this.sprint2Store.updateMaterial(materialId, {
          transcodeStatus: 'FAILED',
          transcodeError: message,
        });
        return {
          jobId,
          materialId,
          hlsManifestKey,
          renditions,
          status: 'FAILED',
          usedFfmpeg,
        };
      } finally {
        if (temporaryDir) {
          await fs.promises.rm(temporaryDir, { recursive: true, force: true })
            .catch(() => this.logger.warn('Không xóa được tệp chuyển mã tạm cho ' + materialId));
        }
      }
    };

    if (options?.awaitCompletion !== false) {
      return runPipeline();
    }

    setImmediate(() => {
      void runPipeline();
    });

    return {
      jobId,
      materialId,
      hlsManifestKey,
      renditions,
      status: 'PROCESSING',
      usedFfmpeg: false,
    };
  }

  public async transcodeHls(inputPath: string, outputDir: string): Promise<void> {
    const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg';
    fs.mkdirSync(outputDir, { recursive: true });
    const out360 = path.join(outputDir, '360p.m3u8');
    const out720 = path.join(outputDir, '720p.m3u8');

    await execFileAsync(
      ffmpegBin,
      [
        '-nostdin', '-loglevel', 'error', '-y',
        '-protocol_whitelist', 'file',
        '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,asf,flv',
        '-i',
        inputPath,
        '-vf',
        'scale=-2:360',
        '-c:v',
        'libx264',
        '-pix_fmt', 'yuv420p',
        '-force_key_frames', 'expr:gte(t,n_forced*6)',
        '-maxrate', '680k',
        '-bufsize', '1360k',
        '-c:a',
        'aac',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        out360,
        '-vf',
        'scale=-2:720',
        '-c:v',
        'libx264',
        '-pix_fmt', 'yuv420p',
        '-force_key_frames', 'expr:gte(t,n_forced*6)',
        '-maxrate', '2500k',
        '-bufsize', '5000k',
        '-c:a',
        'aac',
        '-hls_time',
        '6',
        '-hls_playlist_type',
        'vod',
        out720,
      ],
      { timeout: 3600_000 },
    );

    const masterPlaylist = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360',
      '360p.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720',
      '720p.m3u8',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(outputDir, 'master.m3u8'), masterPlaylist, 'utf-8');
  }

  /**
   * Kiểm tra bảo mật & giải nén gói SCORM (.zip):
   * - Chống Zip Slip (chặn .., đường dẫn tuyệt đối /, \, ổ đĩa, null byte)
   * - Chống Zip Bomb (giới hạn số file, tổng dung lượng giải nén, tỷ lệ nén bất thường)
   * - Chỉ chấp nhận whitelist tài nguyên tĩnh (HTML/JS/CSS/XML/Media/Font/PDF)
   * - Phân tích imsmanifest.xml để nhận diện SCORM_12 / SCORM_2004 & trích scorm_launch_url
   */
  public validateAndExtractScormZip(
    zipBuffer: Buffer,
    materialId?: string,
  ): ScormExtractionResult {
    this.minioStorage.validateFileMagicBytes(zipBuffer, 'scorm-package.zip', 'SCORM_12');

    const entries = this.parseZipCentralDirectory(zipBuffer);

    if (entries.length === 0) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Gói SCORM rỗng hoặc không chứa tài nguyên hợp lệ.',
      );
    }

    if (entries.length > SCORM_MAX_FILES) {
      throw new AppException(
        'MATERIAL_FILE_TOO_LARGE',
        `Gói SCORM chứa quá nhiều tệp (${entries.length} > ${SCORM_MAX_FILES}, nghi ngờ Zip Bomb).`,
        { fileCount: entries.length, maxFiles: SCORM_MAX_FILES },
      );
    }

    let totalUncompressed = 0;
    const extractedFiles = new Map<string, Buffer>();

    for (const entry of entries) {
      // 1. Kiểm tra Zip Slip TRƯỚC khi giải nén
      this.assertNoZipSlip(entry.rawName);

      if (entry.isDirectory) {
        continue;
      }

      // 2. Kiểm tra whitelist phần mở rộng tài nguyên tĩnh
      this.assertAllowedScormStaticAsset(entry.normalizedPath);

      // 3. Kiểm tra Zip Bomb trên header & dữ liệu thực giải nén
      totalUncompressed += entry.uncompressedSize;
      if (totalUncompressed > SCORM_MAX_UNCOMPRESSED_BYTES) {
        throw new AppException(
          'MATERIAL_FILE_TOO_LARGE',
          `Tổng dung lượng giải nén gói SCORM vượt quá giới hạn 500MB (nghi ngờ Zip Bomb).`,
          { totalUncompressedBytes: totalUncompressed, maxBytes: SCORM_MAX_UNCOMPRESSED_BYTES },
        );
      }

      if (
        entry.uncompressedSize > 10 * 1024 * 1024 &&
        entry.compressedSize > 0 &&
        entry.uncompressedSize / entry.compressedSize > SCORM_MAX_COMPRESSION_RATIO
      ) {
        throw new AppException(
          'MATERIAL_FILE_TOO_LARGE',
          `Phát hiện tỷ lệ nén bất thường tại tệp '${entry.normalizedPath}' (nghi ngờ Zip Bomb).`,
          { entry: entry.normalizedPath },
        );
      }

      const content = this.extractZipEntryBuffer(zipBuffer, entry);
      if (content.length > SCORM_MAX_UNCOMPRESSED_BYTES) {
        throw new AppException(
          'MATERIAL_FILE_TOO_LARGE',
          'Dung lượng thực sau giải nén vượt giới hạn an toàn 500MB (Zip Bomb).',
        );
      }
      extractedFiles.set(entry.normalizedPath, content);
    }

    // 4. Tìm và phân tích imsmanifest.xml
    const manifestKey = this.findManifestEntryKey(extractedFiles);
    if (!manifestKey) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Gói SCORM không hợp lệ: thiếu tệp cấu hình imsmanifest.xml.',
      );
    }

    const manifestXml = extractedFiles.get(manifestKey)!.toString('utf-8');
    const manifestDir = path.posix.dirname(manifestKey);
    const parsedManifest = this.parseImsManifest(manifestXml);

    const launchPathRaw =
      manifestDir && manifestDir !== '.'
        ? path.posix.join(manifestDir, parsedManifest.launchHref)
        : parsedManifest.launchHref;

    this.assertNoZipSlip(launchPathRaw);
    const cleanLaunchFile = launchPathRaw.replace(/^\/+/, '');

    // Lưu tài nguyên tĩnh đã kiểm duyệt vào sandbox store nếu có materialId
    if (materialId) {
      for (const [relPath, buf] of extractedFiles.entries()) {
        const ext = path.posix.extname(relPath).toLowerCase();
        const contentType = MIME_BY_EXTENSION[ext] || 'application/octet-stream';
        this.minioStorage.putScormAsset(materialId, relPath, buf, contentType);
      }
    }

    const scormLaunchUrl = materialId
      ? `scorm/${materialId}/${cleanLaunchFile}`
      : cleanLaunchFile;

    return {
      scormVersion: parsedManifest.scormVersion,
      launchFile: cleanLaunchFile,
      scormLaunchUrl,
      manifestTitle: parsedManifest.title,
      fileCount: extractedFiles.size,
      totalUncompressedBytes: totalUncompressed,
    };
  }

  private assertNoZipSlip(rawEntryName: string): void {
    if (!rawEntryName || rawEntryName.includes('\0')) {
      throw new AppException(
        'SCORM_ZIP_SLIP_DETECTED',
        'Phát hiện ký tự null byte hoặc tên tệp độc hại trong gói nén SCORM.',
        { entry: rawEntryName },
      );
    }

    const decoded = (() => {
      try {
        return decodeURIComponent(rawEntryName);
      } catch {
        return rawEntryName;
      }
    })();

    for (const candidate of [rawEntryName, decoded]) {
      if (
        candidate.startsWith('/') ||
        candidate.startsWith('\\') ||
        /^[a-zA-Z]:/.test(candidate)
      ) {
        throw new AppException(
          'SCORM_ZIP_SLIP_DETECTED',
          `Phát hiện đường dẫn tuyệt đối trái phép '${rawEntryName}' trong gói SCORM (Zip Slip).`,
          { entry: rawEntryName },
        );
      }

      const slashNormalized = candidate.replace(/\\/g, '/');
      const segments = slashNormalized.split('/');
      if (segments.some((seg) => seg === '..')) {
        throw new AppException(
          'SCORM_ZIP_SLIP_DETECTED',
          `Phát hiện tấn công Path Traversal (Zip Slip) tại tệp '${rawEntryName}'.`,
          { entry: rawEntryName },
        );
      }

      const posixNorm = path.posix.normalize(slashNormalized);
      if (posixNorm.startsWith('..') || posixNorm.startsWith('/')) {
        throw new AppException(
          'SCORM_ZIP_SLIP_DETECTED',
          `Đường dẫn '${rawEntryName}' vượt ra ngoài thư mục cô lập SCORM (Zip Slip).`,
          { entry: rawEntryName },
        );
      }
    }
  }

  private assertAllowedScormStaticAsset(normalizedPath: string): void {
    const ext = path.posix.extname(normalizedPath).toLowerCase();
    if (!ext || !SCORM_ALLOWED_STATIC_EXTENSIONS.has(ext)) {
      throw new AppException(
        'MATERIAL_UNSAFE_EXTENSION',
        `Gói SCORM chứa tệp không thuộc danh sách tài nguyên tĩnh cho phép: '${normalizedPath}'.`,
        { entry: normalizedPath, extension: ext || '(none)' },
      );
    }
  }

  private findManifestEntryKey(files: Map<string, Buffer>): string | null {
    // Ưu tiên imsmanifest.xml ở thư mục gốc
    for (const key of files.keys()) {
      if (key.toLowerCase() === 'imsmanifest.xml') {
        return key;
      }
    }
    // Hỗ trợ gói nén bọc thêm 1 thư mục gốc duy nhất (ví dụ scorm-pkg/imsmanifest.xml)
    for (const key of files.keys()) {
      const parts = key.split('/');
      if (parts.length === 2 && parts[1].toLowerCase() === 'imsmanifest.xml') {
        return key;
      }
    }
    return null;
  }

  private parseImsManifest(xml: string): {
    scormVersion: 'SCORM_12' | 'SCORM_2004';
    launchHref: string;
    title: string | null;
  } {
    if (!/<manifest\b/i.test(xml)) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Tệp imsmanifest.xml không đúng cấu trúc XML SCORM (thiếu thẻ <manifest>).',
      );
    }

    const schemaVersionMatch = xml.match(/<schemaversion>([^<]+)<\/schemaversion>/i);
    const schemaVersionText = schemaVersionMatch ? schemaVersionMatch[1].trim() : '';
    const isScorm2004 =
      /2004|1\.3|cam\s*1\.3/i.test(schemaVersionText) ||
      /imsss:|adlseq:|adlnav:|scorm_2004/i.test(xml);

    const scormVersion: 'SCORM_12' | 'SCORM_2004' = isScorm2004 ? 'SCORM_2004' : 'SCORM_12';

    const titleMatch = xml.match(/<organization\b[^>]*>[\s\S]*?<title>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : null;

    // Tìm thẻ <resource ... href="..."> ưu tiên scormtype="sco"
    const resourceTags = xml.match(/<resource\b[^>]*>/gi) ?? [];
    let launchHref: string | null = null;

    for (const tag of resourceTags) {
      const isSco = /(?:adlcp:)?scormtype\s*=\s*["']sco["']/i.test(tag);
      const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
      if (isSco && hrefMatch?.[1]) {
        launchHref = hrefMatch[1].trim();
        break;
      }
    }

    if (!launchHref) {
      for (const tag of resourceTags) {
        const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
        if (hrefMatch?.[1]) {
          launchHref = hrefMatch[1].trim();
          break;
        }
      }
    }

    if (!launchHref) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Không tìm thấy thuộc tính href khởi chạy (<resource href="...">) trong imsmanifest.xml.',
      );
    }

    // Loại bỏ query string nếu có khi kiểm tra đường dẫn tệp
    const cleanHref = launchHref.split('?')[0].split('#')[0].trim();
    if (!cleanHref) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Đường dẫn khởi chạy SCORM trong imsmanifest.xml không hợp lệ.',
      );
    }

    return { scormVersion, launchHref: cleanHref, title };
  }

  /**
   * Đọc bảng Central Directory chuẩn PKZIP (không phụ thuộc thư viện ngoài)
   */
  private parseZipCentralDirectory(buf: Buffer): ParsedZipEntry[] {
    // Tìm End of Central Directory signature: 0x06054b50
    const minEocdSize = 22;
    const maxCommentLen = Math.min(65535, buf.length - minEocdSize);
    let eocdOffset = -1;

    for (let i = buf.length - minEocdSize; i >= buf.length - minEocdSize - maxCommentLen; i--) {
      if (i < 0) break;
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }

    if (eocdOffset < 0) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Tệp nén ZIP SCORM bị hỏng (không tìm thấy End of Central Directory).',
      );
    }

    const totalEntries = buf.readUInt16LE(eocdOffset + 10);
    const cdSize = buf.readUInt32LE(eocdOffset + 12);
    const cdOffset = buf.readUInt32LE(eocdOffset + 16);

    if (cdOffset + cdSize > buf.length) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        'Cấu trúc Central Directory của gói ZIP SCORM không hợp lệ.',
      );
    }

    const entries: ParsedZipEntry[] = [];
    let offset = cdOffset;

    for (let idx = 0; idx < totalEntries && offset + 46 <= buf.length; idx++) {
      const sig = buf.readUInt32LE(offset);
      if (sig !== 0x02014b50) {
        break;
      }

      const compressionMethod = buf.readUInt16LE(offset + 10);
      const compressedSize = buf.readUInt32LE(offset + 20);
      const uncompressedSize = buf.readUInt32LE(offset + 24);
      const fileNameLength = buf.readUInt16LE(offset + 28);
      const extraFieldLength = buf.readUInt16LE(offset + 30);
      const fileCommentLength = buf.readUInt16LE(offset + 32);
      const localHeaderOffset = buf.readUInt32LE(offset + 42);

      const rawName = buf
        .subarray(offset + 46, offset + 46 + fileNameLength)
        .toString('utf-8');
      const isDirectory = rawName.endsWith('/') || rawName.endsWith('\\');
      const normalizedPath = rawName.replace(/\\/g, '/').replace(/^\/+/, '');

      entries.push({
        rawName,
        normalizedPath,
        isDirectory,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });

      offset += 46 + fileNameLength + extraFieldLength + fileCommentLength;
    }

    return entries;
  }

  private extractZipEntryBuffer(buf: Buffer, entry: ParsedZipEntry): Buffer {
    const lhOffset = entry.localHeaderOffset;
    if (lhOffset + 30 > buf.length || buf.readUInt32LE(lhOffset) !== 0x04034b50) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        `Local File Header của tệp '${entry.normalizedPath}' trong gói SCORM không hợp lệ.`,
      );
    }

    const fileNameLen = buf.readUInt16LE(lhOffset + 26);
    const extraLen = buf.readUInt16LE(lhOffset + 28);
    const dataStart = lhOffset + 30 + fileNameLen + extraLen;
    const dataEnd = dataStart + entry.compressedSize;

    if (dataEnd > buf.length) {
      throw new AppException(
        'SCORM_INVALID_MANIFEST',
        `Dữ liệu nén của tệp '${entry.normalizedPath}' bị cắt cụt.`,
      );
    }

    const compressedData = buf.subarray(dataStart, dataEnd);
    if (entry.compressionMethod === 0) {
      return Buffer.from(compressedData);
    }
    if (entry.compressionMethod === 8) {
      return zlib.inflateRawSync(compressedData, {
        maxOutputLength: SCORM_MAX_UNCOMPRESSED_BYTES,
      });
    }

    throw new AppException(
      'SCORM_INVALID_MANIFEST',
      `Phương thức nén ZIP (${entry.compressionMethod}) không được hỗ trợ cho gói SCORM.`,
    );
  }
}
