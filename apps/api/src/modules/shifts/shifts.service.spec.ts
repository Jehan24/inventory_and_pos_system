import { ConflictException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { ShiftsService } from './shifts.service';

const D = (v: string) => new Prisma.Decimal(v);
const cashier = {
  id: 3,
  username: 'c1',
  fullName: 'Cash One',
  role: Role.CASHIER,
};

describe('ShiftsService (FR-25)', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let audit: { log: jest.Mock };
  let service: ShiftsService;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn(),
      shift: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      sale: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      payment: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    prisma = {
      shift: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      payment: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn((arg: unknown) =>
        typeof arg === 'function'
          ? (arg as (t: unknown) => unknown)(tx)
          : Promise.all(arg as unknown[]),
      ),
    };

    audit = {
      log: jest.fn(),
    };

    service = new ShiftsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
  });

  it('opens a shift with openingCash and audits SHIFT_OPENED', async () => {
    tx.shift.findFirst.mockResolvedValue(null);

    tx.shift.create.mockResolvedValue({
      id: 10,
      cashierId: 3,
      status: 'OPEN',
      openingCash: D('1000.00'),
      cashier: {
        id: 3,
        fullName: 'Cash One',
      },
    });

    const res = await service.open(
      { openingCash: 1000 },
      cashier,
      '127.0.0.1',
    );

    expect(res.summary).toMatchObject({
      openingCash: '1000.00',
      expectedCash: '1000.00',
    });

    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.SHIFT_OPENED,
        entityId: 10,
      }),
      tx,
    );
  });

  it('refuses to open a second shift while one is already OPEN', async () => {
    tx.shift.findFirst.mockResolvedValue({ id: 10 });

    await expect(
      service.open({ openingCash: 500 }, cashier),
    ).rejects.toMatchObject({
      response: {
        code: 'OPEN_SHIFT_EXISTS',
      },
    });

    expect(tx.shift.create).not.toHaveBeenCalled();
  });

  it('closes a shift, computes expectedCash (opening + cash sales - cash voids/refunds) and difference', async () => {
    const openShift = {
      id: 10,
      cashierId: 3,
      status: 'OPEN',
      openingCash: D('1000.00'),
    };

    tx.shift.findFirst.mockResolvedValue(openShift);

    tx.payment.findMany.mockResolvedValue([
      {
        method: 'CASH',
        amount: D('500.00'),
        sale: {
          id: 1,
          status: 'COMPLETED',
        },
      },
      {
        method: 'CASH',
        amount: D('200.00'),
        sale: {
          id: 2,
          status: 'REFUNDED',
        },
      },
      {
        method: 'EWALLET',
        amount: D('300.00'),
        sale: {
          id: 3,
          status: 'COMPLETED',
        },
      },
    ]);

    tx.shift.update.mockResolvedValue({
      ...openShift,
      status: 'CLOSED',
      countedCash: D('1290.00'),
      expectedCash: D('1300.00'),
      difference: D('-10.00'),
    });

    const res = await service.close(
      { countedCash: 1290 },
      cashier,
    );

    // expected = 1000 + 500 - 200 = 1300
    // difference = 1290 - 1300 = -10.00

    expect(
      tx.shift.update.mock.calls[0][0].data.expectedCash.toFixed(2),
    ).toBe('1300.00');

    expect(
      tx.shift.update.mock.calls[0][0].data.difference.toFixed(2),
    ).toBe('-10.00');

    expect(res.summary).toMatchObject({
      openingCash: '1000.00',
      cashPaymentsTotal: '700.00',
      cashRefundsTotal: '200.00',
      expectedCash: '1300.00',
      cashlessTotal: '300.00',
      completedSalesCount: 2,
      voidedOrRefundedCashCount: 1,
    });

    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.SHIFT_CLOSED,
      }),
      tx,
    );
  });

  it('refuses closing while unfinished (OPEN, HELD, PENDING_PAYMENT) sales exist or when no shift is open', async () => {
    tx.shift.findFirst.mockResolvedValue(null);

    await expect(
      service.close({ countedCash: 1000 }, cashier),
    ).rejects.toMatchObject({
      response: {
        code: 'NO_OPEN_SHIFT',
      },
    });

    tx.shift.findFirst.mockResolvedValue({
      id: 10,
      cashierId: 3,
      status: 'OPEN',
      openingCash: D('1000.00'),
    });

    tx.sale.findFirst.mockResolvedValue({
      transactionNo: 'SL-2026-000005',
      status: 'HELD',
    });

    await expect(
      service.close({ countedCash: 1000 }, cashier),
    ).rejects.toThrow(ConflictException);

    expect(tx.shift.update).not.toHaveBeenCalled();
  });
});