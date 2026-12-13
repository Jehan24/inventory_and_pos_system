import { Module } from '@nestjs/common';
import { SmsModule } from '../sms/sms.module';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StockService } from './stock.service';

@Module({
  imports: [SmsModule],
  controllers: [InventoryController],
  providers: [StockService, InventoryService],
  // StockService is reused by Sales (Milestones 5-6) for deduct/restore.
  exports: [StockService],
})
export class InventoryModule {}
