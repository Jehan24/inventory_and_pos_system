'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechIcon,
  FintechInput,
  FintechSelect,
  FintechStockBadge,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { StockBadge } from '@/components/stock-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import {
  downloadReport,
  useDailySalesReport,
  useInventoryReport,
  useTopProductsReport,
} from '@/hooks/use-admin';
import { MOVEMENT_LABEL, type MovementType } from '@/hooks/use-inventory';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';

type Tab = 'daily' | 'inventory' | 'top';

function todayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function daysAgoYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export default function ReportsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';
  const [tab, setTab] = useState<Tab>(isInventory ? 'inventory' : 'daily');
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [date, setDate] = useState(todayYmd);
  const [from, setFrom] = useState(() => daysAgoYmd(29));
  const [to, setTo] = useState(todayYmd);
  const [limit, setLimit] = useState(10);

  const activeTab: Tab = isInventory ? 'inventory' : tab;
  const daily = useDailySalesReport(date, isAdmin && activeTab === 'daily');
  const inventory = useInventoryReport(from, to, (isAdmin || isInventory) && activeTab === 'inventory');
  const top = useTopProductsReport(from, to, limit, isAdmin && activeTab === 'top');

  if (user && !isAdmin && !isInventory) {
    return <p className="text-sm">You do not have access to reports.</p>;
  }

  async function onExport(format: 'csv' | 'pdf') {
    setExportErr(null);
    setExporting(true);
    try {
      if (activeTab === 'daily') {
        await downloadReport(`/reports/daily-sales?date=${encodeURIComponent(date)}&format=${format}`, `daily-sales-${date}.${format}`);
      } else if (activeTab === 'inventory') {
        await downloadReport(`/reports/inventory?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=${format}`, `inventory-${from}-to-${to}.${format}`);
      } else {
        await downloadReport(`/reports/top-products?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&limit=${limit}&format=${format}`, `top-products-${from}-to-${to}.${format}`);
      }
    } catch (err) {
      setExportErr(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  if (isAdmin || isInventory) {
    const tabs: { id: Tab; label: string }[] = [
      { id: 'daily', label: 'Daily Sales' },
      { id: 'inventory', label: 'Inventory Report' },
      { id: 'top', label: 'Top & Slow Products' },
    ];

    return (
      <FintechCanvas>
        {/* Page Header + Export Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Reports</h1>
              <FintechBadge tone="accent">
                {tabs.find((t) => t.id === activeTab)?.label}
              </FintechBadge>
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              {isAdmin
                ? 'Financial performance, stock valuation, product velocity, and authenticated CSV/PDF exports.'
                : 'Stock totals, low-stock items, movement summaries, inventory valuation, and CSV/PDF exports.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <FintechButton size="sm" variant="secondary" className="gap-1.5" disabled={exporting} onClick={() => void onExport('csv')}>
              <FintechIcon.Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </FintechButton>
            <FintechButton size="sm" variant="primary" className="gap-1.5" disabled={exporting} onClick={() => void onExport('pdf')}>
              <FintechIcon.Download className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </FintechButton>
          </div>
        </div>

        {/* Segmented Tab Bar (Admin only; Inventory Staff sees Inventory Report exclusively) */}
        {isAdmin && (
          <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[#273442] bg-[#151D27] p-1.5">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'rounded-xl px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]',
                    active
                      ? 'bg-[#38BDF8] font-semibold text-[#0B0F14]'
                      : 'text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]',
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        {exportErr && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
            {exportErr}
          </p>
        )}

        {/* ────────── Daily Sales (FR-26) ────────── */}
        {activeTab === 'daily' && isAdmin && (
          <div className="space-y-4">
            <BentoCard className="p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rep-date" className="text-[#CBD5E1]">Business date (Manila)</Label>
                  <FintechInput
                    id="rep-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 w-48 [color-scheme:dark]"
                  />
                </div>
                {daily.data && (
                  <p className="text-xs text-[#94A3B8]">
                    Approved voids today:{' '}
                    <strong className="tabular-nums text-[#F1F5F9]">
                      {daily.data.summary.voidedCount} ({formatPeso(daily.data.summary.voidedTotal)})
                    </strong>{' '}
                    · Approved refunds today:{' '}
                    <strong className="tabular-nums text-[#F1F5F9]">
                      {daily.data.summary.refundedCount} ({formatPeso(daily.data.summary.refundedTotal)})
                    </strong>
                  </p>
                )}
              </div>
            </BentoCard>

            {daily.isLoading && <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading daily sales…</BentoCard>}
            {daily.isError && <BentoCard tone="error" className="p-4 text-sm text-[#FCA5A5]">{errorMessage(daily.error)}</BentoCard>}
            {daily.data && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <BentoMetric
                    label="Net Sales (incl. VAT)"
                    value={formatPeso(daily.data.summary.netSales)}
                    hint={`${daily.data.summary.completedCount} completed sales`}
                    tone="accent"
                  />
                  <BentoCard className="px-3.5 py-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Discounts &amp; VAT</p>
                    <div className="mt-1.5 space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Discounts</span>
                        <strong className="tabular-nums text-[#22C55E]">{formatPeso(daily.data.summary.totalDiscounts)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">VAT</span>
                        <strong className="tabular-nums text-[#F1F5F9]">{formatPeso(daily.data.summary.totalVat)}</strong>
                      </div>
                    </div>
                  </BentoCard>
                  <BentoMetric
                    label="Cashless Share (OBJ-06)"
                    value={`${daily.data.summary.cashlessSharePercent}%`}
                    hint={`${formatPeso(daily.data.summary.cashlessTotal)} cashless`}
                    tone="success"
                  />
                  <BentoMetric
                    label="Est. Gross Profit"
                    value={formatPeso(daily.data.summary.estimatedGrossProfit)}
                    hint={`Avg checkout: ${daily.data.summary.avgCheckoutSeconds}s`}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <BentoCard>
                    <BentoHeader icon={<FintechIcon.Cash />} title="By Payment Method" subtitle="Settlement channel mix" />
                    <FintechTable>
                      <FintechTHead>
                        <FintechTR className="hover:bg-transparent">
                          <FintechTH>Method</FintechTH>
                          <FintechTH className="text-right">Count</FintechTH>
                          <FintechTH className="text-right">Total</FintechTH>
                          <FintechTH className="text-right">Share</FintechTH>
                        </FintechTR>
                      </FintechTHead>
                      <FintechTBody>
                        {daily.data.byPaymentMethod.map((m) => (
                          <FintechTR key={m.method}>
                            <FintechTD><FintechBadge tone="neutral">{m.method}</FintechBadge></FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{m.count}</FintechTD>
                            <FintechTD className="text-right font-semibold tabular-nums text-[#F1F5F9]">{formatPeso(m.total)}</FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#38BDF8]">{m.sharePercent}%</FintechTD>
                          </FintechTR>
                        ))}
                      </FintechTBody>
                    </FintechTable>
                  </BentoCard>

                  <BentoCard>
                    <BentoHeader icon={<FintechIcon.Users />} title="By Cashier" subtitle="Counter productivity & discounts" />
                    <FintechTable>
                      <FintechTHead>
                        <FintechTR className="hover:bg-transparent">
                          <FintechTH>Cashier</FintechTH>
                          <FintechTH className="text-right">Sales</FintechTH>
                          <FintechTH className="text-right">Discounts</FintechTH>
                          <FintechTH className="text-right">Total</FintechTH>
                        </FintechTR>
                      </FintechTHead>
                      <FintechTBody>
                        {daily.data.byCashier.map((c) => (
                          <FintechTR key={c.cashierId}>
                            <FintechTD className="font-medium text-[#F1F5F9]">{c.cashierName}</FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{c.salesCount}</FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#22C55E]">{formatPeso(c.discounts)}</FintechTD>
                            <FintechTD className="text-right font-semibold tabular-nums text-[#F1F5F9]">{formatPeso(c.totalSales)}</FintechTD>
                          </FintechTR>
                        ))}
                        {daily.data.byCashier.length === 0 && (
                          <FintechTR className="hover:bg-transparent">
                            <FintechTD colSpan={4} className="py-8 text-center text-[#94A3B8]">No sales on this date.</FintechTD>
                          </FintechTR>
                        )}
                      </FintechTBody>
                    </FintechTable>
                  </BentoCard>
                </div>

                <BentoCard>
                  <BentoHeader icon={<FintechIcon.Layers />} title="By Category" subtitle="Gross line revenue across categories" />
                  <FintechTable>
                    <FintechTHead>
                      <FintechTR className="hover:bg-transparent">
                        <FintechTH>Category</FintechTH>
                        <FintechTH className="text-right">Units Sold</FintechTH>
                        <FintechTH className="text-right">Line Revenue</FintechTH>
                      </FintechTR>
                    </FintechTHead>
                    <FintechTBody>
                      {daily.data.byCategory.map((c) => (
                        <FintechTR key={c.categoryName}>
                          <FintechTD className="font-medium text-[#F1F5F9]">{c.categoryName}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{c.itemsSold}</FintechTD>
                          <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">{formatPeso(c.grossLineRevenue)}</FintechTD>
                        </FintechTR>
                      ))}
                      {daily.data.byCategory.length === 0 && (
                        <FintechTR className="hover:bg-transparent">
                          <FintechTD colSpan={3} className="py-8 text-center text-[#94A3B8]">No items sold on this date.</FintechTD>
                        </FintechTR>
                      )}
                    </FintechTBody>
                  </FintechTable>
                </BentoCard>
              </>
            )}
          </div>
        )}

        {/* ────────── Inventory Report (FR-27) ────────── */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <BentoCard className="p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="inv-from" className="text-[#CBD5E1]">Movements from</Label>
                  <FintechInput id="inv-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 w-44 [color-scheme:dark]" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inv-to" className="text-[#CBD5E1]">To</Label>
                  <FintechInput id="inv-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-44 [color-scheme:dark]" />
                </div>
              </div>
            </BentoCard>

            {inventory.isLoading && <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading inventory report…</BentoCard>}
            {inventory.isError && <BentoCard tone="error" className="p-4 text-sm text-[#FCA5A5]">{errorMessage(inventory.error)}</BentoCard>}
            {inventory.data && (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <BentoMetric
                    label="Active Products / Units"
                    value={inventory.data.summary.totalProducts}
                    hint={`${inventory.data.summary.totalUnits} total units`}
                    tone="accent"
                  />
                  <BentoCard className="px-3.5 py-3">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">Low &amp; Out of Stock</p>
                    <div className="mt-1.5 space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Low</span>
                        <strong className="tabular-nums text-[#F59E0B]">{inventory.data.summary.lowStockCount}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#94A3B8]">Out</span>
                        <strong className="tabular-nums text-[#EF4444]">{inventory.data.summary.outOfStockCount}</strong>
                      </div>
                    </div>
                  </BentoCard>
                  <BentoMetric label="Stock Cost Value" value={formatPeso(inventory.data.summary.totalCostValue)} />
                  <BentoMetric label="Stock Retail Value" value={formatPeso(inventory.data.summary.totalRetailValue)} tone="success" />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <BentoCard>
                    <BentoHeader icon={<FintechIcon.Alert />} title="Low & Out-of-Stock Items" subtitle="Products needing replenishment" />
                    <FintechTable>
                      <FintechTHead>
                        <FintechTR className="hover:bg-transparent">
                          <FintechTH>Product</FintechTH>
                          <FintechTH>Category</FintechTH>
                          <FintechTH className="text-right">Stock</FintechTH>
                          <FintechTH className="text-right">Reorder</FintechTH>
                          <FintechTH>Status</FintechTH>
                        </FintechTR>
                      </FintechTHead>
                      <FintechTBody>
                        {inventory.data.lowAndOutItems.map((i) => (
                          <FintechTR key={i.id}>
                            <FintechTD className="font-medium text-[#F1F5F9]">{i.name}</FintechTD>
                            <FintechTD className="text-xs text-[#94A3B8]">{i.categoryName}</FintechTD>
                            <FintechTD className="text-right font-semibold tabular-nums">{i.stockQty}</FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#94A3B8]">{i.reorderLevel}</FintechTD>
                            <FintechTD><FintechStockBadge status={i.status} /></FintechTD>
                          </FintechTR>
                        ))}
                        {inventory.data.lowAndOutItems.length === 0 && (
                          <FintechTR className="hover:bg-transparent">
                            <FintechTD colSpan={5} className="py-8 text-center text-[#94A3B8]">All active products are in stock.</FintechTD>
                          </FintechTR>
                        )}
                      </FintechTBody>
                    </FintechTable>
                  </BentoCard>

                  <BentoCard>
                    <BentoHeader
                      icon={<FintechIcon.History />}
                      title={`Movements (${inventory.data.from} to ${inventory.data.to})`}
                      subtitle="Net unit flow by movement type"
                    />
                    <FintechTable>
                      <FintechTHead>
                        <FintechTR className="hover:bg-transparent">
                          <FintechTH>Type</FintechTH>
                          <FintechTH className="text-right">Movements</FintechTH>
                          <FintechTH className="text-right">Net Qty</FintechTH>
                        </FintechTR>
                      </FintechTHead>
                      <FintechTBody>
                        {inventory.data.movementsSummary.map((m) => (
                          <FintechTR key={m.type}>
                            <FintechTD className="font-medium text-[#F1F5F9]">{MOVEMENT_LABEL[m.type as MovementType] ?? m.type}</FintechTD>
                            <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{m.movementCount}</FintechTD>
                            <FintechTD className={cn('text-right font-semibold tabular-nums', m.netQuantity < 0 ? 'text-[#EF4444]' : 'text-[#22C55E]')}>
                              {m.netQuantity > 0 ? `+${m.netQuantity}` : m.netQuantity}
                            </FintechTD>
                          </FintechTR>
                        ))}
                      </FintechTBody>
                    </FintechTable>
                  </BentoCard>
                </div>

                <BentoCard>
                  <BentoHeader icon={<FintechIcon.Box />} title="Full Stock Valuation" subtitle="Unit cost, selling price, and total inventory value" />
                  <FintechTable>
                    <FintechTHead>
                      <FintechTR className="hover:bg-transparent">
                        <FintechTH>Product</FintechTH>
                        <FintechTH>Category</FintechTH>
                        <FintechTH className="text-right">Qty</FintechTH>
                        <FintechTH className="text-right">Cost</FintechTH>
                        <FintechTH className="text-right">Price</FintechTH>
                        <FintechTH className="text-right">Cost Value</FintechTH>
                        <FintechTH className="text-right">Retail Value</FintechTH>
                      </FintechTR>
                    </FintechTHead>
                    <FintechTBody>
                      {inventory.data.items.map((i) => (
                        <FintechTR key={i.id}>
                          <FintechTD className="font-medium text-[#F1F5F9]">{i.name}</FintechTD>
                          <FintechTD className="text-xs text-[#94A3B8]">{i.categoryName}</FintechTD>
                          <FintechTD className="text-right tabular-nums">{i.stockQty}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#94A3B8]">{formatPeso(i.costPrice)}</FintechTD>
                          <FintechTD className="text-right tabular-nums">{formatPeso(i.sellingPrice)}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{formatPeso(i.stockCostValue)}</FintechTD>
                          <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">{formatPeso(i.stockRetailValue)}</FintechTD>
                        </FintechTR>
                      ))}
                      {inventory.data.items.length === 0 && (
                        <FintechTR className="hover:bg-transparent">
                          <FintechTD colSpan={7} className="py-8 text-center text-[#94A3B8]">No active products.</FintechTD>
                        </FintechTR>
                      )}
                    </FintechTBody>
                  </FintechTable>
                </BentoCard>
              </>
            )}
          </div>
        )}

        {/* ────────── Top & Slow Products (FR-28) ────────── */}
        {activeTab === 'top' && isAdmin && (
          <div className="space-y-4">
            <BentoCard className="p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="top-from" className="text-[#CBD5E1]">From</Label>
                  <FintechInput id="top-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 w-44 [color-scheme:dark]" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="top-to" className="text-[#CBD5E1]">To</Label>
                  <FintechInput id="top-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 w-44 [color-scheme:dark]" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="top-limit" className="text-[#CBD5E1]">Show top</Label>
                  <FintechSelect id="top-limit" value={String(limit)} onChange={(e) => setLimit(Number(e.target.value))} className="h-10 w-28">
                    {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                  </FintechSelect>
                </div>
              </div>
            </BentoCard>

            {top.isLoading && <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading products report…</BentoCard>}
            {top.isError && <BentoCard tone="error" className="p-4 text-sm text-[#FCA5A5]">{errorMessage(top.error)}</BentoCard>}
            {top.data && (
              <div className="grid gap-4 lg:grid-cols-2">
                <BentoCard>
                  <BentoHeader
                    icon={<FintechIcon.TrendingUp />}
                    title="Top-Selling Products"
                    subtitle="Highest units sold in range"
                    action={<FintechBadge tone="success">Top {limit}</FintechBadge>}
                  />
                  <FintechTable>
                    <FintechTHead>
                      <FintechTR className="hover:bg-transparent">
                        <FintechTH>Product</FintechTH>
                        <FintechTH>Category</FintechTH>
                        <FintechTH className="text-right">Sold</FintechTH>
                        <FintechTH className="text-right">Revenue</FintechTH>
                        <FintechTH className="text-right">Stock</FintechTH>
                      </FintechTR>
                    </FintechTHead>
                    <FintechTBody>
                      {top.data.topSelling.map((r) => (
                        <FintechTR key={r.productId}>
                          <FintechTD className="font-medium text-[#F1F5F9]">{r.name}</FintechTD>
                          <FintechTD className="text-xs text-[#94A3B8]">{r.categoryName}</FintechTD>
                          <FintechTD className="text-right font-semibold tabular-nums text-[#22C55E]">{r.unitsSold}</FintechTD>
                          <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">{formatPeso(r.grossRevenue)}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{r.currentStock}</FintechTD>
                        </FintechTR>
                      ))}
                      {top.data.topSelling.length === 0 && (
                        <FintechTR className="hover:bg-transparent">
                          <FintechTD colSpan={5} className="py-8 text-center text-[#94A3B8]">No completed sales in this period.</FintechTD>
                        </FintechTR>
                      )}
                    </FintechTBody>
                  </FintechTable>
                </BentoCard>

                <BentoCard>
                  <BentoHeader
                    icon={<FintechIcon.Alert />}
                    title="Slow-Moving Products"
                    subtitle="Lowest units sold in range"
                    action={<FintechBadge tone="warning">Bottom {limit}</FintechBadge>}
                  />
                  <FintechTable>
                    <FintechTHead>
                      <FintechTR className="hover:bg-transparent">
                        <FintechTH>Product</FintechTH>
                        <FintechTH>Category</FintechTH>
                        <FintechTH className="text-right">Sold</FintechTH>
                        <FintechTH className="text-right">Revenue</FintechTH>
                        <FintechTH className="text-right">Stock</FintechTH>
                      </FintechTR>
                    </FintechTHead>
                    <FintechTBody>
                      {top.data.slowMoving.map((r) => (
                        <FintechTR key={r.productId}>
                          <FintechTD className="font-medium text-[#F1F5F9]">{r.name}</FintechTD>
                          <FintechTD className="text-xs text-[#94A3B8]">{r.categoryName}</FintechTD>
                          <FintechTD className="text-right font-semibold tabular-nums text-[#F59E0B]">{r.unitsSold}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{formatPeso(r.grossRevenue)}</FintechTD>
                          <FintechTD className="text-right tabular-nums text-[#94A3B8]">{r.currentStock}</FintechTD>
                        </FintechTR>
                      ))}
                      {top.data.slowMoving.length === 0 && (
                        <FintechTR className="hover:bg-transparent">
                          <FintechTD colSpan={5} className="py-8 text-center text-[#94A3B8]">No active products.</FintechTD>
                        </FintechTR>
                      )}
                    </FintechTBody>
                  </FintechTable>
                </BentoCard>
              </div>
            )}
          </div>
        )}
      </FintechCanvas>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Reports</h1>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => void onExport('csv')}>Export CSV</Button>
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => void onExport('pdf')}>Export PDF</Button>
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap gap-2 border-b pb-2">
          <Button size="sm" variant={activeTab === 'daily' ? 'default' : 'outline'} onClick={() => setTab('daily')}>Daily Sales</Button>
          <Button size="sm" variant={activeTab === 'inventory' ? 'default' : 'outline'} onClick={() => setTab('inventory')}>Inventory Report</Button>
          <Button size="sm" variant={activeTab === 'top' ? 'default' : 'outline'} onClick={() => setTab('top')}>Top &amp; Slow Products</Button>
        </div>
      )}

      {exportErr && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{exportErr}</p>}

      {/* ────────── Daily Sales (FR-26) ────────── */}
      {activeTab === 'daily' && isAdmin && (
        <div className="space-y-4">
          <div className="flex items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="rep-date">Business date (Manila)</Label>
              <Input id="rep-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
            </div>
          </div>

          {daily.isLoading && <p className="text-sm text-muted-foreground">Loading daily sales…</p>}
          {daily.isError && <p className="text-sm text-destructive">{errorMessage(daily.error)}</p>}
          {daily.data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Net Sales (incl. VAT)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{formatPeso(daily.data.summary.netSales)}</p><p className="text-xs text-muted-foreground">{daily.data.summary.completedCount} completed sales</p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Discounts &amp; VAT</CardTitle></CardHeader><CardContent className="text-sm"><p>Discounts: <strong>{formatPeso(daily.data.summary.totalDiscounts)}</strong></p><p>VAT: <strong>{formatPeso(daily.data.summary.totalVat)}</strong></p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Cashless Share (OBJ-06)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{daily.data.summary.cashlessSharePercent}%</p><p className="text-xs text-muted-foreground">{formatPeso(daily.data.summary.cashlessTotal)} cashless</p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Est. Gross Profit</CardTitle></CardHeader><CardContent className="text-sm"><p className="text-lg font-bold">{formatPeso(daily.data.summary.estimatedGrossProfit)}</p><p className="text-xs text-muted-foreground">Avg checkout: {daily.data.summary.avgCheckoutSeconds}s</p></CardContent></Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle className="text-base">By Payment Method</CardTitle></CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <THead><TR><TH>Method</TH><TH className="text-right">Count</TH><TH className="text-right">Total</TH><TH className="text-right">Share</TH></TR></THead>
                      <TBody>
                        {daily.data.byPaymentMethod.map((m) => (
                          <TR key={m.method}><TD>{m.method}</TD><TD className="text-right">{m.count}</TD><TD className="text-right">{formatPeso(m.total)}</TD><TD className="text-right">{m.sharePercent}%</TD></TR>
                        ))}
                      </TBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle className="text-base">By Cashier</CardTitle></CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <THead><TR><TH>Cashier</TH><TH className="text-right">Sales</TH><TH className="text-right">Discounts</TH><TH className="text-right">Total</TH></TR></THead>
                      <TBody>
                        {daily.data.byCashier.map((c) => (
                          <TR key={c.cashierId}><TD>{c.cashierName}</TD><TD className="text-right">{c.salesCount}</TD><TD className="text-right">{formatPeso(c.discounts)}</TD><TD className="text-right">{formatPeso(c.totalSales)}</TD></TR>
                        ))}
                        {daily.data.byCashier.length === 0 && <TR><TD colSpan={4} className="text-muted-foreground">No sales on this date.</TD></TR>}
                      </TBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader><CardTitle className="text-base">By Category</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <THead><TR><TH>Category</TH><TH className="text-right">Units Sold</TH><TH className="text-right">Line Revenue</TH></TR></THead>
                    <TBody>
                      {daily.data.byCategory.map((c) => (
                        <TR key={c.categoryName}><TD>{c.categoryName}</TD><TD className="text-right">{c.itemsSold}</TD><TD className="text-right">{formatPeso(c.grossLineRevenue)}</TD></TR>
                      ))}
                      {daily.data.byCategory.length === 0 && <TR><TD colSpan={3} className="text-muted-foreground">No items sold on this date.</TD></TR>}
                    </TBody>
                  </Table>
                </CardContent>
              </Card>

              <p className="text-xs text-muted-foreground">
                Approved voids today: {daily.data.summary.voidedCount} ({formatPeso(daily.data.summary.voidedTotal)}) · Approved refunds today: {daily.data.summary.refundedCount} ({formatPeso(daily.data.summary.refundedTotal)})
              </p>
            </>
          )}
        </div>
      )}

      {/* ────────── Inventory Report (FR-27) ────────── */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1"><Label htmlFor="inv-from">Movements from</Label><Input id="inv-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-44" /></div>
            <div className="space-y-1"><Label htmlFor="inv-to">To</Label><Input id="inv-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-44" /></div>
          </div>

          {inventory.isLoading && <p className="text-sm text-muted-foreground">Loading inventory report…</p>}
          {inventory.isError && <p className="text-sm text-destructive">{errorMessage(inventory.error)}</p>}
          {inventory.data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Active Products / Units</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{inventory.data.summary.totalProducts}</p><p className="text-xs text-muted-foreground">{inventory.data.summary.totalUnits} total units</p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Low &amp; Out of Stock</CardTitle></CardHeader><CardContent className="text-sm"><p>Low: <strong className="text-orange-700">{inventory.data.summary.lowStockCount}</strong></p><p>Out: <strong className="text-red-700">{inventory.data.summary.outOfStockCount}</strong></p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Stock Cost Value</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{formatPeso(inventory.data.summary.totalCostValue)}</p></CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Stock Retail Value</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{formatPeso(inventory.data.summary.totalRetailValue)}</p></CardContent></Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle className="text-base">Low &amp; Out-of-Stock Items</CardTitle></CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <THead><TR><TH>Product</TH><TH>Category</TH><TH className="text-right">Stock</TH><TH className="text-right">Reorder</TH><TH>Status</TH></TR></THead>
                      <TBody>
                        {inventory.data.lowAndOutItems.map((i) => (
                          <TR key={i.id}><TD className="font-medium">{i.name}</TD><TD>{i.categoryName}</TD><TD className="text-right">{i.stockQty}</TD><TD className="text-right">{i.reorderLevel}</TD><TD><StockBadge status={i.status} /></TD></TR>
                        ))}
                        {inventory.data.lowAndOutItems.length === 0 && <TR><TD colSpan={5} className="text-muted-foreground">All active products are in stock.</TD></TR>}
                      </TBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle className="text-base">Movements ({inventory.data.from} to {inventory.data.to})</CardTitle></CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <THead><TR><TH>Type</TH><TH className="text-right">Movements</TH><TH className="text-right">Net Qty</TH></TR></THead>
                      <TBody>
                        {inventory.data.movementsSummary.map((m) => (
                          <TR key={m.type}><TD>{MOVEMENT_LABEL[m.type as MovementType] ?? m.type}</TD><TD className="text-right">{m.movementCount}</TD><TD className="text-right">{m.netQuantity > 0 ? `+${m.netQuantity}` : m.netQuantity}</TD></TR>
                        ))}
                      </TBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader><CardTitle className="text-base">Full Stock Valuation</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <THead><TR><TH>Product</TH><TH>Category</TH><TH className="text-right">Qty</TH><TH className="text-right">Cost</TH><TH className="text-right">Price</TH><TH className="text-right">Cost Value</TH><TH className="text-right">Retail Value</TH></TR></THead>
                    <TBody>
                      {inventory.data.items.map((i) => (
                        <TR key={i.id}>
                          <TD className="font-medium">{i.name}</TD><TD>{i.categoryName}</TD>
                          <TD className="text-right">{i.stockQty}</TD><TD className="text-right">{formatPeso(i.costPrice)}</TD>
                          <TD className="text-right">{formatPeso(i.sellingPrice)}</TD><TD className="text-right">{formatPeso(i.stockCostValue)}</TD>
                          <TD className="text-right">{formatPeso(i.stockRetailValue)}</TD>
                        </TR>
                      ))}
                      {inventory.data.items.length === 0 && <TR><TD colSpan={7} className="text-muted-foreground">No active products.</TD></TR>}
                    </TBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* ────────── Top & Slow Products (FR-28) ────────── */}
      {activeTab === 'top' && isAdmin && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1"><Label htmlFor="top-from">From</Label><Input id="top-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-44" /></div>
            <div className="space-y-1"><Label htmlFor="top-to">To</Label><Input id="top-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-44" /></div>
            <div className="space-y-1">
              <Label htmlFor="top-limit">Show top</Label>
              <Select id="top-limit" value={String(limit)} onChange={(e) => setLimit(Number(e.target.value))} className="w-28">
                {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </div>
          </div>

          {top.isLoading && <p className="text-sm text-muted-foreground">Loading products report…</p>}
          {top.isError && <p className="text-sm text-destructive">{errorMessage(top.error)}</p>}
          {top.data && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle className="text-base">Top-Selling Products</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <THead><TR><TH>Product</TH><TH>Category</TH><TH className="text-right">Sold</TH><TH className="text-right">Revenue</TH><TH className="text-right">Stock</TH></TR></THead>
                    <TBody>
                      {top.data.topSelling.map((r) => (
                        <TR key={r.productId}><TD className="font-medium">{r.name}</TD><TD>{r.categoryName}</TD><TD className="text-right">{r.unitsSold}</TD><TD className="text-right">{formatPeso(r.grossRevenue)}</TD><TD className="text-right">{r.currentStock}</TD></TR>
                      ))}
                      {top.data.topSelling.length === 0 && <TR><TD colSpan={5} className="text-muted-foreground">No completed sales in this period.</TD></TR>}
                    </TBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-base">Slow-Moving Products</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <THead><TR><TH>Product</TH><TH>Category</TH><TH className="text-right">Sold</TH><TH className="text-right">Revenue</TH><TH className="text-right">Stock</TH></TR></THead>
                    <TBody>
                      {top.data.slowMoving.map((r) => (
                        <TR key={r.productId}><TD className="font-medium">{r.name}</TD><TD>{r.categoryName}</TD><TD className="text-right">{r.unitsSold}</TD><TD className="text-right">{formatPeso(r.grossRevenue)}</TD><TD className="text-right">{r.currentStock}</TD></TR>
                      ))}
                      {top.data.slowMoving.length === 0 && <TR><TD colSpan={5} className="text-muted-foreground">No active products.</TD></TR>}
                    </TBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
