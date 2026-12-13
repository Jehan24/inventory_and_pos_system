import { Badge } from '@/components/ui/badge';
import type { StockStatus } from '@/hooks/use-inventory';

/** SRS 7.1: In Stock (green), Low Stock (orange), Out of Stock (red). */
export function StockBadge({ status }: { status: StockStatus }) {
  if (status === 'OUT_OF_STOCK') return <Badge tone="red">Out of Stock</Badge>;
  if (status === 'LOW_STOCK') return <Badge tone="orange">Low Stock</Badge>;
  return <Badge tone="green">In Stock</Badge>;
}
