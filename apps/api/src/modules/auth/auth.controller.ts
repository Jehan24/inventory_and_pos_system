import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ClientIp, CurrentUser } from '../../common/decorators/request-context.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AnyRole } from '../../common/decorators/roles.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { ChangePasswordDto, changePasswordSchema, LoginDto, loginSchema } from './auth.schemas';
import { AuthService } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in; returns a JWT (FR-01). Limited to 10 attempts/minute per IP.' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['username', 'password'],
      properties: { username: { type: 'string', example: 'admin' }, password: { type: 'string', example: 'Admin@12345' } },
    },
  })
  login(@Body(new ZodValidationPipe(loginSchema)) dto: LoginDto, @ClientIp() ip?: string) {
    return this.auth.login(dto, ip);
  }

  @AnyRole()
  @ApiBearerAuth()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Issue a fresh 15-minute token while the user is active (FR-02)' })
  refresh(@CurrentUser() user: AuthUser) {
    return this.auth.refresh(user);
  }

  @AnyRole()
  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Current user (used to build role-based menus)' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @AnyRole()
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Record logout in the audit log (JWT itself is stateless)' })
  async logout(@CurrentUser() user: AuthUser, @ClientIp() ip?: string): Promise<void> {
    await this.auth.logout(user, ip);
  }

  @AnyRole()
  @ApiBearerAuth()
  @Post('change-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Change own password (required after account creation or admin reset)' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordDto,
    @ClientIp() ip?: string,
  ): Promise<void> {
    await this.auth.changePassword(user, dto, ip);
  }
}
