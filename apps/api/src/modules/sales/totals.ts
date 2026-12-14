import { Prisma } from '@prisma/client';

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;

/** Senior Citizen and PWD discount rate (percent), SRS 1.4 / FR-17. */
export const SENIOR_PWD_RATE = 20;

export type DiscountSpec = { kind: 'PERCENT' | 'FIXED'; value: Prisma.Decimal.Value } | null;

export interface TotalsInput {
  lines: { unitPrice: Prisma.Decimal.Value; quantity: number }[];
  discount: DiscountSpec;
  /** Percent, e.g. 12 */
  vatRate: Prisma.Decimal.Value;
}

export interface Totals {
  subtotal: Dec;
  discountAmount: Dec;
  /** subtotal - discount: the amount VAT is charged on */
  vatableAmount: Dec;
  vatAmount: Dec;
  total: Dec;
}

const round2 = (d: Dec): Dec => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

/**
 * FR-18. The ONE place where sale totals are computed (BRL-07).
 * ASSUMPTION (open question, see system_overview Known Issues 4): prices are VAT-EXCLUSIVE, so
 *   total = (subtotal - discount) + VAT, VAT = (subtotal - discount) x rate.
 * To switch to VAT-inclusive prices only this function (and its tests) must change.
 */
export function computeTotals(input: TotalsInput): Totals {
  const subtotal = round2(input.lines.reduce((sum, l) => sum.plus(new D(l.unitPrice).mul(l.quantity)), new D(0)));

  let discountAmount = new D(0);
  if (input.discount && subtotal.gt(0)) {
    const raw =
      input.discount.kind === 'PERCENT'
        ? subtotal.mul(new D(input.discount.value)).div(100)
        : new D(input.discount.value);
    discountAmount = D.min(round2(raw), subtotal); // a discount can never exceed the subtotal
  }

  const vatableAmount = subtotal.minus(discountAmount);
  const vatAmount = round2(vatableAmount.mul(new D(input.vatRate)).div(100));
  return { subtotal, discountAmount, vatableAmount, vatAmount, total: vatableAmount.plus(vatAmount) };
}
