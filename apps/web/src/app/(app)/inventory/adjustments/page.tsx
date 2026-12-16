'use client';

import { useState, type FormEvent } from 'react';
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
  LedgerRow,
} from '@/components/pos/bento';
import { ProductPicker } from '@/components/product-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AdjustmentReason, AdjustmentResult, REASON_LABEL, useAdjustStock } from '@/hooks/use-inventory';
import type { Product } from '@/hooks/use-products';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function AdjustmentsPage() {
  const { user } = useAuth();
  const adjust = useAdjustStock();
  const [product, setProduct] = useState<Product | null>(null);
  const [reason, setReason] = useState<AdjustmentReason>('DAMAGED');
  const [mode, setMode] = useState<'remove' | 'counted'>('remove');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdjustmentResult | null>(null);

  if (user && user.role === 'CASHIER') return <p className="text-sm">You do not have access to this page.</p>;

  const isCount = reason === 'COUNT_CORRECTION';
  const effectiveMode = isCount ? mode : 'remove';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    if (!product) return setError('Choose a product');
    const n = Number(qty);
    if (!Number.isInteger(n) || (effectiveMode === 'remove' ? n < 1 : n < 0)) {
      return setError(effectiveMode === 'remove' ? 'Enter how many units to remove (whole number, at least 1)' : 'Enter the counted quantity (whole number, 0 or more)');
    }
    if (note.trim().length < 3) return setError('A note is required');
    try {
      const res = await adjust.mutateAsync({
        productId: product.id, reason, note: note.trim(),
        ...(effectiveMode === 'counted' ? { countedQuantity: n } : { quantityChange: -n }),
      });
      setResult(res);
      setProduct(null); setQty(''); setNote('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  if (isAdmin || isInventory) {
    return (
      <FintechCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Stock Adjustment</h1>
              <FintechBadge tone="accent">Audited Operation</FintechBadge>
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Record damaged, expired, lost, or shelf count corrections with required audit notes.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-12">
          {/* LEFT COLUMN: Product Selection + Adjustment Details */}
          <div className="space-y-4 lg:col-span-7">
            <BentoCard>
              <BentoHeader
                icon={<FintechIcon.Box />}
                title="1. Product Selection"
                subtitle="Search by name, SKU, or scan a barcode"
                action={product ? <FintechBadge tone="success">Selected</FintechBadge> : undefined}
              />
              <div className="p-5">
                {product ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#38BDF8]/35 bg-[#1B2633] px-4 py-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[#F1F5F9]">{product.name}</p>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        Current stock:{' '}
                        <strong className="tabular-nums text-[#38BDF8]">
                          {product.stockQty} {product.unit}
                        </strong>
                        {product.barcode ? ` · ${product.barcode}` : ''}
                      </p>
                    </div>
                    <FintechButton type="button" size="sm" variant="secondary" onClick={() => setProduct(null)}>
                      Change
                    </FintechButton>
                  </div>
                ) : (
                  <ProductPicker
                    variant="fintech"
                    onPick={(p) => { setProduct(p); setResult(null); }}
                    autoFocus
                  />
                )}
              </div>
            </BentoCard>

            <BentoCard>
              <BentoHeader
                icon={<FintechIcon.Sliders />}
                title="2. Adjustment Details"
                subtitle="Choose reason, quantity impact, and audit note"
              />
              <div className="space-y-4 p-5">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-reason" className="text-[#CBD5E1]">Reason</Label>
                  <FintechSelect id="adj-reason" value={reason} onChange={(e) => setReason(e.target.value as AdjustmentReason)}>
                    {(Object.keys(REASON_LABEL) as AdjustmentReason[]).map((r) => (
                      <option key={r} value={r}>{REASON_LABEL[r]}</option>
                    ))}
                  </FintechSelect>
                </div>

                {isCount && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors',
                        mode === 'counted'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#F1F5F9]'
                          : 'border-[#273442] bg-[#1B2633] text-[#94A3B8] hover:text-[#F1F5F9]',
                      )}
                    >
                      <input type="radio" checked={mode === 'counted'} onChange={() => setMode('counted')} className="accent-[#38BDF8]" />
                      <span>I counted the shelf</span>
                    </label>
                    <label
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors',
                        mode === 'remove'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#F1F5F9]'
                          : 'border-[#273442] bg-[#1B2633] text-[#94A3B8] hover:text-[#F1F5F9]',
                      )}
                    >
                      <input type="radio" checked={mode === 'remove'} onChange={() => setMode('remove')} className="accent-[#38BDF8]" />
                      <span>Remove units</span>
                    </label>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="adj-qty" className="text-[#CBD5E1]">
                      {effectiveMode === 'counted' ? 'Counted quantity' : 'Units to remove'}
                    </Label>
                    <FintechInput
                      id="adj-qty"
                      inputMode="numeric"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="adj-note" className="text-[#CBD5E1]">Note (required)</Label>
                    <FintechInput
                      id="adj-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="What happened?"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3.5 py-2.5 text-sm text-[#FCA5A5]">
                    {error}
                  </p>
                )}

                <FintechButton type="submit" size="lg" variant="primary" disabled={adjust.isPending}>
                  {adjust.isPending ? 'Saving…' : 'Save adjustment'}
                </FintechButton>
              </div>
            </BentoCard>
          </div>

          {/* RIGHT COLUMN: Adjustment Result */}
          <div className="lg:col-span-5">
            <BentoCard tone={result ? 'success' : 'default'}>
              <BentoHeader
                icon={<FintechIcon.Receipt />}
                title="3. Adjustment Result"
                subtitle={result ? `Recorded as ${result.referenceNo}` : 'Latest adjustment confirmation'}
                action={result ? <FintechBadge tone="success">Committed</FintechBadge> : undefined}
              />
              <div className="p-5">
                {result ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <BentoMetric
                        label="Reference"
                        value={<span className="font-mono text-base">{result.referenceNo}</span>}
                        tone="accent"
                      />
                      <BentoMetric
                        label="Quantity Change"
                        value={`${result.quantityChange > 0 ? '+' : ''}${result.quantityChange}`}
                        tone={result.quantityChange > 0 ? 'success' : 'error'}
                      />
                    </div>

                    <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-2">
                      <LedgerRow label="Product" value={result.productName} strong />
                      <LedgerRow label="Before Balance" value={result.balanceBefore} muted />
                      <LedgerRow label="After Balance" value={result.balanceAfter} strong valueClassName="text-[#38BDF8]" />
                    </div>

                    {result.quantityChange < 0 && result.balanceAfter <= result.reorderLevel && (
                      <p role="status" className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3.5 py-2.5 text-xs text-[#FDE68A]">
                        This product is now at or below its reorder level ({result.reorderLevel}).
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/40 p-6 text-sm text-[#94A3B8]">
                    <p className="font-medium text-[#F1F5F9]">Awaiting adjustment</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Once submitted, the reference number, quantity change, and before/after stock balances will appear here.
                    </p>
                  </div>
                )}
              </div>
            </BentoCard>
          </div>
        </form>
      </FintechCanvas>
    );
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Stock Adjustment</h1>
      {result && (
        <p role="status" className="rounded-md bg-green-50 p-2 text-sm text-green-800">
          {result.referenceNo}: {result.productName} changed by {result.quantityChange > 0 ? '+' : ''}{result.quantityChange} ({result.balanceBefore} → {result.balanceAfter}).
          {result.quantityChange < 0 && result.balanceAfter <= result.reorderLevel && ' This product is now at or below its reorder level.'}
        </p>
      )}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="space-y-1.5">
            <Label>Product</Label>
            {product ? (
              <div className="flex items-center justify-between rounded-md border p-2 text-sm">
                <span><strong>{product.name}</strong> · current stock {product.stockQty} {product.unit}</span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setProduct(null)}>Change</Button>
              </div>
            ) : (
              <ProductPicker onPick={(p) => { setProduct(p); setResult(null); }} autoFocus />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">Reason</Label>
            <Select id="adj-reason" value={reason} onChange={(e) => setReason(e.target.value as AdjustmentReason)}>
              {(Object.keys(REASON_LABEL) as AdjustmentReason[]).map((r) => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
            </Select>
          </div>
          {isCount && (
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'counted'} onChange={() => setMode('counted')} /> I counted the shelf</label>
              <label className="flex items-center gap-1.5"><input type="radio" checked={mode === 'remove'} onChange={() => setMode('remove')} /> Remove units</label>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="adj-qty">{effectiveMode === 'counted' ? 'Counted quantity' : 'Units to remove'}</Label>
            <Input id="adj-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-note">Note (required)</Label>
            <Input id="adj-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={adjust.isPending}>{adjust.isPending ? 'Saving…' : 'Save adjustment'}</Button>
        </CardContent>
      </Card>
    </form>
  );
}
