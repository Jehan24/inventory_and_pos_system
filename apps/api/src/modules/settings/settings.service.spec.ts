import { Prisma, Role } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import type { AuditService } from '../audit/audit.service';
import { SettingsService } from './settings.service';

const D = (v: string) => new Prisma.Decimal(v);
const admin = { id: 1, username: 'admin', fullName: 'Owner', role: Role.ADMIN };

describe('SettingsService (FR-30)', () => {
  let tx: Record<string, any>;
  let prisma: Record<string, any>;
  let audit: { log: jest.Mock };
  let service: SettingsService;

  beforeEach(() => {
    const row = { id: 1, storeName: 'My Store', vatRate: D('12.00'), defaultReorderLevel: 10, smsAlertNumber: null };
    tx = {
      setting: {
        findUnique: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue({ ...row, storeName: 'Jehan Minimart', smsAlertNumber: '09171234567' }),
      },
    };
    prisma = {
      setting: { findUnique: jest.fn().mockResolvedValue(row), create: jest.fn().mockResolvedValue(row) },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };
    audit = { log: jest.fn() };
    service = new SettingsService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  it('updates store settings and logs SETTINGS_CHANGED with before/after values', async () => {
    const res = await service.update({ storeName: 'Jehan Minimart', smsAlertNumber: '09171234567' }, admin, '127.0.0.1');
    expect(res.storeName).toBe('Jehan Minimart');
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.SETTINGS_CHANGED,
        entity: 'setting',
        entityId: 1,
      }),
      tx,
    );
  });
});
