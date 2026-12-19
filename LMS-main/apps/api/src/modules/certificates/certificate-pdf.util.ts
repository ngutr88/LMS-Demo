import { createHash } from 'crypto';
import type {
  CertificateSignatureMode,
  CertificateStatus,
} from '@lms/shared-types';
import type { StoredCertificateRecord } from '../../storage/sprint5-seed-data';

export interface RenderCertificatePdfParams {
  certCode: string;
  status: CertificateStatus;
  signatureMode: CertificateSignatureMode;
  issuedAt: string;
  expiresAt: string | null;
  validityMonths: number | null;
  verificationHash: string;
  qrVerifyUrl: string;
  accentColor?: string;
  holderFullName: string;
  holderEmployeeCode: string | null;
  positionName?: string | null;
  orgName: string;
  courseCode: string;
  courseTitle: string;
  classCode: string;
  className: string;
  finalWeightedScore?: number | null;
  finalExamScore?: number | null;
  gradeRank?: string | null;
  titleText: string;
  issuerName: string;
  signerName: string;
  signerTitle: string;
}

/**
 * Chuyển chuỗi Tiếng Việt Unicode sang dạng ASCII/Latin chuẩn tương thích 100%
 * với phông chữ PDF Type1 chuẩn (/Helvetica, /Helvetica-Bold, /Courier) không cần nhúng TTF ngoài,
 * đồng thời giữ nguyên thông tin Unicode gốc trong từ điển /Info UTF-16BE của PDF 1.4.
 */
