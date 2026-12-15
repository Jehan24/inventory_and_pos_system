import type { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from './audit.actions';
import { AuditService } from './audit.service';

describe('AuditService (FR-29)', () => {
  let prisma: Record<string, any>;
  let service: AuditService;

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn((arg: unknown[]) => Promise.all(arg)),
    };
    service = new AuditService(prisma as unknown as PrismaService);
  });

  it('lists audit logs with date, action, user and search filters', async () => {
    const res = await service.list({
      page: 1,
      pageSize: 20,
      action: AuditAction.SETTINGS_CHANGED,
      from: '2026-12-01',
      to: '2026-12-15',
      search: 'admin',
    });

    const where = prisma.auditLog.findMany.mock.calls[0][0].where;
    expect(where.action).toBe(AuditAction.SETTINGS_CHANGED);
    expect(where.createdAt.gte).toBeInstanceOf(Date);
    expect(where.createdAt.lt).toBeInstanceOf(Date);
    expect(where.OR).toHaveLength(5);
    expect(res.actions).toContain(AuditAction.SETTINGS_CHANGED);
  });
});
