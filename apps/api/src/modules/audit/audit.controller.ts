import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ListAuditLogsQuery, listAuditLogsQuerySchema } from './audit.schemas';
import { AuditService } from './audit.service';

@ApiTags('audit-logs')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'View audit logs with filters (FR-29). Admin only.' })
  list(@Query(new ZodValidationPipe(listAuditLogsQuerySchema)) q: ListAuditLogsQuery) {
    return this.audit.list(q);
  }
}
