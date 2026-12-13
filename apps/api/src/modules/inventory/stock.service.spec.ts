import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { StockService } from './stock.service';
import { stockStatus } from './stock-status';

describe('StockService', () => {
  let tx: { product: { update: jest.Mock; updateMany: jest.Mock; findUnique: jest.Mock }; stockMovement: { create: jest.Mock } };
  let prisma: { product: { findMany: jest.Mock } };
  let service: StockService;
  const t = () => tx as unknown as Prisma.TransactionClient;
  const base = { productId: 5, type: StockMovementType.ADJUSTMENT, userId: 2, referenceNo: 'ADJ-2026-000001' };

  beforeEach(() => {
    tx = {
      product: { update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
      stockMovement: { create: jest.fn() },
    };
    prisma = { product: { findMany: jest.fn() } };
    service = new StockService(prisma as unknown as PrismaService);
  });

  describe('increase', () => {
    it('adds stock and records a positive movement with the new balance', async () => {
      tx.product.update.mockResolvedValue({ id: 5, name: 'Sardines', stockQty: 15, reorderLevel: 10 });
      const res = await service.increase(t(), { ...base, quantity: 5, stockInId: 9, type: StockMovementType.STOCK_IN });
      expect(tx.product.update.mock.calls[0][0].data).toEqual({ stockQty: { increment: 5 } });
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        productId: 5, type: 'STOCK_IN', quantity: 5, balanceAfter: 15, referenceNo: 'ADJ-2026-000001', stockInId: 9, userId: 2,
      });
      expect(res).toEqual({ productId: 5, name: 'Sardines', balanceAfter: 15, reorderLevel: 10 });
    });

    it('404s for an unknown product', async () => {
      tx.product.update.mockRejectedValue({ code: 'P2025' });
      await expect(service.increase(t(), { ...base, quantity: 1 })).rejects.toThrow(NotFoundException);
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });
  });

  describe('decrease (BRL-01: never negative)', () => {
    it('uses a conditional update and records a negative movement', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 1 });
      tx.product.findUnique.mockResolvedValue({ id: 5, name: 'Sardines', stockQty: 7, reorderLevel: 10 });
      const res = await service.decrease(t(), { ...base, quantity: 3, reason: 'DAMAGED', note: 'dropped' });
      expect(tx.product.updateMany.mock.calls[0][0]).toEqual({
        where: { id: 5, stockQty: { gte: 3 } },
        data: { stockQty: { decrement: 3 } },
      });
      expect(tx.stockMovement.create.mock.calls[0][0].data).toMatchObject({ quantity: -3, balanceAfter: 7, reason: 'DAMAGED', note: 'dropped' });
      expect(res.balanceAfter).toBe(7);
    });

    it('refuses with 409 INSUFFICIENT_STOCK and writes no movement', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 0 });
      tx.product.findUnique.mockResolvedValue({ id: 5, name: 'Sardines', stockQty: 2, reorderLevel: 10 });
      await expect(service.decrease(t(), { ...base, quantity: 3 })).rejects.toMatchObject({
        response: { code: 'INSUFFICIENT_STOCK' },
      });
      await expect(service.decrease(t(), { ...base, quantity: 3 })).rejects.toThrow(ConflictException);
      expect(tx.stockMovement.create).not.toHaveBeenCalled();
    });

    it('404s for an unknown product', async () => {
      tx.product.updateMany.mockResolvedValue({ count: 0 });
      tx.product.findUnique.mockResolvedValue(null);
      await expect(service.decrease(t(), { ...base, quantity: 1 })).rejects.toThrow(NotFoundException);
    });
  });

  it('rejects zero, negative and fractional quantities', async () => {
    for (const q of [0, -2, 1.5]) {
      await expect(service.increase(t(), { ...base, quantity: q })).rejects.toThrow(BadRequestException);
      await expect(service.decrease(t(), { ...base, quantity: q })).rejects.toThrow(BadRequestException);
    }
  });

  describe('checkAvailability (FR-14)', () => {
    it('warns when quantity exceeds stock, blocks zero stock, archived and unknown', async () => {
      prisma.product.findMany.mockResolvedValue([
        { id: 1, name: 'A', stockQty: 5, archived: false },
        { id: 2, name: 'B', stockQty: 0, archived: false },
        { id: 3, name: 'C', stockQty: 9, archived: true },
        { id: 4, name: 'D', stockQty: 10, archived: false },
      ]);
      const res = await service.checkAvailability([
        { productId: 1, quantity: 3 }, { productId: 1, quantity: 4 }, // summed => 7 > 5
        { productId: 2, quantity: 1 }, { productId: 3, quantity: 1 }, { productId: 4, quantity: 2 }, { productId: 99, quantity: 1 },
      ]);
      const by = Object.fromEntries(res.map((r) => [r.productId, r]));
      expect(by[1]).toMatchObject({ status: 'EXCEEDS_STOCK', blocked: false, requested: 7, available: 5 });
      expect(by[2]).toMatchObject({ status: 'OUT_OF_STOCK', blocked: true });
      expect(by[3]).toMatchObject({ status: 'ARCHIVED', blocked: true });
      expect(by[4]).toMatchObject({ status: 'OK', blocked: false, message: null });
      expect(by[99]).toMatchObject({ status: 'NOT_FOUND', blocked: true });
    });
  });
});

describe('stockStatus (FR-11)', () => {
  it('labels In / Low / Out of stock', () => {
    expect(stockStatus(0, 10)).toBe('OUT_OF_STOCK');
    expect(stockStatus(-1, 10)).toBe('OUT_OF_STOCK');
    expect(stockStatus(1, 10)).toBe('LOW_STOCK');
    expect(stockStatus(10, 10)).toBe('LOW_STOCK'); // at the reorder level counts as low
    expect(stockStatus(11, 10)).toBe('IN_STOCK');
    expect(stockStatus(1, 0)).toBe('IN_STOCK');
  });
});
