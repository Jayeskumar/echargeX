import {
  type PartnerService,
  type Payout,
  type PayoutAccount,
  type ServiceBooking,
  type Vendor,
  type VendorEarnings,
} from '@echargex/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { type Response } from 'express';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, CurrentVendor, Roles, VendorAccess } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { type VendorContext } from '../stations/station-commands.service';
import { VendorDto } from '../vendors/dto/vendor.dto';
import { VendorAccessGuard } from '../vendor-portal/vendor-access.guard';
import { BookingsService } from './bookings.service';
import {
  ChangeCommissionPlanDto,
  DaysQueryDto,
  PartnerServiceDto,
  PayoutAccountDto,
  PayoutAccountInputDto,
  PayoutDto,
  PlanChangeConflictDto,
  ServiceBookingDto,
  ServiceInputDto,
  UpdateBookingStatusDto,
  VendorBookingsQueryDto,
  VendorEarningsDto,
} from './dto/commerce.dto';
import { FinanceService } from './finance.service';
import { MarketplaceService } from './marketplace.service';
import { PartnerAccountService } from './partner-account.service';

@ApiTags('Partner commerce')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto, description: 'FORBIDDEN (not a vendor admin) or VENDOR_NOT_APPROVED' })
@ApiExtraModels(PayoutAccountDto)
@Roles('VENDOR_ADMIN')
@UseGuards(VendorAccessGuard)
@Controller('vendor')
export class VendorCommerceController {
  constructor(
    private readonly marketplace: MarketplaceService,
    private readonly bookings: BookingsService,
    private readonly finance: FinanceService,
    private readonly account: PartnerAccountService,
  ) {}

  @Get('services')
  @VendorAccess('read')
  @ApiOperation({ summary: 'All my marketplace services (drafts included)' })
  @ApiOkResponse({ type: [PartnerServiceDto] })
  listServices(@CurrentVendor() vendor: VendorContext): Promise<PartnerService[]> {
    return this.marketplace.listForVendor(vendor.id);
  }

  @Post('services')
  @VendorAccess('draft')
  @ApiOperation({ summary: 'Create a service (PENDING partners: unpublished drafts only)' })
  @ApiCreatedResponse({ type: PartnerServiceDto })
  createService(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: ServiceInputDto,
  ): Promise<PartnerService> {
    return this.marketplace.create(user, vendor, body);
  }

  @Put('services/:id')
  @VendorAccess('draft')
  @ApiOperation({ summary: 'Replace a service (publishing requires APPROVED)' })
  @ApiOkResponse({ type: PartnerServiceDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  updateService(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ServiceInputDto,
  ): Promise<PartnerService> {
    return this.marketplace.update(user, vendor, id, body);
  }

  @Delete('services/:id')
  @VendorAccess('draft')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a service (existing bookings are kept)' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  async deleteService(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.marketplace.remove(user, vendor.id, id);
  }

  @Get('bookings')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Bookings of my services (newest scheduled first)' })
  @ApiOkResponse({ type: [ServiceBookingDto] })
  listBookings(@CurrentVendor() vendor: VendorContext, @Query() q: VendorBookingsQueryDto): Promise<ServiceBooking[]> {
    return this.bookings.listForVendor(vendor.id, q.status);
  }

  @Post('bookings/:id/status')
  @VendorAccess('approved')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move a booking to IN_PROGRESS / COMPLETED / CANCELLED (partner cancellation refunds)' })
  @ApiOkResponse({ type: ServiceBookingDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  updateBookingStatus(
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateBookingStatusDto,
  ): Promise<ServiceBooking> {
    return this.bookings.updateStatusForVendor(vendor.id, id, body);
  }

  @Get('earnings')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Earnings over the last `days` (gross, commission, GST on commission, net, payouts)' })
  @ApiOkResponse({ type: VendorEarningsDto })
  earnings(@CurrentVendor() vendor: VendorContext, @Query() q: DaysQueryDto): Promise<VendorEarnings> {
    return this.finance.earnings(vendor.id, q.days ?? 30);
  }

  @Get('payouts')
  @VendorAccess('read')
  @ApiOperation({ summary: 'My payouts, newest first' })
  @ApiOkResponse({ type: [PayoutDto] })
  payouts(@CurrentVendor() vendor: VendorContext): Promise<Payout[]> {
    return this.finance.payouts(vendor.id);
  }

  @Put('commission-plan')
  @VendorAccess('read')
  @ApiOperation({
    summary: 'Switch my commission plan (self-serve; once per 30 days; not on a negotiated rate)',
    description:
      'PENDING and APPROVED partners only (REJECTED / SUSPENDED → 403 FORBIDDEN). A blocked switch answers 409 CONFLICT ' +
      'with `reason` (`SAME_PLAN` · `NEGOTIATED_RATE` · `COOLDOWN`) and, for COOLDOWN, `availableAt`. ' +
      'The new plan applies to transactions from now on (audited as `vendor.plan_changed`).',
  })
  @ApiOkResponse({ type: VendorDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto, description: 'Unknown plan id' })
  @ApiConflictResponse({ type: PlanChangeConflictDto })
  changePlan(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: ChangeCommissionPlanDto,
  ): Promise<Vendor> {
    return this.account.changePlan(user, vendor.id, body.plan);
  }

  @Get('payout-account')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Where my payouts are sent, or `null` (JSON) when not set up yet' })
  @ApiOkResponse({ schema: { nullable: true, allOf: [{ $ref: getSchemaPath(PayoutAccountDto) }] } })
  async payoutAccount(@CurrentVendor() vendor: VendorContext, @Res() res: Response): Promise<void> {
    res.status(HttpStatus.OK).json(await this.account.getPayoutAccount(vendor.id));
  }

  @Put('payout-account')
  @VendorAccess('read')
  @ApiOperation({
    summary: 'Set or replace my payout account (bank account or UPI)',
    description:
      'Validated with the shared `validatePayoutAccountInput` (400 names the field). Only the holder name, last 4 digits, ' +
      'IFSC (+ bank name) or a masked UPI id are stored and returned; the full number / UPI id go to the payout provider ' +
      'only. VERIFIED immediately while PAYMENT_PROVIDER=simulated. Audited as `vendor.payout_account_updated`.',
  })
  @ApiOkResponse({ type: PayoutAccountDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto, description: 'VALIDATION_FAILED with errors[0].field' })
  putPayoutAccount(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: PayoutAccountInputDto,
  ): Promise<PayoutAccount> {
    return this.account.upsertPayoutAccount(user, vendor.id, body);
  }
}
