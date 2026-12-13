import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type MovementType = 'STOCK_IN' | 'SALE' | 'VOID' | 'REFUND' | 'ADJUSTMENT';
export type AdjustmentReason = 'DAMAGED' | 'EXPIRED' | 'LOST' | 'COUNT_CORRECTION';

export const REASON_LABEL: Record<AdjustmentReason, string> = {
  DAMAGED: 'Damaged', EXPIRED: 'Expired', LOST: 'Lost', COUNT_CORRECTION: 'Count correction',
};
export const MOVEMENT_LABEL: Record<MovementType, string> = {
  STOCK_IN: 'Stock-in', SALE: 'Sale', VOID: 'Void', REFUND: 'Refund', ADJUSTMENT: 'Adjustment',
};

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }

export interface StockLevel {
  id: number; name: string; barcode: string | null; sku: string | null; brand: string | null; size: string | null;
  unit: string; stockQty: number; reorderLevel: number; status: StockStatus; category: { id: number; name: string };
}
export interface StockLevels extends Paged<StockLevel> { summary: { inStock: number; lowStock: number; outOfStock: number } }

export interface Movement {
  id: number; type: MovementType; quantity: number; balanceAfter: number; reason: AdjustmentReason | null;
  note: string | null; referenceNo: string; createdAt: string;
  product: { id: number; name: string; barcode: string | null; unit: string };
  user: { id: number; fullName: string; username: string };
}

export interface StockInInput {
  supplierId: number; deliveryDate: string; note?: string;
  items: { productId: number; quantity: number; unitCost: number }[];
}
export interface StockInResult { id: number; referenceNo: string; items: unknown[] }

export interface AdjustmentInput {
  productId: number; reason: AdjustmentReason; note: string; quantityChange?: number; countedQuantity?: number;
}
export interface AdjustmentResult {
  referenceNo: string; productName: string; quantityChange: number; balanceBefore: number; balanceAfter: number; reorderLevel: number;
}

export interface SmsLogRow {
  id: number; toNumber: string; message: string; status: 'PENDING' | 'SENT' | 'FAILED'; attempts: number;
  lastError: string | null; sentAt: string | null; createdAt: string; product: { id: number; name: string } | null;
}

export const LEVELS_PAGE = 15;

export function useStockLevels(f: { search?: string; categoryId?: number; status?: StockStatus; page: number; pageSize?: number }) {
  const params = new URLSearchParams({ page: String(f.page), pageSize: String(f.pageSize ?? LEVELS_PAGE) });
  if (f.search) params.set('search', f.search);
  if (f.categoryId) params.set('categoryId', String(f.categoryId));
  if (f.status) params.set('status', f.status);
  return useQuery({ queryKey: ['stock', 'levels', f], queryFn: () => api<StockLevels>(`/stock/levels?${params}`), placeholderData: keepPreviousData });
}

export function useMovements(f: { productId?: number; type?: MovementType; from?: string; to?: string; page: number }) {
  const params = new URLSearchParams({ page: String(f.page), pageSize: '20' });
  if (f.productId) params.set('productId', String(f.productId));
  if (f.type) params.set('type', f.type);
  if (f.from) params.set('from', f.from);
  if (f.to) params.set('to', f.to);
  return useQuery({ queryKey: ['stock', 'movements', f], queryFn: () => api<Paged<Movement>>(`/stock/movements?${params}`), placeholderData: keepPreviousData });
}

function useStockMutation<I, R>(path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => api<R>(path, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
export const useStockIn = () => useStockMutation<StockInInput, StockInResult>('/stock/in');
export const useAdjustStock = () => useStockMutation<AdjustmentInput, AdjustmentResult>('/stock/adjustments');

export const useSmsLogs = (page: number) =>
  useQuery({ queryKey: ['sms-logs', page], queryFn: () => api<Paged<SmsLogRow>>(`/sms-logs?page=${page}&pageSize=20`), placeholderData: keepPreviousData });
