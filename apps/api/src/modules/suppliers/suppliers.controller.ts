import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  CreateSupplierDto, createSupplierSchema, ListSuppliersQuery, listSuppliersQuerySchema,
  UpdateSupplierDto, updateSupplierSchema,
} from './suppliers.schemas';
import { SuppliersService } from './suppliers.service';

@ApiTags('suppliers')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.INVENTORY_STAFF)
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: 'List suppliers (query: search, includeArchived)' })
  list(@Query(new ZodValidationPipe(listSuppliersQuerySchema)) q: ListSuppliersQuery) {
    return this.suppliers.list(q);
  }

  @Post()
  @ApiOperation({ summary: 'Add a supplier (FR-05)' })
  create(@Body(new ZodValidationPipe(createSupplierSchema)) dto: CreateSupplierDto) {
    return this.suppliers.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, archive or restore a supplier (FR-05)' })
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodValidationPipe(updateSupplierSchema)) dto: UpdateSupplierDto) {
    return this.suppliers.update(id, dto);
  }
}
