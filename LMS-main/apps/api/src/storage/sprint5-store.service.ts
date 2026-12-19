import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import { postgresConnectionTimeout } from './postgres-config';
import {
  CERT_CODE_DEFAULT_PREFIX,
  CERT_EXPIRING_SOON_DAYS,
  DEFAULT_CERTIFICATE_DYNAMIC_FIELDS,
  generateUuidV7,
  NOTIFICATION_TYPE_CATEGORY_MAP,
  type CertificateSignatureMode,
  type CertificateStatus,
  type CompletionDecision,
  type CompletionProposal,
  type NotificationCategory,
  type NotificationType,
} from '@lms/shared-types';
import { AppException } from '../common/exceptions/app.exception';
import {
  createSprint5SeedSnapshot,
  type CertificateTemplateRecordStatus,
  type StoredCertificateRecord,
  type StoredCertificateSnapshotPayload,
  type StoredCertificateTemplateRecord,
  type StoredCompletionReviewRecord,
  type StoredNotificationRecord,
} from './sprint5-seed-data';

export type {
  CertificateTemplateRecordStatus,
  StoredCertificateRecord,
  StoredCertificateSnapshotPayload,
  StoredCertificateTemplateRecord,
  StoredCompletionReviewRecord,
  StoredNotificationRecord,
};

function stripVnDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

