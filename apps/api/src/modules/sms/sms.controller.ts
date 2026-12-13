import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role, SmsStatus } from '@prisma/client';
import { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { paginationSchema } from '../../common/schemas';
import { PrismaService } from '../../prisma/prisma.service';

const querySchema = paginationSchema.extend({ status: z.nativeEnum(SmsStatus).optional() });
type Query_ = z.infer<typeof querySchema>;

@ApiTags('sms')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('sms-logs')
export class SmsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'View SMS alert log (status PENDING/SENT/FAILED). Addition to the SRS: needed to verify FR-13.' })
  async list(@Query(new ZodValidationPipe(querySchema)) q: Query_) {
    const where = q.status ? { status: q.status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.smsLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { product: { select: { id: true, name: true } } },
      }),
      this.prisma.smsLog.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }
}
