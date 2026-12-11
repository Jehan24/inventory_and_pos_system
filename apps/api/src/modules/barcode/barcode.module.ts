import { Module } from '@nestjs/common';
import { BarcodeController } from './barcode.controller';
import { BarcodeService } from './barcode.service';
import { BARCODE_GATEWAY } from './barcode.types';
import { OpenFoodFactsGateway } from './open-food-facts.gateway';

@Module({
  controllers: [BarcodeController],
  providers: [BarcodeService, { provide: BARCODE_GATEWAY, useClass: OpenFoodFactsGateway }],
  exports: [BarcodeService],
})
export class BarcodeModule {}
