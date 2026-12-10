import { HealthController } from './health.controller';
import type { PrismaService } from '../prisma/prisma.service';

describe('HealthController', () => {
  it('reports ok when the database responds', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]) } as unknown as PrismaService;
    const res = await new HealthController(prisma).check();
    expect(res.status).toBe('ok');
    expect(res.database).toBe('up');
  });

  it('reports degraded when the database is down', async () => {
    const prisma = { $queryRaw: jest.fn().mockRejectedValue(new Error('down')) } as unknown as PrismaService;
    const res = await new HealthController(prisma).check();
    expect(res.status).toBe('degraded');
    expect(res.database).toBe('down');
  });
});
