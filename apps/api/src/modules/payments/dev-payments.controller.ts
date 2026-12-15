import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { SimulatePaymentDto, simulatePaymentSchema } from './payments.schemas';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Roles(Role.CASHIER, Role.ADMIN)
@Controller('dev/payments')
export class DevPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(':ref/simulate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Dev/simulation only: simulate PayMongo PAID or FAILED callback (disabled when PAYMENT_MODE=live)',
  })
  simulate(
    @Param('ref') ref: string,
    @Body(new ZodValidationPipe(simulatePaymentSchema)) dto: SimulatePaymentDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.payments.simulate(ref, dto, user, ip);
  }
}
