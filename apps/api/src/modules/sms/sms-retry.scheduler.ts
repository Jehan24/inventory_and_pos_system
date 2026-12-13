import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { SmsService } from './sms.service';

/** Retries PENDING SMS on a timer (NFR-03/NFR-08). Interval from SMS_RETRY_INTERVAL_MS; 0 disables. */
@Injectable()
export class SmsRetryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsRetryScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly sms: SmsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const every = this.config.get('SMS_RETRY_INTERVAL_MS', { infer: true });
    if (every <= 0) return;
    this.timer = setInterval(() => void this.tick(), every);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const sent = await this.sms.retryPending();
      if (sent > 0) this.logger.log(`Delivered ${sent} pending SMS`);
    } catch (e) {
      this.logger.error(`SMS retry failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.running = false;
    }
  }
}
