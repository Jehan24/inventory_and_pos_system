import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { isUniqueViolation, uniqueTarget } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import type { CreateProductDto, ListProductsQuery, UpdateProductDto } from './products.schemas';

const include = {
  category: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof include }>;

const validation = (message: string) => new BadRequestException({ code: 'VALIDATION_ERROR', message });

/** FR-07: translate a unique-index violation into a clear 409. */
function duplicateError(e: { meta?: { target?: unknown } }): ConflictException {
  const target = uniqueTarget(e);
  if (target.includes('sku')) return new ConflictException({ code: 'DUPLICATE_SKU', message: 'A product with this SKU already exists' });
  return new ConflictException({ code: 'DUPLICATE_BARCODE', message: 'A product with this barcode already exists' });
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Cashiers never see cost prices. */
  private view(p: ProductRow, role: Role) {
    if (role === Role.CASHIER) {
      const { costPrice: _hidden, ...rest } = p;
      void _hidden;
      return rest;
    }
    return p;
  }

  async list(query: ListProductsQuery, actor: AuthUser) {
    const includeArchived = actor.role !== Role.CASHIER && query.includeArchived === true;
    const where: Prisma.ProductWhereInput = {
      ...(includeArchived ? {} : { archived: false }),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.barcode ? { barcode: query.barcode } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search } },
              { barcode: { contains: query.search } },
              { sku: { contains: query.search } },
              { brand: { contains: query.search } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include,
        orderBy: { name: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items: rows.map((r) => this.view(r, actor.role)), total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: number, actor: AuthUser) {
    const row = await this.prisma.product.findUnique({ where: { id }, include });
    if (!row || (row.archived && actor.role === Role.CASHIER)) throw new NotFoundException('Product not found');
    return this.view(row, actor.role);
  }

  private async assertCategory(id: number): Promise<void> {
    const c = await this.prisma.category.findUnique({ where: { id } });
    if (!c) throw validation('Category not found');
    if (c.archived) throw validation('Category is archived');
  }

  private async assertSupplier(id: number): Promise<void> {
    const s = await this.prisma.supplier.findUnique({ where: { id } });
    if (!s) throw validation('Supplier not found');
    if (s.archived) throw validation('Supplier is archived');
  }

  async create(dto: CreateProductDto, actor: AuthUser, ip?: string) {
    await this.assertCategory(dto.categoryId);
    if (dto.supplierId) await this.assertSupplier(dto.supplierId);
    const settings = await this.prisma.setting.findUnique({ where: { id: 1 } });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            name: dto.name,
            barcode: dto.barcode ?? null,
            sku: dto.sku ?? null,
            brand: dto.brand ?? null,
            size: dto.size ?? null,
            categoryId: dto.categoryId,
            supplierId: dto.supplierId ?? null,
            unit: dto.unit,
            costPrice: new Prisma.Decimal(dto.costPrice),
            sellingPrice: new Prisma.Decimal(dto.sellingPrice),
            // Stock always starts at 0; it only changes through stock movements (Milestone 4).
            stockQty: 0,
            reorderLevel: dto.reorderLevel ?? settings?.defaultReorderLevel ?? 10,
          },
          include,
        });
        await this.audit.log(
          {
            userId: actor.id,
            action: AuditAction.PRODUCT_CREATED,
            entity: 'product',
            entityId: product.id,
            details: { name: product.name, barcode: product.barcode, sku: product.sku },
            ipAddress: ip,
          },
          tx,
        );
        return product;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicateError(e);
      throw e;
    }
  }

  async update(id: number, dto: UpdateProductDto, actor: AuthUser, ip?: string) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    const barcode = dto.barcode !== undefined ? dto.barcode : existing.barcode;
    const sku = dto.sku !== undefined ? dto.sku : existing.sku;
    if (!barcode && !sku) throw validation('A product needs a barcode or an SKU');
    if (dto.categoryId !== undefined && dto.categoryId !== existing.categoryId) await this.assertCategory(dto.categoryId);
    if (dto.supplierId && dto.supplierId !== existing.supplierId) await this.assertSupplier(dto.supplierId);

    const data: Record<string, unknown> = {};
    const changed: string[] = [];
    const set = (key: string, value: unknown, same: boolean) => {
      if (!same) {
        data[key] = value;
        changed.push(key);
      }
    };
    if (dto.name !== undefined) set('name', dto.name, dto.name === existing.name);
    if (dto.barcode !== undefined) set('barcode', dto.barcode, dto.barcode === existing.barcode);
    if (dto.sku !== undefined) set('sku', dto.sku, dto.sku === existing.sku);
    if (dto.brand !== undefined) set('brand', dto.brand, dto.brand === existing.brand);
    if (dto.size !== undefined) set('size', dto.size, dto.size === existing.size);
    if (dto.categoryId !== undefined) set('categoryId', dto.categoryId, dto.categoryId === existing.categoryId);
    if (dto.supplierId !== undefined) set('supplierId', dto.supplierId, (dto.supplierId ?? null) === existing.supplierId);
    if (dto.unit !== undefined) set('unit', dto.unit, dto.unit === existing.unit);
    if (dto.reorderLevel !== undefined) set('reorderLevel', dto.reorderLevel, dto.reorderLevel === existing.reorderLevel);

    const priceDetails: Record<string, { from: string; to: string }> = {};
    if (dto.costPrice !== undefined && !existing.costPrice.equals(dto.costPrice)) {
      data.costPrice = new Prisma.Decimal(dto.costPrice);
      priceDetails.costPrice = { from: existing.costPrice.toFixed(2), to: new Prisma.Decimal(dto.costPrice).toFixed(2) };
    }
    if (dto.sellingPrice !== undefined && !existing.sellingPrice.equals(dto.sellingPrice)) {
      data.sellingPrice = new Prisma.Decimal(dto.sellingPrice);
      priceDetails.sellingPrice = { from: existing.sellingPrice.toFixed(2), to: new Prisma.Decimal(dto.sellingPrice).toFixed(2) };
    }
    const archiveChanged = dto.archived !== undefined && dto.archived !== existing.archived;
    if (archiveChanged) data.archived = dto.archived;

    if (changed.length === 0 && Object.keys(priceDetails).length === 0 && !archiveChanged) {
      return this.prisma.product.findUniqueOrThrow({ where: { id }, include }); // nothing to change
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.product.update({ where: { id }, data: data as Prisma.ProductUncheckedUpdateInput, include });
        const base = { userId: actor.id, entity: 'product', entityId: id, ipAddress: ip } as const;
        if (Object.keys(priceDetails).length > 0) {
          await this.audit.log({ ...base, action: AuditAction.PRICE_CHANGE, details: { product: existing.name, ...priceDetails } }, tx);
        }
        if (changed.length > 0) {
          await this.audit.log({ ...base, action: AuditAction.PRODUCT_UPDATED, details: { fields: changed } }, tx);
        }
        if (archiveChanged) {
          await this.audit.log({ ...base, action: dto.archived ? AuditAction.PRODUCT_ARCHIVED : AuditAction.PRODUCT_RESTORED }, tx);
        }
        return updated;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw duplicateError(e);
      throw e;
    }
  }
}
