'use client';

import React from 'react';
import Link from 'next/link';
import {
  Award,
  Banknote,
  BookOpen,
  Building2,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ROLE_LABELS_VN } from '@lms/shared-types';
import { formatNumberVN } from '@lms/design-tokens';
import { Badge, DataScopeBadge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth-store';

const TOP_TKV_UNITS = [
  { name: 'Công ty Cổ phần Than Hà Lầm - Vinacomin', path: '/TKV/HL/', classes: 24, learners: 1120, rate: 88, cost: '720 tr ₫' },
  { name: 'Công ty Cổ phần Than Núi Béo - Vinacomin', path: '/TKV/NB/', classes: 19, learners: 945, rate: 81, cost: '610 tr ₫' },
  { name: 'Công ty Cổ phần Than Cao Sơn - TKV', path: '/TKV/CS/', classes: 17, learners: 820, rate: 76, cost: '540 tr ₫' },
  { name: 'Công ty Cổ phần Than Vàng Danh - Vinacomin', path: '/TKV/VD/', classes: 16, learners: 780, rate: 79, cost: '495 tr ₫' },
  { name: 'Tổng Công ty Điện lực - TKV', path: '/TKV/DL/', classes: 14, learners: 690, rate: 84, cost: '430 tr ₫' },
];

export default function ExecutiveDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole) ?? 'LD';
  const getPermissionScope = useAuthStore((s) => s.getPermissionScope);

  const reportScope = getPermissionScope('REPORT_VIEW');
  const orgName = user?.organization?.name ?? user?.orgName ?? 'Tập đoàn TKV';
  const orgPath = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-vbs-faint">
            Không gian Lãnh đạo › Dashboard tổng hợp
          </div>
          <h1 className="mt-1 text-[23px] font-bold tracking-tight text-vbs-text">
            Dashboard Điều hành Đào tạo Toàn Tập đoàn
          </h1>
          <p className="mt-0.5 text-[13.5px] text-vbs-muted">
            Trường Quản trị Kinh doanh Vinacomin &amp; 42+ Đơn vị thành viên TKV · Quý III/2026
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/executive/kpis" className="vbs-btn vbs-btn-secondary">
            <TrendingUp className="h-4 w-4" />
            Chỉ số KPI &amp; ROI
          </Link>
          <Link href="/executive/unit-comparison" className="vbs-btn vbs-btn-primary">
            <Building2 className="h-4 w-4" />
            Đối sánh 42+ đơn vị
          </Link>
        </div>
      </div>

      {/* Thanh Phạm vi Dữ liệu Lãnh đạo */}
      <div className="vbs-card border-l-4 border-l-accent p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-vbs-text">
              <ShieldCheck className="h-4 w-4 text-brand" />
              Phiên điều hành:
            </span>
            <Badge variant="brand">{ROLE_LABELS_VN[activeRole]}</Badge>
            <DataScopeBadge scope={reportScope} showLabel />
          </div>
          <div className="text-[12.5px] text-vbs-muted">
            Đơn vị quan sát: <strong>{orgName}</strong> (
            <code className="font-bold text-brand">{orgPath}</code>)
          </div>
        </div>
      </div>

      {/* 4 Thẻ KPI Chiến lược */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-brand-50 text-brand">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tổng số lớp triển khai</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">146</div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">+18% so với cùng kỳ</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-success-50 text-success">
            <Users className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Tổng lượt học viên</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
            {formatNumberVN(6480)}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">+22% so với cùng kỳ</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-accent-50 text-accent">
            <Award className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Chứng chỉ VBS đã cấp</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">
            {formatNumberVN(3912)}
          </div>
          <div className="mt-1.5 text-[12px] font-semibold text-success">Tỷ lệ đạt 84,2%</div>
        </div>

        <div className="vbs-card relative p-5">
          <div className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-[11px] bg-warning-50 text-[#B4791A]">
            <Banknote className="h-5 w-5" />
          </div>
          <div className="text-[12.5px] font-medium text-vbs-muted">Giải ngân kinh phí đào tạo</div>
          <div className="vbs-tabular mt-2 text-[28px] font-bold text-vbs-text">4,2 tỷ ₫</div>
          <div className="mt-1.5 text-[12px] font-semibold text-vbs-muted">
            Đạt 83% dự toán kế hoạch năm
          </div>
        </div>
      </div>

      {/* Biểu đồ Kế hoạch vs Thực hiện & Cơ cấu hình thức (Inline SVG 0 CDN) */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="vbs-card p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-bold text-vbs-text">
              Kế hoạch vs Thực hiện (Số lớp đào tạo / tháng)
            </h2>
            <div className="flex items-center gap-4 text-[12px] text-vbs-muted">
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#CDD5E4]" /> Kế hoạch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-brand" /> Thực hiện
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 560 215"
            className="h-auto w-full"
            role="img"
            aria-label="Biểu đồ so sánh số lớp kế hoạch và thực hiện theo tháng"
          >
            <g stroke="#EAEEF6">
              <line x1="40" y1="20" x2="40" y2="180" />
              <line x1="40" y1="180" x2="545" y2="180" />
              <line x1="40" y1="100" x2="545" y2="100" strokeDasharray="3 4" />
            </g>
            <g fontSize="10" fill="#8A94A6" textAnchor="end">
              <text x="34" y="24">30</text>
              <text x="34" y="104">15</text>
              <text x="34" y="183">0</text>
            </g>
            <g>
              <rect x="66" y="70" width="18" height="110" rx="3" fill="#CDD5E4" />
              <rect x="86" y="88" width="18" height="92" rx="3" fill="#1c498c" />
              <rect x="146" y="60" width="18" height="120" rx="3" fill="#CDD5E4" />
              <rect x="166" y="74" width="18" height="106" rx="3" fill="#1c498c" />
              <rect x="226" y="50" width="18" height="130" rx="3" fill="#CDD5E4" />
              <rect x="246" y="66" width="18" height="114" rx="3" fill="#1c498c" />
              <rect x="306" y="46" width="18" height="134" rx="3" fill="#CDD5E4" />
              <rect x="326" y="58" width="18" height="122" rx="3" fill="#1c498c" />
              <rect x="386" y="40" width="18" height="140" rx="3" fill="#CDD5E4" />
              <rect x="406" y="48" width="18" height="132" rx="3" fill="#1c498c" />
              <rect x="466" y="36" width="18" height="144" rx="3" fill="#CDD5E4" />
              <rect x="486" y="52" width="18" height="128" rx="3" fill="#D99A2B" />
            </g>
            <g fontSize="10" fill="#5A6579" textAnchor="middle">
              <text x="85" y="198">Tháng 2</text>
              <text x="165" y="198">Tháng 3</text>
              <text x="245" y="198">Tháng 4</text>
              <text x="325" y="198">Tháng 5</text>
              <text x="405" y="198">Tháng 6</text>
              <text x="485" y="198">Tháng 7</text>
            </g>
          </svg>
        </div>

        <div className="vbs-card p-5">
          <h2 className="text-[16px] font-bold text-vbs-text">Cơ cấu hình thức đào tạo</h2>
          <div className="my-4 flex justify-center">
            <svg viewBox="0 0 120 120" width="148" height="148" className="-rotate-90">
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#1c498c"
                strokeWidth="20"
                strokeDasharray="159 289"
                strokeDashoffset="0"
              />
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#D99A2B"
                strokeWidth="20"
                strokeDasharray="87 289"
                strokeDashoffset="-159"
              />
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#1F9D57"
                strokeWidth="20"
                strokeDasharray="43 289"
                strokeDashoffset="-246"
              />
            </svg>
          </div>
          <div className="divide-y divide-vbs-border text-[13px]">
            <div className="flex items-center justify-between py-2">
              <span className="inline-flex items-center gap-2">
                <i className="h-3 w-3 rounded-sm bg-brand" />
                Trực tuyến (E-Learning)
              </span>
              <strong className="vbs-tabular">55%</strong>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="inline-flex items-center gap-2">
                <i className="h-3 w-3 rounded-sm bg-accent" />
                Kết hợp (Blended)
              </span>
              <strong className="vbs-tabular">30%</strong>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="inline-flex items-center gap-2">
                <i className="h-3 w-3 rounded-sm bg-success" />
                Tập trung tại VBS / Mỏ
              </span>
              <strong className="vbs-tabular">15%</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Bảng đối sánh Top đơn vị thành viên TKV */}
      <div className="vbs-card overflow-hidden p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-[16px] font-bold text-vbs-text">
            Kết quả đào tạo tiêu biểu theo Đơn vị thành viên TKV
          </h2>
          <Link
            href="/executive/unit-comparison"
            className="text-[12.5px] font-semibold text-brand hover:underline"
          >
            Xem toàn bộ 42+ đơn vị →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-vbs-border bg-vbs-surface2 text-[11.5px] font-semibold uppercase tracking-wider text-vbs-muted">
                <th className="px-3.5 py-2.5">Đơn vị thành viên</th>
                <th className="px-3.5 py-2.5">Mã cây</th>
                <th className="px-3.5 py-2.5 text-right">Số lớp</th>
                <th className="px-3.5 py-2.5 text-right">Lượt học viên</th>
                <th className="px-3.5 py-2.5">Tỷ lệ hoàn thành</th>
                <th className="px-3.5 py-2.5 text-right">Kinh phí</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-vbs-border">
              {TOP_TKV_UNITS.map((unit) => (
                <tr key={unit.path} className="hover:bg-brand-50/40">
                  <td className="px-3.5 py-3 font-semibold text-vbs-text">{unit.name}</td>
                  <td className="px-3.5 py-3 font-mono text-[12px] text-brand">{unit.path}</td>
                  <td className="vbs-tabular px-3.5 py-3 text-right">{unit.classes}</td>
                  <td className="vbs-tabular px-3.5 py-3 text-right">
                    {formatNumberVN(unit.learners)}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EAEEF6]">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${unit.rate}%` }}
                        />
                      </div>
                      <span className="vbs-tabular font-semibold">{unit.rate}%</span>
                    </div>
                  </td>
                  <td className="vbs-tabular px-3.5 py-3 text-right font-medium">{unit.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
