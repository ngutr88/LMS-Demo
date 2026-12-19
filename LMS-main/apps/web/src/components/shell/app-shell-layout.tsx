'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Banknote,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ClipboardCheck,
  FileText,
  Flag,
  Home,
  ListTree,
  LogOut,
  Menu,
  PlayCircle,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Target,
  User,
  Users,
  Video,
  BarChart3,
  X,
  Building2,
} from 'lucide-react';
import {
  AUTH_SOURCE_LABELS_VN,
  ROLE_DEFAULT_ROUTE,
  ROLE_LABELS_VN,
  ROLE_TO_WORKSPACE,
  RoleCode,
  WORKSPACE_LABELS_VN,
} from '@lms/shared-types';
import { getInitialsVN, matchesSearchVN } from '@lms/design-tokens';
import {
  NavIconKey,
  SIDEBAR_NAVIGATION,
  SidebarNavItem,
} from '@/lib/navigation';
import { sortOwnedRoles, useAuthStore } from '@/stores/auth-store';
import { useNotificationStore } from '@/stores/notification-store';
import { toast } from '@/stores/toast-store';
import { Skeleton } from '@/components/ui/feedback';
import { PermissionGate } from './permission-gate';
import { cn } from '@/lib/cn';

const ICON_COMPONENTS: Record<NavIconKey, React.ComponentType<{ className?: string }>> = {
  home: Home,
  book: BookOpen,
  play: PlayCircle,
  doc: FileText,
  calendar: CalendarDays,
  quiz: ClipboardCheck,
  flag: Flag,
  users: Users,
  cert: Award,
  star: Star,
  settings: Settings,
  video: Video,
  shield: ShieldCheck,
  check: CheckSquare,
  money: Banknote,
  target: Target,
  list: ListTree,
  chart: BarChart3,
  bell: Bell,
};

const COMPACT_ROLE_PILL_LABELS: Record<RoleCode, string> = {
  HV: 'Học viên',
  GV: 'Giảng viên',
  CBQL: 'CBQL Đào tạo',
  AD: 'Quản trị HT',
  LD: 'Lãnh đạo',
};

