import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { AnyRole, Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  CreateProductDto, createProductSchema, ListProductsQuery, listProductsQuerySchema,
  UpdateProductDto, updateProductSchema,
} from './products.schemas';
import { ProductsService } from './products.service';

@ApiTags('products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @AnyRole()
  @Get()
  @ApiOperation({
    summary: 'Search or list products (query: search, barcode, categoryId, supplierId, includeArchived, page, pageSize)',
    description: 'Cashiers only see non-archived products and never see cost prices. Money fields are strings with 2 decimals.',
  })
  list(@Query(new ZodValidationPipe(listProductsQuerySchema)) q: ListProductsQuery, @CurrentUser() user: AuthUser) {
    return this.products.list(q, user);
  }

  @AnyRole()
  @Get(':id')
  @ApiOperation({ summary: 'Get one product' })
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.products.get(id, user);
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Post()
  @ApiOperation({ summary: 'Add a product (FR-04). Barcode and SKU must be unique (FR-07). Stock starts at 0.' })
  create(
    @Body(new ZodValidationPipe(createProductSchema)) dto: CreateProductDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.products.create(dto, user, ip);
  }

  @Roles(Role.ADMIN, Role.INVENTORY_STAFF)
  @Patch(':id')
  @ApiOperation({ summary: 'Edit, archive (archived:true) or restore (archived:false) a product (FR-04). Price changes are audited.' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateProductSchema)) dto: UpdateProductDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.products.update(id, dto, user, ip);
  }
}
