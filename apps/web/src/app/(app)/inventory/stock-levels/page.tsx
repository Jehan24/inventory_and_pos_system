'use client';

import { useEffect, useState } from 'react';
import { StockBadge } from '@/components/stock-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useCategories } from '@/hooks/use-catalog';
import { LEVELS_PAGE, StockStatus, useStockLevels } from '@/hooks/use-inventory';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function StockLevelsPage() {
  const categories = useCategories();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<StockStatus | ''>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError, error } = useStockLevels({
    search: search || undefined, categoryId: categoryId ? Number(categoryId) : undefined, status: status || undefined, page,
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / LEVELS_PAGE)) : 1;

  const chip = (value: StockStatus | '', label: string, count: number | undefined, tone: string) => (
    <button
      type="button"
      onClick={() => { setStatus(value); setPage(1); }}
      className={cn('rounded-lg border px-4 py-2 text-left text-sm', tone, status === value && 'ring-2 ring-ring')}
    >
      <div className="text-xs">{label}</div>
      <div className="text-xl font-semibold">{count ?? '—'}</div>
    </button>
  );
  const s = data?.summary;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Stock Levels</h1>

      <div className="flex flex-wrap gap-3">
        {chip('', 'All active products', s ? s.inStock + s.lowStock + s.outOfStock : undefined, 'bg-background')}
        {chip('IN_STOCK', 'In Stock', s?.inStock, 'bg-green-50 text-green-900')}
        {chip('LOW_STOCK', 'Low Stock', s?.lowStock, 'bg-orange-50 text-orange-900')}
        {chip('OUT_OF_STOCK', 'Out of Stock', s?.outOfStock, 'bg-red-50 text-red-900')}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input className="max-w-xs" placeholder="Search name, barcode, SKU, brand…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <Select className="max-w-[12rem]" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Product</TH><TH>Barcode / SKU</TH><TH>Category</TH><TH className="text-right">In stock</TH><TH className="text-right">Reorder level</TH><TH>Status</TH></TR></THead>
              <TBody>
                {data.items.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                    </TD>
                    <TD>{p.barcode ?? p.sku ?? '—'}</TD>
                    <TD>{p.category.name}</TD>
                    <TD className="text-right font-medium">{p.stockQty} {p.unit}</TD>
                    <TD className="text-right">{p.reorderLevel}</TD>
                    <TD><StockBadge status={p.status} /></TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No products match.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {data && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{data.total} product(s)</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {totalPages}</span>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
