import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { createProductSchema, updateProductSchema } from './products.schemas';
import { ProductsService } from './products.service';

const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };
const cashier = { id: 3, username: 'c', fullName: 'Cash', role: Role.CASHIER };
const D = (v: string) => new Prisma.Decimal(v);

const row = (o: Record<string, unknown> = {}) => ({
  id: 10, name: 'Sardines 155g', barcode: '4800010000011', sku: null, brand: null, size: null,
  categoryId: 1, supplierId: null, unit: 'can', costPrice: D('20.00'), sellingPrice: D('25.00'),
  stockQty: 0, reorderLevel: 10, archived: false,
  category: { id: 1, name: 'Canned Goods' }, supplier: null, ...o,
});

describe('ProductsService', () => {
  let tx: { product: { create: jest.Mock; update: jest.Mock } };
  let prisma: Record<string, any>;
  let audit: { log: jest.Mock };
  let service: ProductsService;

  const dto = { name: 'Sardines 155g', barcode: '4800010000011', categoryId: 1, unit: 'can', costPrice: 20, sellingPrice: 25 };

  beforeEach(() => {
    tx = { product: { create: jest.fn(), update: jest.fn() } };
    prisma = {
      category: { findUnique: jest.fn().mockResolvedValue({ id: 1, archived: false }) },
      supplier: { findUnique: jest.fn() },
      setting: { findUnique: jest.fn().mockResolvedValue({ defaultReorderLevel: 7 }) },
      product: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), findUniqueOrThrow: jest.fn() },
      $transaction: jest.fn((arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(tx) : Promise.all(arg as unknown[]))),
    };
    audit = { log: jest.fn() };
    service = new ProductsService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  describe('create (FR-04, FR-07)', () => {
    it('creates with stock 0, default reorder level from settings, and audits', async () => {
      tx.product.create.mockResolvedValue(row());
      await service.create(dto as never, admin);
      const data = tx.product.create.mock.calls[0][0].data;
      expect(data.stockQty).toBe(0);
      expect(data.reorderLevel).toBe(7);
      expect(data.costPrice.toFixed(2)).toBe('20.00');
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PRODUCT_CREATED }), tx);
    });

    it('rejects a duplicate barcode with DUPLICATE_BARCODE', async () => {
      tx.product.create.mockRejectedValue({ code: 'P2002', meta: { target: 'products_barcode_key' } });
      await expect(service.create(dto as never, admin)).rejects.toMatchObject({ response: { code: 'DUPLICATE_BARCODE' } });
    });

    it('rejects a duplicate SKU with DUPLICATE_SKU', async () => {
      tx.product.create.mockRejectedValue({ code: 'P2002', meta: { target: 'products_sku_key' } });
      await expect(service.create({ ...dto, sku: 'SAR-155' } as never, admin)).rejects.toThrow(ConflictException);
      tx.product.create.mockRejectedValue({ code: 'P2002', meta: { target: 'products_sku_key' } });
      await expect(service.create({ ...dto, sku: 'SAR-155' } as never, admin)).rejects.toMatchObject({ response: { code: 'DUPLICATE_SKU' } });
    });

    it('rejects an archived or missing category', async () => {
      prisma.category.findUnique.mockResolvedValue({ id: 1, archived: true });
      await expect(service.create(dto as never, admin)).rejects.toThrow(BadRequestException);
      prisma.category.findUnique.mockResolvedValue(null);
      await expect(service.create(dto as never, admin)).rejects.toThrow('Category not found');
    });
  });

  describe('update (FR-04)', () => {
    it('writes PRICE_CHANGE when cost or selling price changes', async () => {
      prisma.product.findUnique.mockResolvedValue(row());
      tx.product.update.mockResolvedValue(row({ sellingPrice: D('27.50') }));
      await service.update(10, { sellingPrice: 27.5 }, admin);
      const call = audit.log.mock.calls.find((c) => c[0].action === AuditAction.PRICE_CHANGE);
      expect(call[0].details.sellingPrice).toEqual({ from: '25.00', to: '27.50' });
      expect(audit.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PRODUCT_UPDATED }), tx);
    });

    it('does not audit a price change when the price is the same', async () => {
      prisma.product.findUnique.mockResolvedValue(row());
      prisma.product.findUniqueOrThrow.mockResolvedValue(row());
      await service.update(10, { sellingPrice: 25 }, admin);
      expect(tx.product.update).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('archives and restores with matching audit actions', async () => {
      prisma.product.findUnique.mockResolvedValue(row());
      tx.product.update.mockResolvedValue(row({ archived: true }));
      await service.update(10, { archived: true }, admin);
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PRODUCT_ARCHIVED }), tx);

      prisma.product.findUnique.mockResolvedValue(row({ archived: true }));
      await service.update(10, { archived: false }, admin);
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PRODUCT_RESTORED }), tx);
    });

    it('does not allow removing both barcode and SKU', async () => {
      prisma.product.findUnique.mockResolvedValue(row({ sku: null }));
      await expect(service.update(10, { barcode: null }, admin)).rejects.toThrow('needs a barcode or an SKU');
    });

    it('404s for an unknown product and maps duplicate barcodes on edit', async () => {
      prisma.product.findUnique.mockResolvedValue(null);
      await expect(service.update(99, { name: 'Other' }, admin)).rejects.toThrow(NotFoundException);
      prisma.product.findUnique.mockResolvedValue(row());
      tx.product.update.mockRejectedValue({ code: 'P2002', meta: { target: 'products_barcode_key' } });
      await expect(service.update(10, { barcode: '4800010000028' }, admin)).rejects.toMatchObject({ response: { code: 'DUPLICATE_BARCODE' } });
    });
  });

  describe('list / get visibility', () => {
    it('hides cost price and archived products from cashiers', async () => {
      prisma.product.findMany.mockResolvedValue([row()]);
      prisma.product.count.mockResolvedValue(1);
      const res = await service.list({ page: 1, pageSize: 20, includeArchived: true }, cashier);
      expect(res.items[0]).not.toHaveProperty('costPrice');
      expect(prisma.product.findMany.mock.calls[0][0].where.archived).toBe(false);
    });

    it('lets inventory staff include archived products and see cost', async () => {
      prisma.product.findMany.mockResolvedValue([row()]);
      prisma.product.count.mockResolvedValue(1);
      const res = await service.list({ page: 1, pageSize: 20, includeArchived: true }, admin);
      expect(res.items[0]).toHaveProperty('costPrice');
      expect(prisma.product.findMany.mock.calls[0][0].where).not.toHaveProperty('archived');
    });

    it('searches name, barcode, SKU and brand, and filters exact barcode', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);
      await service.list({ page: 2, pageSize: 10, search: 'sar', barcode: '4800010000011' }, admin);
      const arg = prisma.product.findMany.mock.calls[0][0];
      expect(arg.where.OR).toHaveLength(4);
      expect(arg.where.barcode).toBe('4800010000011');
      expect(arg.skip).toBe(10);
      expect(arg.take).toBe(10);
    });

    it('404s an archived product for a cashier', async () => {
      prisma.product.findUnique.mockResolvedValue(row({ archived: true }));
      await expect(service.get(10, cashier)).rejects.toThrow(NotFoundException);
    });
  });
});

