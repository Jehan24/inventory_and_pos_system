'use client';

import Link from 'next/link';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  FintechBadge,
  FintechCanvas,
  FintechIcon,
  LedgerRow,
  fintechBtnClass,
} from '@/components/pos/bento';
import type { DailySalesReport } from '@/hooks/use-admin';
import { formatPeso } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/roles';

interface Health {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
}

interface StockSummary {
  inStock: number;
  lowStock: number;
  outOfStock: number;
}

export function AdminDashboard({
  fullName,
  health,
  stockSummary,
  daily,
  pendingApprovalsTotal,
}: {
  fullName: string;
  health?: Health;
  stockSummary?: StockSummary;
  daily?: DailySalesReport;
  pendingApprovalsTotal?: number;
}) {
  const systemHealthy = health?.status === 'ok' && health?.database === 'up';
  const pendingCount = pendingApprovalsTotal ?? 0;
  const hasPending = pendingCount > 0;
  const lowCount = stockSummary?.lowStock ?? 0;
  const outCount = stockSummary?.outOfStock ?? 0;

  const quickNav = [
    { href: '/reports', label: 'Reports', desc: 'Daily & inventory exports', icon: <FintechIcon.TrendingUp /> },
    { href: '/admin/approvals', label: 'Approvals', desc: 'Void & refund queue', icon: <FintechIcon.ShieldCheck /> },
    { href: '/inventory/products', label: 'Products', desc: 'Catalog & pricing', icon: <FintechIcon.Box /> },
    { href: '/inventory/stock-levels', label: 'Stock Levels', desc: 'Monitor quantities', icon: <FintechIcon.Grid /> },
    { href: '/inventory/adjustments', label: 'Stock Adjustment', desc: 'Damaged & counts', icon: <FintechIcon.Sliders /> },
    { href: '/inventory/movements', label: 'Stock Movements', desc: 'Audit trail ledger', icon: <FintechIcon.History /> },
  ];

  return (
    <FintechCanvas>
      {/* Top Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Welcome, {fullName}</h1>
            <FintechBadge tone="accent">{ROLE_LABEL.ADMIN}</FintechBadge>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Store performance overview, pending void/refund approvals, inventory alerts, and system health.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FintechBadge tone={!health ? 'neutral' : systemHealthy ? 'success' : 'error'}>
            <span
              className={
                !health
                  ? 'h-1.5 w-1.5 rounded-full bg-[#94A3B8]'
                  : systemHealthy
                    ? 'h-1.5 w-1.5 rounded-full bg-[#22C55E]'
                    : 'h-1.5 w-1.5 rounded-full bg-[#EF4444]'
              }
              aria-hidden="true"
            />
            {!health ? 'Checking system…' : `API ${health.status} · DB ${health.database}`}
          </FintechBadge>
        </div>
      </div>

      {/* Bento Row 1: Today's Net Sales Hero (7 cols) + Pending Approvals Emphasis (5 cols) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <BentoCard className="flex flex-col justify-between lg:col-span-7">
          <BentoHeader
            icon={<FintechIcon.TrendingUp />}
            title="Today's Sales"
            subtitle="Live completed sales summary for today"
            action={<FintechBadge tone="accent">Daily Net</FintechBadge>}
          />
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-[#38BDF8]/30 bg-[#1B2633] px-4 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Today&apos;s Net Sales</p>
                <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-[#F1F5F9]">
                  {daily ? formatPeso(daily.summary.netSales) : '…'}
                </p>
              </div>
              <div className="text-right text-xs text-[#94A3B8]">
                <p>
                  Completed sales:{' '}
                  <strong className="tabular-nums text-[#F1F5F9]">{daily?.summary.completedCount ?? '…'}</strong>
                </p>
                {daily && (
                  <p className="mt-1 text-[#38BDF8]">
                    {daily.summary.cashlessSharePercent}% cashless share
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <BentoMetric
                label="Completed Orders"
                value={daily?.summary.completedCount ?? '…'}
                hint="Settled sales today"
                tone="success"
              />
              <BentoMetric
                label="Cashless Share"
                value={daily ? `${daily.summary.cashlessSharePercent}%` : '…'}
                hint="E-Wallet & card mix"
                tone="accent"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link href="/reports" className={fintechBtnClass('primary', 'md', 'gap-2')}>
                <span>View Reports</span>
                <FintechIcon.ArrowRight />
              </Link>
            </div>
          </div>
        </BentoCard>

        <BentoCard tone={hasPending ? 'warning' : 'default'} className="flex flex-col justify-between lg:col-span-5">
          <BentoHeader
            icon={<FintechIcon.ShieldCheck />}
            title="Pending Approvals"
            subtitle="Cashier void & refund requests awaiting owner decision"
            action={
              <FintechBadge tone={hasPending ? 'warning' : 'success'} className="tabular-nums">
                {pendingApprovalsTotal === undefined ? '…' : hasPending ? `${pendingCount} Action Needed` : 'All Clear'}
              </FintechBadge>
            }
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div
              className={
                hasPending
                  ? 'rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-4'
                  : 'rounded-xl border border-[#273442] bg-[#1B2633] p-4'
              }
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Void / Refund Requests
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span
                  className={
                    hasPending
                      ? 'text-4xl font-bold tabular-nums text-[#F59E0B]'
                      : 'text-4xl font-bold tabular-nums text-[#22C55E]'
                  }
                >
                  {pendingApprovalsTotal ?? '…'}
                </span>
                <span className="text-xs text-[#94A3B8]">
                  {hasPending ? 'Pending owner review' : 'No pending requests'}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#94A3B8]">
                Approving restores inventory and adjusts sale status atomically; rejecting logs the reason in the audit trail.
              </p>
            </div>

            <Link
              href="/admin/approvals"
              className={fintechBtnClass(hasPending ? 'primary' : 'secondary', 'md', 'w-full gap-2')}
            >
              <span>Review Approvals</span>
              <FintechIcon.ArrowRight />
            </Link>
          </div>
        </BentoCard>
      </div>

      {/* Bento Row 2: Stock Alerts (4 cols) + System & Role Status (4 cols) + Quick Navigation (4 cols) */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <BentoCard className="flex flex-col justify-between lg:col-span-4">
          <BentoHeader
            icon={<FintechIcon.Alert />}
            title="Stock Alerts"
            subtitle="Products requiring restock attention"
            action={
              <FintechBadge tone={outCount > 0 ? 'error' : lowCount > 0 ? 'warning' : 'success'} className="tabular-nums">
                {stockSummary ? `${lowCount + outCount} flagged` : '…'}
              </FintechBadge>
            }
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <BentoMetric
                label="Low Stock"
                value={stockSummary?.lowStock ?? '…'}
                hint="At or below reorder"
                tone="warning"
              />
              <BentoMetric
                label="Out of Stock"
                value={stockSummary?.outOfStock ?? '…'}
                hint="Zero available units"
                tone="error"
              />
            </div>
            <Link href="/inventory/stock-levels" className={fintechBtnClass('secondary', 'sm', 'w-full')}>
              Inspect Stock Levels
            </Link>
          </div>
        </BentoCard>

        <BentoCard className="flex flex-col justify-between lg:col-span-4">
          <BentoHeader
            icon={<FintechIcon.Cash />}
            title="System & Role Status"
            subtitle="Runtime connectivity & account access"
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-1.5">
              <LedgerRow label="Your role" value={ROLE_LABEL.ADMIN} strong />
              <LedgerRow
                label="API"
                value={health?.status ?? '…'}
                valueClassName={health?.status === 'ok' ? 'text-[#22C55E]' : 'text-[#EF4444]'}
              />
              <LedgerRow
                label="Database"
                value={health?.database ?? '…'}
                valueClassName={health?.database === 'up' ? 'text-[#22C55E]' : 'text-[#EF4444]'}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>Full store &amp; inventory privileges</span>
              <Link href="/admin/settings" className="font-medium text-[#38BDF8] hover:underline">
                Settings
              </Link>
            </div>
          </div>
        </BentoCard>

        <BentoCard className="md:col-span-2 lg:col-span-4">
          <BentoHeader
            icon={<FintechIcon.Grid />}
            title="Quick Navigation"
            subtitle="Jump to core admin workflows"
          />
          <div className="grid grid-cols-2 gap-2 p-4">
            {quickNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-start gap-2 rounded-xl border border-[#273442] bg-[#1B2633] p-2.5 transition-colors hover:border-[#38BDF8]/55 hover:bg-[#223041]"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#273442] bg-[#151D27] text-[#38BDF8]">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F1F5F9]">{item.label}</p>
                  <p className="truncate text-[11px] text-[#94A3B8]">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </BentoCard>
      </div>
    </FintechCanvas>
  );
}
