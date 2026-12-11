'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { ApiError } from '@/lib/api';
import { ALL_ROLES, ROLE_LABEL, type Role } from '@/lib/roles';
import { passwordSchema, usernameSchema } from '@/lib/validation';
import { StaffUser, useCreateUser, useUpdateUser, useUsers } from '@/hooks/use-users';

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

function CreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateUser();
  const [f, setF] = useState({ username: '', fullName: '', role: 'CASHIER' as Role, password: '' });
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const u = usernameSchema.safeParse(f.username);
    const p = passwordSchema.safeParse(f.password);
    if (!u.success) return setError(u.error.issues[0].message);
    if (f.fullName.trim().length < 2) return setError('Full name is required');
    if (!p.success) return setError(p.error.issues[0].message);
    try {
      await create.mutateAsync({ ...f, username: u.data, fullName: f.fullName.trim() });
      setF({ username: '', fullName: '', role: 'CASHIER', password: '' });
      setError(null);
      onClose();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="New staff account" description="The user must change this temporary password at first login.">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5"><Label htmlFor="c-name">Full name</Label><Input id="c-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="c-user">Username</Label><Input id="c-user" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="c-role">Role</Label>
          <Select id="c-role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="c-pass">Temporary password</Label><Input id="c-pass" type="text" autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={create.isPending}>Create</Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditDialog({ target, isSelf, onClose }: { target: StaffUser | null; isSelf: boolean; onClose: () => void }) {
  const update = useUpdateUser();
  const [f, setF] = useState<{ fullName: string; role: Role; isActive: boolean; resetPassword: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<number | null>(null);

  if (target && key !== target.id) {
    setKey(target.id);
    setF({ fullName: target.fullName, role: target.role, isActive: target.isActive, resetPassword: '' });
    setError(null);
  }
  if (!target || !f) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!target || !f) return;
    const body: Record<string, unknown> = {};
    if (f.fullName.trim() !== target.fullName) body.fullName = f.fullName.trim();
    if (f.role !== target.role) body.role = f.role;
    if (f.isActive !== target.isActive) body.isActive = f.isActive;
    if (f.resetPassword) {
      const p = passwordSchema.safeParse(f.resetPassword);
      if (!p.success) return setError(p.error.issues[0].message);
      body.resetPassword = f.resetPassword;
    }
    if (Object.keys(body).length === 0) return onClose();
    try {
      await update.mutateAsync({ id: target.id, ...body });
      setKey(null);
      onClose();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) { setKey(null); onClose(); } }} title={`Edit ${target.username}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5"><Label htmlFor="e-name">Full name</Label><Input id="e-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="e-role">Role</Label>
          <Select id="e-role" disabled={isSelf} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" disabled={isSelf} checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />
          Account active
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="e-reset">Reset password (optional)</Label>
          <Input id="e-reset" type="text" autoComplete="off" placeholder="New temporary password" value={f.resetPassword} onChange={(e) => setF({ ...f, resetPassword: e.target.value })} />
        </div>
        {isSelf && <p className="text-xs text-muted-foreground">You cannot change your own role or deactivate yourself.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => { setKey(null); onClose(); }}>Cancel</Button>
          <Button type="submit" disabled={update.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function StaffAccountsPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error } = useUsers();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);

  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Staff Accounts</h1>
        <Button onClick={() => setCreating(true)}>New account</Button>
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errMsg(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Name</TH><TH>Username</TH><TH>Role</TH><TH>Status</TH><TH>Last login</TH><TH /></TR></THead>
              <TBody>
                {data.map((u) => (
                  <TR key={u.id}>
                    <TD className="font-medium">{u.fullName}</TD>
                    <TD>{u.username}</TD>
                    <TD>{ROLE_LABEL[u.role]}</TD>
                    <TD>
                      <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>
                      {u.mustChangePassword && <Badge tone="orange" className="ml-1">Must change password</Badge>}
                    </TD>
                    <TD>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</TD>
                    <TD className="text-right"><Button size="sm" variant="outline" onClick={() => setEditing(u)}>Edit</Button></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <CreateDialog open={creating} onClose={() => setCreating(false)} />
      <EditDialog target={editing} isSelf={editing?.id === user?.id} onClose={() => setEditing(null)} />
    </div>
  );
}
