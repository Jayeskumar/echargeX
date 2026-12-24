import {
  ACCESS_TYPES,
  AMENITIES,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  POWER_TYPES,
  STATION_AVAILABILITY,
  type AccessType,
  type Amenity,
  type AvailabilitySummary,
  type Connector,
  type ConnectorStatus,
  type ConnectorType,
  type PowerType,
  type Station,
  type StationAvailability,
  type StationSearchResult,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginatedDto } from '../../../common/dto/pagination.dto';
import { GeoPointDto, OpeningHoursDto, PostalAddressDto, RatingSummaryDto, TariffDto } from './common.dto';

export class ConnectorDto implements Connector {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  stationId!: string;

  @ApiProperty({ example: 'IN*ECX*E1001*1', description: 'OCPI-style EVSE id, globally unique' })
  evseId!: string;

  @ApiProperty({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType' })
  type!: ConnectorType;

  @ApiProperty({ enum: POWER_TYPES, enumName: 'PowerType' })
  powerType!: PowerType;

  @ApiProperty({ example: 60 })
  maxPowerKw!: number;

  @ApiProperty({ enum: CONNECTOR_STATUSES, enumName: 'ConnectorStatus' })
  status!: ConnectorStatus;

  @ApiProperty({ type: TariffDto })
  tariff!: TariffDto;

  @ApiProperty({ format: 'date-time' })
  lastStatusAt!: string;
}

export class StationDto implements Station {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  vendorId!: string;

  @ApiProperty({ example: 'VoltGrid' })
  vendorName!: string;

  @ApiProperty({ example: 'VoltGrid Hub — Indiranagar' })
  name!: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiProperty({ type: PostalAddressDto })
  address!: PostalAddressDto;

  @ApiProperty({ type: GeoPointDto })
  location!: GeoPointDto;

  @ApiProperty({ type: OpeningHoursDto })
  openingHours!: OpeningHoursDto;

  @ApiProperty({ enum: AMENITIES, enumName: 'Amenity', isArray: true })
  amenities!: Amenity[];

  @ApiProperty({ enum: ACCESS_TYPES, enumName: 'AccessType' })
  accessType!: AccessType;

  @ApiProperty()
  parkingFee!: boolean;

  @ApiPropertyOptional()
  parkingNotes?: string;

  @ApiPropertyOptional()
  phone?: string;

  @ApiProperty({ type: [String], example: ['bundle://station-03'] })
  photos!: string[];

  @ApiProperty({ type: [ConnectorDto] })
  connectors!: ConnectorDto[];

  @ApiProperty({ type: RatingSummaryDto })
  rating!: RatingSummaryDto;

  @ApiProperty()
  isPublished!: boolean;

  @ApiProperty()
  isVerified!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class AvailabilitySummaryDto implements AvailabilitySummary {
  @ApiProperty() available!: number;
  @ApiProperty({ description: 'OCCUPIED + RESERVED' }) occupied!: number;
  @ApiProperty() outOfService!: number;
  @ApiProperty() total!: number;
  @ApiProperty({ enum: STATION_AVAILABILITY, enumName: 'StationAvailability' }) status!: StationAvailability;
}

export class StationSearchResultDto extends StationDto implements StationSearchResult {
  @ApiProperty({ example: 2.37, description: 'Great-circle distance from the query point (0 when no point given)' })
  distanceKm!: number;

  @ApiProperty({ type: AvailabilitySummaryDto })
  availability!: AvailabilitySummaryDto;

  @ApiProperty({ example: 120 })
  maxPowerKw!: number;

  @ApiProperty({ type: Number, nullable: true, example: 18.5 })
  minPricePerKwh!: number | null;

  @ApiProperty({ type: String, nullable: true, example: 'INR' })
  currency!: string | null;

  @ApiProperty({ description: "Evaluated in the station's local time zone" })
  isOpenNow!: boolean;
}

export class PaginatedStationSearchResultDto extends PaginatedDto(StationSearchResultDto) {}
export class PaginatedStationDto extends PaginatedDto(StationDto) {}
