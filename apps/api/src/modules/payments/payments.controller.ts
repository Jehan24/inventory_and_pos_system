import { Body, Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { CreatePaymentDto, createPaymentSchema } from './payments.schemas';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Roles(Role.CASHIER)
@Controller('sales')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(':id/payments')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Pay for a sale (FR-22 Cash, FR-23 E-wallet / Card)',
    description:
      'Cash completes immediately (tendered >= total) and deducts stock in one transaction. ' +
      'E-wallet/card marks the sale PENDING_PAYMENT and waits up to PAYMENT_TIMEOUT_MS (30s) for confirmation; stock is deducted only after confirmation.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['method'],
      properties: {
        method: { type: 'string', enum: ['CASH', 'EWALLET', 'CARD'], example: 'CASH' },
        tendered: { type: 'number', example: 100 },
      },
    },
  })
  pay(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(createPaymentSchema)) dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.payments.pay(id, dto, user, ip);
  }

  @Post(':id/payments/reopen')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Switch back to OPEN from PENDING_PAYMENT (supersedes any pending e-wallet/card attempt)',
  })
  reopen(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.payments.reopenPending(id, user);
  }
}
