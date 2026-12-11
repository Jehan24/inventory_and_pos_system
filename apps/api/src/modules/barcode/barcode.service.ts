import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BARCODE_GATEWAY, BarcodeGateway, BarcodeUnavailableError, LookupResponse } from './barcode.types';

/** "Not found" answers are cached this long before we ask the provider again. */
const NOT_FOUND_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const empty = { name: null, brand: null, size: null, category: null };

@Injectable()
export class BarcodeService {
  private readonly logger = new Logger(BarcodeService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(BARCODE_GATEWAY) private readonly gateway: BarcodeGateway,
  ) {}

  /** FR-06: pre-fill name, brand and size for a new barcode. Never throws for provider problems (NFR-08). */
  async lookup(barcode: string): Promise<LookupResponse> {
    // 1. Already in our catalog? (FR-07 early warning, no external call)
    const existing = await this.prisma.product.findUnique({
      where: { barcode },
      select: { id: true, name: true, archived: true },
    });
    if (existing) {
      return {
        barcode, found: false, source: 'existing', ...empty, existingProduct: existing,
        message: `This barcode already belongs to "${existing.name}"`,
      };
    }

    // 2. Cache (so the same barcode is not requested again)
    const cached = await this.prisma.barcodeLookup.findUnique({ where: { barcode } });
    if (cached?.found) {
      return {
        barcode, found: true, source: 'cache', message: 'Product details found',
        name: cached.name, brand: cached.brand, size: cached.size, category: cached.category,
      };
    }
    if (cached && Date.now() - cached.fetchedAt.getTime() < NOT_FOUND_TTL_MS) {
      return { barcode, found: false, source: 'cache', ...empty, message: 'Not found. Please type the product details.' };
    }

    // 3. External API
    try {
      const result = await this.gateway.fetch(barcode);
      if (!result) {
        await this.prisma.barcodeLookup.upsert({
          where: { barcode },
          create: { barcode, found: false },
          update: { found: false, name: null, brand: null, size: null, category: null, fetchedAt: new Date() },
        });
        return { barcode, found: false, source: 'none', ...empty, message: 'Not found. Please type the product details.' };
      }
      await this.prisma.barcodeLookup.upsert({
        where: { barcode },
        create: { barcode, found: true, ...result },
        update: { found: true, ...result, fetchedAt: new Date() },
      });
      return { barcode, found: true, source: 'api', message: 'Product details found', ...result };
    } catch (e) {
      if (!(e instanceof BarcodeUnavailableError)) throw e;
      this.logger.warn(`Barcode lookup failed for ${barcode}: ${e.message}`);
      return {
        barcode, found: false, source: 'unavailable', ...empty,
        message: 'Barcode service is unavailable. Please type the product details.',
      };
    }
  }
}
