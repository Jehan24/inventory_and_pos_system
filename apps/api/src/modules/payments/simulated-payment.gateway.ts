import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import type { CreatePaymentIntentInput, PaymentGateway } from './payment-gateway.types';

/**
 * Simulated PayMongo gateway used when PAYMENT_MODE=simulation (default).
 * Generates a realistic provider reference and checkout URL without network calls.
 * Status is resolved by POST /dev/payments/:ref/simulate or signed POST /webhooks/payment.
 */
export class SimulatedPaymentGateway implements PaymentGateway {
  constructor(private readonly config: ConfigService<Env, true>) {}

  async createIntent(input: CreatePaymentIntentInput): Promise<{ providerRef: string; checkoutUrl: string }> {
    const providerRef = `sim_${input.method.toLowerCase()}_${Date.now()}_${randomBytes(4).toString('hex')}`;
    return {
      providerRef,
      checkoutUrl: `https://checkout.paymongo.sim/sessions/${providerRef}`,
    };
  }

  async checkStatus(): Promise<{ status: 'PENDING' | 'PAID' | 'FAILED'; failureReason?: string }> {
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

/**
 * Supports PayMongo's `t=<ts>,te=<test>,li=<live>` header format AND a direct `sha256=<hex>` or `<hex>` header
 * for local webhook tests. Uses constant-time comparison.
 */
export function verifyPaymongoOrHmacSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');

  // PayMongo header: t=1496734173,te=...,li=...
  const parts = Object.fromEntries(
    signatureHeader
      .split(',')
      .map((p) => p.trim().split('='))
      .filter(([k, v]) => k && v !== undefined)
      .map(([k, v]) => [k, v]),
  );

  if (parts.t && (parts.te || parts.li)) {
    const expected = createHmac('sha256', secret).update(`${parts.t}.${payload}`).digest('hex');
    const candidate = parts.li || parts.te;
    return safeHexEqual(expected, candidate);
  }

  const normalized = signatureHeader.startsWith('sha256=') ? signatureHeader.slice(7) : signatureHeader;
  const expected = createHmac('sha256', secret).update(payload).digest('hex');
  return safeHexEqual(expected, normalized);
}

function safeHexEqual(a: string, b: string): boolean {
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b) || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
