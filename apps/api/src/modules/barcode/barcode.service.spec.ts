import type { PrismaService } from '../../prisma/prisma.service';
import { BarcodeService } from './barcode.service';
import { BarcodeGateway, BarcodeUnavailableError } from './barcode.types';

describe('BarcodeService (FR-06)', () => {
  const code = '4800010000011';
  const found = { name: 'Sardines in Tomato Sauce', brand: 'Brand X', size: '155 g', category: 'Canned fish' };
  let prisma: Record<string, any>;
  let gateway: { fetch: jest.Mock };
  let service: BarcodeService;

  beforeEach(() => {
    prisma = {
      product: { findUnique: jest.fn().mockResolvedValue(null) },
      barcodeLookup: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
    };
    gateway = { fetch: jest.fn() };
    service = new BarcodeService(prisma as unknown as PrismaService, gateway as unknown as BarcodeGateway);
  });

  it('warns when the barcode already belongs to a product (no external call)', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 4, name: 'Sardines', archived: false });
    const res = await service.lookup(code);
    expect(res.source).toBe('existing');
    expect(res.existingProduct?.id).toBe(4);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });

  it('returns a cached hit without calling the API', async () => {
    prisma.barcodeLookup.findUnique.mockResolvedValue({ found: true, fetchedAt: new Date(), ...found });
    const res = await service.lookup(code);
    expect(res).toMatchObject({ found: true, source: 'cache', name: found.name });
    expect(gateway.fetch).not.toHaveBeenCalled();
  });

  it('does not re-ask the API for a recent cached miss, but does for an old one', async () => {
    prisma.barcodeLookup.findUnique.mockResolvedValue({ found: false, fetchedAt: new Date() });
    expect((await service.lookup(code)).source).toBe('cache');
    expect(gateway.fetch).not.toHaveBeenCalled();

    prisma.barcodeLookup.findUnique.mockResolvedValue({ found: false, fetchedAt: new Date(Date.now() - 8 * 86_400_000) });
    gateway.fetch.mockResolvedValue(null);
    expect((await service.lookup(code)).source).toBe('none');
    expect(gateway.fetch).toHaveBeenCalledTimes(1);
  });

  it('fetches from the API, returns details and caches them', async () => {
    gateway.fetch.mockResolvedValue(found);
    const res = await service.lookup(code);
    expect(res).toMatchObject({ found: true, source: 'api', brand: 'Brand X', size: '155 g' });
    expect(prisma.barcodeLookup.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ barcode: code, found: true }) }));
  });

  it('caches a not-found answer and tells the user to type details', async () => {
    gateway.fetch.mockResolvedValue(null);
    const res = await service.lookup(code);
    expect(res).toMatchObject({ found: false, source: 'none' });
    expect(prisma.barcodeLookup.upsert).toHaveBeenCalled();
  });

  it('survives provider failure: found=false, nothing cached (NFR-08)', async () => {
    gateway.fetch.mockRejectedValue(new BarcodeUnavailableError('down'));
    const res = await service.lookup(code);
    expect(res).toMatchObject({ found: false, source: 'unavailable' });
    expect(prisma.barcodeLookup.upsert).not.toHaveBeenCalled();
  });

  it('rethrows unexpected errors', async () => {
    gateway.fetch.mockRejectedValue(new Error('bug'));
    await expect(service.lookup(code)).rejects.toThrow('bug');
  });
});
