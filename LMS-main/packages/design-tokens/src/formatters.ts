const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';
const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function toValidDate(input: Date | string | number | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getVnDateTimeParts(date: Date): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  if (parts.hour === '24') {
    parts.hour = '00';
  }
  return parts;
}

/**
 * Định dạng ngày chuẩn Việt Nam: DD/MM/YYYY (múi giờ Asia/Ho_Chi_Minh UTC+7)
 * Tham chiếu: AGENT.md §5.1
 */
export function formatDateVN(
  input: Date | string | number | null | undefined,
  fallback = '—'
): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    const match = ISO_DATE_ONLY_REGEX.exec(trimmed);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  const date = toValidDate(input);
  if (!date) return fallback;
  const parts = getVnDateTimeParts(date);
  return `${parts.day}/${parts.month}/${parts.year}`;
}

/** Khóa ngày YYYY-MM-DD cho lưới lịch theo múi giờ Việt Nam. */
export function calendarDateKeyVN(input: Date | string): string {
  const date = toValidDate(input);
  if (!date) return '';
  const parts = getVnDateTimeParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Định dạng ngày giờ đầy đủ chuẩn Việt Nam: DD/MM/YYYY HH:mm:ss (múi giờ Asia/Ho_Chi_Minh UTC+7)
 */
export function formatDateTimeVN(
  input: Date | string | number | null | undefined,
  fallback = '—'
): string {
  const date = toValidDate(input);
  if (!date) return fallback;
  const parts = getVnDateTimeParts(date);
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/**
 * Định dạng giờ ngắn chuẩn Việt Nam: HH:mm
 */
export function formatTimeVN(
  input: Date | string | number | null | undefined,
  fallback = '—'
): string {
  const date = toValidDate(input);
  if (!date) return fallback;
  const parts = getVnDateTimeParts(date);
  return `${parts.hour}:${parts.minute}`;
}

/**
 * Định dạng con số chuẩn Việt Nam: phân tách hàng nghìn bằng dấu chấm (.), thập phân bằng dấu phẩy (,)
 * Ví dụ: 1240 -> "1.240", 68.15 -> "68,15"
 */
export function formatNumberVN(
  value: number | string | null | undefined,
  maximumFractionDigits = 2,
  fallback = '0'
): string {
  if (value === null || value === undefined || value === '') return fallback;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits,
  }).format(numeric);
}

/**
 * Định dạng phần trăm chuẩn Việt Nam: ví dụ 68.15 -> "68,15%"
 */
export function formatPercentVN(
  value: number | null | undefined,
  maximumFractionDigits = 2,
  fallback = '0%'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return `${formatNumberVN(value, maximumFractionDigits)}%`;
}

/**
 * Định dạng tiền tệ VNĐ chuẩn Việt Nam: ví dụ 15000000 -> "15.000.000 ₫"
 */
export function formatCurrencyVN(
  value: number | null | undefined,
  fallback = '0 ₫'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return `${formatNumberVN(Math.round(value), 0)} ₫`;
}

/**
 * Chuẩn hóa chuỗi tìm kiếm tiếng Việt dùng .toLocaleLowerCase('vi') và chuẩn hóa Unicode NFC
 * Tham chiếu: AGENT.md §5.1
 */
export function normalizeSearchVN(text: string | null | undefined): string {
  if (!text) return '';
  return text.normalize('NFC').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
}

/**
 * Loại bỏ dấu thanh/dấu phụ tiếng Việt (hỗ trợ tìm kiếm không dấu bổ trợ)
 */
export function stripDiacriticsVN(text: string | null | undefined): string {
  const normalized = normalizeSearchVN(text);
  if (!normalized) return '';
  return normalized
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/**
 * Kiểm tra chuỗi nguồn có khớp từ khóa tìm kiếm tiếng Việt (hỗ trợ cả có dấu và không dấu)
 */
export function matchesSearchVN(
  source: string | null | undefined,
  query: string | null | undefined
): boolean {
  const q = normalizeSearchVN(query);
  if (!q) return true;
  const s = normalizeSearchVN(source);
  if (!s) return false;
  if (s.includes(q)) return true;
  return stripDiacriticsVN(s).includes(stripDiacriticsVN(q));
}

/**
 * Lấy chữ viết tắt 2 ký tự cho Avatar từ Họ và tên tiếng Việt (ví dụ "Nguyễn Văn An" -> "NA")
 */
export function getInitialsVN(fullName: string | null | undefined): string {
  if (!fullName) return 'VB';
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'VB';
  if (words.length === 1) {
    return words[0].slice(0, 2).toLocaleUpperCase('vi');
  }
  const first = words[0][0] ?? '';
  const last = words[words.length - 1][0] ?? '';
  return `${first}${last}`.toLocaleUpperCase('vi');
}
