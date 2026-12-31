'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ListChecks,
  CalendarDays,
  BarChart3,
  BookOpen,
  Award,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Zap,
  Menu,
  X,
  Download,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { usePwa } from '@/components/providers/app-providers';
import { toast } from 'sonner';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/activities', label: 'My Activities', icon: ListChecks },
  { href: '/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/analytics', label: 'Progress & Analytics', icon: BarChart3 },
  { href: '/learning', label: 'Learning Hub', icon: BookOpen },
  { href: '/certifications', label: 'Certifications', icon: Award },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

const MOBILE_PRIMARY = NAV_ITEMS.slice(0, 4);
const MOBILE_SECONDARY = NAV_ITEMS.slice(4);

export function AppShell({
  children,
  userEmail,
  userName,
}: {
  children: React.ReactNode;
  userEmail?: string;
  userName?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const { canInstall, promptInstall } = usePwa();

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      toast.success('Signed out');
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('Unable to sign out');
    }
  };

  return (
    <div className="flex min-h-screen bg-[#080B0A] text-[#F5F7F5]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[#232F27] bg-[#111713] transition-all duration-200 md:flex',
          collapsed ? 'w-[72px]' : 'w-[252px]'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#232F27] px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#39FF88]/40 bg-[#133622] text-[#39FF88]">
              <Zap className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-wider text-[#F5F7F5]">
                  BEAST MODE
                </p>
                <p className="truncate text-[10px] font-medium tracking-widest text-[#39FF88] uppercase">
                  Discipline OS
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-[#929B94] hover:bg-[#161E19] hover:text-[#F5F7F5] cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'border border-[#39FF88]/30 bg-[#133622] text-[#39FF88]'
                    : 'border border-transparent text-[#929B94] hover:bg-[#161E19] hover:text-[#F5F7F5]',
                  collapsed && 'justify-center px-2'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#232F27] p-3 space-y-2">
          {!collapsed && (
            <Link
              href="/settings/notifications"
              className="flex items-center gap-2 rounded-lg border border-[#232F27] bg-[#161E19] px-3 py-2 text-xs text-[#929B94] hover:border-[#39FF88]/40 hover:text-[#F5F7F5]"
            >
              <Bell className="h-3.5 w-3.5 text-[#39FF88]" />
              <span>Notification Health</span>
            </Link>
          )}
          <div
            className={cn(
              'flex items-center justify-between gap-2 rounded-xl bg-[#161E19] px-3 py-2',
              collapsed && 'justify-center px-2'
            )}
          >
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#F5F7F5]">
                  {userName || 'Operator'}
                </p>
                <p className="truncate text-[11px] text-[#929B94]">{userEmail || ''}</p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-[#929B94] hover:bg-[#1C2620] hover:text-[#FF5B65] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between border-b border-[#232F27] bg-[#111713]/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-sm md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#39FF88]/40 bg-[#133622] text-[#39FF88]">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-wider">BEAST MODE</span>
          </Link>
          <div className="flex items-center gap-2">
            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                className="rounded-lg border border-[#39FF88]/30 bg-[#133622] px-2.5 py-1 text-xs font-medium text-[#39FF88]"
              >
                <Download className="inline h-3.5 w-3.5 mr-1" />
                Install
              </button>
            )}
            <Link
              href="/settings/notifications"
              className="rounded-lg p-2 text-[#929B94] hover:bg-[#161E19] hover:text-[#39FF88]"
              aria-label="Notification diagnostics"
            >
              <Bell className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 flex min-h-16 items-center justify-around border-t border-[#232F27] bg-[#111713]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-medium',
                active ? 'text-[#39FF88]' : 'text-[#929B94]'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.label.split(' ')[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={cn(
            'flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-medium cursor-pointer',
            MOBILE_SECONDARY.some((s) => pathname.startsWith(s.href))
              ? 'text-[#39FF88]'
              : 'text-[#929B94]'
          )}
        >
          <Menu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile secondary sections sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="absolute bottom-0 left-0 right-0 rounded-t-2xl border-t border-[#232F27] bg-[#161E19] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#F5F7F5]">More Sections</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1 text-[#929B94]"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {MOBILE_SECONDARY.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium',
                      active
                        ? 'border-[#39FF88]/40 bg-[#133622] text-[#39FF88]'
                        : 'border-[#232F27] bg-[#111713] text-[#F5F7F5]'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/settings/notifications"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-[#232F27] bg-[#111713] px-4 py-3 text-sm font-medium text-[#F5F7F5]"
              >
                <Bell className="h-4 w-4 text-[#39FF88]" />
                Notification Diagnostics
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2 flex items-center gap-3 rounded-xl border border-[#FF5B65]/30 bg-[#341618] px-4 py-3 text-sm font-medium text-[#FF5B65]"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

