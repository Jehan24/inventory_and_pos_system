'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ProductPicker } from '@/components/product-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useSuppliers } from '@/hooks/use-catalog';
import { useStockIn } from '@/hooks/use-inventory';
import type { Product } from '@/hooks/use-products';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

interface Line { product: Product; quantity: string; unitCost: string }

export default function StockInPage() {
  const { user } = useAuth();
  const suppliers = useSuppliers();
  const stockIn = useStockIn();
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the browser's local time
  const [supplierId, setSupplierId] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (user && user.role !== 'INVENTORY_STAFF') return <p className="text-sm">Stock-in is done by Inventory Staff.</p>;

  function addProduct(p: Product) {
    setDone(null);
    setLines((cur) => (cur.some((l) => l.product.id === p.id) ? cur : [...cur, { product: p, quantity: '1', unitCost: p.costPrice ?? '' }]));
  }
  const update = (id: number, patch: Partial<Line>) => setLines((cur) => cur.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitCost) || 0), 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!supplierId) return setError('Choose a supplier');
    if (lines.length === 0) return setError('Add at least one item');
    const items = lines.map((l) => ({ productId: l.product.id, quantity: Number(l.quantity), unitCost: Number(l.unitCost) }));
    if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1)) return setError('Quantities must be whole numbers of at least 1');
    if (items.some((i) => Number.isNaN(i.unitCost) || i.unitCost < 0)) return setError('Enter a unit cost for every item');
    try {
      const res = await stockIn.mutateAsync({ supplierId: Number(supplierId), deliveryDate: date, note: note.trim() || undefined, items });
      setDone(`Delivery recorded as ${res.referenceNo}. Stock has been updated.`);
      setLines([]);
      setNote('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">Stock-In (Delivery)</h1>
      {done && <p role="status" className="rounded-md bg-green-50 p-2 text-sm text-green-800">{done}</p>}

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="si-sup">Supplier</Label>
            <Select id="si-sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Select…</option>
              {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-date">Delivery date</Label>
            <Input id="si-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="si-note">Note (optional)</Label>
            <Input id="si-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-1.5">
        <Label>Add items</Label>
        <ProductPicker onPick={addProduct} placeholder="Scan a barcode or type a product name…" />
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>Product</TH><TH className="text-right">In stock now</TH><TH className="w-28">Quantity</TH><TH className="w-32">Unit cost (₱)</TH><TH className="text-right">Line total</TH><TH /></TR></THead>
            <TBody>
              {lines.map((l) => (
                <TR key={l.product.id}>
                  <TD className="font-medium">{l.product.name}</TD>
                  <TD className="text-right">{l.product.stockQty} {l.product.unit}</TD>
                  <TD><Input inputMode="numeric" value={l.quantity} onChange={(e) => update(l.product.id, { quantity: e.target.value })} /></TD>
                  <TD><Input inputMode="decimal" value={l.unitCost} onChange={(e) => update(l.product.id, { unitCost: e.target.value })} /></TD>
                  <TD className="text-right">{formatPeso((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}</TD>
                  <TD className="text-right"><Button type="button" size="sm" variant="ghost" onClick={() => setLines(lines.filter((x) => x.product.id !== l.product.id))}>Remove</Button></TD>
                </TR>
              ))}
              {lines.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No items yet. Scan or search above.</TD></TR>}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex items-center justify-between">
        <p className="text-sm">Total cost: <strong>{formatPeso(total)}</strong></p>
        <Button type="submit" disabled={stockIn.isPending}>{stockIn.isPending ? 'Saving…' : 'Record delivery'}</Button>
      </div>
    </form>
  );
}
