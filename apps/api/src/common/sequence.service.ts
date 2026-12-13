import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { manilaYear } from './utils/dates';
import { isUniqueViolation } from './utils/prisma-errors';

/**
 * Atomic, gap-free counters for human-readable numbers (FR-19, FR-08...).
 * Must be called with the caller's transaction: if the transaction rolls back, the number is not consumed.
 */
@Injectable()
export class SequenceService {
  async next(tx: Prisma.TransactionClient, key: string): Promise<number> {
    for (let attempt = 1; ; attempt++) {
      try {
        const row = await tx.sequence.upsert({
          where: { key },
          create: { key, value: 1 },
          update: { value: { increment: 1 } },
        });
        return row.value;
      } catch (e) {
        // Two transactions creating the very first row at the same time: the loser retries as an update.
        if (isUniqueViolation(e) && attempt < 3) continue;
        throw e;
      }
    }
  }

  /** e.g. nextNumber(tx, 'SI') => "SI-2026-000001"; nextNumber(tx, 'SL') => "SL-2026-000001" */
  async nextNumber(tx: Prisma.TransactionClient, prefix: string, at: Date = new Date()): Promise<string> {
    const year = manilaYear(at);
    const n = await this.next(tx, `${prefix}-${year}`);
    return `${prefix}-${year}-${String(n).padStart(6, '0')}`;
  }
}
