import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { SequenceService } from '../../common/sequence.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import type { StockService } from '../inventory/stock.service';
import { SalesService } from './sales.service';

const D = (v: string) => new Prisma.Decimal(v);
const cashier = { id: 3, username: 'c1', fullName: 'Cash One', role: Role.CASHIER };
const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };

const item = (o: Record<string, unknown> = {}) => ({
  id: 11, saleId: 1, productId: 5, productName: 'Sardines', barcode: '4800010000011',
  unitPrice: D('25.00'), unitCost: D('20.00'), quantity: 2, lineTotal: D('50.00'), ...o,
});
const sale = (o: Record<string, unknown> = {}) => ({
  id: 1, transactionNo: 'SL-2026-000001', status: 'OPEN', cashierId: 3, shiftId: 10, vatRate: D('12.00'), total: D('0'),
  discountType: null, discountCodeId: null, items: [] as ReturnType<typeof item>[], ...o,
});
const product = (o: Record<string, unknown> = {}) => ({
  id: 5, name: 'Sardines', barcode: '4800010000011', sellingPrice: D('25.00'), costPrice: D('20.00'), archived: false, ...o,
});

describe('SalesService', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let stock: { checkAvailability: jest.Mock };
  let sequences: { nextNumber: jest.Mock };
  let audit: { log: jest.Mock };
  let service: SalesService;

  const arrange = (s: ReturnType<typeof sale>) => {
    tx.sale.findUnique.mockResolvedValue(s);
    tx.sale.findUniqueOrThrow.mockResolvedValue({ ...s, discountCode: null });
  };
  const run = (dto: Record<string, unknown>, actor = cashier) => service.update(1, dto as never, actor);

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn(),
      shift: { findFirst: jest.fn().mockResolvedValue({ id: 10 }) },
      sale: { findUnique: jest.fn(), findFirst: jest.fn(), findUniqueOrThrow: jest.fn(), create: jest.fn(), update: jest.fn() },
      saleItem: { create: jest.fn(), update: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
      payment: { updateMany: jest.fn() },
      product: { findUnique: jest.fn() },
      setting: { findUnique: jest.fn().mockResolvedValue({ vatRate: D('12.00') }) },
      discountCode: { findUnique: jest.fn() },
    };
    prisma = {
      sale: { findUnique: jest.fn().mockResolvedValue({ ...sale(), items: [], discountCode: null, cashier: { id: 3, fullName: 'Cash One' }, payments: [] }), findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
      $transaction: jest.fn((arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(tx) : Promise.all(arg as unknown[]))),
    };
    stock = { checkAvailability: jest.fn().mockResolvedValue([{ productId: 5, status: 'OK', blocked: false, message: null }]) };
    sequences = { nextNumber: jest.fn().mockResolvedValue('SL-2026-000001') };
    audit = { log: jest.fn() };
    service = new SalesService(prisma as unknown as PrismaService, stock as unknown as StockService, sequences as unknown as SequenceService, audit as unknown as AuditService);
  });

  describe('create (FR-15, FR-19, FR-25)', () => {
    it('starts a cart with an SL-YYYY-000001 number, open shiftId and the current VAT rate', async () => {
      tx.sale.findFirst.mockResolvedValue(null);
      tx.sale.create.mockResolvedValue({ id: 1 });
      await service.create(cashier);
      expect(sequences.nextNumber).toHaveBeenCalledWith(tx, 'SL');
      expect(tx.sale.create.mock.calls[0][0].data).toMatchObject({ transactionNo: 'SL-2026-000001', cashierId: 3, shiftId: 10, status: 'OPEN' });
      expect(tx.sale.create.mock.calls[0][0].data.vatRate.toString()).toBe('12');
    });

    it('refuses to start a sale when the cashier has no open shift (FR-25)', async () => {
      tx.shift.findFirst.mockResolvedValue(null);
      await expect(service.create(cashier)).rejects.toMatchObject({ response: { code: 'NO_OPEN_SHIFT' } });
      expect(tx.sale.create).not.toHaveBeenCalled();
    });

    it('returns the cashier\'s existing open cart instead of creating another', async () => {
      tx.sale.findFirst.mockResolvedValue({ id: 7, status: 'OPEN', transactionNo: 'SL-2026-000007' });
      await service.create(cashier);
      expect(tx.sale.create).not.toHaveBeenCalled();
      expect(sequences.nextNumber).not.toHaveBeenCalled();
    });
  });

  describe('cart items (FR-15, FR-16)', () => {
    it('adds a new line with a price snapshot and recalculates totals', async () => {
      arrange(sale());
      tx.product.findUnique.mockResolvedValue(product());
      tx.sale.findUniqueOrThrow.mockResolvedValue({ ...sale(), items: [item({ quantity: 2 })], discountCode: null });
      await run({ action: 'ADD_ITEM', productId: 5, quantity: 2 });
      expect(tx.saleItem.create.mock.calls[0][0].data).toMatchObject({ saleId: 1, productId: 5, productName: 'Sardines', quantity: 2 });
      expect(tx.saleItem.create.mock.calls[0][0].data.lineTotal.toFixed(2)).toBe('50.00');
      const totals = tx.sale.update.mock.calls[0][0].data;
      expect([totals.subtotal, totals.vatAmount, totals.total].map((d: Prisma.Decimal) => d.toFixed(2))).toEqual(['50.00', '6.00', '56.00']);
    });

    it('merges the same product into one line', async () => {
      arrange(sale({ items: [item({ quantity: 2 })] }));
      tx.product.findUnique.mockResolvedValue(product());
      await run({ action: 'ADD_ITEM', productId: 5, quantity: 3 });
      expect(tx.saleItem.create).not.toHaveBeenCalled();
      expect(tx.saleItem.update.mock.calls[0][0].data.quantity).toBe(5);
      expect(tx.saleItem.update.mock.calls[0][0].data.lineTotal.toFixed(2)).toBe('125.00');
      expect(stock.checkAvailability.mock.calls[0][0]).toEqual([{ productId: 5, quantity: 5 }]);
    });

    it('blocks zero-stock items (FR-14) and archived products', async () => {
      arrange(sale());
      tx.product.findUnique.mockResolvedValue(product());
      stock.checkAvailability.mockResolvedValue([{ status: 'OUT_OF_STOCK', blocked: true, message: '"Sardines" is out of stock' }]);
      await expect(run({ action: 'ADD_ITEM', productId: 5, quantity: 1 })).rejects.toMatchObject({ response: { code: 'OUT_OF_STOCK' } });
      expect(tx.saleItem.create).not.toHaveBeenCalled();

      tx.product.findUnique.mockResolvedValue(product({ archived: true }));
      await expect(run({ action: 'ADD_ITEM', productId: 5, quantity: 1 })).rejects.toMatchObject({ response: { code: 'ARCHIVED' } });
      tx.product.findUnique.mockResolvedValue(null);
      await expect(run({ action: 'ADD_ITEM', productId: 5, quantity: 1 })).rejects.toThrow(NotFoundException);
    });

    it('warns (does not block) when the cart quantity is more than the stock', async () => {
      arrange(sale());
      tx.product.findUnique.mockResolvedValue(product());
      const warn = { productId: 5, status: 'EXCEEDS_STOCK', blocked: false, message: 'Only 3 of "Sardines" in stock (cart has 5)' };
      stock.checkAvailability.mockResolvedValue([warn]);
      prisma.sale.findUnique.mockResolvedValue({ ...sale(), items: [item({ quantity: 5 })], discountCode: null, cashier: {}, payments: [] });
      const res = await run({ action: 'ADD_ITEM', productId: 5, quantity: 5 });
      expect(tx.saleItem.create).toHaveBeenCalled();
      expect(res.warnings).toEqual([warn]);
    });

    it('lets the cashier reduce a quantity even if the product ran out meanwhile, but checks increases', async () => {
      arrange(sale({ items: [item({ quantity: 4 })] }));
      stock.checkAvailability.mockResolvedValue([{ status: 'OUT_OF_STOCK', blocked: true, message: 'out' }]);
      await expect(run({ action: 'SET_QUANTITY', productId: 5, quantity: 2 })).resolves.toBeDefined();
      expect(tx.saleItem.update.mock.calls[0][0].data.quantity).toBe(2);
      await expect(run({ action: 'SET_QUANTITY', productId: 5, quantity: 9 })).rejects.toThrow(ConflictException);
    });

    it('removes and clears items; 404 for an item that is not in the cart', async () => {
      arrange(sale({ items: [item()] }));
      await run({ action: 'REMOVE_ITEM', productId: 5 });
      expect(tx.saleItem.delete).toHaveBeenCalledWith({ where: { id: 11 } });
      await expect(run({ action: 'REMOVE_ITEM', productId: 99 })).rejects.toThrow(NotFoundException);
      await run({ action: 'CLEAR_ITEMS' });
      expect(tx.saleItem.deleteMany).toHaveBeenCalledWith({ where: { saleId: 1 } });
    });

    it('does not allow edits unless the sale is OPEN', async () => {
      arrange(sale({ status: 'HELD', items: [item()] }));
      await expect(run({ action: 'ADD_ITEM', productId: 5, quantity: 1 })).rejects.toMatchObject({ response: { code: 'SALE_NOT_EDITABLE' } });
      arrange(sale({ status: 'COMPLETED' }));
      await expect(run({ action: 'CLEAR_ITEMS' })).rejects.toMatchObject({ response: { code: 'SALE_NOT_EDITABLE' } });
    });

    it('hides other cashiers\' sales (and unknown ids) behind 404', async () => {
      arrange(sale({ cashierId: 99 }));
      await expect(run({ action: 'CLEAR_ITEMS' })).rejects.toThrow(NotFoundException);
      tx.sale.findUnique.mockResolvedValue(null);
      await expect(run({ action: 'CLEAR_ITEMS' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('discounts (FR-17) and totals (FR-18)', () => {
    it('Senior/PWD: 20% off, ID number recorded, VAT on the discounted amount', async () => {
      arrange(sale());
      tx.sale.findUniqueOrThrow.mockResolvedValue({ ...sale({ discountType: 'SENIOR_CITIZEN' }), items: [item({ quantity: 2 })], discountCode: null });
      await run({ action: 'APPLY_ID_DISCOUNT', discountType: 'SENIOR_CITIZEN', idNumber: 'SC-123456' });
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({ discountType: 'SENIOR_CITIZEN', discountIdNumber: 'SC-123456', discountCodeId: null });
      const t = tx.sale.update.mock.calls[1][0].data;
      expect([t.subtotal, t.discountAmount, t.vatAmount, t.total].map((d: Prisma.Decimal) => d.toFixed(2))).toEqual(['50.00', '10.00', '4.80', '44.80']);
    });

    it('applies an active code and rejects unknown or disabled codes', async () => {
      arrange(sale());
      tx.discountCode.findUnique.mockResolvedValue({ id: 2, code: 'SAVE20', active: true });
      await run({ action: 'APPLY_CODE', code: 'SAVE20' });
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({ discountType: 'CODE', discountCodeId: 2, discountIdNumber: null });

      tx.discountCode.findUnique.mockResolvedValue({ id: 2, code: 'SAVE20', active: false });
      await expect(run({ action: 'APPLY_CODE', code: 'SAVE20' })).rejects.toThrow('not valid');
      tx.discountCode.findUnique.mockResolvedValue(null);
      await expect(run({ action: 'APPLY_CODE', code: 'NOPE' })).rejects.toThrow('not valid');
    });

    it('a FIXED code is capped at the subtotal', async () => {
      arrange(sale({ items: [item({ quantity: 2 })] }));
      tx.sale.findUniqueOrThrow.mockResolvedValue({
        ...sale({ discountType: 'CODE', discountCodeId: 2 }),
        items: [item({ unitPrice: D('10.00'), quantity: 1 })],
        discountCode: { kind: 'FIXED', value: D('50.00') },
      });
      await run({ action: 'SET_QUANTITY', productId: 5, quantity: 1 });
      const t = tx.sale.update.mock.calls[0][0].data;
      expect([t.discountAmount, t.total].map((d: Prisma.Decimal) => d.toFixed(2))).toEqual(['10.00', '0.00']);
    });

    it('removes a discount', async () => {
      arrange(sale({ discountType: 'PWD' }));
      await run({ action: 'REMOVE_DISCOUNT' });
      expect(tx.sale.update.mock.calls[0][0].data).toEqual({ discountType: null, discountIdNumber: null, discountCodeId: null });
    });
  });

  describe('hold / resume / cancel (FR-20)', () => {
    it('holds a sale with items and refuses an empty one', async () => {
      arrange(sale({ items: [item()] }));
      await run({ action: 'HOLD' });
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({ status: 'HELD' });
      expect(tx.sale.update.mock.calls[0][0].data.heldAt).toBeInstanceOf(Date);

      arrange(sale());
      await expect(run({ action: 'HOLD' })).rejects.toMatchObject({ response: { code: 'EMPTY_SALE' } });
    });

    it('resumes a held sale, refreshing prices and dropping archived items, with notices', async () => {
      arrange(sale({ status: 'HELD', items: [item({ id: 11, productId: 5 }), item({ id: 12, productId: 6, productName: 'Old Soda' })] }));
      tx.sale.findFirst.mockResolvedValue(null);
      tx.product.findUnique
        .mockResolvedValueOnce(product({ sellingPrice: D('27.50') }))
        .mockResolvedValueOnce(product({ id: 6, name: 'Old Soda', archived: true }));
      prisma.sale.findUnique.mockResolvedValue({ ...sale(), items: [], discountCode: null, cashier: {}, payments: [] });
      const res = await run({ action: 'RESUME' });
      expect(tx.saleItem.update.mock.calls[0][0].data.unitPrice.toFixed(2)).toBe('27.50');
      expect(tx.saleItem.update.mock.calls[0][0].data.lineTotal.toFixed(2)).toBe('55.00');
      expect(tx.saleItem.delete).toHaveBeenCalledWith({ where: { id: 12 } });
      expect(res.notices).toEqual(['Price of "Sardines" changed from 25.00 to 27.50', '"Old Soda" was removed because it is no longer sold']);
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({ status: 'OPEN', heldAt: null });
    });

    it('will not resume while another cart is open, or a sale that is not held', async () => {
      arrange(sale({ status: 'HELD', items: [item()] }));
      tx.sale.findFirst.mockResolvedValue({ transactionNo: 'SL-2026-000002' });
      await expect(run({ action: 'RESUME' })).rejects.toMatchObject({ response: { code: 'OPEN_SALE_EXISTS' } });
      arrange(sale());
      await expect(run({ action: 'RESUME' })).rejects.toMatchObject({ response: { code: 'SALE_NOT_HELD' } });
    });

    it('drops an invalid discount code on resume', async () => {
      arrange(sale({ status: 'HELD', items: [item()], discountType: 'CODE', discountCodeId: 2 }));
      tx.sale.findFirst.mockResolvedValue(null);
      tx.product.findUnique.mockResolvedValue(product());
      tx.discountCode.findUnique.mockResolvedValue({ id: 2, active: false });
      const res = await run({ action: 'RESUME' });
      expect(res.notices).toContain('The discount code is no longer valid and was removed');
      expect(tx.sale.update.mock.calls[0][0].data.discountType).toBeNull();
    });

    it('cancels an unpaid or pending-payment sale without approval, auditing only if it had items', async () => {
      arrange(sale({ status: 'HELD', items: [item()], total: D('56.00') }));
      await run({ action: 'CANCEL' });
      expect(tx.sale.update.mock.calls[0][0].data).toMatchObject({ status: 'VOIDED' });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.SALE_CANCELLED }), tx);

      arrange(sale({ status: 'PENDING_PAYMENT', items: [item()], total: D('56.00') }));
      await run({ action: 'CANCEL' });
      expect(tx.payment.updateMany).toHaveBeenCalledWith({ where: { saleId: 1, status: 'PENDING' }, data: { status: 'EXPIRED' } });

      audit.log.mockClear();
      arrange(sale());
      await run({ action: 'CANCEL' });
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('a paid sale cannot be cancelled directly', async () => {
      arrange(sale({ status: 'COMPLETED' }));
      await expect(run({ action: 'CANCEL' })).rejects.toMatchObject({ response: { code: 'SALE_NOT_CANCELLABLE' } });
    });
  });

  describe('read access', () => {
    it('a cashier cannot read another cashier\'s sale, an admin can', async () => {
      prisma.sale.findUnique.mockResolvedValue({ ...sale({ cashierId: 99 }), items: [], discountCode: null, cashier: {}, payments: [] });
      await expect(service.get(1, cashier)).rejects.toThrow(NotFoundException);
      await expect(service.get(1, admin)).resolves.toBeDefined();
    });

    it('lists only the cashier\'s own sales and returns { sale: null } when there is no open cart', async () => {
      prisma.sale.findMany.mockResolvedValue([]);
      prisma.sale.count.mockResolvedValue(0);
      await service.list({ page: 1, pageSize: 20, status: 'HELD' as never }, cashier);
      expect(prisma.sale.findMany.mock.calls[0][0].where).toEqual({ cashierId: 3, status: 'HELD' });
      prisma.sale.findFirst.mockResolvedValue(null);
      expect(await service.current(cashier)).toEqual({ sale: null });
    });
  });
});
