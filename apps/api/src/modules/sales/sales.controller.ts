import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  CreateVoidRequestDto, createVoidRequestSchema, ListSalesQuery, listSalesQuerySchema, UpdateSaleDto, updateSaleSchema,
} from './sales.schemas';
import { SalesService } from './sales.service';
import { VoidRequestsService } from './void-requests.service';

@ApiTags('sales')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly voidRequests: VoidRequestsService,
  ) {}

  @Roles(Role.CASHIER)
  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Start a sale / cart (FR-15, FR-19)',
    description: 'Assigns the transaction number SL-YYYY-000001. If the cashier already has an OPEN cart, that cart is returned instead.',
  })
  create(@CurrentUser() user: AuthUser) {
    return this.sales.create(user);
  }

  @Roles(Role.CASHIER)
  @Get('current')
  @ApiOperation({ summary: "The cashier's current OPEN cart, or { sale: null }" })
  current(@CurrentUser() user: AuthUser) {
    return this.sales.current(user);
  }

  @Roles(Role.CASHIER)
  @Get()
  @ApiOperation({ summary: "The cashier's own sales, newest first (query: status, page, pageSize). Use status=HELD for held sales (FR-20)." })
  list(@Query(new ZodValidationPipe(listSalesQuerySchema)) q: ListSalesQuery, @CurrentUser() user: AuthUser) {
    return this.sales.list(q, user);
  }

  @Roles(Role.CASHIER, Role.ADMIN)
  @Get(':id')
  @ApiOperation({ summary: 'View one sale with items, totals and stock warnings. Cashiers can only open their own sales.' })
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.sales.get(id, user);
  }

  @Roles(Role.CASHIER)
  @Patch(':id')
  @ApiOperation({
    summary: 'Edit the cart, apply a discount, hold, resume or cancel (FR-16, FR-17, FR-18, FR-20). One action per request.',
    description:
      'Actions: ADD_ITEM{productId,quantity}, SET_QUANTITY{productId,quantity}, REMOVE_ITEM{productId}, CLEAR_ITEMS, ' +
      'APPLY_ID_DISCOUNT{discountType: SENIOR_CITIZEN|PWD, idNumber}, APPLY_CODE{code}, REMOVE_DISCOUNT, HOLD, RESUME, CANCEL (unpaid sales only). ' +
      'Totals are recalculated after every action. Response includes `warnings` (FR-14) and `notices` (e.g. price changes found on RESUME).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['action'],
      properties: { action: { type: 'string', example: 'ADD_ITEM' }, productId: { type: 'number', example: 1 }, quantity: { type: 'number', example: 2 } },
    },
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateSaleSchema)) dto: UpdateSaleDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.sales.update(id, dto, user, ip);
  }

  @Roles(Role.CASHIER)
  @Post(':id/void-requests')
  @HttpCode(201)
  @ApiOperation({ summary: 'Request a void or refund of a PAID sale with a reason (FR-21). The owner must approve.' })
  requestVoid(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(createVoidRequestSchema)) dto: CreateVoidRequestDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.voidRequests.request(id, dto, user, ip);
  }
}
