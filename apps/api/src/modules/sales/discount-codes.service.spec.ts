import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DiscountKind, Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { DiscountCodesService } from './discount-codes.service';

const D = (v: string) => new Prisma.Decimal(v);
const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };

describe('DiscountCodesService (FR-17, FR-30)', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let audit: { log: jest.Mock };
  let service: DiscountCodesService;

  beforeEach(() => {
    tx = {
      discountCode: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    prisma = {
      discountCode: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };
    audit = { log: jest.fn() };
    service = new DiscountCodesService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  it('creates a discount code, audits it, and maps duplicate codes to 409', async () => {
    tx.discountCode.create.mockResolvedValue({ id: 3, code: 'VIP10', kind: DiscountKind.PERCENT, value: D('10.00'), active: true });
    const created = await service.create({ code: 'VIP10', kind: DiscountKind.PERCENT, value: 10, active: true }, admin);
    expect(created.code).toBe('VIP10');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.DISCOUNT_CODE_CREATED }), tx);

    tx.discountCode.create.mockRejectedValueOnce({ code: 'P2002' });
    await expect(service.create({ code: 'VIP10', kind: DiscountKind.PERCENT, value: 10, active: true }, admin)).rejects.toThrow(ConflictException);
  });

  it('updates a discount code and blocks percent > 100', async () => {
    tx.discountCode.findUnique.mockResolvedValue({ id: 3, code: 'VIP10', kind: DiscountKind.PERCENT, value: D('10.00'), active: true });
    tx.discountCode.update.mockResolvedValue({ id: 3, code: 'VIP10', kind: DiscountKind.PERCENT, value: D('15.00'), active: false });

    await expect(service.update(3, { value: 150 }, admin)).rejects.toThrow(BadRequestException);

    const updated = await service.update(3, { value: 15, active: false }, admin);
    expect(updated.active).toBe(false);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.DISCOUNT_CODE_UPDATED }), tx);

    tx.discountCode.findUnique.mockResolvedValueOnce(null);
    await expect(service.update(99, { active: false }, admin)).rejects.toThrow(NotFoundException);
  });
});
