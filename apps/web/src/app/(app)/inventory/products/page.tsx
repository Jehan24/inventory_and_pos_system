'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechDialog,
  FintechIcon,
  FintechInput,
  FintechSelect,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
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

function ProductDialog({
  product,
  onClose,
  variant = 'default',
}: {
  product: Product | null;
  onClose: () => void;
  variant?: 'default' | 'fintech';
}) {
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

  const isFintech = variant === 'fintech';
  const DialogShell = isFintech ? FintechDialog : Dialog;
  const FieldInput = isFintech ? FintechInput : Input;
  const FieldSelect = isFintech ? FintechSelect : Select;
  const labelClass = isFintech ? 'text-[#CBD5E1]' : undefined;

  const text = (key: keyof typeof f, label: string, extra: { type?: string; inputMode?: 'decimal' | 'numeric'; placeholder?: string } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${key}`} className={labelClass}>{label}</Label>
      <FieldInput id={`p-${key}`} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...extra} />
    </div>
  );

  return (
    <DialogShell
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title={product ? `Edit ${product.name}` : 'New product'}
      description="Stock quantity is changed through Stock-In and Adjustments, not here."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className={isFintech ? 'space-y-2 rounded-xl border border-[#273442] bg-[#1B2633] p-3.5' : 'space-y-1.5'}>
          <Label htmlFor="p-barcode" className={labelClass}>Barcode (scan or type)</Label>
          <div className="flex gap-2">
            <FieldInput
              id="p-barcode" autoFocus={!product} inputMode="numeric" value={f.barcode}
              onChange={(e) => setF({ ...f, barcode: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void runLookup(); } }}
            />
            {isFintech ? (
              <FintechButton type="button" variant="secondary" disabled={lookup.isPending} onClick={runLookup}>
                {lookup.isPending ? 'Looking up…' : 'Look up'}
              </FintechButton>
            ) : (
              <Button type="button" variant="outline" disabled={lookup.isPending} onClick={runLookup}>
                {lookup.isPending ? 'Looking up…' : 'Look up'}
              </Button>
            )}
          </div>
          {lookupMsg && (
            <p
              className={
                isFintech
                  ? `text-xs ${lookupMsg.tone === 'ok' ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`
                  : `text-xs ${lookupMsg.tone === 'ok' ? 'text-green-700' : 'text-orange-700'}`
              }
            >
              {lookupMsg.text}
            </p>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {text('sku', 'SKU (optional if barcode given)')}
          {text('name', 'Product name')}
          {text('brand', 'Brand')}
          {text('size', 'Size / quantity (e.g. 155 g)')}
          <div className="space-y-1.5">
            <Label htmlFor="p-cat" className={labelClass}>Category</Label>
            <FieldSelect id="p-cat" value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              <option value="">Select…</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </FieldSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-sup" className={labelClass}>Supplier</Label>
            <FieldSelect id="p-sup" value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>
              <option value="">None</option>
              {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </FieldSelect>
          </div>
          {text('unit', 'Unit (pc, can, kg…)')}
          {text('reorderLevel', 'Reorder level', { inputMode: 'numeric', placeholder: 'Default from settings' })}
          {text('costPrice', 'Cost price (₱)', { inputMode: 'decimal' })}
          {text('sellingPrice', 'Selling price (₱)', { inputMode: 'decimal' })}
        </div>
        {categories.data?.length === 0 && (
          <p className={isFintech ? 'text-xs text-[#F59E0B]' : 'text-xs text-orange-700'}>
            No categories yet. Add one in Categories &amp; Suppliers first.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className={isFintech ? 'rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]' : 'text-sm text-destructive'}
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          {isFintech ? (
            <>
              <FintechButton type="button" variant="ghost" onClick={onClose}>Cancel</FintechButton>
              <FintechButton type="submit" variant="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save product'}</FintechButton>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save product'}</Button>
            </>
          )}
        </div>
      </form>
    </DialogShell>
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
  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  if (isAdmin || isInventory) {
    return (
      <FintechCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Products</h1>
              {data && (
                <FintechBadge tone="accent" className="tabular-nums">
                  {data.total} product{data.total === 1 ? '' : 's'}
                </FintechBadge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Manage catalog identifiers, categories, cost &amp; selling prices, and archive status.
            </p>
          </div>
          <FintechButton variant="primary" className="gap-2" onClick={() => setDialog({ product: null })}>
            <FintechIcon.Plus />
            <span>New product</span>
          </FintechButton>
        </div>

        {/* Search & Filters Bento Card */}
        <BentoCard className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative w-full sm:max-w-sm">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                  <FintechIcon.Search />
                </span>
                <FintechInput
                  className="h-10 pl-10 pr-14 text-sm"
                  placeholder="Search name, barcode, SKU, brand…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-0.5 text-xs font-medium text-[#94A3B8] hover:bg-[#1B2633] hover:text-[#F1F5F9]"
                  >
                    Clear
                  </button>
                )}
              </div>

              <FintechSelect
                className="h-10 w-full sm:max-w-[13rem]"
                value={categoryId}
                onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
              >
                <option value="">All categories</option>
                {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </FintechSelect>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#273442] bg-[#1B2633] px-3.5 py-2 text-xs font-medium text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => { setIncludeArchived(e.target.checked); setPage(1); }}
                className="accent-[#38BDF8]"
              />
              <span>Show archived</span>
            </label>
          </div>
        </BentoCard>

        {message && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
            {message}
          </p>
        )}

        {/* Product Table Bento Card */}
        <BentoCard>
          <BentoHeader
            icon={<FintechIcon.Box />}
            title="Product Catalog"
            subtitle="Stock quantity is updated through Stock-In and Adjustments"
            action={
              data && (
                <span className="text-xs tabular-nums text-[#94A3B8]">
                  Page {page} of {totalPages}
                </span>
              )
            }
          />
          <div>
            {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
            {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errorMessage(error)}</p>}
            {data && (
              <FintechTable>
                <FintechTHead>
                  <FintechTR className="hover:bg-transparent">
                    <FintechTH>Product</FintechTH>
                    <FintechTH>Barcode / SKU</FintechTH>
                    <FintechTH>Category</FintechTH>
                    <FintechTH className="text-right">Cost</FintechTH>
                    <FintechTH className="text-right">Price</FintechTH>
                    <FintechTH className="text-right">Stock</FintechTH>
                    <FintechTH className="text-right">Reorder</FintechTH>
                    <FintechTH className="text-right">Actions</FintechTH>
                  </FintechTR>
                </FintechTHead>
                <FintechTBody>
                  {data.items.map((p) => (
                    <FintechTR key={p.id} className={p.archived ? 'opacity-55' : ''}>
                      <FintechTD>
                        <div className="flex flex-wrap items-center gap-2 font-medium text-[#F1F5F9]">
                          <span>{p.name}</span>
                          {p.archived && <FintechBadge tone="neutral">Archived</FintechBadge>}
                        </div>
                        <div className="text-xs text-[#94A3B8]">{[p.brand, p.size].filter(Boolean).join(' · ')}</div>
                      </FintechTD>
                      <FintechTD>
                        <div className="font-mono text-xs text-[#F1F5F9]">{p.barcode ?? '—'}</div>
                        <div className="font-mono text-[11px] text-[#94A3B8]">{p.sku ?? ''}</div>
                      </FintechTD>
                      <FintechTD>
                        <FintechBadge tone="neutral">{p.category.name}</FintechBadge>
                      </FintechTD>
                      <FintechTD className="text-right tabular-nums text-[#94A3B8]">{formatPeso(p.costPrice)}</FintechTD>
                      <FintechTD className="text-right font-semibold tabular-nums text-[#38BDF8]">{formatPeso(p.sellingPrice)}</FintechTD>
                      <FintechTD
                        className={
                          p.stockQty <= 0
                            ? 'text-right font-semibold tabular-nums text-[#EF4444]'
                            : p.stockQty <= p.reorderLevel
                              ? 'text-right font-semibold tabular-nums text-[#F59E0B]'
                              : 'text-right tabular-nums text-[#F1F5F9]'
                        }
                      >
                        {p.stockQty} {p.unit}
                      </FintechTD>
                      <FintechTD className="text-right tabular-nums text-[#94A3B8]">{p.reorderLevel}</FintechTD>
                      <FintechTD className="space-x-2 whitespace-nowrap text-right">
                        <FintechButton size="sm" variant="secondary" onClick={() => setDialog({ product: p })}>Edit</FintechButton>
                        <FintechButton size="sm" variant={p.archived ? 'secondary' : 'dangerSoft'} onClick={() => toggleArchive(p)}>
                          {p.archived ? 'Restore' : 'Archive'}
                        </FintechButton>
                      </FintechTD>
                    </FintechTR>
                  ))}
                  {data.items.length === 0 && (
                    <FintechTR className="hover:bg-transparent">
                      <FintechTD colSpan={8} className="py-10 text-center text-[#94A3B8]">No products found.</FintechTD>
                    </FintechTR>
                  )}
                </FintechTBody>
              </FintechTable>
            )}
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
              <span className="tabular-nums">{data.total} product(s)</span>
              <div className="flex items-center gap-2">
                <FintechButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</FintechButton>
                <span className="px-1 tabular-nums">Page {page} of {totalPages}</span>
                <FintechButton size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</FintechButton>
              </div>
            </div>
          )}
        </BentoCard>

        {dialog && <ProductDialog key={dialog.product?.id ?? 'new'} product={dialog.product} onClose={() => setDialog(null)} variant="fintech" />}
      </FintechCanvas>
    );
  }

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
