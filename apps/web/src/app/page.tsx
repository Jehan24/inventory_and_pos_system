'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

interface Health {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  timestamp: string;
}

/** Milestone 1 placeholder: proves web -> API -> DB connectivity. Replaced by login in Milestone 2. */
export default function HomePage() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/health') });

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Inventory and POS System</h1>
      <Card>
        <CardHeader>
          <CardTitle>System status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {isLoading && <p>Checking API…</p>}
          {isError && <p className="text-destructive">API unreachable. Is the backend running on port 4000?</p>}
          {data && (
            <>
              <p>API: <strong>{data.status}</strong></p>
              <p>Database: <strong>{data.database}</strong></p>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
