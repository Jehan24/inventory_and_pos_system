import { adjustmentSchema, movementsQuerySchema, stockInSchema } from './inventory.schemas';

describe('stockInSchema (FR-08)', () => {
  const ok = { supplierId: 1, deliveryDate: '2020-01-01', items: [{ productId: 1, quantity: 5, unitCost: 10.5 }] };

  it('accepts a valid delivery', () => expect(stockInSchema.safeParse(ok).success).toBe(true));

  it('rejects future dates, bad dates, empty items, zero quantity and duplicate products', () => {
    expect(stockInSchema.safeParse({ ...ok, deliveryDate: '2999-01-01' }).success).toBe(false);
    expect(stockInSchema.safeParse({ ...ok, deliveryDate: '2026-02-30' }).success).toBe(false);
    expect(stockInSchema.safeParse({ ...ok, items: [] }).success).toBe(false);
    expect(stockInSchema.safeParse({ ...ok, items: [{ productId: 1, quantity: 0, unitCost: 1 }] }).success).toBe(false);
    expect(stockInSchema.safeParse({ ...ok, items: [{ productId: 1, quantity: 1.5, unitCost: 1 }] }).success).toBe(false);
    expect(
      stockInSchema.safeParse({ ...ok, items: [{ productId: 1, quantity: 1, unitCost: 1 }, { productId: 1, quantity: 2, unitCost: 1 }] }).success,
    ).toBe(false);
  });
});

describe('adjustmentSchema (FR-09)', () => {
  const base = { productId: 1, note: 'because' };

  it('requires a note', () => {
    expect(adjustmentSchema.safeParse({ productId: 1, reason: 'DAMAGED', quantityChange: -1 }).success).toBe(false);
    expect(adjustmentSchema.safeParse({ productId: 1, reason: 'DAMAGED', quantityChange: -1, note: ' ' }).success).toBe(false);
  });

  it('damaged/expired/lost must be negative', () => {
    for (const reason of ['DAMAGED', 'EXPIRED', 'LOST']) {
      expect(adjustmentSchema.safeParse({ ...base, reason, quantityChange: -2 }).success).toBe(true);
      expect(adjustmentSchema.safeParse({ ...base, reason, quantityChange: 2 }).success).toBe(false);
    }
  });

  it('count correction accepts either a signed change or a counted quantity, not both or none', () => {
    expect(adjustmentSchema.safeParse({ ...base, reason: 'COUNT_CORRECTION', quantityChange: 3 }).success).toBe(true);
    expect(adjustmentSchema.safeParse({ ...base, reason: 'COUNT_CORRECTION', countedQuantity: 12 }).success).toBe(true);
    expect(adjustmentSchema.safeParse({ ...base, reason: 'COUNT_CORRECTION', quantityChange: 3, countedQuantity: 12 }).success).toBe(false);
    expect(adjustmentSchema.safeParse({ ...base, reason: 'COUNT_CORRECTION' }).success).toBe(false);
    expect(adjustmentSchema.safeParse({ ...base, reason: 'COUNT_CORRECTION', quantityChange: 0 }).success).toBe(false);
  });

  it('counted quantity is only for count corrections', () => {
    expect(adjustmentSchema.safeParse({ ...base, reason: 'LOST', countedQuantity: 3 }).success).toBe(false);
  });
});

describe('movementsQuerySchema (FR-12)', () => {
  it('coerces query strings and checks the date order', () => {
    const r = movementsQuerySchema.parse({ productId: '4', from: '2026-12-01', to: '2026-12-02', page: '2' });
    expect(r).toMatchObject({ productId: 4, page: 2, pageSize: 20 });
    expect(movementsQuerySchema.safeParse({ from: '2026-12-05', to: '2026-12-01' }).success).toBe(false);
  });
});
