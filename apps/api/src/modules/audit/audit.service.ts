import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditActionName } from './audit.actions';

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
}
