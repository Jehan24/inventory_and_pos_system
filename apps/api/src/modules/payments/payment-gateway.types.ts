export interface CreatePaymentIntentInput {
  amount: string;
  description: string;
  method: 'EWALLET' | 'CARD';
  referenceHint: string;
}

export interface PaymentGateway {
  createIntent(input: CreatePaymentIntentInput): Promise<{ providerRef: string; checkoutUrl: string }>;
  checkStatus(providerRef: string): Promise<{ status: 'PENDING' | 'PAID' | 'FAILED'; failureReason?: string }>;
  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean;
}

export class PaymentUnavailableError extends Error {}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
