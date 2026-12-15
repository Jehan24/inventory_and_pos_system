'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Cashier Shift</h1>
        {shift && (
          <Button asChild size="sm">
            <Link href="/pos">Go to POS Sale</Link>
          </Button>
        )}
      </div>

      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {current.isLoading && <p className="text-sm text-muted-foreground">Loading shift…</p>}

      {closedSummary && (
        <Card className="border-green-300 bg-green-50/50">
          <CardHeader><CardTitle>Shift Closed</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="flex justify-between"><span>Opening Cash</span><span>{formatPeso(closedSummary.openingCash)}</span></div>
            <div className="flex justify-between"><span>Cash Sales</span><span>+ {formatPeso(closedSummary.summary.cashPaymentsTotal)}</span></div>
            <div className="flex justify-between"><span>Cash Voids / Refunds</span><span>− {formatPeso(closedSummary.summary.cashRefundsTotal)}</span></div>
            <div className="flex justify-between border-t pt-1 font-medium"><span>Expected Cash</span><span>{formatPeso(closedSummary.expectedCash)}</span></div>
            <div className="flex justify-between"><span>Counted Cash</span><span>{formatPeso(closedSummary.countedCash)}</span></div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Difference</span>
              <span className={Number(closedSummary.difference) === 0 ? 'text-green-800' : 'text-orange-800'}>
                {Number(closedSummary.difference) > 0 ? `+${formatPeso(closedSummary.difference)} (Over)` : Number(closedSummary.difference) < 0 ? `${formatPeso(closedSummary.difference)} (Short)` : `${formatPeso(0)} (Exact)`}
              </span>
            </div>
            <p className="pt-2 text-xs text-muted-foreground">E-wallet/card sales during shift: {formatPeso(closedSummary.summary.cashlessTotal)}</p>
          </CardContent>
        </Card>
      )}

      {!current.isLoading && !shift && (
        <Card>
          <CardHeader><CardTitle>Open Shift</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={onOpen} className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Count the starting cash in your register before ringing up sales.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="opening-cash">Opening Cash (PHP)</Label>
                <Input
                  id="opening-cash"
                  type="number"
                  step="0.01"
                  min="0"
                  autoFocus
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[500, 1000, 2000, 5000].map((v) => (
                  <Button key={v} type="button" size="sm" variant="outline" onClick={() => setOpeningCash(String(v))}>
                    {formatPeso(v)}
                  </Button>
                ))}
              </div>
              <Button type="submit" disabled={openShift.isPending}>
                {openShift.isPending ? 'Opening…' : 'Open Shift'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {shift && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Current Shift Summary</CardTitle></CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Opened at</span><span>{new Date(shift.openedAt).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Completed sales</span><span>{shift.summary.completedSalesCount}</span></div>
              <div className="flex justify-between"><span>Opening Cash</span><span>{formatPeso(shift.summary.openingCash)}</span></div>
              <div className="flex justify-between"><span>Cash Payments</span><span>+ {formatPeso(shift.summary.cashPaymentsTotal)}</span></div>
              <div className="flex justify-between"><span>Cash Voids / Refunds ({shift.summary.voidedOrRefundedCashCount})</span><span>− {formatPeso(shift.summary.cashRefundsTotal)}</span></div>
              <div className="flex justify-between border-t pt-2 text-base font-semibold">
                <span>Expected Cash in Drawer</span><span>{formatPeso(shift.summary.expectedCash)}</span>
              </div>
              <div className="flex justify-between pt-1 text-xs text-muted-foreground">
                <span>E-Wallet / Card Sales (outside cash drawer)</span>
                <span>{formatPeso(shift.summary.cashlessTotal)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Close Shift</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={onClose} className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Count all cash in your drawer. You cannot close your shift if you have open, held, or pending-payment sales.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="counted-cash">Counted Cash (PHP)</Label>
                  <Input
                    id="counted-cash"
                    type="number"
                    step="0.01"
                    min="0"
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                    placeholder={shift.summary.expectedCash}
                  />
                </div>
                {previewDiff !== null && (
                  <p className="text-sm">
                    Difference:{' '}
                    <strong className={Math.abs(previewDiff) < 0.005 ? 'text-green-700' : 'text-orange-700'}>
                      {previewDiff > 0 ? `+${formatPeso(previewDiff)} (Over)` : previewDiff < 0 ? `${formatPeso(previewDiff)} (Short)` : `${formatPeso(0)} (Exact)`}
                    </strong>
                  </p>
                )}
                <Button type="submit" variant="destructive" disabled={closeShift.isPending}>
                  {closeShift.isPending ? 'Closing…' : 'Close Shift'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
