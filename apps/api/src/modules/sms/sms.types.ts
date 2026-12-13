export interface SmsGateway {
  /** Throws SmsUnavailableError on timeout / network / provider failure. */
  send(to: string, message: string): Promise<{ messageId: string }>;
}

export class SmsUnavailableError extends Error {}

export const SMS_GATEWAY = Symbol('SMS_GATEWAY');
/** After this many failed deliveries a message is marked FAILED instead of retried. */
export const SMS_MAX_ATTEMPTS = 5;
