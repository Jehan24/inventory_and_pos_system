import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { BarcodeGateway, BarcodeResult, BarcodeUnavailableError } from './barcode.types';

const clean = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 160) : null);
const first = (v: unknown): string | null => (typeof v === 'string' ? clean(v.split(',')[0]) : null);

/** Open Food Facts public API (SRS 7.2 API 3). No key needed; descriptive User-Agent is requested by the provider. */
@Injectable()
export class OpenFoodFactsGateway implements BarcodeGateway {
  constructor(private readonly config: ConfigService<Env, true>) {}

  async fetch(barcode: string): Promise<BarcodeResult | null> {
    const base = this.config.get('OPEN_FOOD_FACTS_BASE_URL', { infer: true });
    const timeout = this.config.get('BARCODE_TIMEOUT_MS', { infer: true });
    const url = `${base}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,quantity,categories`;

    let res: Awaited<ReturnType<typeof fetch>>;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': 'InventoryPOS-StudentProject/1.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new BarcodeUnavailableError('Barcode service is unreachable or timed out');
    }

    if (res.status === 404) return null;
    if (!res.ok) throw new BarcodeUnavailableError(`Barcode service returned HTTP ${res.status}`);

    const body = (await res.json().catch(() => null)) as {
      status?: number;
      product?: { product_name?: unknown; brands?: unknown; quantity?: unknown; categories?: unknown };
    } | null;
    if (!body) throw new BarcodeUnavailableError('Barcode service returned an unreadable response');
    if (body.status !== 1 || !body.product) return null;

    const p = body.product;
    const result: BarcodeResult = {
      name: clean(p.product_name),
      brand: first(p.brands),
      size: clean(p.quantity),
      category: first(p.categories),
    };
    return result.name || result.brand ? result : null;
  }
}
