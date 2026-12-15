import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type SaleStatus = 'OPEN' | 'HELD' | 'PENDING_PAYMENT' | 'COMPLETED' | 'VOIDED' | 'REFUNDED';
export type DiscountKind = 'SENIOR_CITIZEN' | 'PWD' | 'CODE';
export type PaymentMethod = 'CASH' | 'EWALLET' | 'CARD';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED';

export interface SaleItem {
  id: number; productId: number; productName: string; barcode: string | null;
  unitPrice: string; quantity: number; lineTotal: string;
}
export interface Payment {
  id: number; method: PaymentMethod; amount: string;
  tendered: string | null; changeGiven: string | null;
  status: PaymentStatus; providerRef: string | null; checkoutUrl: string | null;
  failureReason: string | null; confirmedAt: string | null; createdAt: string;
}
export interface StockWarning {
  productId: number; name: string | null; requested: number; available: number;
  status: 'OK' | 'EXCEEDS_STOCK' | 'OUT_OF_STOCK' | 'NOT_FOUND' | 'ARCHIVED'; blocked: boolean; message: string | null;
}
export interface Sale {
  id: number; transactionNo: string; status: SaleStatus; shiftId?: number | null;
  subtotal: string; discountType: DiscountKind | null; discountIdNumber: string | null; discountAmount: string;
  vatRate: string; vatAmount: string; total: string;
  heldAt: string | null; completedAt: string | null; createdAt: string;
  items: SaleItem[];
  payments?: Payment[];
  discountCode: { code: string; description: string | null; kind: 'PERCENT' | 'FIXED'; value: string } | null;
  warnings?: StockWarning[]; notices?: string[];
}
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export type SaleAction =
  | { action: 'ADD_ITEM'; productId: number; quantity?: number }
  | { action: 'SET_QUANTITY'; productId: number; quantity: number }
  | { action: 'REMOVE_ITEM'; productId: number }
  | { action: 'CLEAR_ITEMS' }
  | { action: 'APPLY_ID_DISCOUNT'; discountType: 'SENIOR_CITIZEN' | 'PWD'; idNumber: string }
  | { action: 'APPLY_CODE'; code: string }
  | { action: 'REMOVE_DISCOUNT' }
  | { action: 'HOLD' }
  | { action: 'RESUME' }
  | { action: 'CANCEL' };

export type VoidRequestType = 'VOID' | 'REFUND';
export type VoidRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface VoidRequest {
  id: number; saleId: number; type: VoidRequestType; reason: string; status: VoidRequestStatus;
  decisionNote: string | null; createdAt: string; decidedAt: string | null;
  sale: { id: number; transactionNo: string; total: string; status: SaleStatus };
  requestedBy: { id: number; fullName: string };
  decidedBy: { id: number; fullName: string } | null;
  manualProviderRefund?: boolean;
}

export const CURRENT_KEY = ['sale', 'current'];

export const useCurrentSale = () =>
  useQuery({ queryKey: CURRENT_KEY, queryFn: () => api<{ sale: Sale | null }>('/sales/current') });

export function useCreateSale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<Sale>('/sales', { method: 'POST' }),
    onSuccess: (sale) => qc.setQueryData(CURRENT_KEY, { sale }),
  });
}

/** One cart action. The server returns the whole updated sale, which replaces the cached cart. */
export function useSaleAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: number; action: SaleAction }) =>
      api<Sale>(`/sales/${id}`, { method: 'PATCH', body: JSON.stringify(action) }),
    onSuccess: (sale) => {
      const active = sale.status === 'OPEN' || sale.status === 'PENDING_PAYMENT';
      qc.setQueryData(CURRENT_KEY, { sale: active ? sale : null });
      void qc.invalidateQueries({ queryKey: ['sales'] });
    },
  });
}

export const useSales = (status: SaleStatus | '', page: number) =>
  useQuery({
    queryKey: ['sales', status, page],
    queryFn: () => api<Paged<Sale>>(`/sales?page=${page}&pageSize=15${status ? `&status=${status}` : ''}`),
    placeholderData: keepPreviousData,
  });

export function useRequestVoid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ saleId, type, reason }: { saleId: number; type: VoidRequestType; reason: string }) =>
      api<VoidRequest>(`/sales/${saleId}/void-requests`, { method: 'POST', body: JSON.stringify({ type, reason }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['void-requests'] }),
  });
}

export const useVoidRequests = (status: VoidRequestStatus | '', page: number) =>
  useQuery({
    queryKey: ['void-requests', status, page],
    queryFn: () => api<Paged<VoidRequest>>(`/void-requests?page=${page}&pageSize=20${status ? `&status=${status}` : ''}`),
    placeholderData: keepPreviousData,
  });

export function useDecideVoid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: number; decision: 'APPROVE' | 'REJECT'; note?: string }) =>
      api<VoidRequest>(`/void-requests/${id}`, { method: 'PATCH', body: JSON.stringify({ decision, note }) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['void-requests'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['shift'] });
    },
  });
}
