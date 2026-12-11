import type { Role } from '@prisma/client';

/** The authenticated user attached to req.user by JwtStrategy. */
export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: Role;
}

export interface JwtPayload {
  sub: number;
  username: string;
  role: Role;
}
