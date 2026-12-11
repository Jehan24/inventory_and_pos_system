import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const ROLES_KEY = 'roles';
export const ALL_ROLES: Role[] = [Role.ADMIN, Role.INVENTORY_STAFF, Role.CASHIER];

/** Default policy is DENY: every protected handler must declare its roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
/** Any authenticated, active user. */
export const AnyRole = () => SetMetadata(ROLES_KEY, ALL_ROLES);
