'use client';

import Link from 'next/link';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  CashierCanvas,
  FintechBadge,
  FintechSaleStatusBadge,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { useCurrentSale, useSales } from '@/hooks/use-sales';
import type { Shift } from '@/hooks/use-shifts';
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

export function CashierDashboard({
  fullName,
  health,
  stockSummary,
  shiftData,
  shiftLoading,
}: {
  fullName: string;
  health?: Health;
  stockSummary?: StockSummary;
  shiftData?: { shift: Shift | null };
  shiftLoading: boolean;
}) {
  const currentSale = useCurrentSale();
  const heldSales = useSales('HELD', 1);

  const shift = shiftData?.shift ?? null;
  const activeSale = currentSale.data?.sale ?? null;
  const heldCount = heldSales.data?.total ?? 0;
  const heldPreview = (heldSales.data?.items ?? []).slice(0, 2);
  const activeItems = activeSale?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const systemHealthy = health?.status === 'ok' && health?.database === 'up';

  const quickActions = [
    { href: '/pos', title: 'POS Sale', desc: 'Scan & checkout items', icon: <PosIcon.Cart /> },
    { href: '/pos/shift', title: 'Open / Close Shift', desc: 'Manage drawer float', icon: <PosIcon.Clock /> },
    { href: '/pos/held', title: 'Held Sales', desc: 'Resume parked orders', badge: heldCount > 0 ? String(heldCount) : undefined, icon: <PosIcon.Pause /> },
    { href: '/pos/sales', title: 'My Sales', desc: 'History & void requests', icon: <PosIcon.Cash /> },
    { href: '/pos/receipts', title: 'Receipt Reprint', desc: 'Thermal copy lookup', icon: <PosIcon.Receipt /> },
    { href: '/inventory/stock-levels', title: 'Stock Levels', desc: 'Check item counts', icon: <PosIcon.Box /> },
  ];

  return (
    <CashierCanvas>
      {/* Top welcome & live status header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Welcome, {fullName}</h1>
            <FintechBadge tone="accent">{ROLE_LABEL.CASHIER}</FintechBadge>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Cashier workspace overview, live shift drawer balances, and register actions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FintechBadge tone={shift ? 'success' : shiftLoading ? 'neutral' : 'warning'}>
            <span
              className={
                shift
                  ? 'h-1.5 w-1.5 rounded-full bg-[#22C55E]'
                  : shiftLoading
                    ? 'h-1.5 w-1.5 rounded-full bg-[#94A3B8]'
                    : 'h-1.5 w-1.5 rounded-full bg-[#F59E0B]'
              }
              aria-hidden="true"
            />
            {shiftLoading ? 'Checking shift…' : shift ? 'Shift Open' : 'No Open Shift'}
          </FintechBadge>
          <FintechBadge tone={!health ? 'neutral' : systemHealthy ? 'success' : 'error'}>
            {!health ? 'Checking system…' : `API ${health.status} · DB ${health.database}`}
          </FintechBadge>
        </div>
      </div>

      {/* Bento Row 1: Shift Hero (7 cols) + Quick Actions (5 cols) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <BentoCard className="flex flex-col justify-between lg:col-span-7">
          <BentoHeader
            icon={<PosIcon.Cash />}
            title="Shift & Cash Drawer"
            subtitle={
              shift
                ? `Opened ${new Date(shift.openedAt).toLocaleString()}`
                : shiftLoading
                  ? 'Loading current shift status…'
                  : 'Register shift is currently closed'
            }
            action={
              <FintechBadge tone={shift ? 'success' : 'neutral'}>
                {shift ? 'Active Shift' : 'Closed'}
              </FintechBadge>
            }
          />
          <div className="space-y-4 p-5">
            {shift ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-[#22C55E]/30 bg-[#1B2633] px-4 py-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                      Expected Cash in Drawer
                    </p>
                    <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-[#F1F5F9]">
                      {formatPeso(shift.summary.expectedCash)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-[#94A3B8]">
                    <p>
                      Completed sales:{' '}
                      <strong className="tabular-nums text-[#F1F5F9]">{shift.summary.completedSalesCount}</strong>
                    </p>
                    {Number(shift.summary.cashRefundsTotal) > 0 && (
                      <p className="mt-1 text-[#F59E0B]">
                        Cash voids/refunds ({shift.summary.voidedOrRefundedCashCount}): −{formatPeso(shift.summary.cashRefundsTotal)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <BentoMetric label="Opening Cash" value={formatPeso(shift.summary.openingCash)} />
                  <BentoMetric label="Cash Payments" value={formatPeso(shift.summary.cashPaymentsTotal)} tone="success" />
                  <BentoMetric label="E-Wallet / Card" value={formatPeso(shift.summary.cashlessTotal)} tone="accent" />
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/60 p-5">
                <p className="text-sm font-medium text-[#F1F5F9]">
                  {shiftLoading ? 'Checking shift status…' : 'No open shift for your counter'}
                </p>
                <p className="mt-1 text-sm text-[#94A3B8]">
                  Count the starting cash float in your register and open a shift before processing POS sales.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {shift ? (
                <>
                  <Link href="/pos" className={fintechBtnClass('primary', 'md', 'gap-2')}>
                    <span>Go to POS Sale</span>
                    <PosIcon.ArrowRight />
                  </Link>
                  <Link href="/pos/shift" className={fintechBtnClass('secondary', 'md')}>
                    Manage / Close Shift
                  </Link>
                </>
              ) : (
                <Link href="/pos/shift" className={fintechBtnClass('primary', 'md', 'gap-2')}>
                  <span>Open Shift</span>
                  <PosIcon.ArrowRight />
                </Link>
              )}
            </div>
          </div>
        </BentoCard>

        <BentoCard className="lg:col-span-5">
          <BentoHeader
            icon={<PosIcon.Grid />}
            title="Quick Actions"
            subtitle="Fast navigation across cashier workflows"
          />
          <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2">
            {quickActions.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-start justify-between gap-2 rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 transition-colors hover:border-[#38BDF8]/55 hover:bg-[#223041] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#273442] bg-[#151D27] text-[#38BDF8] group-hover:border-[#38BDF8]/40">
                    {item.icon}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#F1F5F9]">{item.title}</p>
                    <p className="text-xs text-[#94A3B8]">{item.desc}</p>
                  </div>
                </div>
                {item.badge && (
                  <FintechBadge tone="warning" className="shrink-0 tabular-nums">{item.badge}</FintechBadge>
                )}
              </Link>
            ))}
          </div>
        </BentoCard>
      </div>

      {/* Bento Row 2: Active Sale (4 cols) + Held Queue (4 cols) + Stock & System (4 cols) */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <BentoCard className="flex flex-col justify-between lg:col-span-4">
          <BentoHeader
            icon={<PosIcon.Cart />}
            title="Current Register Cart"
            subtitle="Active open or pending sale"
            action={activeSale ? <FintechSaleStatusBadge status={activeSale.status} /> : undefined}
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            {currentSale.isLoading ? (
              <p className="text-sm text-[#94A3B8]">Checking register…</p>
            ) : activeSale ? (
              <div className="flex items-baseline justify-between rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-3.5">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Transaction</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F1F5F9]">
                    {activeSale.transactionNo}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#94A3B8]">
                    {activeItems} item{activeItems === 1 ? '' : 's'}
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-[#38BDF8]">
                    {formatPeso(activeSale.total)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/50 p-4 text-sm text-[#94A3B8]">
                No active cart on this counter. Ready for the next customer.
              </p>
            )}
            <Link href="/pos" className={fintechBtnClass(activeSale ? 'primary' : 'secondary', 'sm', 'w-full')}>
              {activeSale ? 'Resume Current Cart' : 'Open POS Sale'}
            </Link>
          </div>
        </BentoCard>

        <BentoCard className="flex flex-col justify-between lg:col-span-4">
          <BentoHeader
            icon={<PosIcon.Pause />}
            title="Held Sales Queue"
            subtitle="Orders parked for later checkout"
            action={<FintechBadge tone={heldCount > 0 ? 'warning' : 'neutral'} className="tabular-nums">{heldCount}</FintechBadge>}
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            {heldSales.isLoading ? (
              <p className="text-sm text-[#94A3B8]">Loading held orders…</p>
            ) : heldPreview.length > 0 ? (
              <div className="space-y-2">
                {heldPreview.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[#273442] bg-[#1B2633] px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-mono font-medium tabular-nums text-[#F1F5F9]">{s.transactionNo}</p>
                      <p className="text-xs text-[#94A3B8]">
                        {s.items.reduce((n, i) => n + i.quantity, 0)} items · {s.heldAt ? new Date(s.heldAt).toLocaleTimeString() : '—'}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-[#F1F5F9]">{formatPeso(s.total)}</span>
                  </div>
                ))}
                {heldCount > heldPreview.length && (
                  <p className="text-xs text-[#94A3B8]">+{heldCount - heldPreview.length} more held sale(s)</p>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/50 p-4 text-sm text-[#94A3B8]">
                No held sales right now.
              </p>
            )}
            <Link href="/pos/held" className={fintechBtnClass('secondary', 'sm', 'w-full')}>
              View Held Sales
            </Link>
          </div>
        </BentoCard>

        <BentoCard className="flex flex-col justify-between md:col-span-2 lg:col-span-4">
          <BentoHeader
            icon={<PosIcon.Alert />}
            title="Stock Alerts & System"
            subtitle="Live inventory & terminal health"
          />
          <div className="flex flex-1 flex-col justify-between gap-4 p-5">
            <div className="grid grid-cols-3 gap-2.5">
              <BentoMetric label="In Stock" value={stockSummary?.inStock ?? '…'} tone="success" />
              <BentoMetric label="Low" value={stockSummary?.lowStock ?? '…'} tone="warning" />
              <BentoMetric label="Out" value={stockSummary?.outOfStock ?? '…'} tone="error" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#273442] bg-[#1B2633] px-3.5 py-2.5 text-xs">
              <span className="text-[#94A3B8]">
                API: <strong className="text-[#F1F5F9]">{health?.status ?? '…'}</strong> · Database:{' '}
                <strong className="text-[#F1F5F9]">{health?.database ?? '…'}</strong>
              </span>
              <Link href="/inventory/stock-levels" className="font-medium text-[#38BDF8] underline-offset-4 hover:underline">
                Stock list
              </Link>
            </div>
          </div>
        </BentoCard>
      </div>
    </CashierCanvas>
  );
}
