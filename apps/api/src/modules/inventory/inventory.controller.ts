import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { AnyRole, Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  AdjustmentDto, adjustmentSchema, LevelsQuery, levelsQuerySchema, MovementsQuery, movementsQuerySchema,
  StockInDto, stockInSchema,
} from './inventory.schemas';
import { InventoryService } from './inventory.service';

@ApiTags('stock')
@ApiBearerAuth()
@Controller('stock')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Roles(Role.INVENTORY_STAFF)
  @Post('in')
  @HttpCode(201)
  @ApiOperation({ summary: 'Record a delivery; increases stock of each item (FR-08). Reference SI-YYYY-000001.' })
  stockIn(@Body(new ZodValidationPipe(stockInSchema)) dto: StockInDto, @CurrentUser() user: AuthUser, @ClientIp() ip?: string) {
    return this.inventory.stockIn(dto, user, ip);
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Post('adjustments')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Adjust stock with a required reason and note (FR-09)',
    description: 'DAMAGED/EXPIRED/LOST need a negative quantityChange. COUNT_CORRECTION accepts quantityChange (+/-) or countedQuantity.',
  })
  adjust(@Body(new ZodValidationPipe(adjustmentSchema)) dto: AdjustmentDto, @CurrentUser() user: AuthUser, @ClientIp() ip?: string) {
    return this.inventory.adjust(dto, user, ip);
  }

  @AnyRole()
  @Get('levels')
  @ApiOperation({
    summary: 'Current stock with In Stock / Low Stock / Out of Stock labels (FR-11)',
    description: 'Query: search, categoryId, status, page, pageSize. Includes a summary of counts per status. No cost prices.',
  })
  levels(@Query(new ZodValidationPipe(levelsQuerySchema)) q: LevelsQuery) {
    return this.inventory.levels(q);
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Get('movements')
  @ApiOperation({ summary: 'Stock movement history (FR-12). Query: productId, type, from, to (YYYY-MM-DD), page, pageSize.' })
  movements(@Query(new ZodValidationPipe(movementsQuerySchema)) q: MovementsQuery) {
    return this.inventory.movements(q);
  }
}
