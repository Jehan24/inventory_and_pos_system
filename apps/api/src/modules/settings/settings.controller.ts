import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { UpdateSettingsDto, updateSettingsSchema } from './settings.schemas';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get store settings (FR-30). Admin only.' })
  get() {
    return this.settings.get();
  }

  @Patch()
  @ApiOperation({ summary: 'Update store settings (store name, VAT, default reorder level, SMS alert number) (FR-30).' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        storeName: { type: 'string', example: 'Jehan Minimart' },
        vatRate: { type: 'number', example: 12 },
        defaultReorderLevel: { type: 'number', example: 10 },
        smsAlertNumber: { type: 'string', nullable: true, example: '09171234567' },
      },
    },
  })
  update(
    @Body(new ZodValidationPipe(updateSettingsSchema)) dto: UpdateSettingsDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.settings.update(dto, user, ip);
  }
}
