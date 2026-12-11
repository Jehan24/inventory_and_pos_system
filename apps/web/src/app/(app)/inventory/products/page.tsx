'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useCategories, useSuppliers } from '@/hooks/use-catalog';
import { PAGE_SIZE, Product, ProductInput, useBarcodeLookup, useProducts, useSaveProduct } from '@/hooks/use-products';
import { errorMessage } from '@/lib/api';
import { formatPeso } from '@/lib/format';

const num = (s: string) => (s.trim() === '' ? NaN : Number(s));

function ProductDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const categories = useCategories();
  const suppliers = useSuppliers();
  const save = useSaveProduct();
  const lookup = useBarcodeLookup();
  const [f, setF] = useState({
    barcode: product?.barcode ?? '',
    sku: product?.sku ?? '',
    name: product?.name ?? '',
    brand: product?.brand ?? '',
    size: product?.size ?? '',
    categoryId: product ? String(product.categoryId) : '',
    supplierId: product?.supplierId ? String(product.supplierId) : '',
    unit: product?.unit ?? 'pc',
    costPrice: product?.costPrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    reorderLevel: product ? String(product.reorderLevel) : '',
  });
  const [error, setError] = useState<string | null>(null);
  const [lookupMsg, setLookupMsg] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  async function runLookup() {
    const code = f.barcode.trim();
    if (!code) return setLookupMsg({ text: 'Enter or scan a barcode first.', tone: 'warn' });
    try {
      const r = await lookup.mutateAsync(code);
      if (r.found) {
        setF((p) => ({ ...p, name: p.name || r.name || '', brand: p.brand || r.brand || '', size: p.size || r.size || '' }));
        setLookupMsg({ text: `Details filled in${r.category ? ` (category hint: ${r.category})` : ''}. Please review.`, tone: 'ok' });
      } else {
        setLookupMsg({ text: r.message, tone: 'warn' });
      }
    } catch (err) {
      setLookupMsg({ text: errorMessage(err), tone: 'warn' });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const body: ProductInput = {
      name: f.name.trim(),
      barcode: f.barcode.trim() || null,
      sku: f.sku.trim() || null,
      brand: f.brand.trim() || null,
      size: f.size.trim() || null,
      categoryId: Number(f.categoryId),
      supplierId: f.supplierId ? Number(f.supplierId) : null,
      unit: f.unit.trim(),
      costPrice: num(f.costPrice),
      sellingPrice: num(f.sellingPrice),
    };
    if (!body.name) return setError('Name is required');
    if (!body.barcode && !body.sku) return setError('Provide a barcode or an SKU');
    if (!f.categoryId) return setError('Choose a category');
    if (Number.isNaN(body.costPrice) || Number.isNaN(body.sellingPrice)) return setError('Enter the cost price and selling price');
    if (f.reorderLevel.trim() !== '') body.reorderLevel = Number(f.reorderLevel);
    try {
      await save.mutateAsync({ id: product?.id, ...body });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const text = (key: keyof typeof f, label: string, extra: { type?: string; inputMode?: 'decimal' | 'numeric'; placeholder?: string } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${key}`}>{label}</Label>
      <Input id={`p-${key}`} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...extra} />
    </div>
  );

  return (
    <Dialog open wide onOpenChange={(o) => !o && onClose()} title={product ? `Edit ${product.name}` : 'New product'}
      description="Stock quantity is changed through Stock-In and Adjustments, not here.">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="p-barcode">Barcode (scan or type)</Label>
          <div className="flex gap-2">
            <Input
              id="p-barcode" autoFocus={!product} inputMode="numeric" value={f.barcode}
              onChange={(e) => setF({ ...f, barcode: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void runLookup(); } }}
            />
            <Button type="button" variant="outline" disabled={lookup.isPending} onClick={runLookup}>
              {lookup.isPending ? 'Looking up…' : 'Look up'}
            </Button>
          </div>
          {lookupMsg && <p className={`text-xs ${lookupMsg.tone === 'ok' ? 'text-green-700' : 'text-orange-700'}`}>{lookupMsg.text}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('sku', 'SKU (optional if barcode given)')}
          {text('name', 'Product name')}
          {text('brand', 'Brand')}
          {text('size', 'Size / quantity (e.g. 155 g)')}
          <div className="space-y-1.5">
            <Label htmlFor="p-cat">Category</Label>
            <Select id="p-cat" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              <option value="">Select…</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-sup">Supplier</Label>
            <Select id="p-sup" value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>
              <option value="">None</option>
              {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
          {text('unit', 'Unit (pc, can, kg…)')}
          {text('reorderLevel', 'Reorder level', { inputMode: 'numeric', placeholder: 'Default from settings' })}
          {text('costPrice', 'Cost price (₱)', { inputMode: 'decimal' })}
          {text('sellingPrice', 'Selling price (₱)', { inputMode: 'decimal' })}
        </div>
        {categories.data?.length === 0 && <p className="text-xs text-orange-700">No categories yet. Add one in Categories &amp; Suppliers first.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save product'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function ProductsPage() {
  const { user } = useAuth();
  const categories = useCategories();
  const save = useSaveProduct();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{ product: Product | null } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError, error } = useProducts({
    search: search || undefined,
    categoryId: categoryId ? Number(categoryId) : undefined,
    includeArchived,
    page,
  });

  if (user && user.role === 'CASHIER') return <p className="text-sm">You do not have access to this page.</p>;

  async function toggleArchive(p: Product) {
    setMessage(null);
    if (!p.archived && !window.confirm(`Archive "${p.name}"? It will no longer be sellable. History is kept.`)) return;
    try { await save.mutateAsync({ id: p.id, archived: !p.archived }); } catch (err) { setMessage(errorMessage(err)); }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Products</h1>
        <Button onClick={() => setDialog({ product: null })}>New product</Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input className="max-w-xs" placeholder="Search name, barcode, SKU, brand…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <Select className="max-w-[12rem]" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeArchived} onChange={(e) => { setIncludeArchived(e.target.checked); setPage(1); }} /> Show archived
        </label>
      </div>

      {message && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{message}</p>}

      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead>
                <TR><TH>Product</TH><TH>Barcode / SKU</TH><TH>Category</TH><TH className="text-right">Cost</TH><TH className="text-right">Price</TH><TH className="text-right">Stock</TH><TH className="text-right">Reorder</TH><TH /></TR>
              </THead>
              <TBody>
                {data.items.map((p) => (
                  <TR key={p.id} className={p.archived ? 'opacity-60' : ''}>
                    <TD>
                      <div className="font-medium">{p.name}{p.archived && <Badge className="ml-2">Archived</Badge>}</div>
                      <div className="text-xs text-muted-foreground">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                    </TD>
                    <TD><div>{p.barcode ?? '—'}</div><div className="text-xs text-muted-foreground">{p.sku ?? ''}</div></TD>
                    <TD>{p.category.name}</TD>
                    <TD className="text-right">{formatPeso(p.costPrice)}</TD>
                    <TD className="text-right">{formatPeso(p.sellingPrice)}</TD>
                    <TD className="text-right">{p.stockQty} {p.unit}</TD>
                    <TD className="text-right">{p.reorderLevel}</TD>
                    <TD className="space-x-2 whitespace-nowrap text-right">
                      <Button size="sm" variant="outline" onClick={() => setDialog({ product: p })}>Edit</Button>
                      <Button size="sm" variant="outline" onClick={() => toggleArchive(p)}>{p.archived ? 'Restore' : 'Archive'}</Button>
                    </TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={8} className="text-muted-foreground">No products found.</TD></TR>}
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

      {dialog && <ProductDialog key={dialog.product?.id ?? 'new'} product={dialog.product} onClose={() => setDialog(null)} />}
    </div>
  );
}
