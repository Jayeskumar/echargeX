import { type AuthSession, type AuthTokens, type User, type Vendor } from '@echargex/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, Public, RateLimitProfile } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { UserDto } from '../users/dto/user.dto';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import {
  AuthSessionDto,
  AuthTokensDto,
  LoginDto,
  LogoutDto,
  PasswordResetConfirmDto,
  PasswordResetRequestDto,
  RefreshDto,
  RegisterDriverDto,
  RegisterVendorDto,
  VendorAuthSessionDto,
} from './dto/auth.dto';

@ApiTags('Auth')
@RateLimitProfile('auth')
@ApiTooManyRequestsResponse({ type: ApiErrorBodyDto, description: 'Auth endpoints are rate limited per client IP' })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a driver account' })
  @ApiCreatedResponse({ type: AuthSessionDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto })
  @ApiConflictResponse({ type: ApiErrorBodyDto, description: 'E-mail already registered' })
  register(@Body() body: RegisterDriverDto): Promise<AuthSession> {
    return this.auth.registerDriver(body);
  }

  @Public()
  @Post('register-vendor')
  @ApiOperation({ summary: 'Register a charging-point operator (vendor) and its admin; vendor starts PENDING' })
  @ApiCreatedResponse({ type: VendorAuthSessionDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto })
  @ApiConflictResponse({ type: ApiErrorBodyDto })
  registerVendor(@Body() body: RegisterVendorDto): Promise<AuthSession & { vendor: Vendor }> {
    return this.auth.registerVendor(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with e-mail and password' })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
  login(@Body() body: LoginDto): Promise<AuthSession> {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate a refresh token (single use; reuse revokes the session family)' })
  @ApiOkResponse({ type: AuthTokensDto })
  @ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
  refresh(@Body() body: RefreshDto): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke the session of the given refresh token (idempotent)' })
  @ApiNoContentResponse()
  logout(@Body() body: LogoutDto): Promise<void> {
    return this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current user' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
  me(@CurrentUser() user: AuthUser): Promise<User> {
    return this.users.getUser(user.id);
  }

  @Public()
  @Post('password-reset/request')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Request a password reset e-mail (always 204)' })
  @ApiNoContentResponse()
  requestReset(@Body() body: PasswordResetRequestDto): Promise<void> {
    return this.auth.requestPasswordReset(body.email);
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Set a new password with a reset token; revokes all sessions' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorBodyDto })
  confirmReset(@Body() body: PasswordResetConfirmDto): Promise<void> {
    return this.auth.confirmPasswordReset(body.token, body.newPassword);
  }
}
