import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Prisma, Role } from '@prisma/client';
import type { Env } from '../../config/env';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import type { StockService } from '../inventory/stock.service';
import type { SalesService } from '../sales/sales.service';
import type { SmsService } from '../sms/sms.service';
import type { PaymentGateway } from './payment-gateway.types';
import { PaymentsService } from './payments.service';

const D = (v: string) => new Prisma.Decimal(v);
const cashier = { id: 3, username: 'c1', fullName: 'Cash One', role: Role.CASHIER };

const makeSale = (o: Record<string, unknown> = {}) => ({
  id: 1,
  transactionNo: 'SL-2026-000001',
  status: 'OPEN',
  cashierId: 3,
  shiftId: 10,
  total: D('56.00'),
  items: [
    { id: 1, productId: 8, quantity: 1 },
    { id: 2, productId: 5, quantity: 2 },
  ],
  ...o,
});

describe('PaymentsService (FR-22, FR-23, FR-10, FR-13)', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let stock: { decrease: jest.Mock; checkAvailability: jest.Mock };
  let sms: { notifyLowStock: jest.Mock };
  let audit: { log: jest.Mock };
  let sales: { view: jest.Mock };
  let config: { get: jest.Mock };
  let gateway: { createIntent: jest.Mock; checkStatus: jest.Mock; verifyWebhookSignature: jest.Mock };
  let service: PaymentsService;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn(),
      sale: { findUnique: jest.fn(), update: jest.fn() },
      shift: { findFirst: jest.fn().mockResolvedValue({ id: 10 }) },
      payment: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
    };
    prisma = {
      payment: { findUnique: jest.fn(), update: jest.fn() },
      $transaction: jest.fn((arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(tx) : Promise.all(arg as unknown[]))),
    };
    stock = {
      decrease: jest.fn().mockResolvedValue({ productId: 5, balanceAfter: 8 }),
      checkAvailability: jest.fn().mockResolvedValue([{ productId: 5, status: 'OK', blocked: false, message: null }]),
    };
    sms = { notifyLowStock: jest.fn().mockResolvedValue(undefined) };
    audit = { log: jest.fn() };
    sales = { view: jest.fn().mockResolvedValue({ id: 1, status: 'COMPLETED' }) };
    config = {
      get: jest.fn((key: string) => {
        if (key === 'PAYMENT_TIMEOUT_MS') return 25;
        if (key === 'PAYMENT_MODE') return 'simulation';
        return '';
      }),
    };
    gateway = {
      createIntent: jest.fn().mockResolvedValue({ providerRef: 'sim_ewallet_1', checkoutUrl: 'https://checkout.paymongo.sim/sim_ewallet_1' }),
      checkStatus: jest.fn().mockResolvedValue({ status: 'PENDING' }),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
    };
    service = new PaymentsService(
      prisma as unknown as PrismaService,
      stock as unknown as StockService,
      sms as unknown as SmsService,
      audit as unknown as AuditService,
      sales as unknown as SalesService,
      config as unknown as ConfigService<Env, true>,
      gateway as unknown as PaymentGateway,
    );
  });

  describe('Cash payments (FR-22)', () => {
    it('completes sale atomically, computes change, deducts stock in sorted productId order, and fires low-stock SMS', async () => {
      tx.sale.findUnique.mockResolvedValue(makeSale());
      tx.payment.create.mockResolvedValue({ id: 50, method: 'CASH', amount: D('56.00'), tendered: D('100.00'), changeGiven: D('44.00'), status: 'PAID' });

      const res = await service.pay(1, { method: 'CASH', tendered: 100 }, cashier, '127.0.0.1');

      expect(stock.decrease.mock.calls.map((c) => c[1].productId)).toEqual([5, 8]); // sorted ascending
      expect(stock.decrease.mock.calls[0][1]).toMatchObject({ type: 'SALE', referenceNo: 'SL-2026-000001', saleId: 1 });
      expect(tx.payment.create.mock.calls[0][0].data.changeGiven.toFixed(2)).toBe('44.00');
      expect(tx.sale.update.mock.calls[0][0].data.status).toBe('COMPLETED');
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.SALE_COMPLETED }), tx);
      expect(sms.notifyLowStock).toHaveBeenCalledWith([8, 5]);
      expect(res.timedOut).toBe(false);
    });

    it('rejects tendered < total without touching stock', async () => {
      tx.sale.findUnique.mockResolvedValue(makeSale());
      await expect(service.pay(1, { method: 'CASH', tendered: 50 }, cashier)).rejects.toThrow(BadRequestException);
      expect(stock.decrease).not.toHaveBeenCalled();
      expect(sms.notifyLowStock).not.toHaveBeenCalled();
    });

    it('aborts transaction and does not fire SMS when stock is insufficient', async () => {
      tx.sale.findUnique.mockResolvedValue(makeSale());
      stock.decrease.mockRejectedValueOnce(new ConflictException({ code: 'INSUFFICIENT_STOCK', message: 'Not enough stock' }));
      await expect(service.pay(1, { method: 'CASH', tendered: 100 }, cashier)).rejects.toMatchObject({ response: { code: 'INSUFFICIENT_STOCK' } });
      expect(tx.sale.update).not.toHaveBeenCalled();
      expect(sms.notifyLowStock).not.toHaveBeenCalled();
    });
  });

  describe('E-wallet / Card payments (FR-23)', () => {
    it('creates PENDING payment, sets sale PENDING_PAYMENT, and returns timedOut=true without deducting stock when unconfirmed', async () => {
      tx.sale.findUnique.mockResolvedValue(makeSale());
      const pendingPay = { id: 60, saleId: 1, method: 'EWALLET', status: 'PENDING', providerRef: 'sim_ewallet_1', checkoutUrl: 'https://checkout.paymongo.sim/sim_ewallet_1' };
      tx.payment.create.mockResolvedValue(pendingPay);
      prisma.payment.findUnique.mockResolvedValue(pendingPay);
      sales.view.mockResolvedValue({ id: 1, status: 'PENDING_PAYMENT' });

      const res = await service.pay(1, { method: 'EWALLET' }, cashier);

      expect(gateway.createIntent).toHaveBeenCalled();
      expect(tx.sale.update.mock.calls[0][0].data.status).toBe('PENDING_PAYMENT');
      expect(stock.decrease).not.toHaveBeenCalled();
      expect(res.timedOut).toBe(true);
      expect(res.payment.status).toBe('PENDING');
    });

    it('reopenPending supersedes pending payments and moves sale back to OPEN', async () => {
      tx.sale.findUnique.mockResolvedValue(makeSale({ status: 'PENDING_PAYMENT' }));
      await service.reopenPending(1, cashier);
      expect(tx.payment.updateMany).toHaveBeenCalledWith({ where: { saleId: 1, status: 'PENDING' }, data: { status: 'EXPIRED' } });
      expect(tx.sale.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { status: 'OPEN' } });
    });
  });

  describe('Webhooks & Dev simulate', () => {
    it('rejects invalid webhook signatures with 401', async () => {
      gateway.verifyWebhookSignature.mockReturnValue(false);
      await expect(service.handleWebhook('{}', 'bad', { providerRef: 'sim_1', status: 'PAID' })).rejects.toThrow(UnauthorizedException);
    });

    it('completes sale on valid PAID webhook and is idempotent if received again', async () => {
      prisma.payment.findUnique.mockResolvedValueOnce({ id: 60, saleId: 1, method: 'EWALLET', status: 'PENDING', sale: { id: 1, status: 'PENDING_PAYMENT' } });
      tx.sale.findUnique.mockResolvedValue(makeSale({ status: 'PENDING_PAYMENT' }));
      tx.payment.findUnique.mockResolvedValue({ id: 60, saleId: 1, method: 'EWALLET', status: 'PENDING', providerRef: 'sim_1' });
      tx.payment.update.mockResolvedValue({ id: 60, status: 'PAID', providerRef: 'sim_1' });

      const first = await service.handleWebhook('{}', 'good', { providerRef: 'sim_1', status: 'PAID' });
      expect(first.status).toBe('paid');
      expect(stock.decrease).toHaveBeenCalledTimes(2);

      // Second webhook delivery is a no-op
      stock.decrease.mockClear();
      prisma.payment.findUnique.mockResolvedValueOnce({ id: 60, saleId: 1, method: 'EWALLET', status: 'PAID', sale: { id: 1, status: 'COMPLETED' } });
      const second = await service.handleWebhook('{}', 'good', { providerRef: 'sim_1', status: 'PAID' });
      expect(second.status).toBe('already_paid');
      expect(stock.decrease).not.toHaveBeenCalled();
    });

    it('disables simulate endpoint when PAYMENT_MODE=live', async () => {
      config.get.mockReturnValue('live');
      await expect(service.simulate('sim_1', { status: 'PAID' }, cashier)).rejects.toThrow(NotFoundException);
    });
  });
});
