import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DiscountKind, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { isUniqueViolation } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import type { CreateDiscountCodeDto, UpdateDiscountCodeDto } from './discount-codes.schemas';

@Injectable()
export class DiscountCodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async validate(code: string) {
    const found = await this.prisma.discountCode.findUnique({
      where: { code },
      select: { code: true, description: true, kind: true, value: true, active: true },
    });
    if (!found || !found.active) throw new NotFoundException('Discount code not found or not active');
    return found;
  }

  async list() {
    return this.prisma.discountCode.findMany({
      orderBy: [{ active: 'desc' }, { code: 'asc' }],
    });
  }

  async create(dto: CreateDiscountCodeDto, actor: AuthUser, ip?: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.discountCode.create({
          data: {
            code: dto.code,
            description: dto.description ?? null,
            kind: dto.kind,
            value: new Prisma.Decimal(dto.value).toDecimalPlaces(2),
            active: dto.active,
          },
        });
        await this.audit.log(
          {
            userId: actor.id,
            action: AuditAction.DISCOUNT_CODE_CREATED,
            entity: 'discount_code',
            entityId: created.id,
            details: { code: created.code, kind: created.kind, value: created.value.toFixed(2), active: created.active },
            ipAddress: ip,
          },
          tx,
        );
        return created;
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException({ code: 'DUPLICATE_CODE', message: `Discount code "${dto.code}" already exists` });
      }
      throw e;
    }
  }

  async update(id: number, dto: UpdateDiscountCodeDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.discountCode.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Discount code not found');

      const nextKind = dto.kind ?? existing.kind;
      const nextValue = dto.value !== undefined ? dto.value : Number(existing.value);
      if (nextKind === DiscountKind.PERCENT && nextValue > 100) {
        throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Percentage discount cannot exceed 100%' });
      }

      const data: Prisma.DiscountCodeUpdateInput = {};
      if (dto.description !== undefined) data.description = dto.description;
      if (dto.kind !== undefined) data.kind = dto.kind;
      if (dto.value !== undefined) data.value = new Prisma.Decimal(dto.value).toDecimalPlaces(2);
      if (dto.active !== undefined) data.active = dto.active;

      const updated = await tx.discountCode.update({ where: { id }, data });
      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.DISCOUNT_CODE_UPDATED,
          entity: 'discount_code',
          entityId: id,
          details: {
            code: updated.code,
            kind: updated.kind,
            value: updated.value.toFixed(2),
            active: updated.active,
          },
          ipAddress: ip,
        },
        tx,
      );
      return updated;
    });
  }
}
