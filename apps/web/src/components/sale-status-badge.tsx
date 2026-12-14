import { Badge } from '@/components/ui/badge';
import type { SaleStatus } from '@/hooks/use-sales';

/** SRS 7.1: Held (gray), Pending Payment (blue), Completed (green), Voided (red), Refunded (dark). */
const MAP: Record<SaleStatus, { label: string; tone: 'gray' | 'blue' | 'green' | 'red' | 'dark' }> = {
  OPEN: { label: 'Open', tone: 'blue' },
  HELD: { label: 'Held', tone: 'gray' },
  PENDING_PAYMENT: { label: 'Pending Payment', tone: 'blue' },
  COMPLETED: { label: 'Completed', tone: 'green' },
  VOIDED: { label: 'Voided', tone: 'red' },
  REFUNDED: { label: 'Refunded', tone: 'dark' },
};

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  const m = MAP[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
