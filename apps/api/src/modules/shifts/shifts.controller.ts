import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { CloseShiftDto, closeShiftSchema, OpenShiftDto, openShiftSchema } from './shifts.schemas';
import { ShiftsService } from './shifts.service';

@ApiTags('shifts')
@ApiBearerAuth()
@Roles(Role.CASHIER)
@Controller('shifts')
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get('current')
  @ApiOperation({ summary: "Get the cashier's current OPEN shift and cash drawer summary, or { shift: null } (FR-25)" })
  current(@CurrentUser() user: AuthUser) {
    return this.shifts.current(user);
  }

  @Post('open')
  @HttpCode(201)
  @ApiOperation({ summary: 'Open a cashier shift with starting drawer cash (FR-25)' })
  @ApiBody({ schema: { type: 'object', required: ['openingCash'], properties: { openingCash: { type: 'number', example: 1000 } } } })
  open(
    @Body(new ZodValidationPipe(openShiftSchema)) dto: OpenShiftDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.shifts.open(dto, user, ip);
  }

  @Post('close')
  @HttpCode(200)
  @ApiOperation({ summary: 'Close the open shift with counted cash and compute expected vs difference (FR-25)' })
  @ApiBody({ schema: { type: 'object', required: ['countedCash'], properties: { countedCash: { type: 'number', example: 2540.5 } } } })
  close(
    @Body(new ZodValidationPipe(closeShiftSchema)) dto: CloseShiftDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.shifts.close(dto, user, ip);
  }
}
