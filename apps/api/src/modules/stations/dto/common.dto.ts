import {
  type GeoPoint,
  type OpeningHours,
  type OpeningPeriod,
  type PostalAddress,
  type RatingSummary,
  type Tariff,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO31661Alpha2,
  IsISO4217CurrencyCode,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../../common/dto/transformers';

export const HHMM = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

export class GeoPointDto implements GeoPoint {
  @ApiProperty({ example: 12.9716, minimum: -90, maximum: 90 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat!: number;

  @ApiProperty({ example: 77.5946, minimum: -180, maximum: 180 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng!: number;
}

export class PostalAddressDto implements PostalAddress {
  @ApiProperty({ example: '12, MG Road' })
  @Trim()
  @IsString()
  @Length(1, 200)
  line1!: string;

  @ApiPropertyOptional({ example: 'Near Trinity Metro' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  line2?: string;

  @ApiProperty({ example: 'Bengaluru' })
  @Trim()
  @IsString()
  @Length(1, 100)
  city!: string;

  @ApiProperty({ example: 'Karnataka' })
  @Trim()
  @IsString()
  @Length(1, 100)
  state!: string;

  @ApiProperty({ example: '560001' })
  @Trim()
  @IsString()
  @Length(3, 12)
  postalCode!: string;

  @ApiProperty({ example: 'IN', description: 'ISO 3166-1 alpha-2' })
  @IsISO31661Alpha2()
  country!: string;
}

export class TariffDto implements Tariff {
  @ApiProperty({ example: 'INR', description: 'ISO 4217' })
  @IsISO4217CurrencyCode()
  currency!: string;

  @ApiProperty({ example: 18.5, minimum: 0 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(10_000)
  pricePerKwh!: number;

  @ApiPropertyOptional({ example: 0.5 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(10_000)
  pricePerMinute?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(100_000)
  sessionFee?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(10_000)
  idleFeePerMinute?: number;
}

export class OpeningPeriodDto implements OpeningPeriod {
  @ApiProperty({ enum: [0, 1, 2, 3, 4, 5, 6], description: '0 = Sunday … 6 = Saturday' })
  @IsIn([0, 1, 2, 3, 4, 5, 6])
  weekday!: 0 | 1 | 2 | 3 | 4 | 5 | 6;

  @ApiProperty({ example: '08:00', pattern: HHMM.source })
  @Matches(HHMM, { message: 'open must be HH:mm (24h)' })
  open!: string;

  @ApiProperty({
    example: '22:00',
    pattern: HHMM.source,
    description: 'May be "24:00"; a close before open spans midnight',
  })
  @Matches(HHMM, { message: 'close must be HH:mm (24h)' })
  close!: string;
}

export class OpeningHoursDto implements OpeningHours {
  @ApiProperty({ example: false })
  @IsBoolean()
  twentyFourSeven!: boolean;

  @ApiPropertyOptional({ type: [OpeningPeriodDto], description: 'Required when twentyFourSeven is false' })
  @ValidateIf((o: OpeningHoursDto) => !o.twentyFourSeven || (Array.isArray(o.periods) && o.periods.length > 0))
  @IsArray()
  @ArrayMinSize(1, { message: 'periods must contain at least one period when twentyFourSeven is false' })
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => OpeningPeriodDto)
  periods?: OpeningPeriodDto[];
}

export class RatingSummaryDto implements RatingSummary {
  @ApiProperty({ example: 4.3, minimum: 0, maximum: 5 })
  average!: number;

  @ApiProperty({ example: 128 })
  count!: number;
}
