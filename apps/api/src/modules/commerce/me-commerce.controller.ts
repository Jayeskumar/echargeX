import {
  type ChargingSession,
  type Paginated,
  type ServiceBooking,
  type TopUpResult,
  type Wallet,
  type WalletTransaction,
} from '@echargex/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPaymentRequiredResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { type Response } from 'express';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { PageQueryDto } from '../../common/dto/pagination.dto';
import { BookingsService } from './bookings.service';
import {
  ChargingSessionDto,
  CreateBookingDto,
  PaginatedChargingSessionDto,
  PaginatedServiceBookingDto,
  PaginatedWalletTransactionDto,
  ServiceBookingDto,
  ServiceReviewInputDto,
  StartSessionDto,
  TopUpDto,
  TopUpResultDto,
  WalletDto,
} from './dto/commerce.dto';
import { SessionsService } from './sessions.service';
import { WalletService } from './wallet.service';

@ApiTags('Wallet & payments')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiExtraModels(ChargingSessionDto)
@Controller('me')
export class MeCommerceController {
  constructor(
    private readonly wallet: WalletService,
    private readonly sessions: SessionsService,
    private readonly bookings: BookingsService,
  ) {}

  // --- wallet ---------------------------------------------------------------------------------

  @Get('wallet')
  @ApiOperation({ summary: 'My wallet (created on first access)' })
  @ApiOkResponse({ type: WalletDto })
  getWallet(@CurrentUser() user: AuthUser): Promise<Wallet> {
    return this.wallet.get(user.id);
  }

  @Get('wallet/transactions')
  @ApiOperation({ summary: 'Wallet transactions, newest first' })
  @ApiOkResponse({ type: PaginatedWalletTransactionDto })
  transactions(@CurrentUser() user: AuthUser, @Query() q: PageQueryDto): Promise<Paginated<WalletTransaction>> {
    return this.wallet.transactions(user.id, q.page ?? 1, q.pageSize ?? 20);
  }

  @Post('wallet/top-up')
  @ApiOperation({
    summary: 'Add money to the wallet through the payment gateway (simulated until keys are configured)',
  })
  @ApiCreatedResponse({ type: TopUpResultDto })
  topUp(@CurrentUser() user: AuthUser, @Body() body: TopUpDto): Promise<TopUpResult> {
    return this.wallet.topUp(user.id, body);
  }

  // --- charging sessions ----------------------------------------------------------------------

  @Post('sessions')
  @ApiOperation({
    summary: 'Reserve a connector (reserveMinutes 1–30) or start charging now (0)',
    description:
      'The connector must be AVAILABLE on a published station of an APPROVED vendor. Requires a wallet balance of at least MIN_SESSION_BALANCE_MINOR (₹200).',
  })
  @ApiCreatedResponse({ type: ChargingSessionDto })
  @ApiPaymentRequiredResponse({ type: ApiErrorBodyDto, description: 'INSUFFICIENT_FUNDS' })
  @ApiConflictResponse({
    type: ApiErrorBodyDto,
    description: 'CONNECTOR_UNAVAILABLE, or an active session exists (CONFLICT)',
  })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  createSession(@CurrentUser() user: AuthUser, @Body() body: StartSessionDto): Promise<ChargingSession> {
    return this.sessions.create(user.id, body);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'My charging sessions, newest first' })
  @ApiOkResponse({ type: PaginatedChargingSessionDto })
  listSessions(@CurrentUser() user: AuthUser, @Query() q: PageQueryDto): Promise<Paginated<ChargingSession>> {
    return this.sessions.list(user.id, q.page ?? 1, q.pageSize ?? 20);
  }

  @Get('sessions/active')
  @ApiOperation({ summary: 'My RESERVED or CHARGING session, or `null` (JSON) when there is none' })
  @ApiOkResponse({ schema: { nullable: true, allOf: [{ $ref: getSchemaPath(ChargingSessionDto) }] } })
  async activeSession(@CurrentUser() user: AuthUser, @Res() res: Response): Promise<void> {
    res.status(HttpStatus.OK).json(await this.sessions.active(user.id));
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Session details (live energy/cost while CHARGING)' })
  @ApiOkResponse({ type: ChargingSessionDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  getSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ChargingSession> {
    return this.sessions.get(user.id, id);
  }

  @Post('sessions/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start charging on a reservation (RESERVED → CHARGING)' })
  @ApiOkResponse({ type: ChargingSessionDto })
  @ApiPaymentRequiredResponse({ type: ApiErrorBodyDto, description: 'INSUFFICIENT_FUNDS' })
  @ApiConflictResponse({ type: ApiErrorBodyDto })
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ChargingSession> {
    return this.sessions.start(user.id, id);
  }

  @Post('sessions/:id/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop charging: final cost is debited from the wallet (→ COMPLETED, PAID)' })
  @ApiOkResponse({ type: ChargingSessionDto })
  @ApiConflictResponse({ type: ApiErrorBodyDto })
  stop(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ChargingSession> {
    return this.sessions.stop(user.id, id);
  }

  @Post('sessions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a reservation (the reservation fee is kept)' })
  @ApiOkResponse({ type: ChargingSessionDto })
  @ApiConflictResponse({ type: ApiErrorBodyDto })
  cancelSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ChargingSession> {
    return this.sessions.cancel(user.id, id);
  }

  // --- bookings -------------------------------------------------------------------------------

  @Post('bookings')
  @ApiOperation({ summary: 'Book and pay for a partner service from the wallet' })
  @ApiCreatedResponse({ type: ServiceBookingDto })
  @ApiPaymentRequiredResponse({ type: ApiErrorBodyDto, description: 'INSUFFICIENT_FUNDS' })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  createBooking(@CurrentUser() user: AuthUser, @Body() body: CreateBookingDto): Promise<ServiceBooking> {
    return this.bookings.create(user, body);
  }

  @Get('bookings')
  @ApiOperation({ summary: 'My bookings, newest first' })
  @ApiOkResponse({ type: PaginatedServiceBookingDto })
  listBookings(@CurrentUser() user: AuthUser, @Query() q: PageQueryDto): Promise<Paginated<ServiceBooking>> {
    return this.bookings.listForUser(user.id, q.page ?? 1, q.pageSize ?? 20);
  }

  @Get('bookings/:id')
  @ApiOperation({ summary: 'One of my bookings, with its timeline and my review (other bookings answer 404)' })
  @ApiOkResponse({ type: ServiceBookingDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  getBooking(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceBooking> {
    return this.bookings.getForUser(user.id, id);
  }

  @Post('bookings/:id/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rate a COMPLETED booking (once); updates the service rating and returns the booking',
    description:
      'rating: whole stars 1–5; comment: trimmed, empty = absent, at most SERVICE_REVIEW_COMMENT_MAX (500) characters. ' +
      'The public author name is first name + last initial ("Aarav S.").',
  })
  @ApiOkResponse({ type: ServiceBookingDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto, description: 'VALIDATION_FAILED (rating / comment)' })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto, description: 'Not one of my bookings' })
  @ApiConflictResponse({ type: ApiErrorBodyDto, description: 'Not COMPLETED, or already rated' })
  reviewBooking(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ServiceReviewInputDto,
  ): Promise<ServiceBooking> {
    return this.bookings.review(user.id, id, body);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a CONFIRMED booking (full refund if more than 2 hours before scheduledAt)' })
  @ApiOkResponse({ type: ServiceBookingDto })
  @ApiConflictResponse({ type: ApiErrorBodyDto })
  cancelBooking(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<ServiceBooking> {
    return this.bookings.cancel(user.id, id);
  }
}
