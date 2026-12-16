'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechDialog,
  FintechIcon,
  FintechInput,
  FintechSelect,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { Label } from '@/components/ui/label';
import { VoidRequest, VoidRequestStatus, useDecideVoid, useVoidRequests } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { cn } from '@/lib/utils';

const TONE = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error' } as const;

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
    <FintechDialog
      open onOpenChange={(o) => !o && onClose()}
      title={`${decision === 'APPROVE' ? 'Approve' : 'Reject'} ${label}: ${req.sale.transactionNo}`}
      description={decision === 'APPROVE' ? `Total ${formatPeso(req.sale.total)}. Stock for all items goes back to inventory.` : 'The sale stays as it is.'}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-3.5 text-sm">
          <div className="flex items-center justify-between gap-2 border-b border-[#273442] pb-2 text-xs text-[#94A3B8]">
            <span>Requested by <strong className="text-[#F1F5F9]">{req.requestedBy.fullName}</strong></span>
            <span className="font-semibold tabular-nums text-[#38BDF8]">{formatPeso(req.sale.total)}</span>
          </div>
          <p className="mt-2 text-xs text-[#94A3B8]">
            <strong className="text-[#CBD5E1]">Reason given:</strong> {req.reason}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="dec-note" className="text-[#CBD5E1]">
            {decision === 'REJECT' ? 'Reason for rejecting (required)' : 'Note (optional)'}
          </Label>
          <FintechInput id="dec-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <FintechButton type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</FintechButton>
          <FintechButton type="submit" variant={decision === 'APPROVE' ? 'primary' : 'danger'} size="sm" disabled={decide.isPending}>
            {decision === 'APPROVE' ? 'Approve' : 'Reject'}
          </FintechButton>
        </div>
      </form>
    </FintechDialog>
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

  const items = data?.items ?? [];
  const pendingOnPage = items.filter((r) => r.status === 'PENDING').length;
  const pageAmount = items.reduce((sum, r) => sum + Number(r.sale.total), 0);

  const filterTabs: { value: VoidRequestStatus | ''; label: string }[] = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: '', label: 'All' },
  ];

  return (
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Void / Refund Approvals</h1>
            {data && (
              <FintechBadge tone={status === 'PENDING' && data.total > 0 ? 'warning' : 'accent'} className="tabular-nums">
                {data.total} {status ? status.toLowerCase() : 'total'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Review cashier void and refund requests. Approvals restore stock; rejections require a recorded reason.
          </p>
        </div>
        <FintechSelect
          className="h-10 w-full sm:max-w-[12rem]"
          value={status}
          onChange={(e) => { setStatus(e.target.value as VoidRequestStatus | ''); setPage(1); }}
          aria-label="Filter by status"
        >
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="">All</option>
        </FintechSelect>
      </div>

      {/* Bento Summary & Quick Filter Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <BentoMetric
          label="Matching Requests"
          value={data ? data.total : '—'}
          hint={status ? `Filter: ${status.toLowerCase()}` : 'All statuses'}
          tone="accent"
        />
        <BentoMetric
          label="Pending Review (Page)"
          value={data ? pendingOnPage : '—'}
          hint={pendingOnPage > 0 ? 'Awaiting owner decision' : 'No pending rows on page'}
          tone={pendingOnPage > 0 ? 'warning' : 'success'}
        />
        <BentoMetric
          label="Listed Transaction Value"
          value={data ? formatPeso(pageAmount) : '—'}
          hint={`Across ${items.length} listed request(s)`}
        />
      </div>

      {notice && (
        <p role="status" className="rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-sm text-[#DCFCE7]">
          {notice}
        </p>
      )}

      <BentoCard>
        <BentoHeader
          icon={<FintechIcon.ShieldCheck />}
          title="Approval Queue"
          subtitle="Pending requests appear with amber emphasis for immediate review"
          action={
            <div className="flex flex-wrap gap-1 rounded-xl border border-[#273442] bg-[#0B0F14] p-1">
              {filterTabs.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => { setStatus(t.value); setPage(1); }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    status === t.value
                      ? 'bg-[#1B2633] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          }
        />
        <div>
          {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
          {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(error)}</p>}
          {data && (
            <FintechTable>
              <FintechTHead>
                <FintechTR className="hover:bg-transparent">
                  <FintechTH>Requested</FintechTH>
                  <FintechTH>Sale</FintechTH>
                  <FintechTH>Type</FintechTH>
                  <FintechTH className="text-right">Total</FintechTH>
                  <FintechTH>Cashier</FintechTH>
                  <FintechTH>Reason</FintechTH>
                  <FintechTH>Status</FintechTH>
                  <FintechTH className="text-right">Actions</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {data.items.map((r) => (
                  <FintechTR
                    key={r.id}
                    className={r.status === 'PENDING' ? 'bg-[#F59E0B]/[0.05] hover:bg-[#F59E0B]/[0.09]' : undefined}
                  >
                    <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">{new Date(r.createdAt).toLocaleString()}</FintechTD>
                    <FintechTD className="font-mono font-semibold tabular-nums text-[#F1F5F9]">{r.sale.transactionNo}</FintechTD>
                    <FintechTD>
                      <FintechBadge tone="neutral">{r.type === 'VOID' ? 'Void' : 'Refund'}</FintechBadge>
                    </FintechTD>
                    <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">{formatPeso(r.sale.total)}</FintechTD>
                    <FintechTD className="text-[#CBD5E1]">{r.requestedBy.fullName}</FintechTD>
                    <FintechTD className="max-w-xs text-xs text-[#CBD5E1]">
                      {r.reason}
                      {r.decisionNote && <span className="mt-0.5 block text-[#94A3B8]">Note: {r.decisionNote}</span>}
                    </FintechTD>
                    <FintechTD>
                      <FintechBadge tone={TONE[r.status]}>{r.status.toLowerCase()}</FintechBadge>
                      {r.decidedBy && <span className="mt-1 block text-xs text-[#94A3B8]">by {r.decidedBy.fullName}</span>}
                    </FintechTD>
                    <FintechTD className="space-x-2 whitespace-nowrap text-right">
                      {r.status === 'PENDING' && (
                        <>
                          <FintechButton size="sm" variant="primary" onClick={() => { setNotice(null); setDialog({ req: r, decision: 'APPROVE' }); }}>
                            Approve
                          </FintechButton>
                          <FintechButton size="sm" variant="dangerSoft" onClick={() => { setNotice(null); setDialog({ req: r, decision: 'REJECT' }); }}>
                            Reject
                          </FintechButton>
                        </>
                      )}
                    </FintechTD>
                  </FintechTR>
                ))}
                {data.items.length === 0 && (
                  <FintechTR className="hover:bg-transparent">
                    <FintechTD colSpan={8} className="py-10 text-center text-[#94A3B8]">No requests.</FintechTD>
                  </FintechTR>
                )}
              </FintechTBody>
            </FintechTable>
          )}
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
            <span className="tabular-nums">{data.total} request(s)</span>
            <div className="flex items-center gap-2">
              <FintechButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</FintechButton>
              <span className="px-1 tabular-nums">Page {page} of {totalPages}</span>
              <FintechButton size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</FintechButton>
            </div>
          </div>
        )}
      </BentoCard>

      {dialog && <DecideDialog req={dialog.req} decision={dialog.decision} onClose={() => setDialog(null)} onDone={setNotice} />}
    </FintechCanvas>
  );
}
