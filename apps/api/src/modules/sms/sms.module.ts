import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { SemaphoreSmsGateway } from './semaphore-sms.gateway';
import { SimulatedSmsGateway } from './simulated-sms.gateway';
import { SmsController } from './sms.controller';
import { SmsRetryScheduler } from './sms-retry.scheduler';
import { SmsService } from './sms.service';
import { SMS_GATEWAY } from './sms.types';

@Module({
  controllers: [SmsController],
  providers: [
    SmsService,
    SmsRetryScheduler,
    {
      provide: SMS_GATEWAY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        config.get('SMS_MODE', { infer: true }) === 'live' ? new SemaphoreSmsGateway(config) : new SimulatedSmsGateway(),
    },
  ],
  exports: [SmsService],
})
export class SmsModule {}
