import { VENDOR_STATUSES, type UpdateVendorRequestShape, type Vendor, type VendorStatus } from './vendor.types';
import { COMMISSION_PLAN_IDS, PARTNER_CATEGORIES, type CommissionPlanId, type PartnerCategory } from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUrl, Length, Matches, MaxLength, ValidateNested } from 'class-validator';
import { NormalizeEmail, Trim } from '../../../common/dto/transformers';
import { PostalAddressDto, RatingSummaryDto } from '../../stations/dto/common.dto';

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
export const PHONE = /^\+?[0-9 ()-]{6,20}$/;
/** GSTIN (India) or a generic VAT/tax id. */
export const TAX_ID = /^[A-Z0-9-]{5,20}$/;

export class VendorDto implements Vendor {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'VoltGrid' }) name!: string;
  @ApiProperty({ example: 'VoltGrid Energy Pvt Ltd' }) legalName!: string;
  @ApiProperty({ example: '29ABCDE1234F1Z5' }) taxId!: string;
  @ApiPropertyOptional({ example: 'https://voltgrid.example' }) website?: string;
  @ApiProperty({ example: 'support@voltgrid.example' }) supportEmail!: string;
  @ApiProperty({ example: '+91 80 4000 1234' }) supportPhone!: string;
  @ApiProperty({ example: '#00B37E' }) brandColor!: string;
  @ApiPropertyOptional() logoUrl?: string;
  @ApiProperty({ type: PostalAddressDto }) address!: PostalAddressDto;
  @ApiProperty({ enum: VENDOR_STATUSES, enumName: 'VendorStatus' }) status!: VendorStatus;
  @ApiPropertyOptional() statusReason?: string;
  @ApiPropertyOptional({ example: 'IN*VGD' }) ocpiPartyId?: string;
  @ApiProperty({ description: 'Published stations (public views) or all stations (owner/admin views)' })
  stationCount!: number;
  @ApiProperty({ type: RatingSummaryDto }) rating!: RatingSummaryDto;
  @ApiPropertyOptional({ enum: PARTNER_CATEGORIES, enumName: 'PartnerCategory', isArray: true })
  categories?: PartnerCategory[];
  @ApiPropertyOptional({ enum: COMMISSION_PLAN_IDS, enumName: 'CommissionPlanId' }) commissionPlan?: CommissionPlanId;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Negotiated commission % (null = plan rate)' })
  commissionRateOverridePct?: number | null;
  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Last self-serve plan change (owner/admin views; drives the 30-day cooldown)',
  })
  commissionPlanChangedAt?: string;
  @ApiPropertyOptional({ description: 'Partner services (when known)' }) serviceCount?: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

/** PATCH /vendor/me — every field optional. Editing a REJECTED vendor re-submits it (→ PENDING). */
export class UpdateVendorDto implements UpdateVendorRequestShape {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @Length(2, 80) name?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @Length(2, 160) legalName?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @Matches(TAX_ID, { message: 'taxId must be 5–20 upper-case letters/digits' })
  taxId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(300)
  website?: string;
  @ApiPropertyOptional() @IsOptional() @NormalizeEmail() @IsEmail() @MaxLength(254) supportEmail?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @Matches(PHONE, { message: 'supportPhone must be a valid phone number' })
  supportPhone?: string;
  @ApiPropertyOptional({ example: '#00B37E' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'brandColor must be a #RRGGBB hex colour' })
  brandColor?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  logoUrl?: string;
  @ApiPropertyOptional({ type: PostalAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PostalAddressDto)
  address?: PostalAddressDto;
}
