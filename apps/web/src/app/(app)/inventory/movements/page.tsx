'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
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
