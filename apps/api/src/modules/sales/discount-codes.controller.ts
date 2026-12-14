import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../prisma/prisma.service';
import { validateCodeQuerySchema } from './sales.schemas';

@ApiTags('discount-codes')
@ApiBearerAuth()
@Controller('discount-codes')
export class DiscountCodesController {
  constructor(private readonly prisma: PrismaService) {}

  /** Read-only check for the POS. Admin management of codes (create/edit/disable) arrives with FR-30 in Milestone 7. */
  @Roles(Role.CASHIER, Role.ADMIN)
  @Get('validate')
  @ApiOperation({ summary: 'Check a discount code before applying it (FR-17). Query: code' })
  async validate(@Query(new ZodValidationPipe(validateCodeQuerySchema)) q: { code: string }) {
    const code = await this.prisma.discountCode.findUnique({
      where: { code: q.code },
      select: { code: true, description: true, kind: true, value: true, active: true },
    });
    if (!code || !code.active) throw new NotFoundException('Discount code not found or not active');
    return code;
  }
}
