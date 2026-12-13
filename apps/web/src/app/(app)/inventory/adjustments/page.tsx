'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ProductPicker } from '@/components/product-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AdjustmentReason, AdjustmentResult, REASON_LABEL, useAdjustStock } from '@/hooks/use-inventory';
import type { Product } from '@/hooks/use-products';
import { errorMessage } from '@/lib/api';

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
