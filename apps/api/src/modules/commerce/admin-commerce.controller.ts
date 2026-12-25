import { type PlatformRevenue, type Vendor } from '@echargex/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { VendorDto } from '../vendors/dto/vendor.dto';
import { DaysQueryDto, PlatformRevenueDto, UpdateVendorCommissionDto } from './dto/commerce.dto';
import { FinanceService } from './finance.service';

@ApiTags('Admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto })
@Roles('PLATFORM_ADMIN')
@Controller('admin')
export class AdminCommerceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('revenue')
  @ApiOperation({ summary: 'Platform revenue: GMV, commission, GST, subscriptions, payouts due, top partners' })
  @ApiOkResponse({ type: PlatformRevenueDto })
  revenue(@Query() q: DaysQueryDto): Promise<PlatformRevenue> {
    return this.finance.revenue(q.days ?? 30);
  }

  @Put('vendors/:id/commission')
  @ApiOperation({ summary: "Set a partner's commission plan and negotiated rate (audited)" })
  @ApiOkResponse({ type: VendorDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  setCommission(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVendorCommissionDto,
  ): Promise<Vendor> {
    return this.finance.setCommission(user, id, body);
  }
}
