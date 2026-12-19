/**
 * Bộ sinh mã QR chuẩn ISO/IEC 18004 & kết xuất SVG thuần TypeScript (Zero External CDN).
 * Vận hành 100% nội bộ trong mạng Intranet TKV cách ly Internet — không gọi bất kỳ dịch vụ ngoài nào.
 * Hỗ trợ chế độ Byte UTF-8, mã sửa lỗi Reed-Solomon GF(256) mức L/M cho Phiên bản 1..12.
 */

export type QrEcLevel = 'L' | 'M';

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: boolean[][];
  quietZone: number;
}

export interface QrSvgRenderOptions {
  /** Số ô lề trắng chuẩn quanh mã QR (mặc định: 3) */
  quietZone?: number;
  /** Màu ô tối (mặc định: #1A2233) */
  darkColor?: string;
  /** Màu nền sáng (mặc định: #FFFFFF) */
  lightColor?: string;
  /** Kích thước pixel chiều rộng/cao thẻ SVG (mặc định: 140) */
  sizePx?: number;
  /** Nhãn trợ năng cho trình đọc màn hình */
  title?: string;
  /** Độ sửa lỗi Reed-Solomon (mặc định: 'M' ~ 15%) */
  ecLevel?: QrEcLevel;
}

interface VersionSpec {
  version: number;
  totalCodewords: number;
  ecCodewordsPerBlock: number;
  group1Blocks: number;
  group1DataCodewords: number;
  group2Blocks: number;
  group2DataCodewords: number;
  alignmentCenters: readonly number[];
}

/**
 * Thông số chuẩn ISO/IEC 18004 Bảng 9 cho Phiên bản 1..12 (Mức M và L)
 */
const VERSION_SPECS_M: readonly VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecCodewordsPerBlock: 10, group1Blocks: 1, group1DataCodewords: 16, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [] },
  { version: 2, totalCodewords: 44, ecCodewordsPerBlock: 16, group1Blocks: 1, group1DataCodewords: 28, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 18] },
  { version: 3, totalCodewords: 70, ecCodewordsPerBlock: 26, group1Blocks: 1, group1DataCodewords: 44, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 22] },
  { version: 4, totalCodewords: 100, ecCodewordsPerBlock: 18, group1Blocks: 2, group1DataCodewords: 32, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 26] },
  { version: 5, totalCodewords: 134, ecCodewordsPerBlock: 24, group1Blocks: 2, group1DataCodewords: 43, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 30] },
  { version: 6, totalCodewords: 172, ecCodewordsPerBlock: 16, group1Blocks: 4, group1DataCodewords: 27, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 34] },
  { version: 7, totalCodewords: 196, ecCodewordsPerBlock: 18, group1Blocks: 4, group1DataCodewords: 31, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecCodewordsPerBlock: 22, group1Blocks: 2, group1DataCodewords: 38, group2Blocks: 2, group2DataCodewords: 39, alignmentCenters: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecCodewordsPerBlock: 22, group1Blocks: 3, group1DataCodewords: 36, group2Blocks: 2, group2DataCodewords: 37, alignmentCenters: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecCodewordsPerBlock: 26, group1Blocks: 4, group1DataCodewords: 43, group2Blocks: 1, group2DataCodewords: 44, alignmentCenters: [6, 28, 50] },
  { version: 11, totalCodewords: 404, ecCodewordsPerBlock: 30, group1Blocks: 1, group1DataCodewords: 50, group2Blocks: 4, group2DataCodewords: 51, alignmentCenters: [6, 30, 54] },
  { version: 12, totalCodewords: 466, ecCodewordsPerBlock: 22, group1Blocks: 6, group1DataCodewords: 36, group2Blocks: 2, group2DataCodewords: 37, alignmentCenters: [6, 32, 58] },
];

