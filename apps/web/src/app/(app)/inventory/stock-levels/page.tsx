'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechInput,
  FintechSelect,
  FintechStockBadge,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { StockBadge } from '@/components/stock-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useCategories } from '@/hooks/use-catalog';
import { LEVELS_PAGE, StockStatus, useStockLevels } from '@/hooks/use-inventory';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function StockLevelsPage() {
  const { user } = useAuth();
  const categories = useCategories();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<StockStatus | ''>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError, error } = useStockLevels({
    search: search || undefined, categoryId: categoryId ? Number(categoryId) : undefined, status: status || undefined, page,
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / LEVELS_PAGE)) : 1;
  const s = data?.summary;
  const isCashier = user?.role === 'CASHIER';
  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  if (isCashier) {
    const summaryTiles: {
      value: StockStatus | '';
      label: string;
      count: number | undefined;
      hint: string;
      dotColor: string;
      valueColor: string;
      activeRing: string;
    }[] = [
      {
        value: '',
        label: 'All active products',
        count: s ? s.inStock + s.lowStock + s.outOfStock : undefined,
        hint: 'Total active catalog',
        dotColor: 'bg-[#38BDF8]',
        valueColor: 'text-[#F1F5F9]',
        activeRing: 'border-[#38BDF8] bg-[#1B2633]',
      },
      {
        value: 'IN_STOCK',
        label: 'In Stock',
        count: s?.inStock,
        hint: 'Above reorder level',
        dotColor: 'bg-[#22C55E]',
        valueColor: 'text-[#22C55E]',
        activeRing: 'border-[#22C55E] bg-[#1B2633]',
      },
      {
        value: 'LOW_STOCK',
        label: 'Low Stock',
        count: s?.lowStock,
        hint: 'At or below reorder',
        dotColor: 'bg-[#F59E0B]',
        valueColor: 'text-[#F59E0B]',
        activeRing: 'border-[#F59E0B] bg-[#1B2633]',
      },
      {
        value: 'OUT_OF_STOCK',
        label: 'Out of Stock',
        count: s?.outOfStock,
        hint: 'Unavailable for sale',
        dotColor: 'bg-[#EF4444]',
        valueColor: 'text-[#EF4444]',
        activeRing: 'border-[#EF4444] bg-[#1B2633]',
      },
    ];

    return (
      <CashierCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Stock Levels</h1>
              {s && (
                <FintechBadge tone={s.outOfStock > 0 ? 'error' : s.lowStock > 0 ? 'warning' : 'success'} className="tabular-nums">
                  {s.lowStock} low · {s.outOfStock} out
                </FintechBadge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Monitor real-time shelf availability, low-stock thresholds, and out-of-stock alerts.
            </p>
          </div>
          <Link href="/pos" className={fintechBtnClass('primary', 'sm', 'gap-2')}>
            <span>POS Sale</span>
            <PosIcon.ArrowRight />
          </Link>
        </div>

        {/* Stock Summary Interactive Bento Row */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {summaryTiles.map((tile) => {
            const active = status === tile.value;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => { setStatus(tile.value); setPage(1); }}
                className={cn(
                  'rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]',
                  active
                    ? tile.activeRing
                    : 'border-[#273442] bg-[#151D27] hover:border-[#38BDF8]/45 hover:bg-[#1B2633]/80',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    {tile.label}
                  </span>
                  <span className={cn('h-2 w-2 rounded-full', tile.dotColor)} aria-hidden="true" />
                </div>
                <div className={cn('mt-2 text-2xl font-bold tabular-nums', tile.valueColor)}>
                  {tile.count ?? '—'}
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">{tile.hint}</p>
              </button>
            );
          })}
        </div>

        {/* Search, Filter & Inventory Table Bento Card */}
        <BentoCard>
          <BentoHeader
            icon={<PosIcon.Box />}
            title="Product Inventory"
            subtitle="Read-only stock monitor for counter inquiries"
            action={
              data && (
                <span className="text-xs tabular-nums text-[#94A3B8]">
                  {data.total} product(s)
                </span>
              )
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#273442] px-5 py-3.5">
            <div className="relative w-full sm:max-w-sm">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                <PosIcon.Search />
              </span>
              <FintechInput
                className="h-10 pl-10 pr-14 text-sm"
                placeholder="Search name, barcode, SKU, brand…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search stock levels"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-0.5 text-xs font-medium text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]"
                >
                  Clear
                </button>
              )}
            </div>

            <FintechSelect
              className="h-10 w-full sm:max-w-[13rem]"
              value={categoryId}
              onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </FintechSelect>
          </div>

          <div>
            {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
            {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(error)}</p>}
            {data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Product</FintechTH>
                    <FintechTH>Barcode / SKU</FintechTH>
                    <FintechTH>Category</FintechTH>
                    <FintechTH className="text-right">In stock</FintechTH>
                    <FintechTH className="text-right">Reorder level</FintechTH>
                    <FintechTH>Status</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {data.items.map((p) => (
                    <FintechTR key={p.id}>
                      <FintechTD>
                        <div className="font-medium text-[#F1F5F9]">{p.name}</div>
                        <div className="text-xs text-[#94A3B8]">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                      </FintechTD>
                      <FintechTD className="font-mono text-xs text-[#94A3B8]">{p.barcode ?? p.sku ?? '—'}</FintechTD>
                      <FintechTD>
                        <FintechBadge tone="neutral">{p.category.name}</FintechBadge>
                      </FintechTD>
                      <FintechTD
                        className={cn(
                          'text-right font-semibold tabular-nums',
                          p.status === 'OUT_OF_STOCK'
                            ? 'text-[#EF4444]'
                            : p.status === 'LOW_STOCK'
                              ? 'text-[#F59E0B]'
                              : 'text-[#F1F5F9]',
                        )}
                      >
                        {p.stockQty} {p.unit}
                      </FintechTD>
                      <FintechTD className="text-right tabular-nums text-[#94A3B8]">{p.reorderLevel}</FintechTD>
                      <FintechTD><FintechStockBadge status={p.status} /></FintechTD>
                    </FintechTR>
                  ))}
                  {data.items.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">
                        No products match.
                      </FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
              <span className="tabular-nums">{data.total} product(s)</span>
              <div className="flex items-center gap-2">
                <FintechButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </FintechButton>
                <span className="px-1 tabular-nums">Page {page} of {totalPages}</span>
                <FintechButton size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                  Next
                </FintechButton>
              </div>
            </div>
          )}
        </BentoCard>
      </CashierCanvas>
    );
  }

  if (isAdmin || isInventory) {
    const adminChip = (value: StockStatus | '', label: string, count: number | undefined, accent: string, valueTone: string) => (
      <button
        type="button"
        onClick={() => { setStatus(value); setPage(1); }}
        className={cn(
          'min-w-[9.5rem] rounded-xl border px-4 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]',
          status === value ? accent : 'border-[#273442] bg-[#151D27] hover:bg-[#1B2633]',
        )}
      >
        <div className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">{label}</div>
        <div className={cn('mt-1 text-xl font-bold tabular-nums', valueTone)}>{count ?? '—'}</div>
      </button>
    );

    return (
      <FintechCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Stock Levels</h1>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Inventory stock quantities, reorder thresholds, and category filters.
            </p>
          </div>
          {data && (
            <FintechBadge tone="accent" className="tabular-nums">
              {data.total} product(s)
            </FintechBadge>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {adminChip('', 'All active products', s ? s.inStock + s.lowStock + s.outOfStock : undefined, 'border-[#38BDF8] bg-[#1B2633]', 'text-[#F1F5F9]')}
          {adminChip('IN_STOCK', 'In Stock', s?.inStock, 'border-[#22C55E] bg-[#1B2633]', 'text-[#22C55E]')}
          {adminChip('LOW_STOCK', 'Low Stock', s?.lowStock, 'border-[#F59E0B] bg-[#1B2633]', 'text-[#F59E0B]')}
          {adminChip('OUT_OF_STOCK', 'Out of Stock', s?.outOfStock, 'border-[#EF4444] bg-[#1B2633]', 'text-[#EF4444]')}
        </div>

        <BentoCard>
          <div className="flex flex-wrap items-center gap-3 border-b border-[#273442] px-5 py-3.5">
            <div className="relative w-full sm:max-w-xs">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                <PosIcon.Search />
              </span>
              <FintechInput
                className="h-10 pl-10 pr-14 text-sm"
                placeholder="Search name, barcode, SKU, brand…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-0.5 text-xs font-medium text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]"
                >
                  Clear
                </button>
              )}
            </div>
            <FintechSelect
              className="h-10 w-full sm:max-w-[13rem]"
              value={categoryId}
              onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            >
              <option value="">All categories</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </FintechSelect>
          </div>

          <div>
            {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
            {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(error)}</p>}
            {data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Product</FintechTH>
                    <FintechTH>Barcode / SKU</FintechTH>
                    <FintechTH>Category</FintechTH>
                    <FintechTH className="text-right">In stock</FintechTH>
                    <FintechTH className="text-right">Reorder level</FintechTH>
                    <FintechTH>Status</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {data.items.map((p) => (
                    <FintechTR key={p.id}>
                      <FintechTD>
                        <div className="font-medium text-[#F1F5F9]">{p.name}</div>
                        <div className="text-xs text-[#94A3B8]">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                      </FintechTD>
                      <FintechTD className="font-mono text-xs text-[#94A3B8]">{p.barcode ?? p.sku ?? '—'}</FintechTD>
                      <FintechTD>
                        <FintechBadge tone="neutral">{p.category.name}</FintechBadge>
                      </FintechTD>
                      <FintechTD
                        className={cn(
                          'text-right font-semibold tabular-nums',
                          p.status === 'OUT_OF_STOCK'
                            ? 'text-[#EF4444]'
                            : p.status === 'LOW_STOCK'
                              ? 'text-[#F59E0B]'
                              : 'text-[#F1F5F9]',
                        )}
                      >
                        {p.stockQty} {p.unit}
                      </FintechTD>
                      <FintechTD className="text-right tabular-nums text-[#94A3B8]">{p.reorderLevel}</FintechTD>
                      <FintechTD><FintechStockBadge status={p.status} /></FintechTD>
                    </FintechTR>
                  ))}
                  {data.items.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">No products match.</FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
              <span className="tabular-nums">{data.total} product(s)</span>
              <div className="flex items-center gap-2">
                <FintechButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</FintechButton>
                <span className="px-1 tabular-nums">Page {page} of {totalPages}</span>
                <FintechButton size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</FintechButton>
              </div>
            </div>
          )}
        </BentoCard>
      </FintechCanvas>
    );
  }

  const chip = (value: StockStatus | '', label: string, count: number | undefined, tone: string) => (
    <button
      type="button"
      onClick={() => { setStatus(value); setPage(1); }}
      className={cn('rounded-lg border px-4 py-2 text-left text-sm', tone, status === value && 'ring-2 ring-ring')}
    >
      <div className="text-xs">{label}</div>
      <div className="text-xl font-semibold">{count ?? '—'}</div>
    </button>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Stock Levels</h1>

      <div className="flex flex-wrap gap-3">
        {chip('', 'All active products', s ? s.inStock + s.lowStock + s.outOfStock : undefined, 'bg-background')}
        {chip('IN_STOCK', 'In Stock', s?.inStock, 'bg-green-50 text-green-900')}
        {chip('LOW_STOCK', 'Low Stock', s?.lowStock, 'bg-orange-50 text-orange-900')}
        {chip('OUT_OF_STOCK', 'Out of Stock', s?.outOfStock, 'bg-red-50 text-red-900')}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input className="max-w-xs" placeholder="Search name, barcode, SKU, brand…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <Select className="max-w-[12rem]" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Product</TH><TH>Barcode / SKU</TH><TH>Category</TH><TH className="text-right">In stock</TH><TH className="text-right">Reorder level</TH><TH>Status</TH></TR></THead>
              <TBody>
                {data.items.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                    </TD>
                    <TD>{p.barcode ?? p.sku ?? '—'}</TD>
                    <TD>{p.category.name}</TD>
                    <TD className="text-right font-medium">{p.stockQty} {p.unit}</TD>
                    <TD className="text-right">{p.reorderLevel}</TD>
                    <TD><StockBadge status={p.status} /></TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No products match.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {data && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{data.total} product(s)</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {totalPages}</span>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
