'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { SaleStatusBadge } from '@/components/sale-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Sale, SaleStatus, VoidRequestType, useRequestVoid, useSales, useVoidRequests } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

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
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`Void or refund ${sale.transactionNo}`} description={`Sale total ${formatPeso(sale.total)}. The whole sale is voided or refunded if the owner approves.`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" checked={type === 'VOID'} onChange={() => setType('VOID')} /> Void (mistake)</label>
          <label className="flex items-center gap-2"><input type="radio" checked={type === 'REFUND'} onChange={() => setType('REFUND')} /> Refund (goods returned)</label>
        </div>
        <div className="space-y-1.5"><Label htmlFor="v-reason">Reason</Label><Input id="v-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
          <Button type="submit" disabled={request.isPending}>Send request</Button>
        </div>
      </form>
    </Dialog>
  );
}

const REQ_TONE = { PENDING: 'orange', APPROVED: 'green', REJECTED: 'red' } as const;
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
  const sales = useSales(status, page);
  const requests = useVoidRequests('', 1);
  const [target, setTarget] = useState<Sale | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">This page is for cashiers.</p>;
  const latestBySale = new Map<number, NonNullable<typeof requests.data>['items'][number]>();
  [...(requests.data?.items ?? [])].reverse().forEach((r) => latestBySale.set(r.saleId, r));
  const totalPages = sales.data ? Math.max(1, Math.ceil(sales.data.total / sales.data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">My Sales</h1>
        <Select className="max-w-[12rem]" value={status} onChange={(e) => { setStatus(e.target.value as SaleStatus | ''); setPage(1); }} aria-label="Filter by status">
          <option value="">All statuses</option>
          {(['OPEN', 'HELD', 'PENDING_PAYMENT', 'COMPLETED', 'VOIDED', 'REFUNDED'] as SaleStatus[]).map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </Select>
      </div>
      {notice && <p role="status" className="rounded-md bg-green-50 p-2 text-sm text-green-800">{notice}</p>}
      <Card>
        <CardContent className="p-0">
          {sales.isLoading && <p className="p-4 text-sm">Loading…</p>}
          {sales.isError && <p className="p-4 text-sm text-destructive">{errorMessage(sales.error)}</p>}
          {sales.data && (
            <Table>
              <THead><TR><TH>Sale</TH><TH>Date</TH><TH>Items</TH><TH className="text-right">Total</TH><TH>Payment</TH><TH>Status</TH><TH>Void / refund</TH><TH /></TR></THead>
              <TBody>
                {sales.data.items.map((s) => {
                  const req = latestBySale.get(s.id);
                  const paid = s.payments?.find((p) => p.status === 'PAID') ?? s.payments?.[0];
                  return (
                    <TR key={s.id}>
                      <TD className="font-medium">{s.transactionNo}</TD>
                      <TD className="whitespace-nowrap">{new Date(s.createdAt).toLocaleString()}</TD>
                      <TD>{s.items.reduce((n, i) => n + i.quantity, 0)}</TD>
                      <TD className="text-right">{formatPeso(s.total)}</TD>
                      <TD className="text-xs">{paid ? `${paid.method} (${paid.status.toLowerCase()})` : '—'}</TD>
                      <TD><SaleStatusBadge status={s.status} /></TD>
                      <TD>{req ? <Badge tone={REQ_TONE[req.status]}>{req.type === 'VOID' ? 'Void' : 'Refund'} {req.status.toLowerCase()}</Badge> : ''}</TD>
                      <TD className="space-x-2 whitespace-nowrap text-right">
                        {s.status === 'COMPLETED' && (
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/pos/receipts/${s.id}?reprint=true`}>Receipt</Link>
                          </Button>
                        )}
                        {s.status === 'COMPLETED' && req?.status !== 'PENDING' && (
                          <Button size="sm" variant="outline" onClick={() => { setNotice(null); setTarget(s); }}>Request void / refund</Button>
                        )}
                      </TD>
                    </TR>
                  );
                })}
                {sales.data.items.length === 0 && <TR><TD colSpan={8} className="text-muted-foreground">No sales yet.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {sales.data && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      {target && <RequestDialog sale={target} onClose={() => setTarget(null)} onDone={setNotice} />}
    </div>
  );
}
