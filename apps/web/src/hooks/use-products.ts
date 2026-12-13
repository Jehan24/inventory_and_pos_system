import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Product {
  id: number;
  name: string;
  barcode: string | null;
  sku: string | null;
  brand: string | null;
  size: string | null;
  categoryId: number;
  supplierId: number | null;
  unit: string;
  costPrice?: string; // absent for cashiers
  sellingPrice: string;
  stockQty: number;
  reorderLevel: number;
  archived: boolean;
  category: { id: number; name: string };
  supplier: { id: number; name: string } | null;
}

export interface ProductPage { items: Product[]; total: number; page: number; pageSize: number }
export interface ProductFilters { search?: string; categoryId?: number; includeArchived?: boolean; page: number }

export interface ProductInput {
  name?: string;
  barcode?: string | null;
  sku?: string | null;
  brand?: string | null;
  size?: string | null;
  categoryId?: number;
  supplierId?: number | null;
  unit?: string;
  costPrice?: number;
  sellingPrice?: number;
  reorderLevel?: number;
  archived?: boolean;
}

export interface BarcodeLookup {
  barcode: string;
  found: boolean;
  source: 'existing' | 'cache' | 'api' | 'none' | 'unavailable';
  message: string;
  name: string | null;
  brand: string | null;
  size: string | null;
  category: string | null;
  existingProduct?: { id: number; name: string; archived: boolean };
}

export const PAGE_SIZE = 15;

export function useProducts(f: ProductFilters) {
  const params = new URLSearchParams({ page: String(f.page), pageSize: String(PAGE_SIZE) });
  if (f.search) params.set('search', f.search);
  if (f.categoryId) params.set('categoryId', String(f.categoryId));
  if (f.includeArchived) params.set('includeArchived', 'true');
  return useQuery({
    queryKey: ['products', f],
    queryFn: () => api<ProductPage>(`/products?${params}`),
    placeholderData: keepPreviousData,
  });
}

export function useSaveProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: ProductInput & { id?: number }) =>
      api<Product>(id ? `/products/${id}` : '/products', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['categories'] }); // product counts
    },
  });
}

export const useBarcodeLookup = () =>
  useMutation({ mutationFn: (barcode: string) => api<BarcodeLookup>(`/products/lookup/${encodeURIComponent(barcode)}`) });

/** Small result list for pickers (stock-in, adjustments). Typing or scanning a barcode both work. */
export function useProductSearch(term: string) {
  const t = term.trim();
  return useQuery({
    queryKey: ['products', 'picker', t],
    queryFn: () => api<ProductPage>(`/products?pageSize=8&search=${encodeURIComponent(t)}`),
    enabled: t.length >= 1,
  });
}
