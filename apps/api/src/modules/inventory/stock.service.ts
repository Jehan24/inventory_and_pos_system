import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AdjustmentReason, Prisma, StockMovementType } from '@prisma/client';
import { isRecordNotFound } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';

export interface StockChange {
  productId: number;
  /** Always a positive whole number; the method (increase/decrease) decides the sign. */
  quantity: number;
  type: StockMovementType;
  userId: number;
  referenceNo: string;
  reason?: AdjustmentReason;
  note?: string;
  saleId?: number;
  stockInId?: number;
}

export interface StockChangeResult {
  productId: number;
  name: string;
  balanceAfter: number;
  reorderLevel: number;
}

export type AvailabilityStatus = 'OK' | 'EXCEEDS_STOCK' | 'OUT_OF_STOCK' | 'NOT_FOUND' | 'ARCHIVED';

export interface AvailabilityResult {
  productId: number;
  name: string | null;
  requested: number;
  available: number;
  status: AvailabilityStatus;
  /** true = the item cannot be sold at all (FR-14: zero stock). EXCEEDS_STOCK is only a warning. */
  blocked: boolean;
  message: string | null;
}

/**
 * The ONLY place that changes products.stock_qty (BRL-01, NFR-09).
 * Every change runs inside the caller's transaction and writes a stock_movements row (FR-12).
 */
@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  private assertQty(q: number): void {
    if (!Number.isInteger(q) || q <= 0) throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Quantity must be a positive whole number' });
  }

  /** Stock-in, void/refund restore, positive adjustments. */
  async increase(tx: Prisma.TransactionClient, c: StockChange): Promise<StockChangeResult> {
    this.assertQty(c.quantity);
    let p: { id: number; name: string; stockQty: number; reorderLevel: number };
    try {
      p = await tx.product.update({
        where: { id: c.productId },
        data: { stockQty: { increment: c.quantity } },
        select: { id: true, name: true, stockQty: true, reorderLevel: true },
      });
    } catch (e) {
      if (isRecordNotFound(e)) throw new NotFoundException('Product not found');
      throw e;
    }
    await this.record(tx, c, c.quantity, p.stockQty);
    return { productId: p.id, name: p.name, balanceAfter: p.stockQty, reorderLevel: p.reorderLevel };
  }

  /**
   * Sale deduction, negative adjustments. Uses a conditional UPDATE so stock can never go below zero,
   * even with two cashiers selling the last item at the same moment.
   */
  async decrease(tx: Prisma.TransactionClient, c: StockChange): Promise<StockChangeResult> {
    this.assertQty(c.quantity);
    const res = await tx.product.updateMany({
      where: { id: c.productId, stockQty: { gte: c.quantity } },
      data: { stockQty: { decrement: c.quantity } },
    });
    const p = await tx.product.findUnique({
      where: { id: c.productId },
      select: { id: true, name: true, stockQty: true, reorderLevel: true },
    });
    if (!p) throw new NotFoundException('Product not found');
    if (res.count === 0) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Not enough stock for "${p.name}": ${p.stockQty} available, ${c.quantity} requested`,
      });
    }
    await this.record(tx, c, -c.quantity, p.stockQty);
    return { productId: p.id, name: p.name, balanceAfter: p.stockQty, reorderLevel: p.reorderLevel };
  }

  private record(tx: Prisma.TransactionClient, c: StockChange, signedQty: number, balanceAfter: number) {
    return tx.stockMovement.create({
      data: {
        productId: c.productId,
        type: c.type,
        quantity: signedQty,
        balanceAfter,
        reason: c.reason,
        note: c.note,
        referenceNo: c.referenceNo,
        userId: c.userId,
        saleId: c.saleId,
        stockInId: c.stockInId,
      },
    });
  }

  /**
   * FR-14 (used by the POS cart in Milestone 5): warn when the cart quantity is more than the available stock
   * and block items with zero stock. Same product listed twice is summed first.
   */
  async checkAvailability(items: { productId: number; quantity: number }[]): Promise<AvailabilityResult[]> {
    const wanted = new Map<number, number>();
    for (const i of items) wanted.set(i.productId, (wanted.get(i.productId) ?? 0) + i.quantity);
    const products = await this.prisma.product.findMany({
      where: { id: { in: [...wanted.keys()] } },
      select: { id: true, name: true, stockQty: true, archived: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    return [...wanted.entries()].map(([productId, requested]): AvailabilityResult => {
      const p = byId.get(productId);
      const base = { productId, requested, name: p?.name ?? null, available: p?.stockQty ?? 0 };
      if (!p) return { ...base, status: 'NOT_FOUND', blocked: true, message: 'Product not found' };
      if (p.archived) return { ...base, status: 'ARCHIVED', blocked: true, message: `"${p.name}" is no longer sold` };
      if (p.stockQty <= 0) return { ...base, status: 'OUT_OF_STOCK', blocked: true, message: `"${p.name}" is out of stock` };
      if (requested > p.stockQty) {
        return { ...base, status: 'EXCEEDS_STOCK', blocked: false, message: `Only ${p.stockQty} of "${p.name}" in stock (cart has ${requested})` };
      }
      return { ...base, status: 'OK', blocked: false, message: null };
    });
  }
}
