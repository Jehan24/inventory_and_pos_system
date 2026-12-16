'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/components/auth-provider';
import { fintechBtnClass } from '@/components/pos/bento';
import { Button } from '@/components/ui/button';
import { NAV, ROLE_LABEL } from '@/lib/roles';
import type { SessionUser } from '@/lib/session';
import { cn } from '@/lib/utils';

const ADMIN_DARK_ROUTES = new Set([
  '/dashboard',
  '/inventory/products',
  '/inventory/categories-suppliers',
  '/inventory/adjustments',
  '/inventory/stock-levels',
  '/inventory/movements',
  '/reports',
  '/admin/approvals',
  '/admin/users',
  '/admin/sms-logs',
  '/admin/audit-logs',
  '/admin/settings',
]);

const INVENTORY_DARK_ROUTES = new Set([
  '/dashboard',
  '/inventory/products',
  '/inventory/categories-suppliers',
  '/inventory/stock-in',
  '/inventory/adjustments',
  '/inventory/stock-levels',
  '/inventory/movements',
  '/reports',
]);

function isCashierDarkRoute(pathname: string): boolean {
  return (
    pathname === '/dashboard' ||
    pathname === '/pos' ||
    pathname.startsWith('/pos/') ||
    pathname === '/inventory/stock-levels'
  );
}

function FintechShell({
  user,
  subtitle,
  items,
  activeHref,
  useDarkCanvas,
  logout,
  children,
}: {
  user: SessionUser;
  subtitle: string;
  items: typeof NAV;
  activeHref?: string;
  useDarkCanvas: boolean;
  logout: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-h-screen flex-col md:flex-row', useDarkCanvas && 'bg-[#0B0F14] print:bg-white')}>
      <aside className="no-print border-b border-[#273442] bg-[#10161D] p-4 text-[#F1F5F9] md:w-60 md:border-b-0 md:border-r">
        <div className="mb-5 flex items-center justify-between px-2 md:block">
          <p className="font-semibold tracking-tight text-[#F1F5F9]">Inventory &amp; POS</p>
          <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-[#38BDF8]">{subtitle}</p>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto md:flex-col">
          {items.map((n) => {
            const active = n.href === activeHref;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  'flex items-center justify-between whitespace-nowrap rounded-xl border px-3 py-2.5 text-sm transition-colors',
                  active
                    ? 'border-[#273442] bg-[#1B2633] font-medium text-[#38BDF8]'
                    : 'border-transparent text-[#94A3B8] hover:bg-[#1B2633]/65 hover:text-[#F1F5F9]',
                )}
              >
                <span>{n.label}</span>
                {active && <span className="hidden h-1.5 w-1.5 rounded-full bg-[#38BDF8] md:inline-block" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className={cn('flex flex-1 flex-col', useDarkCanvas && 'bg-[#0B0F14] print:bg-white')}>
        <header className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#273442] bg-[#10161D] px-6 py-3 text-[#F1F5F9]">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="font-medium text-[#F1F5F9]">{user.fullName}</span>
            <span className="rounded-full border border-[#273442] bg-[#1B2633] px-2.5 py-0.5 text-xs font-medium text-[#38BDF8]">
              {ROLE_LABEL[user.role]}
            </span>
          </div>
          <div className="flex gap-2">
            <Link href="/change-password" className={fintechBtnClass('secondary', 'sm')}>
              Change password
            </Link>
            <button type="button" onClick={() => logout()} className={fintechBtnClass('secondary', 'sm')}>
              Log out
            </button>
          </div>
        </header>
        <main className="flex-1 p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}

/** Protected shell: redirects to /login (or /change-password) and shows role-based menu (FR-01). */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace('/login');
    else if (user.mustChangePassword) router.replace('/change-password');
  }, [ready, user, router]);

  if (!ready || !user || user.mustChangePassword) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;

  const items = NAV.filter((n) => n.roles.includes(user.role));
  // Highlight only the most specific matching link (so /pos/held does not also light up /pos)
  const activeHref = items
    .filter((n) => pathname === n.href || pathname.startsWith(n.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  if (user.role === 'CASHIER') {
    return (
      <FintechShell
        user={user}
        subtitle="Cashier Terminal"
        items={items}
        activeHref={activeHref}
        useDarkCanvas={isCashierDarkRoute(pathname)}
        logout={logout}
      >
        {children}
      </FintechShell>
    );
  }

  if (user.role === 'ADMIN') {
    return (
      <FintechShell
        user={user}
        subtitle="Admin Console"
        items={items}
        activeHref={activeHref}
        useDarkCanvas={ADMIN_DARK_ROUTES.has(pathname)}
        logout={logout}
      >
        {children}
      </FintechShell>
    );
  }

  if (user.role === 'INVENTORY_STAFF') {
    return (
      <FintechShell
        user={user}
        subtitle="Inventory Portal"
        items={items}
        activeHref={activeHref}
        useDarkCanvas={INVENTORY_DARK_ROUTES.has(pathname)}
        logout={logout}
      >
        {children}
      </FintechShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="no-print border-b bg-muted/30 p-4 md:w-56 md:border-b-0 md:border-r">
        <p className="mb-4 font-semibold">Inventory &amp; POS</p>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {items.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn('whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-accent', n.href === activeHref && 'bg-accent font-medium')}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1">
        <header className="no-print flex items-center justify-between border-b px-6 py-3">
          <div className="text-sm">
            <span className="font-medium">{user.fullName}</span>
            <span className="ml-2 text-muted-foreground">{ROLE_LABEL[user.role]}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild><Link href="/change-password">Change password</Link></Button>
            <Button variant="outline" size="sm" onClick={() => logout()}>Log out</Button>
          </div>
        </header>
        <main className="p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
