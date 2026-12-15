'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { NAV, ROLE_LABEL } from '@/lib/roles';
import { cn } from '@/lib/utils';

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
