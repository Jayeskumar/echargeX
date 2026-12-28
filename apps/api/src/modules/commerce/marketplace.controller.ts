import { type CommissionPlan, type Paginated, type PartnerService, type ServiceReview } from '@echargex/shared';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { OptionalUser, Public } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import {
  CommissionPlanDto,
  PaginatedPartnerServiceDto,
  PaginatedServiceReviewDto,
  PartnerServiceDto,
  ServiceReviewsQueryDto,
  ServiceSearchQueryDto,
} from './dto/commerce.dto';
import { MarketplaceService } from './marketplace.service';

@ApiTags('Marketplace')
@Public()
@Controller()
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get('commission-plans')
  @ApiOperation({ summary: 'Partner commission plans (how eChargeX earns)' })
  @ApiOkResponse({ type: [CommissionPlanDto] })
  plans(): CommissionPlan[] {
    return this.marketplace.plans();
  }

  @Get('services')
  @ApiOperation({ summary: 'Search published partner services (battery swap, EV service, rental, …)' })
  @ApiOkResponse({ type: PaginatedPartnerServiceDto })
  search(@Query() q: ServiceSearchQueryDto): Promise<Paginated<PartnerService>> {
    return this.marketplace.search(q);
  }

  @Get('services/:id')
  @ApiOperation({ summary: 'Partner service details (drafts visible to the owning partner and admins)' })
  @ApiOkResponse({ type: PartnerServiceDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  get(@Param('id', ParseUUIDPipe) id: string, @OptionalUser() viewer?: AuthUser): Promise<PartnerService> {
    return this.marketplace.getPublic(id, viewer);
  }

  @Get('services/:id/reviews')
  @ApiOperation({
    summary: 'Driver reviews of a published service, newest first (pageSize 1–50, default 20)',
    description: 'Only published services of APPROVED partners have a public review list (404 otherwise).',
  })
  @ApiOkResponse({ type: PaginatedServiceReviewDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  reviews(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ServiceReviewsQueryDto,
  ): Promise<Paginated<ServiceReview>> {
    return this.marketplace.reviews(id, q.page ?? 1, q.pageSize ?? 20);
  }
}
