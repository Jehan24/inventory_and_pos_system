import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { manilaDayEndExclusive, manilaDayStart } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, type AuditActionName } from './audit.actions';
import type { ListAuditLogsQuery } from './audit.schemas';

export interface AuditEntry {
  userId?: number | null;
  action: AuditActionName;
  entity?: string;
  entityId?: string | number;
  details?: Prisma.InputJsonValue;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass `tx` to write the audit row inside the caller's DB transaction. */
  async log(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const db = tx ?? this.prisma;
    await db.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId === undefined ? undefined : String(entry.entityId),
        details: entry.details,
        ipAddress: entry.ipAddress,
      },
    });
  }

  /** FR-29: Admin audit log viewer with date, user, action, entity, and keyword filters. */
  async list(q: ListAuditLogsQuery) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (q.from) createdAt.gte = manilaDayStart(q.from);
    if (q.to) createdAt.lt = manilaDayEndExclusive(q.to);

    const where: Prisma.AuditLogWhereInput = {
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.action ? { action: q.action } : {}),
      ...(q.entity ? { entity: q.entity } : {}),
      ...(q.from || q.to ? { createdAt } : {}),
      ...(q.search
        ? {
            OR: [
              { action: { contains: q.search } },
              { entity: { contains: q.search } },
              { entityId: { contains: q.search } },
              { user: { username: { contains: q.search } } },
              { user: { fullName: { contains: q.search } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          user: { select: { id: true, username: true, fullName: true, role: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      total,
      page: q.page,
      pageSize: q.pageSize,
      actions: Object.values(AuditAction),
    };
  }
}
