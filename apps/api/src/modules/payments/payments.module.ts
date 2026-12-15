import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesModule } from '../sales/sales.module';
import { SmsModule } from '../sms/sms.module';
import { DevPaymentsController } from './dev-payments.controller';
import { PAYMENT_GATEWAY } from './payment-gateway.types';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymongoPaymentGateway } from './paymongo-payment.gateway';
import { SimulatedPaymentGateway } from './simulated-payment.gateway';
import { WebhooksController } from './webhooks.controller';

@Module({
  imports: [InventoryModule, SmsModule, SalesModule],
  controllers: [PaymentsController, WebhooksController, DevPaymentsController],
  providers: [
    PaymentsService,
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        config.get('PAYMENT_MODE', { infer: true }) === 'live'
          ? new PaymongoPaymentGateway(config)
          : new SimulatedPaymentGateway(config),
    },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
