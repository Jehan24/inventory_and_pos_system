import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import {
  CreateUserDto,
  createUserSchema,
  ListUsersQuery,
  listUsersQuerySchema,
  UpdateUserDto,
  updateUserSchema,
} from './users.schemas';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List staff accounts (query: search, role, isActive)' })
  list(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery) {
    return this.users.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one staff account' })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.users.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a staff account (FR-03). User must change the password at first login.' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['username', 'fullName', 'role', 'password'],
      properties: {
        username: { type: 'string', example: 'maria.cashier' },
        fullName: { type: 'string', example: 'Maria Santos' },
        role: { type: 'string', enum: Object.values(Role) },
        password: { type: 'string', example: 'Temp1234' },
      },
    },
  })
  create(
    @Body(new ZodValidationPipe(createUserSchema)) dto: CreateUserDto,
    @CurrentUser() actor: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.users.create(dto, actor, ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit, change role, deactivate/reactivate, or reset password (FR-03)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string' },
        role: { type: 'string', enum: Object.values(Role) },
        isActive: { type: 'boolean' },
        resetPassword: { type: 'string', description: 'Temporary password; user must change it at next login' },
      },
    },
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateUserSchema)) dto: UpdateUserDto,
    @CurrentUser() actor: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.users.update(id, dto, actor, ip);
  }
}
