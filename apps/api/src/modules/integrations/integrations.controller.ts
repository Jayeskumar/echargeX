import { type Connector, type Paginated, type Station } from '@echargex/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type ApiKeyPrincipal } from '../../common/auth/principal';
import { CurrentApiKey, Public, RateLimitProfile, RequireScopes } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { PageQueryDto } from '../../common/dto/pagination.dto';
import { Errors } from '../../common/errors/app.exception';
import { ApiKeyGuard } from '../api-keys/api-key.guard';
import { ConnectorDto, PaginatedStationDto, StationDto } from '../stations/dto/station.dto';
import {
  BatchConnectorStatusDto,
  BatchConnectorStatusResultDto,
  EVSE_ID_PATTERN,
  IntegrationConnectorStatusDto,
  StationInputDto,
  observedAtOf,
} from '../stations/dto/station-input.dto';
import { StationCommandsService, type VendorContext } from '../stations/station-commands.service';
import { StationsService } from '../stations/stations.service';
import { VendorsRepository } from '../vendors/vendors.repository';

/**
 * Machine-to-machine API for charging-point operators (OCPI-inspired "push" model): a vendor's
 * CPMS pushes EVSE status and location data authenticated with an `X-API-Key`.
 */
@ApiTags('Integrations (vendor API keys)')
@ApiSecurity('ApiKey')
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto, description: 'Missing scope or VENDOR_NOT_APPROVED' })
@Public()
@RateLimitProfile('integration')
@UseGuards(ApiKeyGuard)
@Controller('integrations')
export class IntegrationsController {
  constructor(
    private readonly stations: StationsService,
    private readonly commands: StationCommandsService,
    private readonly vendors: VendorsRepository,
  ) {}

  private async vendorContext(key: ApiKeyPrincipal): Promise<VendorContext> {
    const v = await this.vendors.findById(key.vendorId);
    if (!v) throw Errors.unauthenticated('API key is invalid or has been revoked');
    return { id: v.id, status: v.status, ocpiPartyId: v.ocpiPartyId };
  }

  @Put('connectors/status')
  @RequireScopes('status:write')
  @ApiOperation({ summary: 'Batch status push (up to 500 EVSEs per call, single transaction)' })
  @ApiOkResponse({ type: BatchConnectorStatusResultDto })
  @ApiBadRequestResponse({ type: ApiErrorBodyDto })
  pushStatusBatch(
    @CurrentApiKey() key: ApiKeyPrincipal,
    @Body() body: BatchConnectorStatusDto,
  ): Promise<BatchConnectorStatusResultDto> {
    return this.commands.pushConnectorStatusBatch(
      key.vendorId,
      body.updates.map((u) => ({ evseId: u.evseId, status: u.status, observedAt: observedAtOf(u) })),
    );
  }

  @Put('connectors/:evseId/status')
  @RequireScopes('status:write')
  @ApiOperation({
    summary: 'Push the real-time status of one EVSE/connector',
    description:
      'Idempotent. The EVSE id may be sent raw (IN*VLT*E1001*1) or URL-encoded (IN%2AVLT…). Updates with an `observedAt` older than the stored status are ignored and the current connector is returned.',
  })
  @ApiOkResponse({ type: ConnectorDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto, description: 'EVSE not owned by this vendor' })
  async pushStatus(
    @CurrentApiKey() key: ApiKeyPrincipal,
    @Param('evseId') evseId: string,
    @Body() body: IntegrationConnectorStatusDto,
  ): Promise<Connector> {
    if (!EVSE_ID_PATTERN.test(evseId)) {
      throw Errors.validation('Request validation failed', [
        { field: 'evseId', message: 'evseId has an invalid format' },
      ]);
    }
    const res = await this.commands.pushConnectorStatus(key.vendorId, evseId, body.status, observedAtOf(body));
    return res.connector;
  }

  @Get('stations')
  @RequireScopes('stations:read')
  @ApiOperation({ summary: "List the vendor's stations (paginated)" })
  @ApiOkResponse({ type: PaginatedStationDto })
  listStations(@CurrentApiKey() key: ApiKeyPrincipal, @Query() q: PageQueryDto): Promise<Paginated<Station>> {
    return this.stations.listForVendorPage(key.vendorId, q.page ?? 1, q.pageSize ?? 20);
  }

  @Get('stations/:id')
  @RequireScopes('stations:read')
  @ApiOperation({ summary: "Get one of the vendor's stations" })
  @ApiOkResponse({ type: StationDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  getStation(@CurrentApiKey() key: ApiKeyPrincipal, @Param('id', ParseUUIDPipe) id: string): Promise<Station> {
    return this.stations.getForVendor(key.vendorId, id);
  }

  @Post('stations')
  @RequireScopes('stations:write')
  @ApiOperation({ summary: 'Create a station' })
  @ApiCreatedResponse({ type: StationDto })
  async createStation(@CurrentApiKey() key: ApiKeyPrincipal, @Body() body: StationInputDto): Promise<Station> {
    return this.commands.create(await this.vendorContext(key), body, { type: 'API_KEY', id: key.id });
  }

  @Put('stations/:id')
  @RequireScopes('stations:write')
  @ApiOperation({ summary: 'Replace a station (full update; status of existing connectors is not changed here)' })
  @ApiOkResponse({ type: StationDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  async replaceStation(
    @CurrentApiKey() key: ApiKeyPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StationInputDto,
  ): Promise<Station> {
    return this.commands.replace(await this.vendorContext(key), id, body, { type: 'API_KEY', id: key.id });
  }
}
