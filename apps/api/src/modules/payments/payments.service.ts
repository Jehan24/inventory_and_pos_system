import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Payment, PaymentMethod, PaymentStatus, Prisma, Role, SaleStatus, ShiftStatus, StockMovementType } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth-user';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction } from '../audit/audit.actions';
import { AuditService } from '../audit/audit.service';
import { StockService } from '../inventory/stock.service';
import { SalesService } from '../sales/sales.service';
import { SmsService } from '../sms/sms.service';
import { PAYMENT_GATEWAY, PaymentGateway, PaymentUnavailableError } from './payment-gateway.types';
import type { CreatePaymentDto, SimulatePaymentDto } from './payments.schemas';

type Tx = Prisma.TransactionClient;

const round2 = (d: Prisma.Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

@Injectable()
export class PaymentsService {
  /** Instant wakeups for in-flight payCashless calls when simulate/webhook resolves a payment. */
  private readonly waiters = new Map<string, Set<() => void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
    private readonly sales: SalesService,
    private readonly config: ConfigService<Env, true>,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  // ───────────── FR-22 / FR-23 Checkout
  async pay(saleId: number, dto: CreatePaymentDto, actor: AuthUser, ip?: string) {
    if (dto.method === 'CASH') {
      return this.payCash(saleId, dto.tendered, actor, ip);
    }
    return this.payCashless(saleId, dto.method, actor, ip);
  }

  /** FR-22 / BRL-09: Cash payment validates tendered >= total and completes atomically (NFR-09). */
  private async payCash(saleId: number, tenderedNum: number, actor: AuthUser, ip?: string) {
    const { payment, productIds } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
      if (!sale || sale.cashierId !== actor.id) throw new NotFoundException('Sale not found');
      this.assertPayableSale(sale);

      const shiftId = await this.resolveShiftId(tx, sale.cashierId, sale.shiftId);
      const tendered = round2(new Prisma.Decimal(tenderedNum));
      if (tendered.lt(sale.total)) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Amount tendered (${tendered.toFixed(2)}) is less than the total (${sale.total.toFixed(2)})`,
        });
      }
      const changeGiven = round2(tendered.minus(sale.total));

      const completed = await this.completeSaleTx(
        tx,
        { ...sale, shiftId },
        { method: PaymentMethod.CASH, tendered, changeGiven },
        actor.id,
        ip,
      );
      return {
        payment: completed,
        productIds: sale.items.map((i) => i.productId),
      };
    });

    // FR-13 / NFR-08: SMS fires after commit and never blocks or rolls back the sale.
    void this.sms.notifyLowStock(productIds);
    return { sale: await this.sales.view(saleId), payment, timedOut: false };
  }

  /**
   * FR-23 / BRL-10 / NFR-03: E-wallet / card payment.
   * Marks sale PENDING_PAYMENT, waits up to PAYMENT_TIMEOUT_MS (30s) for confirmation,
   * and deducts stock ONLY once confirmed. On timeout, payment stays PENDING so the cashier
   * can retry, switch to cash, or cancel.
   */
  private async payCashless(saleId: number, method: 'EWALLET' | 'CARD', actor: AuthUser, ip?: string) {
    // 1. Validate sale, shift, and stock before contacting external gateway.
    const snapshot = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
      if (!sale || sale.cashierId !== actor.id) throw new NotFoundException('Sale not found');
      this.assertPayableSale(sale);
      const shiftId = await this.resolveShiftId(tx, sale.cashierId, sale.shiftId);
      return { transactionNo: sale.transactionNo, total: sale.total, items: sale.items, shiftId };
    });

    const availability = await this.stock.checkAvailability(
      snapshot.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    );
    const problem = availability.find((a) => a.blocked || a.status === 'EXCEEDS_STOCK');
    if (problem) {
      throw new ConflictException({
        code: problem.blocked ? problem.status : 'INSUFFICIENT_STOCK',
        message: problem.message ?? 'Insufficient stock for one or more items',
      });
    }

    // 2. Create intent at provider (outside DB transaction).
    let intent: { providerRef: string; checkoutUrl: string };
    try {
      intent = await this.gateway.createIntent({
        amount: snapshot.total.toFixed(2),
        description: `Sale ${snapshot.transactionNo}`,
        method,
        referenceHint: snapshot.transactionNo,
      });
    } catch (e) {
      const msg = e instanceof PaymentUnavailableError ? e.message : 'Payment provider unavailable';
      throw new ServiceUnavailableException({ code: 'PAYMENT_UNAVAILABLE', message: msg });
    }

    // 3. Persist PENDING payment and move sale to PENDING_PAYMENT (not editable).
    const payment = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
      if (!sale || sale.cashierId !== actor.id) throw new NotFoundException('Sale not found');
      this.assertPayableSale(sale);

      await tx.payment.updateMany({
        where: { saleId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.EXPIRED },
      });

      const created = await tx.payment.create({
        data: {
          saleId,
          method: method as PaymentMethod,
          amount: sale.total,
          status: PaymentStatus.PENDING,
          providerRef: intent.providerRef,
          checkoutUrl: intent.checkoutUrl,
        },
      });
      await tx.sale.update({
        where: { id: saleId },
        data: { status: SaleStatus.PENDING_PAYMENT, shiftId: snapshot.shiftId },
      });
      return created;
    });

    // 4. Wait up to PAYMENT_TIMEOUT_MS (30s) for confirmation from webhook, simulate, or live status poll.
    const timeoutMs = this.config.get('PAYMENT_TIMEOUT_MS', { infer: true });
    const deadline = Date.now() + timeoutMs;
    const isLive = this.config.get('PAYMENT_MODE', { infer: true }) === 'live';

    while (Date.now() < deadline) {
      const current = await this.prisma.payment.findUnique({ where: { id: payment.id } });
      if (!current) break;
      if (current.status === PaymentStatus.PAID || current.status === PaymentStatus.FAILED || current.status === PaymentStatus.EXPIRED) {
        return { sale: await this.sales.view(saleId), payment: current, timedOut: false };
      }

      if (isLive) {
        const status = await this.gateway.checkStatus(intent.providerRef);
        if (status.status === 'PAID') {
          const confirmed = await this.confirmByRef(intent.providerRef, ip);
          return { sale: await this.sales.view(saleId), payment: confirmed.payment, timedOut: false };
        }
        if (status.status === 'FAILED') {
          const failed = await this.failByRef(intent.providerRef, status.failureReason);
          return { sale: await this.sales.view(saleId), payment: failed, timedOut: false };
        }
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await this.waitForSignal(intent.providerRef, Math.min(1000, remaining));
    }

    const latest = await this.prisma.payment.findUnique({ where: { id: payment.id } });
    if (latest && latest.status !== PaymentStatus.PENDING) {
      return { sale: await this.sales.view(saleId), payment: latest, timedOut: false };
    }

    return {
      sale: await this.sales.view(saleId),
      payment: latest ?? payment,
      timedOut: true,
      message: 'Payment confirmation timed out after 30 seconds. You can retry, switch to cash, or cancel the sale.',
    };
  }

  /**
   * Supersedes any PENDING payment and moves a PENDING_PAYMENT sale back to OPEN
   * so the cashier can edit or switch to cash (BRL-10).
   */
  async reopenPending(saleId: number, actor: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: saleId } });
      if (!sale || sale.cashierId !== actor.id) throw new NotFoundException('Sale not found');
      if (sale.status !== SaleStatus.PENDING_PAYMENT) {
        throw new ConflictException({
          code: 'SALE_NOT_PENDING',
          message: 'Only a sale waiting for payment can be switched back to open',
        });
      }
      await tx.payment.updateMany({
        where: { saleId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.EXPIRED },
      });
      await tx.sale.update({ where: { id: saleId }, data: { status: SaleStatus.OPEN } });
    });
    return this.sales.view(saleId);
  }

  // ───────────── Webhook & Dev Simulate
  async handleWebhook(rawBody: Buffer | string, signature: string | undefined, payload: Record<string, unknown>, ip?: string) {
    if (!this.gateway.verifyWebhookSignature(rawBody, signature)) {
      throw new UnauthorizedException({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Invalid payment webhook signature' });
    }
    const parsed = this.extractWebhookEvent(payload);
    if (!parsed) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Unrecognized webhook payload' });
    }
    if (parsed.status === 'PAID') {
      const res = await this.confirmByRef(parsed.providerRef, ip);
      return { received: true, ...res };
    }
    if (parsed.status === 'FAILED') {
      const payment = await this.failByRef(parsed.providerRef, parsed.reason);
      return { received: true, status: 'failed', payment };
    }
    return { received: true, status: 'ignored' };
  }

  async simulate(providerRef: string, dto: SimulatePaymentDto, actor: AuthUser, ip?: string) {
    if (this.config.get('PAYMENT_MODE', { infer: true }) === 'live') {
      throw new NotFoundException('Simulation endpoint is disabled in live payment mode');
    }
    const existing = await this.prisma.payment.findUnique({
      where: { providerRef },
      include: { sale: { select: { cashierId: true } } },
    });
    if (!existing) throw new NotFoundException('Payment not found');
    if (actor.role === Role.CASHIER && existing.sale.cashierId !== actor.id) {
      throw new NotFoundException('Payment not found');
    }

    if (dto.status === 'PAID') {
      return this.confirmByRef(providerRef, ip);
    }
    return { status: 'failed', payment: await this.failByRef(providerRef, dto.reason) };
  }

  async confirmByRef(providerRef: string, ip?: string) {
    const lookup = await this.prisma.payment.findUnique({
      where: { providerRef },
      include: { sale: { select: { id: true, status: true } } },
    });
    if (!lookup) throw new NotFoundException('Payment not found');
    if (lookup.status === PaymentStatus.PAID && lookup.sale.status === SaleStatus.COMPLETED) {
      return { status: 'already_paid', payment: lookup };
    }

    let productIds: number[] = [];
    const payment = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sales WHERE id = ${lookup.saleId} FOR UPDATE`;
      const sale = await tx.sale.findUnique({ where: { id: lookup.saleId }, include: { items: true } });
      const payRow = await tx.payment.findUnique({ where: { id: lookup.id } });
      if (!sale || !payRow) throw new NotFoundException('Sale or payment not found');

      if (payRow.status === PaymentStatus.PAID && sale.status === SaleStatus.COMPLETED) {
        return payRow;
      }
      if (sale.status !== SaleStatus.OPEN && sale.status !== SaleStatus.PENDING_PAYMENT) {
        throw new ConflictException({
          code: 'SALE_NOT_PAYABLE',
          message: `Sale ${sale.transactionNo} is ${sale.status.toLowerCase().replace('_', ' ')} and cannot be completed`,
        });
      }

      const shiftId = await this.resolveShiftId(tx, sale.cashierId, sale.shiftId);
      productIds = sale.items.map((i) => i.productId);
      return this.completeSaleTx(
        tx,
        { ...sale, shiftId },
        { existingPaymentId: payRow.id, method: payRow.method },
        sale.cashierId,
        ip,
      );
    });

    this.notifyWaiters(providerRef);
    if (productIds.length > 0) void this.sms.notifyLowStock(productIds);
    return { status: 'paid', payment };
  }

  async failByRef(providerRef: string, reason?: string) {
    const existing = await this.prisma.payment.findUnique({ where: { providerRef } });
    if (!existing) throw new NotFoundException('Payment not found');
    const updated =
      existing.status === PaymentStatus.PENDING
        ? await this.prisma.payment.update({
            where: { id: existing.id },
            data: { status: PaymentStatus.FAILED, failureReason: reason || 'Payment failed or cancelled by customer' },
          })
        : existing;
    this.notifyWaiters(providerRef);
    return updated;
  }

  // ───────────── Shared atomic completion routine (FR-10, FR-22, FR-23, NFR-09)
  private async completeSaleTx(
    tx: Tx,
    sale: {
      id: number;
      transactionNo: string;
      cashierId: number;
      shiftId: number;
      total: Prisma.Decimal;
      items: { productId: number; quantity: number }[];
    },
    payInfo: {
      existingPaymentId?: number;
      method: PaymentMethod;
      tendered?: Prisma.Decimal;
      changeGiven?: Prisma.Decimal;
    },
    actorId: number,
    ip?: string,
  ): Promise<Payment> {
    if (sale.items.length === 0) {
      throw new ConflictException({ code: 'EMPTY_SALE', message: 'Cannot pay for an empty sale' });
    }

    // Consistent ascending productId order avoids deadlocks across concurrent checkouts (BRL-19).
    const sortedItems = [...sale.items].sort((a, b) => a.productId - b.productId);
    for (const item of sortedItems) {
      await this.stock.decrease(tx, {
        productId: item.productId,
        quantity: item.quantity,
        type: StockMovementType.SALE,
        userId: sale.cashierId,
        referenceNo: sale.transactionNo,
        saleId: sale.id,
      });
    }

    const now = new Date();
    await tx.payment.updateMany({
      where: {
        saleId: sale.id,
        status: PaymentStatus.PENDING,
        ...(payInfo.existingPaymentId ? { id: { not: payInfo.existingPaymentId } } : {}),
      },
      data: { status: PaymentStatus.EXPIRED },
    });

    const payment = payInfo.existingPaymentId
      ? await tx.payment.update({
          where: { id: payInfo.existingPaymentId },
          data: { status: PaymentStatus.PAID, confirmedAt: now, failureReason: null },
        })
      : await tx.payment.create({
          data: {
            saleId: sale.id,
            method: payInfo.method,
            amount: sale.total,
            tendered: payInfo.tendered ?? null,
            changeGiven: payInfo.changeGiven ?? null,
            status: PaymentStatus.PAID,
            confirmedAt: now,
          },
        });

    await tx.sale.update({
      where: { id: sale.id },
      data: { status: SaleStatus.COMPLETED, completedAt: now, shiftId: sale.shiftId },
    });

    await this.audit.log(
      {
        userId: actorId,
        action: AuditAction.SALE_COMPLETED,
        entity: 'sale',
        entityId: sale.id,
        details: {
          transactionNo: sale.transactionNo,
          method: payInfo.method,
          total: sale.total.toFixed(2),
          ...(payment.providerRef ? { providerRef: payment.providerRef } : {}),
        },
        ipAddress: ip,
      },
      tx,
    );

    return payment;
  }

  private assertPayableSale(sale: { status: SaleStatus; items: unknown[] }): void {
    if (sale.status !== SaleStatus.OPEN && sale.status !== SaleStatus.PENDING_PAYMENT) {
      throw new ConflictException({
        code: 'SALE_NOT_PAYABLE',
        message: `This sale is ${sale.status.toLowerCase().replace('_', ' ')} and cannot be paid`,
      });
    }
    if (sale.items.length === 0) {
      throw new ConflictException({ code: 'EMPTY_SALE', message: 'Add at least one item before taking payment' });
    }
  }

  private async resolveShiftId(tx: Tx, cashierId: number, existingShiftId: number | null): Promise<number> {
    if (existingShiftId) return existingShiftId;
    const openShift = await tx.shift.findFirst({
      where: { cashierId, status: ShiftStatus.OPEN },
      select: { id: true },
    });
    if (!openShift) {
      throw new ConflictException({ code: 'NO_OPEN_SHIFT', message: 'Open a shift before completing a sale' });
    }
    return openShift.id;
  }

  private extractWebhookEvent(payload: Record<string, unknown>): { providerRef: string; status: 'PAID' | 'FAILED' | 'OTHER'; reason?: string } | null {
    // Flat simulation / test payload: { providerRef, status: 'PAID' | 'FAILED', reason? }
    if (typeof payload.providerRef === 'string' && typeof payload.status === 'string') {
      const s = payload.status.toUpperCase();
      return {
        providerRef: payload.providerRef,
        status: s === 'PAID' ? 'PAID' : s === 'FAILED' ? 'FAILED' : 'OTHER',
        reason: typeof payload.reason === 'string' ? payload.reason : undefined,
      };
    }

    // PayMongo event payload: data.attributes.type + data.attributes.data.id
    const data = payload.data as { attributes?: { type?: string; data?: { id?: string; attributes?: { checkout_session_id?: string; last_payment_error?: { message?: string } } } } } | undefined;
    const eventType = data?.attributes?.type;
    const inner = data?.attributes?.data;
    const ref = inner?.attributes?.checkout_session_id ?? inner?.id;
    if (!eventType || !ref) return null;

    if (eventType === 'checkout_session.payment.paid' || eventType === 'payment.paid') {
      return { providerRef: ref, status: 'PAID' };
    }
    if (eventType === 'payment.failed') {
      return {
        providerRef: ref,
        status: 'FAILED',
        reason: inner?.attributes?.last_payment_error?.message,
      };
    }
    return { providerRef: ref, status: 'OTHER' };
  }

  private waitForSignal(providerRef: string, ms: number): Promise<void> {
    return new Promise((resolve) => {
      let set = this.waiters.get(providerRef);
      if (!set) {
        set = new Set();
        this.waiters.set(providerRef, set);
      }
      const done = () => {
        clearTimeout(timer);
        set?.delete(done);
        if (set && set.size === 0) this.waiters.delete(providerRef);
        resolve();
      };
      const timer = setTimeout(done, ms);
      set.add(done);
    });
  }

  private notifyWaiters(providerRef: string): void {
    const set = this.waiters.get(providerRef);
    if (!set) return;
    for (const fn of [...set]) fn();
  }
}
