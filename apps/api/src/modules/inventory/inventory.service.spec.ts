import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdjustmentReason, Role, StockMovementType } from '@prisma/client';
import type { SequenceService } from '../../common/sequence.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import type { SmsService } from '../sms/sms.service';
import { InventoryService } from './inventory.service';
import type { StockService } from './stock.service';

const inv = { id: 2, username: 'inv', fullName: 'Inv', role: Role.INVENTORY_STAFF };

describe('InventoryService', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let stock: { increase: jest.Mock; decrease: jest.Mock };
  let sequences: { nextNumber: jest.Mock };
  let audit: { log: jest.Mock };
  let sms: { notifyLowStock: jest.Mock };
  let service: InventoryService;

  beforeEach(() => {
    tx = { stockIn: { create: jest.fn() }, product: { findUnique: jest.fn() } };
    prisma = {
      supplier: { findUnique: jest.fn().mockResolvedValue({ id: 1, name: 'Acme', archived: false }) },
      product: { findMany: jest.fn(), count: jest.fn() },
      stockMovement: { findMany: jest.fn(), count: jest.fn() },
      $queryRaw: jest.fn(),
      $transaction: jest.fn((arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(tx) : Promise.all(arg as unknown[]))),
    };
    stock = { increase: jest.fn().mockResolvedValue({ balanceAfter: 0, reorderLevel: 10 }), decrease: jest.fn() };
    sequences = { nextNumber: jest.fn().mockResolvedValue('SI-2026-000001') };
    audit = { log: jest.fn() };
    sms = { notifyLowStock: jest.fn() };
    service = new InventoryService(
      prisma as unknown as PrismaService, stock as unknown as StockService, sequences as unknown as SequenceService,
      audit as unknown as AuditService, sms as unknown as SmsService,
    );
  });

  describe('stockIn (FR-08)', () => {
    const dto = {
      supplierId: 1, deliveryDate: '2026-12-10', note: 'Morning delivery',
      items: [{ productId: 9, quantity: 20, unitCost: 18.5 }, { productId: 3, quantity: 5, unitCost: 40 }],
    };

    it('creates the delivery, increases stock per item (sorted by product id) and audits, in one transaction', async () => {
      prisma.product.findMany.mockResolvedValue([{ id: 3, name: 'A', archived: false }, { id: 9, name: 'B', archived: false }]);
      tx.stockIn.create.mockResolvedValue({ id: 77, referenceNo: 'SI-2026-000001' });

      const res = await service.stockIn(dto, inv);

      expect(res.referenceNo).toBe('SI-2026-000001');
      expect(sequences.nextNumber).toHaveBeenCalledWith(tx, 'SI');
      expect(stock.increase.mock.calls.map((c) => c[1].productId)).toEqual([3, 9]);
      expect(stock.increase.mock.calls[0][1]).toMatchObject({
        quantity: 5, type: StockMovementType.STOCK_IN, referenceNo: 'SI-2026-000001', stockInId: 77, userId: 2,
      });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.STOCK_IN }), tx);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('rejects unknown/archived suppliers and unknown/archived products before touching stock', async () => {
      prisma.supplier.findUnique.mockResolvedValueOnce(null);
      await expect(service.stockIn(dto, inv)).rejects.toThrow('Supplier not found');
      prisma.supplier.findUnique.mockResolvedValueOnce({ id: 1, name: 'Acme', archived: true });
      await expect(service.stockIn(dto, inv)).rejects.toThrow('Supplier is archived');

      prisma.product.findMany.mockResolvedValue([{ id: 3, name: 'A', archived: false }]);
      await expect(service.stockIn(dto, inv)).rejects.toThrow('Product #9 not found');
      prisma.product.findMany.mockResolvedValue([{ id: 3, name: 'A', archived: false }, { id: 9, name: 'B', archived: true }]);
      await expect(service.stockIn(dto, inv)).rejects.toThrow('archived');
      expect(stock.increase).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('adjust (FR-09)', () => {
    const arrange = (stockQty: number) => tx.product.findUnique.mockResolvedValue({ id: 5, name: 'Sardines', stockQty });

    it('decreases stock for a loss, audits, then triggers the low-stock check after commit', async () => {
      arrange(10);
      sequences.nextNumber.mockResolvedValue('ADJ-2026-000001');
      stock.decrease.mockResolvedValue({ balanceAfter: 7, reorderLevel: 10 });
      const res = await service.adjust({ productId: 5, reason: AdjustmentReason.DAMAGED, quantityChange: -3, note: 'dropped' }, inv);
      expect(stock.decrease.mock.calls[0][1]).toMatchObject({ quantity: 3, reason: 'DAMAGED', note: 'dropped', type: 'ADJUSTMENT' });
      expect(res).toMatchObject({ quantityChange: -3, balanceBefore: 10, balanceAfter: 7, referenceNo: 'ADJ-2026-000001' });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.STOCK_ADJUSTMENT }), tx);
      expect(sms.notifyLowStock).toHaveBeenCalledWith([5]);
    });

    it('turns a counted quantity into the right signed change; increases do not trigger SMS', async () => {
      arrange(10);
      stock.increase.mockResolvedValue({ balanceAfter: 15, reorderLevel: 10 });
      const res = await service.adjust({ productId: 5, reason: AdjustmentReason.COUNT_CORRECTION, countedQuantity: 15, note: 'shelf count' }, inv);
      expect(stock.increase.mock.calls[0][1].quantity).toBe(5);
      expect(res.quantityChange).toBe(5);
      expect(sms.notifyLowStock).not.toHaveBeenCalled();
    });

    it('refuses a no-op count and unknown products', async () => {
      arrange(10);
      await expect(
        service.adjust({ productId: 5, reason: AdjustmentReason.COUNT_CORRECTION, countedQuantity: 10, note: 'same' }, inv),
      ).rejects.toThrow(BadRequestException);
      tx.product.findUnique.mockResolvedValue(null);
      await expect(
        service.adjust({ productId: 9, reason: AdjustmentReason.LOST, quantityChange: -1, note: 'lost it' }, inv),
      ).rejects.toThrow(NotFoundException);
    });

    it('propagates INSUFFICIENT_STOCK and sends no SMS', async () => {
      arrange(2);
      stock.decrease.mockRejectedValue(new Error('INSUFFICIENT_STOCK'));
      await expect(
        service.adjust({ productId: 5, reason: AdjustmentReason.LOST, quantityChange: -5, note: 'lost items' }, inv),
      ).rejects.toThrow('INSUFFICIENT_STOCK');
      expect(sms.notifyLowStock).not.toHaveBeenCalled();
    });
  });

  describe('levels (FR-11)', () => {
    const row = (id: number, stockQty: number, reorderLevel: number) => ({ id, name: `P${id}`, stockQty, reorderLevel, category: { id: 1, name: 'C' } });

    it('adds a status label per product and a summary of counts, without cost prices', async () => {
      prisma.product.findMany.mockResolvedValue([row(1, 0, 10), row(2, 4, 10), row(3, 50, 10)]);
      prisma.product.count.mockResolvedValue(3);
      prisma.$queryRaw.mockResolvedValue([{ inStock: '1', lowStock: 1n, outOfStock: 1 }]);
      const res = await service.levels({ page: 1, pageSize: 20 });
      expect(res.items.map((i) => i.status)).toEqual(['OUT_OF_STOCK', 'LOW_STOCK', 'IN_STOCK']);
      expect(res.summary).toEqual({ inStock: 1, lowStock: 1, outOfStock: 1 });
      expect(prisma.product.findMany.mock.calls[0][0].select).not.toHaveProperty('costPrice');
      expect(prisma.product.findMany.mock.calls[0][0].where.archived).toBe(false);
    });

    it('filters by status through a column-to-column SQL lookup', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 2 }, { id: 8 }]).mockResolvedValueOnce([{ inStock: 0, lowStock: 2, outOfStock: 0 }]);
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);
      await service.levels({ page: 1, pageSize: 20, status: 'LOW_STOCK' });
      expect(prisma.product.findMany.mock.calls[0][0].where.id).toEqual({ in: [2, 8] });
    });
  });

  describe('movements (FR-12)', () => {
    it('filters by product, type and Manila-day date range, newest first', async () => {
      prisma.stockMovement.findMany.mockResolvedValue([]);
      prisma.stockMovement.count.mockResolvedValue(0);
      await service.movements({ page: 2, pageSize: 10, productId: 4, type: StockMovementType.SALE, from: '2026-12-01', to: '2026-12-11' });
      const arg = prisma.stockMovement.findMany.mock.calls[0][0];
      expect(arg.where.productId).toBe(4);
      expect(arg.where.type).toBe('SALE');
      expect(arg.where.createdAt.gte.toISOString()).toBe('2026-11-30T16:00:00.000Z');
      expect(arg.where.createdAt.lt.toISOString()).toBe('2026-12-11T16:00:00.000Z');
      expect(arg.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
      expect(arg.skip).toBe(10);
    });
  });
});
