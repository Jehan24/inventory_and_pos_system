import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentMethod, PaymentStatus, Prisma, Role, SaleStatus, StockMovementType, VoidRequestStatus, VoidRequestType } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../inventory/stock.service';
import type { CreateVoidRequestDto, DecideVoidRequestDto, ListVoidRequestsQuery } from './sales.schemas';

const include = {
  sale: { select: { id: true, transactionNo: true, total: true, status: true } },
  requestedBy: { select: { id: true, fullName: true } },
  decidedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.VoidRequestInclude;

@Injectable()
export class VoidRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly audit: AuditService,
  ) {}

  /** FR-21: the cashier asks; nothing changes until the admin approves. Whole-sale void/refund only (this version). */
  async request(saleId: number, dto: CreateVoidRequestDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: saleId } });
      if (!sale || sale.cashierId !== actor.id) throw new NotFoundException('Sale not found');

      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException({
          code: 'SALE_NOT_COMPLETED',
          message:
            sale.status === SaleStatus.VOIDED || sale.status === SaleStatus.REFUNDED
              ? 'This sale was already voided or refunded'
              : 'Only paid sales need approval. Cancel an unpaid sale directly from the POS screen',
        });
      }
      const pending = await tx.voidRequest.findFirst({ where: { saleId, status: VoidRequestStatus.PENDING } });
      if (pending) {
        throw new ConflictException({ code: 'REQUEST_PENDING', message: 'A request for this sale is already waiting for the owner' });
      }

      const created = await tx.voidRequest.create({
        data: { saleId, type: dto.type, reason: dto.reason, requestedById: actor.id },
        include,
      });
      await this.audit.log(
        {
          userId: actor.id,
          action: dto.type === VoidRequestType.VOID ? AuditAction.VOID_REQUESTED : AuditAction.REFUND_REQUESTED,
          entity: 'sale', entityId: saleId,
          details: { transactionNo: sale.transactionNo, total: sale.total.toFixed(2), reason: dto.reason }, ipAddress: ip,
        },
        tx,
      );
      return created;
    });
  }

  /** Admin sees all requests; a cashier only their own (BRL-18). */
  async list(q: ListVoidRequestsQuery, actor: AuthUser) {
    const where: Prisma.VoidRequestWhereInput = {
      ...(actor.role === Role.CASHIER ? { requestedById: actor.id } : {}),
      ...(q.status ? { status: q.status } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.voidRequest.findMany({ where, include, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.voidRequest.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  /** Approve = restore stock + mark the sale VOIDED/REFUNDED, all in one transaction (FR-10, FR-21, NFR-09). */
  async decide(id: number, dto: DecideVoidRequestDto, actor: AuthUser, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM void_requests WHERE id = ${id} FOR UPDATE`;
      const req = await tx.voidRequest.findUnique({ where: { id }, include: { sale: { include: { items: true } } } });
      if (!req) throw new NotFoundException('Request not found');
      if (req.status !== VoidRequestStatus.PENDING) {
        throw new ConflictException({ code: 'ALREADY_DECIDED', message: 'This request has already been decided' });
      }
      const isVoid = req.type === VoidRequestType.VOID;
      const decidedAt = new Date();
      const note = dto.note || null;

      if (dto.decision === 'REJECT') {
        const updated = await tx.voidRequest.update({
          where: { id }, data: { status: VoidRequestStatus.REJECTED, decidedById: actor.id, decidedAt, decisionNote: note }, include,
        });
        await this.audit.log(
          {
            userId: actor.id, action: isVoid ? AuditAction.VOID_REJECTED : AuditAction.REFUND_REJECTED, entity: 'sale', entityId: req.saleId,
            details: { transactionNo: req.sale.transactionNo, reason: req.reason, note }, ipAddress: ip,
          },
          tx,
        );
        return { ...updated, manualProviderRefund: false };
      }

      const sale = req.sale;
      if (sale.status !== SaleStatus.COMPLETED) {
        throw new ConflictException({ code: 'SALE_NOT_COMPLETED', message: 'This sale is no longer in a state that can be voided or refunded' });
      }

      const items = [...sale.items].sort((a, b) => a.productId - b.productId); // consistent lock order
      for (const item of items) {
        await this.stock.increase(tx, {
          productId: item.productId,
          quantity: item.quantity,
          type: isVoid ? StockMovementType.VOID : StockMovementType.REFUND,
          userId: actor.id,
          referenceNo: sale.transactionNo,
          saleId: sale.id,
          note: `${isVoid ? 'Void' : 'Refund'} approved: ${req.reason}`.slice(0, 255),
        });
      }
      await tx.sale.update({
        where: { id: sale.id },
        data: { status: isVoid ? SaleStatus.VOIDED : SaleStatus.REFUNDED, voidedAt: decidedAt },
      });

      // SRS 8.1: e-wallet/card money is returned outside the system; we only record it.
      const paid = await tx.payment.findMany({ where: { saleId: sale.id, status: PaymentStatus.PAID }, select: { method: true } });
      const manualProviderRefund = paid.some((p) => p.method !== PaymentMethod.CASH);

      const updated = await tx.voidRequest.update({
        where: { id }, data: { status: VoidRequestStatus.APPROVED, decidedById: actor.id, decidedAt, decisionNote: note }, include,
      });
      await this.audit.log(
        {
          userId: actor.id, action: isVoid ? AuditAction.VOID : AuditAction.REFUND, entity: 'sale', entityId: sale.id,
          details: {
            transactionNo: sale.transactionNo, total: sale.total.toFixed(2), reason: req.reason,
            requestedById: req.requestedById, manualProviderRefund,
          },
          ipAddress: ip,
        },
        tx,
      );
      return { ...updated, manualProviderRefund };
    });
  }
}
