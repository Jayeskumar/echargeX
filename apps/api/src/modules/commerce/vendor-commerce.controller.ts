import { type Payout, type PartnerService, type ServiceBooking, type VendorEarnings } from '@echargex/shared';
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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, CurrentVendor, Roles, VendorAccess } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { type VendorContext } from '../stations/station-commands.service';
import { VendorAccessGuard } from '../vendor-portal/vendor-access.guard';
import { BookingsService } from './bookings.service';
import {
  DaysQueryDto,
  PartnerServiceDto,
  PayoutDto,
  ServiceBookingDto,
  ServiceInputDto,
  UpdateBookingStatusDto,
  VendorBookingsQueryDto,
  VendorEarningsDto,
} from './dto/commerce.dto';
import { FinanceService } from './finance.service';
import { MarketplaceService } from './marketplace.service';

@ApiTags('Partner commerce')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto, description: 'FORBIDDEN (not a vendor admin) or VENDOR_NOT_APPROVED' })
@Roles('VENDOR_ADMIN')
@UseGuards(VendorAccessGuard)
@Controller('vendor')
export class VendorCommerceController {
  constructor(
    private readonly marketplace: MarketplaceService,
    private readonly bookings: BookingsService,
    private readonly finance: FinanceService,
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
}
