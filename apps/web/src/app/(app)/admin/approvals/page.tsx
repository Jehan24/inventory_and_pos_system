'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { VoidRequest, VoidRequestStatus, useDecideVoid, useVoidRequests } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

const TONE = { PENDING: 'orange', APPROVED: 'green', REJECTED: 'red' } as const;

function DecideDialog({ req, decision, onClose, onDone }: { req: VoidRequest; decision: 'APPROVE' | 'REJECT'; onClose: () => void; onDone: (m: string) => void }) {
  const decide = useDecideVoid();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const label = req.type === 'VOID' ? 'void' : 'refund';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (decision === 'REJECT' && note.trim().length < 3) return setError('Give a reason for rejecting');
    try {
      const res = await decide.mutateAsync({ id: req.id, decision, note: note.trim() || undefined });
      onDone(
        decision === 'APPROVE'
          ? `${req.sale.transactionNo} was ${req.type === 'VOID' ? 'voided' : 'refunded'} and its stock was returned.` +
              (res.manualProviderRefund ? ' This sale was paid by e-wallet/card: return the money through the provider dashboard.' : '')
          : `Request for ${req.sale.transactionNo} was rejected.`,
      );
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Dialog
      open onOpenChange={(o) => !o && onClose()}
      title={`${decision === 'APPROVE' ? 'Approve' : 'Reject'} ${label}: ${req.sale.transactionNo}`}
      description={decision === 'APPROVE' ? `Total ${formatPeso(req.sale.total)}. Stock for all items goes back to inventory.` : 'The sale stays as it is.'}
    >
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm"><strong>Reason given:</strong> {req.reason}</p>
        <div className="space-y-1.5">
          <Label htmlFor="dec-note">{decision === 'REJECT' ? 'Reason for rejecting (required)' : 'Note (optional)'}</Label>
          <Input id="dec-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={decision === 'APPROVE' ? 'default' : 'destructive'} disabled={decide.isPending}>
            {decision === 'APPROVE' ? 'Approve' : 'Reject'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function ApprovalsPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<VoidRequestStatus | ''>('PENDING');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useVoidRequests(status, page);
  const [dialog, setDialog] = useState<{ req: VoidRequest; decision: 'APPROVE' | 'REJECT' } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Void / Refund Approvals</h1>
        <Select className="max-w-[12rem]" value={status} onChange={(e) => { setStatus(e.target.value as VoidRequestStatus | ''); setPage(1); }} aria-label="Filter by status">
          <option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="">All</option>
        </Select>
      </div>
      {notice && <p role="status" className="rounded-md bg-green-50 p-2 text-sm text-green-800">{notice}</p>}
      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Requested</TH><TH>Sale</TH><TH>Type</TH><TH className="text-right">Total</TH><TH>Cashier</TH><TH>Reason</TH><TH>Status</TH><TH /></TR></THead>
              <TBody>
                {data.items.map((r) => (
                  <TR key={r.id}>
                    <TD className="whitespace-nowrap">{new Date(r.createdAt).toLocaleString()}</TD>
                    <TD className="font-medium">{r.sale.transactionNo}</TD>
                    <TD>{r.type === 'VOID' ? 'Void' : 'Refund'}</TD>
                    <TD className="text-right">{formatPeso(r.sale.total)}</TD>
                    <TD>{r.requestedBy.fullName}</TD>
                    <TD className="max-w-xs text-xs">{r.reason}{r.decisionNote && <span className="block text-muted-foreground">Note: {r.decisionNote}</span>}</TD>
                    <TD><Badge tone={TONE[r.status]}>{r.status.toLowerCase()}</Badge>{r.decidedBy && <span className="block text-xs text-muted-foreground">by {r.decidedBy.fullName}</span>}</TD>
                    <TD className="space-x-2 whitespace-nowrap text-right">
                      {r.status === 'PENDING' && (
                        <>
                          <Button size="sm" onClick={() => { setNotice(null); setDialog({ req: r, decision: 'APPROVE' }); }}>Approve</Button>
                          <Button size="sm" variant="outline" onClick={() => { setNotice(null); setDialog({ req: r, decision: 'REJECT' }); }}>Reject</Button>
                        </>
                      )}
                    </TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={8} className="text-muted-foreground">No requests.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {data && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      {dialog && <DecideDialog req={dialog.req} decision={dialog.decision} onClose={() => setDialog(null)} onDone={setNotice} />}
    </div>
  );
}
