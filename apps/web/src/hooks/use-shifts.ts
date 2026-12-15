import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface ShiftSummary {
  openingCash: string;
  cashPaymentsTotal: string;
  cashRefundsTotal: string;
  expectedCash: string;
  cashlessTotal: string;
  completedSalesCount: number;
  voidedOrRefundedCashCount: number;
}

export interface Shift {
  id: number;
  cashierId: number;
  status: 'OPEN' | 'CLOSED';
  openingCash: string;
  countedCash: string | null;
  expectedCash: string | null;
  difference: string | null;
  openedAt: string;
  closedAt: string | null;
  cashier: { id: number; fullName: string };
  summary: ShiftSummary;
}

export const SHIFT_KEY = ['shift', 'current'];

export const useCurrentShift = (enabled = true) =>
  useQuery({
    queryKey: SHIFT_KEY,
    queryFn: () => api<{ shift: Shift | null }>('/shifts/current'),
    enabled,
  });

export function useOpenShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (openingCash: number) =>
      api<Shift>('/shifts/open', { method: 'POST', body: JSON.stringify({ openingCash }) }),
    onSuccess: (shift) => qc.setQueryData(SHIFT_KEY, { shift }),
  });
}

export function useCloseShift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (countedCash: number) =>
      api<Shift>('/shifts/close', { method: 'POST', body: JSON.stringify({ countedCash }) }),
    onSuccess: () => qc.setQueryData(SHIFT_KEY, { shift: null }),
  });
}
