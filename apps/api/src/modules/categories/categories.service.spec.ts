import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let prisma: Record<string, any>;
  let service: CategoriesService;

  beforeEach(() => {
    prisma = {
      category: { findMany: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      product: { count: jest.fn() },
    };
    service = new CategoriesService(prisma as unknown as PrismaService);
  });

  it('hides archived categories by default', async () => {
    prisma.category.findMany.mockResolvedValue([]);
    await service.list({});
    expect(prisma.category.findMany.mock.calls[0][0].where.archived).toBe(false);
    await service.list({ includeArchived: true });
    expect(prisma.category.findMany.mock.calls[1][0].where).not.toHaveProperty('archived');
  });

  it('maps duplicate names to 409 DUPLICATE_NAME', async () => {
    prisma.category.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.create({ name: 'Snacks' })).rejects.toMatchObject({ response: { code: 'DUPLICATE_NAME' } });
  });

  it('404s when editing a missing category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);
    await expect(service.update(5, { name: 'X Y' })).rejects.toThrow(NotFoundException);
  });

  it('refuses to archive a category that still has active products', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 1, archived: false });
    prisma.product.count.mockResolvedValue(3);
    await expect(service.update(1, { archived: true })).rejects.toThrow(ConflictException);
    expect(prisma.category.update).not.toHaveBeenCalled();
  });

  it('archives an unused category', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 1, archived: false });
    prisma.product.count.mockResolvedValue(0);
    prisma.category.update.mockResolvedValue({ id: 1, archived: true });
    await service.update(1, { archived: true });
    expect(prisma.category.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { archived: true } });
  });
});