const VERSION_SPECS_L: readonly VersionSpec[] = [
  { version: 1, totalCodewords: 26, ecCodewordsPerBlock: 7, group1Blocks: 1, group1DataCodewords: 19, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [] },
  { version: 2, totalCodewords: 44, ecCodewordsPerBlock: 10, group1Blocks: 1, group1DataCodewords: 34, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 18] },
  { version: 3, totalCodewords: 70, ecCodewordsPerBlock: 15, group1Blocks: 1, group1DataCodewords: 55, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 22] },
  { version: 4, totalCodewords: 100, ecCodewordsPerBlock: 20, group1Blocks: 1, group1DataCodewords: 80, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 26] },
  { version: 5, totalCodewords: 134, ecCodewordsPerBlock: 26, group1Blocks: 1, group1DataCodewords: 108, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 30] },
  { version: 6, totalCodewords: 172, ecCodewordsPerBlock: 18, group1Blocks: 2, group1DataCodewords: 68, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 34] },
  { version: 7, totalCodewords: 196, ecCodewordsPerBlock: 20, group1Blocks: 2, group1DataCodewords: 78, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecCodewordsPerBlock: 24, group1Blocks: 2, group1DataCodewords: 97, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecCodewordsPerBlock: 30, group1Blocks: 2, group1DataCodewords: 116, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecCodewordsPerBlock: 18, group1Blocks: 2, group1DataCodewords: 68, group2Blocks: 2, group2DataCodewords: 69, alignmentCenters: [6, 28, 50] },
  { version: 11, totalCodewords: 404, ecCodewordsPerBlock: 20, group1Blocks: 4, group1DataCodewords: 81, group2Blocks: 0, group2DataCodewords: 0, alignmentCenters: [6, 30, 54] },
  { version: 12, totalCodewords: 466, ecCodewordsPerBlock: 24, group1Blocks: 2, group1DataCodewords: 92, group2Blocks: 2, group2DataCodewords: 93, alignmentCenters: [6, 32, 58] },
];

// ============================================================================
// Trường hữu hạn Galois GF(256) với đa thức tối giản x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
// ============================================================================

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGeneratorPoly(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ remainder[0];
    for (let j = 0; j < ecCount - 1; j += 1) {
      remainder[j] = remainder[j + 1];
    }
    remainder[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        remainder[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return remainder;
}

// ============================================================================
// Mã hóa luồng bit Byte Mode (UTF-8) & Đan xen khối Reed-Solomon
// ============================================================================

function toUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function getDataCapacityCodewords(spec: VersionSpec): number {
  return (
    spec.group1Blocks * spec.group1DataCodewords +
    spec.group2Blocks * spec.group2DataCodewords
  );
}

function selectVersionSpec(
  byteLength: number,
  preferredLevel: QrEcLevel
): { spec: VersionSpec; level: QrEcLevel } {
  const tryOrder: QrEcLevel[] = preferredLevel === 'M' ? ['M', 'L'] : ['L'];
  for (const level of tryOrder) {
    const table = level === 'M' ? VERSION_SPECS_M : VERSION_SPECS_L;
    for (const spec of table) {
      const charCountBits = spec.version <= 9 ? 8 : 16;
      const totalDataBits = getDataCapacityCodewords(spec) * 8;
      const requiredBits = 4 + charCountBits + byteLength * 8;
      if (requiredBits <= totalDataBits) {
        return { spec, level };
      }
    }
  }
  // Nếu chuỗi vượt quá dung lượng V12-L (~366 byte), cắt an toàn trong giới hạn V12-L
  return { spec: VERSION_SPECS_L[VERSION_SPECS_L.length - 1], level: 'L' };
}

function buildDataCodewords(payloadBytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const capacityCodewords = getDataCapacityCodewords(spec);
  const capacityBits = capacityCodewords * 8;
  const charCountBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((capacityBits - 4 - charCountBits) / 8);
  const safeBytes =
    payloadBytes.length > maxBytes ? payloadBytes.subarray(0, maxBytes) : payloadBytes;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator cho Byte mode = 0100
  pushBits(0b0100, 4);
  pushBits(safeBytes.length, charCountBits);
  for (let i = 0; i < safeBytes.length; i += 1) {
    pushBits(safeBytes[i], 8);
  }

  // Terminator tối đa 4 bit 0
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  pushBits(0, terminatorLen);

  // Đệm bit 0 cho tròn byte
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(capacityCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i + j];
    }
    codewords[byteIdx] = b;
    byteIdx += 1;
  }

  // Đệm xen kẽ 0xEC và 0x11 theo chuẩn QR
  const padBytes = [0xec, 0x11];
  let padToggle = 0;
  while (byteIdx < capacityCodewords) {
    codewords[byteIdx] = padBytes[padToggle % 2];
    padToggle += 1;
    byteIdx += 1;
  }

  return codewords;
}

