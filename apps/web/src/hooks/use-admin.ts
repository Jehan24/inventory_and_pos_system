import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, ApiError, api } from '@/lib/api';
import { getSession } from '@/lib/session';
import type { Role } from '@/lib/roles';

export interface DailySalesReport {
  date: string;
  summary: {
    completedCount: number;
    grossSubtotal: string;
    totalDiscounts: string;
    netExVat: string;
    totalVat: string;
    netSales: string;
    estimatedCost: string;
    estimatedGrossProfit: string;
    cashlessTotal: string;
    cashlessSharePercent: string;
    avgCheckoutSeconds: number;
    voidedCount: number;
    voidedTotal: string;
    refundedCount: number;
    refundedTotal: string;
  };
  byPaymentMethod: { method: 'CASH' | 'EWALLET' | 'CARD'; count: number; total: string; sharePercent: string }[];
  byCashier: { cashierId: number; cashierName: string; salesCount: number; discounts: string; totalSales: string }[];
  byCategory: { categoryName: string; itemsSold: number; grossLineRevenue: string }[];
}

export interface InventoryReport {
  from: string;
  to: string;
  summary: {
    totalProducts: number;
    totalUnits: number;
    inStockCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalCostValue: string;
    totalRetailValue: string;
  };
  movementsSummary: { type: string; movementCount: number; netQuantity: number }[];
  lowAndOutItems: {
    id: number;
    name: string;
    categoryName: string;
    stockQty: number;
    reorderLevel: number;
    status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  }[];
  items: {
    id: number;
    name: string;
    barcode: string | null;
    sku: string | null;
    categoryName: string;
    unit: string;
    stockQty: number;
    reorderLevel: number;
    status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
    costPrice: string;
    sellingPrice: string;
    stockCostValue: string;
    stockRetailValue: string;
  }[];
}

export interface TopProductsReport {
  from: string;
  to: string;
  limit: number;
  topSelling: {
    productId: number;
    name: string;
    categoryName: string;
    currentStock: number;
    unitsSold: number;
    grossRevenue: string;
  }[];
  slowMoving: {
    productId: number;
    name: string;
    categoryName: string;
    currentStock: number;
    unitsSold: number;
    grossRevenue: string;
  }[];
}

export interface AuditLogRow {
  id: number;
  userId: number | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  user: { id: number; username: string; fullName: string; role: Role } | null;
}

export interface AuditLogPage {
  items: AuditLogRow[];
  total: number;
  page: number;
  pageSize: number;
  actions: string[];
}

export interface StoreSettings {
  id: number;
  storeName: string;
  vatRate: string;
  defaultReorderLevel: number;
  smsAlertNumber: string | null;
  updatedAt: string;
}

export interface DiscountCodeRow {
  id: number;
  code: string;
  description: string | null;
  kind: 'PERCENT' | 'FIXED';
  value: string;
  active: boolean;
  createdAt: string;
}

/** Downloads a protected CSV or PDF report using the current JWT. */
export async function downloadReport(path: string, filename: string): Promise<void> {
  const token = getSession()?.accessToken;
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(res.status, body?.error?.code ?? 'ERROR', body?.error?.message ?? res.statusText);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function useDailySalesReport(date: string, enabled = true) {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return useQuery({
    queryKey: ['reports', 'daily-sales', date],
    queryFn: () => api<DailySalesReport>(`/reports/daily-sales${q}`),
    enabled,
  });
}

export function useInventoryReport(from: string, to: string, enabled = true) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const qs = params.toString();
  return useQuery({
    queryKey: ['reports', 'inventory', from, to],
    queryFn: () => api<InventoryReport>(`/reports/inventory${qs ? `?${qs}` : ''}`),
    enabled,
  });
}

export function useTopProductsReport(from: string, to: string, limit: number, enabled = true) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return useQuery({
    queryKey: ['reports', 'top-products', from, to, limit],
    queryFn: () => api<TopProductsReport>(`/reports/top-products?${params}`),
    enabled,
  });
}

export function useAuditLogs(f: {
  search?: string;
  action?: string;
  from?: string;
  to?: string;
  page: number;
}) {
  const params = new URLSearchParams({ page: String(f.page), pageSize: '25' });
  if (f.search) params.set('search', f.search);
  if (f.action) params.set('action', f.action);
  if (f.from) params.set('from', f.from);
  if (f.to) params.set('to', f.to);
  return useQuery({
    queryKey: ['audit-logs', f],
    queryFn: () => api<AuditLogPage>(`/audit-logs?${params}`),
    placeholderData: keepPreviousData,
  });
}

export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => api<StoreSettings>('/settings') });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { storeName?: string; vatRate?: number; defaultReorderLevel?: number; smsAlertNumber?: string | null }) =>
      api<StoreSettings>('/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (s) => qc.setQueryData(['settings'], s),
  });
}

export const useDiscountCodes = () =>
  useQuery({ queryKey: ['discount-codes'], queryFn: () => api<DiscountCodeRow[]>('/discount-codes') });

export function useCreateDiscountCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; description?: string | null; kind: 'PERCENT' | 'FIXED'; value: number; active: boolean }) =>
      api<DiscountCodeRow>('/discount-codes', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['discount-codes'] }),
  });
}

export function useUpdateDiscountCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number; description?: string | null; kind?: 'PERCENT' | 'FIXED'; value?: number; active?: boolean }) =>
      api<DiscountCodeRow>(`/discount-codes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['discount-codes'] }),
  });
}
