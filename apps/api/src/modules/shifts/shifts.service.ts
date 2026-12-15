import { ConflictException, Injectable } from '@nestjs/common';
import { PaymentMethod, PaymentStatus, Prisma, SaleStatus, Shift, ShiftStatus } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import type { CloseShiftDto, OpenShiftDto } from './shifts.schemas';

type TxOrPrisma = Prisma.TransactionClient | PrismaService;

const round2 = (d: Prisma.Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export interface ShiftSummary {
  openingCash: string;
  cashPaymentsTotal: string;
  cashRefundsTotal: string;
  expectedCash: string;
  cashlessTotal: string;
  completedSalesCount: number;
  voidedOrRefundedCashCount: number;
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Cashier's current OPEN shift with live drawer summary, or { shift: null }. */
  async current(actor: AuthUser) {
    const shift = await this.prisma.shift.findFirst({
      where: { cashierId: actor.id, status: ShiftStatus.OPEN },
      include: { cashier: { select: { id: true, fullName: true } } },
    });
    if (!shift) return { shift: null };
    const summary = await this.computeSummary(this.prisma, shift);
    return { shift: { ...shift, summary } };
  }

  /** FR-25 / BRL-13: one OPEN shift per cashier. */
  async open(dto: OpenShiftDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
      const existing = await tx.shift.findFirst({
        where: { cashierId: actor.id, status: ShiftStatus.OPEN },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({
          code: 'OPEN_SHIFT_EXISTS',
          message: 'You already have an open shift. Close it before opening a new one.',
        });
      }

      const openingCash = round2(new Prisma.Decimal(dto.openingCash));
      const created = await tx.shift.create({
        data: { cashierId: actor.id, status: ShiftStatus.OPEN, openingCash },
        include: { cashier: { select: { id: true, fullName: true } } },
      });

      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.SHIFT_OPENED,
          entity: 'shift',
          entityId: created.id,
          details: { openingCash: openingCash.toFixed(2) },
          ipAddress: ip,
        },
        tx,
      );

      const summary = await this.computeSummary(tx, created);
      return { ...created, summary };
    });
  }

  /**
   * FR-25 / BRL-13: close the cashier's open shift and compute expectedCash vs countedCash.
   * Refuses while the cashier still has OPEN, HELD, or PENDING_PAYMENT sales.
   */
  async close(dto: CloseShiftDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
      const shift = await tx.shift.findFirst({
        where: { cashierId: actor.id, status: ShiftStatus.OPEN },
      });
      if (!shift) {
        throw new ConflictException({
          code: 'NO_OPEN_SHIFT',
          message: 'No open shift to close',
        });
      }
      await tx.$queryRaw`SELECT id FROM shifts WHERE id = ${shift.id} FOR UPDATE`;

      const unfinished = await tx.sale.findFirst({
        where: {
          cashierId: actor.id,
          status: { in: [SaleStatus.OPEN, SaleStatus.HELD, SaleStatus.PENDING_PAYMENT] },
        },
        select: { transactionNo: true, status: true },
      });
      if (unfinished) {
        const label = unfinished.status.toLowerCase().replace('_', ' ');
        throw new ConflictException({
          code: 'UNFINISHED_SALES_EXIST',
          message: `Cannot close shift while sale ${unfinished.transactionNo} is ${label}. Complete, resume, or cancel it first.`,
        });
      }

      const summary = await this.computeSummary(tx, shift);
      const expectedCash = new Prisma.Decimal(summary.expectedCash);
      const countedCash = round2(new Prisma.Decimal(dto.countedCash));
      const difference = round2(countedCash.minus(expectedCash));

      const closed = await tx.shift.update({
        where: { id: shift.id },
        data: {
          status: ShiftStatus.CLOSED,
          countedCash,
          expectedCash,
          difference,
          closedAt: new Date(),
        },
        include: { cashier: { select: { id: true, fullName: true } } },
      });

      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.SHIFT_CLOSED,
          entity: 'shift',
          entityId: closed.id,
          details: {
            openingCash: summary.openingCash,
            cashPaymentsTotal: summary.cashPaymentsTotal,
            cashRefundsTotal: summary.cashRefundsTotal,
            expectedCash: expectedCash.toFixed(2),
            countedCash: countedCash.toFixed(2),
            difference: difference.toFixed(2),
          },
          ipAddress: ip,
        },
        tx,
      );

      return { ...closed, summary };
    });
  }

  /**
   * Computes cash drawer totals for a shift:
   *   expectedCash = openingCash + cash PAID payments on COMPLETED shift sales - cash PAID payments on VOIDED/REFUNDED shift sales.
   * E-wallet/card refunds are handled outside the cash drawer (BRL-12) and are excluded from cash refunds.
   */
  async computeSummary(db: TxOrPrisma, shift: Pick<Shift, 'id' | 'openingCash'>): Promise<ShiftSummary> {
    const payments = await db.payment.findMany({
      where: {
        status: PaymentStatus.PAID,
        sale: { shiftId: shift.id },
      },
      select: {
        method: true,
        amount: true,
        sale: { select: { id: true, status: true } },
      },
    });

    let cashPayments = new Prisma.Decimal(0);
    let completedCashPayments = new Prisma.Decimal(0);
    let cashRefunds = new Prisma.Decimal(0);
    let cashless = new Prisma.Decimal(0);
    const completedSaleIds = new Set<number>();
    let voidedOrRefundedCashCount = 0;

    for (const p of payments) {
      if (p.sale.status === SaleStatus.COMPLETED) completedSaleIds.add(p.sale.id);
      if (p.method === PaymentMethod.CASH) {
        cashPayments = cashPayments.plus(p.amount);
        if (p.sale.status === SaleStatus.COMPLETED) {
          completedCashPayments = completedCashPayments.plus(p.amount);
        }
        if (p.sale.status === SaleStatus.VOIDED || p.sale.status === SaleStatus.REFUNDED) {
          cashRefunds = cashRefunds.plus(p.amount);
          voidedOrRefundedCashCount += 1;
        }
      } else if (p.sale.status === SaleStatus.COMPLETED) {
        cashless = cashless.plus(p.amount);
      }
    }

    const expectedCash = round2(new Prisma.Decimal(shift.openingCash).plus(completedCashPayments).minus(cashRefunds));
    return {
      openingCash: round2(new Prisma.Decimal(shift.openingCash)).toFixed(2),
      cashPaymentsTotal: round2(cashPayments).toFixed(2),
      cashRefundsTotal: round2(cashRefunds).toFixed(2),
      expectedCash: expectedCash.toFixed(2),
      cashlessTotal: round2(cashless).toFixed(2),
      completedSalesCount: completedSaleIds.size,
      voidedOrRefundedCashCount,
    };
  }
}
