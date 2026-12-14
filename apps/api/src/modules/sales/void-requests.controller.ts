import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  DecideVoidRequestDto, decideVoidRequestSchema, ListVoidRequestsQuery, listVoidRequestsQuerySchema,
} from './sales.schemas';
import { VoidRequestsService } from './void-requests.service';

@ApiTags('void-requests')
@ApiBearerAuth()
@Controller('void-requests')
export class VoidRequestsController {
  constructor(private readonly voidRequests: VoidRequestsService) {}

  @Roles(Role.ADMIN, Role.CASHIER)
  @Get()
  @ApiOperation({ summary: 'List void/refund requests (query: status, page, pageSize). Cashiers see only their own.' })
  list(@Query(new ZodValidationPipe(listVoidRequestsQuerySchema)) q: ListVoidRequestsQuery, @CurrentUser() user: AuthUser) {
    return this.voidRequests.list(q, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({
    summary: 'Approve or reject a void/refund request (FR-21)',
    description: 'Body: { decision: APPROVE | REJECT, note? } (a note is required when rejecting). Approval restores stock and marks the sale VOIDED/REFUNDED in one transaction.',
  })
  decide(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(decideVoidRequestSchema)) dto: DecideVoidRequestDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.voidRequests.decide(id, dto, user, ip);
  }
}
