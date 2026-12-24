import {
  type ApiKey,
  type Connector,
  type CreatedApiKey,
  type IssueReport,
  type Review,
  type Station,
  type Vendor,
  type VendorDashboard,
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
  Patch,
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
import { ApiKeyDto, CreateApiKeyDto, CreatedApiKeyDto } from '../api-keys/dto/api-key.dto';
import { ApiKeysService } from '../api-keys/api-keys.service';
import {
  IssueReportDto,
  IssueStatusQueryDto,
  ReplyReviewDto,
  ReviewDto,
  UpdateIssueStatusDto,
} from '../feedback/dto/feedback.dto';
import { FeedbackService } from '../feedback/feedback.service';
import { ConnectorDto, StationDto } from '../stations/dto/station.dto';
import { StationInputDto, UpdateConnectorStatusDto } from '../stations/dto/station-input.dto';
import { StationCommandsService, type VendorContext } from '../stations/station-commands.service';
import { StationsService } from '../stations/stations.service';
import { UpdateVendorDto, VendorDto } from '../vendors/dto/vendor.dto';
import { VendorDashboardDto } from './dto/dashboard.dto';
import { VendorAccessGuard } from './vendor-access.guard';
import { VendorPortalService } from './vendor-portal.service';

@ApiTags('Vendor portal')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto, description: 'FORBIDDEN (not a vendor admin) or VENDOR_NOT_APPROVED' })
@Roles('VENDOR_ADMIN')
@UseGuards(VendorAccessGuard)
@Controller('vendor')
export class VendorPortalController {
  constructor(
    private readonly portal: VendorPortalService,
    private readonly stations: StationsService,
    private readonly commands: StationCommandsService,
    private readonly feedback: FeedbackService,
    private readonly apiKeys: ApiKeysService,
  ) {}

  // --- organisation ---------------------------------------------------------

  @Get('me')
  @VendorAccess('read')
  @ApiOperation({ summary: 'My vendor organisation (any status)' })
  @ApiOkResponse({ type: VendorDto })
  me(@CurrentVendor() vendor: VendorContext): Promise<Vendor> {
    return this.portal.getProfile(vendor.id);
  }

  @Patch('me')
  @VendorAccess('profile')
  @ApiOperation({ summary: 'Update my vendor profile (a REJECTED vendor is re-submitted as PENDING)' })
  @ApiOkResponse({ type: VendorDto })
  updateMe(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: UpdateVendorDto,
  ): Promise<Vendor> {
    return this.portal.updateProfile(user, vendor.id, body);
  }

  @Get('dashboard')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Operational dashboard (live totals + 7-day activity)' })
  @ApiOkResponse({ type: VendorDashboardDto })
  dashboard(@CurrentVendor() vendor: VendorContext): Promise<VendorDashboard> {
    return this.portal.dashboard(vendor.id);
  }

  // --- stations -------------------------------------------------------------

  @Get('stations')
  @VendorAccess('read')
  @ApiOperation({ summary: 'All my stations (drafts included)' })
  @ApiOkResponse({ type: [StationDto] })
  listStations(@CurrentVendor() vendor: VendorContext): Promise<Station[]> {
    return this.stations.listForVendor(vendor.id);
  }

  @Post('stations')
  @VendorAccess('draft')
  @ApiOperation({ summary: 'Create a station (PENDING vendors: unpublished drafts only)' })
  @ApiCreatedResponse({ type: StationDto })
  createStation(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: StationInputDto,
  ): Promise<Station> {
    return this.commands.create(vendor, body, { type: 'USER', id: user.id });
  }

  @Get('stations/:id')
  @VendorAccess('read')
  @ApiOperation({ summary: 'One of my stations' })
  @ApiOkResponse({ type: StationDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  getStation(@CurrentVendor() vendor: VendorContext, @Param('id', ParseUUIDPipe) id: string): Promise<Station> {
    return this.stations.getForVendor(vendor.id, id);
  }

  @Put('stations/:id')
  @VendorAccess('draft')
  @ApiOperation({
    summary: 'Replace a station (connectors with id are updated, without id created, omitted ones removed)',
  })
  @ApiOkResponse({ type: StationDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  replaceStation(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StationInputDto,
  ): Promise<Station> {
    return this.commands.replace(vendor, id, body, { type: 'USER', id: user.id });
  }

  @Delete('stations/:id')
  @VendorAccess('draft')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a station (audited)' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  deleteStation(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.commands.delete(vendor, id, { type: 'USER', id: user.id });
  }

  @Patch('stations/:id/connectors/:connectorId/status')
  @VendorAccess('draft')
  @ApiOperation({ summary: 'Manually set a connector status' })
  @ApiOkResponse({ type: ConnectorDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  setConnectorStatus(
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('connectorId', ParseUUIDPipe) connectorId: string,
    @Body() body: UpdateConnectorStatusDto,
  ): Promise<Connector> {
    return this.commands.setConnectorStatus(vendor.id, id, connectorId, body.status);
  }

  // --- feedback -------------------------------------------------------------

  @Get('issues')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Issues reported on my stations (newest first)' })
  @ApiOkResponse({ type: [IssueReportDto] })
  issues(@CurrentVendor() vendor: VendorContext, @Query() q: IssueStatusQueryDto): Promise<IssueReport[]> {
    return this.feedback.listVendorIssues(vendor.id, q.status);
  }

  @Patch('issues/:id')
  @ApiOperation({ summary: 'Acknowledge / resolve an issue' })
  @ApiOkResponse({ type: IssueReportDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  updateIssue(
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateIssueStatusDto,
  ): Promise<IssueReport> {
    return this.feedback.updateIssueStatus(vendor.id, id, body.status);
  }

  @Get('reviews')
  @VendorAccess('read')
  @ApiOperation({ summary: 'Reviews of my stations (newest first)' })
  @ApiOkResponse({ type: [ReviewDto] })
  reviews(@CurrentVendor() vendor: VendorContext): Promise<Review[]> {
    return this.feedback.listVendorReviews(vendor.id);
  }

  @Post('reviews/:id/reply')
  @ApiOperation({ summary: 'Publicly reply to a review (replaces an earlier reply)' })
  @ApiCreatedResponse({ type: ReviewDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  reply(
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReplyReviewDto,
  ): Promise<Review> {
    return this.feedback.replyToReview(vendor.id, id, body.message);
  }

  // --- API keys -------------------------------------------------------------

  @Get('api-keys')
  @VendorAccess('read')
  @ApiOperation({ summary: 'My integration API keys (secrets are never returned)' })
  @ApiOkResponse({ type: [ApiKeyDto] })
  listKeys(@CurrentVendor() vendor: VendorContext): Promise<ApiKey[]> {
    return this.apiKeys.list(vendor.id);
  }

  @Post('api-keys')
  @ApiOperation({ summary: 'Create an API key — the secret is returned exactly once' })
  @ApiCreatedResponse({ type: CreatedApiKeyDto })
  createKey(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Body() body: CreateApiKeyDto,
  ): Promise<CreatedApiKey> {
    return this.apiKeys.create(vendor.id, body.label, body.scopes, { type: 'USER', id: user.id });
  }

  @Delete('api-keys/:id')
  @VendorAccess('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke an API key (always allowed, even when suspended)' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  revokeKey(
    @CurrentUser() user: AuthUser,
    @CurrentVendor() vendor: VendorContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.apiKeys.revoke(vendor.id, id, { type: 'USER', id: user.id });
  }
}
