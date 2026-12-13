import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { SequenceService } from '../../common/sequence.service';
import type { AuthUser } from '../../common/types/auth-user';
import { dateOnly, manilaDayEndExclusive, manilaDayStart } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import { SmsService } from '../sms/sms.service';
import type { AdjustmentDto, LevelsQuery, MovementsQuery, StockInDto } from './inventory.schemas';
import { StockService } from './stock.service';
import { stockStatus, type StockStatus } from './stock-status';

const bad = (message: string) => new BadRequestException({ code: 'VALIDATION_ERROR', message });

const statusIdsSql = (status: StockStatus) => {
  switch (status) {
    case 'OUT_OF_STOCK':
      return Prisma.sql`SELECT id FROM products WHERE archived = 0 AND stock_qty <= 0`;
    case 'LOW_STOCK':
      return Prisma.sql`SELECT id FROM products WHERE archived = 0 AND stock_qty > 0 AND stock_qty <= reorder_level`;
    case 'IN_STOCK':
      return Prisma.sql`SELECT id FROM products WHERE archived = 0 AND stock_qty > reorder_level`;
  }
};

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
    private readonly sms: SmsService,
  ) {}

  // ───────────── FR-08 Stock-in
  async stockIn(dto: StockInDto, actor: AuthUser, ip?: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) throw bad('Supplier not found');
    if (supplier.archived) throw bad('Supplier is archived');

    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.items.map((i) => i.productId) } },
      select: { id: true, name: true, archived: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const item of dto.items) {
      const p = byId.get(item.productId);
      if (!p) throw bad(`Product #${item.productId} not found`);
      if (p.archived) throw bad(`"${p.name}" is archived. Restore it before receiving stock`);
    }

    // Consistent lock order (by product id) avoids deadlocks between concurrent deliveries and sales.
    const items = [...dto.items].sort((a, b) => a.productId - b.productId);

    return this.prisma.$transaction(async (tx) => {
      const referenceNo = await this.sequences.nextNumber(tx, 'SI');
      const stockIn = await tx.stockIn.create({
        data: {
          referenceNo,
          supplierId: dto.supplierId,
          deliveryDate: dateOnly(dto.deliveryDate),
          note: dto.note || null,
          createdById: actor.id,
          items: {
            create: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitCost: new Prisma.Decimal(i.unitCost) })),
          },
        },
        include: {
          supplier: { select: { id: true, name: true } },
          items: { include: { product: { select: { id: true, name: true, barcode: true } } } },
        },
      });
      for (const i of items) {
        await this.stock.increase(tx, {
          productId: i.productId,
          quantity: i.quantity,
          type: StockMovementType.STOCK_IN,
          userId: actor.id,
          referenceNo,
          stockInId: stockIn.id,
        });
      }
      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.STOCK_IN,
          entity: 'stock_in',
          entityId: stockIn.id,
          details: { referenceNo, supplier: supplier.name, lines: items.length, units: items.reduce((s, i) => s + i.quantity, 0) },
          ipAddress: ip,
        },
        tx,
      );
      return stockIn;
    });
  }

  // ───────────── FR-09 Adjustment
  async adjust(dto: AdjustmentDto, actor: AuthUser, ip?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: dto.productId },
        select: { id: true, name: true, stockQty: true },
      });
      if (!product) throw new NotFoundException('Product not found');

      const delta = dto.countedQuantity !== undefined ? dto.countedQuantity - product.stockQty : (dto.quantityChange as number);
      if (delta === 0) throw bad('The counted quantity equals the current stock. Nothing to adjust');

      const referenceNo = await this.sequences.nextNumber(tx, 'ADJ');
      const change = {
        productId: product.id,
        quantity: Math.abs(delta),
        type: StockMovementType.ADJUSTMENT,
        userId: actor.id,
        referenceNo,
        reason: dto.reason,
        note: dto.note,
      };
      const res = delta > 0 ? await this.stock.increase(tx, change) : await this.stock.decrease(tx, change);

      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.STOCK_ADJUSTMENT,
          entity: 'product',
          entityId: product.id,
          details: { product: product.name, reason: dto.reason, from: product.stockQty, to: res.balanceAfter, change: delta, note: dto.note, referenceNo },
          ipAddress: ip,
        },
        tx,
      );
      return {
        referenceNo,
        productId: product.id,
        productName: product.name,
        reason: dto.reason,
        quantityChange: delta,
        balanceBefore: product.stockQty,
        balanceAfter: res.balanceAfter,
        reorderLevel: res.reorderLevel,
      };
    });

    // After commit, never inside the transaction: SMS problems must not undo the adjustment (NFR-08).
    if (result.quantityChange < 0) await this.sms.notifyLowStock([result.productId]);
    return result;
  }

  // ───────────── FR-11 Stock levels
  async levels(q: LevelsQuery) {
    const where: Prisma.ProductWhereInput = {
      archived: false,
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.search
        ? { OR: [{ name: { contains: q.search } }, { barcode: { contains: q.search } }, { sku: { contains: q.search } }, { brand: { contains: q.search } }] }
        : {}),
    };

    if (q.status) {
      const rows = await this.prisma.$queryRaw<{ id: number }[]>(statusIdsSql(q.status));
      where.id = { in: rows.map((r) => r.id) };
    }

    const [rows, total, summaryRows] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        // Deliberately no cost price: this list is visible to cashiers too.
        select: {
          id: true, name: true, barcode: true, sku: true, brand: true, size: true, unit: true,
          stockQty: true, reorderLevel: true, category: { select: { id: true, name: true } },
        },
      }),
      this.prisma.product.count({ where }),
      this.prisma.$queryRaw<{ inStock: unknown; lowStock: unknown; outOfStock: unknown }[]>`
        SELECT COALESCE(SUM(stock_qty > reorder_level), 0) AS inStock,
               COALESCE(SUM(stock_qty > 0 AND stock_qty <= reorder_level), 0) AS lowStock,
               COALESCE(SUM(stock_qty <= 0), 0) AS outOfStock
        FROM products WHERE archived = 0`,
    ]);

    const s = summaryRows[0];
    return {
      items: rows.map((r) => ({ ...r, status: stockStatus(r.stockQty, r.reorderLevel) })),
      total,
      page: q.page,
      pageSize: q.pageSize,
      summary: { inStock: Number(s?.inStock ?? 0), lowStock: Number(s?.lowStock ?? 0), outOfStock: Number(s?.outOfStock ?? 0) },
    };
  }

  // ───────────── FR-12 Movement history
  async movements(q: MovementsQuery) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (q.from) createdAt.gte = manilaDayStart(q.from);
    if (q.to) createdAt.lt = manilaDayEndExclusive(q.to);
    const where: Prisma.StockMovementWhereInput = {
      ...(q.productId ? { productId: q.productId } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(q.from || q.to ? { createdAt } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          product: { select: { id: true, name: true, barcode: true, unit: true } },
          user: { select: { id: true, fullName: true, username: true } },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }
}
