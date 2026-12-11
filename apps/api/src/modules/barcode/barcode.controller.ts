import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { barcodeSchema } from '../products/products.schemas';
import { BarcodeService } from './barcode.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller('products/lookup')
export class BarcodeController {
  constructor(private readonly barcode: BarcodeService) {}

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Get(':barcode')
  @ApiOperation({
    summary: 'Look up barcode details in Open Food Facts (FR-06)',
    description: 'Always returns 200. found=false means the user types the details (not found, or provider down).',
  })
  lookup(@Param('barcode', new ZodValidationPipe(barcodeSchema)) barcode: string) {
    return this.barcode.lookup(barcode);
  }
}
