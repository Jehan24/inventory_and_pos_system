'use client';

import { useState, type FormEvent } from 'react';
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
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
} from '@/components/pos/bento';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Category, Supplier, useCategories, useSaveCategory, useSaveSupplier, useSuppliers } from '@/hooks/use-catalog';
import { errorMessage } from '@/lib/api';

function CategoryDialog({
  target,
  onClose,
  variant = 'default',
}: {
  target: Category | 'new';
  onClose: () => void;
  variant?: 'default' | 'fintech';
}) {
  const save = useSaveCategory();
  const [name, setName] = useState(target === 'new' ? '' : target.name);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await save.mutateAsync({ id: target === 'new' ? undefined : target.id, name: name.trim() });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const isFintech = variant === 'fintech';
  const DialogShell = isFintech ? FintechDialog : Dialog;
  const FieldInput = isFintech ? FintechInput : Input;

  return (
    <DialogShell open onOpenChange={(o) => !o && onClose()} title={target === 'new' ? 'New category' : 'Edit category'}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cat-name" className={isFintech ? 'text-[#CBD5E1]' : undefined}>Name</Label>
          <FieldInput id="cat-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {error && (
          <p
            role="alert"
            className={isFintech ? 'rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]' : 'text-sm text-destructive'}
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {isFintech ? (
            <>
              <FintechButton type="button" variant="ghost" onClick={onClose}>Cancel</FintechButton>
              <FintechButton type="submit" variant="primary" disabled={save.isPending}>Save</FintechButton>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>Save</Button>
            </>
          )}
        </div>
      </form>
    </DialogShell>
  );
}

function SupplierDialog({
  target,
  onClose,
  variant = 'default',
}: {
  target: Supplier | 'new';
  onClose: () => void;
  variant?: 'default' | 'fintech';
}) {
  const save = useSaveSupplier();
  const s = target === 'new' ? null : target;
  const [f, setF] = useState({ name: s?.name ?? '', contactPerson: s?.contactPerson ?? '', phone: s?.phone ?? '', email: s?.email ?? '', address: s?.address ?? '' });
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await save.mutateAsync({ id: s?.id, ...f, name: f.name.trim() });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const isFintech = variant === 'fintech';
  const DialogShell = isFintech ? FintechDialog : Dialog;
  const FieldInput = isFintech ? FintechInput : Input;

  const field = (key: keyof typeof f, label: string, type = 'text') => (
    <div className="space-y-1.5">
      <Label htmlFor={`sup-${key}`} className={isFintech ? 'text-[#CBD5E1]' : undefined}>{label}</Label>
      <FieldInput id={`sup-${key}`} type={type} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </div>
  );
  return (
    <DialogShell open onOpenChange={(o) => !o && onClose()} title={s ? 'Edit supplier' : 'New supplier'}>
      <form onSubmit={submit} className="space-y-3.5">
        {field('name', 'Name')}
        {field('contactPerson', 'Contact person')}
        {field('phone', 'Phone')}
        {field('email', 'Email', 'email')}
        {field('address', 'Address')}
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
              <FintechButton type="submit" variant="primary" disabled={save.isPending}>Save</FintechButton>
            </>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>Save</Button>
            </>
          )}
        </div>
      </form>
    </DialogShell>
  );
}

