'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useDebounced } from '@/hooks/use-debounce';
import { Product, ProductPage, useProductSearch } from '@/hooks/use-products';
import { Sale, SaleAction, SaleItem, useCreateSale, useCurrentSale, useSaleAction } from '@/hooks/use-sales';
import { api, errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';

// ───────────── scan / search bar (FR-15)
function ScanBar({ onAdd, disabled, focusSignal }: { onAdd: (p: Product) => Promise<unknown>; disabled: boolean; focusSignal: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const debounced = useDebounced(term.trim(), 250);
  const live = useProductSearch(debounced.length >= 2 ? debounced : '');
  const suggestions = term.trim() === debounced && debounced.length >= 2 ? live.data?.items ?? [] : [];

  useEffect(() => { inputRef.current?.focus(); }, [focusSignal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); inputRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function add(p: Product) {
    setTerm('');
    setMsg(null);
    await onAdd(p);
    inputRef.current?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const t = term.trim();
    if (!t || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      // A scanner types the code and presses Enter: look the barcode up directly, do not wait for suggestions.
      const q = /^\d{8,14}$/.test(t) ? `barcode=${encodeURIComponent(t)}` : `search=${encodeURIComponent(t)}`;
      const res = await api<ProductPage>(`/products?${q}&pageSize=8`);
      const exact = res.items.find((p) => p.barcode === t || p.sku?.toLowerCase() === t.toLowerCase());
      const pick = exact ?? (res.items.length === 1 ? res.items[0] : undefined);
      if (pick) await add(pick);
      else if (res.items.length === 0) setMsg(`No product found for "${t}"`);
      else setMsg('Several products match. Pick one from the list below.');
    } catch (err) {
      setMsg(errorMessage(err));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <form onSubmit={submit} className="relative space-y-1">
      <Input
        ref={inputRef}
        autoFocus
        disabled={disabled}
        value={term}
        onChange={(e) => { setTerm(e.target.value); setMsg(null); }}
        placeholder="Scan barcode or type a product name, then press Enter  (F2 to focus)"
        className="h-14 text-lg"
        aria-label="Scan or search product"
      />
      {msg && <p role="alert" className="text-sm text-orange-700">{msg}</p>}
      {suggestions.length > 0 && (
        <ul className="absolute z-20 max-h-80 w-full overflow-auto rounded-md border bg-background shadow-md">
          {suggestions.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => void add(p)} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-accent">
                <span><span className="font-medium">{p.name}</span> <span className="text-xs text-muted-foreground">{p.barcode ?? p.sku}</span></span>
                <span className="text-right text-sm"><strong>{formatPeso(p.sellingPrice)}</strong> <span className="text-xs text-muted-foreground">· {p.stockQty} left</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

// ───────────── quantity cell (FR-16)
function QtyCell({ item, onSet }: { item: SaleItem; onSet: (qty: number) => void }) {
  const [text, setText] = useState(String(item.quantity));
  useEffect(() => setText(String(item.quantity)), [item.quantity]);
  const commit = () => {
    const n = Number(text);
    if (Number.isInteger(n) && n >= 1 && n !== item.quantity) onSet(n);
    else setText(String(item.quantity));
  };
  return (
    <div className="flex items-center justify-center gap-1">
      <Button type="button" variant="outline" className="h-11 w-11 text-lg" disabled={item.quantity <= 1} onClick={() => onSet(item.quantity - 1)} aria-label="Decrease quantity">−</Button>
      <Input
        className="h-11 w-16 text-center text-base" inputMode="numeric" value={text} aria-label="Quantity"
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit())}
      />
      <Button type="button" variant="outline" className="h-11 w-11 text-lg" onClick={() => onSet(item.quantity + 1)} aria-label="Increase quantity">+</Button>
    </div>
  );
}

// ───────────── discount dialog (FR-17)
function DiscountDialog({ sale, onClose, run }: { sale: Sale; onClose: () => void; run: (a: SaleAction) => Promise<Sale | undefined> }) {
  const [kind, setKind] = useState<'SENIOR_CITIZEN' | 'PWD' | 'CODE'>(sale.discountType ?? 'SENIOR_CITIZEN');
  const [idNumber, setIdNumber] = useState(sale.discountIdNumber ?? '');
  const [code, setCode] = useState(sale.discountCode?.code ?? '');
  const [error, setError] = useState<string | null>(null);

  async function apply(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (kind !== 'CODE' && idNumber.trim().length < 3) return setError('Enter the Senior Citizen / PWD ID number');
    if (kind === 'CODE' && code.trim().length < 2) return setError('Enter the discount code');
    const res = await run(kind === 'CODE' ? { action: 'APPLY_CODE', code: code.trim() } : { action: 'APPLY_ID_DISCOUNT', discountType: kind, idNumber: idNumber.trim() });
    if (res) onClose();
    else setError('That discount could not be applied. Check the details and try again.');
  }

  const radio = (value: typeof kind, label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="radio" checked={kind === value} onChange={() => setKind(value)} /> {label}</label>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Discount" description="One discount per sale. Applying a new one replaces the current one.">
      <form onSubmit={apply} className="space-y-3">
        <div className="flex flex-wrap gap-4">{radio('SENIOR_CITIZEN', 'Senior Citizen (20%)')}{radio('PWD', 'PWD (20%)')}{radio('CODE', 'Discount code')}</div>
        {kind === 'CODE' ? (
          <div className="space-y-1.5"><Label htmlFor="d-code">Code</Label><Input id="d-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></div>
        ) : (
          <div className="space-y-1.5"><Label htmlFor="d-id">ID number (recorded on the sale)</Label><Input id="d-id" autoFocus value={idNumber} onChange={(e) => setIdNumber(e.target.value)} /></div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-between">
          {sale.discountType ? (
            <Button type="button" variant="outline" onClick={async () => { if (await run({ action: 'REMOVE_DISCOUNT' })) onClose(); }}>Remove discount</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Apply</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

const DISCOUNT_LABEL = { SENIOR_CITIZEN: 'Senior Citizen 20%', PWD: 'PWD 20%' } as const;

// ───────────── POS screen
export default function PosPage() {
  const { user } = useAuth();
  const current = useCurrentSale();
  const createSale = useCreateSale();
  const saleAction = useSaleAction();
  const [error, setError] = useState<string | null>(null);
  const [showDiscount, setShowDiscount] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const sale = current.data?.sale ?? null;

  if (user && user.role !== 'CASHIER') return <p className="text-sm">The POS screen is for cashiers.</p>;

  /** Creates the cart lazily on the first action, so empty carts never pile up. */
  async function run(action: SaleAction): Promise<Sale | undefined> {
    setError(null);
    try {
      const id = sale?.id ?? (await createSale.mutateAsync()).id;
      return await saleAction.mutateAsync({ id, action });
    } catch (err) {
      setError(errorMessage(err));
      return undefined;
    } finally {
      setFocusSignal((n) => n + 1);
    }
  }

  const busy = createSale.isPending || saleAction.isPending;
  const warnByProduct = new Map((sale?.warnings ?? []).map((w) => [w.productId, w]));
  const hasItems = !!sale && sale.items.length > 0;
  const itemCount = sale?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;

  async function onHold() {
    if (await run({ action: 'HOLD' })) setError(null);
  }
  async function onClear() {
    if (hasItems && window.confirm('Remove all items from this sale?')) await run({ action: 'CLEAR_ITEMS' });
  }
  async function onCancel() {
    if (sale && window.confirm(`Cancel sale ${sale.transactionNo}? Nothing has been paid, so no stock is affected.`)) await run({ action: 'CANCEL' });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold">POS Sale</h1>
          <span className="text-sm text-muted-foreground">{sale ? `Sale ${sale.transactionNo}` : 'No sale started'}</span>
        </div>

        <ScanBar disabled={current.isLoading} focusSignal={focusSignal} onAdd={(p) => run({ action: 'ADD_ITEM', productId: p.id, quantity: 1 })} />

        {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</p>}
        {sale?.warnings && sale.warnings.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-md bg-orange-50 p-2 text-sm text-orange-900">
            {sale.warnings.map((w) => <li key={w.productId}>⚠ {w.message}</li>)}
          </ul>
        )}
        {sale?.notices && sale.notices.length > 0 && (
          <ul className="space-y-1 rounded-md bg-blue-50 p-2 text-sm text-blue-900">{sale.notices.map((n) => <li key={n}>{n}</li>)}</ul>
        )}

        <Card>
          <CardContent className="p-0">
            <Table>
              <THead><TR><TH>Item</TH><TH className="text-right">Price</TH><TH className="text-center">Qty</TH><TH className="text-right">Total</TH><TH /></TR></THead>
              <TBody>
                {sale?.items.map((i) => (
                  <TR key={i.id} className={cn(warnByProduct.has(i.productId) && 'bg-orange-50')}>
                    <TD><div className="font-medium">{i.productName}</div><div className="text-xs text-muted-foreground">{i.barcode}</div></TD>
                    <TD className="text-right">{formatPeso(i.unitPrice)}</TD>
                    <TD><QtyCell item={i} onSet={(q) => void run({ action: 'SET_QUANTITY', productId: i.productId, quantity: q })} /></TD>
                    <TD className="text-right font-medium">{formatPeso(i.lineTotal)}</TD>
                    <TD className="text-right"><Button type="button" variant="ghost" className="h-11" onClick={() => void run({ action: 'REMOVE_ITEM', productId: i.productId })} aria-label={`Remove ${i.productName}`}>✕</Button></TD>
                  </TR>
                ))}
                {!hasItems && <TR><TD colSpan={5} className="py-10 text-center text-muted-foreground">Scan or search a product to start the sale.</TD></TR>}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <aside className="space-y-3">
        <Card>
          <CardContent className="space-y-2 p-4 text-sm">
            <div className="flex justify-between"><span>Items</span><span>{itemCount}</span></div>
            <div className="flex justify-between"><span>Subtotal</span><span>{formatPeso(sale?.subtotal ?? 0)}</span></div>
            <div className="flex justify-between text-green-700">
              <span>
                Discount
                {sale?.discountType && (
                  <span className="block text-xs text-muted-foreground">
                    {sale.discountType === 'CODE' ? `Code ${sale.discountCode?.code ?? ''}` : `${DISCOUNT_LABEL[sale.discountType]} · ID ${sale.discountIdNumber}`}
                  </span>
                )}
              </span>
              <span>− {formatPeso(sale?.discountAmount ?? 0)}</span>
            </div>
            <div className="flex justify-between"><span>VAT ({Number(sale?.vatRate ?? 12)}%)</span><span>{formatPeso(sale?.vatAmount ?? 0)}</span></div>
            <div className="flex items-baseline justify-between border-t pt-3 text-lg font-semibold">
              <span>TOTAL</span><span className="text-3xl">{formatPeso(sale?.total ?? 0)}</span>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" variant="outline" disabled={busy || !sale} onClick={() => setShowDiscount(true)}>Discount</Button>
          <Button size="lg" variant="outline" disabled={busy || !hasItems} onClick={onHold}>Hold</Button>
          <Button size="lg" variant="outline" disabled={busy || !hasItems} onClick={onClear}>Clear items</Button>
          <Button size="lg" variant="destructive" disabled={busy || !sale} onClick={onCancel}>Cancel sale</Button>
        </div>
        <Button size="lg" className="h-16 w-full text-lg" disabled title="Payment is added in Milestone 6">Pay</Button>
        <p className="text-xs text-muted-foreground">Payment, receipts and shifts arrive in Milestone 6. Until then, sales stay open or on hold.</p>
      </aside>

      {showDiscount && sale && <DiscountDialog sale={sale} run={run} onClose={() => setShowDiscount(false)} />}
    </div>
  );
}
