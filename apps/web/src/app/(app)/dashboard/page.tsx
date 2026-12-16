'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth-provider';
import { AdminDashboard } from '@/components/admin/admin-dashboard';
import { InventoryDashboard } from '@/components/inventory/inventory-dashboard';
import { CashierDashboard } from '@/components/pos/cashier-dashboard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useDailySalesReport } from '@/hooks/use-admin';
import { useStockLevels } from '@/hooks/use-inventory';
import type { Paged, VoidRequest } from '@/hooks/use-sales';
import { useCurrentShift } from '@/hooks/use-shifts';
import { api } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/roles';

interface Health { status: 'ok' | 'degraded'; database: 'up' | 'down' }

export default function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isCashier = user?.role === 'CASHIER';
  const isInventory = user?.role === 'INVENTORY_STAFF';

  const { data } = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/health') });
  const levels = useStockLevels({ page: 1, pageSize: 1 });
  const shift = useCurrentShift(isCashier);
  const daily = useDailySalesReport('', isAdmin);
  const pendingApprovals = useQuery({
    queryKey: ['void-requests', 'PENDING', 'dashboard'],
    queryFn: () => api<Paged<VoidRequest>>('/void-requests?status=PENDING&page=1&pageSize=1'),
    enabled: isAdmin,
  });

  if (!user) return null;

  if (isCashier) {
    return (
      <CashierDashboard
        fullName={user.fullName}
        health={data}
        stockSummary={levels.data?.summary}
        shiftData={shift.data}
        shiftLoading={shift.isLoading}
      />
    );
  }

  if (isAdmin) {
    return (
      <AdminDashboard
        fullName={user.fullName}
        health={data}
        stockSummary={levels.data?.summary}
        daily={daily.data}
        pendingApprovalsTotal={pendingApprovals.data?.total}
      />
    );
  }

  if (isInventory) {
    return (
      <InventoryDashboard
        fullName={user.fullName}
        health={data}
        stockSummary={levels.data?.summary}
      />
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Welcome, {user.fullName}</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Your role</CardTitle></CardHeader>
          <CardContent className="text-sm">{ROLE_LABEL[user.role]}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>System status</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>API: <strong>{data?.status ?? '…'}</strong></p>
            <p>Database: <strong>{data?.database ?? '…'}</strong></p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Stock alerts</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Low stock: <strong className="text-orange-700">{levels.data?.summary.lowStock ?? '…'}</strong></p>
            <p>Out of stock: <strong className="text-red-700">{levels.data?.summary.outOfStock ?? '…'}</strong></p>
          </CardContent>
        </Card>
        {isAdmin && (
          <>
            <Card>
              <CardHeader><CardTitle>Today&apos;s sales</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>Net sales: <strong>{daily.data ? formatPeso(daily.data.summary.netSales) : '…'}</strong></p>
                <p>
                  Completed: <strong>{daily.data?.summary.completedCount ?? '…'}</strong>
                  {daily.data && (
                    <span className="ml-2 text-xs text-muted-foreground">({daily.data.summary.cashlessSharePercent}% cashless)</span>
                  )}
                </p>
                <Button size="sm" variant="outline" asChild>
                  <Link href="/reports">View Reports</Link>
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Pending approvals</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  Void / refund requests:{' '}
                  <strong className={(pendingApprovals.data?.total ?? 0) > 0 ? 'text-orange-700' : ''}>
                    {pendingApprovals.data?.total ?? '…'}
                  </strong>
                </p>
                <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/approvals">Review Approvals</Link>
                </Button>
              </CardContent>
            </Card>
          </>
        )}
        {isCashier && (
          <Card>
            <CardHeader><CardTitle>Shift status</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {shift.data?.shift ? (
                <>
                  <p>Open since {new Date(shift.data.shift.openedAt).toLocaleTimeString()}</p>
                  <p>Expected drawer: <strong>{formatPeso(shift.data.shift.summary.expectedCash)}</strong></p>
                </>
              ) : (
                <p className="text-muted-foreground">{shift.isLoading ? 'Checking…' : 'No open shift'}</p>
              )}
              <Button size="sm" variant="outline" asChild>
                <Link href="/pos/shift">{shift.data?.shift ? 'Manage / Close Shift' : 'Open Shift'}</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
