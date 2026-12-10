import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/providers/app-providers';

export const metadata: Metadata = {
  title: {
    default: 'E-Learning VBS — Hệ thống Quản lý Đào tạo Trực tuyến TKV',
    template: '%s | E-Learning VBS (TKV)',
  },
  description:
    'Hệ thống Quản lý Đào tạo Trực tuyến của Trường Quản trị Kinh doanh Vinacomin (VBS) — Tập đoàn Công nghiệp Than - Khoáng sản Việt Nam (TKV). Chuẩn ATTT Cấp độ 2.',
  icons: {
    icon: '/logo-school-round.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-vbs-bg font-sans text-vbs-text antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
