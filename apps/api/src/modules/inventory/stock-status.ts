export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

/** FR-11 labels. Low = at or below the reorder level (and above zero). */
export function stockStatus(stockQty: number, reorderLevel: number): StockStatus {
  if (stockQty <= 0) return 'OUT_OF_STOCK';
  return stockQty <= reorderLevel ? 'LOW_STOCK' : 'IN_STOCK';
}
