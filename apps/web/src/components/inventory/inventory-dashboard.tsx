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

export function InventoryDashboard({
  fullName,
  health,
  stockSummary,
}: {
  fullName: string;
  health?: Health;
  stockSummary?: StockSummary;
}) {
  const systemHealthy = health?.status === 'ok' && health?.database === 'up';
  const lowCount = stockSummary?.lowStock ?? 0;
  const outCount = stockSummary?.outOfStock ?? 0;

  const inventoryActions = [
    { href: '/inventory/stock-in', label: 'Stock-In', desc: 'Record supplier deliveries', icon: <FintechIcon.Truck /> },
    { href: '/inventory/adjustments', label: 'Stock Adjustment', desc: 'Damaged, expired, or count', icon: <FintechIcon.Sliders /> },
    { href: '/inventory/products', label: 'Products', desc: 'Catalog, barcodes & pricing', icon: <FintechIcon.Box /> },
    { href: '/inventory/categories-suppliers', label: 'Categories & Suppliers', desc: 'Groups & vendor contacts', icon: <FintechIcon.Layers /> },
    { href: '/inventory/stock-levels', label: 'Stock Levels', desc: 'Monitor current quantities', icon: <FintechIcon.Grid /> },
    { href: '/inventory/movements', label: 'Stock Movement', desc: 'Audit delivery & sale logs', icon: <FintechIcon.History /> },
    { href: '/reports', label: 'Reports', desc: 'Inventory report & exports', icon: <FintechIcon.FileText /> },
  ];

  return (
    <FintechCanvas>
      {/* Top Welcome & System Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Welcome, {fullName}</h1>
            <FintechBadge tone="accent">{ROLE_LABEL.INVENTORY_STAFF}</FintechBadge>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Inventory control workspace, stock replenishment alerts, and system connectivity.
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

      {/* Bento Row 1: Stock Alerts Hero (7 cols) + Role & System Status (5 cols) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <BentoCard className="flex flex-col justify-between lg:col-span-7">
          <BentoHeader
            icon={<FintechIcon.Alert />}
            title="Stock Alerts"
            subtitle="Active products currently low or out of stock"
            action={
              <FintechBadge tone={outCount > 0 ? 'error' : lowCount > 0 ? 'warning' : 'success'} className="tabular-nums">
                {stockSummary ? `${lowCount + outCount} flagged` : '…'}
              </FintechBadge>
            }
          />
          <div className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <BentoMetric
                label="Low stock"
                value={stockSummary?.lowStock ?? '…'}
                hint="At or below reorder threshold"
                tone="warning"
              />
              <BentoMetric
                label="Out of stock"
                value={stockSummary?.outOfStock ?? '…'}
                hint="Zero units available for sale"
                tone="error"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link href="/inventory/stock-in" className={fintechBtnClass('primary', 'md', 'gap-2')}>
                <FintechIcon.Truck />
                <span>Record Stock-In</span>
              </Link>
              <Link href="/inventory/stock-levels" className={fintechBtnClass('secondary', 'md', 'gap-2')}>
                <span>Inspect Stock Levels</span>
                <FintechIcon.ArrowRight />
              </Link>
            </div>
          </div>
        </BentoCard>

        <BentoCard className="flex flex-col justify-between lg:col-span-5">
          <BentoHeader
            icon={<FintechIcon.Box />}
            title="Role & System Status"
            subtitle="Assigned permissions and live service health"
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-2">
              <LedgerRow label="Your role" value={ROLE_LABEL.INVENTORY_STAFF} strong />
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
            <p className="text-xs text-[#94A3B8]">
              Access includes product catalog, suppliers, stock receiving, adjustments, stock levels, movement logs, and inventory reports.
            </p>
          </div>
        </BentoCard>
      </div>

      {/* Bento Row 2: Inventory Workflows */}
      <BentoCard>
        <BentoHeader
          icon={<FintechIcon.Grid />}
          title="Inventory Workflows"
          subtitle="Direct access to stock receiving, catalog management, and inventory reporting"
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
          {inventoryActions.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-start gap-3 rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 transition-colors hover:border-[#38BDF8]/55 hover:bg-[#223041] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#273442] bg-[#151D27] text-[#38BDF8] group-hover:border-[#38BDF8]/40">
                {item.icon}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#F1F5F9]">{item.label}</p>
                <p className="mt-0.5 truncate text-xs text-[#94A3B8]">{item.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </BentoCard>
    </FintechCanvas>
  );
}
