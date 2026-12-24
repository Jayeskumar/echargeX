import { type Paginated, type StationSearchResult } from '@echargex/shared';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { ReferencePointQueryDto, StationSearchQueryDto } from './dto/search-query.dto';
import { PaginatedStationSearchResultDto, StationSearchResultDto } from './dto/station.dto';
import { toDomainQuery } from './search-params';
import { StationsService } from './stations.service';

@ApiTags('Stations')
@Public()
@Controller('stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get('search')
  @ApiOperation({
    summary: 'Search charging stations near a point',
    description:
      'Cross-vendor geo search over published stations of approved vendors. Connector filters (connectorTypes, minPowerKw, availableOnly) must all be satisfied by the same connector.',
  })
  @ApiOkResponse({ type: PaginatedStationSearchResultDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto })
  search(@Query() query: StationSearchQueryDto): Promise<Paginated<StationSearchResult>> {
    return this.stations.search(toDomainQuery(query));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Station details (distance computed from optional lat/lng)' })
  @ApiOkResponse({ type: StationSearchResultDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  get(@Param('id', ParseUUIDPipe) id: string, @Query() point: ReferencePointQueryDto): Promise<StationSearchResult> {
    const center = point.lat !== undefined && point.lng !== undefined ? { lat: point.lat, lng: point.lng } : undefined;
    return this.stations.getPublic(id, center);
  }
}
