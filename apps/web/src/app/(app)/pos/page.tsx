'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  FintechDialog,
  FintechInput,
  FintechSaleStatusBadge,
  LedgerRow,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { ReceiptView } from '@/components/receipt-view';
import { Label } from '@/components/ui/label';
import { useDebounced } from '@/hooks/use-debounce';
import { type PayResult, usePaySale, useReceipt, useReopenPendingSale, useSimulatePayment } from '@/hooks/use-payments';
import { PAGE_SIZE, Product, ProductPage, useProducts, useProductSearch } from '@/hooks/use-products';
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
    <form onSubmit={submit} className="relative space-y-1.5">
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#38BDF8]">
          <PosIcon.Scan className="h-5 w-5" />
        </span>
        <FintechInput
          ref={inputRef}
          autoFocus
          disabled={disabled}
          value={term}
          onChange={(e) => { setTerm(e.target.value); setMsg(null); }}
          placeholder="Scan barcode or type a product name, then press Enter  (F2 to focus)"
          className="h-12 pl-11 pr-14 text-base"
          aria-label="Scan or search product"
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-[#273442] bg-[#1B2633] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8] sm:inline-block">
          F2
        </kbd>
      </div>
      {msg && <p role="alert" className="text-sm text-[#F59E0B]">{msg}</p>}
      {suggestions.length > 0 && !disabled && (
        <ul className="absolute z-20 max-h-80 w-full overflow-auto rounded-xl border border-[#273442] bg-[#151D27] shadow-2xl">
          {suggestions.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => void add(p)}
                className="flex w-full items-center justify-between border-b border-[#273442] px-4 py-3 text-left last:border-b-0 hover:bg-[#1B2633]"
              >
                <span>
                  <span className="font-medium text-[#F1F5F9]">{p.name}</span>{' '}
                  <span className="text-xs text-[#94A3B8]">{p.barcode ?? p.sku}</span>
                </span>
                <span className="text-right text-sm">
                  <strong className="tabular-nums text-[#38BDF8]">{formatPeso(p.sellingPrice)}</strong>{' '}
                  <span className="text-xs text-[#94A3B8]">· {p.stockQty} left</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

// ───────────── browsable product grid (presentation layer over existing useProducts hook)
function ProductGrid({
  disabled,
  cartQtyByProduct,
  onAdd,
}: {
  disabled: boolean;
  cartQtyByProduct: Map<number, number>;
  onAdd: (p: Product) => Promise<unknown>;
}) {
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(searchInput.trim(), 250);
  const products = useProducts({ search: debouncedSearch || undefined, page });
  const totalPages = products.data ? Math.max(1, Math.ceil(products.data.total / PAGE_SIZE)) : 1;

  return (
    <BentoCard className="flex flex-1 flex-col">
      <BentoHeader
        icon={<PosIcon.Grid />}
        title="Product Grid"
        subtitle="Tap a product card to add 1 unit to the cart"
        action={
          <FintechBadge tone="neutral" className="tabular-nums">
            {products.data ? `${products.data.total} items` : 'Loading…'}
          </FintechBadge>
        }
      />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
            <PosIcon.Search />
          </span>
          <FintechInput
            value={searchInput}
            onChange={(e) => { setSearchInput(e.target.value); setPage(1); }}
            placeholder="Filter catalog by name, brand, barcode, or SKU…"
            className="h-10 pl-10 pr-16 text-sm"
            aria-label="Filter product grid"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => { setSearchInput(''); setPage(1); }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-0.5 text-xs font-medium text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]"
            >
              Clear
            </button>
          )}
        </div>

        {products.isLoading && !products.data && (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-28 rounded-xl border border-[#273442] bg-[#1B2633]/60 p-3.5" />
            ))}
          </div>
        )}

        {products.isError && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3.5 py-2.5 text-sm text-[#FCA5A5]">
            {errorMessage(products.error)}
          </p>
        )}

        {products.data && products.data.items.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/40 p-8 text-center text-sm text-[#94A3B8]">
            No products match your filter.
          </div>
        )}

        {products.data && products.data.items.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {products.data.items.map((p) => {
              const outOfStock = p.stockQty <= 0;
              const lowStock = p.stockQty > 0 && p.stockQty <= p.reorderLevel;
              const inCart = cartQtyByProduct.get(p.id) ?? 0;
              const meta = [p.brand, p.size].filter(Boolean).join(' · ');
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled || outOfStock}
                  onClick={() => void onAdd(p)}
                  className={cn(
                    'group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]',
                    outOfStock || disabled
                      ? 'cursor-not-allowed border-[#273442]/60 bg-[#1B2633]/40 opacity-45'
                      : 'border-[#273442] bg-[#1B2633] hover:border-[#38BDF8]/60 hover:bg-[#223041] active:bg-[#273442]',
                    inCart > 0 && !outOfStock && 'border-[#38BDF8]/65 bg-[#1B2633]',
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-sm font-semibold leading-snug text-[#F1F5F9]">{p.name}</span>
                      {inCart > 0 && (
                        <span className="shrink-0 rounded-full bg-[#38BDF8] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#0B0F14]">
                          {inCart}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[#94A3B8]">
                      {meta ? `${meta} · ` : ''}{p.category.name}
                    </p>
                    {(p.barcode || p.sku) && (
                      <p className="truncate font-mono text-[11px] text-[#94A3B8]/70">{p.barcode ?? p.sku}</p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#273442] pt-2.5">
                    <span className="text-base font-bold tabular-nums text-[#F1F5F9]">{formatPeso(p.sellingPrice)}</span>
                    <FintechBadge tone={outOfStock ? 'error' : lowStock ? 'warning' : 'success'} className="tabular-nums">
                      {outOfStock ? 'Out' : `${p.stockQty} ${p.unit}`}
                    </FintechBadge>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {products.data && products.data.total > 0 && (
          <div className="mt-auto flex items-center justify-between border-t border-[#273442] pt-3 text-xs text-[#94A3B8]">
            <span className="tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <FintechButton type="button" size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </FintechButton>
              <FintechButton type="button" size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </FintechButton>
            </div>
          </div>
        )}
      </div>
    </BentoCard>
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
    <div className="flex items-center gap-1.5">
      <FintechButton type="button" variant="secondary" className="h-9 w-9 rounded-lg px-0 text-base" disabled={disabled || item.quantity <= 1} onClick={() => onSet(item.quantity - 1)} aria-label="Decrease quantity">−</FintechButton>
      <FintechInput
        disabled={disabled}
        className="h-9 w-14 rounded-lg px-1.5 text-center text-sm font-medium tabular-nums" inputMode="numeric" value={text} aria-label="Quantity"
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit())}
      />
      <FintechButton type="button" variant="secondary" className="h-9 w-9 rounded-lg px-0 text-base" disabled={disabled} onClick={() => onSet(item.quantity + 1)} aria-label="Increase quantity">+</FintechButton>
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
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors',
        kind === value
          ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#F1F5F9]'
          : 'border-[#273442] bg-[#1B2633] text-[#94A3B8] hover:text-[#F1F5F9]',
      )}
    >
      <input type="radio" checked={kind === value} onChange={() => setKind(value)} className="accent-[#38BDF8]" />
      <span>{label}</span>
    </label>
  );
  return (
    <FintechDialog open onOpenChange={(o) => !o && onClose()} title="Discount" description="One discount per sale. Applying a new one replaces the current one.">
      <form onSubmit={apply} className="space-y-4">
        <div className="flex flex-wrap gap-2">{radio('SENIOR_CITIZEN', 'Senior Citizen (20%)')}{radio('PWD', 'PWD (20%)')}{radio('CODE', 'Discount code')}</div>
        {kind === 'CODE' ? (
          <div className="space-y-2"><Label htmlFor="d-code" className="text-[#CBD5E1]">Code</Label><FintechInput id="d-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></div>
        ) : (
          <div className="space-y-2"><Label htmlFor="d-id" className="text-[#CBD5E1]">ID number (recorded on the sale)</Label><FintechInput id="d-id" autoFocus value={idNumber} onChange={(e) => setIdNumber(e.target.value)} /></div>
        )}
        {error && <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">{error}</p>}
        <div className="flex justify-between gap-2 pt-1">
          {sale.discountType ? (
            <FintechButton type="button" variant="dangerSoft" size="sm" onClick={async () => { if (await run({ action: 'REMOVE_DISCOUNT' })) onClose(); }}>Remove discount</FintechButton>
          ) : <span />}
          <div className="flex gap-2">
            <FintechButton type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</FintechButton>
            <FintechButton type="submit" variant="primary" size="sm">Apply</FintechButton>
          </div>
        </div>
      </form>
    </FintechDialog>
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
    <FintechDialog
      open
      onOpenChange={(o) => !o && !pay.isPending && onClose()}
      title={`Checkout — ${liveSale.transactionNo}`}
      description={`Total due: ${formatPeso(liveSale.total)}`}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(['CASH', 'EWALLET', 'CARD'] as PaymentMethod[]).map((m) => {
            const active = method === m;
            return (
              <FintechButton
                key={m}
                type="button"
                variant={active ? 'primary' : 'secondary'}
                disabled={pay.isPending || (isPendingOrFailed && m === 'CASH')}
                onClick={() => { setMethod(m); setError(null); setStatusMsg(null); }}
              >
                {m === 'CASH' ? 'Cash' : m === 'EWALLET' ? 'E-Wallet' : 'Card'}
              </FintechButton>
            );
          })}
        </div>

        {error && <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">{error}</p>}
        {statusMsg && <p role="status" className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-sm text-[#FDE68A]">{statusMsg}</p>}

        {method === 'CASH' ? (
          <form onSubmit={submitCash} className="space-y-3.5">
            <div className="space-y-2">
              <Label htmlFor="cash-tendered" className="text-[#CBD5E1]">Amount Tendered (PHP)</Label>
              <FintechInput
                id="cash-tendered"
                type="number"
                step="0.01"
                min="0"
                autoFocus
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                className="h-12 text-lg font-semibold tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <FintechButton type="button" size="sm" variant="secondary" onClick={() => setTendered(liveSale.total)}>Exact</FintechButton>
              {[100, 200, 500, 1000].map((v) => (
                <FintechButton key={v} type="button" size="sm" variant="secondary" className="tabular-nums" onClick={() => setTendered(String(v))}>{formatPeso(v)}</FintechButton>
              ))}
            </div>
            <div className="space-y-1.5 rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 text-sm">
              <div className="flex justify-between text-[#94A3B8]"><span>Total</span><span className="tabular-nums text-[#F1F5F9]">{formatPeso(liveSale.total)}</span></div>
              <div className="flex justify-between font-semibold">
                <span className="text-[#CBD5E1]">Change</span>
                <span className={cn('tabular-nums', validCash ? 'text-[#22C55E]' : 'text-[#EF4444]')}>
                  {validCash ? formatPeso(change) : `Short by ${formatPeso(totalNum - (Number.isFinite(tenderedNum) ? tenderedNum : 0))}`}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <FintechButton type="button" variant="ghost" onClick={onClose} disabled={pay.isPending}>Cancel</FintechButton>
              <FintechButton type="submit" variant="primary" disabled={pay.isPending || !validCash}>
                {pay.isPending ? 'Completing…' : 'Confirm Cash Payment'}
              </FintechButton>
            </div>
          </form>
        ) : (
          <div className="space-y-3.5">
            <div className="space-y-1.5 rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 text-sm">
              <p className="text-[#F1F5F9]">
                Method: <strong className="text-[#38BDF8]">{method === 'EWALLET' ? 'E-Wallet (GCash / Maya)' : 'Card'}</strong>
              </p>
              <p className="text-xs text-[#94A3B8]">
                Waits up to 30 seconds for provider confirmation. Stock is deducted only after confirmation.
              </p>
              {activePayment?.providerRef && (
                <p className="text-xs text-[#CBD5E1]">
                  Provider Ref:{' '}
                  <code className="rounded-md border border-[#273442] bg-[#0B0F14] px-1.5 py-0.5 text-[#38BDF8]">
                    {activePayment.providerRef}
                  </code>
                </p>
              )}
              {activePayment?.checkoutUrl && (
                <p className="truncate text-xs text-[#CBD5E1]">
                  Checkout URL: <span className="text-[#94A3B8]">{activePayment.checkoutUrl}</span>
                </p>
              )}
            </div>

            {pay.isPending && (
              <div className="space-y-2 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/10 p-3.5 text-sm text-[#E0F2FE]">
                <p className="font-medium">Waiting for customer confirmation…</p>
                {isWaitingSim && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <FintechButton type="button" size="sm" variant="primary" onClick={() => void handleSimulate('PAID')} disabled={simulate.isPending}>
                      Simulate Paid
                    </FintechButton>
                    <FintechButton type="button" size="sm" variant="danger" onClick={() => void handleSimulate('FAILED')} disabled={simulate.isPending}>
                      Simulate Failed
                    </FintechButton>
                  </div>
                )}
              </div>
            )}

            {isPendingOrFailed && activePayment?.providerRef?.startsWith('sim_') && activePayment.status === 'PENDING' && (
              <div className="flex flex-wrap gap-2 rounded-xl border border-[#273442] bg-[#1B2633] p-2.5 text-xs">
                <span className="self-center text-[#94A3B8]">Simulation callback:</span>
                <FintechButton type="button" size="sm" variant="secondary" onClick={() => void handleSimulate('PAID')} disabled={simulate.isPending}>
                  Simulate Paid
                </FintechButton>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-1">
              {isPendingOrFailed ? (
                <div className="flex flex-wrap gap-2">
                  <FintechButton type="button" variant="secondary" size="sm" onClick={switchToCash} disabled={reopen.isPending}>
                    Switch to Cash
                  </FintechButton>
                  <FintechButton type="button" variant="dangerSoft" size="sm" onClick={onCancelSale}>
                    Cancel Sale
                  </FintechButton>
                </div>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <FintechButton type="button" variant="ghost" onClick={onClose} disabled={pay.isPending}>Close</FintechButton>
                <FintechButton type="button" variant="primary" onClick={startCashless} disabled={pay.isPending}>
                  {pay.isPending ? 'Waiting…' : isPendingOrFailed ? 'Retry Payment' : `Pay with ${method === 'EWALLET' ? 'E-Wallet' : 'Card'}`}
                </FintechButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </FintechDialog>
  );
}

// ───────────── completion + receipt dialog (FR-24)
function CompletedDialog({ result, onDone }: { result: PayResult; onDone: () => void }) {
  const receipt = useReceipt(result.sale.id, false, true);
  return (
    <FintechDialog open onOpenChange={(o) => !o && onDone()} title="Payment Complete" description={`Sale ${result.sale.transactionNo} completed.`}>
      <div className="space-y-4">
        {result.payment.method === 'CASH' && result.payment.changeGiven !== null && (
          <div className="no-print rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 p-3.5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Change Due</p>
            <p className="mt-0.5 text-3xl font-bold tabular-nums text-[#22C55E]">{formatPeso(result.payment.changeGiven)}</p>
          </div>
        )}

        {receipt.isLoading && <p className="text-sm text-[#94A3B8]">Loading receipt…</p>}
        {receipt.isError && <p className="text-sm text-[#FCA5A5]">{errorMessage(receipt.error)}</p>}
        {receipt.data && (
          <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3 print:border-0 print:bg-white print:p-0">
            <ReceiptView receipt={receipt.data} />
          </div>
        )}

        <div className="no-print flex justify-end gap-2">
          <FintechButton type="button" variant="secondary" onClick={() => window.print()} disabled={!receipt.data}>
            Print Receipt
          </FintechButton>
          <FintechButton type="button" variant="primary" onClick={onDone}>
            New Sale
          </FintechButton>
        </div>
      </div>
    </FintechDialog>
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

  const cartQtyByProduct = new Map((sale?.items ?? []).map((i) => [i.productId, i.quantity]));

  return (
    <CashierCanvas>
      <div className="no-print space-y-4">
        {/* Top Workstation Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">POS Sale</h1>
              {sale ? (
                <div className="flex items-center gap-2">
                  <FintechBadge tone="neutral" className="font-mono tabular-nums text-[#F1F5F9]">
                    {sale.transactionNo}
                  </FintechBadge>
                  <FintechSaleStatusBadge status={sale.status} />
                </div>
              ) : (
                <FintechBadge tone="neutral">No sale started</FintechBadge>
              )}
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {sale ? `Sale ${sale.transactionNo}` : 'No sale started'} · Scan barcode or tap items to ring up an order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/pos/held" className={fintechBtnClass('secondary', 'sm')}>
              Held Sales
            </Link>
            <Link href="/pos/shift" className={fintechBtnClass('secondary', 'sm')}>
              {shift ? 'Shift Open' : 'Open Shift'}
            </Link>
          </div>
        </div>

        {noShift && !sale && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-3 text-sm text-[#FDE68A]">
            <span>You need an open shift before starting a sale.</span>
            <Link href="/pos/shift" className={fintechBtnClass('primary', 'sm')}>
              Open Shift
            </Link>
          </div>
        )}

        {isPendingPayment && sale && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-4 py-3 text-sm text-[#E0F2FE]">
            <span>Sale {sale.transactionNo} is waiting for payment confirmation.</span>
            <div className="flex gap-2">
              <FintechButton size="sm" variant="primary" onClick={() => setShowPay(true)}>Open Payment</FintechButton>
              <FintechButton size="sm" variant="secondary" onClick={() => void reopenPending.mutateAsync(sale.id)}>Switch to Cash</FintechButton>
            </div>
          </div>
        )}

        {/* Two-Column Bento POS Layout: Left = Product Search & Product Grid, Right = Shopping Cart & Transaction Summary */}
        <div className="grid items-start gap-4 lg:grid-cols-12">
          {/* LEFT COLUMN: Product Search + Product Grid */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            <BentoCard className="p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">Barcode &amp; Quick Search</span>
                <span className="text-xs text-[#94A3B8]/80">Press Enter to add exact match</span>
              </div>
              <ScanBar
                disabled={current.isLoading || noShift || isPendingPayment}
                focusSignal={focusSignal}
                onAdd={(p) => run({ action: 'ADD_ITEM', productId: p.id, quantity: 1 })}
              />
            </BentoCard>

            <ProductGrid
              disabled={current.isLoading || noShift || isPendingPayment || busy}
              cartQtyByProduct={cartQtyByProduct}
              onAdd={(p) => run({ action: 'ADD_ITEM', productId: p.id, quantity: 1 })}
            />
          </div>

          {/* RIGHT COLUMN: Shopping Cart + Transaction Summary */}
          <aside className="flex flex-col gap-4 lg:sticky lg:top-4 lg:col-span-5">
            <BentoCard>
              <BentoHeader
                icon={<PosIcon.Cart />}
                title="Shopping Cart"
                subtitle={sale ? `Transaction ${sale.transactionNo}` : 'Scan or select products to begin'}
                action={
                  <FintechBadge tone={hasItems ? 'accent' : 'neutral'} className="tabular-nums">
                    {itemCount} item{itemCount === 1 ? '' : 's'}
                  </FintechBadge>
                }
              />
              <div className="space-y-3 p-4">
                {error && (
                  <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">
                    {error}
                  </p>
                )}
                {sale?.warnings && sale.warnings.length > 0 && (
                  <ul role="alert" className="space-y-1 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-3 py-2 text-xs text-[#FDE68A]">
                    {sale.warnings.map((w) => <li key={w.productId}>⚠ {w.message}</li>)}
                  </ul>
                )}
                {sale?.notices && sale.notices.length > 0 && (
                  <ul className="space-y-1 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-3 py-2 text-xs text-[#E0F2FE]">
                    {sale.notices.map((n) => <li key={n}>{n}</li>)}
                  </ul>
                )}

                {hasItems ? (
                  <div className="max-h-[42vh] divide-y divide-[#273442] overflow-y-auto pr-1">
                    {sale.items.map((i) => (
                      <div
                        key={i.id}
                        className={cn(
                          'flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0',
                          warnByProduct.has(i.productId) && 'rounded-xl bg-[#F59E0B]/10 px-2.5',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F1F5F9]">{i.productName}</p>
                            <p className="text-xs text-[#94A3B8]">
                              <span className="tabular-nums">{formatPeso(i.unitPrice)}</span> each
                              {i.barcode ? ` · ${i.barcode}` : ''}
                            </p>
                          </div>
                          <FintechButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 shrink-0 rounded-lg px-0 text-[#94A3B8] hover:bg-[#EF4444]/15 hover:text-[#EF4444]"
                            disabled={isPendingPayment}
                            onClick={() => void run({ action: 'REMOVE_ITEM', productId: i.productId })}
                            aria-label={`Remove ${i.productName}`}
                          >
                            ✕
                          </FintechButton>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <QtyCell
                            item={i}
                            disabled={isPendingPayment}
                            onSet={(q) => void run({ action: 'SET_QUANTITY', productId: i.productId, quantity: q })}
                          />
                          <span className="text-sm font-semibold tabular-nums text-[#F1F5F9]">{formatPeso(i.lineTotal)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#273442] bg-[#1B2633]/40 px-4 py-8 text-center text-sm text-[#94A3B8]">
                    Scan or search a product to start the sale.
                  </div>
                )}
              </div>
            </BentoCard>

            <BentoCard>
              <BentoHeader
                icon={<PosIcon.Tag />}
                title="Transaction Summary"
                subtitle="Subtotal, discounts, VAT, and checkout"
              />
              <div className="space-y-4 p-4">
                <div className="divide-y divide-[#273442] text-sm">
                  <LedgerRow label="Items" value={itemCount} muted />
                  <LedgerRow label="Subtotal" value={formatPeso(sale?.subtotal ?? 0)} />
                  <div className="flex items-start justify-between gap-3 py-2 text-sm">
                    <span className="text-[#22C55E]">
                      Discount
                      {sale?.discountType && (
                        <span className="block text-xs text-[#94A3B8]">
                          {sale.discountType === 'CODE'
                            ? `Code ${sale.discountCode?.code ?? ''}`
                            : `${DISCOUNT_LABEL[sale.discountType]} · ID ${sale.discountIdNumber}`}
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums text-[#22C55E]">− {formatPeso(sale?.discountAmount ?? 0)}</span>
                  </div>
                  <LedgerRow label={`VAT (${Number(sale?.vatRate ?? 12)}%)`} value={formatPeso(sale?.vatAmount ?? 0)} />
                </div>

                <div className="flex items-baseline justify-between rounded-xl border border-[#38BDF8]/35 bg-[#1B2633] px-4 py-3.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">Total Due</span>
                  <span className="text-3xl font-bold tracking-tight tabular-nums text-[#F1F5F9]">
                    {formatPeso(sale?.total ?? 0)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <FintechButton size="lg" variant="secondary" disabled={busy || !sale || isPendingPayment} onClick={() => setShowDiscount(true)}>
                    Discount
                  </FintechButton>
                  <FintechButton size="lg" variant="secondary" disabled={busy || !hasItems || isPendingPayment} onClick={onHold}>
                    Hold
                  </FintechButton>
                  <FintechButton size="lg" variant="secondary" disabled={busy || !hasItems || isPendingPayment} onClick={onClear}>
                    Clear items
                  </FintechButton>
                  <FintechButton size="lg" variant="dangerSoft" disabled={busy || !sale} onClick={onCancel}>
                    Cancel sale
                  </FintechButton>
                </div>

                <FintechButton size="xl" variant="primary" className="w-full text-lg" disabled={busy || !hasItems} onClick={() => setShowPay(true)}>
                  {isPendingPayment ? 'Resume Payment' : 'Pay'}
                </FintechButton>
              </div>
            </BentoCard>
          </aside>
        </div>
      </div>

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
    </CashierCanvas>
  );
}
