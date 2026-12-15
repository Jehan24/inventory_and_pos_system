import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DiscountKind, DiscountType, PaymentStatus, Prisma, Role, SaleStatus, ShiftStatus } from '@prisma/client';
import { SequenceService } from '../../common/sequence.service';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../inventory/stock.service';
import { ListSalesQuery, MAX_LINE_QTY, UpdateSaleDto } from './sales.schemas';
import { computeTotals, DiscountSpec, SENIOR_PWD_RATE } from './totals';

export const saleInclude = {
  items: { orderBy: { id: 'asc' } },
  discountCode: { select: { id: true, code: true, description: true, kind: true, value: true } },
  cashier: { select: { id: true, fullName: true } },
  payments: {
    orderBy: { id: 'desc' },
    select: {
      id: true,
      method: true,
      amount: true,
      tendered: true,
      changeGiven: true,
      status: true,
      providerRef: true,
      checkoutUrl: true,
      failureReason: true,
      confirmedAt: true,
      createdAt: true,
    },
  },
} satisfies Prisma.SaleInclude;

type Tx = Prisma.TransactionClient;
type SaleWithItems = Prisma.SaleGetPayload<{ include: { items: true } }>;

const bad = (message: string) => new BadRequestException({ code: 'VALIDATION_ERROR', message });
const notFound = () => new NotFoundException('Sale not found');

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── read
  /** Cashiers see only their own sales (BRL-18); admins may read any sale. */
  async get(id: number, actor: AuthUser) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, select: { id: true, cashierId: true } });
    if (!sale || (actor.role === Role.CASHIER && sale.cashierId !== actor.id)) throw notFound();
    return this.view(id);
  }

  /** The cashier's current OPEN (or PENDING_PAYMENT) cart, or { sale: null }. */
  async current(actor: AuthUser) {
    const open = await this.prisma.sale.findFirst({
      where: { cashierId: actor.id, status: { in: [SaleStatus.OPEN, SaleStatus.PENDING_PAYMENT] } },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    return { sale: open ? await this.view(open.id) : null };
  }

  async list(q: ListSalesQuery, actor: AuthUser) {
    const where: Prisma.SaleWhereInput = { cashierId: actor.id, ...(q.status ? { status: q.status } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sale.findMany({
        where,
        include: saleInclude,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.sale.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  /** Sale + live stock warnings (FR-14) + optional notices (e.g. price changes found on resume). */
  async view(id: number, notices: string[] = []) {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: saleInclude });
    if (!sale) throw notFound();
    const editing = sale.status === SaleStatus.OPEN || sale.status === SaleStatus.HELD;
    const warnings = editing
      ? (await this.stock.checkAvailability(sale.items.map((i) => ({ productId: i.productId, quantity: i.quantity })))).filter(
          (r) => r.status !== 'OK',
        )
      : [];
    return { ...sale, warnings, notices };
  }

  // ───────────── create (FR-15, FR-19, FR-25)
  /** Starts a cart within the cashier's open shift. Returns the existing OPEN cart if one exists. */
  async create(actor: AuthUser) {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, actor.id);
      const shift = await tx.shift.findFirst({
        where: { cashierId: actor.id, status: ShiftStatus.OPEN },
        select: { id: true },
      });
      if (!shift) {
        throw new ConflictException({ code: 'NO_OPEN_SHIFT', message: 'Open a shift before starting a sale' });
      }
      const existing = await tx.sale.findFirst({
        where: { cashierId: actor.id, status: { in: [SaleStatus.OPEN, SaleStatus.PENDING_PAYMENT] } },
        select: { id: true, status: true, transactionNo: true },
      });
      if (existing) {
        if (existing.status === SaleStatus.PENDING_PAYMENT) {
          throw new ConflictException({
            code: 'OPEN_SALE_EXISTS',
            message: `Finish or cancel pending payment for sale ${existing.transactionNo} first`,
          });
        }
        return existing.id;
      }
      const settings = await tx.setting.findUnique({ where: { id: 1 } });
      const transactionNo = await this.sequences.nextNumber(tx, 'SL'); // SL-YYYY-000001 (FR-19)
      const sale = await tx.sale.create({
        data: {
          transactionNo,
          cashierId: actor.id,
          shiftId: shift.id,
          status: SaleStatus.OPEN,
          vatRate: settings?.vatRate ?? new Prisma.Decimal(12),
        },
      });
      return sale.id;
    });
    return this.view(id);
  }

  // ───────────── update (FR-16, FR-17, FR-18, FR-20)
  async update(id: number, dto: UpdateSaleDto, actor: AuthUser, ip?: string) {
    const notices: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${id} FOR UPDATE`; // serialise edits of one cart
      const sale = await tx.sale.findUnique({ where: { id }, include: { items: true } });
      if (!sale || sale.cashierId !== actor.id) throw notFound();

      switch (dto.action) {
        case 'ADD_ITEM': await this.addItem(tx, sale, dto.productId, dto.quantity); break;
        case 'SET_QUANTITY': await this.setQuantity(tx, sale, dto.productId, dto.quantity); break;
        case 'REMOVE_ITEM': await this.removeItem(tx, sale, dto.productId); break;
        case 'CLEAR_ITEMS': this.assertOpen(sale); await tx.saleItem.deleteMany({ where: { saleId: id } }); break;
        case 'APPLY_ID_DISCOUNT':
          this.assertOpen(sale);
          await tx.sale.update({
            where: { id },
            data: { discountType: dto.discountType as DiscountType, discountIdNumber: dto.idNumber, discountCodeId: null },
          });
          break;
        case 'APPLY_CODE': await this.applyCode(tx, sale, dto.code); break;
        case 'REMOVE_DISCOUNT':
          this.assertOpen(sale);
          await tx.sale.update({ where: { id }, data: { discountType: null, discountIdNumber: null, discountCodeId: null } });
          break;
        case 'HOLD': await this.hold(tx, sale); break;
        case 'RESUME': await this.resume(tx, sale, actor, notices); break;
        case 'CANCEL': await this.cancel(tx, sale, actor, ip); break;
      }
      if (dto.action !== 'CANCEL' && dto.action !== 'HOLD') await this.recalculate(tx, id);
    });
    return this.view(id, notices);
  }

  // ───────────── cart operations
  private assertOpen(sale: { status: SaleStatus }): void {
    if (sale.status === SaleStatus.OPEN) return;
    throw new ConflictException({
      code: 'SALE_NOT_EDITABLE',
      message: sale.status === SaleStatus.HELD ? 'This sale is on hold. Resume it to make changes' : `This sale is ${sale.status.toLowerCase().replace('_', ' ')} and cannot be changed`,
    });
  }

  /** FR-14: zero stock / archived items are blocked; "more than available" is allowed but flagged by view(). */
  private async assertSellable(productId: number, quantity: number): Promise<void> {
    const [a] = await this.stock.checkAvailability([{ productId, quantity }]);
    if (a?.blocked) throw new ConflictException({ code: a.status, message: a.message ?? 'Item cannot be sold' });
  }

  private async addItem(tx: Tx, sale: SaleWithItems, productId: number, quantity: number): Promise<void> {
    this.assertOpen(sale);
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');
    if (product.archived) throw new ConflictException({ code: 'ARCHIVED', message: `"${product.name}" is no longer sold` });

    const line = sale.items.find((i) => i.productId === productId);
    const newQty = (line?.quantity ?? 0) + quantity;
    if (newQty > MAX_LINE_QTY) throw bad(`Quantity cannot be more than ${MAX_LINE_QTY}`);
    await this.assertSellable(productId, newQty);

    if (line) {
      await tx.saleItem.update({ where: { id: line.id }, data: { quantity: newQty, lineTotal: line.unitPrice.mul(newQty) } });
    } else {
      await tx.saleItem.create({
        data: {
          saleId: sale.id, productId, productName: product.name, barcode: product.barcode,
          unitPrice: product.sellingPrice, unitCost: product.costPrice, quantity,
          lineTotal: product.sellingPrice.mul(quantity),
        },
      });
    }
  }

  private async setQuantity(tx: Tx, sale: SaleWithItems, productId: number, quantity: number): Promise<void> {
    this.assertOpen(sale);
    const line = sale.items.find((i) => i.productId === productId);
    if (!line) throw new NotFoundException('That item is not in the cart');
    if (quantity > line.quantity) await this.assertSellable(productId, quantity); // reducing is always allowed
    await tx.saleItem.update({ where: { id: line.id }, data: { quantity, lineTotal: line.unitPrice.mul(quantity) } });
  }

  private async removeItem(tx: Tx, sale: SaleWithItems, productId: number): Promise<void> {
    this.assertOpen(sale);
    const line = sale.items.find((i) => i.productId === productId);
    if (!line) throw new NotFoundException('That item is not in the cart');
    await tx.saleItem.delete({ where: { id: line.id } });
  }

  // ───────────── discounts (FR-17)
  private async applyCode(tx: Tx, sale: SaleWithItems, code: string): Promise<void> {
    this.assertOpen(sale);
    const found = await tx.discountCode.findUnique({ where: { code } });
    if (!found || !found.active) throw bad('This discount code is not valid');
    await tx.sale.update({
      where: { id: sale.id },
      data: { discountType: DiscountType.CODE, discountCodeId: found.id, discountIdNumber: null },
    });
  }

  /** Recomputes totals from the lines (FR-18). Called after every change. */
  private async recalculate(tx: Tx, saleId: number): Promise<void> {
    const sale = await tx.sale.findUniqueOrThrow({ where: { id: saleId }, include: { items: true, discountCode: true } });
    let discount: DiscountSpec = null;
    if (sale.discountType === DiscountType.SENIOR_CITIZEN || sale.discountType === DiscountType.PWD) {
      discount = { kind: 'PERCENT', value: SENIOR_PWD_RATE };
    } else if (sale.discountType === DiscountType.CODE && sale.discountCode) {
      discount = { kind: sale.discountCode.kind === DiscountKind.PERCENT ? 'PERCENT' : 'FIXED', value: sale.discountCode.value };
    }
    const t = computeTotals({ lines: sale.items, discount, vatRate: sale.vatRate });
    await tx.sale.update({
      where: { id: saleId },
      data: { subtotal: t.subtotal, discountAmount: t.discountAmount, vatAmount: t.vatAmount, total: t.total },
    });
  }

  // ───────────── lifecycle (FR-20)
  private async hold(tx: Tx, sale: SaleWithItems): Promise<void> {
    this.assertOpen(sale);
    if (sale.items.length === 0) throw new ConflictException({ code: 'EMPTY_SALE', message: 'Add at least one item before holding a sale' });
    await tx.sale.update({ where: { id: sale.id }, data: { status: SaleStatus.HELD, heldAt: new Date() } });
  }

  private async resume(tx: Tx, sale: SaleWithItems, actor: AuthUser, notices: string[]): Promise<void> {
    if (sale.status !== SaleStatus.HELD) throw new ConflictException({ code: 'SALE_NOT_HELD', message: 'Only a sale on hold can be resumed' });
    await this.lockUser(tx, actor.id);
    const shift = await tx.shift.findFirst({ where: { cashierId: actor.id, status: ShiftStatus.OPEN }, select: { id: true } });
    if (!shift) throw new ConflictException({ code: 'NO_OPEN_SHIFT', message: 'Open a shift before resuming a sale' });
    const other = await tx.sale.findFirst({
      where: { cashierId: actor.id, status: { in: [SaleStatus.OPEN, SaleStatus.PENDING_PAYMENT] } },
      select: { transactionNo: true },
    });
    if (other) {
      throw new ConflictException({
        code: 'OPEN_SALE_EXISTS',
        message: `Finish or hold the current sale (${other.transactionNo}) before resuming another`,
      });
    }

    // Prices, availability and VAT may have changed while the sale was on hold: refresh and tell the cashier.
    for (const line of sale.items) {
      const product = await tx.product.findUnique({ where: { id: line.productId } });
      if (!product || product.archived) {
        await tx.saleItem.delete({ where: { id: line.id } });
        notices.push(`"${line.productName}" was removed because it is no longer sold`);
        continue;
      }
      if (!product.sellingPrice.equals(line.unitPrice) || product.name !== line.productName) {
        if (!product.sellingPrice.equals(line.unitPrice)) {
          notices.push(`Price of "${product.name}" changed from ${line.unitPrice.toFixed(2)} to ${product.sellingPrice.toFixed(2)}`);
        }
        await tx.saleItem.update({
          where: { id: line.id },
          data: { productName: product.name, unitPrice: product.sellingPrice, unitCost: product.costPrice, lineTotal: product.sellingPrice.mul(line.quantity) },
        });
      }
    }
    const settings = await tx.setting.findUnique({ where: { id: 1 } });
    const data: Prisma.SaleUpdateInput = { status: SaleStatus.OPEN, heldAt: null, shift: { connect: { id: shift.id } } };
    if (settings && !settings.vatRate.equals(sale.vatRate)) data.vatRate = settings.vatRate;

    if (sale.discountType === DiscountType.CODE) {
      const code = sale.discountCodeId ? await tx.discountCode.findUnique({ where: { id: sale.discountCodeId } }) : null;
      if (!code || !code.active) {
        data.discountType = null;
        data.discountCode = { disconnect: true };
        notices.push('The discount code is no longer valid and was removed');
      }
    }
    await tx.sale.update({ where: { id: sale.id }, data });
  }

  /** Cancelling an UNPAID sale needs no approval and has no stock effect (nothing was deducted). */
  private async cancel(tx: Tx, sale: SaleWithItems, actor: AuthUser, ip?: string): Promise<void> {
    if (sale.status !== SaleStatus.OPEN && sale.status !== SaleStatus.HELD && sale.status !== SaleStatus.PENDING_PAYMENT) {
      throw new ConflictException({
        code: 'SALE_NOT_CANCELLABLE',
        message: sale.status === SaleStatus.COMPLETED ? 'A paid sale can only be voided with the owner\'s approval' : `This sale is already ${sale.status.toLowerCase().replace('_', ' ')}`,
      });
    }
    if (sale.status === SaleStatus.PENDING_PAYMENT) {
      await tx.payment.updateMany({
        where: { saleId: sale.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.EXPIRED },
      });
    }
    await tx.sale.update({ where: { id: sale.id }, data: { status: SaleStatus.VOIDED, voidedAt: new Date(), heldAt: null } });
    if (sale.items.length > 0) {
      await this.audit.log(
        {
          userId: actor.id, action: AuditAction.SALE_CANCELLED, entity: 'sale', entityId: sale.id,
          details: { transactionNo: sale.transactionNo, items: sale.items.length, total: sale.total.toFixed(2) }, ipAddress: ip,
        },
        tx,
      );
    }
  }

  /** Serialises "one open cart per cashier" decisions for the same user. */
  private async lockUser(tx: Tx, userId: number): Promise<void> {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
  }
}
