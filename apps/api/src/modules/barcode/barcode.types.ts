export interface BarcodeResult {
  name: string | null;
  brand: string | null;
  size: string | null;
  category: string | null;
}

/** Thrown when the external API is down, slow or returns garbage (NFR-08: user types details instead). */
export class BarcodeUnavailableError extends Error {}

export interface BarcodeGateway {
  /** Returns null when the barcode is not in the provider's database. Throws BarcodeUnavailableError on failure. */
  fetch(barcode: string): Promise<BarcodeResult | null>;
}

export const BARCODE_GATEWAY = Symbol('BARCODE_GATEWAY');

export interface LookupResponse extends BarcodeResult {
  barcode: string;
  found: boolean;
  source: 'existing' | 'cache' | 'api' | 'none' | 'unavailable';
  message: string;
  existingProduct?: { id: number; name: string; archived: boolean };
}
