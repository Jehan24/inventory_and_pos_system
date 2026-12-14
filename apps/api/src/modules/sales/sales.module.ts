import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { DiscountCodesController } from './discount-codes.controller';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { VoidRequestsController } from './void-requests.controller';
import { VoidRequestsService } from './void-requests.service';

@Module({
  imports: [InventoryModule], // StockService: availability checks (FR-14) and stock restore (FR-10)
  controllers: [SalesController, VoidRequestsController, DiscountCodesController],
  providers: [SalesService, VoidRequestsService],
  exports: [SalesService], // Milestone 6 (payments) completes sales
})
export class SalesModule {}