@Injectable()
export class Sprint5StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Sprint5StoreService.name);
  private pgPool: Pool | null = null;
  private storageMode: 'postgres' | 'in-memory' = 'in-memory';

  private certificateTemplates: StoredCertificateTemplateRecord[] = [];
  private completionReviews: StoredCompletionReviewRecord[] = [];
  private certificates: StoredCertificateRecord[] = [];
  private notifications: StoredNotificationRecord[] = [];

  constructor() {
    this.resetToSeed();
  }

  private get activePool(): Pool | null {
    return this.storageMode === 'postgres' ? this.pgPool : null;
  }

  public getStorageMode(): 'postgres' | 'in-memory' {
    return this.storageMode;
  }

  private toIsoString(value: unknown, fallback?: string): string {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
    }
    return fallback ?? new Date().toISOString();
  }

  private toNullableIsoString(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string' && value.trim()) {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
    }
    return null;
  }

  private cloneValue<T>(value: T): T {
    if (value === null || value === undefined || typeof value !== 'object') {
      return value;
    }
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private cloneTemplate(t: StoredCertificateTemplateRecord): StoredCertificateTemplateRecord {
    return {
      ...t,
      dynamicFields: [...t.dynamicFields],
    };
  }

  private cloneCompletionReview(r: StoredCompletionReviewRecord): StoredCompletionReviewRecord {
    return {
      ...r,
      proposalReasons: [...r.proposalReasons],
    };
  }

  private cloneCertificate(
    c: StoredCertificateRecord,
    nowMs = Date.now(),
  ): StoredCertificateRecord {
    return {
      ...c,
      status: this.resolveEffectiveCertificateStatus(c, nowMs),
      snapshotPayload: this.cloneValue(c.snapshotPayload),
    };
  }

  private cloneNotification(n: StoredNotificationRecord): StoredNotificationRecord {
    return {
      ...n,
      metadata: this.cloneValue(n.metadata),
    };
  }

  public resetToSeed(): void {
    const snap = createSprint5SeedSnapshot();
    this.certificateTemplates = snap.certificateTemplates.map((t) => this.cloneTemplate(t));
    this.completionReviews = snap.completionReviews.map((r) => this.cloneCompletionReview(r));
    this.certificates = snap.certificates.map((c) => ({
      ...c,
      snapshotPayload: this.cloneValue(c.snapshotPayload),
    }));
    this.notifications = snap.notifications.map((n) => this.cloneNotification(n));
  }

  async onModuleInit(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL;
    const requirePostgres = process.env.STORAGE_MODE === 'postgres';
    const forceMemory =
      process.env.STORAGE_MODE === 'in-memory' ||
      (process.env.NODE_ENV === 'test' && !requirePostgres);

    if (requirePostgres && !dbUrl) {
      throw new Error('STORAGE_MODE=postgres requires DATABASE_URL');
    }

    if (!dbUrl || forceMemory) {
      this.storageMode = 'in-memory';
      this.logger.log(
        `Khởi tạo Sprint5Store ở chế độ In-Memory Seeded (${this.certificateTemplates.length} mẫu chứng chỉ, ${this.completionReviews.length} hồ sơ xét HT, ${this.certificates.length} chứng chỉ, ${this.notifications.length} thông báo).`,
      );
      return;
    }

    const candidatePool = new Pool({
      connectionString: dbUrl,
      connectionTimeoutMillis: postgresConnectionTimeout(),
      idleTimeoutMillis: 10000,
      max: process.env.EXAM_WORKER_INDEX === undefined ? 10 : 1,
    });

    try {
      await this.hydrateFromPostgres(candidatePool);
      this.pgPool = candidatePool;
      this.storageMode = 'postgres';
      this.logger.log(
        `Đã đồng bộ 4 bảng Sprint 5 từ PostgreSQL (${this.certificateTemplates.length} mẫu chứng chỉ, ${this.completionReviews.length} hồ sơ xét HT, ${this.certificates.length} chứng chỉ, ${this.notifications.length} thông báo).`,
      );
    } catch (error) {
      await candidatePool.end().catch(() => undefined);
      if (requirePostgres) throw error;
      this.resetToSeed();
      this.pgPool = null;
      this.storageMode = 'in-memory';
      this.logger.warn(
        `PostgreSQL chưa sẵn sàng cho Sprint 5 — dùng In-Memory Seeded Persistence (${this.certificates.length} chứng chỉ, ${this.notifications.length} thông báo).`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.end().catch(() => undefined);
      this.pgPool = null;
    }
  }

  private buildDefaultLayoutHtml(params: {
    titleText: string;
    issuerName: string;
    accentColor: string;
  }): string {
    return (
      `<div class="vbs-cert" style="font-family: 'Be Vietnam Pro', sans-serif; border: 6px double ${params.accentColor}; padding: 36px;">` +
      `<header style="text-align: center;">` +
      `<p style="margin: 0; font-weight: 700; color: #1c498c;">TẬP ĐOÀN CÔNG NGHIỆP THAN - KHOÁNG SẢN VIỆT NAM (TKV)</p>` +
      `<h2 style="margin: 4px 0 16px; color: #1c498c;">${params.issuerName}</h2>` +
      `<h1 style="margin: 12px 0; color: ${params.accentColor}; letter-spacing: 1px;">${params.titleText}</h1>` +
      `<p style="margin: 0; font-size: 13px;">Số hiệu chứng chỉ: <strong>{{certCode}}</strong></p>` +
      `</header>` +
      `<section style="margin: 24px 0; line-height: 1.7;">` +
      `<p>Chứng nhận học viên: <strong>{{holderFullName}}</strong> — Mã nhân viên: <strong>{{employeeCode}}</strong></p>` +
      `<p>Đơn vị công tác: <strong>{{orgName}}</strong></p>` +
      `<p>Đã hoàn thành khóa học: <strong>{{courseTitle}}</strong> (Lớp: <strong>{{classCode}}</strong>)</p>` +
      `<p>Ngày cấp: <strong>{{issuedDate}}</strong> — Hiệu lực: <strong>{{expiresDate}}</strong></p>` +
      `</section>` +
      `<footer style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px;">` +
      `<div class="qr-box"><small>Tra cứu QR: {{qrVerifyUrl}}<br/>SHA-256: {{verificationHash}}</small></div>` +
      `<div class="signer-box" style="text-align: center;"><strong>{{signerTitle}}</strong><br/><br/><strong>{{signerName}}</strong></div>` +
      `</footer></div>`
    );
  }

  private extractTagText(html: string, tag: 'h1' | 'h2', fallback: string): string {
    const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const match = regex.exec(html);
    if (!match || !match[1]) return fallback;
    const stripped = match[1].replace(/<[^>]+>/g, '').trim();
    return stripped || fallback;
  }

  private extractAccentColor(html: string, fallback = '#D99A2B'): string {
    const borderMatch = /border:[^;]*?(#[0-9A-Fa-f]{6})/i.exec(html);
    if (borderMatch && borderMatch[1]) return borderMatch[1].toUpperCase();
    return fallback;
  }

  private computeMonthsBetween(issuedIso: string, expiresIso: string | null): number | null {
    if (!expiresIso) return null;
    const start = new Date(issuedIso);
    const end = new Date(expiresIso);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    const months =
      (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (end.getUTCMonth() - start.getUTCMonth());
    return months > 0 ? months : null;
  }

  private async hydrateFromPostgres(pool: Pool): Promise<void> {
    const [tplRes, revRes, certRes, notifRes] = await Promise.all([
      pool.query(
        `SELECT id, code, name, description, layout_html, background_key,
                dynamic_fields, default_validity_months, signer_name, signer_title,
                is_default, status, created_by, created_at, updated_at
         FROM certificate_templates
         ORDER BY is_default DESC, created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, enrollment_id, class_id, learner_id, content_pct, attendance_pct,
                quiz_score, final_exam_score, assignment_score, final_weighted_score,
                system_proposal, final_decision, reviewed_by, reviewed_at, note,
                created_at, updated_at
         FROM completion_reviews
         ORDER BY created_at ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, cert_code, serial_year, serial_number, enrollment_id,
                learner_id, course_id, class_id, template_id, issued_at, expires_at,
                pdf_storage_key, verification_hash, signature_mode, qr_verify_url,
                snapshot_payload, status, issued_by, revoked_by, revoked_reason,
                revoked_at, created_at, updated_at
         FROM certificates
         ORDER BY serial_year DESC, serial_number DESC, issued_at DESC`,
      ),
      pool.query(
        `SELECT id, recipient_id, category, type, title, body, action_url,
                metadata, is_read, read_at, created_at
         FROM notifications
         ORDER BY created_at DESC, id DESC`,
      ),
    ]);

    this.certificateTemplates = tplRes.rows.map((r) => {
      const layoutHtml = String(r.layout_html ?? '');
      const status: CertificateTemplateRecordStatus =
        String(r.status).toUpperCase() === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE';
      return {
        id: String(r.id),
        code: String(r.code),
        name: String(r.name),
        description: r.description !== null && r.description !== undefined ? String(r.description) : null,
        titleText: this.extractTagText(layoutHtml, 'h1', 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC'),
        issuerName: this.extractTagText(
          layoutHtml,
          'h2',
          'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)',
        ),
        signerName: String(r.signer_name),
        signerTitle: String(r.signer_title),
        layoutHtml,
        backgroundKey: r.background_key ? String(r.background_key) : null,
        accentColor: this.extractAccentColor(layoutHtml, '#D99A2B'),
        dynamicFields: Array.isArray(r.dynamic_fields)
          ? r.dynamic_fields.map((f: unknown) => String(f))
          : [...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS],
        defaultValidityMonths:
          r.default_validity_months !== null && r.default_validity_months !== undefined
            ? Number(r.default_validity_months)
            : null,
        signatureMode: 'QR_SEAL',
        isDefault: Boolean(r.is_default),
        status,
        isActive: status === 'ACTIVE',
        createdBy: r.created_by ? String(r.created_by) : null,
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at ?? r.created_at),
      };
    });

    this.completionReviews = revRes.rows.map((r) => {
      const note = r.note !== null && r.note !== undefined ? String(r.note) : null;
      return {
        id: String(r.id),
        enrollmentId: String(r.enrollment_id),
        classId: String(r.class_id),
        learnerId: String(r.learner_id),
        contentPct: Number(r.content_pct ?? 0),
        attendancePct: Number(r.attendance_pct ?? 100),
        quizScore:
          r.quiz_score !== null && r.quiz_score !== undefined ? Number(r.quiz_score) : null,
        finalExamScore:
          r.final_exam_score !== null && r.final_exam_score !== undefined
            ? Number(r.final_exam_score)
            : null,
        assignmentScore:
          r.assignment_score !== null && r.assignment_score !== undefined
            ? Number(r.assignment_score)
            : null,
        finalWeightedScore: Number(r.final_weighted_score ?? 0),
        systemProposal: (r.system_proposal as CompletionProposal) || 'REVIEW',
        proposalReasons: note ? [note] : [],
        finalDecision: (r.final_decision as CompletionDecision) || 'PENDING',
        reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
        reviewedAt: this.toNullableIsoString(r.reviewed_at),
        note,
        createdAt: this.toIsoString(r.created_at),
        updatedAt: this.toIsoString(r.updated_at ?? r.created_at),
      };
    });

    const reviewByEnrollment = new Map<string, string>();
    for (const rev of this.completionReviews) {
      reviewByEnrollment.set(rev.enrollmentId, rev.id);
    }

    this.certificates = certRes.rows.map((r) => {
      const issuedAt = this.toIsoString(r.issued_at);
      const expiresAt = this.toNullableIsoString(r.expires_at);
      const snap =
        r.snapshot_payload && typeof r.snapshot_payload === 'object'
          ? (r.snapshot_payload as StoredCertificateSnapshotPayload)
          : ({} as StoredCertificateSnapshotPayload);
      const validityMonths =
        typeof snap.validityMonths === 'number'
          ? snap.validityMonths
          : this.computeMonthsBetween(issuedAt, expiresAt);
      const enrollmentId = String(r.enrollment_id);
      return {
        id: String(r.id),
        certCode: String(r.cert_code),
        serialYear: Number(r.serial_year),
        serialNumber: Number(r.serial_number),
        enrollmentId,
        completionReviewId: reviewByEnrollment.get(enrollmentId) ?? null,
        learnerId: String(r.learner_id),
        courseId: String(r.course_id),
        classId: String(r.class_id),
        templateId: String(r.template_id),
        issuedAt,
        expiresAt,
        validityMonths,
        pdfStorageKey: r.pdf_storage_key ? String(r.pdf_storage_key) : null,
        verificationHash: String(r.verification_hash),
        signatureMode: (r.signature_mode as CertificateSignatureMode) || 'QR_SEAL',
        qrVerifyUrl: String(r.qr_verify_url),
        snapshotPayload: snap,
        status: (r.status as CertificateStatus) || 'VALID',
        issuedBy: r.issued_by ? String(r.issued_by) : null,
        revokedBy: r.revoked_by ? String(r.revoked_by) : null,
        revokedReason: r.revoked_reason ? String(r.revoked_reason) : null,
        revokedAt: this.toNullableIsoString(r.revoked_at),
        createdAt: this.toIsoString(r.created_at ?? r.issued_at),
        updatedAt: this.toIsoString(r.updated_at ?? r.issued_at),
      };
    });

    this.notifications = notifRes.rows.map((r) => {
      const rawType = String(r.type) as NotificationType;
      const category =
        (r.category as NotificationCategory) ||
        NOTIFICATION_TYPE_CATEGORY_MAP[rawType] ||
        'SYSTEM';
      return {
        id: String(r.id),
        recipientId: String(r.recipient_id),
        category,
        type: rawType,
        title: String(r.title),
        body: String(r.body),
        actionUrl: r.action_url ? String(r.action_url) : null,
        metadata:
          r.metadata && typeof r.metadata === 'object'
            ? (r.metadata as Record<string, unknown>)
            : {},
        isRead: Boolean(r.is_read),
        readAt: this.toNullableIsoString(r.read_at),
        createdAt: this.toIsoString(r.created_at),
      };
    });
  }

  // ===========================================================================
  // 1. CERTIFICATE TEMPLATES (certificate_templates)
  // ===========================================================================

  public listCertificateTemplates(filter?: {
    activeOnly?: boolean;
  }): StoredCertificateTemplateRecord[] {
    return this.certificateTemplates
      .filter((t) => !filter?.activeOnly || t.isActive)
      .sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return a.createdAt.localeCompare(b.createdAt);
      })
      .map((t) => this.cloneTemplate(t));
  }

  public getCertificateTemplateById(
    id: string | null | undefined,
  ): StoredCertificateTemplateRecord | undefined {
    if (!id) return undefined;
    const found = this.certificateTemplates.find((t) => t.id === id);
    return found ? this.cloneTemplate(found) : undefined;
  }

  public getCertificateTemplateByCode(
    code: string | null | undefined,
  ): StoredCertificateTemplateRecord | undefined {
    if (!code) return undefined;
    const upper = code.trim().toUpperCase();
    const found = this.certificateTemplates.find((t) => t.code.toUpperCase() === upper);
    return found ? this.cloneTemplate(found) : undefined;
  }

  public getDefaultCertificateTemplate(): StoredCertificateTemplateRecord | undefined {
    const activeDefault = this.certificateTemplates.find((t) => t.isDefault && t.isActive);
    if (activeDefault) return this.cloneTemplate(activeDefault);
    const anyActive = this.certificateTemplates.find((t) => t.isActive);
    return anyActive ? this.cloneTemplate(anyActive) : undefined;
  }

  public countCertificatesByTemplateId(templateId: string): number {
    return this.certificates.filter((c) => c.templateId === templateId).length;
  }

  private generateTemplateCode(): string {
    let seq = this.certificateTemplates.length + 1;
    while (true) {
      const candidate = `TPL-VBS-${String(seq).padStart(3, '0')}`;
      if (!this.getCertificateTemplateByCode(candidate)) {
        return candidate;
      }
      seq += 1;
    }
  }

  public async createCertificateTemplate(input: {
    code?: string;
    name: string;
    description?: string | null;
    titleText?: string;
    issuerName?: string;
    signerName: string;
    signerTitle: string;
    layoutHtml?: string | null;
    backgroundKey?: string | null;
    accentColor?: string;
    dynamicFields?: string[];
    defaultValidityMonths?: number | null;
    signatureMode?: CertificateSignatureMode;
    isDefault?: boolean;
    isActive?: boolean;
    createdBy?: string | null;
  }): Promise<StoredCertificateTemplateRecord> {
    const cleanCode = (input.code?.trim() || this.generateTemplateCode()).toUpperCase();
    if (this.getCertificateTemplateByCode(cleanCode)) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        `Mã mẫu chứng chỉ '${cleanCode}' đã tồn tại trên hệ thống.`,
      );
    }

    const now = new Date().toISOString();
    const titleText = input.titleText?.trim() || 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC';
    const issuerName =
      input.issuerName?.trim() || 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)';
    const accentColor = (input.accentColor?.trim() || '#D99A2B').toUpperCase();
    const isActive = input.isActive ?? true;
    const status: CertificateTemplateRecordStatus = isActive ? 'ACTIVE' : 'ARCHIVED';
    const layoutHtml =
      input.layoutHtml?.trim() ||
      this.buildDefaultLayoutHtml({ titleText, issuerName, accentColor });

    const isDefault = Boolean(input.isDefault);
    if (isDefault) {
      for (const tpl of this.certificateTemplates) {
        tpl.isDefault = false;
      }
    }

    const record: StoredCertificateTemplateRecord = {
      id: generateUuidV7(),
      code: cleanCode,
      name: input.name.trim(),
      description: input.description ?? null,
      titleText,
      issuerName,
      signerName: input.signerName.trim(),
      signerTitle: input.signerTitle.trim(),
      layoutHtml,
      backgroundKey: input.backgroundKey ?? null,
      accentColor,
      dynamicFields: input.dynamicFields
        ? [...input.dynamicFields]
        : [...DEFAULT_CERTIFICATE_DYNAMIC_FIELDS],
      defaultValidityMonths:
        input.defaultValidityMonths !== undefined ? input.defaultValidityMonths : null,
      signatureMode: input.signatureMode ?? 'QR_SEAL',
      isDefault,
      status,
      isActive,
      createdBy: input.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      if (isDefault) {
        await pool.query(`UPDATE certificate_templates SET is_default = FALSE WHERE is_default = TRUE`);
      }
      await pool.query(
        `INSERT INTO certificate_templates (
           id, code, name, description, layout_html, background_key,
           dynamic_fields, default_validity_months, signer_name, signer_title,
           is_default, status, created_by, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          record.id,
          record.code,
          record.name,
          record.description,
          record.layoutHtml,
          record.backgroundKey,
          JSON.stringify(record.dynamicFields),
          record.defaultValidityMonths,
          record.signerName,
          record.signerTitle,
          record.isDefault,
          record.status,
          record.createdBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.certificateTemplates.push(record);
    return this.cloneTemplate(record);
  }

  public async updateCertificateTemplate(
    id: string,
    patch: Partial<{
      code: string;
      name: string;
      description: string | null;
      titleText: string;
      issuerName: string;
      signerName: string;
      signerTitle: string;
      layoutHtml: string | null;
      backgroundKey: string | null;
      accentColor: string;
      dynamicFields: string[];
      defaultValidityMonths: number | null;
      signatureMode: CertificateSignatureMode;
      isDefault: boolean;
      isActive: boolean;
    }>,
  ): Promise<StoredCertificateTemplateRecord> {
    const idx = this.certificateTemplates.findIndex((t) => t.id === id);
    if (idx < 0) {
      throw new AppException('CERTIFICATE_TEMPLATE_NOT_FOUND');
    }

    const current = this.cloneTemplate(this.certificateTemplates[idx]);
    if (patch.code !== undefined) {
      const cleanCode = patch.code.trim().toUpperCase();
      const dup = this.certificateTemplates.find(
        (t) => t.id !== id && t.code.toUpperCase() === cleanCode,
      );
      if (dup) {
        throw new AppException(
          'RESOURCE_CONFLICT',
          `Mã mẫu chứng chỉ '${cleanCode}' đã thuộc về mẫu chứng chỉ khác.`,
        );
      }
      current.code = cleanCode;
    }

    if (patch.isActive === false && this.countCertificatesByTemplateId(id) > 0) {
      throw new AppException('CERTIFICATE_TEMPLATE_IN_USE');
    }

    if (patch.name !== undefined) current.name = patch.name.trim();
    if (patch.description !== undefined) current.description = patch.description;
    if (patch.titleText !== undefined) current.titleText = patch.titleText.trim();
    if (patch.issuerName !== undefined) current.issuerName = patch.issuerName.trim();
    if (patch.signerName !== undefined) current.signerName = patch.signerName.trim();
    if (patch.signerTitle !== undefined) current.signerTitle = patch.signerTitle.trim();
    if (patch.backgroundKey !== undefined) current.backgroundKey = patch.backgroundKey;
    if (patch.accentColor !== undefined) current.accentColor = patch.accentColor.trim().toUpperCase();
    if (patch.dynamicFields !== undefined) current.dynamicFields = [...patch.dynamicFields];
    if (patch.defaultValidityMonths !== undefined) {
      current.defaultValidityMonths = patch.defaultValidityMonths;
    }
    if (patch.signatureMode !== undefined) current.signatureMode = patch.signatureMode;
    if (patch.layoutHtml !== undefined) {
      current.layoutHtml =
        patch.layoutHtml?.trim() ||
        this.buildDefaultLayoutHtml({
          titleText: current.titleText,
          issuerName: current.issuerName,
          accentColor: current.accentColor,
        });
    }
    if (patch.isActive !== undefined) {
      current.isActive = patch.isActive;
      current.status = patch.isActive ? 'ACTIVE' : 'ARCHIVED';
    }
    if (patch.isDefault !== undefined) {
      if (patch.isDefault) {
        for (const tpl of this.certificateTemplates) {
          if (tpl.id !== id) tpl.isDefault = false;
        }
      }
      current.isDefault = patch.isDefault;
    }
    current.updatedAt = new Date().toISOString();

    const pool = this.activePool;
    if (pool) {
      if (patch.isDefault) {
        await pool.query(
          `UPDATE certificate_templates SET is_default = FALSE WHERE id <> $1 AND is_default = TRUE`,
          [id],
        );
      }
      await pool.query(
        `UPDATE certificate_templates
         SET code = $2,
             name = $3,
             description = $4,
             layout_html = $5,
             background_key = $6,
             dynamic_fields = $7::jsonb,
             default_validity_months = $8,
             signer_name = $9,
             signer_title = $10,
             is_default = $11,
             status = $12,
             updated_at = $13
         WHERE id = $1`,
        [
          current.id,
          current.code,
          current.name,
          current.description,
          current.layoutHtml,
          current.backgroundKey,
          JSON.stringify(current.dynamicFields),
          current.defaultValidityMonths,
          current.signerName,
          current.signerTitle,
          current.isDefault,
          current.status,
          current.updatedAt,
        ],
      );
    }

    this.certificateTemplates[idx] = current;
    return this.cloneTemplate(current);
  }

  // ===========================================================================
  // 2. COMPLETION REVIEWS (completion_reviews)
  // ===========================================================================

  public listAllCompletionReviews(): StoredCompletionReviewRecord[] {
    return this.completionReviews.map((r) => this.cloneCompletionReview(r));
  }

  public listCompletionReviewsByClass(classId: string): StoredCompletionReviewRecord[] {
    return this.completionReviews
      .filter((r) => r.classId === classId)
      .map((r) => this.cloneCompletionReview(r));
  }

  public listCompletionReviewsByLearner(learnerId: string): StoredCompletionReviewRecord[] {
    return this.completionReviews
      .filter((r) => r.learnerId === learnerId)
      .map((r) => this.cloneCompletionReview(r));
  }

  public getCompletionReviewById(
    id: string | null | undefined,
  ): StoredCompletionReviewRecord | undefined {
    if (!id) return undefined;
    const found = this.completionReviews.find((r) => r.id === id);
    return found ? this.cloneCompletionReview(found) : undefined;
  }

  public getCompletionReviewByEnrollment(
    enrollmentId: string | null | undefined,
  ): StoredCompletionReviewRecord | undefined {
    if (!enrollmentId) return undefined;
    const found = this.completionReviews.find((r) => r.enrollmentId === enrollmentId);
    return found ? this.cloneCompletionReview(found) : undefined;
  }

  public async upsertCompletionReviewEvaluation(input: {
    enrollmentId: string;
    classId: string;
    learnerId: string;
    contentPct: number;
    attendancePct: number;
    quizScore: number | null;
    finalExamScore: number | null;
    assignmentScore: number | null;
    finalWeightedScore: number;
    systemProposal: CompletionProposal;
    proposalReasons: string[];
    resetDecisionToPending?: boolean;
    note?: string | null;
  }): Promise<StoredCompletionReviewRecord> {
    const now = new Date().toISOString();
    const existingIdx = this.completionReviews.findIndex(
      (r) => r.enrollmentId === input.enrollmentId,
    );

    const clampPct = (v: number): number =>
      Math.min(100, Math.max(0, Math.round(v * 100) / 100));
    const clampScore = (v: number | null): number | null =>
      v === null || v === undefined ? null : Math.min(100, Math.max(0, Math.round(v * 100) / 100));

    let record: StoredCompletionReviewRecord;
    if (existingIdx >= 0) {
      const prev = this.completionReviews[existingIdx];
      const resetDecision = Boolean(input.resetDecisionToPending);
      record = {
        ...prev,
        classId: input.classId,
        learnerId: input.learnerId,
        contentPct: clampPct(input.contentPct),
        attendancePct: clampPct(input.attendancePct),
        quizScore: clampScore(input.quizScore),
        finalExamScore: clampScore(input.finalExamScore),
        assignmentScore: clampScore(input.assignmentScore),
        finalWeightedScore: clampPct(input.finalWeightedScore),
        systemProposal: input.systemProposal,
        proposalReasons: [...input.proposalReasons],
        finalDecision: resetDecision ? 'PENDING' : prev.finalDecision,
        reviewedBy: resetDecision ? null : prev.reviewedBy,
        reviewedAt: resetDecision ? null : prev.reviewedAt,
        note: input.note !== undefined ? input.note : prev.note,
        updatedAt: now,
      };
    } else {
      record = {
        id: generateUuidV7(),
        enrollmentId: input.enrollmentId,
        classId: input.classId,
        learnerId: input.learnerId,
        contentPct: clampPct(input.contentPct),
        attendancePct: clampPct(input.attendancePct),
        quizScore: clampScore(input.quizScore),
        finalExamScore: clampScore(input.finalExamScore),
        assignmentScore: clampScore(input.assignmentScore),
        finalWeightedScore: clampPct(input.finalWeightedScore),
        systemProposal: input.systemProposal,
        proposalReasons: [...input.proposalReasons],
        finalDecision: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        note: input.note ?? (input.proposalReasons.join(' ') || null),
        createdAt: now,
        updatedAt: now,
      };
    }

    const pool = this.activePool;
    if (pool) {
      const saved = await pool.query<{ id: string }>(
        `INSERT INTO completion_reviews (
           id, enrollment_id, class_id, learner_id,
           content_pct, attendance_pct, quiz_score, final_exam_score, assignment_score,
           final_weighted_score, system_proposal, final_decision,
           reviewed_by, reviewed_at, note, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (enrollment_id) DO UPDATE SET
           class_id             = EXCLUDED.class_id,
           learner_id           = EXCLUDED.learner_id,
           content_pct          = EXCLUDED.content_pct,
           attendance_pct       = EXCLUDED.attendance_pct,
           quiz_score           = EXCLUDED.quiz_score,
           final_exam_score     = EXCLUDED.final_exam_score,
           assignment_score     = EXCLUDED.assignment_score,
           final_weighted_score = EXCLUDED.final_weighted_score,
           system_proposal      = EXCLUDED.system_proposal,
           final_decision       = EXCLUDED.final_decision,
           reviewed_by          = EXCLUDED.reviewed_by,
           reviewed_at          = EXCLUDED.reviewed_at,
           note                 = EXCLUDED.note,
           updated_at           = EXCLUDED.updated_at
         RETURNING id`,
        [
          record.id,
          record.enrollmentId,
          record.classId,
          record.learnerId,
          record.contentPct,
          record.attendancePct,
          record.quizScore ?? 0,
          record.finalExamScore ?? 0,
          record.assignmentScore ?? 0,
          record.finalWeightedScore,
          record.systemProposal,
          record.finalDecision,
          record.reviewedBy,
          record.reviewedAt,
          record.note,
          record.createdAt,
          record.updatedAt,
        ],
      );
      if (saved.rows[0]?.id) {
        record.id = String(saved.rows[0].id);
      }
    }

    if (existingIdx >= 0) {
      this.completionReviews[existingIdx] = record;
    } else {
      this.completionReviews.push(record);
    }
    return this.cloneCompletionReview(record);
  }

  public async recordCompletionApprovalDecision(input: {
    enrollmentId: string;
    decision: 'APPROVED_PASS' | 'APPROVED_FAIL';
    reviewedBy: string;
    reviewedAt?: string;
    note?: string | null;
  }): Promise<StoredCompletionReviewRecord> {
    const idx = this.completionReviews.findIndex(
      (r) => r.enrollmentId === input.enrollmentId,
    );
    if (idx < 0) {
      throw new AppException('COMPLETION_REVIEW_NOT_FOUND');
    }

    const now = input.reviewedAt ?? new Date().toISOString();
    const current = this.cloneCompletionReview(this.completionReviews[idx]);
    current.finalDecision = input.decision;
    current.reviewedBy = input.reviewedBy;
    current.reviewedAt = now;
    if (input.note !== undefined) {
      current.note = input.note;
    }
    current.updatedAt = now;

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE completion_reviews
         SET final_decision = $2,
             reviewed_by    = $3,
             reviewed_at    = $4,
             note           = $5,
             updated_at     = $6
         WHERE id = $1`,
        [
          current.id,
          current.finalDecision,
          current.reviewedBy,
          current.reviewedAt,
          current.note,
          current.updatedAt,
        ],
      );
    }

    this.completionReviews[idx] = current;
    return this.cloneCompletionReview(current);
  }

  // ===========================================================================
  // 3. CERTIFICATES (certificates — VBS-YYYY-XXXX + QR + SHA-256)
  // ===========================================================================

  public resolveEffectiveCertificateStatus(
    cert: Pick<StoredCertificateRecord, 'status' | 'expiresAt'>,
    nowMs = Date.now(),
  ): CertificateStatus {
    if (cert.status === 'REVOKED') return 'REVOKED';
    if (cert.expiresAt) {
      const expMs = Date.parse(cert.expiresAt);
      if (Number.isFinite(expMs) && expMs < nowMs) {
        return 'EXPIRED';
      }
    }
    return cert.status === 'EXPIRED' ? 'EXPIRED' : 'VALID';
  }

  public isCertificateExpiringSoon(
    cert: Pick<StoredCertificateRecord, 'status' | 'expiresAt'>,
    nowMs = Date.now(),
    windowDays = CERT_EXPIRING_SOON_DAYS,
  ): boolean {
    const effective = this.resolveEffectiveCertificateStatus(cert, nowMs);
    if (effective !== 'VALID' || !cert.expiresAt) return false;
    const expMs = Date.parse(cert.expiresAt);
    if (!Number.isFinite(expMs)) return false;
    const diffMs = expMs - nowMs;
    return diffMs >= 0 && diffMs <= windowDays * 24 * 60 * 60 * 1000;
  }

  public listAllCertificates(nowMs = Date.now()): StoredCertificateRecord[] {
    return this.certificates
      .slice()
      .sort(
        (a, b) =>
          b.serialYear - a.serialYear ||
          b.serialNumber - a.serialNumber ||
          Date.parse(b.issuedAt) - Date.parse(a.issuedAt),
      )
      .map((c) => this.cloneCertificate(c, nowMs));
  }

  public listCertificates(
    filter?: {
      learnerId?: string;
      courseId?: string;
      classId?: string;
      templateId?: string;
      status?: CertificateStatus;
      expiringSoon?: boolean;
    },
    nowMs = Date.now(),
  ): StoredCertificateRecord[] {
    return this.listAllCertificates(nowMs)
      .filter((c) => !filter?.learnerId || c.learnerId === filter.learnerId)
      .filter((c) => !filter?.courseId || c.courseId === filter.courseId)
      .filter((c) => !filter?.classId || c.classId === filter.classId)
      .filter((c) => !filter?.templateId || c.templateId === filter.templateId)
      .filter((c) => !filter?.status || c.status === filter.status)
      .filter(
        (c) =>
          filter?.expiringSoon === undefined ||
          this.isCertificateExpiringSoon(c, nowMs) === filter.expiringSoon,
      );
  }

  public getCertificateById(
    id: string | null | undefined,
    nowMs = Date.now(),
  ): StoredCertificateRecord | undefined {
    if (!id) return undefined;
    const found = this.certificates.find((c) => c.id === id);
    return found ? this.cloneCertificate(found, nowMs) : undefined;
  }

  public getCertificateByCode(
    certCode: string | null | undefined,
    nowMs = Date.now(),
  ): StoredCertificateRecord | undefined {
    if (!certCode) return undefined;
    const upper = certCode.trim().toUpperCase();
    const found = this.certificates.find((c) => c.certCode.toUpperCase() === upper);
    return found ? this.cloneCertificate(found, nowMs) : undefined;
  }

  public getCertificateByEnrollment(
    enrollmentId: string | null | undefined,
    nowMs = Date.now(),
  ): StoredCertificateRecord | undefined {
    if (!enrollmentId) return undefined;
    const found = this.certificates.find((c) => c.enrollmentId === enrollmentId);
    return found ? this.cloneCertificate(found, nowMs) : undefined;
  }

  public async allocateNextCertificateSerial(
    year = new Date().getUTCFullYear(),
  ): Promise<{ serialYear: number; serialNumber: number; certCode: string }> {
    const prefix =
      (process.env.CERT_CODE_PREFIX || CERT_CODE_DEFAULT_PREFIX).trim().toUpperCase() ||
      CERT_CODE_DEFAULT_PREFIX;
    let maxSerial = this.certificates
      .filter((c) => c.serialYear === year)
      .reduce((acc, c) => Math.max(acc, c.serialNumber), 0);

    const pool = this.activePool;
    if (pool) {
      const res = await pool.query<{ max_serial: number | null }>(
        `SELECT MAX(serial_number)::int AS max_serial FROM certificates WHERE serial_year = $1`,
        [year],
      );
      const dbMax = Number(res.rows[0]?.max_serial ?? 0);
      if (Number.isFinite(dbMax) && dbMax > maxSerial) {
        maxSerial = dbMax;
      }
    }

    let nextSerial = maxSerial + 1;
    while (true) {
      const certCode = `${prefix}-${year}-${String(nextSerial).padStart(4, '0')}`;
      if (!this.certificates.some((c) => c.certCode.toUpperCase() === certCode.toUpperCase())) {
        return { serialYear: year, serialNumber: nextSerial, certCode };
      }
      nextSerial += 1;
    }
  }

  public async createCertificate(input: {
    id?: string;
    certCode: string;
    serialYear: number;
    serialNumber: number;
    enrollmentId: string;
    completionReviewId?: string | null;
    learnerId: string;
    courseId: string;
    classId: string;
    templateId: string;
    issuedAt: string;
    expiresAt: string | null;
    validityMonths: number | null;
    pdfStorageKey?: string | null;
    verificationHash: string;
    signatureMode?: CertificateSignatureMode;
    qrVerifyUrl: string;
    snapshotPayload: StoredCertificateSnapshotPayload;
    issuedBy: string | null;
  }): Promise<StoredCertificateRecord> {
    const existingByEnrollment = this.getCertificateByEnrollment(input.enrollmentId);
    if (existingByEnrollment) {
      return existingByEnrollment;
    }

    const now = new Date().toISOString();
    const record: StoredCertificateRecord = {
      id: input.id ?? generateUuidV7(),
      certCode: input.certCode.trim().toUpperCase(),
      serialYear: input.serialYear,
      serialNumber: input.serialNumber,
      enrollmentId: input.enrollmentId,
      completionReviewId: input.completionReviewId ?? null,
      learnerId: input.learnerId,
      courseId: input.courseId,
      classId: input.classId,
      templateId: input.templateId,
      issuedAt: input.issuedAt,
      expiresAt: input.expiresAt,
      validityMonths: input.validityMonths,
      pdfStorageKey:
        input.pdfStorageKey ?? `certificates/${input.serialYear}/${input.certCode}.pdf`,
      verificationHash: input.verificationHash,
      signatureMode: input.signatureMode ?? 'QR_SEAL',
      qrVerifyUrl: input.qrVerifyUrl,
      snapshotPayload: this.cloneValue(input.snapshotPayload),
      status: 'VALID',
      issuedBy: input.issuedBy,
      revokedBy: null,
      revokedReason: null,
      revokedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO certificates (
           id, cert_code, serial_year, serial_number,
           enrollment_id, learner_id, course_id, class_id, template_id,
           issued_at, expires_at, pdf_storage_key, verification_hash,
           signature_mode, qr_verify_url, snapshot_payload,
           status, issued_by, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19,$20)`,
        [
          record.id,
          record.certCode,
          record.serialYear,
          record.serialNumber,
          record.enrollmentId,
          record.learnerId,
          record.courseId,
          record.classId,
          record.templateId,
          record.issuedAt,
          record.expiresAt,
          record.pdfStorageKey,
          record.verificationHash,
          record.signatureMode,
          record.qrVerifyUrl,
          JSON.stringify(record.snapshotPayload),
          record.status,
          record.issuedBy,
          record.createdAt,
          record.updatedAt,
        ],
      );
    }

    this.certificates.push(record);
    return this.cloneCertificate(record);
  }

  public async revokeCertificate(input: {
    id: string;
    revokedBy: string;
    reason: string;
    revokedAt?: string;
  }): Promise<StoredCertificateRecord> {
    const idx = this.certificates.findIndex((c) => c.id === input.id);
    if (idx < 0) {
      throw new AppException('CERTIFICATE_NOT_FOUND');
    }

    const current = this.certificates[idx];
    if (current.status === 'REVOKED') {
      throw new AppException('CERTIFICATE_ALREADY_REVOKED');
    }

    const now = input.revokedAt ?? new Date().toISOString();
    const updated: StoredCertificateRecord = {
      ...current,
      status: 'REVOKED',
      revokedBy: input.revokedBy,
      revokedReason: input.reason.trim(),
      revokedAt: now,
      updatedAt: now,
      snapshotPayload: this.cloneValue(current.snapshotPayload),
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `UPDATE certificates
         SET status = 'REVOKED',
             revoked_by = $2,
             revoked_reason = $3,
             revoked_at = $4,
             updated_at = $5
         WHERE id = $1`,
        [
          updated.id,
          updated.revokedBy,
          updated.revokedReason,
          updated.revokedAt,
          updated.updatedAt,
        ],
      );
    }

    this.certificates[idx] = updated;
    return this.cloneCertificate(updated);
  }

  // ===========================================================================
  // 4. NOTIFICATIONS (notifications — Trung tâm Thông báo Sống)
  // ===========================================================================

  public listAllNotifications(): StoredNotificationRecord[] {
    return this.notifications
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((n) => this.cloneNotification(n));
  }

  public getNotificationById(
    id: string | null | undefined,
  ): StoredNotificationRecord | undefined {
    if (!id) return undefined;
    const found = this.notifications.find((n) => n.id === id);
    return found ? this.cloneNotification(found) : undefined;
  }

  public getUnreadNotificationCount(
    recipientId: string,
    category?: NotificationCategory,
  ): number {
    return this.notifications.filter(
      (n) =>
        n.recipientId === recipientId &&
        !n.isRead &&
        (!category || n.category === category),
    ).length;
  }

  public listNotificationsByRecipient(
    recipientId: string,
    filter?: {
      category?: NotificationCategory;
      unreadOnly?: boolean;
      q?: string;
      page?: number;
      limit?: number;
    },
  ): {
    items: StoredNotificationRecord[];
    total: number;
    unreadCount: number;
    page: number;
    limit: number;
  } {
    const page = Math.max(1, Math.trunc(filter?.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.trunc(filter?.limit ?? 20)));
    const qRaw = filter?.q?.trim() ?? '';
    const qNorm = qRaw ? stripVnDiacritics(qRaw) : '';

    const allForUser = this.notifications
      .filter((n) => n.recipientId === recipientId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const unreadCount = allForUser.filter((n) => !n.isRead).length;

    const filtered = allForUser
      .filter((n) => !filter?.category || n.category === filter.category)
      .filter((n) => !filter?.unreadOnly || !n.isRead)
      .filter((n) => {
        if (!qNorm) return true;
        const haystack = stripVnDiacritics(`${n.title} ${n.body} ${n.type}`);
        return haystack.includes(qNorm);
      });

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit).map((n) => this.cloneNotification(n));

    return {
      items,
      total,
      unreadCount,
      page,
      limit,
    };
  }

  public async createNotification(input: {
    id?: string;
    recipientId: string;
    category?: NotificationCategory;
    type: NotificationType;
    title: string;
    body: string;
    actionUrl?: string | null;
    metadata?: Record<string, unknown> | null;
    isRead?: boolean;
    readAt?: string | null;
    createdAt?: string;
  }): Promise<StoredNotificationRecord> {
    const now = input.createdAt ?? new Date().toISOString();
    const category =
      input.category ?? NOTIFICATION_TYPE_CATEGORY_MAP[input.type] ?? 'SYSTEM';
    const isRead = Boolean(input.isRead);

    const record: StoredNotificationRecord = {
      id: input.id ?? generateUuidV7(),
      recipientId: input.recipientId,
      category,
      type: input.type,
      title: input.title.trim(),
      body: input.body.trim(),
      actionUrl: input.actionUrl ?? null,
      metadata: input.metadata ? this.cloneValue(input.metadata) : {},
      isRead,
      readAt: isRead ? (input.readAt ?? now) : null,
      createdAt: now,
    };

    const pool = this.activePool;
    if (pool) {
      await pool.query(
        `INSERT INTO notifications (
           id, recipient_id, category, type, title, body,
           action_url, metadata, is_read, read_at, created_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)`,
        [
          record.id,
          record.recipientId,
          record.category,
          record.type,
          record.title,
          record.body,
          record.actionUrl,
          JSON.stringify(record.metadata),
          record.isRead,
          record.readAt,
          record.createdAt,
        ],
      );
    }

    this.notifications.unshift(record);
    return this.cloneNotification(record);
  }

  public async markNotificationRead(
    id: string,
    recipientId: string,
  ): Promise<{
    notification: StoredNotificationRecord;
    updatedCount: number;
    unreadCount: number;
    readAt: string;
  }> {
    const idx = this.notifications.findIndex(
      (n) => n.id === id && n.recipientId === recipientId,
    );
    if (idx < 0) {
      // Anti-IDOR: trả 404 NOTIFICATION_NOT_FOUND kể cả khi ID tồn tại nhưng của user khác
      throw new AppException('NOTIFICATION_NOT_FOUND');
    }

    const current = this.cloneNotification(this.notifications[idx]);
    const now = new Date().toISOString();
    let updatedCount = 0;

    if (!current.isRead) {
      current.isRead = true;
      current.readAt = now;
      updatedCount = 1;

      const pool = this.activePool;
      if (pool) {
        await pool.query(
          `UPDATE notifications
           SET is_read = TRUE, read_at = $3
           WHERE id = $1 AND recipient_id = $2`,
          [current.id, recipientId, now],
        );
      }
      this.notifications[idx] = current;
    }

    return {
      notification: this.cloneNotification(current),
      updatedCount,
      unreadCount: this.getUnreadNotificationCount(recipientId),
      readAt: current.readAt ?? now,
    };
  }

  public async markAllNotificationsRead(
    recipientId: string,
    filter?: { category?: NotificationCategory },
  ): Promise<{
    updatedCount: number;
    unreadCount: number;
    readAt: string;
  }> {
    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const notif of this.notifications) {
      if (
        notif.recipientId === recipientId &&
        !notif.isRead &&
        (!filter?.category || notif.category === filter.category)
      ) {
        notif.isRead = true;
        notif.readAt = now;
        updatedCount += 1;
      }
    }

    const pool = this.activePool;
    if (pool && updatedCount > 0) {
      if (filter?.category) {
        await pool.query(
          `UPDATE notifications
           SET is_read = TRUE, read_at = $3
           WHERE recipient_id = $1 AND category = $2 AND is_read = FALSE`,
          [recipientId, filter.category, now],
        );
      } else {
        await pool.query(
          `UPDATE notifications
           SET is_read = TRUE, read_at = $2
           WHERE recipient_id = $1 AND is_read = FALSE`,
          [recipientId, now],
        );
      }
    }

    return {
      updatedCount,
      unreadCount: this.getUnreadNotificationCount(recipientId),
      readAt: now,
    };
  }
}
