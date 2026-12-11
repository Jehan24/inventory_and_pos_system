import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Category { id: number; name: string; archived: boolean; _count?: { products: number } }
export interface Supplier {
  id: number; name: string; contactPerson: string | null; phone: string | null;
  email: string | null; address: string | null; archived: boolean;
}
export type SupplierInput = Partial<Pick<Supplier, 'name' | 'contactPerson' | 'phone' | 'email' | 'address' | 'archived'>>;

const qs = (includeArchived: boolean) => (includeArchived ? '?includeArchived=true' : '');

export const useCategories = (includeArchived = false) =>
  useQuery({ queryKey: ['categories', includeArchived], queryFn: () => api<Category[]>(`/categories${qs(includeArchived)}`) });

export const useSuppliers = (includeArchived = false) =>
  useQuery({ queryKey: ['suppliers', includeArchived], queryFn: () => api<Supplier[]>(`/suppliers${qs(includeArchived)}`) });

export function useSaveCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: number; name?: string; archived?: boolean }) =>
      api<Category>(id ? `/categories/${id}` : '/categories', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  });
}

export function useSaveSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: SupplierInput & { id?: number }) =>
      api<Supplier>(id ? `/suppliers/${id}` : '/suppliers', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suppliers'] }),
  });
}