export function AppShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole);
  const switchActiveRole = useAuthStore((s) => s.switchActiveRole);
  const logout = useAuthStore((s) => s.logout);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const unreadNotificationCount = useNotificationStore(
    (s) => s.items.filter((item) => item.unread).length
  );

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [pendingTargetRoute, setPendingTargetRoute] = useState<string | null>(null);

  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const currentRole: RoleCode = activeRole ?? user?.activeRole ?? 'HV';
  const currentWorkspace = ROLE_TO_WORKSPACE[currentRole];
  const ownedRoles = useMemo(() => sortOwnedRoles(user?.roles ?? [currentRole]), [user?.roles, currentRole]);
  const sections = SIDEBAR_NAVIGATION[currentWorkspace];

  const isUnauthorizedWorkspaceRoute = useMemo(() => {
    // Khớp docs/FE.md §2.3 & DEFAULT_RBAC_MATRIX: /admin/reports cho phép AD (Scope A) và CBQL (Scope T)
    if (pathname === '/admin/reports' || pathname.startsWith('/admin/reports/')) {
      return !(['AD', 'CBQL'] as readonly RoleCode[]).includes(currentRole);
    }
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return currentRole !== 'AD';
    }
    if (pathname === '/ops' || pathname.startsWith('/ops/')) {
      return !(['GV', 'CBQL', 'AD'] as readonly RoleCode[]).includes(currentRole);
    }
    if (pathname === '/executive' || pathname.startsWith('/executive/')) {
      return !(['LD', 'AD'] as readonly RoleCode[]).includes(currentRole);
    }
    return false;
  }, [pathname, currentRole]);

  // Đóng menu di động & dropdown khi chuyển route, đồng thời mở khóa vùng nội dung khi đã tới trang đích
  useEffect(() => {
    setMobileDrawerOpen(false);
    setAccountMenuOpen(false);
    setSearchFocused(false);
    if (pendingTargetRoute && pathname === pendingTargetRoute) {
      setPendingTargetRoute(null);
    }
  }, [pathname, pendingTargetRoute]);

  // Tự động điều hướng về trang mặc định của vai trò nếu URL hiện tại thuộc không gian không có quyền
  useEffect(() => {
    if (isUnauthorizedWorkspaceRoute && !pendingTargetRoute) {
      router.replace(ROLE_DEFAULT_ROUTE[currentRole]);
    }
  }, [isUnauthorizedWorkspaceRoute, pendingTargetRoute, currentRole, router]);

  // Lắng nghe phím Escape để đóng Drawer / Popover
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
        setAccountMenuOpen(false);
        setSearchFocused(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Đóng popover khi click ra ngoài
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Khóa cuộn nền khi mở mobile drawer
  useEffect(() => {
    if (mobileDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileDrawerOpen]);

  // Danh sách gợi ý tìm kiếm nhanh tiếng Việt trong không gian hiện tại
  const searchableNavItems = useMemo(() => {
    const items: SidebarNavItem[] = [];
    for (const sec of sections) {
      if (sec.permission && !hasPermission(sec.permission)) continue;
      for (const item of sec.items) {
        if (item.permission && !hasPermission(item.permission)) continue;
        items.push(item);
      }
    }
    return items;
  }, [sections, hasPermission, currentRole, user]);

  const filteredSearchItems = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchableNavItems
      .filter(
        (item) =>
          matchesSearchVN(item.label, searchQuery) ||
          matchesSearchVN(item.description ?? '', searchQuery) ||
          matchesSearchVN(item.frCode ?? '', searchQuery)
      )
      .slice(0, 6);
  }, [searchableNavItems, searchQuery]);

  const handleRoleSwitch = async (role: RoleCode) => {
    if (role === currentRole) return;
    const nextDefaultRoute = ROLE_DEFAULT_ROUTE[role];
    if (pathname !== nextDefaultRoute) {
      setPendingTargetRoute(nextDefaultRoute);
    }
    try {
      await queryClient.cancelQueries();
      const targetRoute = await switchActiveRole(role);
      await queryClient.invalidateQueries({ refetchType: 'none' });
      toast.info(
        `Đã chuyển sang vai trò ${ROLE_LABELS_VN[role]}`,
        `Không gian làm việc: ${WORKSPACE_LABELS_VN[ROLE_TO_WORKSPACE[role]]}`
      );
      if (pathname !== targetRoute) {
        router.replace(targetRoute);
      } else {
        setPendingTargetRoute(null);
      }
    } catch (err) {
      setPendingTargetRoute(null);
      toast.error(
        'Không thể chuyển vai trò',
        err instanceof Error ? err.message : 'Vui lòng thử lại.'
      );
    }
  };

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    queryClient.clear();
    toast.success('Đã đăng xuất an toàn', 'Phiên làm việc của bạn đã được thu hồi.');
    router.replace('/login');
  };

  const isNavItemActive = (itemHref: string) => {
    if (pathname === itemHref) return true;
    if (
      itemHref !== '/learner/dashboard' &&
      itemHref !== '/ops/dashboard' &&
      itemHref !== '/executive/dashboard' &&
      pathname.startsWith(`${itemHref}/`)
    ) {
      return true;
    }
    return false;
  };

  const initials = getInitialsVN(user?.fullName);
  const orgDisplayName = user?.organization?.name ?? user?.orgName ?? 'Tập đoàn TKV';
  const orgPathDisplay = user?.organization?.materializedPath ?? user?.orgPath ?? '/TKV/';

  return (
    <div
      className="min-h-screen bg-vbs-bg text-vbs-text"
      data-role={currentWorkspace}
      data-active-role={currentRole}
    >
      {/* ==================== TOPBAR (62px) ==================== */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-[62px] items-center gap-2.5 border-b border-vbs-border bg-vbs-surface px-3 sm:gap-4 sm:px-5">
        {/* Nút Hamburger Mobile (<= 768px) */}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen((prev) => !prev)}
          aria-label={mobileDrawerOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
          aria-expanded={mobileDrawerOpen}
          aria-controls="vbs-app-sidebar"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-vbs-muted transition-colors hover:bg-brand-50 hover:text-brand md:hidden"
        >
          {mobileDrawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        {/* Nhận diện Thương hiệu Trường QTKD Vinacomin (VBS — TKV) */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 md:min-w-[228px]"
          title="Về trang chủ không gian vai trò"
        >
          <img
            src="/logo-school-round.png"
            alt="Logo Trường Quản trị Kinh doanh Vinacomin"
            className="h-[34px] w-[34px] rounded-full object-contain"
          />
          <div className="leading-tight">
            <div className="text-[14.5px] font-bold tracking-tight text-brand sm:text-[15px]">
              E-Learning VBS
            </div>
            <small className="hidden text-[10.5px] font-medium tracking-wide text-vbs-faint sm:block">
              Hệ thống Quản lý Đào tạo — TKV
            </small>
          </div>
        </Link>

        {/* Ô Tìm kiếm Tiếng Việt (Desktop/Tablet) */}
        <div ref={searchBoxRef} className="relative hidden max-w-[380px] flex-1 lg:block">
          <div className="flex h-[38px] items-center gap-2 rounded-full border border-vbs-border bg-vbs-surface2 px-3.5 text-vbs-faint transition-colors focus-within:border-brand focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Tìm chức năng, khóa học, người dùng, tài liệu..."
              aria-label="Tìm kiếm nhanh chức năng hệ thống"
              className="w-full bg-transparent text-[13px] text-vbs-text placeholder:text-vbs-faint focus:outline-none"
            />
          </div>

          {searchFocused && searchQuery.trim().length > 0 ? (
            <div className="absolute left-0 right-0 top-[44px] z-50 overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs-lg">
              {filteredSearchItems.length > 0 ? (
                <ul className="divide-y divide-vbs-border py-1">
                  {filteredSearchItems.map((item) => {
                    const Icon = ICON_COMPONENTS[item.icon];
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => {
                            setSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="flex items-center gap-3 px-3.5 py-2.5 text-[13px] transition-colors hover:bg-brand-50"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-brand" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-vbs-text">{item.label}</div>
                            {item.description ? (
                              <div className="truncate text-[11.5px] text-vbs-muted">
                                {item.description}
                              </div>
                            ) : null}
                          </div>
                          {item.sprintTag ? (
                            <span className="rounded-full bg-vbs-bg px-2 py-0.5 text-[10.5px] font-semibold text-vbs-muted">
                              {item.sprintTag}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-4 py-3 text-[12.5px] text-vbs-muted">
                  Không tìm thấy phân hệ phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;.
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Khu vực Phải Topbar: #roleSwitch + Chuông Thông báo + Menu Tài khoản */}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
          {/* Thanh chuyển vai trò #roleSwitch — CHỈ hiển thị các vai trò user thực sự sở hữu */}
          <div
            id="roleSwitch"
            role="tablist"
            aria-label="Chuyển đổi vai trò làm việc"
            className="hidden items-center gap-0.5 rounded-full border border-vbs-border bg-vbs-surface2 p-[3px] md:flex"
          >
            {ownedRoles.map((role) => {
              const isActive = role === currentRole;
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-role={ROLE_TO_WORKSPACE[role]}
                  data-role-code={role}
                  onClick={() => void handleRoleSwitch(role)}
                  className={cn(
                    ' whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold transition-all duration-150',
                    isActive
                      ? 'bg-brand text-white shadow-[0_2px_8px_rgba(28,73,140,0.28)]'
                      : 'text-vbs-muted hover:bg-brand-50 hover:text-brand'
                  )}
                >
                  {COMPACT_ROLE_PILL_LABELS[role]}
                </button>
              );
            })}
          </div>

          {/* Chuông thông báo dẫn tới /notifications — badge tính từ số thông báo chưa đọc thực tế */}
          <Link
            href="/notifications"
            id="bellBtn"
            aria-label={
              unreadNotificationCount > 0
                ? `Trung tâm thông báo (${unreadNotificationCount} chưa đọc)`
                : 'Trung tâm thông báo'
            }
            title={
              unreadNotificationCount > 0
                ? `Trung tâm thông báo (${unreadNotificationCount} chưa đọc)`
                : 'Trung tâm thông báo'
            }
            data-unread-count={unreadNotificationCount}
            className={cn(
              'relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors',
              pathname === '/notifications'
                ? 'bg-brand-50 text-brand'
                : 'text-vbs-muted hover:bg-brand-50 hover:text-brand'
            )}
          >
            <Bell className="h-[19px] w-[19px]" />
            {unreadNotificationCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-vbs-surface bg-danger px-1 text-[9.5px] font-bold leading-none text-white tabular-nums"
              >
                {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
              </span>
            ) : null}
          </Link>

          {/* Menu Tài khoản & Hồ sơ cá nhân */}
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-label="Mở menu tài khoản cá nhân"
              className="flex h-10 items-center gap-2 rounded-full border border-vbs-border bg-vbs-surface pl-1 pr-2.5 transition-colors hover:border-brand/40 hover:bg-vbs-surface2"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-[12px] font-bold text-white">
                  {initials}
                </span>
              )}
              <div className="hidden max-w-[140px] text-left xl:block">
                <div className="truncate text-[12.5px] font-semibold leading-tight text-vbs-text">
                  {user?.fullName ?? 'Người dùng VBS'}
                </div>
                <div className="truncate text-[10.5px] text-vbs-muted">
                  {ROLE_LABELS_VN[currentRole]}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-vbs-faint" />
            </button>

            {accountMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-[46px] z-50 w-[272px] overflow-hidden rounded-vbs border border-vbs-border bg-vbs-surface shadow-vbs-lg"
              >
                <div className="border-b border-vbs-border bg-vbs-surface2 px-4 py-3">
                  <div className="truncate text-[13.5px] font-bold text-vbs-text">
                    {user?.fullName}
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-vbs-muted">
                    {user?.employeeCode ? `Mã NV: ${user.employeeCode} · ` : ''}
                    {user?.username}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand">
                      <Building2 className="h-3 w-3" />
                      {orgDisplayName}
                    </span>
                    {user?.authSource ? (
                      <span className="rounded-md bg-[#EEF1F6] px-2 py-0.5 text-[10.5px] font-semibold text-vbs-muted">
                        {AUTH_SOURCE_LABELS_VN[user.authSource]}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="py-1.5">
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-vbs-text transition-colors hover:bg-brand-50 hover:text-brand"
                  >
                    <User className="h-4 w-4 text-vbs-muted" />
                    Hồ sơ cá nhân {user?.hrSynced ? '(HR-TKV)' : ''}
                  </Link>
                  <Link
                    href="/notifications"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-[13px] font-medium text-vbs-text transition-colors hover:bg-brand-50 hover:text-brand"
                  >
                    <Bell className="h-4 w-4 text-vbs-muted" />
                    Trung tâm thông báo
                  </Link>
                </div>

                <div className="border-t border-vbs-border py-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] font-semibold text-danger transition-colors hover:bg-danger-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Đăng xuất phiên làm việc
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* Nút Đăng xuất nhanh trực tiếp trên Topbar (tiện dụng & hỗ trợ E2E) */}
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="Đăng xuất"
            aria-label="Đăng xuất"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-vbs-muted transition-colors hover:bg-danger-50 hover:text-danger"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      {/* Lớp phủ mờ Scrim khi mở Sidebar Drawer trên Mobile (<= 768px) */}
      {mobileDrawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 top-[62px] z-30 bg-[#0A1428]/40 backdrop-blur-[1px] md:hidden"
        />
      ) : null}

      {/* ==================== SIDEBAR (248px) ==================== */}
      <aside
        id="vbs-app-sidebar"
        aria-label="Menu điều hướng phân hệ"
        className={cn(
          'fixed bottom-0 left-0 top-[62px] z-40 flex w-[248px] flex-col border-r border-vbs-border bg-vbs-surface transition-transform duration-200 ease-out',
          mobileDrawerOpen ? 'translate-x-0 shadow-vbs-lg' : '-translate-x-full md:translate-x-0'
        )}
      >
        {/* Nhãn không gian làm việc & Đơn vị phạm vi */}
        <div className="border-b border-vbs-border bg-vbs-surface2 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand">
              {WORKSPACE_LABELS_VN[currentWorkspace]}
            </span>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10.5px] font-bold text-brand">
              {currentRole}
            </span>
          </div>
          <div
            className="mt-1 truncate text-[12px] font-medium text-vbs-muted"
            title={`${orgDisplayName} (${orgPathDisplay})`}
          >
            {orgDisplayName} · <code className="text-[11px] text-vbs-faint">{orgPathDisplay}</code>
          </div>

          {/* Bộ chuyển vai trò bên trong Mobile Drawer (<= 768px) để không tràn ngang màn hình */}
          {ownedRoles.length > 1 ? (
            <div className="mt-2.5 flex flex-wrap gap-1 md:hidden" aria-label="Chuyển vai trò trên di động">
              {ownedRoles.map((role) => {
                const isActive = role === currentRole;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => void handleRoleSwitch(role)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors',
                      isActive
                        ? 'bg-brand text-white'
                        : 'border border-vbs-borderStrong bg-white text-vbs-muted'
                    )}
                  >
                    {COMPACT_ROLE_PILL_LABELS[role]}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Danh sách mục điều hướng có bọc <PermissionGate> */}
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {sections.map((section) => {
            const sectionBody = (
              <div key={section.caption} className="mb-3 last:mb-0">
                <div className="px-3 pb-1.5 pt-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-vbs-faint">
                  {section.caption}
                </div>
                <div className="flex flex-col gap-0.5">
                  {section.items.map((item) => {
                    const Icon = ICON_COMPONENTS[item.icon];
                    const active = isNavItemActive(item.href);

                    const linkElement = (
                      <Link
                        key={item.id}
                        href={item.href}
                        data-target={item.id}
                        className={cn(
                          'group flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] transition-colors duration-150',
                          active
                            ? 'bg-brand font-semibold text-white shadow-[0_2px_8px_rgba(28,73,140,0.2)]'
                            : 'font-medium text-vbs-muted hover:bg-brand-50 hover:text-brand'
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-[18px] w-[18px] shrink-0',
                            active ? 'text-white' : 'text-vbs-muted group-hover:text-brand'
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                        {item.badge ? (
                          <span
                            className={cn(
                              'ml-auto rounded-full px-2 py-0.5 text-[10.5px] font-bold leading-none',
                              active ? 'bg-white/25 text-white' : 'bg-accent text-white'
                            )}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );

                    if (item.permission) {
                      return (
                        <PermissionGate key={item.id} permission={item.permission}>
                          {linkElement}
                        </PermissionGate>
                      );
                    }

                    return linkElement;
                  })}
                </div>
              </div>
            );

            if (section.permission) {
              return (
                <PermissionGate key={section.caption} permission={section.permission}>
                  {sectionBody}
                </PermissionGate>
              );
            }

            return sectionBody;
          })}
        </nav>

        {/* Chân trang Sidebar */}
        <div className="border-t border-vbs-border px-4 py-3 text-[11.5px] leading-relaxed text-vbs-faint">
          <div className="font-semibold text-vbs-muted">Trường QTKD Vinacomin (VBS)</div>
          <div>© TKV 2026 · ATTT Cấp độ 2</div>
        </div>
      </aside>

      {/* ==================== VÙNG NỘI DUNG CHÍNH ==================== */}
      <main className="mt-[62px] min-h-[calc(100vh-62px)] px-4 pb-16 pt-5 sm:px-6 md:ml-[248px] md:px-7 md:pt-6">
        <div className="mx-auto w-full max-w-[1360px]">
          {isUnauthorizedWorkspaceRoute || (pendingTargetRoute && pathname !== pendingTargetRoute) ? (
            <div className="space-y-4" aria-busy="true" aria-label="Đang chuyển không gian vai trò">
              <Skeleton className="h-8 w-72" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
              </div>
              <Skeleton className="h-72" />
            </div>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  );
}
