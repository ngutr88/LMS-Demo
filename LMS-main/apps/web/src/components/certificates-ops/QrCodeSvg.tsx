'use client';

import React, { useMemo } from 'react';
import { buildQrSvgPath, encodeQrMatrix, type QrEcLevel } from '@/lib/qr-svg';
import { cn } from '@/lib/cn';

export interface QrCodeSvgProps {
  /** Chuỗi cần mã hóa vào QR (đường dẫn xác thực hoặc mã chứng chỉ VBS-YYYY-XXXX) */
  value: string;
  /** Kích thước hiển thị (px) */
  size?: number;
  /** Màu ô tối */
  darkColor?: string;
  /** Màu nền sáng */
  lightColor?: string;
  /** Độ sửa lỗi Reed-Solomon */
  ecLevel?: QrEcLevel;
  /** Số ô vùng trắng biên */
  quietZone?: number;
  /** Nhãn trợ năng */
  ariaLabel?: string;
  className?: string;
}

/**
 * Component hiển thị Mã QR SVG nội bộ thuần React & TypeScript (0 CDN ngoài, quét thật bằng Camera điện thoại).
 */
export function QrCodeSvg({
  value,
  size = 112,
  darkColor = '#1A2233',
  lightColor = '#FFFFFF',
  ecLevel = 'M',
  quietZone = 3,
  ariaLabel = 'Mã QR xác thực chứng chỉ điện tử VBS',
  className,
}: QrCodeSvgProps) {
  const { viewBoxSize, pathD } = useMemo(() => {
    const matrix = encodeQrMatrix(value || 'VBS', ecLevel, quietZone);
    return buildQrSvgPath(matrix.modules, matrix.quietZone);
  }, [value, ecLevel, quietZone]);

  return (
    <svg
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      width={size}
      height={size}
      role="img"
      aria-label={ariaLabel}
      shapeRendering="crispEdges"
      className={cn('block shrink-0 select-none', className)}
    >
      <title>{ariaLabel}</title>
      <rect width={viewBoxSize} height={viewBoxSize} fill={lightColor} rx={1.5} />
      <path d={pathD} fill={darkColor} />
    </svg>
  );
}
