import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import type { UpdateSettingsDto } from './settings.schemas';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get() {
    const existing = await this.prisma.setting.findUnique({ where: { id: 1 } });
    if (existing) return existing;
    return this.prisma.setting.create({ data: { id: 1 } });
  }

  /** FR-30: Update store settings (store name, VAT rate, default reorder level, SMS alert number). */
  async update(dto: UpdateSettingsDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const before =
        (await tx.setting.findUnique({ where: { id: 1 } })) ??
        (await tx.setting.create({ data: { id: 1 } }));

      const data: Prisma.SettingUpdateInput = {};
      if (dto.storeName !== undefined) data.storeName = dto.storeName;
      if (dto.vatRate !== undefined) data.vatRate = new Prisma.Decimal(dto.vatRate).toDecimalPlaces(2);
      if (dto.defaultReorderLevel !== undefined) data.defaultReorderLevel = dto.defaultReorderLevel;
      if (dto.smsAlertNumber !== undefined) data.smsAlertNumber = dto.smsAlertNumber;

      const updated = await tx.setting.update({ where: { id: 1 }, data });

      await this.audit.log(
        {
          userId: actor.id,
          action: AuditAction.SETTINGS_CHANGED,
          entity: 'setting',
          entityId: 1,
          details: {
            before: {
              storeName: before.storeName,
              vatRate: before.vatRate.toFixed(2),
              defaultReorderLevel: before.defaultReorderLevel,
              smsAlertNumber: before.smsAlertNumber,
            },
            after: {
              storeName: updated.storeName,
              vatRate: updated.vatRate.toFixed(2),
              defaultReorderLevel: updated.defaultReorderLevel,
              smsAlertNumber: updated.smsAlertNumber,
            },
          },
          ipAddress: ip,
        },
        tx,
      );

      return updated;
    });
  }
}
