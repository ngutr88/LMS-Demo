import { createCipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { AuthenticatedUserContext } from '../../common/decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { Phase3StoreService } from '../../storage/phase3-store.service';
import type { StoredMaterialRecord } from '../../storage/sprint2-seed-data';
import { Sprint2StoreService } from '../../storage/sprint2-store.service';
import { MAX_DOCUMENT_SLIDE_BYTES, MinioStorageService } from '../content/minio-storage.service';
import { LearningService } from '../learning/learning.service';
import { buildOfflinePlaylist, OfflinePlaylist, selectOfflineVariant } from './offline-hls.util';
import { unwrapOfflineDeviceCek } from './phase3.service';

const device = z.object({ deviceId: z.string().min(1).max(256) }).strict();
const fileRequest = device.extend({
  name: z.string().regex(/^(document\.pdf|index\.m3u8|segment\d{5}\.ts)$/),
});
const progressRequest = device.extend({
  materialId: z.string().min(1),
  receipt: z.string().regex(/^\d{13}\.\d{1,10}\.[a-f0-9]{64}$/),
  intervals: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(1).max(512).optional(),
  documentRead: z.literal(true).optional(),
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AppException('VALIDATION_ERROR', 'Dữ liệu học ngoại tuyến không hợp lệ.');
  return parsed.data;
}

function sign(key: Buffer, input: string) {
  return createHmac('sha256', key).update(input).digest();
}

@Injectable()
export class OfflineMediaService {
  private readonly playlists = new Map<string, { expires: number; value: OfflinePlaylist }>();

  constructor(
    private readonly store: Phase3StoreService,
    private readonly courses: Sprint2StoreService,
    private readonly learning: LearningService,
    private readonly storage: MinioStorageService,
  ) {}

  private authorize(leaseId: string, lessonId: string, deviceId: string, user: AuthenticatedUserContext) {
    if (user.activeRole !== 'HV') throw new AppException('RBAC_PERMISSION_DENIED');
    const lease = this.store.getOfflineLeaseById(leaseId);
    if (!lease || lease.deviceId !== deviceId || lease.learnerId !== user.userId) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }
    if (lease.status === 'REVOKED') throw new AppException('OFFLINE_LEASE_REVOKED');
    if (lease.status !== 'ACTIVE' || !(Date.parse(lease.expiresAt) > Date.now())) {
      throw new AppException('OFFLINE_LEASE_EXPIRED');
    }
    const pkg = this.store.getOfflinePackageById(lease.packageId);
    if (!pkg || pkg.status !== 'READY') throw new AppException('OFFLINE_PACKAGE_NOT_FOUND');
    const item = pkg.manifestJson.bundleItems.find((entry) => entry.lessonId === lessonId);
    if (!item || !lease.enrollmentId) throw new AppException('DATA_SCOPE_FORBIDDEN');
    const { cls, lesson, progress } = this.learning.resolveOfflineLesson(lease.enrollmentId, lessonId, user);
    if (cls.courseId !== pkg.courseId || (pkg.classId && pkg.classId !== cls.id)) {
      throw new AppException('DATA_SCOPE_FORBIDDEN');
    }
    const material = this.courses.getMaterialById(lesson.materialIds[0]);
    if (!material || (item.materialId && material.id !== item.materialId) ||
        material.transcodeStatus !== 'READY' || item.materialType !== material.materialType ||
        !['PDF', 'VIDEO_HLS'].includes(material.materialType) ||
        (material.materialType === 'VIDEO_HLS' && !(Number(material.durationSeconds) > 0))) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Bài học chưa có PDF hoặc video sẵn sàng để tải.');
    }
    let cek: Buffer;
    try {
      cek = unwrapOfflineDeviceCek(lease);
    } catch {
      throw new AppException('OFFLINE_LEASE_EXPIRED', 'Hãy cấp lại giấy phép và tải lại học liệu.');
    }
    const context = JSON.stringify([leaseId, lease.enrollmentId, pkg.version, lessonId, material.id, material.updatedAt]);
    return {
      material, enrollmentId: lease.enrollmentId, classId: cls.id,
      watchedSeconds: progress?.watchedSeconds ?? 0,
      key: sign(cek, 'media:' + context), receiptKey: sign(cek, 'receipt:' + context),
    };
  }

  private async playlist(material: StoredMaterialRecord) {
    const key = material.hlsManifestKey;
    if (!key || !/^hls\/[\w-]+\/[\w-]+\.m3u8$/.test(key)) {
      throw new AppException('RESOURCE_NOT_FOUND', 'Chưa có danh sách phát nội bộ cho video.');
    }
    const cacheKey = key + ':' + material.updatedAt;
    const cached = this.playlists.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.value;
    const base = key.slice(0, key.lastIndexOf('/') + 1);
    const master = await this.storage.downloadObject(key, 1024 * 1024);
    const variant = selectOfflineVariant(master);
    const data = variant ? await this.storage.downloadObject(base + variant, 1024 * 1024) : master;
    const value = buildOfflinePlaylist(data, material.durationSeconds!);
    if (this.playlists.size >= 16) this.playlists.delete(this.playlists.keys().next().value!);
    this.playlists.set(cacheKey, { expires: Date.now() + 300_000, value });
    return value;
  }

  async manifest(leaseId: string, lessonId: string, body: unknown, user: AuthenticatedUserContext) {
    const { deviceId } = parse(device, body);
    const { key, material } = this.authorize(leaseId, lessonId, deviceId, user);
    const video = material.materialType === 'VIDEO_HLS';
    const names = video ? ['index.m3u8', ...(await this.playlist(material)).segments.keys()] : ['document.pdf'];
    return {
      leaseId, lessonId, materialId: material.id, materialType: material.materialType,
      durationSeconds: video ? material.durationSeconds : null,
      keyBase64: key.toString('base64'), files: names.map((name) => ({ name })),
    };
  }

  private async readFile(material: StoredMaterialRecord, name: string) {
    if (material.materialType === 'PDF') {
      if (name !== 'document.pdf') throw new AppException('RESOURCE_NOT_FOUND');
      const bytes = await this.storage.downloadObject(material.storageKey, MAX_DOCUMENT_SLIDE_BYTES);
      if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new AppException('VALIDATION_ERROR', 'Tệp PDF không hợp lệ.');
      return bytes;
    }
    const list = await this.playlist(material);
    if (name === 'index.m3u8') return list.index;
    const segment = list.segments.get(name);
    if (!segment) throw new AppException('RESOURCE_NOT_FOUND');
    const base = material.hlsManifestKey!.replace(/[^/]+$/, '');
    const bytes = await this.storage.downloadObject(base + segment, 16 * 1024 * 1024);
    if (bytes[0] !== 0x47 || bytes.length % 188 !== 0) {
      throw new AppException('VALIDATION_ERROR', 'Phân đoạn MPEG-TS không hợp lệ.');
    }
    return bytes;
  }

  async file(leaseId: string, lessonId: string, body: unknown, user: AuthenticatedUserContext) {
    const { deviceId, name } = parse(fileRequest, body);
    const { key, material, receiptKey, watchedSeconds } = this.authorize(leaseId, lessonId, deviceId, user);
    const data = await this.readFile(material, name);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
    const stamp = Date.now() + '.' + watchedSeconds;
    return {
      ciphertextBase64: ciphertext.toString('base64'), sizeBytes: ciphertext.length,
      sha256: createHash('sha256').update(ciphertext).digest('hex'),
      ivBase64: iv.toString('base64'), authTagBase64: cipher.getAuthTag().toString('base64'),
      receipt: stamp + '.' + sign(receiptKey, stamp).toString('hex'),
    };
  }

  async progress(leaseId: string, lessonId: string, body: unknown, user: AuthenticatedUserContext) {
    const { deviceId, materialId, receipt, intervals, documentRead } = parse(progressRequest, body);
    const { enrollmentId, classId, material, receiptKey } = this.authorize(leaseId, lessonId, deviceId, user);
    const [issued, baseline, mac] = receipt.split('.');
    if (materialId !== material.id || !timingSafeEqual(sign(receiptKey, issued + '.' + baseline), Buffer.from(mac, 'hex'))) {
      throw new AppException('DATA_SCOPE_FORBIDDEN', 'Biên nhận không khớp với học liệu. Hãy tải lại bài học.');
    }
    const video = material.materialType === 'VIDEO_HLS';
    if (video ? (!intervals || documentRead) : (!documentRead || intervals)) {
      throw new AppException('VALIDATION_ERROR', 'Tiến độ không đúng loại học liệu.');
    }
    const { lessonProgress, earnedXp } = video
      ? await this.learning.recordOfflineVideo({
          enrollmentId, lessonId, materialId, durationSeconds: material.durationSeconds!, intervals: intervals!,
          maxWatchedSeconds: Number(baseline) + Math.floor((Date.now() - Number(issued)) / 1000) + 2,
        }, user)
      : await this.learning.markLessonCompleted(classId, lessonId, { enrollmentId, materialId }, user);
    return { completed: lessonProgress.isCompleted, completionPercent: lessonProgress.progressPct, earnedXp };
  }
}
