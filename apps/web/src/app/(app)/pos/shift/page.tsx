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
  FintechInput,
  LedgerRow,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { Label } from '@/components/ui/label';
import { type Shift, useCloseShift, useCurrentShift, useOpenShift } from '@/hooks/use-shifts';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

export default function ShiftPage() {
  const { user } = useAuth();
  const current = useCurrentShift(user?.role === 'CASHIER');
  const openShift = useOpenShift();
  const closeShift = useCloseShift();

  const [openingCash, setOpeningCash] = useState('1000');
  const [countedCash, setCountedCash] = useState('');
  const [closedSummary, setClosedSummary] = useState<Shift | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Shifts belong to cashiers.</p>;

  const shift = current.data?.shift ?? null;

  async function onOpen(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setClosedSummary(null);
    const amount = Number(openingCash);
    if (!Number.isFinite(amount) || amount < 0) return setError('Enter a valid opening cash amount (0 or more)');
    try {
      await openShift.mutateAsync(Math.round(amount * 100) / 100);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onClose(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const amount = Number(countedCash);
    if (countedCash.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      return setError('Enter the counted cash in the drawer (0 or more)');
    }
    try {
      const closed = await closeShift.mutateAsync(Math.round(amount * 100) / 100);
      setClosedSummary(closed);
      setCountedCash('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const countedNum = countedCash.trim() === '' ? null : Number(countedCash);
  const expectedNum = shift ? Number(shift.summary.expectedCash) : 0;
  const previewDiff = countedNum !== null && Number.isFinite(countedNum) ? countedNum - expectedNum : null;

  return (
    <CashierCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Cashier Shift</h1>
            <FintechBadge tone={shift ? 'success' : 'neutral'}>{shift ? 'Open' : 'Closed'}</FintechBadge>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Open your register float, monitor drawer balances, and reconcile cash at shift close.
          </p>
        </div>
        {shift && (
          <Link href="/pos" className={fintechBtnClass('primary', 'sm', 'gap-2')}>
            <span>Go to POS Sale</span>
            <PosIcon.ArrowRight />
          </Link>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
          {error}
        </p>
      )}

      {current.isLoading && (
        <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading shift…</BentoCard>
      )}

      {closedSummary && (
        <BentoCard tone="success">
          <BentoHeader
            icon={<PosIcon.Cash />}
            title="Shift Closed"
            subtitle="End-of-shift drawer reconciliation summary"
            action={
              <FintechBadge tone={Number(closedSummary.difference) === 0 ? 'success' : 'warning'}>
                {Number(closedSummary.difference) > 0
                  ? `+${formatPeso(closedSummary.difference)} (Over)`
                  : Number(closedSummary.difference) < 0
                    ? `${formatPeso(closedSummary.difference)} (Short)`
                    : `${formatPeso(0)} (Exact)`}
              </FintechBadge>
            }
          />
          <div className="grid gap-4 p-5 lg:grid-cols-12">
            <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-2 lg:col-span-8">
              <LedgerRow label="Opening Cash" value={formatPeso(closedSummary.openingCash)} />
              <LedgerRow label="Cash Sales" value={`+ ${formatPeso(closedSummary.summary.cashPaymentsTotal)}`} valueClassName="text-[#22C55E]" />
              <LedgerRow label="Cash Voids / Refunds" value={`− ${formatPeso(closedSummary.summary.cashRefundsTotal)}`} valueClassName="text-[#F59E0B]" />
              <LedgerRow label="Expected Cash" value={formatPeso(closedSummary.expectedCash)} strong />
              <LedgerRow label="Counted Cash" value={formatPeso(closedSummary.countedCash)} />
              <LedgerRow
                label="Difference"
                strong
                valueClassName={Number(closedSummary.difference) === 0 ? 'text-[#22C55E]' : 'text-[#F59E0B]'}
                value={
                  Number(closedSummary.difference) > 0
                    ? `+${formatPeso(closedSummary.difference)} (Over)`
                    : Number(closedSummary.difference) < 0
                      ? `${formatPeso(closedSummary.difference)} (Short)`
                      : `${formatPeso(0)} (Exact)`
                }
              />
            </div>
            <div className="flex flex-col justify-between rounded-xl border border-[#273442] bg-[#1B2633] p-4 lg:col-span-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">E-Wallet / Card Sales</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#38BDF8]">
                  {formatPeso(closedSummary.summary.cashlessTotal)}
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Processed outside the physical cash drawer during this shift.
                </p>
              </div>
              <p className="mt-4 text-xs text-[#94A3B8]">
                Completed sales: <strong className="tabular-nums text-[#F1F5F9]">{closedSummary.summary.completedSalesCount}</strong>
              </p>
            </div>
          </div>
        </BentoCard>
      )}

      {!current.isLoading && !shift && (
        <div className="grid gap-4 lg:grid-cols-12">
          <BentoCard className="lg:col-span-7">
            <BentoHeader
              icon={<PosIcon.Clock />}
              title="Open Shift"
              subtitle="Count the starting cash in your register before ringing up sales"
            />
            <form onSubmit={onOpen} className="space-y-5 p-5">
              <div className="space-y-2">
                <Label htmlFor="opening-cash" className="text-[#CBD5E1]">Opening Cash (PHP)</Label>
                <FintechInput
                  id="opening-cash"
                  type="number"
                  step="0.01"
                  min="0"
                  autoFocus
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="h-12 text-lg font-semibold tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#94A3B8]">Quick Float Presets</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[500, 1000, 2000, 5000].map((v) => (
                    <FintechButton
                      key={v}
                      type="button"
                      size="md"
                      variant="secondary"
                      className="h-11 font-semibold tabular-nums"
                      onClick={() => setOpeningCash(String(v))}
                    >
                      {formatPeso(v)}
                    </FintechButton>
                  ))}
                </div>
              </div>
              <FintechButton type="submit" size="lg" className="w-full sm:w-auto" disabled={openShift.isPending}>
                {openShift.isPending ? 'Opening…' : 'Open Shift'}
              </FintechButton>
            </form>
          </BentoCard>

          <BentoCard className="lg:col-span-5">
            <BentoHeader
              icon={<PosIcon.Cash />}
              title="Drawer Checklist"
              subtitle="Before opening your shift"
            />
            <div className="space-y-3 p-5 text-sm">
              <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5">
                <p className="font-medium text-[#F1F5F9]">1. Verify starting float</p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Count bills and coins in the register drawer and enter the exact starting PHP amount.
                </p>
              </div>
              <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5">
                <p className="font-medium text-[#F1F5F9]">2. One active shift per cashier</p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  All cash payments, cash voids/refunds, and cashless totals are tracked automatically against this shift.
                </p>
              </div>
              <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5">
                <p className="font-medium text-[#F1F5F9]">3. Ready to sell</p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Once opened, head straight to POS Sale to scan barcodes and process checkouts.
                </p>
              </div>
            </div>
          </BentoCard>
        </div>
      )}

      {shift && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <BentoMetric
                label="Expected Cash in Drawer"
                value={formatPeso(shift.summary.expectedCash)}
                tone="success"
              />
              <BentoMetric
                label="Completed Sales"
                value={shift.summary.completedSalesCount}
                hint="Paid orders in shift"
              />
              <BentoMetric
                label="E-Wallet / Card"
                value={formatPeso(shift.summary.cashlessTotal)}
                hint="Outside cash drawer"
                tone="accent"
              />
            </div>

            <BentoCard>
              <BentoHeader
                icon={<PosIcon.Cash />}
                title="Current Shift Summary"
                subtitle={`Opened at ${new Date(shift.openedAt).toLocaleString()}`}
              />
              <div className="divide-y divide-[#273442] px-5 py-3">
                <LedgerRow label="Opened at" value={new Date(shift.openedAt).toLocaleString()} muted />
                <LedgerRow label="Completed sales" value={shift.summary.completedSalesCount} muted />
                <LedgerRow label="Opening Cash" value={formatPeso(shift.summary.openingCash)} />
                <LedgerRow label="Cash Payments" value={`+ ${formatPeso(shift.summary.cashPaymentsTotal)}`} valueClassName="text-[#22C55E]" />
                <LedgerRow
                  label={`Cash Voids / Refunds (${shift.summary.voidedOrRefundedCashCount})`}
                  value={`− ${formatPeso(shift.summary.cashRefundsTotal)}`}
                  valueClassName="text-[#F59E0B]"
                />
                <LedgerRow label="Expected Cash in Drawer" value={formatPeso(shift.summary.expectedCash)} strong />
                <LedgerRow
                  label="E-Wallet / Card Sales (outside cash drawer)"
                  value={formatPeso(shift.summary.cashlessTotal)}
                  muted
                />
              </div>
            </BentoCard>
          </div>

          <BentoCard className="lg:col-span-5">
            <BentoHeader
              icon={<PosIcon.Clock />}
              title="Close Shift"
              subtitle="Count drawer cash and verify variance"
            />
            <form onSubmit={onClose} className="space-y-4 p-5">
              <p className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 text-xs leading-relaxed text-[#94A3B8]">
                Count all cash in your drawer. You cannot close your shift if you have open, held, or pending-payment sales.
              </p>
              <div className="space-y-2">
                <Label htmlFor="counted-cash" className="text-[#CBD5E1]">Counted Cash (PHP)</Label>
                <FintechInput
                  id="counted-cash"
                  type="number"
                  step="0.01"
                  min="0"
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={shift.summary.expectedCash}
                  className="h-12 text-lg font-semibold tabular-nums"
                />
              </div>

              {previewDiff !== null && (
                <div
                  className={
                    Math.abs(previewDiff) < 0.005
                      ? 'rounded-xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-sm'
                      : 'rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3 text-sm'
                  }
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[#CBD5E1]">Difference</span>
                    <strong className={Math.abs(previewDiff) < 0.005 ? 'tabular-nums text-[#22C55E]' : 'tabular-nums text-[#F59E0B]'}>
                      {previewDiff > 0
                        ? `+${formatPeso(previewDiff)} (Over)`
                        : previewDiff < 0
                          ? `${formatPeso(previewDiff)} (Short)`
                          : `${formatPeso(0)} (Exact)`}
                    </strong>
                  </div>
                </div>
              )}

              <FintechButton type="submit" variant="danger" size="lg" className="w-full" disabled={closeShift.isPending}>
                {closeShift.isPending ? 'Closing…' : 'Close Shift'}
              </FintechButton>
            </form>
          </BentoCard>
        </div>
      )}
    </CashierCanvas>
  );
}
