import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isUniqueViolation } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import type { CreateCategoryDto, ListCategoriesQuery, UpdateCategoryDto } from './categories.schemas';

const duplicate = () =>
  new ConflictException({ code: 'DUPLICATE_NAME', message: 'A category with this name already exists' });

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list(query: ListCategoriesQuery) {
    const where: Prisma.CategoryWhereInput = {
      ...(query.includeArchived ? {} : { archived: false }),
      ...(query.search ? { name: { contains: query.search } } : {}),
    };
    return this.prisma.category.findMany({
      where,
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: { where: { archived: false } } } } },
    });
  }

  async create(dto: CreateCategoryDto) {
    try {
      return await this.prisma.category.create({ data: { name: dto.name } });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicate();
      throw e;
    }
  }

  async update(id: number, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    if (dto.archived === true && !existing.archived) {
      const inUse = await this.prisma.product.count({ where: { categoryId: id, archived: false } });
      if (inUse > 0) {
        throw new ConflictException({
          code: 'CATEGORY_IN_USE',
          message: `Cannot archive: ${inUse} active product(s) still use this category`,
        });
      }
    }
    try {
      return await this.prisma.category.update({
        where: { id },
        data: { ...(dto.name !== undefined ? { name: dto.name } : {}), ...(dto.archived !== undefined ? { archived: dto.archived } : {}) },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicate();
      throw e;
    }
  }
}
