import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import type { StockService } from '../inventory/stock.service';
import { VoidRequestsService } from './void-requests.service';

const D = (v: string) => new Prisma.Decimal(v);
const cashier = { id: 3, username: 'c1', fullName: 'Cash', role: Role.CASHIER };
const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };

describe('VoidRequestsService (FR-21)', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let stock: { increase: jest.Mock };
  let audit: { log: jest.Mock };
  let service: VoidRequestsService;

  const saleRow = (o: Record<string, unknown> = {}) => ({ id: 1, transactionNo: 'SL-2026-000001', cashierId: 3, status: 'COMPLETED', total: D('56.00'), ...o });
  const pendingRequest = (type: 'VOID' | 'REFUND' = 'VOID', saleOver: Record<string, unknown> = {}) => ({
    id: 9, saleId: 1, type, reason: 'wrong item', status: 'PENDING', requestedById: 3,
    sale: { ...saleRow(saleOver), items: [{ productId: 8, quantity: 1 }, { productId: 5, quantity: 2 }] },
  });

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn(),
      sale: { findUnique: jest.fn(), update: jest.fn() },
      voidRequest: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      payment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    prisma = {
      voidRequest: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      $transaction: jest.fn((arg: unknown) => (typeof arg === 'function' ? (arg as (t: unknown) => unknown)(tx) : Promise.all(arg as unknown[]))),
    };
    stock = { increase: jest.fn() };
    audit = { log: jest.fn() };
    service = new VoidRequestsService(prisma as unknown as PrismaService, stock as unknown as StockService, audit as unknown as AuditService);
  });

  describe('request', () => {
    it('creates a PENDING request for the cashier\'s own completed sale and audits it', async () => {
      tx.sale.findUnique.mockResolvedValue(saleRow());
      tx.voidRequest.findFirst.mockResolvedValue(null);
      tx.voidRequest.create.mockResolvedValue({ id: 9 });
      await service.request(1, { type: 'VOID', reason: 'wrong item' }, cashier);
      expect(tx.voidRequest.create.mock.calls[0][0].data).toEqual({ saleId: 1, type: 'VOID', reason: 'wrong item', requestedById: 3 });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.VOID_REQUESTED }), tx);
      await service.request(1, { type: 'REFUND', reason: 'returned' }, cashier);
      expect(audit.log).toHaveBeenLastCalledWith(expect.objectContaining({ action: AuditAction.REFUND_REQUESTED }), tx);
    });

    it('404 for other cashiers\' sales; refuses unpaid, already voided and duplicate requests', async () => {
      tx.sale.findUnique.mockResolvedValue(saleRow({ cashierId: 99 }));
      await expect(service.request(1, { type: 'VOID', reason: 'abc' }, cashier)).rejects.toThrow(NotFoundException);

      tx.sale.findUnique.mockResolvedValue(saleRow({ status: 'OPEN' }));
      await expect(service.request(1, { type: 'VOID', reason: 'abc' }, cashier)).rejects.toMatchObject({ response: { code: 'SALE_NOT_COMPLETED' } });
      tx.sale.findUnique.mockResolvedValue(saleRow({ status: 'VOIDED' }));
      await expect(service.request(1, { type: 'VOID', reason: 'abc' }, cashier)).rejects.toThrow('already voided');

      tx.sale.findUnique.mockResolvedValue(saleRow());
      tx.voidRequest.findFirst.mockResolvedValue({ id: 4 });
      await expect(service.request(1, { type: 'VOID', reason: 'abc' }, cashier)).rejects.toMatchObject({ response: { code: 'REQUEST_PENDING' } });
      expect(tx.voidRequest.create).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('cashiers only see their own requests, admins see all', async () => {
      await service.list({ page: 1, pageSize: 20 }, cashier);
      expect(prisma.voidRequest.findMany.mock.calls[0][0].where).toEqual({ requestedById: 3 });
      await service.list({ page: 1, pageSize: 20, status: 'PENDING' as never }, admin);
      expect(prisma.voidRequest.findMany.mock.calls[1][0].where).toEqual({ status: 'PENDING' });
    });
  });

  describe('decide', () => {
    it('approving a VOID restores stock for every line (sorted), marks the sale VOIDED, and audits', async () => {
      tx.voidRequest.findUnique.mockResolvedValue(pendingRequest('VOID'));
      tx.voidRequest.update.mockResolvedValue({ id: 9, status: 'APPROVED' });
      const res = await service.decide(9, { decision: 'APPROVE' }, admin);

      expect(stock.increase.mock.calls.map((c) => c[1].productId)).toEqual([5, 8]);
      expect(stock.increase.mock.calls[0][1]).toMatchObject({
        quantity: 2, type: 'VOID', referenceNo: 'SL-2026-000001', saleId: 1, userId: 1,
      });
      expect(tx.sale.update.mock.calls[0][0].data.status).toBe('VOIDED');
      expect(tx.voidRequest.update.mock.calls[0][0].data).toMatchObject({ status: 'APPROVED', decidedById: 1 });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.VOID }), tx);
      expect(res.manualProviderRefund).toBe(false);
    });

    it('approving a REFUND uses movement type REFUND and flags e-wallet money to return manually', async () => {
      tx.voidRequest.findUnique.mockResolvedValue(pendingRequest('REFUND'));
      tx.voidRequest.update.mockResolvedValue({ id: 9 });
      tx.payment.findMany.mockResolvedValue([{ method: 'EWALLET' }]);
      const res = await service.decide(9, { decision: 'APPROVE' }, admin);
      expect(stock.increase.mock.calls[0][1].type).toBe('REFUND');
      expect(tx.sale.update.mock.calls[0][0].data.status).toBe('REFUNDED');
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.REFUND }), tx);
      expect(res.manualProviderRefund).toBe(true);
    });

    it('rejecting changes no stock and no sale status', async () => {
      tx.voidRequest.findUnique.mockResolvedValue(pendingRequest('VOID'));
      tx.voidRequest.update.mockResolvedValue({ id: 9, status: 'REJECTED' });
      await service.decide(9, { decision: 'REJECT', note: 'customer was wrong' }, admin);
      expect(stock.increase).not.toHaveBeenCalled();
      expect(tx.sale.update).not.toHaveBeenCalled();
      expect(tx.voidRequest.update.mock.calls[0][0].data).toMatchObject({ status: 'REJECTED', decisionNote: 'customer was wrong' });
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.VOID_REJECTED }), tx);
    });

    it('cannot decide twice, 404s unknown requests, and refuses when the sale is no longer completed', async () => {
      tx.voidRequest.findUnique.mockResolvedValue({ ...pendingRequest(), status: 'APPROVED' });
      await expect(service.decide(9, { decision: 'APPROVE' }, admin)).rejects.toMatchObject({ response: { code: 'ALREADY_DECIDED' } });
      expect(stock.increase).not.toHaveBeenCalled();

      tx.voidRequest.findUnique.mockResolvedValue(null);
      await expect(service.decide(9, { decision: 'APPROVE' }, admin)).rejects.toThrow(NotFoundException);

      tx.voidRequest.findUnique.mockResolvedValue(pendingRequest('VOID', { status: 'VOIDED' }));
      await expect(service.decide(9, { decision: 'APPROVE' }, admin)).rejects.toThrow(ConflictException);
      expect(stock.increase).not.toHaveBeenCalled();
    });
  });
});
