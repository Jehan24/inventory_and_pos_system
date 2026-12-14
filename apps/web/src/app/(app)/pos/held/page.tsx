'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { SaleStatusBadge } from '@/components/sale-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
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
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Held Sales</h1>
      {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      {resumed && (
        <div role="status" className="space-y-2 rounded-md bg-green-50 p-3 text-sm text-green-900">
          <p>Sale {resumed.no} is open again.</p>
          {resumed.notices.length > 0 && <ul className="list-disc pl-5">{resumed.notices.map((n) => <li key={n}>{n}</li>)}</ul>}
          <Button asChild size="sm"><Link href="/pos">Go to POS screen</Link></Button>
        </div>
      )}
      <Card>
        <CardContent className="p-0">
          {held.isLoading && <p className="p-4 text-sm">Loading…</p>}
          {held.data && (
            <Table>
              <THead><TR><TH>Sale</TH><TH>Held at</TH><TH>Items</TH><TH className="text-right">Total</TH><TH>Status</TH><TH /></TR></THead>
              <TBody>
                {held.data.items.map((s) => (
                  <TR key={s.id}>
                    <TD className="font-medium">{s.transactionNo}</TD>
                    <TD>{s.heldAt ? new Date(s.heldAt).toLocaleTimeString() : '—'}</TD>
                    <TD>{s.items.reduce((n, i) => n + i.quantity, 0)}</TD>
                    <TD className="text-right">{formatPeso(s.total)}</TD>
                    <TD><SaleStatusBadge status={s.status} /></TD>
                    <TD className="space-x-2 whitespace-nowrap text-right">
                      <Button size="sm" disabled={act.isPending} onClick={() => resume(s.id)}>Resume</Button>
                      <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => cancel(s.id, s.transactionNo)}>Cancel</Button>
                    </TD>
                  </TR>
                ))}
                {held.data.items.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No held sales.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
