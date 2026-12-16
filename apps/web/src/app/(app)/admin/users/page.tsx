'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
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
import { Label } from '@/components/ui/label';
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
    <FintechDialog open={open} onOpenChange={(o) => !o && onClose()} title="New staff account" description="The user must change this temporary password at first login.">
      <form onSubmit={submit} className="space-y-3.5">
        <div className="space-y-1.5"><Label htmlFor="c-name" className="text-[#CBD5E1]">Full name</Label><FintechInput id="c-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="c-user" className="text-[#CBD5E1]">Username</Label><FintechInput id="c-user" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="c-role" className="text-[#CBD5E1]">Role</Label>
          <FintechSelect id="c-role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </FintechSelect>
        </div>
        <div className="space-y-1.5"><Label htmlFor="c-pass" className="text-[#CBD5E1]">Temporary password</Label><FintechInput id="c-pass" type="text" autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {error && <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <FintechButton type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</FintechButton>
          <FintechButton type="submit" variant="primary" size="sm" disabled={create.isPending}>Create</FintechButton>
        </div>
      </form>
    </FintechDialog>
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
    <FintechDialog open onOpenChange={(o) => { if (!o) { setKey(null); onClose(); } }} title={`Edit ${target.username}`}>
      <form onSubmit={submit} className="space-y-3.5">
        <div className="space-y-1.5"><Label htmlFor="e-name" className="text-[#CBD5E1]">Full name</Label><FintechInput id="e-name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="e-role" className="text-[#CBD5E1]">Role</Label>
          <FintechSelect id="e-role" disabled={isSelf} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </FintechSelect>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#273442] bg-[#1B2633] px-3.5 py-2.5 text-sm text-[#F1F5F9]">
          <input type="checkbox" disabled={isSelf} checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} className="accent-[#38BDF8]" />
          <span>Account active</span>
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="e-reset" className="text-[#CBD5E1]">Reset password (optional)</Label>
          <FintechInput id="e-reset" type="text" autoComplete="off" placeholder="New temporary password" value={f.resetPassword} onChange={(e) => setF({ ...f, resetPassword: e.target.value })} />
        </div>
        {isSelf && (
          <p className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FDE68A]">
            You cannot change your own role or deactivate yourself.
          </p>
        )}
        {error && <p role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-3 py-2 text-sm text-[#FCA5A5]">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <FintechButton type="button" variant="ghost" size="sm" onClick={() => { setKey(null); onClose(); }}>Cancel</FintechButton>
          <FintechButton type="submit" variant="primary" size="sm" disabled={update.isPending}>Save</FintechButton>
        </div>
      </form>
    </FintechDialog>
  );
}

export default function StaffAccountsPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error } = useUsers();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);

  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;

  const totalUsers = data?.length ?? 0;
  const activeUsers = data?.filter((u) => u.isActive).length ?? 0;
  const deactivatedUsers = data?.filter((u) => !u.isActive).length ?? 0;
  const mustChangeCount = data?.filter((u) => u.mustChangePassword).length ?? 0;

  return (
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Staff Accounts</h1>
            {data && (
              <FintechBadge tone="accent" className="tabular-nums">
                {totalUsers} account{totalUsers === 1 ? '' : 's'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Manage user roles, account activation, last login activity, and temporary password resets.
          </p>
        </div>
        <FintechButton variant="primary" className="gap-2" onClick={() => setCreating(true)}>
          <FintechIcon.Plus />
          <span>New account</span>
        </FintechButton>
      </div>

      {/* Bento KPI Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BentoMetric label="Total Staff" value={data ? totalUsers : '—'} hint="Registered accounts" tone="accent" />
        <BentoMetric label="Active Accounts" value={data ? activeUsers : '—'} hint="Allowed to sign in" tone="success" />
        <BentoMetric label="Deactivated" value={data ? deactivatedUsers : '—'} hint="Blocked from sign-in" tone={deactivatedUsers > 0 ? 'error' : 'default'} />
        <BentoMetric label="Password Reset Pending" value={data ? mustChangeCount : '—'} hint="Must change on login" tone={mustChangeCount > 0 ? 'warning' : 'default'} />
      </div>

      <BentoCard>
        <BentoHeader
          icon={<FintechIcon.Users />}
          title="Staff Directory"
          subtitle="Admin role cannot change own role or deactivate own account"
        />
        <div>
          {isLoading && <p className="p-5 text-sm text-[#94A3B8]">Loading…</p>}
          {isError && <p className="p-5 text-sm text-[#FCA5A5]">{errMsg(error)}</p>}
          {data && (
            <FintechTable>
              <FintechTHead>
                <FintechTR className="hover:bg-transparent">
                  <FintechTH>Name</FintechTH>
                  <FintechTH>Username</FintechTH>
                  <FintechTH>Role</FintechTH>
                  <FintechTH>Status</FintechTH>
                  <FintechTH>Last login</FintechTH>
                  <FintechTH className="text-right">Actions</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {data.map((u) => (
                  <FintechTR key={u.id} className={!u.isActive ? 'opacity-60' : undefined}>
                    <FintechTD className="font-medium text-[#F1F5F9]">
                      <div className="flex items-center gap-2">
                        <span>{u.fullName}</span>
                        {u.id === user?.id && <FintechBadge tone="accent">You</FintechBadge>}
                      </div>
                    </FintechTD>
                    <FintechTD className="font-mono text-xs text-[#94A3B8]">{u.username}</FintechTD>
                    <FintechTD>
                      <FintechBadge tone={u.role === 'ADMIN' ? 'accent' : 'neutral'}>{ROLE_LABEL[u.role]}</FintechBadge>
                    </FintechTD>
                    <FintechTD>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <FintechBadge tone={u.isActive ? 'success' : 'error'}>
                          {u.isActive ? 'Active' : 'Deactivated'}
                        </FintechBadge>
                        {u.mustChangePassword && <FintechBadge tone="warning">Must change password</FintechBadge>}
                      </div>
                    </FintechTD>
                    <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </FintechTD>
                    <FintechTD className="text-right">
                      <FintechButton size="sm" variant="secondary" onClick={() => setEditing(u)}>Edit</FintechButton>
                    </FintechTD>
                  </FintechTR>
                ))}
              </FintechTBody>
            </FintechTable>
          )}
        </div>
      </BentoCard>

      <CreateDialog open={creating} onClose={() => setCreating(false)} />
      <EditDialog target={editing} isSelf={editing?.id === user?.id} onClose={() => setEditing(null)} />
    </FintechCanvas>
  );
}
