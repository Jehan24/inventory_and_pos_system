'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useSmsLogs } from '@/hooks/use-inventory';
import { errorMessage } from '@/lib/api';

const TONE = { SENT: 'green', PENDING: 'orange', FAILED: 'red' } as const;

export default function SmsLogsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useSmsLogs(page);
  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">SMS Alerts</h1>
      <p className="text-sm text-muted-foreground">Low-stock texts to the owner (one per product per day). Pending messages are retried automatically.</p>
      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Created</TH><TH>Product</TH><TH>To</TH><TH>Message</TH><TH>Status</TH><TH className="text-right">Attempts</TH><TH>Last error</TH></TR></THead>
              <TBody>
                {data.items.map((l) => (
                  <TR key={l.id}>
                    <TD className="whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</TD>
                    <TD>{l.product?.name ?? '—'}</TD>
                    <TD>{l.toNumber}</TD>
                    <TD className="max-w-xs text-xs">{l.message}</TD>
                    <TD><Badge tone={TONE[l.status]}>{l.status}</Badge></TD>
                    <TD className="text-right">{l.attempts}</TD>
                    <TD className="text-xs text-muted-foreground">{l.lastError ?? ''}</TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={7} className="text-muted-foreground">No SMS alerts yet. Set the alert number in Settings (Milestone 7) or directly in the settings table.</TD></TR>}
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
    </div>
  );
}
