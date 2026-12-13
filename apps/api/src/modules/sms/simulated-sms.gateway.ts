import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { SmsGateway } from './sms.types';

/** SMS_MODE=simulation (default): nothing leaves the server; the message is only logged and stored in sms_logs. */
@Injectable()
export class SimulatedSmsGateway implements SmsGateway {
  private readonly logger = new Logger('SMS(simulated)');

  async send(to: string, message: string): Promise<{ messageId: string }> {
    this.logger.log(`To ${to}: ${message}`);
    return { messageId: `SIM-${randomUUID().slice(0, 8)}` };
  }
}
