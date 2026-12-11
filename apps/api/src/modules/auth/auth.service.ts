import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import type { AuthUser, JwtPayload } from '../../common/types/auth-user';
import { PasswordService } from '../../common/security/password.service';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import { publicUserSelect } from '../users/users.schemas';
import type { ChangePasswordDto, LoginDto } from './auth.schemas';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async login(dto: LoginDto, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } });
    const valid = await this.passwords.compare(dto.password, user?.passwordHash ?? null);

    if (!user || !valid) {
      await this.audit.log({
        userId: user?.id ?? null,
        action: AuditAction.LOGIN_FAILED,
        entity: 'user',
        entityId: user?.id,
        details: { username: dto.username },
        ipAddress: ip,
      });
      throw new UnauthorizedException('Invalid username or password');
    }
    if (!user.isActive) {
      throw new ForbiddenException({ code: 'ACCOUNT_DEACTIVATED', message: 'This account has been deactivated' });
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({ userId: user.id, action: AuditAction.LOGIN, entity: 'user', entityId: user.id, ipAddress: ip });
    return this.buildSession(user);
  }

  /** Sliding session (FR-02): the client calls this while the user is active. */
  async refresh(actor: AuthUser) {
    const user = await this.prisma.user.findUnique({ where: { id: actor.id } });
    if (!user || !user.isActive) throw new UnauthorizedException('Account is inactive or no longer exists');
    return this.buildSession(user);
  }

  async me(actor: AuthUser) {
    const user = await this.prisma.user.findUnique({ where: { id: actor.id }, select: publicUserSelect });
    if (!user) throw new UnauthorizedException('Account no longer exists');
    return user;
  }

  async logout(actor: AuthUser, ip?: string): Promise<void> {
    await this.audit.log({ userId: actor.id, action: AuditAction.LOGOUT, entity: 'user', entityId: actor.id, ipAddress: ip });
  }

  async changePassword(actor: AuthUser, dto: ChangePasswordDto, ip?: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: actor.id } });
    if (!user || !(await this.passwords.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
      await this.audit.log({ userId: user.id, action: AuditAction.PASSWORD_CHANGED, entity: 'user', entityId: user.id, ipAddress: ip }, tx);
    });
  }

  private buildSession(user: User) {
    const payload: JwtPayload = { sub: user.id, username: user.username, role: user.role };
    return {
      accessToken: this.jwt.sign(payload),
      tokenType: 'Bearer' as const,
      expiresIn: this.config.get('JWT_EXPIRES_IN_SECONDS', { infer: true }),
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        isActive: user.isActive,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }
}
