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
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { ProductPicker } from '@/components/product-picker';
import { Label } from '@/components/ui/label';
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
  const totalUnits = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);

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
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Stock-In (Delivery)</h1>
            <FintechBadge tone="accent" className="tabular-nums">
              {lines.length} line{lines.length === 1 ? '' : 's'}
            </FintechBadge>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Receive supplier deliveries, verify unit costs, and post stock increases atomically.
          </p>
        </div>
      </div>

      {done && (
        <p role="status" className="rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-sm text-[#DCFCE7]">
          {done}
        </p>
      )}

      <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Delivery Information + Product Entries */}
        <div className="space-y-4 lg:col-span-8">
          <BentoCard>
            <BentoHeader
              icon={<FintechIcon.Truck />}
              title="1. Delivery Information"
              subtitle="Select the supplier, delivery date, and optional reference note"
            />
            <div className="grid gap-4 p-5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="si-sup" className="text-[#CBD5E1]">Supplier</Label>
                <FintechSelect id="si-sup" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">Select…</option>
                  {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </FintechSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-date" className="text-[#CBD5E1]">Delivery date</Label>
                <FintechInput
                  id="si-date"
                  type="date"
                  max={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="[color-scheme:dark]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="si-note" className="text-[#CBD5E1]">Note (optional)</Label>
                <FintechInput id="si-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Invoice / DR ref…" />
              </div>
            </div>
          </BentoCard>

          <BentoCard>
            <BentoHeader
              icon={<FintechIcon.Box />}
              title="2. Product Entries"
              subtitle="Scan a barcode or search to add items to this delivery"
              action={
                <FintechBadge tone={lines.length > 0 ? 'success' : 'neutral'} className="tabular-nums">
                  {totalUnits} unit{totalUnits === 1 ? '' : 's'}
                </FintechBadge>
              }
            />
            <div className="border-b border-[#273442] p-5">
              <Label className="mb-2 block text-[#CBD5E1]">Add items</Label>
              <ProductPicker variant="fintech" onPick={addProduct} placeholder="Scan a barcode or type a product name…" />
            </div>

            <FintechTable>
              <FintechTHead>
                <FintechTR className="hover:bg-transparent">
                  <FintechTH>Product</FintechTH>
                  <FintechTH className="text-right">In stock now</FintechTH>
                  <FintechTH className="w-28">Quantity</FintechTH>
                  <FintechTH className="w-32">Unit cost (₱)</FintechTH>
                  <FintechTH className="text-right">Line total</FintechTH>
                  <FintechTH className="text-right">Action</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {lines.map((l) => (
                  <FintechTR key={l.product.id}>
                    <FintechTD>
                      <div className="font-medium text-[#F1F5F9]">{l.product.name}</div>
                      <div className="font-mono text-[11px] text-[#94A3B8]">{l.product.barcode ?? l.product.sku ?? ''}</div>
                    </FintechTD>
                    <FintechTD className="text-right tabular-nums text-[#94A3B8]">
                      {l.product.stockQty} {l.product.unit}
                    </FintechTD>
                    <FintechTD>
                      <FintechInput
                        inputMode="numeric"
                        value={l.quantity}
                        onChange={(e) => update(l.product.id, { quantity: e.target.value })}
                        className="h-9 rounded-lg px-2.5 text-center tabular-nums"
                      />
                    </FintechTD>
                    <FintechTD>
                      <FintechInput
                        inputMode="decimal"
                        value={l.unitCost}
                        onChange={(e) => update(l.product.id, { unitCost: e.target.value })}
                        className="h-9 rounded-lg px-2.5 text-right tabular-nums"
                      />
                    </FintechTD>
                    <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">
                      {formatPeso((Number(l.quantity) || 0) * (Number(l.unitCost) || 0))}
                    </FintechTD>
                    <FintechTD className="text-right">
                      <FintechButton
                        type="button"
                        size="sm"
                        variant="dangerSoft"
                        onClick={() => setLines(lines.filter((x) => x.product.id !== l.product.id))}
                      >
                        Remove
                      </FintechButton>
                    </FintechTD>
                  </FintechTR>
                ))}
                {lines.length === 0 && (
                  <FintechTR className="hover:bg-transparent">
                    <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">
                      No items yet. Scan or search above.
                    </FintechTD>
                  </FintechTR>
                )}
              </FintechTBody>
            </FintechTable>
          </BentoCard>
        </div>

        {/* RIGHT COLUMN: Delivery Summary */}
        <aside className="lg:sticky lg:top-4 lg:col-span-4">
          <BentoCard>
            <BentoHeader
              icon={<FintechIcon.Cash />}
              title="3. Delivery Summary"
              subtitle="Line breakdown and total delivery cost"
            />
            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-3">
                <BentoMetric label="Line Items" value={lines.length} />
                <BentoMetric label="Total Units" value={totalUnits} tone="accent" />
              </div>

              {lines.length > 0 && (
                <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 text-xs">
                  {lines.map((l) => {
                    const lineTotal = (Number(l.quantity) || 0) * (Number(l.unitCost) || 0);
                    return (
                      <div key={l.product.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#CBD5E1]">
                          <strong className="tabular-nums text-[#38BDF8]">{Number(l.quantity) || 0}×</strong> {l.product.name}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-[#F1F5F9]">
                          {formatPeso(lineTotal)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-baseline justify-between rounded-xl border border-[#38BDF8]/35 bg-[#1B2633] px-4 py-3.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">Total cost</span>
                <span className="text-2xl font-bold tracking-tight tabular-nums text-[#F1F5F9]">
                  {formatPeso(total)}
                </span>
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3.5 py-2.5 text-sm text-[#FCA5A5]">
                  {error}
                </p>
              )}

              <FintechButton type="submit" size="xl" variant="primary" className="w-full" disabled={stockIn.isPending}>
                {stockIn.isPending ? 'Saving…' : 'Record delivery'}
              </FintechButton>
            </div>
          </BentoCard>
        </aside>
      </form>
    </FintechCanvas>
  );
}
