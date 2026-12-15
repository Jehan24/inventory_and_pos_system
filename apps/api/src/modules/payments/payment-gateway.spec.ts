import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { SimulatedPaymentGateway, verifyPaymongoOrHmacSignature } from './simulated-payment.gateway';

describe('PaymentGateway & Webhook Signatures', () => {
  const secret = 'dev-webhook-secret-change-me';
  const payload = JSON.stringify({ providerRef: 'sim_ewallet_1', status: 'PAID' });

  it('verifies PayMongo t=<ts>,te=<sig> signatures and rejects tampering', () => {
    const ts = '1733900000';
    const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
    expect(verifyPaymongoOrHmacSignature(payload, `t=${ts},te=${sig},li=`, secret)).toBe(true);
    expect(verifyPaymongoOrHmacSignature(`${payload} `, `t=${ts},te=${sig}`, secret)).toBe(false);
    expect(verifyPaymongoOrHmacSignature(payload, `t=${ts},te=deadbeef`, secret)).toBe(false);
    expect(verifyPaymongoOrHmacSignature(payload, undefined, secret)).toBe(false);
  });

  it('verifies direct sha256=<hex> signatures', () => {
    const sig = createHmac('sha256', secret).update(payload).digest('hex');
    expect(verifyPaymongoOrHmacSignature(payload, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyPaymongoOrHmacSignature(payload, sig, secret)).toBe(true);
  });

  it('SimulatedPaymentGateway creates a unique providerRef and checkoutUrl', async () => {
    const config = { get: jest.fn().mockReturnValue(secret) } as unknown as ConfigService<Env, true>;
    const gw = new SimulatedPaymentGateway(config);
    const intent = await gw.createIntent({ amount: '56.00', description: 'Sale SL-2026-000001', method: 'EWALLET', referenceHint: 'SL-2026-000001' });
    expect(intent.providerRef).toMatch(/^sim_ewallet_/);
    expect(intent.checkoutUrl).toContain(intent.providerRef);
    expect(gw.verifyWebhookSignature(payload, `sha256=${createHmac('sha256', secret).update(payload).digest('hex')}`)).toBe(true);
  });
});
