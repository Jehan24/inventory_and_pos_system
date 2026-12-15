import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { CreatePaymentIntentInput, PaymentGateway, PaymentUnavailableError } from './payment-gateway.types';
import { verifyPaymongoOrHmacSignature } from './simulated-payment.gateway';

/**
 * PayMongo Checkout Sessions adapter for PAYMENT_MODE=live.
 * https://developers.paymongo.com/reference/create-a-checkout
 */
export class PaymongoPaymentGateway implements PaymentGateway {
  constructor(private readonly config: ConfigService<Env, true>) {}

  private authHeader(): string {
    const key = this.config.get('PAYMONGO_SECRET_KEY', { infer: true });
    return `Basic ${Buffer.from(`${key}:`).toString('base64')}`;
  }

  async createIntent(input: CreatePaymentIntentInput): Promise<{ providerRef: string; checkoutUrl: string }> {
    const centavos = Math.round(Number(input.amount) * 100);
    const timeout = this.config.get('PAYMENT_TIMEOUT_MS', { infer: true });
    const paymentMethodTypes = input.method === 'CARD' ? ['card'] : ['gcash', 'paymaya', 'grab_pay'];

    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
        method: 'POST',
        headers: {
          Authorization: this.authHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: {
            attributes: {
              send_email_receipt: false,
              show_description: true,
              show_line_items: false,
              description: input.description,
              reference_number: input.referenceHint,
              payment_method_types: paymentMethodTypes,
              line_items: [
                {
                  currency: 'PHP',
                  amount: centavos,
                  name: input.description,
                  quantity: 1,
                },
              ],
            },
          },
        }),
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new PaymentUnavailableError('Payment provider unreachable or timed out');
    }
    if (!res.ok) throw new PaymentUnavailableError(`Payment provider returned HTTP ${res.status}`);

    const json = (await res.json().catch(() => null)) as {
      data?: { id?: string; attributes?: { checkout_url?: string } };
    } | null;
    const id = json?.data?.id;
    const checkoutUrl = json?.data?.attributes?.checkout_url;
    if (!id || !checkoutUrl) throw new PaymentUnavailableError('Payment provider returned an unexpected response');
    return { providerRef: id, checkoutUrl };
  }

  async checkStatus(providerRef: string): Promise<{ status: 'PENDING' | 'PAID' | 'FAILED'; failureReason?: string }> {
    const timeout = this.config.get('PAYMENT_TIMEOUT_MS', { infer: true });
    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch(`https://api.paymongo.com/v1/checkout_sessions/${encodeURIComponent(providerRef)}`, {
        headers: { Authorization: this.authHeader() },
        signal: AbortSignal.timeout(Math.min(timeout, 8000)),
      });
    } catch {
      return { status: 'PENDING' };
    }
    if (!res.ok) return { status: 'PENDING' };

    const json = (await res.json().catch(() => null)) as {
      data?: {
        attributes?: {
          status?: string;
          payment_intent?: { attributes?: { status?: string; last_payment_error?: { message?: string } } };
          payments?: Array<{ attributes?: { status?: string } }>;
        };
      };
    } | null;
    const attrs = json?.data?.attributes;
    const payStatus = attrs?.payments?.[0]?.attributes?.status ?? attrs?.payment_intent?.attributes?.status ?? attrs?.status;
    if (payStatus === 'paid' || payStatus === 'succeeded') return { status: 'PAID' };
    if (payStatus === 'failed' || payStatus === 'expired') {
      return {
        status: 'FAILED',
        failureReason: attrs?.payment_intent?.attributes?.last_payment_error?.message ?? 'Payment failed',
      };
    }
    return { status: 'PENDING' };
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
    return verifyPaymongoOrHmacSignature(
      rawBody,
      signatureHeader,
      this.config.get('PAYMONGO_WEBHOOK_SECRET', { infer: true }),
    );
  }
}