describe('product schemas', () => {
  const base = { name: 'Sardines', categoryId: 1, unit: 'can', costPrice: 20, sellingPrice: 25 };

  it('requires a barcode or SKU', () => {
    expect(createProductSchema.safeParse(base).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, barcode: '4800010000011' }).success).toBe(true);
    expect(createProductSchema.safeParse({ ...base, sku: 'sar-155' }).success).toBe(true);
  });

  it('normalizes SKU to uppercase and treats empty barcode as missing', () => {
    const r = createProductSchema.parse({ ...base, barcode: '', sku: ' sar-155 ' });
    expect(r.sku).toBe('SAR-155');
    expect(r.barcode).toBeNull();
  });

  it('validates barcode digits and price rules', () => {
    expect(createProductSchema.safeParse({ ...base, barcode: 'ABC123' }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, barcode: '4800010000011', sellingPrice: 0 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, barcode: '4800010000011', costPrice: -1 }).success).toBe(false);
    expect(createProductSchema.safeParse({ ...base, barcode: '4800010000011', sellingPrice: 10.123 }).success).toBe(false);
  });

  it('rejects an empty update', () => {
    expect(updateProductSchema.safeParse({}).success).toBe(false);
    expect(updateProductSchema.safeParse({ archived: true }).success).toBe(true);
  });
});
