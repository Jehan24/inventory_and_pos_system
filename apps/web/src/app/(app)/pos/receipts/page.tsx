'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  FintechInput,
  FintechSaleStatusBadge,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  LedgerRow,
  FintechTable,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { useSales } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';

const METHOD_LABEL = { CASH: 'Cash', EWALLET: 'E-Wallet', CARD: 'Card' } as const;

export default function ReceiptReprintListPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const completed = useSales('COMPLETED', page);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Receipts belong to cashiers.</p>;

  const totalPages = completed.data ? Math.max(1, Math.ceil(completed.data.total / completed.data.pageSize)) : 1;
  const items = completed.data?.items ?? [];
  const q = search.trim().toLowerCase();
  const visibleItems = q
    ? items.filter((s) => {
        const paid = s.payments?.find((p) => p.status === 'PAID');
        return (
          s.transactionNo.toLowerCase().includes(q) ||
          (paid?.method.toLowerCase().includes(q) ?? false) ||
          s.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      })
    : items;

  const selected = visibleItems.find((s) => s.id === selectedId) ?? visibleItems[0] ?? null;
  const selectedPaid = selected?.payments?.find((p) => p.status === 'PAID') ?? null;

  return (
    <CashierCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Receipt Reprint</h1>
            {completed.data && (
              <FintechBadge tone="success" className="tabular-nums">
                {completed.data.total} completed
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Reprints are marked REPRINT and recorded in the audit log.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/pos/sales" className={fintechBtnClass('secondary', 'sm')}>
            My Sales
          </Link>
          <Link href="/pos" className={fintechBtnClass('primary', 'sm', 'gap-2')}>
            <span>POS Sale</span>
            <PosIcon.ArrowRight />
          </Link>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: Receipt Search + Completed Sales Table */}
        <BentoCard className="lg:col-span-7">
          <BentoHeader
            icon={<PosIcon.Receipt />}
            title="Completed Transactions"
            subtitle="Select a sale to inspect details or launch an audited thermal reprint"
            action={
              completed.data && (
                <span className="text-xs tabular-nums text-[#94A3B8]">
                  Page {page} of {totalPages}
                </span>
              )
            }
          />

          <div className="border-b border-[#273442] px-5 py-3.5">
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                <PosIcon.Search />
              </span>
              <FintechInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transaction no., product name, or payment method…"
                className="h-10 pl-10 pr-16 text-sm"
                aria-label="Filter completed receipts"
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
          </div>

          <div>
            {completed.isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
            {completed.isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(completed.error)}</p>}
            {completed.data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Sale</FintechTH>
                    <FintechTH>Completed</FintechTH>
                    <FintechTH>Items</FintechTH>
                    <FintechTH>Method</FintechTH>
                    <FintechTH className="text-right">Total</FintechTH>
                    <FintechTH className="text-right">Action</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {visibleItems.map((s) => {
                    const paid = s.payments?.find((p) => p.status === 'PAID');
                    const isSelected = selected?.id === s.id;
                    return (
                      <FintechTR
                        key={s.id}
                        onClick={() => setSelectedId(s.id)}
                        className={cn(
                          'cursor-pointer',
                          isSelected && 'bg-[#1B2633] hover:bg-[#1B2633]',
                        )}
                      >
                        <FintechTD>
                          <button
                            type="button"
                            onClick={() => setSelectedId(s.id)}
                            className={cn(
                              'font-mono text-left font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:underline',
                              isSelected ? 'text-[#38BDF8]' : 'text-[#F1F5F9] hover:text-[#38BDF8]',
                            )}
                          >
                            {s.transactionNo}
                          </button>
                        </FintechTD>
                        <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">
                          {new Date(s.completedAt ?? s.createdAt).toLocaleString()}
                        </FintechTD>
                        <FintechTD className="tabular-nums text-[#CBD5E1]">
                          {s.items.reduce((n, i) => n + i.quantity, 0)}
                        </FintechTD>
                        <FintechTD>
                          <FintechBadge tone="neutral">{paid ? METHOD_LABEL[paid.method] : '—'}</FintechBadge>
                        </FintechTD>
                        <FintechTD className="text-right font-semibold tabular-nums text-[#F1F5F9]">
                          {formatPeso(s.total)}
                        </FintechTD>
                        <FintechTD className="text-right" onClick={(e) => e.stopPropagation()}>
                          <Link href={`/pos/receipts/${s.id}?reprint=true`} className={fintechBtnClass('secondary', 'sm')}>
                            Reprint Receipt
                          </Link>
                        </FintechTD>
                      </FintechTR>
                    );
                  })}
                  {visibleItems.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">
                        {completed.data.items.length === 0 ? 'No completed sales yet.' : 'No completed receipts match your search.'}
                      </FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>

          {completed.data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
              <span>
                Showing <strong className="tabular-nums text-[#F1F5F9]">{visibleItems.length}</strong> of{' '}
                <strong className="tabular-nums text-[#F1F5F9]">{completed.data.total}</strong> completed sale(s)
              </span>
              <div className="flex items-center gap-2">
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

        {/* RIGHT COLUMN: Transaction Details & Receipt Preview */}
        <aside className="lg:sticky lg:top-4 lg:col-span-5">
          <BentoCard>
            <BentoHeader
              icon={<PosIcon.Tag />}
              title="Transaction Details & Preview"
              subtitle={selected ? `Reference ${selected.transactionNo}` : 'Select a completed sale'}
              action={selected ? <FintechSaleStatusBadge status={selected.status} /> : undefined}
            />
            {selected ? (
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3">
                    <p className="uppercase tracking-wider text-[#94A3B8]">Transaction Ref</p>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#F1F5F9]">
                      {selected.transactionNo}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3">
                    <p className="uppercase tracking-wider text-[#94A3B8]">Payment Method</p>
                    <p className="mt-1 text-sm font-semibold text-[#38BDF8]">
                      {selectedPaid ? METHOD_LABEL[selectedPaid.method] : '—'}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-[#273442] bg-[#1B2633] p-3">
                    <p className="uppercase tracking-wider text-[#94A3B8]">Completed Timestamp</p>
                    <p className="mt-1 text-sm font-medium text-[#F1F5F9]">
                      {new Date(selected.completedAt ?? selected.createdAt).toLocaleString()}
                    </p>
                    {selectedPaid?.providerRef && (
                      <p className="mt-1 truncate text-xs text-[#94A3B8]">
                        Provider Ref: <code className="text-[#38BDF8]">{selectedPaid.providerRef}</code>
                      </p>
                    )}
                  </div>
                </div>

                {/* Itemized Preview */}
                <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5">
                  <div className="mb-2 flex items-center justify-between border-b border-[#273442] pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    <span>Line Items ({selected.items.reduce((n, i) => n + i.quantity, 0)})</span>
                    <span>Amount</span>
                  </div>
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
                    {selected.items.map((item) => (
                      <div key={item.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#F1F5F9]">{item.productName}</p>
                          <p className="tabular-nums text-[#94A3B8]">
                            {item.quantity} × {formatPeso(item.unitPrice)}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-[#F1F5F9]">
                          {formatPeso(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Financial Totals */}
                <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-2 text-sm">
                  <LedgerRow label="Subtotal" value={formatPeso(selected.subtotal)} />
                  {Number(selected.discountAmount) > 0 && (
                    <LedgerRow
                      label="Discount"
                      value={`− ${formatPeso(selected.discountAmount)}`}
                      valueClassName="text-[#22C55E]"
                    />
                  )}
                  <LedgerRow label={`VAT (${Number(selected.vatRate)}%)`} value={formatPeso(selected.vatAmount)} />
                  {selectedPaid?.tendered !== null && selectedPaid?.tendered !== undefined && (
                    <>
                      <LedgerRow label="Tendered" value={formatPeso(selectedPaid.tendered)} muted />
                      <LedgerRow
                        label="Change"
                        value={formatPeso(selectedPaid.changeGiven ?? 0)}
                        valueClassName="text-[#22C55E]"
                      />
                    </>
                  )}
                </div>

                <div className="flex items-baseline justify-between rounded-xl border border-[#38BDF8]/35 bg-[#1B2633] px-4 py-3.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">Receipt Total</span>
                  <span className="text-2xl font-bold tabular-nums text-[#F1F5F9]">
                    {formatPeso(selected.total)}
                  </span>
                </div>

                <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A]">
                  Opening the reprint view marks the receipt <strong>REPRINT</strong> and logs an audit entry.
                </div>

                <Link
                  href={`/pos/receipts/${selected.id}?reprint=true`}
                  className={fintechBtnClass('primary', 'lg', 'w-full gap-2')}
                >
                  <PosIcon.Receipt />
                  <span>Reprint Receipt</span>
                </Link>
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-[#94A3B8]">
                Select a completed transaction from the list to inspect its receipt details.
              </div>
            )}
          </BentoCard>
        </aside>
      </div>
    </CashierCanvas>
  );
}
