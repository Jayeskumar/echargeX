import { type StationSearchResult, type User, type Vehicle } from '@echargex/shared';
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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { ReferencePointQueryDto } from '../stations/dto/search-query.dto';
import { StationSearchResultDto } from '../stations/dto/station.dto';
import { UpdateProfileDto, UpdateVehicleDto, UserDto, VehicleDto, VehicleInputDto } from './dto/user.dto';
import { FavoritesService } from './favorites.service';
import { UsersService } from './users.service';
import { VehiclesService } from './vehicles.service';

@ApiTags('Me')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly favorites: FavoritesService,
    private readonly vehicles: VehiclesService,
  ) {}

  @Patch()
  @ApiOperation({ summary: 'Update my profile' })
  @ApiOkResponse({ type: UserDto })
  update(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto): Promise<User> {
    return this.users.updateProfile(user.id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete (anonymise) my account and revoke all sessions' })
  @ApiNoContentResponse()
  remove(@CurrentUser() user: AuthUser): Promise<void> {
    return this.users.deleteAccount(user.id);
  }

  @Get('favorites')
  @ApiOperation({ summary: 'My favourite station ids' })
  @ApiOkResponse({ type: [String] })
  favoriteIds(@CurrentUser() user: AuthUser): Promise<string[]> {
    return this.favorites.ids(user.id);
  }

  @Get('favorites/stations')
  @ApiOperation({ summary: 'My favourite stations (hydrated, distance from optional lat/lng)' })
  @ApiOkResponse({ type: [StationSearchResultDto] })
  favoriteStations(
    @CurrentUser() user: AuthUser,
    @Query() point: ReferencePointQueryDto,
  ): Promise<StationSearchResult[]> {
    const center = point.lat !== undefined && point.lng !== undefined ? { lat: point.lat, lng: point.lng } : undefined;
    return this.favorites.stationsFor(user.id, center);
  }

  @Put('favorites/:stationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add a favourite (idempotent)' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  addFavorite(@CurrentUser() user: AuthUser, @Param('stationId', ParseUUIDPipe) stationId: string): Promise<void> {
    return this.favorites.add(user.id, stationId);
  }

  @Delete('favorites/:stationId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a favourite (idempotent)' })
  @ApiNoContentResponse()
  removeFavorite(@CurrentUser() user: AuthUser, @Param('stationId', ParseUUIDPipe) stationId: string): Promise<void> {
    return this.favorites.remove(user.id, stationId);
  }

  @Post('vehicles')
  @ApiOperation({ summary: 'Add a vehicle' })
  @ApiCreatedResponse({ type: VehicleDto })
  addVehicle(@CurrentUser() user: AuthUser, @Body() body: VehicleInputDto): Promise<Vehicle> {
    return this.vehicles.add(user.id, body);
  }

  @Patch('vehicles/:id')
  @ApiOperation({ summary: 'Update a vehicle' })
  @ApiOkResponse({ type: VehicleDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  updateVehicle(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVehicleDto,
  ): Promise<Vehicle> {
    return this.vehicles.update(user.id, id, body);
  }

  @Delete('vehicles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a vehicle' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  removeVehicle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.vehicles.remove(user.id, id);
  }
}
