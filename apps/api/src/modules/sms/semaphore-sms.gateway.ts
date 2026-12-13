import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { SmsGateway, SmsUnavailableError } from './sms.types';

/** Semaphore (Philippines) SMS API, SMS_MODE=live. https://semaphore.co/docs */
export class SemaphoreSmsGateway implements SmsGateway {
  constructor(private readonly config: ConfigService<Env, true>) {}

  async send(to: string, message: string): Promise<{ messageId: string }> {
    const apikey = this.config.get('SEMAPHORE_API_KEY', { infer: true });
    const sendername = this.config.get('SEMAPHORE_SENDER_NAME', { infer: true });
    const timeout = this.config.get('SMS_TIMEOUT_MS', { infer: true });

    const body = new URLSearchParams({ apikey, number: to, message });
    if (sendername) body.set('sendername', sendername);

    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new SmsUnavailableError('SMS provider unreachable or timed out');
    }
    if (!res.ok) throw new SmsUnavailableError(`SMS provider returned HTTP ${res.status}`);

    const json = (await res.json().catch(() => null)) as Array<{ message_id?: number | string }> | null;
    const id = Array.isArray(json) ? json[0]?.message_id : undefined;
    if (id === undefined) throw new SmsUnavailableError('SMS provider returned an unexpected response');
    return { messageId: String(id) };
  }
}
