'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useStockLevels } from '@/hooks/use-inventory';
import { useCurrentShift } from '@/hooks/use-shifts';
import { api } from '@/lib/api';
import { formatPeso } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/roles';

interface Health { status: 'ok' | 'degraded'; database: 'up' | 'down' }

/** Dashboard overview. Reports cards arrive in Milestone 7. */
export default function DashboardPage() {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/health') });
  const levels = useStockLevels({ page: 1, pageSize: 1 });
  const shift = useCurrentShift(user?.role === 'CASHIER');
  if (!user) return null;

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
        {user.role === 'CASHIER' && (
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
