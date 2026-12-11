import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { PasswordService } from '../../common/security/password.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import {
  CreateUserDto,
  ListUsersQuery,
  publicUserSelect,
  UpdateUserDto,
} from './users.schemas';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  list(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? { OR: [{ username: { contains: query.search } }, { fullName: { contains: query.search } }] }
        : {}),
    };
    return this.prisma.user.findMany({ where, select: publicUserSelect, orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }] });
  }

  async get(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: publicUserSelect });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(dto: CreateUserDto, actor: AuthUser, ip?: string) {
    const passwordHash = await this.passwords.hash(dto.password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            username: dto.username,
            fullName: dto.fullName,
            role: dto.role,
            passwordHash,
            mustChangePassword: true,
          },
          select: publicUserSelect,
        });
        await this.audit.log(
          {
            userId: actor.id,
            action: AuditAction.ACCOUNT_CREATED,
            entity: 'user',
            entityId: user.id,
            details: { username: user.username, role: user.role },
            ipAddress: ip,
          },
          tx,
        );
        return user;
      });
    } catch (e) {
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002') {
        throw new ConflictException({ code: 'CONFLICT', message: 'Username already exists' });
      }
      throw e;
    }
  }

  async update(id: number, dto: UpdateUserDto, actor: AuthUser, ip?: string) {
    const newHash = dto.resetPassword ? await this.passwords.hash(dto.resetPassword) : undefined;

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id } });
      if (!target) throw new NotFoundException('User not found');

      const nextRole = dto.role ?? target.role;
      const nextActive = dto.isActive ?? target.isActive;
      const roleChanged = nextRole !== target.role;
      const activeChanged = nextActive !== target.isActive;

      if (id === actor.id && (roleChanged || (activeChanged && !nextActive))) {
        throw new ConflictException({
          code: 'SELF_MODIFICATION',
          message: 'You cannot change your own role or deactivate your own account',
        });
      }

      const losesAdmin = target.role === Role.ADMIN && target.isActive && (nextRole !== Role.ADMIN || !nextActive);
      if (losesAdmin) {
        const otherAdmins = await tx.user.count({ where: { role: Role.ADMIN, isActive: true, id: { not: id } } });
        if (otherAdmins === 0) {
          throw new ConflictException({ code: 'LAST_ADMIN', message: 'At least one active admin account is required' });
        }
      }

      const data: Prisma.UserUpdateInput = {};
      if (dto.fullName !== undefined) data.fullName = dto.fullName;
      if (roleChanged) data.role = nextRole;
      if (activeChanged) data.isActive = nextActive;
      if (newHash) {
        data.passwordHash = newHash;
        data.mustChangePassword = true;
      }

      const updated = await tx.user.update({ where: { id }, data, select: publicUserSelect });

      const base = { userId: actor.id, entity: 'user', entityId: id, ipAddress: ip } as const;
      if (dto.fullName !== undefined && dto.fullName !== target.fullName) {
        await this.audit.log({ ...base, action: AuditAction.ACCOUNT_UPDATED, details: { fullName: { from: target.fullName, to: dto.fullName } } }, tx);
      }
      if (roleChanged) {
        await this.audit.log({ ...base, action: AuditAction.ROLE_CHANGED, details: { from: target.role, to: nextRole } }, tx);
      }
      if (activeChanged) {
        await this.audit.log({ ...base, action: nextActive ? AuditAction.ACCOUNT_REACTIVATED : AuditAction.ACCOUNT_DEACTIVATED }, tx);
      }
      if (newHash) {
        await this.audit.log({ ...base, action: AuditAction.PASSWORD_RESET }, tx);
      }
      return updated;
    });
  }
}
