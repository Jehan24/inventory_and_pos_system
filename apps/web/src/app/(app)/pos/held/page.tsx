'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  FintechSaleStatusBadge,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { useSaleAction, useSales } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

export default function HeldSalesPage() {
  const { user } = useAuth();
  const held = useSales('HELD', 1);
  const act = useSaleAction();
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState<{ no: string; notices: string[] } | null>(null);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Held sales belong to cashiers.</p>;

  async function resume(id: number) {
    setError(null);
    try {
      const sale = await act.mutateAsync({ id, action: { action: 'RESUME' } });
      setResumed({ no: sale.transactionNo, notices: sale.notices ?? [] });
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  async function cancel(id: number, no: string) {
    if (!window.confirm(`Cancel held sale ${no}? Nothing has been paid.`)) return;
    setError(null);
    try { await act.mutateAsync({ id, action: { action: 'CANCEL' } }); } catch (err) { setError(errorMessage(err)); }
  }

  return (
    <CashierCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Held Sales</h1>
            {held.data && (
              <FintechBadge tone={held.data.total > 0 ? 'warning' : 'neutral'} className="tabular-nums">
                {held.data.total} held
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Parked transactions waiting to be resumed at the register or cancelled.
          </p>
        </div>
        <Link href="/pos" className={fintechBtnClass('secondary', 'sm', 'gap-2')}>
          <span>Go to POS Sale</span>
          <PosIcon.ArrowRight />
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </p>
      )}

      {resumed && (
        <div role="status" className="space-y-2.5 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 p-4 text-sm text-[#DCFCE7]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Sale {resumed.no} is open again.</p>
            <Link href="/pos" className={fintechBtnClass('primary', 'sm')}>
              Go to POS screen
            </Link>
          </div>
          {resumed.notices.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-[#BBF7D0]">
              {resumed.notices.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
        </div>
      )}

      {held.isLoading && (
        <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading…</BentoCard>
      )}

      {held.isError && (
        <BentoCard tone="error" className="p-4 text-sm text-[#FCA5A5]">
          {errorMessage(held.error)}
        </BentoCard>
      )}

      {held.data && held.data.items.length === 0 && (
        <BentoCard className="flex flex-col items-center justify-center gap-3 p-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#273442] bg-[#1B2633] text-[#38BDF8]">
            <PosIcon.Pause className="h-5 w-5" />
          </span>
          <div>
            <p className="font-medium text-[#F1F5F9]">No held sales.</p>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Transactions you place on hold from the POS register will appear here for quick recall.
            </p>
          </div>
          <Link href="/pos" className={fintechBtnClass('secondary', 'sm')}>
            Return to POS Sale
          </Link>
        </BentoCard>
      )}

      {held.data && held.data.items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {held.data.items.map((s) => {
            const totalUnits = s.items.reduce((n, i) => n + i.quantity, 0);
            const previewItems = s.items.slice(0, 3);
            const remainingCount = s.items.length - previewItems.length;

            return (
              <BentoCard key={s.id} className="flex flex-col justify-between p-5">
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-base font-semibold tabular-nums text-[#F1F5F9]">{s.transactionNo}</p>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        Held at {s.heldAt ? new Date(s.heldAt).toLocaleTimeString() : '—'} · {totalUnits} item{totalUnits === 1 ? '' : 's'}
                      </p>
                    </div>
                    <FintechSaleStatusBadge status={s.status} />
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-[#273442] bg-[#1B2633] p-3 text-xs">
                    {previewItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#CBD5E1]">
                          <span className="font-semibold tabular-nums text-[#38BDF8]">{item.quantity}×</span> {item.productName}
                        </span>
                        <span className="shrink-0 tabular-nums text-[#94A3B8]">{formatPeso(item.lineTotal)}</span>
                      </div>
                    ))}
                    {remainingCount > 0 && (
                      <p className="pt-0.5 text-[11px] font-medium text-[#94A3B8]">
                        +{remainingCount} more line item{remainingCount === 1 ? '' : 's'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-3 border-t border-[#273442] pt-3.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Order Total</span>
                    <span className="text-xl font-bold tabular-nums text-[#F1F5F9]">{formatPeso(s.total)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <FintechButton size="sm" variant="primary" className="gap-1.5" disabled={act.isPending} onClick={() => resume(s.id)}>
                      <PosIcon.Play className="h-3.5 w-3.5" />
                      <span>Resume</span>
                    </FintechButton>
                    <FintechButton size="sm" variant="dangerSoft" disabled={act.isPending} onClick={() => cancel(s.id, s.transactionNo)}>
                      Cancel
                    </FintechButton>
                  </div>
                </div>
              </BentoCard>
            );
          })}
        </div>
      )}
    </CashierCanvas>
  );
}
