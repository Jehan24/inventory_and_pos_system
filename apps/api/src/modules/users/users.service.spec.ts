import { ConflictException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { PasswordService } from '../../common/security/password.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { UsersService } from './users.service';
import { createUserSchema, updateUserSchema } from './users.schemas';

describe('UsersService', () => {
  const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };
  let tx: { user: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock; count: jest.Mock } };
  let prisma: { $transaction: jest.Mock };
  let audit: { log: jest.Mock };
  let service: UsersService;

  const target = (o: Partial<{ id: number; role: Role; isActive: boolean }> = {}) => ({
    id: 2, username: 'bob', fullName: 'Bob', role: Role.CASHIER, isActive: true, ...o,
  });

  beforeEach(() => {
    tx = { user: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), count: jest.fn() } };
    prisma = { $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)) };
    audit = { log: jest.fn() };
    const passwords = { hash: jest.fn().mockResolvedValue('$2b$hash') } as unknown as PasswordService;
    service = new UsersService(prisma as unknown as PrismaService, passwords, audit as unknown as AuditService);
  });

  it('creates a user with a hashed password, forced password change, and audit entry', async () => {
    tx.user.create.mockResolvedValue({ id: 5, username: 'maria', role: Role.CASHIER });
    await service.create({ username: 'maria', fullName: 'Maria S', role: Role.CASHIER, password: 'Temp1234' }, admin);
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).toBe('$2b$hash');
    expect(data.mustChangePassword).toBe(true);
    expect(data).not.toHaveProperty('password');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.ACCOUNT_CREATED }), tx);
  });

  it('maps a duplicate username to 409 CONFLICT', async () => {
    tx.user.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      service.create({ username: 'maria', fullName: 'Maria S', role: Role.CASHIER, password: 'Temp1234' }, admin),
    ).rejects.toThrow(ConflictException);
  });

  it('404s when updating a missing user', async () => {
    tx.user.findUnique.mockResolvedValue(null);
    await expect(service.update(99, { fullName: 'X Y' }, admin)).rejects.toThrow(NotFoundException);
  });

  it('blocks an admin from deactivating or demoting themselves', async () => {
    tx.user.findUnique.mockResolvedValue(target({ id: 1, role: Role.ADMIN }));
    await expect(service.update(1, { isActive: false }, admin)).rejects.toMatchObject({
      response: { code: 'SELF_MODIFICATION' },
    });
    await expect(service.update(1, { role: Role.CASHIER }, admin)).rejects.toMatchObject({
      response: { code: 'SELF_MODIFICATION' },
    });
  });

  it('keeps at least one active admin', async () => {
    tx.user.findUnique.mockResolvedValue(target({ id: 2, role: Role.ADMIN }));
    tx.user.count.mockResolvedValue(0);
    await expect(service.update(2, { isActive: false }, admin)).rejects.toMatchObject({
      response: { code: 'LAST_ADMIN' },
    });
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('deactivates a cashier and audits ACCOUNT_DEACTIVATED', async () => {
    tx.user.findUnique.mockResolvedValue(target());
    tx.user.update.mockResolvedValue({ id: 2, isActive: false });
    await service.update(2, { isActive: false }, admin);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.ACCOUNT_DEACTIVATED }), tx);
  });

  it('resets a password, forces change, and audits PASSWORD_RESET', async () => {
    tx.user.findUnique.mockResolvedValue(target());
    tx.user.update.mockResolvedValue({ id: 2 });
    await service.update(2, { resetPassword: 'Temp5678' }, admin);
    const data = tx.user.update.mock.calls[0][0].data;
    expect(data.passwordHash).toBe('$2b$hash');
    expect(data.mustChangePassword).toBe(true);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PASSWORD_RESET }), tx);
  });

  it('records a role change', async () => {
    tx.user.findUnique.mockResolvedValue(target());
    tx.user.update.mockResolvedValue({ id: 2 });
    await service.update(2, { role: Role.INVENTORY_STAFF }, admin);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.ROLE_CHANGED }), tx);
  });
});

describe('user schemas', () => {
  it('normalizes username to lowercase and enforces password policy', () => {
    const ok = createUserSchema.parse({ username: ' Maria.S ', fullName: 'Maria', role: 'CASHIER', password: 'abcd1234' });
    expect(ok.username).toBe('maria.s');
    expect(createUserSchema.safeParse({ username: 'maria', fullName: 'Maria', role: 'CASHIER', password: 'short1' }).success).toBe(false);
    expect(createUserSchema.safeParse({ username: 'maria', fullName: 'Maria', role: 'CASHIER', password: 'onlyletters' }).success).toBe(false);
  });

  it('rejects an empty update', () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
  });
});