export default function CategoriesSuppliersPage() {
  const { user } = useAuth();
  const [showArchived, setShowArchived] = useState(false);
  const categories = useCategories(showArchived);
  const suppliers = useSuppliers(showArchived);
  const saveCategory = useSaveCategory();
  const saveSupplier = useSaveSupplier();
  const [catDialog, setCatDialog] = useState<Category | 'new' | null>(null);
  const [supDialog, setSupDialog] = useState<Supplier | 'new' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (user && user.role === 'CASHIER') return <p className="text-sm">You do not have access to this page.</p>;

  async function toggle(run: () => Promise<unknown>) {
    setMessage(null);
    try { await run(); } catch (err) { setMessage(errorMessage(err)); }
  }

  const isAdmin = user?.role === 'ADMIN';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  if (isAdmin || isInventory) {
    return (
      <FintechCanvas>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Categories &amp; Suppliers</h1>
              <FintechBadge tone="accent" className="tabular-nums">
                {categories.data?.length ?? 0} categories · {suppliers.data?.length ?? 0} suppliers
              </FintechBadge>
            </div>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Organize product categories and vendor contacts separately with archive controls.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#273442] bg-[#151D27] px-3.5 py-2 text-xs font-medium text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#38BDF8]"
            />
            <span>Show archived</span>
          </label>
        </div>

        {message && (
          <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]">
            {message}
          </p>
        )}

        {/* Categories Bento Card */}
        <BentoCard>
          <BentoHeader
            icon={<FintechIcon.Layers />}
            title="Categories"
            subtitle="Product classification groups and active SKU counts"
            action={
              <FintechButton size="sm" variant="primary" className="gap-1.5" onClick={() => setCatDialog('new')}>
                <FintechIcon.Plus className="h-3.5 w-3.5" />
                <span>Add category</span>
              </FintechButton>
            }
          />
          <FintechTable>
            <FintechTHead>
              <FintechTR className="hover:bg-transparent">
                <FintechTH>Name</FintechTH>
                <FintechTH>Active products</FintechTH>
                <FintechTH>Status</FintechTH>
                <FintechTH className="text-right">Actions</FintechTH>
              </FintechTR>
            </FintechTHead>
            <FintechTBody>
              {categories.data?.map((c) => (
                <FintechTR key={c.id} className={c.archived ? 'opacity-65' : ''}>
                  <FintechTD className="font-medium text-[#F1F5F9]">{c.name}</FintechTD>
                  <FintechTD className="tabular-nums text-[#CBD5E1]">{c._count?.products ?? 0}</FintechTD>
                  <FintechTD>
                    <FintechBadge tone={c.archived ? 'neutral' : 'success'}>
                      {c.archived ? 'Archived' : 'Active'}
                    </FintechBadge>
                  </FintechTD>
                  <FintechTD className="space-x-2 whitespace-nowrap text-right">
                    <FintechButton size="sm" variant="secondary" onClick={() => setCatDialog(c)}>Edit</FintechButton>
                    <FintechButton
                      size="sm"
                      variant={c.archived ? 'secondary' : 'dangerSoft'}
                      onClick={() => toggle(() => saveCategory.mutateAsync({ id: c.id, archived: !c.archived }))}
                    >
                      {c.archived ? 'Restore' : 'Archive'}
                    </FintechButton>
                  </FintechTD>
                </FintechTR>
              ))}
              {categories.data?.length === 0 && (
                <FintechTR className="hover:bg-transparent">
                  <FintechTD colSpan={4} className="py-8 text-center text-[#94A3B8]">No categories yet.</FintechTD>
                </FintechTR>
              )}
            </FintechTBody>
          </FintechTable>
        </BentoCard>

        {/* Suppliers Bento Card */}
        <BentoCard>
          <BentoHeader
            icon={<FintechIcon.Box />}
            title="Suppliers"
            subtitle="Vendor contact directory for stock deliveries"
            action={
              <FintechButton size="sm" variant="primary" className="gap-1.5" onClick={() => setSupDialog('new')}>
                <FintechIcon.Plus className="h-3.5 w-3.5" />
                <span>Add supplier</span>
              </FintechButton>
            }
          />
          <FintechTable>
            <FintechTHead>
              <FintechTR className="hover:bg-transparent">
                <FintechTH>Name</FintechTH>
                <FintechTH>Contact</FintechTH>
                <FintechTH>Phone</FintechTH>
                <FintechTH>Status</FintechTH>
                <FintechTH className="text-right">Actions</FintechTH>
              </FintechTR>
            </FintechTHead>
            <FintechTBody>
              {suppliers.data?.map((s) => (
                <FintechTR key={s.id} className={s.archived ? 'opacity-65' : ''}>
                  <FintechTD className="font-medium text-[#F1F5F9]">{s.name}</FintechTD>
                  <FintechTD className="text-[#CBD5E1]">{s.contactPerson ?? '—'}</FintechTD>
                  <FintechTD className="font-mono text-xs text-[#94A3B8]">{s.phone ?? '—'}</FintechTD>
                  <FintechTD>
                    <FintechBadge tone={s.archived ? 'neutral' : 'success'}>
                      {s.archived ? 'Archived' : 'Active'}
                    </FintechBadge>
                  </FintechTD>
                  <FintechTD className="space-x-2 whitespace-nowrap text-right">
                    <FintechButton size="sm" variant="secondary" onClick={() => setSupDialog(s)}>Edit</FintechButton>
                    <FintechButton
                      size="sm"
                      variant={s.archived ? 'secondary' : 'dangerSoft'}
                      onClick={() => toggle(() => saveSupplier.mutateAsync({ id: s.id, archived: !s.archived }))}
                    >
                      {s.archived ? 'Restore' : 'Archive'}
                    </FintechButton>
                  </FintechTD>
                </FintechTR>
              ))}
              {suppliers.data?.length === 0 && (
                <FintechTR className="hover:bg-transparent">
                  <FintechTD colSpan={5} className="py-8 text-center text-[#94A3B8]">No suppliers yet.</FintechTD>
                </FintechTR>
              )}
            </FintechTBody>
          </FintechTable>
        </BentoCard>

        {catDialog && <CategoryDialog key={catDialog === 'new' ? 'new' : catDialog.id} target={catDialog} onClose={() => setCatDialog(null)} variant="fintech" />}
        {supDialog && <SupplierDialog key={supDialog === 'new' ? 'new' : supDialog.id} target={supDialog} onClose={() => setSupDialog(null)} variant="fintech" />}
      </FintechCanvas>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Categories &amp; Suppliers</h1>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
        </label>
      </div>
      {message && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{message}</p>}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Categories</CardTitle>
          <Button size="sm" onClick={() => setCatDialog('new')}>Add category</Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>Name</TH><TH>Active products</TH><TH>Status</TH><TH /></TR></THead>
            <TBody>
              {categories.data?.map((c) => (
                <TR key={c.id}>
                  <TD className="font-medium">{c.name}</TD>
                  <TD>{c._count?.products ?? 0}</TD>
                  <TD><Badge tone={c.archived ? 'gray' : 'green'}>{c.archived ? 'Archived' : 'Active'}</Badge></TD>
                  <TD className="space-x-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => setCatDialog(c)}>Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => toggle(() => saveCategory.mutateAsync({ id: c.id, archived: !c.archived }))}>
                      {c.archived ? 'Restore' : 'Archive'}
                    </Button>
                  </TD>
                </TR>
              ))}
              {categories.data?.length === 0 && <TR><TD colSpan={4} className="text-muted-foreground">No categories yet.</TD></TR>}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Suppliers</CardTitle>
          <Button size="sm" onClick={() => setSupDialog('new')}>Add supplier</Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <THead><TR><TH>Name</TH><TH>Contact</TH><TH>Phone</TH><TH>Status</TH><TH /></TR></THead>
            <TBody>
              {suppliers.data?.map((s) => (
                <TR key={s.id}>
                  <TD className="font-medium">{s.name}</TD>
                  <TD>{s.contactPerson ?? '—'}</TD>
                  <TD>{s.phone ?? '—'}</TD>
                  <TD><Badge tone={s.archived ? 'gray' : 'green'}>{s.archived ? 'Archived' : 'Active'}</Badge></TD>
                  <TD className="space-x-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => setSupDialog(s)}>Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => toggle(() => saveSupplier.mutateAsync({ id: s.id, archived: !s.archived }))}>
                      {s.archived ? 'Restore' : 'Archive'}
                    </Button>
                  </TD>
                </TR>
              ))}
              {suppliers.data?.length === 0 && <TR><TD colSpan={5} className="text-muted-foreground">No suppliers yet.</TD></TR>}
            </TBody>
          </Table>
        </CardContent>
      </Card>

      {catDialog && <CategoryDialog key={catDialog === 'new' ? 'new' : catDialog.id} target={catDialog} onClose={() => setCatDialog(null)} />}
      {supDialog && <SupplierDialog key={supDialog === 'new' ? 'new' : supDialog.id} target={supDialog} onClose={() => setSupDialog(null)} />}
    </div>
  );
}
