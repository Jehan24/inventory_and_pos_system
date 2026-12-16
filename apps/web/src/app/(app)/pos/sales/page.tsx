'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  FintechDialog,
  FintechInput,
  FintechSaleStatusBadge,
  FintechSelect,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { Label } from '@/components/ui/label';
import { Sale, SaleStatus, VoidRequestType, useRequestVoid, useSales, useVoidRequests } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';

function RequestDialog({ sale, onClose, onDone }: { sale: Sale; onClose: () => void; onDone: (msg: string) => void }) {
  const request = useRequestVoid();
  const [type, setType] = useState<VoidRequestType>('VOID');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) return setError('Please give a reason');
    try {
      await request.mutateAsync({ saleId: sale.id, type, reason: reason.trim() });
      onDone(`Request sent for ${sale.transactionNo}. The owner must approve it before stock and the sale change.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <FintechDialog open onOpenChange={(o) => !o && onClose()} title={`Void or refund ${sale.transactionNo}`} description={`Sale total ${formatPeso(sale.total)}. The whole sale is voided or refunded if the owner approves.`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
              type === 'VOID'
                ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#F1F5F9]'
                : 'border-[#273442] bg-[#1B2633] text-[#94A3B8] hover:text-[#F1F5F9]',
            )}
          >
            <input type="radio" checked={type === 'VOID'} onChange={() => setType('VOID')} className="accent-[#38BDF8]" />
            <span>Void (mistake)</span>
          </label>
          <label
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
              type === 'REFUND'
                ? 'border-[#38BDF8] bg-[#38BDF8]/12 text-[#F1F5F9]'
                : 'border-[#273442] bg-[#1B2633] text-[#94A3B8] hover:text-[#F1F5F9]',
            )}
          >
            <input type="radio" checked={type === 'REFUND'} onChange={() => setType('REFUND')} className="accent-[#38BDF8]" />
            <span>Refund (goods returned)</span>
          </label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="v-reason" className="text-[#CBD5E1]">Reason</Label>
          <FintechInput id="v-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <FintechButton type="button" variant="ghost" size="sm" onClick={onClose}>Close</FintechButton>
          <FintechButton type="submit" variant="primary" size="sm" disabled={request.isPending}>Send request</FintechButton>
        </div>
      </form>
    </FintechDialog>
  );
}

const REQ_TONE = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error' } as const;
const STATUS_LABELS: Record<SaleStatus, string> = {
  OPEN: 'Open',
  HELD: 'Held',
  PENDING_PAYMENT: 'Pending Payment',
  COMPLETED: 'Completed',
  VOIDED: 'Voided',
  REFUNDED: 'Refunded',
};

export default function MySalesPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<SaleStatus | ''>('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const sales = useSales(status, page);
  const requests = useVoidRequests('', 1);
  const [target, setTarget] = useState<Sale | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">This page is for cashiers.</p>;
  const latestBySale = new Map<number, NonNullable<typeof requests.data>['items'][number]>();
  [...(requests.data?.items ?? [])].reverse().forEach((r) => latestBySale.set(r.saleId, r));
  const totalPages = sales.data ? Math.max(1, Math.ceil(sales.data.total / sales.data.pageSize)) : 1;

  const pageItems = sales.data?.items ?? [];
  const q = search.trim().toLowerCase();
  const visibleItems = q
    ? pageItems.filter((s) => {
        const paid = s.payments?.find((p) => p.status === 'PAID') ?? s.payments?.[0];
        return (
          s.transactionNo.toLowerCase().includes(q) ||
          (paid?.method.toLowerCase().includes(q) ?? false) ||
          s.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      })
    : pageItems;

  const completedOnPage = pageItems.filter((s) => s.status === 'COMPLETED');
  const completedPageSum = completedOnPage.reduce((sum, s) => sum + Number(s.total), 0);
  const pageTotalSum = pageItems.reduce((sum, s) => sum + Number(s.total), 0);
  const pendingReqCount = (requests.data?.items ?? []).filter((r) => r.status === 'PENDING').length;

  return (
    <CashierCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">My Sales</h1>
            {sales.data && (
              <FintechBadge tone="accent" className="tabular-nums">
                {sales.data.total} record{sales.data.total === 1 ? '' : 's'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Review cashier transactions, payment methods, receipts, and void/refund request statuses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/pos/receipts" className={fintechBtnClass('secondary', 'sm')}>
            Receipt Reprint
          </Link>
          <Link href="/pos" className={fintechBtnClass('primary', 'sm', 'gap-2')}>
            <span>POS Sale</span>
            <PosIcon.ArrowRight />
          </Link>
        </div>
      </div>

      {notice && (
        <p role="status" className="rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-sm text-[#DCFCE7]">
          {notice}
        </p>
      )}

      {/* Bento Summary Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BentoMetric
          label="Matching Sales"
          value={sales.data ? sales.data.total : '—'}
          hint={status ? `Filtered: ${STATUS_LABELS[status]}` : 'All transaction statuses'}
          tone="accent"
        />
        <BentoMetric
          label="Completed (This Page)"
          value={sales.data ? formatPeso(completedPageSum) : '—'}
          hint={sales.data ? `${completedOnPage.length} completed sale(s)` : 'Loading…'}
          tone="success"
        />
        <BentoMetric
          label="Page Volume"
          value={sales.data ? formatPeso(pageTotalSum) : '—'}
          hint={sales.data ? `Across ${pageItems.length} listed record(s)` : 'Loading…'}
        />
        <BentoMetric
          label="Void / Refund Requests"
          value={requests.data ? requests.data.total : '—'}
          hint={pendingReqCount > 0 ? `${pendingReqCount} pending approval` : 'No pending requests'}
          tone={pendingReqCount > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Filters & Sales Ledger Bento Card */}
      <BentoCard>
        <BentoHeader
          icon={<PosIcon.Cash />}
          title="Transaction History"
          subtitle="Filter by transaction status or search within the current page"
          action={
            sales.data && (
              <span className="text-xs tabular-nums text-[#94A3B8]">
                Page {page} of {totalPages}
              </span>
            )
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#273442] px-5 py-3.5">
          <div className="relative w-full sm:max-w-xs">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
              <PosIcon.Search />
            </span>
            <FintechInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search txn no., item, or method…"
              className="h-10 pl-10 pr-14 text-sm"
              aria-label="Filter loaded sales"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-0.5 text-xs font-medium text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]"
              >
                Clear
              </button>
            )}
          </div>

          <FintechSelect
            className="h-10 w-full sm:max-w-[13rem]"
            value={status}
            onChange={(e) => { setStatus(e.target.value as SaleStatus | ''); setPage(1); }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {(['OPEN', 'HELD', 'PENDING_PAYMENT', 'COMPLETED', 'VOIDED', 'REFUNDED'] as SaleStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABELS[s]}</option>
            ))}
          </FintechSelect>
        </div>

        <div>
          {sales.isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
          {sales.isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(sales.error)}</p>}
          {sales.data && (
            <FintechTable>
              <FintechTHead>
                <FintechTR className="hover:bg-transparent">
                  <FintechTH>Sale</FintechTH>
                  <FintechTH>Date</FintechTH>
                  <FintechTH>Items</FintechTH>
                  <FintechTH className="text-right">Total</FintechTH>
                  <FintechTH>Payment</FintechTH>
                  <FintechTH>Status</FintechTH>
                  <FintechTH>Void / refund</FintechTH>
                  <FintechTH className="text-right">Actions</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {visibleItems.map((s) => {
                  const req = latestBySale.get(s.id);
                  const paid = s.payments?.find((p) => p.status === 'PAID') ?? s.payments?.[0];
                  return (
                    <FintechTR key={s.id}>
                      <FintechTD className="font-mono font-semibold tabular-nums text-[#F1F5F9]">{s.transactionNo}</FintechTD>
                      <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">{new Date(s.createdAt).toLocaleString()}</FintechTD>
                      <FintechTD className="tabular-nums text-[#CBD5E1]">{s.items.reduce((n, i) => n + i.quantity, 0)}</FintechTD>
                      <FintechTD className="text-right font-semibold tabular-nums text-[#F1F5F9]">{formatPeso(s.total)}</FintechTD>
                      <FintechTD className="text-xs text-[#94A3B8]">{paid ? `${paid.method} (${paid.status.toLowerCase()})` : '—'}</FintechTD>
                      <FintechTD><FintechSaleStatusBadge status={s.status} /></FintechTD>
                      <FintechTD>
                        {req ? (
                          <FintechBadge tone={REQ_TONE[req.status]}>
                            {req.type === 'VOID' ? 'Void' : 'Refund'} {req.status.toLowerCase()}
                          </FintechBadge>
                        ) : (
                          <span className="text-xs text-[#94A3B8]/60">—</span>
                        )}
                      </FintechTD>
                      <FintechTD className="space-x-2 whitespace-nowrap text-right">
                        {s.status === 'COMPLETED' && (
                          <Link href={`/pos/receipts/${s.id}?reprint=true`} className={fintechBtnClass('secondary', 'sm')}>
                            Receipt
                          </Link>
                        )}
                        {s.status === 'COMPLETED' && req?.status !== 'PENDING' && (
                          <FintechButton size="sm" variant="dangerSoft" onClick={() => { setNotice(null); setTarget(s); }}>
                            Request void / refund
                          </FintechButton>
                        )}
                      </FintechTD>
                    </FintechTR>
                  );
                })}
                {visibleItems.length === 0 && (
                  <FintechTR className="hover:bg-transparent">
                    <FintechTD colSpan={8} className="py-10 text-center text-[#94A3B8]">
                      {sales.data.items.length === 0 ? 'No sales yet.' : 'No sales on this page match your search.'}
                    </FintechTD>
                  </FintechTR>
                )}
              </FintechTBody>
            </FintechTable>
          )}
        </div>

        {sales.data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-sm">
            <span className="text-xs text-[#94A3B8]">
              Showing <strong className="tabular-nums text-[#F1F5F9]">{visibleItems.length}</strong> of{' '}
              <strong className="tabular-nums text-[#F1F5F9]">{sales.data.total}</strong> total record(s)
            </span>
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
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

      {target && <RequestDialog sale={target} onClose={() => setTarget(null)} onDone={setNotice} />}
    </CashierCanvas>
  );
}
