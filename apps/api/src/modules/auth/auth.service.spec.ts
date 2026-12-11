import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import type { Env } from '../../config/env';
import { PasswordService } from '../../common/security/password.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const config = { get: (k: string) => (k === 'BCRYPT_ROUNDS' ? 4 : 900) } as unknown as ConfigService<Env, true>;
  const passwords = new PasswordService(config);
  let prisma: { user: { findUnique: jest.Mock; update: jest.Mock }; $transaction: jest.Mock };
  let audit: { log: jest.Mock };
  let jwt: { sign: jest.Mock };
  let service: AuthService;
  let hash: string;

  const baseUser = () => ({
    id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN,
    isActive: true, mustChangePassword: false, passwordHash: hash,
  });

  beforeAll(async () => { hash = await passwords.hash('Secret123'); });

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn(), update: jest.fn() }, $transaction: jest.fn() };
    audit = { log: jest.fn() };
    jwt = { sign: jest.fn().mockReturnValue('signed.jwt') };
    service = new AuthService(
      prisma as unknown as PrismaService, jwt as unknown as JwtService, passwords,
      audit as unknown as AuditService, config,
    );
  });

  it('logs in with valid credentials, returns a token and audits LOGIN', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const res = await service.login({ username: 'admin', password: 'Secret123' }, '1.2.3.4');
    expect(res.accessToken).toBe('signed.jwt');
    expect(res.expiresIn).toBe(900);
    expect(res.user).not.toHaveProperty('passwordHash');
    expect(jwt.sign).toHaveBeenCalledWith({ sub: 1, username: 'admin', role: Role.ADMIN });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.LOGIN, userId: 1 }));
  });

  it('rejects a wrong password with a generic 401 and audits LOGIN_FAILED', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    await expect(service.login({ username: 'admin', password: 'nope' })).rejects.toThrow(UnauthorizedException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.LOGIN_FAILED }));
    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it('rejects an unknown username with the same generic message', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ username: 'ghost', password: 'x' })).rejects.toThrow('Invalid username or password');
  });

  it('forbids a deactivated account even with the right password', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), isActive: false });
    await expect(service.login({ username: 'admin', password: 'Secret123' })).rejects.toThrow(ForbiddenException);
  });

  it('refresh rejects users deactivated after the token was issued', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...baseUser(), isActive: false });
    await expect(service.refresh({ id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('changePassword requires the correct current password', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const actor = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };
    await expect(service.changePassword(actor, { currentPassword: 'bad', newPassword: 'NewPass123' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('changePassword stores a new hash and clears mustChangePassword', async () => {
    prisma.user.findUnique.mockResolvedValue(baseUser());
    const tx = { user: { update: jest.fn() } };
    prisma.$transaction.mockImplementation((fn: (t: unknown) => Promise<void>) => fn(tx));
    const actor = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };
    await service.changePassword(actor, { currentPassword: 'Secret123', newPassword: 'NewPass123' });
    const data = tx.user.update.mock.calls[0][0].data;
    expect(data.mustChangePassword).toBe(false);
    expect(data.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: AuditAction.PASSWORD_CHANGED }), tx);
  });
});
