import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { CURRENT_KEY, type Payment, type PaymentMethod, type Sale } from './use-sales';

export type PayInput =
  | { method: 'CASH'; tendered: number }
  | { method: 'EWALLET' | 'CARD' };

export interface PayResult {
  sale: Sale;
  payment: Payment;
  timedOut: boolean;
  message?: string;
}

export interface Receipt {
  storeName: string;
  transactionNo: string;
  completedAt: string;
  dateTimeManila: string;
  cashierName: string;
  items: {
    id: number;
    productName: string;
    barcode: string | null;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }[];
  subtotal: string;
  discountType: 'SENIOR_CITIZEN' | 'PWD' | 'CODE' | null;
  discountCode: string | null;
  discountIdNumber: string | null;
  discountAmount: string;
  vatRate: string;
  vatAmount: string;
  total: string;
  payment: {
    method: PaymentMethod;
    amount: string;
    tendered: string | null;
    changeGiven: string | null;
    providerRef: string | null;
    confirmedAt: string | null;
  } | null;
  isReprint: boolean;
  reprintLabel: string | null;
}

export function usePaySale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId, input }: { saleId: number; input: PayInput }) =>
      api<PayResult>(`/sales/${saleId}/payments`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (res) => {
      const active = res.sale.status === 'OPEN' || res.sale.status === 'PENDING_PAYMENT';
      qc.setQueryData(CURRENT_KEY, { sale: active ? res.sale : null });
      void qc.invalidateQueries({ queryKey: ['sales'] });
      void qc.invalidateQueries({ queryKey: ['shift'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useReopenPendingSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (saleId: number) =>
      api<Sale>(`/sales/${saleId}/payments/reopen`, { method: 'POST' }),
    onSuccess: (sale) => {
      qc.setQueryData(CURRENT_KEY, { sale });
      void qc.invalidateQueries({ queryKey: ['sales'] });
    },
  });
}

export function useSimulatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ providerRef, status, reason }: { providerRef: string; status: 'PAID' | 'FAILED'; reason?: string }) =>
      api<{ status: string; payment: Payment }>(`/dev/payments/${encodeURIComponent(providerRef)}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ status, reason }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sales'] });
      void qc.invalidateQueries({ queryKey: ['shift'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export const useReceipt = (saleId: number, reprint: boolean, enabled = true) =>
  useQuery({
    queryKey: ['receipt', saleId, reprint],
    queryFn: () => api<Receipt>(`/sales/${saleId}/receipt?reprint=${reprint ? 'true' : 'false'}`),
    enabled: enabled && Number.isFinite(saleId) && saleId > 0,
    retry: false,
  });
