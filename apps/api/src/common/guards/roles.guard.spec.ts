import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

function ctx(user?: { role: Role }): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(meta: Record<string, unknown>) {
  const reflector = { getAllAndOverride: jest.fn((key: string) => meta[key]) } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  it('allows public routes', () => {
    expect(guardWith({ [IS_PUBLIC_KEY]: true }).canActivate(ctx())).toBe(true);
  });

  it('denies protected routes that declare no roles (default deny)', () => {
    expect(() => guardWith({}).canActivate(ctx({ role: Role.ADMIN }))).toThrow(ForbiddenException);
  });

  it('allows a user whose role is listed', () => {
    expect(guardWith({ [ROLES_KEY]: [Role.ADMIN] }).canActivate(ctx({ role: Role.ADMIN }))).toBe(true);
  });

  it('forbids a user whose role is not listed', () => {
    expect(() => guardWith({ [ROLES_KEY]: [Role.ADMIN] }).canActivate(ctx({ role: Role.CASHIER }))).toThrow(
      ForbiddenException,
    );
  });
});