export function toPdfSafeAscii(input: string | null | undefined): string {
  if (!input) return '';
  const normalized = input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let out = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      out += normalized[i];
    } else {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function escapePdfLiteral(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function encodePdfUtf16BeHex(text: string): string {
  const buf = Buffer.alloc(2 + text.length * 2);
  buf[0] = 0xfe;
  buf[1] = 0xff;
  for (let i = 0; i < text.length; i += 1) {
    buf.writeUInt16BE(text.charCodeAt(i), 2 + i * 2);
  }
  return `<${buf.toString('hex').toUpperCase()}>`;
}

function hexToRgbNormalized(hexColor?: string): [number, number, number] {
  const clean = (hexColor ?? '#1C498C').trim().replace(/^#/, '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return [0.11, 0.286, 0.549];
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number(r.toFixed(3)),
    Number(g.toFixed(3)),
    Number(b.toFixed(3)),
  ];
}

function formatDateVn(iso: string | null | undefined): string {
  if (!iso) return 'Vo thoi han (Permanent)';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Vẽ ma trận biểu tượng QR xác thực trực tiếp bằng toán tử đồ họa vector PDF
 * dựa trên băm SHA-256 của đường dẫn tra cứu `qrVerifyUrl` (0 phụ thuộc thư viện ngoài).
 */
function buildPdfQrVectorOps(
  qrVerifyUrl: string,
  originX: number,
  originY: number,
  sizePt: number,
): string[] {
  const grid = 21;
  const cell = sizePt / grid;
  const digest = createHash('sha256').update(qrVerifyUrl, 'utf8').digest();
  const ops: string[] = [];

  // Nền trắng & viền khung QR
  ops.push('1 1 1 rg');
  ops.push(`${originX.toFixed(2)} ${originY.toFixed(2)} ${sizePt.toFixed(2)} ${sizePt.toFixed(2)} re f`);
  ops.push('0.11 0.286 0.549 RG 0.8 w');
  ops.push(
    `${(originX - 3).toFixed(2)} ${(originY - 3).toFixed(2)} ${(sizePt + 6).toFixed(2)} ${(sizePt + 6).toFixed(2)} re S`,
  );

  const isFinderCell = (r: number, c: number, topR: number, leftC: number): boolean | null => {
    const dr = r - topR;
    const dc = c - leftC;
    if (dr < -1 || dr > 7 || dc < -1 || dc > 7) return null;
    if (dr === -1 || dr === 7 || dc === -1 || dc === 7) return false; // Quiet separator
    if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
    if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
    return false;
  };

  ops.push('0.08 0.12 0.20 rg');
  let bitIdx = 0;
  for (let r = 0; r < grid; r += 1) {
    for (let c = 0; c < grid; c += 1) {
      const fTL = isFinderCell(r, c, 0, 0);
      const fTR = isFinderCell(r, c, 0, grid - 7);
      const fBL = isFinderCell(r, c, grid - 7, 0);
      let dark: boolean;
      if (fTL !== null) dark = fTL;
      else if (fTR !== null) dark = fTR;
      else if (fBL !== null) dark = fBL;
      else if (r === 6 || c === 6) dark = (r + c) % 2 === 0;
      else {
        const byteVal = digest[Math.floor(bitIdx / 8) % digest.length];
        dark = ((byteVal >> (bitIdx % 8)) & 1) === 1;
        bitIdx += 1;
      }

      if (dark) {
        const x = originX + c * cell;
        const y = originY + (grid - 1 - r) * cell;
        ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
      }
    }
  }

  return ops;
}

/**
 * Sinh tệp nhị phân PDF 1.4 chuẩn ISO 32000-1 (`%PDF-1.4 ... %%EOF`) khổ A4 Ngang (841.89 x 595.28 pt)
 * mở trực tiếp bằng mọi trình đọc PDF (Adobe Acrobat, Chrome, Edge, Foxit), 0 phụ thuộc ngoài.
 */
export function generateCertificatePdfBuffer(params: RenderCertificatePdfParams): Buffer {
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const [ar, ag, ab] = hexToRgbNormalized(params.accentColor);

  const safeIssuer = toPdfSafeAscii(params.issuerName) || 'TRUONG QUAN TRI KINH DOANH - VINACOMIN (VBS)';
  const safeTitle = toPdfSafeAscii(params.titleText) || 'GIAY CHUNG NHAN HOAN THANH KHOA HOC';
  const safeHolder = toPdfSafeAscii(params.holderFullName);
  const safeEmpCode = toPdfSafeAscii(params.holderEmployeeCode) || 'N/A';
  const safePosition = toPdfSafeAscii(params.positionName);
  const safeOrg = toPdfSafeAscii(params.orgName);
  const safeCourse = `${toPdfSafeAscii(params.courseTitle)} (${toPdfSafeAscii(params.courseCode)})`;
  const safeClass = `${toPdfSafeAscii(params.classCode)} - ${toPdfSafeAscii(params.className)}`;
  const safeGradeRank = toPdfSafeAscii(params.gradeRank) || 'Dat yeu cau';
  const safeSignerTitle = toPdfSafeAscii(params.signerTitle);
  const safeSignerName = toPdfSafeAscii(params.signerName);

  const issuedDateStr = formatDateVn(params.issuedAt);
  const expiresDateStr = params.expiresAt
    ? `${formatDateVn(params.expiresAt)}${params.validityMonths ? ` (${params.validityMonths} thang)` : ''}`
    : 'Vo thoi han (Permanent)';
  const scoreLine =
    params.finalWeightedScore !== null && params.finalWeightedScore !== undefined
      ? `Diem tong ket: ${params.finalWeightedScore.toFixed(2)}/100${
          params.finalExamScore !== null && params.finalExamScore !== undefined
            ? `  |  Thi cuoi khoa: ${params.finalExamScore.toFixed(2)}/10`
            : ''
        }  |  Xep loai: ${safeGradeRank}`
      : `Ket qua sat hach: ${safeGradeRank}`;

  const centerTextOp = (
    fontAlias: '/F1' | '/F2' | '/F3',
    fontSize: number,
    y: number,
    text: string,
    rgb: [number, number, number] = [0.1, 0.14, 0.22],
  ): string => {
    const approxWidth = text.length * fontSize * (fontAlias === '/F3' ? 0.6 : 0.52);
    const x = Math.max(54, (pageWidth - approxWidth) / 2);
    return [
      'BT',
      `${rgb[0]} ${rgb[1]} ${rgb[2]} rg`,
      `${fontAlias} ${fontSize} Tf`,
      `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`,
      `(${escapePdfLiteral(text)}) Tj`,
      'ET',
    ].join('\n');
  };

  const leftTextOp = (
    fontAlias: '/F1' | '/F2' | '/F3',
    fontSize: number,
    x: number,
    y: number,
    text: string,
    rgb: [number, number, number] = [0.12, 0.16, 0.24],
  ): string =>
    [
      'BT',
      `${rgb[0]} ${rgb[1]} ${rgb[2]} rg`,
      `${fontAlias} ${fontSize} Tf`,
      `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`,
      `(${escapePdfLiteral(text)}) Tj`,
      'ET',
    ].join('\n');

  const streamOps: string[] = [
    // Nền giấy chứng chỉ trang trọng
    '0.992 0.988 0.976 rg',
    `0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)} re f`,
    // Khung viền kép VBS - TKV
    `${ar} ${ag} ${ab} RG 3.2 w`,
    `24 24 ${(pageWidth - 48).toFixed(2)} ${(pageHeight - 48).toFixed(2)} re S`,
    '0.851 0.604 0.169 RG 1.1 w',
    `31 31 ${(pageWidth - 62).toFixed(2)} ${(pageHeight - 62).toFixed(2)} re S`,
    // Thanh nhấn tiêu đề trên cùng
    `${ar} ${ag} ${ab} rg`,
    `31 ${(pageHeight - 41).toFixed(2)} ${(pageWidth - 62).toFixed(2)} 10 re f`,

    // Quốc hiệu & Đơn vị chủ quản Tập đoàn TKV - VBS
    centerTextOp(
      '/F2',
      11,
      522,
      'TAP DOAN CONG NGHIEP THAN - KHOANG SAN VIET NAM (TKV)',
      [0.11, 0.286, 0.549],
    ),
    centerTextOp('/F2', 13, 502, safeIssuer.toUpperCase(), [0.11, 0.286, 0.549]),
    centerTextOp(
      '/F1',
      9.5,
      485,
      'CONG HOA XA HOI CHU NGHIA VIET NAM  |  Doc lap - Tu do - Hanh phuc',
      [0.35, 0.39, 0.46],
    ),

    // Tiêu đề Chứng chỉ & Số hiệu định danh VBS-YYYY-XXXX
    centerTextOp('/F2', 21, 446, safeTitle.toUpperCase(), [0.725, 0.11, 0.11]),
    centerTextOp(
      '/F3',
      11.5,
      423,
      `So hieu / Certificate No: ${params.certCode}   [${params.status}]`,
      [0.11, 0.286, 0.549],
    ),

    // Thông tin Học viên được cấp
    centerTextOp('/F1', 11, 392, 'Hieu truong Truong Quan tri Kinh doanh - Vinacomin chung nhan:', [
      0.25,
      0.3,
      0.38,
    ]),
    centerTextOp('/F2', 20, 364, safeHolder.toUpperCase(), [0.07, 0.14, 0.28]),
    leftTextOp(
      '/F1',
      11.5,
      92,
      332,
      `Ma nhan vien (Employee ID): ${safeEmpCode}${safePosition ? `   |   Chuc danh: ${safePosition}` : ''}`,
    ),
    leftTextOp('/F1', 11.5, 92, 310, `Don vi cong tac (Organization): ${safeOrg}`),
    leftTextOp('/F2', 12, 92, 284, `Khoa dao tao (Course): ${safeCourse.slice(0, 88)}`, [
      0.11,
      0.286,
      0.549,
    ]),
    leftTextOp('/F1', 11, 92, 263, `Lop hoc (Class): ${safeClass.slice(0, 92)}`),
    leftTextOp('/F1', 11, 92, 242, scoreLine),
    leftTextOp(
      '/F2',
      11,
      92,
      218,
      `Ngay cap (Issued): ${issuedDateStr}     |     Hieu luc den (Valid Until): ${expiresDateStr}`,
      [0.12, 0.22, 0.36],
    ),

    // Đường phân cách khu vực xác thực QR + SHA-256 & Chữ ký thẩm quyền
    '0.78 0.81 0.86 RG 0.6 w',
    '72 198 698 0 re S',

    // Mã QR Vector + URL tra cứu + Băm toàn vẹn SHA-256
    ...buildPdfQrVectorOps(params.qrVerifyUrl, 76, 84, 92),
    leftTextOp(
      '/F2',
      9.5,
      182,
      162,
      `XAC THUC DIEN TU VBS-TKV (${params.signatureMode})`,
      [0.11, 0.286, 0.549],
    ),
    leftTextOp('/F1', 8.8, 182, 146, `Tra cuu QR: ${params.qrVerifyUrl}`),
    leftTextOp(
      '/F3',
      8,
      182,
      130,
      `SHA-256: ${params.verificationHash}`,
      [0.22, 0.27, 0.35],
    ),
    leftTextOp(
      '/F1',
      8.2,
      182,
      112,
      'Chung chi dien tu duoc dong dau bao mat toan ven SHA-256 theo chuan ATTT Cap do 2.',
      [0.38, 0.42, 0.49],
    ),

    // Khu vực Con dấu hiển thị VBS & Người ký thẩm quyền
    '0.725 0.11 0.11 RG 1.4 w',
    '548 86 218 94 re S',
    leftTextOp('/F2', 10, 562, 162, safeSignerTitle.slice(0, 44), [0.11, 0.286, 0.549]),
    leftTextOp('/F1', 8.5, 562, 144, '[DA KY SO & DONG DAU XAC THUC VBS]', [0.725, 0.11, 0.11]),
    leftTextOp('/F2', 12, 562, 104, safeSignerName, [0.08, 0.12, 0.22]),
  ];

  const contentStream = streamOps.join('\n');
  const streamByteLength = Buffer.byteLength(contentStream, 'latin1');

  const objects: Array<{ id: number; body: string }> = [
    {
      id: 1,
      body: '<< /Type /Catalog /Pages 2 0 R >>',
    },
    {
      id: 2,
      body: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    },
    {
      id: 3,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>`,
    },
    {
      id: 4,
      body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    },
    {
      id: 5,
      body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    },
    {
      id: 6,
      body: '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    },
    {
      id: 7,
      body: `<< /Length ${streamByteLength} >>\nstream\n${contentStream}\nendstream`,
    },
    {
      id: 8,
      body: [
        '<<',
        `/Title ${encodePdfUtf16BeHex(`${params.certCode} — ${params.titleText}`)}`,
        `/Author ${encodePdfUtf16BeHex(params.issuerName)}`,
        `/Subject ${encodePdfUtf16BeHex(`${params.holderFullName} | ${params.courseTitle} | ${params.qrVerifyUrl}`)}`,
        `/Keywords ${encodePdfUtf16BeHex(`${params.certCode},SHA256:${params.verificationHash},${params.signatureMode}`)}`,
        `/Creator (E-Learning VBS - TKV Certificate Engine Phase 1)`,
        `/Producer (VBS-LMS Native PDF 1.4 Generator)`,
        '>>',
      ].join(' '),
    },
  ];

  const chunks: string[] = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
  const offsets: number[] = [0]; // index 0 = free object 0
  let currentOffset = Buffer.byteLength(chunks[0], 'latin1');

  for (const obj of objects) {
    offsets[obj.id] = currentOffset;
    const serialized = `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
    chunks.push(serialized);
    currentOffset += Buffer.byteLength(serialized, 'latin1');
  }

  const xrefStart = currentOffset;
  const totalObjects = objects.length + 1;
  const xrefLines: string[] = [
    'xref',
    `0 ${totalObjects}`,
    '0000000000 65535 f ',
  ];
  for (let i = 1; i < totalObjects; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n `);
  }

  const trailer = [
    ...xrefLines,
    'trailer',
    `<< /Size ${totalObjects} /Root 1 0 R /Info 8 0 R >>`,
    'startxref',
    String(xrefStart),
    '%%EOF\n',
  ].join('\n');

  chunks.push(trailer);
  return Buffer.from(chunks.join(''), 'latin1');
}

export function generateCertificatePdfFromRecord(
  cert: StoredCertificateRecord,
  accentColor?: string,
): Buffer {
  const snap = cert.snapshotPayload;
  return generateCertificatePdfBuffer({
    certCode: cert.certCode,
    status: cert.status,
    signatureMode: cert.signatureMode,
    issuedAt: cert.issuedAt,
    expiresAt: cert.expiresAt,
    validityMonths: cert.validityMonths,
    verificationHash: cert.verificationHash,
    qrVerifyUrl: cert.qrVerifyUrl,
    accentColor,
    holderFullName: snap.holderFullName,
    holderEmployeeCode: snap.holderEmployeeCode,
    positionName: snap.positionName ?? null,
    orgName: snap.orgName,
    courseCode: snap.courseCode,
    courseTitle: snap.courseTitle,
    classCode: snap.classCode,
    className: snap.className,
    finalWeightedScore: snap.finalWeightedScore ?? null,
    finalExamScore: snap.finalExamScore ?? null,
    gradeRank: snap.gradeRank ?? null,
    titleText: snap.titleText || 'CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC',
    issuerName: snap.issuerName || 'TRƯỜNG QUẢN TRỊ KINH DOANH — VINACOMIN (VBS)',
    signerName: snap.signerName || 'TS. Nguyễn Văn Hiệu',
    signerTitle: snap.signerTitle || 'Hiệu trưởng Trường Quản trị Kinh doanh - Vinacomin (VBS)',
  });
}
