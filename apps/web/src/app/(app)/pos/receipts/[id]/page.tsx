'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  CashierCanvas,
  FintechBadge,
  FintechButton,
  LedgerRow,
  PosIcon,
  fintechBtnClass,
} from '@/components/pos/bento';
import { ReceiptView } from '@/components/receipt-view';
import { useReceipt } from '@/hooks/use-payments';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

const METHOD_LABEL = { CASH: 'Cash', EWALLET: 'E-Wallet', CARD: 'Card' } as const;

function ReceiptContent() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const saleId = Number(params.id);
  const reprint = search.get('reprint') !== 'false';
  const receipt = useReceipt(saleId, reprint, user?.role === 'CASHIER');

  if (user && user.role !== 'CASHIER') return <p className="text-sm">Receipts belong to cashiers.</p>;

  return (
    <CashierCanvas>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Receipt Preview</h1>
            {receipt.data && (
              <FintechBadge tone={receipt.data.isReprint ? 'warning' : 'success'}>
                {receipt.data.isReprint ? receipt.data.reprintLabel ?? 'REPRINT' : 'Original'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {receipt.data ? `Transaction ${receipt.data.transactionNo}` : 'Thermal receipt output (58/80 mm)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/pos/receipts" className={fintechBtnClass('secondary', 'sm')}>
            Back to Receipts
          </Link>
          <Link href="/pos" className={fintechBtnClass('secondary', 'sm')}>
            POS Sale
          </Link>
          <FintechButton size="sm" variant="primary" className="gap-2" onClick={() => window.print()} disabled={!receipt.data}>
            <PosIcon.Receipt />
            <span>Print Receipt</span>
          </FintechButton>
        </div>
      </div>

      {receipt.isLoading && (
        <BentoCard className="p-6 text-sm text-[#94A3B8]">Loading receipt…</BentoCard>
      )}
      {receipt.isError && (
        <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
          {errorMessage(receipt.error)}
        </p>
      )}

      {receipt.data && (
        <div className="grid items-start gap-4 lg:grid-cols-12 print:block">
          <BentoCard className="no-print lg:col-span-5">
            <BentoHeader
              icon={<PosIcon.Tag />}
              title="Receipt Information"
              subtitle={receipt.data.storeName}
              action={
                <FintechBadge tone={receipt.data.isReprint ? 'warning' : 'success'}>
                  {receipt.data.isReprint ? 'REPRINT' : 'ORIGINAL'}
                </FintechBadge>
              }
            />
            <div className="space-y-4 p-5">
              <div className="divide-y divide-[#273442] rounded-xl border border-[#273442] bg-[#1B2633] px-4 py-2 text-sm">
                <LedgerRow label="Transaction No" value={receipt.data.transactionNo} strong />
                <LedgerRow label="Date & Time" value={receipt.data.dateTimeManila} muted />
                <LedgerRow label="Cashier" value={receipt.data.cashierName} />
                <LedgerRow label="Items" value={receipt.data.items.reduce((n, i) => n + i.quantity, 0)} muted />
                <LedgerRow
                  label="Payment"
                  value={receipt.data.payment ? METHOD_LABEL[receipt.data.payment.method] : '—'}
                />
                <LedgerRow label="Total" value={formatPeso(receipt.data.total)} strong valueClassName="text-[#38BDF8]" />
              </div>

              <FintechButton size="lg" variant="primary" className="w-full gap-2" onClick={() => window.print()}>
                <PosIcon.Receipt />
                <span>Print Receipt</span>
              </FintechButton>
            </div>
          </BentoCard>

          <BentoCard className="p-6 lg:col-span-7 print:border-0 print:bg-white print:p-0 print:shadow-none">
            <div className="rounded-xl border border-[#273442] bg-[#1B2633] p-5 print:border-0 print:bg-white print:p-0">
              <ReceiptView receipt={receipt.data} />
            </div>
          </BentoCard>
        </div>
      )}
    </CashierCanvas>
  );
}

export default function ReceiptDetailPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-[#94A3B8]">Loading receipt…</p>}>
      <ReceiptContent />
    </Suspense>
  );
}
