import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { DiscountCodesController } from './discount-codes.controller';
import { DiscountCodesService } from './discount-codes.service';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { VoidRequestsController } from './void-requests.controller';
import { VoidRequestsService } from './void-requests.service';

@Module({
  imports: [InventoryModule], // StockService: availability checks (FR-14) and stock restore (FR-10)
  controllers: [SalesController, VoidRequestsController, DiscountCodesController],
  providers: [SalesService, VoidRequestsService, DiscountCodesService],
  exports: [SalesService],
})
export class SalesModule {}
