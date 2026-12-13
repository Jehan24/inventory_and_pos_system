import { Inject, Injectable, Logger } from '@nestjs/common';
import { SmsLog, SmsStatus } from '@prisma/client';
import { dateOnly, manilaDateString } from '../../common/utils/dates';
import { isUniqueViolation } from '../../common/utils/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import { SMS_GATEWAY, SMS_MAX_ATTEMPTS, SmsGateway } from './sms.types';

export const lowStockMessage = (p: { name: string; stockQty: number; reorderLevel: number }): string =>
  `Low stock: ${p.name} - ${p.stockQty} left, reorder level ${p.reorderLevel}.`.slice(0, 320);

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SMS_GATEWAY) private readonly gateway: SmsGateway,
  ) {}

  /**
   * FR-13: text the owner when products are at/below their reorder level (max one SMS per product per day).
   * Call AFTER the stock transaction has committed. Never throws: the sale/adjustment must still succeed (NFR-08).
   */
  async notifyLowStock(productIds: number[]): Promise<void> {
    try {
      const ids = [...new Set(productIds)];
      if (ids.length === 0) return;
      const products = await this.prisma.product.findMany({
        where: { id: { in: ids }, archived: false },
        select: { id: true, name: true, stockQty: true, reorderLevel: true },
      });
      const low = products.filter((p) => p.stockQty <= p.reorderLevel);
      if (low.length === 0) return;

      const settings = await this.prisma.setting.findUnique({ where: { id: 1 } });
      const to = settings?.smsAlertNumber;
      if (!to) {
        this.logger.warn('Low-stock alert skipped: no SMS alert number is set in Settings');
        return;
      }
      for (const p of low) await this.alertOne(p, to);
    } catch (e) {
      this.logger.error(`Low-stock notification failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async alertOne(p: { id: number; name: string; stockQty: number; reorderLevel: number }, to: string): Promise<void> {
    let log: SmsLog;
    try {
      log = await this.prisma.smsLog.create({
        data: {
          productId: p.id,
          alertDate: dateOnly(manilaDateString()),
          toNumber: to,
          message: lowStockMessage(p),
          status: SmsStatus.PENDING,
        },
      });
    } catch (e) {
      if (isUniqueViolation(e)) return; // already alerted for this product today
      throw e;
    }
    await this.deliver(log);
  }

  /** One delivery attempt. Failure keeps the message PENDING for a retry (NFR-03), FAILED after too many attempts. */
  async deliver(log: SmsLog): Promise<boolean> {
    const attempts = log.attempts + 1;
    try {
      const { messageId } = await this.gateway.send(log.toNumber, log.message);
      await this.prisma.smsLog.update({
        where: { id: log.id },
        data: { status: SmsStatus.SENT, providerMessageId: messageId, sentAt: new Date(), attempts, lastError: null },
      });
      return true;
    } catch (e) {
      await this.prisma.smsLog.update({
        where: { id: log.id },
        data: {
          status: attempts >= SMS_MAX_ATTEMPTS ? SmsStatus.FAILED : SmsStatus.PENDING,
          attempts,
          lastError: (e instanceof Error ? e.message : String(e)).slice(0, 255),
        },
      });
      return false;
    }
  }

  /** Called by the retry loop. Returns how many messages were delivered. */
  async retryPending(): Promise<number> {
    const pending = await this.prisma.smsLog.findMany({ where: { status: SmsStatus.PENDING }, orderBy: { id: 'asc' }, take: 50 });
    let sent = 0;
    for (const log of pending) if (await this.deliver(log)) sent++;
    return sent;
  }
}
