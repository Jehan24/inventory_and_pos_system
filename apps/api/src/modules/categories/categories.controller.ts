import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  CreateCategoryDto, createCategorySchema, ListCategoriesQuery, listCategoriesQuerySchema,
  UpdateCategoryDto, updateCategorySchema,
} from './categories.schemas';
import { CategoriesService } from './categories.service';

@ApiTags('categories')
@ApiBearerAuth()
@Roles(Role.ADMIN, Role.INVENTORY_STAFF)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List categories (query: search, includeArchived)' })
  list(@Query(new ZodValidationPipe(listCategoriesQuerySchema)) q: ListCategoriesQuery) {
    return this.categories.list(q);
  }

  @Post()
  @ApiOperation({ summary: 'Add a category (FR-05)' })
  create(@Body(new ZodValidationPipe(createCategorySchema)) dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, archive or restore a category (FR-05)' })
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodValidationPipe(updateCategorySchema)) dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }
}
