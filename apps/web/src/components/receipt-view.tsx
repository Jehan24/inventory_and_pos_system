import type { Receipt } from '@/hooks/use-payments';
import { formatPeso } from '@/lib/format';

const METHOD_LABEL = { CASH: 'Cash', EWALLET: 'E-Wallet', CARD: 'Card' } as const;

/** Clean 58/80 mm printable receipt (FR-24). Shows REPRINT banner when reprinted (BRL-17). */
export function ReceiptView({ receipt }: { receipt: Receipt }) {
  const discountLabel =
    receipt.discountType === 'SENIOR_CITIZEN'
      ? `Senior Citizen (ID ${receipt.discountIdNumber ?? ''})`
      : receipt.discountType === 'PWD'
        ? `PWD (ID ${receipt.discountIdNumber ?? ''})`
        : receipt.discountType === 'CODE'
          ? `Code (${receipt.discountCode ?? ''})`
          : null;

  return (
    <div className="receipt-paper mx-auto w-full max-w-xs rounded-md border bg-white p-4 font-mono text-xs text-black shadow-sm">
      {receipt.isReprint && (
        <div className="mb-2 border border-dashed border-black py-1 text-center font-bold tracking-widest">
          *** {receipt.reprintLabel ?? 'REPRINT'} ***
        </div>
      )}

      <div className="border-b border-dashed border-gray-400 pb-2 text-center">
        <p className="text-sm font-bold uppercase">{receipt.storeName}</p>
        <p className="mt-1">Official Sales Receipt</p>
      </div>

      <div className="space-y-0.5 border-b border-dashed border-gray-400 py-2">
        <div className="flex justify-between"><span>Txn No:</span><span className="font-semibold">{receipt.transactionNo}</span></div>
        <div className="flex justify-between"><span>Date:</span><span>{receipt.dateTimeManila}</span></div>
        <div className="flex justify-between"><span>Cashier:</span><span>{receipt.cashierName}</span></div>
      </div>

      <div className="space-y-1.5 border-b border-dashed border-gray-400 py-2">
        {receipt.items.map((item) => (
          <div key={item.id}>
            <div className="font-medium">{item.productName}</div>
            <div className="flex justify-between text-gray-700">
              <span>{item.quantity} x {formatPeso(item.unitPrice)}</span>
              <span className="text-black">{formatPeso(item.lineTotal)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1 border-b border-dashed border-gray-400 py-2">
        <div className="flex justify-between"><span>Subtotal</span><span>{formatPeso(receipt.subtotal)}</span></div>
        {Number(receipt.discountAmount) > 0 && (
          <div className="flex justify-between">
            <span>Discount{discountLabel ? ` · ${discountLabel}` : ''}</span>
            <span>−{formatPeso(receipt.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between"><span>VAT ({Number(receipt.vatRate)}%)</span><span>{formatPeso(receipt.vatAmount)}</span></div>
        <div className="flex justify-between border-t border-dashed border-gray-400 pt-1 text-sm font-bold">
          <span>TOTAL</span><span>{formatPeso(receipt.total)}</span>
        </div>
      </div>

      {receipt.payment && (
        <div className="space-y-0.5 border-b border-dashed border-gray-400 py-2">
          <div className="flex justify-between">
            <span>Paid ({METHOD_LABEL[receipt.payment.method]})</span>
            <span>{formatPeso(receipt.payment.amount)}</span>
          </div>
          {receipt.payment.tendered !== null && (
            <>
              <div className="flex justify-between"><span>Tendered</span><span>{formatPeso(receipt.payment.tendered)}</span></div>
              <div className="flex justify-between font-semibold"><span>Change</span><span>{formatPeso(receipt.payment.changeGiven ?? 0)}</span></div>
            </>
          )}
          {receipt.payment.providerRef && (
            <div className="flex justify-between gap-2">
              <span>Ref:</span>
              <span className="truncate">{receipt.payment.providerRef}</span>
            </div>
          )}
        </div>
      )}

      <div className="pt-2 text-center text-[11px] text-gray-700">
        {receipt.isReprint && <p className="mb-1 font-bold text-black">REPRINT COPY</p>}
        <p>Thank you for shopping with us!</p>
      </div>
    </div>
  );
}
