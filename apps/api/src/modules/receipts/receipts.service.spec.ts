import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { ReceiptsService } from './receipts.service';

const D = (v: string) => new Prisma.Decimal(v);
const cashier = { id: 3, username: 'c1', fullName: 'Cash One', role: Role.CASHIER };

const completedSale = (o: Record<string, unknown> = {}) => ({
  id: 1,
  transactionNo: 'SL-2026-000001',
  status: 'COMPLETED',
  cashierId: 3,
  subtotal: D('50.00'),
  discountType: 'SENIOR_CITIZEN',
  discountIdNumber: 'SC-123',
  discountAmount: D('10.00'),
  vatRate: D('12.00'),
  vatAmount: D('4.80'),
  total: D('44.80'),
  completedAt: new Date('2026-12-12T06:00:00Z'),
  createdAt: new Date('2026-12-12T05:59:00Z'),
  cashier: { id: 3, fullName: 'Cash One' },
  discountCode: null,
  items: [
    { id: 11, productName: 'Sardines', barcode: '480001', quantity: 2, unitPrice: D('25.00'), unitCost: D('20.00'), lineTotal: D('50.00') },
  ],
  payments: [
    { method: 'CASH', amount: D('44.80'), tendered: D('50.00'), changeGiven: D('5.20'), providerRef: null, confirmedAt: new Date('2026-12-12T06:00:00Z') },
  ],
  ...o,
});

describe('ReceiptsService (FR-24)', () => {
  let prisma: Record<string, any>;
  let audit: { log: jest.Mock };
  let service: ReceiptsService;

  beforeEach(() => {
    prisma = {
      sale: { findUnique: jest.fn() },
      setting: { findUnique: jest.fn().mockResolvedValue({ id: 1, storeName: 'Jehan Minimart' }) },
    };
    audit = { log: jest.fn() };
    service = new ReceiptsService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  it('returns receipt data without cost prices and without auditing on initial print', async () => {
    prisma.sale.findUnique.mockResolvedValue(completedSale());
    const receipt = await service.getReceipt(1, false, cashier);

    expect(receipt.storeName).toBe('Jehan Minimart');
    expect(receipt.isReprint).toBe(false);
    expect(receipt.reprintLabel).toBeNull();
    expect(receipt.items[0]).not.toHaveProperty('unitCost');
    expect(receipt.payment).toMatchObject({ method: 'CASH', tendered: '50.00', changeGiven: '5.20' });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('marks REPRINT and audits RECEIPT_REPRINT when reprint=true (BRL-17)', async () => {
    prisma.sale.findUnique.mockResolvedValue(completedSale());
    const receipt = await service.getReceipt(1, true, cashier, '127.0.0.1');

    expect(receipt.isReprint).toBe(true);
    expect(receipt.reprintLabel).toBe('REPRINT');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.RECEIPT_REPRINT, entityId: 1 }));
  });

  it('hides other cashiers\' sales and refuses unpaid sales', async () => {
    prisma.sale.findUnique.mockResolvedValue(completedSale({ cashierId: 99 }));
    await expect(service.getReceipt(1, false, cashier)).rejects.toThrow(NotFoundException);

    prisma.sale.findUnique.mockResolvedValue(completedSale({ status: 'OPEN' }));
    await expect(service.getReceipt(1, false, cashier)).rejects.toThrow(ConflictException);
  });
});
