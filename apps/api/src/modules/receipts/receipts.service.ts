import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, Role, SaleStatus } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * FR-24 / BRL-17 / BRL-18: Returns receipt data for a COMPLETED sale.
   * Reprints include the "REPRINT" marker and record a RECEIPT_REPRINT audit log.
   */
  async getReceipt(saleId: number, reprint: boolean, actor: AuthUser, ip?: string) {
    const sale = await this.prisma.sale.findUnique({
      where: { id: saleId },
      include: {
        cashier: { select: { id: true, fullName: true } },
        discountCode: { select: { code: true, description: true, kind: true, value: true } },
        items: { orderBy: { id: 'asc' } },
        payments: {
          where: { status: PaymentStatus.PAID },
          orderBy: { id: 'desc' },
          take: 1,
        },
      },
    });

    if (!sale || (actor.role === Role.CASHIER && sale.cashierId !== actor.id)) {
      throw new NotFoundException('Sale not found');
    }
    if (sale.status !== SaleStatus.COMPLETED) {
      throw new ConflictException({
        code: 'SALE_NOT_COMPLETED',
        message: 'Receipts are only available for completed sales',
      });
    }

    const paid = sale.payments[0] ?? null;
    const setting = await this.prisma.setting.findUnique({ where: { id: 1 } });

    if (reprint) {
      await this.audit.log({
        userId: actor.id,
        action: AuditAction.RECEIPT_REPRINT,
        entity: 'sale',
        entityId: sale.id,
        details: { transactionNo: sale.transactionNo, total: sale.total.toFixed(2) },
        ipAddress: ip,
      });
    }

    const issuedAt = sale.completedAt ?? sale.createdAt;
    const dateTimeManila = new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(issuedAt);

    return {
      storeName: setting?.storeName ?? 'My Store',
      transactionNo: sale.transactionNo,
      completedAt: issuedAt.toISOString(),
      dateTimeManila,
      cashierName: sale.cashier.fullName,
      items: sale.items.map((i) => ({
        id: i.id,
        productName: i.productName,
        barcode: i.barcode,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toFixed(2),
        lineTotal: i.lineTotal.toFixed(2),
      })),
      subtotal: sale.subtotal.toFixed(2),
      discountType: sale.discountType,
      discountCode: sale.discountCode?.code ?? null,
      discountIdNumber: sale.discountIdNumber,
      discountAmount: sale.discountAmount.toFixed(2),
      vatRate: sale.vatRate.toFixed(2),
      vatAmount: sale.vatAmount.toFixed(2),
      total: sale.total.toFixed(2),
      payment: paid
        ? {
            method: paid.method,
            amount: paid.amount.toFixed(2),
            tendered: paid.tendered ? paid.tendered.toFixed(2) : null,
            changeGiven: paid.changeGiven ? paid.changeGiven.toFixed(2) : null,
            providerRef: paid.providerRef,
            confirmedAt: paid.confirmedAt ? paid.confirmedAt.toISOString() : null,
          }
        : null,
      isReprint: reprint,
      reprintLabel: reprint ? 'REPRINT' : null,
    };
  }
}
