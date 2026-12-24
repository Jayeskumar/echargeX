import {
  AMENITIES,
  CONNECTOR_TYPES,
  MAX_PAGE_SIZE,
  MAX_SEARCH_RADIUS_KM,
  STATION_SORTS,
  type Amenity,
  type ConnectorType,
  type StationSort,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ToArray, ToBoolean, Trim } from '../../../common/dto/transformers';

/** Flattened `StationSearchQuery` (center → lat/lng; arrays as CSV or repeated params). */
export class StationSearchQueryDto {
  @ApiProperty({ example: 12.9716 })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({ example: 77.5946 })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng!: number;

  @ApiPropertyOptional({ default: 25, minimum: 0.1, maximum: MAX_SEARCH_RADIUS_KM })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(MAX_SEARCH_RADIUS_KM)
  radiusKm?: number;

  @ApiPropertyOptional({
    description: 'Free-text match on station name, vendor name, city or locality',
    maxLength: 100,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  text?: string;

  @ApiPropertyOptional({ enum: CONNECTOR_TYPES, isArray: true, description: 'Comma-separated, e.g. CCS2,TYPE2' })
  @IsOptional()
  @ToArray()
  @IsArray()
  @IsIn(CONNECTOR_TYPES, { each: true })
  connectorTypes?: ConnectorType[];

  @ApiPropertyOptional({ example: 50, minimum: 0, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1000)
  minPowerKw?: number;

  @ApiPropertyOptional({ description: 'Only stations with at least one AVAILABLE matching connector' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  availableOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  openNow?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  twentyFourSevenOnly?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Comma-separated vendor UUIDs' })
  @IsOptional()
  @ToArray()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  vendorIds?: string[];

  @ApiPropertyOptional({ enum: AMENITIES, isArray: true, description: 'Comma-separated; station must offer all' })
  @IsOptional()
  @ToArray()
  @IsArray()
  @IsIn(AMENITIES, { each: true })
  amenities?: Amenity[];

  @ApiPropertyOptional({ minimum: 0, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  freeParkingOnly?: boolean;

  @ApiPropertyOptional({ enum: STATION_SORTS, default: 'DISTANCE' })
  @IsOptional()
  @IsIn(STATION_SORTS)
  sort?: StationSort;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: MAX_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}

/** Optional reference point used to compute `distanceKm` on single-station / list endpoints. */
export class ReferencePointQueryDto {
  @ApiPropertyOptional({ example: 12.9716 })
  @ValidateIf((o: ReferencePointQueryDto) => o.lat !== undefined || o.lng !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ example: 77.5946 })
  @ValidateIf((o: ReferencePointQueryDto) => o.lat !== undefined || o.lng !== undefined)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng?: number;
}
