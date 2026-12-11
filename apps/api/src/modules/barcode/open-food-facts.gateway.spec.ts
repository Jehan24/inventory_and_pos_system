import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { BarcodeUnavailableError } from './barcode.types';
import { OpenFoodFactsGateway } from './open-food-facts.gateway';

describe('OpenFoodFactsGateway', () => {
  const config = {
    get: (k: string) => (k === 'BARCODE_TIMEOUT_MS' ? 1000 : 'https://off.example'),
  } as unknown as ConfigService<Env, true>;
  const gateway = new OpenFoodFactsGateway(config);
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; });

  const mockFetch = (res: Partial<Response> | Error) => {
    global.fetch = jest.fn(async () => {
      if (res instanceof Error) throw res;
      return res as Response;
    }) as unknown as typeof fetch;
  };

  it('maps a successful response', async () => {
    mockFetch({
      ok: true, status: 200,
      json: async () => ({ status: 1, product: { product_name: ' Sardines ', brands: 'Brand X, Other', quantity: '155 g', categories: 'Canned fish, Fish' } }),
    });
    expect(await gateway.fetch('4800010000011')).toEqual({ name: 'Sardines', brand: 'Brand X', size: '155 g', category: 'Canned fish' });
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toContain('https://off.example/api/v2/product/4800010000011.json');
  });

  it('returns null when the product is unknown', async () => {
    mockFetch({ ok: true, status: 200, json: async () => ({ status: 0 }) });
    expect(await gateway.fetch('1')).toBeNull();
    mockFetch({ ok: false, status: 404 });
    expect(await gateway.fetch('1')).toBeNull();
  });

  it('throws BarcodeUnavailableError on network failure, HTTP 5xx or bad JSON', async () => {
    mockFetch(new Error('timeout'));
    await expect(gateway.fetch('1')).rejects.toThrow(BarcodeUnavailableError);
    mockFetch({ ok: false, status: 503 });
    await expect(gateway.fetch('1')).rejects.toThrow(BarcodeUnavailableError);
    mockFetch({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } });
    await expect(gateway.fetch('1')).rejects.toThrow(BarcodeUnavailableError);
  });
});
