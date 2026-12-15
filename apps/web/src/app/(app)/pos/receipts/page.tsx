'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useSales } from '@/hooks/use-sales';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

export default function ReceiptReprintListPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const completed = useSales('COMPLETED', page);

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Receipts belong to cashiers.</p>;

  const totalPages = completed.data ? Math.max(1, Math.ceil(completed.data.total / completed.data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold">Receipt Reprint</h1>
        <span className="text-xs text-muted-foreground">Reprints are marked REPRINT and recorded in the audit log.</span>
      </div>
      <Card>
        <CardContent className="p-0">
          {completed.isLoading && <p className="p-4 text-sm">Loading…</p>}
          {completed.isError && <p className="p-4 text-sm text-destructive">{errorMessage(completed.error)}</p>}
          {completed.data && (
            <Table>
              <THead><TR><TH>Sale</TH><TH>Completed</TH><TH>Items</TH><TH>Method</TH><TH className="text-right">Total</TH><TH /></TR></THead>
              <TBody>
                {completed.data.items.map((s) => {
                  const paid = s.payments?.find((p) => p.status === 'PAID');
                  return (
                    <TR key={s.id}>
                      <TD className="font-medium">{s.transactionNo}</TD>
                      <TD className="whitespace-nowrap">{new Date(s.completedAt ?? s.createdAt).toLocaleString()}</TD>
                      <TD>{s.items.reduce((n, i) => n + i.quantity, 0)}</TD>
                      <TD>{paid?.method ?? '—'}</TD>
                      <TD className="text-right">{formatPeso(s.total)}</TD>
                      <TD className="text-right">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/pos/receipts/${s.id}?reprint=true`}>Reprint Receipt</Link>
                        </Button>
                      </TD>
                    </TR>
                  );
                })}
                {completed.data.items.length === 0 && (
                  <TR><TD colSpan={6} className="text-muted-foreground">No completed sales yet.</TD></TR>
                )}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {completed.data && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
