/**
 * Bảng màu thương hiệu Trường Quản trị Kinh doanh Vinacomin (VBS — TKV)
 * Kế thừa nguyên bản từ webapp/css/main.css & docs/FE.md §2.2
 */
export const VBS_COLORS = {
  brand: '#1c498c',
  brand700: '#163A70',
  brand600: '#2156A3',
  brand500: '#2D65B5',
  brand050: '#E9EFF8',
  accent: '#D99A2B',
  accent050: '#FBF3E3',
  bg: '#F4F6FB',
  surface: '#FFFFFF',
  surface2: '#FAFBFD',
  text: '#1A2233',
  muted: '#5A6579',
  faint: '#8A94A6',
  border: '#E4E9F2',
  borderStrong: '#CDD5E4',
  success: '#1F9D57',
  success050: '#E7F6ED',
  warning: '#E0A030',
  warning050: '#FBF1DD',
  danger: '#D64545',
  danger050: '#FBEAEA',
  info: '#2563B0',
  info050: '#EAF1FB',
} as const;

export const colors = VBS_COLORS;
export type VbsColorKey = keyof typeof VBS_COLORS;

/**
 * Kích thước khung bố cục & bo góc chuẩn VBS
 */
export const VBS_DIMENSIONS = {
  sidebarWidth: '248px',
  topbarHeight: '62px',
  radius: '12px',
  radiusSm: '8px',
  mobileShellMaxWidth: '430px',
  minTouchTarget: '40px',
  desktopBreakpoint: '1366px',
  tabletBreakpoint: '1100px',
  mobileBreakpoint: '768px',
} as const;

export const dimensions = VBS_DIMENSIONS;

export const VBS_SHADOWS = {
  shadow: '0 1px 2px rgba(16,32,64,.04),0 6px 20px rgba(16,32,64,.06)',
  shadowLg: '0 8px 30px rgba(16,32,64,.12)',
  brandGlow: '0 2px 10px rgba(18,62,124,.25)',
} as const;

export const shadows = VBS_SHADOWS;

export const VBS_TYPOGRAPHY = {
  fontFamily: "'Be Vietnam Pro',system-ui,'Segoe UI',sans-serif",
  baseFontSize: '14px',
  baseLineHeight: '1.55',
} as const;

export const typography = VBS_TYPOGRAPHY;

export const designTokens = {
  colors: VBS_COLORS,
  dimensions: VBS_DIMENSIONS,
  shadows: VBS_SHADOWS,
  typography: VBS_TYPOGRAPHY,
} as const;

export const VBS_CSS_VARIABLES_MAP = {
  '--brand': VBS_COLORS.brand,
  '--brand-700': VBS_COLORS.brand700,
  '--brand-600': VBS_COLORS.brand600,
  '--brand-500': VBS_COLORS.brand500,
  '--brand-050': VBS_COLORS.brand050,
  '--accent': VBS_COLORS.accent,
  '--accent-050': VBS_COLORS.accent050,
  '--bg': VBS_COLORS.bg,
  '--surface': VBS_COLORS.surface,
  '--surface-2': VBS_COLORS.surface2,
  '--text': VBS_COLORS.text,
  '--muted': VBS_COLORS.muted,
  '--faint': VBS_COLORS.faint,
  '--border': VBS_COLORS.border,
  '--border-strong': VBS_COLORS.borderStrong,
  '--success': VBS_COLORS.success,
  '--success-050': VBS_COLORS.success050,
  '--warning': VBS_COLORS.warning,
  '--warning-050': VBS_COLORS.warning050,
  '--danger': VBS_COLORS.danger,
  '--danger-050': VBS_COLORS.danger050,
  '--info': VBS_COLORS.info,
  '--info-050': VBS_COLORS.info050,
  '--radius': VBS_DIMENSIONS.radius,
  '--radius-sm': VBS_DIMENSIONS.radiusSm,
  '--shadow': VBS_SHADOWS.shadow,
  '--shadow-lg': VBS_SHADOWS.shadowLg,
  '--side-w': VBS_DIMENSIONS.sidebarWidth,
  '--top-h': VBS_DIMENSIONS.topbarHeight,
  '--font': VBS_TYPOGRAPHY.fontFamily,
} as const;

/**
 * Chuỗi khai báo CSS :root chuẩn đồng bộ 100% từ webapp/css/main.css
 */
export const VBS_CSS_ROOT = `:root {
  --brand: #1c498c;
  --brand-700: #163A70;
  --brand-600: #2156A3;
  --brand-500: #2D65B5;
  --brand-050: #E9EFF8;
  --accent: #D99A2B;
  --accent-050: #FBF3E3;
  --bg: #F4F6FB;
  --surface: #FFFFFF;
  --surface-2: #FAFBFD;
  --text: #1A2233;
  --muted: #5A6579;
  --faint: #8A94A6;
  --border: #E4E9F2;
  --border-strong: #CDD5E4;
  --success: #1F9D57;
  --success-050: #E7F6ED;
  --warning: #E0A030;
  --warning-050: #FBF1DD;
  --danger: #D64545;
  --danger-050: #FBEAEA;
  --info: #2563B0;
  --info-050: #EAF1FB;
  --radius: 12px;
  --radius-sm: 8px;
  --shadow: 0 1px 2px rgba(16,32,64,.04),0 6px 20px rgba(16,32,64,.06);
  --shadow-lg: 0 8px 30px rgba(16,32,64,.12);
  --side-w: 248px;
  --top-h: 62px;
  --font: 'Be Vietnam Pro',system-ui,'Segoe UI',sans-serif;
}`;

export const CSS_ROOT_VARIABLES = VBS_CSS_ROOT;
