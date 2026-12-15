import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { ReceiptQuery, receiptQuerySchema } from './receipts.schemas';
import { ReceiptsService } from './receipts.service';

@ApiTags('receipts')
@ApiBearerAuth()
@Roles(Role.CASHIER)
@Controller('sales')
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptsService) {}

  @Get(':id/receipt')
  @ApiOperation({
    summary: 'Get receipt data for a completed sale (FR-24). Pass ?reprint=true to mark REPRINT and audit.',
  })
  @ApiQuery({ name: 'reprint', required: false, type: Boolean })
  getReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(receiptQuerySchema)) q: ReceiptQuery,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.receipts.getReceipt(id, q.reprint, user, ip);
  }
}
