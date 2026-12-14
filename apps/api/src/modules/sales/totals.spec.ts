import { computeTotals, SENIOR_PWD_RATE } from './totals';

const t = (r: ReturnType<typeof computeTotals>) => ({
  subtotal: r.subtotal.toFixed(2), discount: r.discountAmount.toFixed(2), vat: r.vatAmount.toFixed(2), total: r.total.toFixed(2),
});

describe('computeTotals (FR-18, BRL-07)', () => {
  const lines = [{ unitPrice: '25.00', quantity: 2 }, { unitPrice: '10.50', quantity: 1 }]; // 60.50

  it('no discount: VAT 12% on the subtotal', () => {
    expect(t(computeTotals({ lines, discount: null, vatRate: 12 }))).toEqual({ subtotal: '60.50', discount: '0.00', vat: '7.26', total: '67.76' });
  });

  it('Senior/PWD 20%: VAT is charged on the discounted amount', () => {
    expect(t(computeTotals({ lines, discount: { kind: 'PERCENT', value: SENIOR_PWD_RATE }, vatRate: 12 }))).toEqual({
      subtotal: '60.50', discount: '12.10', vat: '5.81', total: '54.21',
    });
  });

  it('fixed code discount', () => {
    expect(t(computeTotals({ lines, discount: { kind: 'FIXED', value: 20 }, vatRate: 12 }))).toEqual({
      subtotal: '60.50', discount: '20.00', vat: '4.86', total: '45.36',
    });
  });

  it('percent code discount (5%)', () => {
    // 60.50 x 5% = 3.025 -> 3.03 (half-up); base 57.47; VAT 6.8964 -> 6.90
    expect(t(computeTotals({ lines, discount: { kind: 'PERCENT', value: 5 }, vatRate: 12 }))).toEqual({
      subtotal: '60.50', discount: '3.03', vat: '6.90', total: '64.37',
    });
  });

  it('a fixed discount never exceeds the subtotal', () => {
    expect(t(computeTotals({ lines, discount: { kind: 'FIXED', value: 500 }, vatRate: 12 }))).toEqual({
      subtotal: '60.50', discount: '60.50', vat: '0.00', total: '0.00',
    });
  });

  it('rounds half up, not banker\'s rounding', () => {
    // 0.10 x 5% = 0.005 -> 0.01
    expect(t(computeTotals({ lines: [{ unitPrice: '0.10', quantity: 1 }], discount: null, vatRate: 5 })).vat).toBe('0.01');
  });

  it('zero VAT rate and empty cart', () => {
    expect(t(computeTotals({ lines, discount: null, vatRate: 0 })).total).toBe('60.50');
    expect(t(computeTotals({ lines: [], discount: { kind: 'PERCENT', value: 20 }, vatRate: 12 }))).toEqual({
      subtotal: '0.00', discount: '0.00', vat: '0.00', total: '0.00',
    });
  });

  it('accepts Decimal-like strings/numbers and large quantities without float drift', () => {
    const r = computeTotals({ lines: [{ unitPrice: 19.99, quantity: 3 }, { unitPrice: '0.01', quantity: 1000 }], discount: null, vatRate: 12 });
    expect(r.subtotal.toFixed(2)).toBe('69.97'); // 59.97 + 10.00
  });
});
