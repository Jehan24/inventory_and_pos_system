'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BentoCard,
  BentoHeader,
  BentoMetric,
  FintechBadge,
  FintechButton,
  FintechCanvas,
  FintechIcon,
  FintechTBody,
  FintechTD,
  FintechTH,
  FintechTHead,
  FintechTR,
  FintechTable,
  fintechBtnClass,
} from '@/components/pos/bento';
import { useSmsLogs } from '@/hooks/use-inventory';
import { errorMessage } from '@/lib/api';

const TONE = { SENT: 'success', PENDING: 'warning', FAILED: 'error' } as const;

export default function SmsLogsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error } = useSmsLogs(page);
  if (user && user.role !== 'ADMIN') return <p className="text-sm">You do not have access to this page.</p>;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const items = data?.items ?? [];
  const sentOnPage = items.filter((l) => l.status === 'SENT').length;
  const pendingOnPage = items.filter((l) => l.status === 'PENDING').length;
  const failedOnPage = items.filter((l) => l.status === 'FAILED').length;

  return (
    <FintechCanvas>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F1F5F9]">SMS Alerts</h1>
            {data && (
              <FintechBadge tone="accent" className="tabular-nums">
                {data.total} logged
              </FintechBadge>
            )}
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Low-stock texts to the owner (one per product per day). Pending messages are retried automatically.
          </p>
        </div>
        <Link href="/admin/settings" className={fintechBtnClass('secondary', 'sm', 'gap-2')}>
          <FintechIcon.Settings className="h-3.5 w-3.5" />
          <span>Configure Alert Number</span>
        </Link>
      </div>

      {/* Bento Summary Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <BentoMetric label="Total Alerts" value={data ? data.total : '—'} hint="All logged dispatches" tone="accent" />
        <BentoMetric label="Sent (This Page)" value={data ? sentOnPage : '—'} hint="Delivered to gateway" tone="success" />
        <BentoMetric label="Pending Retry (Page)" value={data ? pendingOnPage : '—'} hint="Retried automatically" tone={pendingOnPage > 0 ? 'warning' : 'default'} />
        <BentoMetric label="Failed (This Page)" value={data ? failedOnPage : '—'} hint="Delivery errors" tone={failedOnPage > 0 ? 'error' : 'default'} />
      </div>

      <BentoCard>
        <BentoHeader
          icon={<FintechIcon.Bell />}
          title="SMS Dispatch Log"
          subtitle="Alert destination number is managed in Settings"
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
                  <FintechTH>Created</FintechTH>
                  <FintechTH>Product</FintechTH>
                  <FintechTH>To</FintechTH>
                  <FintechTH>Message</FintechTH>
                  <FintechTH>Status</FintechTH>
                  <FintechTH className="text-right">Attempts</FintechTH>
                  <FintechTH>Last error</FintechTH>
                </FintechTR>
              </FintechTHead>
              <FintechTBody>
                {data.items.map((l) => (
                  <FintechTR key={l.id}>
                    <FintechTD className="whitespace-nowrap text-xs text-[#94A3B8]">{new Date(l.createdAt).toLocaleString()}</FintechTD>
                    <FintechTD className="font-medium text-[#F1F5F9]">{l.product?.name ?? '—'}</FintechTD>
                    <FintechTD className="font-mono text-xs text-[#38BDF8]">{l.toNumber}</FintechTD>
                    <FintechTD className="max-w-xs text-xs text-[#CBD5E1]">{l.message}</FintechTD>
                    <FintechTD><FintechBadge tone={TONE[l.status]}>{l.status}</FintechBadge></FintechTD>
                    <FintechTD className="text-right tabular-nums text-[#CBD5E1]">{l.attempts}</FintechTD>
                    <FintechTD className="max-w-xs text-xs text-[#FCA5A5]">{l.lastError ?? <span className="text-[#94A3B8]/50">—</span>}</FintechTD>
                  </FintechTR>
                ))}
                {data.items.length === 0 && (
                  <FintechTR className="hover:bg-transparent">
                    <FintechTD colSpan={7} className="py-10 text-center text-[#94A3B8]">
                      No SMS alerts yet. Set the alert number in Settings (Milestone 7) or directly in the settings table.
                    </FintechTD>
                  </FintechTR>
                )}
              </FintechTBody>
            </FintechTable>
          )}
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#273442] px-5 py-3.5 text-xs text-[#94A3B8]">
            <span className="tabular-nums">{data.total} alert(s)</span>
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
