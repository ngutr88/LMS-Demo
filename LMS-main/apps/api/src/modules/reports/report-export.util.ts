import * as XLSX from 'xlsx';
import {
  CERTIFICATE_SIGNATURE_MODE_LABELS_VN,
  CERTIFICATE_STATUS_LABELS_VN,
  type CertificateDto,
  DELIVERY_MODE_LABELS_VN,
  type ExportReportResponseDto,
  REPORT_EXPORT_TYPE_LABELS_VN,
  type ReportAnalyticsResponseDto,
  type ReportExportFormat,
  type ReportExportType,
} from '@lms/shared-types';

function removeVietnameseTones(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export interface BuildReportExportInput {
  format: ReportExportFormat;
  reportType: ReportExportType;
  analytics: ReportAnalyticsResponseDto;
  certificates: CertificateDto[];
  scopeLabel: string;
  generatedBy: string;
}

interface TabularReportDataset {
  titleVn: string;
  slug: string;
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  rowCount: number;
}

const REPORT_TYPE_SLUG: Record<ReportExportType, string> = {
  OVERVIEW: 'tong-quan-dao-tao',
  UNITS: 'so-sanh-don-vi',
  LEARNERS: 'tien-do-hoc-vien',
  CERTIFICATES: 'danh-sach-chung-chi',
};

const REPORT_SHEET_NAME: Record<ReportExportType, string> = {
  OVERVIEW: 'TongQuanDaoTao',
  UNITS: 'SoSanhDonViTKV',
  LEARNERS: 'TienDoHocVien',
  CERTIFICATES: 'ChungChiDaCap',
};

function formatDateVn(iso: string | null | undefined): string {
  if (!iso) return 'Vô thời hạn';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildTabularDataset(input: BuildReportExportInput): TabularReportDataset {
  const { reportType, analytics, certificates } = input;
  const titleVn = `BÁO CÁO QUẢN TRỊ ĐÀO TẠO — ${REPORT_EXPORT_TYPE_LABELS_VN[reportType].toUpperCase()}`;
  const slug = REPORT_TYPE_SLUG[reportType];
  const sheetName = REPORT_SHEET_NAME[reportType];

  if (reportType === 'OVERVIEW') {
    const k = analytics.kpis;
    const headers = ['Nhóm chỉ tiêu', 'Chỉ tiêu thống kê', 'Giá trị', 'Đơn vị tính', 'Ghi chú'];
    const rows: Array<Array<string | number>> = [
      ['KPI Tổng quan', 'Tổng số học viên trong phạm vi', k.totalLearners, 'Học viên', 'Theo DataScope hiện hành'],
      ['KPI Tổng quan', 'Tổng số lớp học', k.totalClasses, 'Lớp học', 'Tất cả hình thức đào tạo'],
      ['KPI Tổng quan', 'Tổng lượt ghi danh', k.totalEnrollments, 'Lượt', 'Không tính hồ sơ đã từ chối/hủy'],
      ['KPI Tổng quan', 'Lượt ghi danh đã hoàn thành', k.completedEnrollments, 'Lượt', 'Đã hoàn thành khóa học'],
      ['KPI Tổng quan', 'Lượt ghi danh đang học', k.inProgressEnrollments, 'Lượt', 'Đang trong tiến trình học'],
      ['KPI Tổng quan', 'Lượt ghi danh chưa bắt đầu', k.notStartedEnrollments, 'Lượt', 'Chờ học hoặc tiến độ 0%'],
      ['KPI Tổng quan', 'Tỷ lệ hoàn thành đào tạo', k.completionRatePct, '%', 'Hoàn thành / Tổng ghi danh'],
      [
        'KPI Tổng quan',
        'Điểm sát hạch trung bình',
        k.averageScore !== null ? k.averageScore : 'Chưa có',
        'Điểm (thang 10)',
        'Trung bình các lượt thi đã nộp',
      ],
      ['KPI Tổng quan', 'Tổng giờ đào tạo tích lũy', k.totalTrainingHours, 'Giờ', 'Tính theo thời lượng khóa học'],
      ['Chứng chỉ số', 'Tổng chứng chỉ điện tử đã cấp', k.certificatesIssued, 'Chứng chỉ', 'Mã chuẩn VBS-YYYY-XXXX'],
      ['Chứng chỉ số', 'Chứng chỉ đang còn hiệu lực', k.certificatesValid ?? 0, 'Chứng chỉ', 'Trạng thái VALID'],
      ['Chứng chỉ số', 'Chứng chỉ đã thu hồi', k.certificatesRevoked ?? 0, 'Chứng chỉ', 'Trạng thái REVOKED'],
    ];

    for (const dm of analytics.deliveryModeBreakdown) {
      rows.push([
        'Cơ cấu hình thức',
        DELIVERY_MODE_LABELS_VN[dm.deliveryMode] ?? dm.label,
        dm.enrollmentCount,
        'Lượt ghi danh',
        `${dm.classCount} lớp (${dm.percentage}%)`,
      ]);
    }

    for (const trend of analytics.monthlyTrends) {
      rows.push([
        'Xu hướng theo kỳ',
        `Kỳ ${trend.label}`,
        trend.enrolledCount,
        'Lượt ghi danh',
        `Hoàn thành: ${trend.completedCount} | Chứng chỉ: ${trend.certificatesIssuedCount}`,
      ]);
    }

    return {
      titleVn,
      slug,
      sheetName,
      headers,
      rows,
      rowCount: rows.length,
    };
  }

  if (reportType === 'UNITS') {
    const headers = [
      'Mã đơn vị',
      'Tên đơn vị thành viên TKV',
      'Số lớp',
      'Số học viên',
      'Tổng ghi danh',
      'Đã hoàn thành',
      'Đang học',
      'Chưa bắt đầu',
      'Tỷ lệ hoàn thành (%)',
      'Điểm TB',
      'Chứng chỉ đã cấp',
      'Tổng giờ đào tạo',
      'Chi phí ước tính (VNĐ)',
    ];
    const rows: Array<Array<string | number>> = analytics.unitSummaries.map((u) => [
      u.orgCode,
      u.orgName,
      u.totalClasses,
      u.totalLearners,
      u.totalEnrollments,
      u.completedEnrollments,
      u.inProgressEnrollments,
      u.notStartedEnrollments,
      u.completionRatePct,
      u.averageScore !== null ? u.averageScore : '',
      u.certificatesIssued,
      u.totalTrainingHours,
      u.estimatedCostVnd ?? 0,
    ]);

    return {
      titleVn,
      slug,
      sheetName,
      headers,
      rows,
      rowCount: rows.length,
    };
  }

  if (reportType === 'LEARNERS') {
    const headers = [
      'Mã nhân viên',
      'Họ và tên học viên',
      'Mã đơn vị',
      'Đơn vị công tác',
      'Chức danh',
      'Tổng lớp ghi danh',
      'Đã hoàn thành',
      'Đang học',
      'Chưa bắt đầu',
      'Tiến độ TB (%)',
      'Điểm thi TB',
      'Giờ học tích lũy',
      'Số chứng chỉ',
    ];
    const rows: Array<Array<string | number>> = analytics.learnerProgress.map((l) => [
      l.employeeCode ?? '',
      l.learnerFullName,
      l.orgCode ?? '',
      l.orgName,
      l.positionName ?? '',
      l.totalEnrollments,
      l.completedEnrollments,
      l.inProgressEnrollments,
      l.notStartedEnrollments,
      l.averageProgressPct,
      l.averageExamScore !== null ? l.averageExamScore : '',
      l.accumulatedHours,
      l.certificatesCount,
    ]);

    return {
      titleVn,
      slug,
      sheetName,
      headers,
      rows,
      rowCount: rows.length,
    };
  }

  // CERTIFICATES
  const headers = [
    'Mã chứng chỉ',
    'Họ và tên học viên',
    'Mã nhân viên',
    'Đơn vị công tác',
    'Mã khóa học',
    'Tên khóa học',
    'Mã lớp',
    'Điểm tổng kết',
    'Ngày cấp',
    'Thời hạn hiệu lực',
    'Trạng thái',
    'Chế độ ký số',
    'Mã băm SHA-256',
  ];
  const rows: Array<Array<string | number>> = certificates.map((c) => [
    c.certCode,
    c.snapshot.holderFullName,
    c.snapshot.holderEmployeeCode ?? '',
    c.snapshot.orgName,
    c.snapshot.courseCode,
    c.snapshot.courseTitle,
    c.snapshot.classCode,
    c.snapshot.finalWeightedScore !== undefined && c.snapshot.finalWeightedScore !== null
      ? c.snapshot.finalWeightedScore
      : '',
    formatDateVn(c.issuedAt),
    c.expiresAt ? formatDateVn(c.expiresAt) : 'Vô thời hạn',
    CERTIFICATE_STATUS_LABELS_VN[c.status] ?? c.status,
    CERTIFICATE_SIGNATURE_MODE_LABELS_VN[c.signatureMode] ?? c.signatureMode,
    c.verificationHash,
  ]);

  return {
    titleVn,
    slug,
    sheetName,
    headers,
    rows,
    rowCount: rows.length,
  };
}

/**
 * Chống CSV Injection (Formula Injection) theo chuẩn ATTT Cấp độ 2 & escape dấu ngoặc kép RFC 4180.
 */
function escapeCsvCell(cell: string | number): string {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '0';
  }
  let str = String(cell ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvBuffer(dataset: TabularReportDataset): Buffer {
  const lines: string[] = [];
  lines.push(dataset.headers.map((h) => escapeCsvCell(h)).join(','));
  for (const row of dataset.rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  // Bắt buộc đính kèm UTF-8 BOM (\uFEFF) để Microsoft Excel mở đúng tiếng Việt có dấu
  const csvWithBom = `\uFEFF${lines.join('\r\n')}`;
  return Buffer.from(csvWithBom, 'utf8');
}

function sanitizeSheetCell(cell: string | number): string | number {
  if (typeof cell === 'number') return cell;
  const str = String(cell ?? '');
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function buildXlsxBuffer(
  dataset: TabularReportDataset,
  meta: { scopeLabel: string; generatedBy: string; generatedAt: string },
): Buffer {
  const aoa: Array<Array<string | number>> = [
    ['TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS) | TẬP ĐOÀN TKV'],
    [dataset.titleVn],
    [
      `Phạm vi dữ liệu: ${meta.scopeLabel} | Người xuất: ${meta.generatedBy} | Thời điểm kết xuất: ${meta.generatedAt}`,
    ],
    [],
    dataset.headers,
    ...dataset.rows.map((r) => r.map((c) => sanitizeSheetCell(c))),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = dataset.headers.map((h, colIdx) => {
    let maxLen = h.length;
    for (const row of dataset.rows.slice(0, 100)) {
      const cellLen = String(row[colIdx] ?? '').length;
      if (cellLen > maxLen) maxLen = cellLen;
    }
    return { wch: Math.min(48, Math.max(14, maxLen + 3)) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, dataset.sheetName.slice(0, 31));
  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return Buffer.isBuffer(out) ? out : Buffer.from(out);
}

function toPdfAsciiSafe(text: string): string {
  const ascii = removeVietnameseTones(text)
    .replace(/—|–/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Sinh tệp nhị phân PDF 1.4 chuẩn ISO 32000-1 (có bảng xref chính xác đến từng byte và %%EOF).
 */
function buildPdf14Buffer(
  dataset: TabularReportDataset,
  meta: { scopeLabel: string; generatedBy: string; generatedAt: string },
): Buffer {
  const maxRowsPerPage = 28;
  const rowChunks: Array<Array<Array<string | number>>> = [];
  if (dataset.rows.length === 0) {
    rowChunks.push([]);
  } else {
    for (let i = 0; i < dataset.rows.length; i += maxRowsPerPage) {
      rowChunks.push(dataset.rows.slice(i, i + maxRowsPerPage));
    }
  }

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3: Font Regular (/F1 Helvetica)
  // 4: Font Bold (/F2 Helvetica-Bold)
  // For each page p (0..P-1):
  //   pageObjId = 5 + p * 2
  //   contentObjId = 6 + p * 2
  const objects = new Map<number, string>();
  const pageObjIds: number[] = [];

  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objects.set(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.set(
    4,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );

  const headerLine = dataset.headers
    .slice(0, 8)
    .map((h) => removeVietnameseTones(h).slice(0, 18).padEnd(18, ' '))
    .join(' | ');

  rowChunks.forEach((chunk, pageIdx) => {
    const pageObjId = 5 + pageIdx * 2;
    const contentObjId = 6 + pageIdx * 2;
    pageObjIds.push(pageObjId);

    const streamOps: string[] = [];
    // Landscape A4: 842 x 595 pt
    streamOps.push('BT');
    streamOps.push('/F2 11 Tf');
    streamOps.push('36 558 Td');
    streamOps.push(
      `(${toPdfAsciiSafe('TAP DOAN CONG NGHIEP THAN - KHOANG SAN VIET NAM (TKV) | TRUONG QTKD VINACOMIN (VBS)')}) Tj`,
    );
    streamOps.push('0 -18 Td');
    streamOps.push('/F2 13 Tf');
    streamOps.push(`(${toPdfAsciiSafe(dataset.titleVn)}) Tj`);
    streamOps.push('0 -15 Td');
    streamOps.push('/F1 8.5 Tf');
    streamOps.push(
      `(${toPdfAsciiSafe(
        `Pham vi: ${meta.scopeLabel} | Nguoi xuat: ${meta.generatedBy} | Ket xuat: ${meta.generatedAt} | Trang ${pageIdx + 1}/${rowChunks.length}`,
      )}) Tj`,
    );

    // Table header
    streamOps.push('0 -20 Td');
    streamOps.push('/F2 7.5 Tf');
    streamOps.push(`(${toPdfAsciiSafe(headerLine)}) Tj`);
    streamOps.push('0 -10 Td');
    streamOps.push(`(${'-'.repeat(Math.min(148, headerLine.length))}) Tj`);

    streamOps.push('/F1 7.5 Tf');
    if (chunk.length === 0) {
      streamOps.push('0 -14 Td');
      streamOps.push(`(${toPdfAsciiSafe('(Khong co ban ghi phu hop voi bo loc hien tai)')}) Tj`);
    } else {
      for (const row of chunk) {
        const line = row
          .slice(0, 8)
          .map((cell) => removeVietnameseTones(String(cell ?? '')).slice(0, 18).padEnd(18, ' '))
          .join(' | ');
        streamOps.push('0 -13 Td');
        streamOps.push(`(${toPdfAsciiSafe(line)}) Tj`);
      }
    }

    // Footer
    streamOps.push('0 -20 Td');
    streamOps.push('/F1 7.5 Tf');
    streamOps.push(
      `(${toPdfAsciiSafe(
        `He thong E-Learning VBS (ATTT Cap do 2 - TCVN 11930:2017) | Tong so dong du lieu: ${dataset.rowCount}`,
      )}) Tj`,
    );
    streamOps.push('ET');

    const streamBody = streamOps.join('\n');
    const streamLength = Buffer.byteLength(streamBody, 'latin1');

    objects.set(
      contentObjId,
      `<< /Length ${streamLength} >>\nstream\n${streamBody}\nendstream`,
    );
    objects.set(
      pageObjId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
    );
  });

  const kidsRef = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  objects.set(2, `<< /Type /Pages /Kids [${kidsRef}] /Count ${pageObjIds.length} >>`);

  const maxObjId = 4 + rowChunks.length * 2;
  const chunks: string[] = [];
  const offsets = new Map<number, number>();
  let byteCursor = 0;

  const pushChunk = (str: string): void => {
    chunks.push(str);
    byteCursor += Buffer.byteLength(str, 'latin1');
  };

  // Binary comment marker per PDF 1.4 spec
  pushChunk('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  for (let objId = 1; objId <= maxObjId; objId++) {
    offsets.set(objId, byteCursor);
    const body = objects.get(objId) ?? 'null';
    pushChunk(`${objId} 0 obj\n${body}\nendobj\n`);
  }

  const xrefStart = byteCursor;
  pushChunk(`xref\n0 ${maxObjId + 1}\n`);
  pushChunk('0000000000 65535 f \n');
  for (let objId = 1; objId <= maxObjId; objId++) {
    const off = offsets.get(objId) ?? 0;
    pushChunk(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  pushChunk(
    `trailer\n<< /Size ${maxObjId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  return Buffer.from(chunks.join(''), 'latin1');
}

export function buildReportExportPayload(input: BuildReportExportInput): ExportReportResponseDto {
  const generatedAt = new Date().toISOString();
  const dateStamp = generatedAt.slice(0, 10).replace(/-/g, '');
  const dataset = buildTabularDataset(input);
  const meta = {
    scopeLabel: input.scopeLabel,
    generatedBy: input.generatedBy,
    generatedAt,
  };

  let buffer: Buffer;
  let mimeType: string;
  let ext: string;

  if (input.format === 'CSV') {
    buffer = buildCsvBuffer(dataset);
    mimeType = 'text/csv; charset=utf-8';
    ext = 'csv';
  } else if (input.format === 'XLSX') {
    buffer = buildXlsxBuffer(dataset, meta);
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    ext = 'xlsx';
  } else {
    buffer = buildPdf14Buffer(dataset, meta);
    mimeType = 'application/pdf';
    ext = 'pdf';
  }

  return {
    fileName: `bao-cao-${dataset.slug}-${dateStamp}.${ext}`,
    mimeType,
    contentBase64: buffer.toString('base64'),
    rowCount: dataset.rowCount,
    generatedAt,
  };
}
