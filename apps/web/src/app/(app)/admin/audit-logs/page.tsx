'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  FintechBadge,
  FintechButton,
  FintechCanvas,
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
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">Audit Logs</h1>
            {data && (
              <FintechBadge tone="accent" className="tabular-nums">
                {data.total} event{data.total === 1 ? '' : 's'}
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Key security, pricing, stock, void, shift, and settings events (FR-29).
          </p>
        </div>
      </div>

      {/* Search & Filters Bento Card */}
      <BentoCard className="p-5">
        <div className="flex flex-wrap items-end gap-3.5">
          <div className="min-w-[14rem] flex-1 space-y-1.5">
            <Label htmlFor="a-search" className="text-[#CBD5E1]">Search</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]">
                <FintechIcon.Search />
              </span>
              <FintechInput
                id="a-search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="User, action, entity…"
                className="h-10 pl-10 text-sm"
              />
            </div>
          </div>
          <div className="w-full space-y-1.5 sm:w-56">
            <Label htmlFor="a-action" className="text-[#CBD5E1]">Action</Label>
            <FintechSelect id="a-action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="h-10">
              <option value="">All actions</option>
              {(data?.actions ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
            </FintechSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-from" className="text-[#CBD5E1]">From</Label>
            <FintechInput id="a-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-10 w-40 [color-scheme:dark]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-to" className="text-[#CBD5E1]">To</Label>
            <FintechInput id="a-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-10 w-40 [color-scheme:dark]" />
          </div>
          {(search || action || from || to) && (
            <FintechButton
              variant="secondary"
              size="md"
              onClick={() => { setSearch(''); setAction(''); setFrom(''); setTo(''); setPage(1); }}
            >
              Clear
            </FintechButton>
          )}
        </div>
      </BentoCard>

      {/* Audit History Table Bento Card */}
      <BentoCard>
        <BentoHeader
          icon={<FintechIcon.FileText />}
          title="Audit Trail"
          subtitle="Immutable chronological record of system and user actions"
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
                  <FintechTH>Timestamp</FintechTH>
                  <FintechTH>User</FintechTH>
                  <FintechTH>Action</FintechTH>
                  <FintechTH>Entity</FintechTH>
                  <FintechTH>Details</FintechTH>
                  <FintechTH>IP</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {data.items.map((row) => (
                  <FintechTR key={row.id}>
                    <FintechTD className="whitespace-nowrap text-xs tabular-nums text-[#94A3B8]">
                      {new Date(row.createdAt).toLocaleString()}
                    </FintechTD>
                    <FintechTD className="text-sm text-[#F1F5F9]">
                      {row.user ? `${row.user.fullName} (${row.user.username})` : 'System / Unknown'}
                    </FintechTD>
                    <FintechTD>
                      <FintechBadge tone="accent" className="font-mono text-[11px]">{row.action}</FintechBadge>
                    </FintechTD>
                    <FintechTD className="whitespace-nowrap font-mono text-xs text-[#CBD5E1]">
                      {row.entity ? `${row.entity}${row.entityId ? ` #${row.entityId}` : ''}` : '—'}
                    </FintechTD>
                    <FintechTD className="max-w-md break-words text-xs text-[#94A3B8]">
                      {summarizeDetails(row.details)}
                    </FintechTD>
                    <FintechTD className="whitespace-nowrap font-mono text-xs text-[#94A3B8]">
                      {row.ipAddress ?? '—'}
                    </FintechTD>
                  </FintechTR>
                ))}
                {data.items.length === 0 && (
                  <FintechTR className="hover:bg-transparent">
                    <FintechTD colSpan={6} className="py-10 text-center text-[#94A3B8]">
                      No audit entries match those filters.
                    </FintechTD>
                  </FintechTR>
                )}
              </FintechTBody>
            </FintechTable>
          )}
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
            <span className="tabular-nums">{data.total} audit entry(ies)</span>
            <div className="flex items-center gap-2">
              <FintechButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</FintechButton>
              <span className="px-1 tabular-nums">Page {page} of {totalPages}</span>
              <FintechButton size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</FintechButton>
            </div>
          </div>
        )}
      </BentoCard>
    </FintechCanvas>
  );
}
