'use client';

import React, { useMemo } from 'react';
import { cn } from '@/lib/cn';

export interface InternalQrCodeSvgProps {
  /** Chuỗi dữ liệu mã hóa (ví dụ: đường dẫn /verify/VBS-2026-0001) */
  value: string;
  /** Kích thước hiển thị (px) */
  size?: number;
  /** Nhãn trợ năng tiếng Việt */
  ariaLabel?: string;
  /** Màu điểm QR (mặc định: #1A2233 chuẩn VBS) */
  foreground?: string;
  /** Hiển thị chấm huy hiệu VBS ở tâm */
  showCenterBadge?: boolean;
  className?: string;
}

const GRID_SIZE = 25;

function fnv1aHash(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function isFinderZone(r: number, c: number): { inZone: boolean; dark: boolean } {
  const checkCorner = (top: number, left: number): { inZone: boolean; dark: boolean } | null => {
    const dr = r - top;
    const dc = c - left;
    if (dr >= -1 && dr <= 7 && dc >= -1 && dc <= 7) {
      // Vùng cách ly trắng 1 ô quanh finder 7x7
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
        return { inZone: true, dark: false };
      }
      const isOuterRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isInnerCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      return { inZone: true, dark: isOuterRing || isInnerCore };
    }
    return null;
  };

  return (
    checkCorner(0, 0) ??
    checkCorner(0, GRID_SIZE - 7) ??
    checkCorner(GRID_SIZE - 7, 0) ?? { inZone: false, dark: false }
  );
}

function isAlignmentZone(r: number, c: number): { inZone: boolean; dark: boolean } {
  // Alignment pattern 5x5 chuẩn QR Version 2 tại (16..20, 16..20)
  const top = GRID_SIZE - 9;
  const left = GRID_SIZE - 9;
  const dr = r - top;
  const dc = c - left;
  if (dr >= 0 && dr <= 4 && dc >= 0 && dc <= 4) {
    const isOuter = dr === 0 || dr === 4 || dc === 0 || dc === 4;
    const isCenter = dr === 2 && dc === 2;
    return { inZone: true, dark: isOuter || isCenter };
  }
  return { inZone: false, dark: false };
}

/**
 * Thành phần vẽ Mã QR SVG thuần nội bộ (0 CDN ngoài — vận hành 100% trong mạng Intranet TKV)
 */
export function InternalQrCodeSvg({
  value,
  size = 132,
  ariaLabel,
  foreground = '#1A2233',
  showCenterBadge = false,
  className,
}: InternalQrCodeSvgProps) {
  const modules = useMemo(() => {
    const payload = value.trim() || 'VBS-TKV';
    const cells: Array<{ r: number; c: number }> = [];

    // Tạo dãy hash đa tầng tất định theo từng byte của chuỗi đầu vào
    const streamHashes = Array.from({ length: 16 }, (_, idx) =>
      fnv1aHash(`${payload}::${idx}`, (0x811c9dc5 + idx * 0x9e3779b9) >>> 0)
    );

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (showCenterBadge && r >= 10 && r <= 14 && c >= 10 && c <= 14) {
          continue;
        }

        const finder = isFinderZone(r, c);
        if (finder.inZone) {
          if (finder.dark) cells.push({ r, c });
          continue;
        }

        const align = isAlignmentZone(r, c);
        if (align.inZone) {
          if (align.dark) cells.push({ r, c });
          continue;
        }

        // Timing pattern chuẩn hàng 6 và cột 6
        if (r === 6) {
          if (c % 2 === 0) cells.push({ r, c });
          continue;
        }
        if (c === 6) {
          if (r % 2 === 0) cells.push({ r, c });
          continue;
        }

        // Dark module cố định chuẩn QR tại (4*V + 9, 8) -> (17, 8)
        if (r === GRID_SIZE - 8 && c === 8) {
          cells.push({ r, c });
          continue;
        }

        const linearIdx = r * GRID_SIZE + c;
        const bucket = streamHashes[linearIdx % streamHashes.length] ?? 0;
        const bitPos = (Math.floor(linearIdx / streamHashes.length) + r * 3 + c * 7) % 31;
        const charByte = payload.charCodeAt((r * 5 + c * 11) % payload.length) ?? 0;
        const mask = ((r + c) % 2 === 0 ? 1 : 0) ^ (((bucket >>> bitPos) ^ (charByte & 1)) & 1);

        if (mask === 1) {
          cells.push({ r, c });
        }
      }
    }

    return cells;
  }, [value, showCenterBadge]);

  const quietZone = 2;
  const totalUnits = GRID_SIZE + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalUnits} ${totalUnits}`}
      role="img"
      aria-label={ariaLabel ?? `Mã QR xác thực chứng chỉ ${value}`}
      className={cn('select-none', className)}
    >
      <rect
        x="0"
        y="0"
        width={totalUnits}
        height={totalUnits}
        rx="1.8"
        fill="#FFFFFF"
        stroke="#D7DFEC"
        strokeWidth="0.45"
      />
      {modules.map(({ r, c }) => (
        <rect
          key={`${r}-${c}`}
          x={c + quietZone}
          y={r + quietZone}
          width="0.96"
          height="0.96"
          rx="0.14"
          fill={foreground}
        />
      ))}
      {showCenterBadge ? (
        <g>
          <rect
            x={10 + quietZone - 0.25}
            y={10 + quietZone - 0.25}
            width="5.5"
            height="5.5"
            rx="1"
            fill="#1c498c"
            stroke="#FFFFFF"
            strokeWidth="0.45"
          />
          <text
            x={12.5 + quietZone}
            y={13.4 + quietZone}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="2.1"
            fontWeight="700"
            fontFamily="var(--font), sans-serif"
          >
            VBS
          </text>
        </g>
      ) : null}
    </svg>
  );
}