function interleaveCodewords(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.group1Blocks; i += 1) {
    const block = dataCodewords.subarray(offset, offset + spec.group1DataCodewords);
    dataBlocks.push(block);
    ecBlocks.push(computeRsRemainder(block, spec.ecCodewordsPerBlock));
    offset += spec.group1DataCodewords;
  }

  for (let i = 0; i < spec.group2Blocks; i += 1) {
    const block = dataCodewords.subarray(offset, offset + spec.group2DataCodewords);
    dataBlocks.push(block);
    ecBlocks.push(computeRsRemainder(block, spec.ecCodewordsPerBlock));
    offset += spec.group2DataCodewords;
  }

  const maxDataLen = Math.max(spec.group1DataCodewords, spec.group2DataCodewords);
  const result = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;

  for (let col = 0; col < maxDataLen; col += 1) {
    for (const block of dataBlocks) {
      if (col < block.length) {
        result[outIdx] = block[col];
        outIdx += 1;
      }
    }
  }

  for (let col = 0; col < spec.ecCodewordsPerBlock; col += 1) {
    for (const block of ecBlocks) {
      result[outIdx] = block[col];
      outIdx += 1;
    }
  }

  return result;
}

// ============================================================================
// Lắp ráp ma trận chức năng, Mask 0..7 & Format Information BCH(15, 5)
// ============================================================================

function placeFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  top: number,
  left: number
): void {
  const size = modules.length;
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const r = top + dy;
      const c = left + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      const isBorder = dy === 0 || dy === 6 || dx === 0 || dx === 6;
      const isCenter = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
      modules[r][c] = inOuter && (isBorder || isCenter);
      isFunction[r][c] = true;
    }
  }
}

function placeAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerRow: number,
  centerCol: number
): void {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const dist = Math.max(Math.abs(dy), Math.abs(dx));
      modules[centerRow + dy][centerCol + dx] = dist !== 1;
      isFunction[centerRow + dy][centerCol + dx] = true;
    }
  }
}

function computeFormatBits(level: QrEcLevel, mask: number): number {
  // EC indicator: L = 01 (1), M = 00 (0)
  const ecBits = level === 'L' ? 0b01 : 0b00;
  const data = (ecBits << 3) | (mask & 0b111);
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function drawFormatBits(
  modules: boolean[][],
  isFunction: boolean[][],
  level: QrEcLevel,
  mask: number
): void {
  const size = modules.length;
  const bits = computeFormatBits(level, mask);
  const getBit = (i: number) => ((bits >>> i) & 1) === 1;

  // Bản sao 1 quanh góc trên-trái
  for (let i = 0; i <= 5; i += 1) {
    modules[8][i] = getBit(i);
    isFunction[8][i] = true;
  }
  modules[8][7] = getBit(6);
  isFunction[8][7] = true;
  modules[8][8] = getBit(7);
  isFunction[8][8] = true;
  modules[7][8] = getBit(8);
  isFunction[7][8] = true;
  for (let i = 9; i < 15; i += 1) {
    const r = 14 - i;
    modules[r][8] = getBit(i);
    isFunction[r][8] = true;
  }

  // Bản sao 2 ở góc dưới-trái và trên-phải
  for (let i = 0; i < 8; i += 1) {
    modules[8][size - 1 - i] = getBit(i);
    isFunction[8][size - 1 - i] = true;
  }
  for (let i = 8; i < 15; i += 1) {
    modules[size - 15 + i][8] = getBit(i);
    isFunction[size - 15 + i][8] = true;
  }

  // Dark module cố định
  modules[size - 8][8] = true;
  isFunction[size - 8][8] = true;
}

function shouldFlipMask(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function computeMaskPenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // Quy tắc 1: Chuỗi >= 5 ô cùng màu liên tiếp theo hàng/cột
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Quy tắc 2: Khối 2x2 cùng màu
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = modules[r][c];
      if (
        modules[r][c + 1] === color &&
        modules[r + 1][c] === color &&
        modules[r + 1][c + 1] === color
      ) {
        penalty += 3;
      }
    }
  }

  // Quy tắc 4: Tỷ lệ cân bằng ô tối / tổng số ô
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1;
  if (k > 0) penalty += k * 10;

  return penalty;
}

/**
 * Mã hóa chuỗi bất kỳ (URL xác thực chứng chỉ, mã chứng chỉ VBS-YYYY-XXXX) thành ma trận QR chuẩn.
 */
