'use client';

import { Logo } from '@/components/brand/Logo';
import { NAV_ITEMS } from '@/components/layout/nav-items';
import { WorkspaceSearch } from '@/components/layout/WorkspaceSearch';
import { createClient } from '@/lib/supabase/client';
import { Drawer, Dropdown, Tooltip } from 'antd';
import { ChevronsLeft, ChevronsRight, LogOut, Menu, Settings, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

type AppShellProps = {
  children: ReactNode;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  extensionLinked?: boolean;
};

const RAIL = 76;
const EXPANDED = 240;

export function AppShell({ children, email, displayName, avatarUrl, extensionLinked = false }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem('draftly-sidebar');
    if (stored === 'collapsed') setExpanded(false);
    if (stored === 'expanded') setExpanded(true);
  }, []);

  function toggleSidebar() {
    setExpanded((value) => {
      const next = !value;
      window.localStorage.setItem('draftly-sidebar', next ? 'expanded' : 'collapsed');
      return next;
    });
  }
  const siderWidth = expanded ? EXPANDED : RAIL;
  const initials = (displayName || email || 'U')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const profileMenu = {
    items: [
      {
        key: 'identity',
        disabled: true,
        label: (
          <span className="block max-w-[220px] py-1">
            <span className="block truncate text-[14px] font-semibold text-[#0F1222]">
              {displayName || 'Account'}
            </span>
            <span className="block truncate text-[12px] text-[#6B7280]">{email}</span>
          </span>
        ),
      },
      { type: 'divider' as const },
      {
        key: 'profile',
        label: (
          <span className="inline-flex items-center gap-2">
            <UserRound size={15} /> My profile
          </span>
        ),
        onClick: () => router.push('/profile'),
      },
      {
        key: 'settings',
        label: (
          <span className="inline-flex items-center gap-2">
            <Settings size={15} /> Settings
          </span>
        ),
        onClick: () => router.push('/settings'),
      },
      { type: 'divider' as const },
      {
        key: 'logout',
        danger: true,
        label: (
          <span className="inline-flex items-center gap-2">
            <LogOut size={15} /> Sign out
          </span>
        ),
        onClick: () => void signOut(),
      },
    ],
  };

  const sider = (mobile: boolean) => {
    const showLabels = mobile || expanded;
    return (
      <div className="flex h-full flex-col bg-[#2846F5] text-white">
        <div className={`flex h-[84px] shrink-0 items-center ${showLabels ? 'px-5' : 'justify-center'}`}>
          <Link href="/overview" aria-label="Draftly overview" className="rounded-[10px]">
            {showLabels ? <Logo inverted size={30} /> : <Logo variant="icon" inverted size={34} />}
          </Link>
        </div>

        <nav
          className={`flex flex-1 flex-col gap-2 pt-2 ${showLabels ? 'px-3' : 'items-center'}`}
          aria-label="Workspace"
        >
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={mobile ? () => setMobileOpen(false) : undefined}
                aria-label={showLabels ? undefined : item.label}
                aria-current={active ? 'page' : undefined}
                className={[
                  'group flex items-center rounded-[14px] transition-colors duration-150 focus-visible:outline-white',
                  showLabels ? 'h-12 gap-3 px-3.5 text-[15px] font-semibold' : 'h-12 w-12 justify-center',
                  active
                    ? 'bg-white/[0.22] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]'
                    : 'text-white/85 hover:bg-white/[0.12] hover:text-white',
                ].join(' ')}
              >
                <Icon size={22} strokeWidth={1.9} className="shrink-0" />
                {showLabels ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
            return showLabels ? (
              link
            ) : (
              <Tooltip key={item.href} title={item.label} placement="right" mouseEnterDelay={0.15}>
                {link}
              </Tooltip>
            );
          })}
        </nav>

        <div className={`flex shrink-0 flex-col gap-3 pb-5 pt-3 ${showLabels ? 'px-3' : 'items-center'}`}>
          {!mobile ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
              className={[
                'flex h-9 items-center rounded-[12px] text-white/70 transition hover:bg-white/[0.12] hover:text-white focus-visible:outline-white',
                showLabels ? 'gap-2 px-3.5 text-[13px] font-medium' : 'w-9 justify-center',
              ].join(' ')}
            >
              {expanded ? <ChevronsLeft size={18} /> : <ChevronsRight size={18} />}
              {showLabels ? <span>Collapse</span> : null}
            </button>
          ) : null}
          <Dropdown menu={profileMenu} trigger={['click']} placement="topLeft">
            <button
              type="button"
              aria-label="Open profile menu"
              className={[
                'flex items-center gap-3 rounded-full text-left transition focus-visible:outline-white',
                showLabels ? 'w-full rounded-[14px] p-1.5 hover:bg-white/[0.12]' : '',
              ].join(' ')}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-[15px] font-bold text-[#0F1222] shadow-[0_4px_12px_rgba(15,18,34,0.18)]">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials || 'U'
                )}
              </span>
              {showLabels ? (
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">{displayName || 'Account'}</span>
                  <span className="block truncate text-[12px] text-white/70">{email}</span>
                </span>
              ) : null}
            </button>
          </Dropdown>
        </div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-[#F8F8F6] text-[#0F1222]">
      <div
        aria-hidden
        className="absolute inset-y-0 left-0 hidden bg-[#2846F5] lg:block"
        style={{ width: siderWidth, transition: 'width 200ms ease' }}
      />
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden lg:block"
        style={{ width: siderWidth, transition: 'width 200ms ease' }}
      >
        {sider(false)}
      </aside>

      <div
        className="min-h-screen lg:ml-[var(--draftly-sider)] lg:transition-[margin-left] lg:duration-200"
        style={{ ['--draftly-sider' as string]: `${siderWidth}px` }}
      >
        <header className="hidden h-[88px] items-center gap-4 px-8 lg:flex">
          <div className="mx-auto flex w-full max-w-[1200px] items-center gap-4">
            <Link href="/overview" className="rounded-[8px]">
              <Logo variant="wordmark" />
            </Link>
            <div className="ml-auto flex items-center gap-3">
              <WorkspaceSearch />
              <ExtensionStatus linked={extensionLinked} />
            </div>
          </div>
        </header>

        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E7E8EC] bg-[#F8F8F6]/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            aria-label="Open menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#E7E8EC] bg-white"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} />
          </button>
          <Link href="/overview" className="rounded-[8px]">
            <Logo variant="wordmark" className="!text-[24px]" />
          </Link>
          <WorkspaceSearch />
        </header>

        <main className="px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-0">
          <div className="mx-auto w-full max-w-[1200px]">{children}</div>
        </main>

        <Drawer
          placement="left"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          size={280}
          styles={{ body: { padding: 0, background: '#2846F5' }, header: { display: 'none' } }}
        >
          {sider(true)}
        </Drawer>
      </div>
    </div>
  );
}

function ExtensionStatus({ linked }: { linked: boolean }) {
  return (
    <Tooltip
      title={
        linked
          ? 'The Chrome extension is signed in to this account.'
          : 'The Chrome extension has not been linked to this account yet.'
      }
      placement="bottomRight"
    >
      <Link
        href="/settings#extension"
        className="inline-flex h-11 items-center gap-2 rounded-full border border-[#E7E8EC] bg-white px-4 text-[14px] font-semibold text-[#6B7280] transition hover:border-[#D4D6DD] hover:text-[#0F1222]"
      >
        {linked ? (
          <span className="h-2.5 w-2.5 rounded-full bg-[#22A06B] shadow-[0_0_0_3px_rgba(34,160,107,0.18)]" />
        ) : (
          <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B] shadow-[0_0_0_3px_rgba(245,158,11,0.18)]" />
        )}
        {linked ? 'Extension linked' : 'Extension not linked'}
      </Link>
    </Tooltip>
  );
}
