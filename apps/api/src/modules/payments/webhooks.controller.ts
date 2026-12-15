import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { ClientIp } from '../../common/decorators/request-context.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { webhookBodySchema } from './payments.schemas';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post('payment')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Payment provider webhook (FR-23, NFR-05)',
    description: 'Public endpoint verified with HMAC-SHA256 signature (Paymongo-Signature or X-Webhook-Signature). Idempotent.',
  })
  handlePayment(
    @Req() req: RawBodyRequest<Request>,
    @Headers('paymongo-signature') paymongoSig: string | undefined,
    @Headers('x-webhook-signature') xSig: string | undefined,
    @Body(new ZodValidationPipe(webhookBodySchema)) body: Record<string, unknown>,
    @ClientIp() ip?: string,
  ) {
    const rawBody = req.rawBody ?? JSON.stringify(body);
    return this.payments.handleWebhook(rawBody, paymongoSig ?? xSig, body, ip);
  }
}
