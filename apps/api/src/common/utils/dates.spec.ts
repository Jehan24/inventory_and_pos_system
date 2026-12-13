import { dateOnly, isValidDateString, manilaDateString, manilaDayEndExclusive, manilaDayStart, manilaYear } from './dates';

describe('dates (Asia/Manila)', () => {
  it('uses the Manila calendar day, not UTC', () => {
    // 2026-12-31 17:00 UTC is already 2027-01-01 01:00 in Manila
    const d = new Date('2026-12-31T17:00:00Z');
    expect(manilaDateString(d)).toBe('2027-01-01');
    expect(manilaYear(d)).toBe(2027);
  });

  it('builds day bounds in Manila time', () => {
    expect(manilaDayStart('2026-12-11').toISOString()).toBe('2026-12-10T16:00:00.000Z');
    expect(manilaDayEndExclusive('2026-12-11').toISOString()).toBe('2026-12-11T16:00:00.000Z');
    expect(dateOnly('2026-12-11').toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });

  it('validates date strings', () => {
    expect(isValidDateString('2026-12-11')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('11/12/2026')).toBe(false);
  });
});
