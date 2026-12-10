'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  FileText,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiClient } from '@lms/api-client';
import {
  AdminBreadcrumb,
  AdminKpiCard,
  AdminPageHeader,
  countOrganizationTreeNodes,
} from '@/components/admin/AdminUi';

export default function AdminReportsOverviewPage() {
  const healthQuery = useQuery({
    queryKey: ['admin', 'health-overview'],
    queryFn: async () => (await apiClient.health.check()).data,
  });

  const orgTreeQuery = useQuery({
    queryKey: ['admin', 'organizations-tree'],
    queryFn: async () => (await apiClient.admin.getOrganizationsTree()).data ?? [],
  });

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit-logs', 'report-count'],
    queryFn: async () => apiClient.admin.listAuditLogs({ page: 1, limit: 1 }),
  });

  const orgStats = countOrganizationTreeNodes(orgTreeQuery.data);

  const quickModules = [
    {
      href: '/admin/users',
      title: 'Quản lý người dùng & HR-TKV',
      desc: 'Quản trị tài khoản 42+ đơn vị, khóa trường gốc HR-TKV, nhập CSV và Reset MFA.',
      fr: 'FR-ADM-02',
    },
    {
      href: '/admin/catalogs',
      title: 'Danh mục dùng chung & Cây tổ chức',
      desc: 'Cây tổ chức đa cấp materialized_path, chức danh, chủ đề và khoản mục chi phí.',
      fr: 'FR-ADM-03',
    },
    {
      href: '/admin/rbac',
      title: 'Ma trận phân quyền RBAC (5 × 12)',
      desc: 'Kiểm soát quyền chức năng kết hợp phạm vi dữ liệu A / T / O / S / —.',
      fr: 'FR-ADM-04',
    },
    {
      href: '/admin/settings',
      title: 'Thiết lập cấu hình hệ thống',
      desc: 'Nhận diện thương hiệu VBS, thang điểm 10/100 và mẫu thông báo tự động.',
      fr: 'FR-ADM-05',
    },
    {
      href: '/admin/audit-logs',
      title: 'Nhật ký kiểm toán bất biến',
      desc: 'Tra cứu JSON Diff, mã băm SHA-256 và xuất báo cáo kiểm toán CSV chuẩn ATTT Cấp 2.',
      fr: 'FR-ADM-06',
    },
  ];

  return (
    <div className="mx-auto max-w-[1480px] min-w-0">
      <AdminBreadcrumb current="Báo cáo & Tổng quan Quản trị" />

      <AdminPageHeader
        title="Tổng quan Vận hành & Quản trị Hệ thống"
        subtitle="Theo dõi trạng thái tích hợp cây tổ chức TKV, tài khoản nhân sự và nhật ký kiểm toán ATTT Cấp độ 2"
      />

      <section className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="Đơn vị trong cây TKV"
          value={orgStats.total || healthQuery.data?.organizationCount || 42}
          subtitle="Tập đoàn TKV & các đơn vị thành viên"
          tone="brand"
          loading={orgTreeQuery.isLoading && healthQuery.isLoading}
          icon={<Building2 className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Tài khoản hệ thống"
          value={healthQuery.data?.userCount ?? 'Đang kết nối'}
          subtitle="AD-Domain SSO & Cục bộ + MFA"
          tone="green"
          loading={healthQuery.isLoading}
          icon={<Users className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Sự kiện Nhật ký Kiểm toán"
          value={auditQuery.data?.meta?.totalItems ?? auditQuery.data?.data?.length ?? 0}
          subtitle="Bất biến SHA-256 · Lưu trữ 24 tháng"
          tone="amber"
          loading={auditQuery.isLoading}
          icon={<FileText className="h-5 w-5" />}
        />
        <AdminKpiCard
          label="Cấp độ An toàn Thông tin"
          value="Cấp độ 2"
          subtitle="0 CDN ngoài · Data Scope A/T/O/S"
          tone="brand"
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {quickModules.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="group flex flex-col justify-between rounded-vbs border border-vbs-border bg-vbs-surface p-5 shadow-vbs transition-colors hover:border-brand"
          >
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded bg-brand-50 px-2 py-0.5 font-mono text-[11px] font-bold text-brand">
                  {mod.fr}
                </span>
                <Settings className="h-4 w-4 text-vbs-faint group-hover:text-brand" />
              </div>
              <h2 className="text-[15.5px] font-bold text-vbs-text group-hover:text-brand">
                {mod.title}
              </h2>
              <p className="mt-1.5 text-[13px] text-vbs-muted leading-relaxed">
                {mod.desc}
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">
              <span>Mở phân hệ quản trị</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
