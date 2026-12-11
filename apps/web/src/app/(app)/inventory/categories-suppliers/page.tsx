'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Category, Supplier, useCategories, useSaveCategory, useSaveSupplier, useSuppliers } from '@/hooks/use-catalog';
import { errorMessage } from '@/lib/api';

function CategoryDialog({ target, onClose }: { target: Category | 'new'; onClose: () => void }) {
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
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={target === 'new' ? 'New category' : 'Edit category'}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5"><Label htmlFor="cat-name">Name</Label><Input id="cat-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function SupplierDialog({ target, onClose }: { target: Supplier | 'new'; onClose: () => void }) {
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
  const field = (key: keyof typeof f, label: string, type = 'text') => (
    <div className="space-y-1.5">
      <Label htmlFor={`sup-${key}`}>{label}</Label>
      <Input id={`sup-${key}`} type={type} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={s ? 'Edit supplier' : 'New supplier'}>
      <form onSubmit={submit} className="space-y-3">
        {field('name', 'Name')}
        {field('contactPerson', 'Contact person')}
        {field('phone', 'Phone')}
        {field('email', 'Email', 'email')}
        {field('address', 'Address')}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={save.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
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
