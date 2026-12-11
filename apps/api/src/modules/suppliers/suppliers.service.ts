import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isUniqueViolation } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import type { CreateSupplierDto, ListSuppliersQuery, UpdateSupplierDto } from './suppliers.schemas';

const duplicate = () =>
  new ConflictException({ code: 'DUPLICATE_NAME', message: 'A supplier with this name already exists' });

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  list(query: ListSuppliersQuery) {
    const where: Prisma.SupplierWhereInput = {
      ...(query.includeArchived ? {} : { archived: false }),
      ...(query.search ? { name: { contains: query.search } } : {}),
    };
    return this.prisma.supplier.findMany({ where, orderBy: { name: 'asc' } });
  }

  async create(dto: CreateSupplierDto) {
    try {
      return await this.prisma.supplier.create({ data: dto });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicate();
      throw e;
    }
  }

  async update(id: number, dto: UpdateSupplierDto) {
    const existing = await this.prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Supplier not found');
    try {
      // Archiving a supplier keeps history; existing products keep their supplier link.
      return await this.prisma.supplier.update({ where: { id }, data: dto });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicate();
      throw e;
    }
  }
}
