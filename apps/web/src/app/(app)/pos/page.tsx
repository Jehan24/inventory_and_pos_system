'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ReceiptView } from '@/components/receipt-view';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useDebounced } from '@/hooks/use-debounce';
import { type PayResult, usePaySale, useReceipt, useReopenPendingSale, useSimulatePayment } from '@/hooks/use-payments';
import { Product, ProductPage, useProductSearch } from '@/hooks/use-products';
import { CURRENT_KEY, PaymentMethod, Sale, SaleAction, SaleItem, useCreateSale, useCurrentSale, useSaleAction } from '@/hooks/use-sales';
import { useCurrentShift } from '@/hooks/use-shifts';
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

  useEffect(() => { if (!disabled) inputRef.current?.focus(); }, [focusSignal, disabled]);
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
    if (!t || busy || disabled) return;
    setBusy(true);
    setMsg(null);
    try {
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
      {suggestions.length > 0 && !disabled && (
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
function QtyCell({ item, disabled, onSet }: { item: SaleItem; disabled: boolean; onSet: (qty: number) => void }) {
  const [text, setText] = useState(String(item.quantity));
  useEffect(() => setText(String(item.quantity)), [item.quantity]);
  const commit = () => {
    const n = Number(text);
    if (Number.isInteger(n) && n >= 1 && n !== item.quantity) onSet(n);
    else setText(String(item.quantity));
  };
  return (
    <div className="flex items-center justify-center gap-1">
      <Button type="button" variant="outline" className="h-11 w-11 text-lg" disabled={disabled || item.quantity <= 1} onClick={() => onSet(item.quantity - 1)} aria-label="Decrease quantity">−</Button>
      <Input
        disabled={disabled}
        className="h-11 w-16 text-center text-base" inputMode="numeric" value={text} aria-label="Quantity"
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit())}
      />
      <Button type="button" variant="outline" className="h-11 w-11 text-lg" disabled={disabled} onClick={() => onSet(item.quantity + 1)} aria-label="Increase quantity">+</Button>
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

// ───────────── payment dialog (FR-22, FR-23, FR-24)
function PayDialog({
  sale,
  onClose,
  onCompleted,
  onCancelSale,
}: {
  sale: Sale;
  onClose: () => void;
  onCompleted: (result: PayResult) => void;
  onCancelSale: () => Promise<void>;
}) {
  const pay = usePaySale();
  const reopen = useReopenPendingSale();
  const simulate = useSimulatePayment();

  const latestPayment = sale.payments?.[0] ?? null;
  const [method, setMethod] = useState<PaymentMethod>(
    sale.status === 'PENDING_PAYMENT' && latestPayment ? latestPayment.method : 'CASH',
  );
  const [tendered, setTendered] = useState(sale.total);
  const [liveSale, setLiveSale] = useState<Sale>(sale);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLiveSale(sale);
  }, [sale]);

  // While a cashless payment request is waiting, poll GET /sales/:id so the providerRef and simulation controls appear right away.
  useEffect(() => {
    if (!pay.isPending || method === 'CASH') return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const updated = await api<Sale>(`/sales/${sale.id}`);
        if (active) setLiveSale(updated);
      } catch {
        // ignore transient poll errors while waiting
      }
    }, 800);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pay.isPending, method, sale.id]);

  const totalNum = Number(liveSale.total);
  const tenderedNum = Number(tendered);
  const validCash = tendered.trim() !== '' && Number.isFinite(tenderedNum) && tenderedNum >= totalNum;
  const change = validCash ? tenderedNum - totalNum : 0;

  const activePayment = liveSale.payments?.[0] ?? null;
  const isWaitingSim = pay.isPending && method !== 'CASH' && activePayment?.status === 'PENDING' && activePayment.providerRef?.startsWith('sim_');
  const isPendingOrFailed = liveSale.status === 'PENDING_PAYMENT' && !pay.isPending;

  async function submitCash(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    if (!validCash) return setError(`Tendered amount must be at least ${formatPeso(liveSale.total)}`);
    try {
      const res = await pay.mutateAsync({ saleId: sale.id, input: { method: 'CASH', tendered: Math.round(tenderedNum * 100) / 100 } });
      onCompleted(res);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function startCashless() {
    setError(null);
    setStatusMsg(null);
    try {
      const res = await pay.mutateAsync({ saleId: sale.id, input: { method: method === 'CARD' ? 'CARD' : 'EWALLET' } });
      setLiveSale(res.sale);
      if (res.sale.status === 'COMPLETED') {
        onCompleted(res);
      } else if (res.timedOut) {
        setStatusMsg(res.message ?? 'Payment timed out and is still pending.');
      } else if (res.payment.status === 'FAILED') {
        setError(res.payment.failureReason ?? 'Payment failed.');
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function handleSimulate(status: 'PAID' | 'FAILED') {
    if (!activePayment?.providerRef) return;
    setError(null);
    try {
      await simulate.mutateAsync({
        providerRef: activePayment.providerRef,
        status,
        reason: status === 'FAILED' ? 'Simulated decline' : undefined,
      });
      if (isPendingOrFailed && status === 'PAID') {
        const refreshed = await api<Sale>(`/sales/${sale.id}`);
        setLiveSale(refreshed);
        if (refreshed.status === 'COMPLETED') {
          onCompleted({ sale: refreshed, payment: refreshed.payments?.[0] ?? activePayment, timedOut: false });
        }
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function switchToCash() {
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await reopen.mutateAsync(sale.id);
      setLiveSale(updated);
      setMethod('CASH');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && !pay.isPending && onClose()}
      title={`Checkout — ${liveSale.transactionNo}`}
      description={`Total due: ${formatPeso(liveSale.total)}`}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(['CASH', 'EWALLET', 'CARD'] as PaymentMethod[]).map((m) => (
            <Button
              key={m}
              type="button"
              variant={method === m ? 'default' : 'outline'}
              disabled={pay.isPending || (isPendingOrFailed && m === 'CASH')}
              onClick={() => { setMethod(m); setError(null); setStatusMsg(null); }}
            >
              {m === 'CASH' ? 'Cash' : m === 'EWALLET' ? 'E-Wallet' : 'Card'}
            </Button>
          ))}
        </div>

        {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</p>}
        {statusMsg && <p role="status" className="rounded-md bg-orange-50 p-2 text-sm text-orange-900">{statusMsg}</p>}

        {method === 'CASH' ? (
          <form onSubmit={submitCash} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cash-tendered">Amount Tendered (PHP)</Label>
              <Input
                id="cash-tendered"
                type="number"
                step="0.01"
                min="0"
                autoFocus
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                className="h-12 text-lg"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setTendered(liveSale.total)}>Exact</Button>
              {[100, 200, 500, 1000].map((v) => (
                <Button key={v} type="button" size="sm" variant="outline" onClick={() => setTendered(String(v))}>{formatPeso(v)}</Button>
              ))}
            </div>
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <div className="flex justify-between"><span>Total</span><span>{formatPeso(liveSale.total)}</span></div>
              <div className="flex justify-between font-semibold">
                <span>Change</span>
                <span className={validCash ? 'text-green-700' : 'text-destructive'}>
                  {validCash ? formatPeso(change) : `Short by ${formatPeso(totalNum - (Number.isFinite(tenderedNum) ? tenderedNum : 0))}`}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose} disabled={pay.isPending}>Cancel</Button>
              <Button type="submit" disabled={pay.isPending || !validCash}>
                {pay.isPending ? 'Completing…' : 'Confirm Cash Payment'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
              <p>
                Method: <strong>{method === 'EWALLET' ? 'E-Wallet (GCash / Maya)' : 'Card'}</strong>
              </p>
              <p className="text-xs text-muted-foreground">
                Waits up to 30 seconds for provider confirmation. Stock is deducted only after confirmation.
              </p>
              {activePayment?.providerRef && (
                <p className="text-xs">Provider Ref: <code className="rounded bg-background px-1 py-0.5">{activePayment.providerRef}</code></p>
              )}
              {activePayment?.checkoutUrl && (
                <p className="truncate text-xs">Checkout URL: <span className="text-muted-foreground">{activePayment.checkoutUrl}</span></p>
              )}
            </div>

            {pay.isPending && (
              <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                <p className="font-medium">Waiting for customer confirmation…</p>
                {isWaitingSim && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="button" size="sm" onClick={() => void handleSimulate('PAID')} disabled={simulate.isPending}>
                      Simulate Paid
                    </Button>
                    <Button type="button" size="sm" variant="destructive" onClick={() => void handleSimulate('FAILED')} disabled={simulate.isPending}>
                      Simulate Failed
                    </Button>
                  </div>
                )}
              </div>
            )}

            {isPendingOrFailed && activePayment?.providerRef?.startsWith('sim_') && activePayment.status === 'PENDING' && (
              <div className="flex flex-wrap gap-2 rounded-md border bg-muted/30 p-2 text-xs">
                <span className="self-center text-muted-foreground">Simulation callback:</span>
                <Button type="button" size="sm" variant="outline" onClick={() => void handleSimulate('PAID')} disabled={simulate.isPending}>
                  Simulate Paid
                </Button>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2">
              {isPendingOrFailed ? (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={switchToCash} disabled={reopen.isPending}>
                    Switch to Cash
                  </Button>
                  <Button type="button" variant="destructive" onClick={onCancelSale}>
                    Cancel Sale
                  </Button>
                </div>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={onClose} disabled={pay.isPending}>Close</Button>
                <Button type="button" onClick={startCashless} disabled={pay.isPending}>
                  {pay.isPending ? 'Waiting…' : isPendingOrFailed ? 'Retry Payment' : `Pay with ${method === 'EWALLET' ? 'E-Wallet' : 'Card'}`}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

// ───────────── completion + receipt dialog (FR-24)
function CompletedDialog({ result, onDone }: { result: PayResult; onDone: () => void }) {
  const receipt = useReceipt(result.sale.id, false, true);
  return (
    <Dialog open onOpenChange={(o) => !o && onDone()} title="Payment Complete" description={`Sale ${result.sale.transactionNo} completed.`}>
      <div className="space-y-4">
        {result.payment.method === 'CASH' && result.payment.changeGiven !== null && (
          <div className="no-print rounded-md bg-green-50 p-3 text-center">
            <p className="text-xs uppercase text-green-800">Change Due</p>
            <p className="text-2xl font-bold text-green-900">{formatPeso(result.payment.changeGiven)}</p>
          </div>
        )}

        {receipt.isLoading && <p className="text-sm text-muted-foreground">Loading receipt…</p>}
        {receipt.isError && <p className="text-sm text-destructive">{errorMessage(receipt.error)}</p>}
        {receipt.data && <ReceiptView receipt={receipt.data} />}

        <div className="no-print flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => window.print()} disabled={!receipt.data}>
            Print Receipt
          </Button>
          <Button type="button" onClick={onDone}>
            New Sale
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

const DISCOUNT_LABEL = { SENIOR_CITIZEN: 'Senior Citizen 20%', PWD: 'PWD 20%' } as const;

// ───────────── POS screen
export default function PosPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const shiftQuery = useCurrentShift(user?.role === 'CASHIER');
  const current = useCurrentSale();
  const createSale = useCreateSale();
  const saleAction = useSaleAction();
  const reopenPending = useReopenPendingSale();

  const [error, setError] = useState<string | null>(null);
  const [showDiscount, setShowDiscount] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [completed, setCompleted] = useState<PayResult | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);

  const sale = current.data?.sale ?? null;
  const shift = shiftQuery.data?.shift ?? null;
  const noShift = !shiftQuery.isLoading && !shift;

  if (user && user.role !== 'CASHIER') return <p className="text-sm">The POS screen is for cashiers.</p>;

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

  const busy = createSale.isPending || saleAction.isPending || reopenPending.isPending;
  const isPendingPayment = sale?.status === 'PENDING_PAYMENT';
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
    if (sale && window.confirm(`Cancel sale ${sale.transactionNo}? Nothing has been paid, so no stock is affected.`)) {
      await run({ action: 'CANCEL' });
      setShowPay(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="no-print space-y-3 lg:col-span-2">
        <div className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold">POS Sale</h1>
          <span className="text-sm text-muted-foreground">{sale ? `Sale ${sale.transactionNo}` : 'No sale started'}</span>
        </div>

        {noShift && !sale && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900">
            <span>You need an open shift before starting a sale.</span>
            <Button asChild size="sm">
              <Link href="/pos/shift">Open Shift</Link>
            </Button>
          </div>
        )}

        {isPendingPayment && sale && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900">
            <span>Sale {sale.transactionNo} is waiting for payment confirmation.</span>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setShowPay(true)}>Open Payment</Button>
              <Button size="sm" variant="outline" onClick={() => void reopenPending.mutateAsync(sale.id)}>Switch to Cash</Button>
            </div>
          </div>
        )}

        <ScanBar
          disabled={current.isLoading || noShift || isPendingPayment}
          focusSignal={focusSignal}
          onAdd={(p) => run({ action: 'ADD_ITEM', productId: p.id, quantity: 1 })}
        />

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
                    <TD><QtyCell item={i} disabled={isPendingPayment} onSet={(q) => void run({ action: 'SET_QUANTITY', productId: i.productId, quantity: q })} /></TD>
                    <TD className="text-right font-medium">{formatPeso(i.lineTotal)}</TD>
                    <TD className="text-right"><Button type="button" variant="ghost" className="h-11" disabled={isPendingPayment} onClick={() => void run({ action: 'REMOVE_ITEM', productId: i.productId })} aria-label={`Remove ${i.productName}`}>✕</Button></TD>
                  </TR>
                ))}
                {!hasItems && <TR><TD colSpan={5} className="py-10 text-center text-muted-foreground">Scan or search a product to start the sale.</TD></TR>}
              </TBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <aside className="no-print space-y-3">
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
          <Button size="lg" variant="outline" disabled={busy || !sale || isPendingPayment} onClick={() => setShowDiscount(true)}>Discount</Button>
          <Button size="lg" variant="outline" disabled={busy || !hasItems || isPendingPayment} onClick={onHold}>Hold</Button>
          <Button size="lg" variant="outline" disabled={busy || !hasItems || isPendingPayment} onClick={onClear}>Clear items</Button>
          <Button size="lg" variant="destructive" disabled={busy || !sale} onClick={onCancel}>Cancel sale</Button>
        </div>
        <Button size="lg" className="h-16 w-full text-lg" disabled={busy || !hasItems} onClick={() => setShowPay(true)}>
          {isPendingPayment ? 'Resume Payment' : 'Pay'}
        </Button>
      </aside>

      {showDiscount && sale && <DiscountDialog sale={sale} run={run} onClose={() => setShowDiscount(false)} />}
      {showPay && sale && (
        <PayDialog
          sale={sale}
          onClose={() => { setShowPay(false); setFocusSignal((n) => n + 1); }}
          onCompleted={(res) => {
            qc.setQueryData(CURRENT_KEY, { sale: null });
            void qc.invalidateQueries({ queryKey: ['sales'] });
            void qc.invalidateQueries({ queryKey: ['shift'] });
            setShowPay(false);
            setCompleted(res);
          }}
          onCancelSale={onCancel}
        />
      )}
      {completed && (
        <CompletedDialog
          result={completed}
          onDone={() => { setCompleted(null); setFocusSignal((n) => n + 1); }}
        />
      )}
    </div>
  );
}
