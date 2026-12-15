'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { useAuditLogs } from '@/hooks/use-admin';
import { useDebounced } from '@/hooks/use-debounce';
import { errorMessage } from '@/lib/api';

function summarizeDetails(details: Record<string, unknown> | null): string {
  if (!details) return '—';
  const entries = Object.entries(details);
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export default function AuditLogsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounced(search.trim(), 250);
  const { data, isLoading, isError, error } = useAuditLogs({
    search: debouncedSearch || undefined,
    action: action || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
  });

  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold">Audit Logs</h1>
        <span className="text-xs text-muted-foreground">Key security, pricing, stock, void, shift, and settings events (FR-29).</span>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="a-search">Search</Label>
          <Input
            id="a-search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="User, action, entity…"
            className="w-56"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="a-action">Action</Label>
          <Select id="a-action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="w-52">
            <option value="">All actions</option>
            {(data?.actions ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </div>
        <div className="space-y-1"><Label htmlFor="a-from">From</Label><Input id="a-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-40" /></div>
        <div className="space-y-1"><Label htmlFor="a-to">To</Label><Input id="a-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-40" /></div>
        {(search || action || from || to) && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setAction(''); setFrom(''); setTo(''); setPage(1); }}>Clear</Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading && <p className="p-4 text-sm">Loading…</p>}
          {isError && <p className="p-4 text-sm text-destructive">{errorMessage(error)}</p>}
          {data && (
            <Table>
              <THead><TR><TH>Timestamp</TH><TH>User</TH><TH>Action</TH><TH>Entity</TH><TH>Details</TH><TH>IP</TH></TR></THead>
              <TBody>
                {data.items.map((row) => (
                  <TR key={row.id}>
                    <TD className="whitespace-nowrap text-xs">{new Date(row.createdAt).toLocaleString()}</TD>
                    <TD className="text-sm">{row.user ? `${row.user.fullName} (${row.user.username})` : 'System / Unknown'}</TD>
                    <TD><Badge tone="gray">{row.action}</Badge></TD>
                    <TD className="whitespace-nowrap text-xs">{row.entity ? `${row.entity}${row.entityId ? ` #${row.entityId}` : ''}` : '—'}</TD>
                    <TD className="max-w-md break-words text-xs text-muted-foreground">{summarizeDetails(row.details)}</TD>
                    <TD className="whitespace-nowrap text-xs text-muted-foreground">{row.ipAddress ?? '—'}</TD>
                  </TR>
                ))}
                {data.items.length === 0 && <TR><TD colSpan={6} className="text-muted-foreground">No audit entries match those filters.</TD></TR>}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {data && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
