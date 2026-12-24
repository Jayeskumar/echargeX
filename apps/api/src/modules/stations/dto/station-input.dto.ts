import {
  ACCESS_TYPES,
  AMENITIES,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  POWER_TYPES,
  type AccessType,
  type Amenity,
  type ConnectorInput,
  type ConnectorStatus,
  type ConnectorType,
  type PowerType,
  type StationInput,
  type UpdateConnectorStatusRequest,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../../common/dto/transformers';
import { GeoPointDto, OpeningHoursDto, PostalAddressDto, TariffDto } from './common.dto';

/** OCPI EVSE id: country*party*identifier — letters, digits and `*`, `-`, `_`, `.` */
export const EVSE_ID_PATTERN = /^[A-Za-z0-9*._-]{3,48}$/;
const PHOTO_PATTERN = /^(https?:\/\/|file:\/\/|content:\/\/|bundle:\/\/)\S+$/;
const PHONE_PATTERN = /^\+?[0-9 ()-]{6,20}$/;

export class ConnectorInputDto implements ConnectorInput {
  @ApiPropertyOptional({ format: 'uuid', description: 'Present when updating an existing connector' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({ example: 'IN*VGD*E1001*1', description: 'Generated when omitted' })
  @IsOptional()
  @Matches(EVSE_ID_PATTERN, { message: 'evseId may only contain letters, digits and * . _ - (3–48 chars)' })
  evseId?: string;

  @ApiProperty({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType' })
  @IsIn(CONNECTOR_TYPES)
  type!: ConnectorType;

  @ApiProperty({ enum: POWER_TYPES, enumName: 'PowerType' })
  @IsIn(POWER_TYPES)
  powerType!: PowerType;

  @ApiProperty({ example: 60, minimum: 0.5, maximum: 1000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.5)
  @Max(1000)
  maxPowerKw!: number;

  @ApiProperty({ type: TariffDto })
  @ValidateNested()
  @Type(() => TariffDto)
  tariff!: TariffDto;

  @ApiPropertyOptional({
    enum: CONNECTOR_STATUSES,
    enumName: 'ConnectorStatus',
    default: 'AVAILABLE',
    description: 'Initial status for NEW connectors only; ignored for existing connectors (use the status endpoints)',
  })
  @IsOptional()
  @IsIn(CONNECTOR_STATUSES)
  status?: ConnectorStatus;
}

export class StationInputDto implements StationInput {
  @ApiProperty({ example: 'VoltGrid Hub — Indiranagar' })
  @Trim()
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ type: PostalAddressDto })
  @ValidateNested()
  @Type(() => PostalAddressDto)
  address!: PostalAddressDto;

  @ApiProperty({ type: GeoPointDto })
  @ValidateNested()
  @Type(() => GeoPointDto)
  location!: GeoPointDto;

  @ApiProperty({ type: OpeningHoursDto })
  @ValidateNested()
  @Type(() => OpeningHoursDto)
  openingHours!: OpeningHoursDto;

  @ApiProperty({ enum: AMENITIES, enumName: 'Amenity', isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(AMENITIES, { each: true })
  amenities!: Amenity[];

  @ApiProperty({ enum: ACCESS_TYPES, enumName: 'AccessType' })
  @IsIn(ACCESS_TYPES)
  accessType!: AccessType;

  @ApiProperty()
  @IsBoolean()
  parkingFee!: boolean;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  parkingNotes?: string;

  @ApiPropertyOptional({ example: '+91 80 4000 1234' })
  @IsOptional()
  @Trim()
  @Matches(PHONE_PATTERN, { message: 'phone must be a valid phone number' })
  phone?: string;

  @ApiProperty({
    type: [String],
    maxItems: 12,
    description: 'https://, file://, content:// or bundle://station-NN references',
  })
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  @Matches(PHOTO_PATTERN, {
    each: true,
    message: 'each photo must be an https://, file://, content:// or bundle:// URI',
  })
  photos!: string[];

  @ApiProperty({ type: [ConnectorInputDto], minItems: 1, maxItems: 64 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(64)
  @ValidateNested({ each: true })
  @Type(() => ConnectorInputDto)
  connectors!: ConnectorInputDto[];

  @ApiProperty()
  @IsBoolean()
  isPublished!: boolean;
}

export class UpdateConnectorStatusDto implements UpdateConnectorStatusRequest {
  @ApiProperty({ enum: CONNECTOR_STATUSES, enumName: 'ConnectorStatus' })
  @IsIn(CONNECTOR_STATUSES)
  status!: ConnectorStatus;
}

/** Integration variant: optional source timestamp enables out-of-order protection (OCPI `last_updated`). */
export class IntegrationConnectorStatusDto extends UpdateConnectorStatusDto {
  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-12-21T10:15:00Z',
    description:
      'When the status was observed at the charger (OCPI `last_updated`). Updates older than the stored status are ignored. Future values are clamped to the server clock.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  observedAt?: string;

  @ApiPropertyOptional({ format: 'date-time', deprecated: true, description: 'Alias of `observedAt`.' })
  @IsOptional()
  @IsISO8601({ strict: true })
  timestamp?: string;
}

/** Source observation time of an integration status update (`observedAt`, falling back to the `timestamp` alias). */
export const observedAtOf = (u: { observedAt?: string; timestamp?: string }): string | undefined =>
  u.observedAt ?? u.timestamp;

export class BatchConnectorStatusItemDto extends IntegrationConnectorStatusDto {
  @ApiProperty({ example: 'IN*VGD*E1001*1' })
  @Matches(EVSE_ID_PATTERN)
  evseId!: string;
}

export class BatchConnectorStatusDto {
  @ApiProperty({ type: [BatchConnectorStatusItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BatchConnectorStatusItemDto)
  updates!: BatchConnectorStatusItemDto[];
}

export class BatchConnectorStatusResultDto {
  @ApiProperty({ description: 'Number of connectors whose status changed or was refreshed' }) updated!: number;
  @ApiProperty({ description: 'Stale updates skipped (timestamp older than stored status)' }) ignored!: number;
  @ApiProperty({ type: [String], description: 'EVSE ids not owned by this vendor' }) notFound!: string[];
}
