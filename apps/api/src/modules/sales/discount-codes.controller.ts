import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  CreateDiscountCodeDto,
  createDiscountCodeSchema,
  UpdateDiscountCodeDto,
  updateDiscountCodeSchema,
} from './discount-codes.schemas';
import { DiscountCodesService } from './discount-codes.service';
import { validateCodeQuerySchema } from './sales.schemas';

@ApiTags('discount-codes')
@ApiBearerAuth()
@Controller('discount-codes')
export class DiscountCodesController {
  constructor(private readonly codes: DiscountCodesService) {}

  @Roles(Role.CASHIER, Role.ADMIN)
  @Get('validate')
  @ApiOperation({ summary: 'Check a discount code before applying it (FR-17). Query: code' })
  validate(@Query(new ZodValidationPipe(validateCodeQuerySchema)) q: { code: string }) {
    return this.codes.validate(q.code);
  }

  @Roles(Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'List all store discount codes (FR-30). Admin only.' })
  list() {
    return this.codes.list();
  }

  @Roles(Role.ADMIN)
  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a store discount code (FR-30). Admin only.' })
  create(
    @Body(new ZodValidationPipe(createDiscountCodeSchema)) dto: CreateDiscountCodeDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.codes.create(dto, user, ip);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Update or enable/disable a store discount code (FR-30). Admin only.' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateDiscountCodeSchema)) dto: UpdateDiscountCodeDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.codes.update(id, dto, user, ip);
  }
}
