'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechIcon,
  FintechInput,
  FintechSelect,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { ProductPicker } from '@/components/product-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { MOVEMENT_LABEL, MovementType, REASON_LABEL, useMovements } from '@/hooks/use-inventory';
import type { Product } from '@/hooks/use-products';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function MovementsPage() {
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [type, setType] = useState<MovementType | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useMovements({
    productId: product?.id, type: type || undefined, from: from || undefined, to: to || undefined, page,
  });

  if (user && user.role === 'CASHIER') return <p className="text-sm">You do not have access to this page.</p>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  if (isAdmin || isInventory) {
    return (
      <FintechCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Stock Movement History</h1>
              {data && (
                <FintechBadge tone="accent" className="tabular-nums">
                  {data.total} movement{data.total === 1 ? '' : 's'}
                </FintechBadge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Inspect deliveries, sales deductions, voids, refunds, and manual stock adjustments.
            </p>
          </div>
        </div>

        {/* Filters Bento Card */}
        <BentoCard className="p-5">
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label className="text-[#CBD5E1]">Product</Label>
              {product ? (
                <div className="flex h-11 items-center justify-between rounded-xl border border-[#38BDF8]/40 bg-[#1B2633] px-3 text-sm text-[#F1F5F9]">
                  <span className="truncate font-medium">{product.name}</span>
                  <FintechButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => { setProduct(null); setPage(1); }}
                  >
                    Clear
                  </FintechButton>
                </div>
              ) : (
                <ProductPicker
                  variant="fintech"
                  placeholder="All products (type to filter)"
                  onPick={(p) => { setProduct(p); setPage(1); }}
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mv-type" className="text-[#CBD5E1]">Type</Label>
              <FintechSelect id="mv-type" value={type} onChange={(e) => reset(setType)(e.target.value as MovementType | '')}>
                <option value="">All types</option>
                {(Object.keys(MOVEMENT_LABEL) as MovementType[]).map((t) => (
                  <option key={t} value={t}>{MOVEMENT_LABEL[t]}</option>
                ))}
              </FintechSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mv-from" className="text-[#CBD5E1]">From</Label>
              <FintechInput
                id="mv-from"
                type="date"
                value={from}
                onChange={(e) => reset(setFrom)(e.target.value)}
                className="[color-scheme:dark]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mv-to" className="text-[#CBD5E1]">To</Label>
              <FintechInput
                id="mv-to"
                type="date"
                value={to}
                onChange={(e) => reset(setTo)(e.target.value)}
                className="[color-scheme:dark]"
              />
            </div>
          </div>
        </BentoCard>

        {/* Movement History Table Bento Card */}
        <BentoCard>
          <BentoHeader
            icon={<FintechIcon.History />}
            title="Movement Ledger"
            subtitle="Chronological stock changes with balance after each event"
            action={
              data && (
                <span className="text-xs tabular-nums text-[#94A3B8]">
                  Page {page} of {totalPages}
                </span>
              )
            }
          />
          <div>
            {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
            {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(error)}</p>}
            {data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Date</FintechTH>
                    <FintechTH>Product</FintechTH>
                    <FintechTH>Type</FintechTH>
                    <FintechTH className="text-right">Qty</FintechTH>
                    <FintechTH className="text-right">Balance</FintechTH>
                    <FintechTH>Reference</FintechTH>
                    <FintechTH>User</FintechTH>
                    <FintechTH>Reason / note</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {data.items.map((m) => (
                    <FintechTR key={m.id}>
                      <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">{new Date(m.createdAt).toLocaleString()}</FintechTD>
                      <FintechTD className="font-medium text-[#F1F5F9]">{m.product.name}</FintechTD>
                      <FintechTD>
                        <FintechBadge tone={m.type === 'STOCK_IN' ? 'success' : m.type === 'ADJUSTMENT' ? 'warning' : 'accent'}>
                          {MOVEMENT_LABEL[m.type]}
                        </FintechBadge>
                      </FintechTD>
                      <FintechTD className={cn('text-right font-semibold tabular-nums', m.quantity < 0 ? 'text-[#EF4444]' : 'text-[#22C55E]')}>
                        {m.quantity > 0 ? '+' : ''}{m.quantity}
                      </FintechTD>
                      <FintechTD className="text-right tabular-nums text-[#F1F5F9]">{m.balanceAfter}</FintechTD>
                      <FintechTD className="font-mono text-xs text-[#38BDF8]">{m.referenceNo}</FintechTD>
                      <FintechTD className="text-xs text-[#CBD5E1]">{m.user.fullName}</FintechTD>
                      <FintechTD className="text-xs text-[#94A3B8]">
                        {[m.reason && REASON_LABEL[m.reason], m.note].filter(Boolean).join(' — ') || '—'}
                      </FintechTD>
                    </FintechTR>
                  ))}
                  {data.items.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={8} className="py-10 text-center text-[#94A3B8]">No movements found.</FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
              <span className="tabular-nums">{data.total} movement(s)</span>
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

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Stock Movement History</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label>Product</Label>
          {product ? (
            <div className="flex items-center justify-between rounded-md border p-2 text-sm">
              <span className="truncate">{product.name}</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setProduct(null); setPage(1); }}>Clear</Button>
            </div>
          ) : (
            <ProductPicker placeholder="All products (type to filter)" onPick={(p) => { setProduct(p); setPage(1); }} />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mv-type">Type</Label>
          <Select id="mv-type" value={type} onChange={(e) => reset(setType)(e.target.value as MovementType | '')}>
            <option value="">All types</option>
            {(Object.keys(MOVEMENT_LABEL) as MovementType[]).map((t) => <option key={t} value={t}>{MOVEMENT_LABEL[t]}</option>)}
          </Select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="mv-from">From</Label><Input id="mv-from" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="mv-to">To</Label><Input id="mv-to" type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} /></div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Date</TH><TH>Product</TH><TH>Type</TH><TH className="text-right">Qty</TH><TH className="text-right">Balance</TH><TH>Reference</TH><TH>User</TH><TH>Reason / note</TH></TR></THead>
              <TBody>
                {data.items.map((m) => (
                  <TR key={m.id}>
                    <TD className="whitespace-nowrap">{new Date(m.createdAt).toLocaleString()}</TD>
                    <TD className="font-medium">{m.product.name}</TD>
                    <TD><Badge tone={m.type === 'STOCK_IN' ? 'green' : m.type === 'ADJUSTMENT' ? 'orange' : 'blue'}>{MOVEMENT_LABEL[m.type]}</Badge></TD>
                    <TD className={cn('text-right font-medium', m.quantity < 0 ? 'text-red-700' : 'text-green-700')}>{m.quantity > 0 ? '+' : ''}{m.quantity}</TD>
                    <TD className="text-right">{m.balanceAfter}</TD>
                    <TD>{m.referenceNo}</TD>
                    <TD>{m.user.fullName}</TD>
                    <TD className="text-xs text-muted-foreground">{[m.reason && REASON_LABEL[m.reason], m.note].filter(Boolean).join(' — ')}</TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={8} className="text-muted-foreground">No movements found.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {data && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{data.total} movement(s)</span>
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