export function encodeQrMatrix(
  rawValue: string,
  preferredEcLevel: QrEcLevel = 'M',
  quietZone = 3
): QrMatrixResult {
  const normalized = (rawValue || 'VBS').trim() || 'VBS';
  const utf8 = toUtf8Bytes(normalized);
  const { spec, level } = selectVersionSpec(utf8.length, preferredEcLevel);
  const size = spec.version * 4 + 17;

  const baseModules: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  // 1. Đặt 3 Finder Patterns + vùng phân cách trắng
  placeFinderPattern(baseModules, isFunction, 0, 0);
  placeFinderPattern(baseModules, isFunction, 0, size - 7);
  placeFinderPattern(baseModules, isFunction, size - 7, 0);

  // 2. Đặt Timing Patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    baseModules[6][i] = dark;
    isFunction[6][i] = true;
    baseModules[i][6] = dark;
    isFunction[i][6] = true;
  }

  // 3. Đặt Alignment Patterns (tránh trùng 3 góc Finder)
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const isTopLeft = i === 0 && j === 0;
      const isTopRight = i === 0 && j === centers.length - 1;
      const isBottomLeft = i === centers.length - 1 && j === 0;
      if (isTopLeft || isTopRight || isBottomLeft) continue;
      placeAlignmentPattern(baseModules, isFunction, centers[i], centers[j]);
    }
  }

  // 4. Đánh dấu trước vùng Format Information để không ghi đè dữ liệu vào
  drawFormatBits(baseModules, isFunction, level, 0);

  // 5. Mã hóa dữ liệu + Reed-Solomon ECC và điền theo đường dích dắc 2 cột từ phải sang trái
  const dataCodewords = buildDataCodewords(utf8, spec);
  const allCodewords = interleaveCodewords(dataCodewords, spec);

  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) {
      rightCol = 5;
    }
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = rightCol - dc;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const byteVal = allCodewords[bitIdx >>> 3];
          dark = ((byteVal >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        baseModules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  // 6. Đánh giá 8 mặt nạ (Mask 0..7) và chọn mặt nạ có điểm phạt thấp nhất
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row) => [...row]);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunction[r][c] && shouldFlipMask(mask, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    drawFormatBits(candidate, isFunction, level, mask);
    const penalty = computeMaskPenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  drawFormatBits(bestModules, isFunction, level, bestMask);

  return {
    version: spec.version,
    size,
    modules: bestModules,
    quietZone: Math.max(0, quietZone),
  };
}

export const generateQrMatrix = encodeQrMatrix;

/**
 * Gộp các ô tối liên tiếp trên cùng hàng thành chuỗi đường dẫn SVG <path d="..."> siêu gọn,
 * loại bỏ hoàn toàn khe hở sub-pixel khi thu phóng hoặc in ấn.
 */
export function buildQrSvgPath(
  modules: boolean[][],
  quietZone = 3
): { viewBoxSize: number; pathD: string } {
  const size = modules.length;
  const pad = Math.max(0, quietZone);
  const viewBoxSize = size + pad * 2;
  const segments: string[] = [];

  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c += 1;
        continue;
      }
      let runLen = 1;
      while (c + runLen < size && modules[r][c + runLen]) {
        runLen += 1;
      }
      const x = c + pad;
      const y = r + pad;
      segments.push(`M${x} ${y}h${runLen}v1h-${runLen}z`);
      c += runLen;
    }
  }

  return {
    viewBoxSize,
    pathD: segments.join(''),
  };
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Kết xuất chuỗi thẻ `<svg>...</svg>` hoàn chỉnh (0 phụ thuộc ngoài) phục vụ hiển thị hoặc in chứng chỉ.
 */
export function renderQrSvgMarkup(value: string, options: QrSvgRenderOptions = {}): string {
  const {
    quietZone = 3,
    darkColor = '#1A2233',
    lightColor = '#FFFFFF',
    sizePx = 140,
    title = 'Mã QR xác thực chứng chỉ VBS',
    ecLevel = 'M',
  } = options;

  const matrix = encodeQrMatrix(value, ecLevel, quietZone);
  const { viewBoxSize, pathD } = buildQrSvgPath(matrix.modules, matrix.quietZone);
  const safeTitle = escapeXmlAttr(title);
  const safeDark = escapeXmlAttr(darkColor);
  const safeLight = escapeXmlAttr(lightColor);

  return [
    `<svg viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" width="${sizePx}" height="${sizePx}" role="img" aria-label="${safeTitle}" shape-rendering="crispEdges">`,
    `<title>${safeTitle}</title>`,
    `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="${safeLight}" rx="1.5" />`,
    `<path d="${pathD}" fill="${safeDark}" />`,
    `</svg>`,
  ].join('');
}

export const generateQrSvg = renderQrSvgMarkup;
