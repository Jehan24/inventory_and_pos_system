'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useAuth } from '@/components/auth-provider';
import { ReceiptView } from '@/components/receipt-view';
import { Button } from '@/components/ui/button';
import { useReceipt } from '@/hooks/use-payments';
import { errorMessage } from '@/lib/api';

function ReceiptContent() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const saleId = Number(params.id);
  const reprint = search.get('reprint') !== 'false';
  const receipt = useReceipt(saleId, reprint, user?.role === 'CASHIER');

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Receipts belong to cashiers.</p>;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild><Link href="/pos/receipts">Back to Receipts</Link></Button>
          <Button size="sm" variant="outline" asChild><Link href="/pos">POS Sale</Link></Button>
        </div>
        <Button size="sm" onClick={() => window.print()} disabled={!receipt.data}>
          Print Receipt
        </Button>
      </div>

      {receipt.isLoading && <p className="text-sm text-muted-foreground">Loading receipt…</p>}
      {receipt.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(receipt.error)}</p>}
      {receipt.data && <ReceiptView receipt={receipt.data} />}
    </div>
  );
}

export default function ReceiptDetailPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading receipt…</p>}>
      <ReceiptContent />
    </Suspense>
  );
}
