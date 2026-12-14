import { createVoidRequestSchema, decideVoidRequestSchema, updateSaleSchema } from './sales.schemas';

describe('updateSaleSchema', () => {
  it('ADD_ITEM defaults the quantity to 1 and rejects bad quantities', () => {
    expect(updateSaleSchema.parse({ action: 'ADD_ITEM', productId: 3 })).toEqual({ action: 'ADD_ITEM', productId: 3, quantity: 1 });
    expect(updateSaleSchema.safeParse({ action: 'ADD_ITEM', productId: 3, quantity: 0 }).success).toBe(false);
    expect(updateSaleSchema.safeParse({ action: 'ADD_ITEM', productId: 3, quantity: 1.5 }).success).toBe(false);
    expect(updateSaleSchema.safeParse({ action: 'SET_QUANTITY', productId: 3, quantity: 20000 }).success).toBe(false);
  });

  it('Senior/PWD discount needs a type and an ID number', () => {
    expect(updateSaleSchema.safeParse({ action: 'APPLY_ID_DISCOUNT', discountType: 'PWD', idNumber: 'PWD-12345' }).success).toBe(true);
    expect(updateSaleSchema.safeParse({ action: 'APPLY_ID_DISCOUNT', discountType: 'PWD' }).success).toBe(false);
    expect(updateSaleSchema.safeParse({ action: 'APPLY_ID_DISCOUNT', discountType: 'PWD', idNumber: ' ' }).success).toBe(false);
    expect(updateSaleSchema.safeParse({ action: 'APPLY_ID_DISCOUNT', discountType: 'CODE', idNumber: '12345' }).success).toBe(false);
  });

  it('discount codes are upper-cased', () => {
    expect(updateSaleSchema.parse({ action: 'APPLY_CODE', code: ' welcome5 ' })).toEqual({ action: 'APPLY_CODE', code: 'WELCOME5' });
  });

  it('accepts the parameterless actions and rejects unknown ones', () => {
    for (const action of ['CLEAR_ITEMS', 'REMOVE_DISCOUNT', 'HOLD', 'RESUME', 'CANCEL']) {
      expect(updateSaleSchema.safeParse({ action }).success).toBe(true);
    }
    expect(updateSaleSchema.safeParse({ action: 'PAY' }).success).toBe(false);
    expect(updateSaleSchema.safeParse({}).success).toBe(false);
  });
});

describe('void request schemas (FR-21)', () => {
  it('a reason is required', () => {
    expect(createVoidRequestSchema.safeParse({ type: 'VOID', reason: 'wrong item' }).success).toBe(true);
    expect(createVoidRequestSchema.safeParse({ type: 'VOID', reason: ' ' }).success).toBe(false);
    expect(createVoidRequestSchema.safeParse({ type: 'EXCHANGE', reason: 'x y z' }).success).toBe(false);
  });

  it('rejecting needs a note, approving does not', () => {
    expect(decideVoidRequestSchema.safeParse({ decision: 'APPROVE' }).success).toBe(true);
    expect(decideVoidRequestSchema.safeParse({ decision: 'REJECT' }).success).toBe(false);
    expect(decideVoidRequestSchema.safeParse({ decision: 'REJECT', note: 'not allowed' }).success).toBe(true);
  });
});
