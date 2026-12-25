import {
  COMMISSION_PLAN_IDS,
  PARTNER_CATEGORIES,
  type CommissionPlanId,
  type PartnerCategory,
  type AuthSession,
  type AuthTokens,
  type LoginRequest,
  type RegisterDriverRequest,
  type RegisterVendorRequest,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { NormalizeEmail, Trim } from '../../../common/dto/transformers';
import { IsPassword } from '../../../common/dto/validators';
import { PostalAddressDto } from '../../stations/dto/common.dto';
import { UserDto } from '../../users/dto/user.dto';
import { HEX_COLOR, PHONE, TAX_ID, VendorDto } from '../../vendors/dto/vendor.dto';

export class RegisterDriverDto implements RegisterDriverRequest {
  @ApiProperty({ example: 'Aarav Sharma' }) @Trim() @IsString() @Length(2, 80) name!: string;
  @ApiProperty({ example: 'aarav@example.com' }) @NormalizeEmail() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ example: 'Charge@2026', description: '8–128 chars, at least one letter and one digit' })
  @IsPassword()
  password!: string;
  @ApiPropertyOptional({ example: '+91 90000 00001' })
  @IsOptional()
  @Trim()
  @Matches(PHONE, { message: 'phone must be a valid phone number' })
  phone?: string;
}

export class CompanyDto {
  @ApiProperty({ example: 'VoltGrid' }) @Trim() @IsString() @Length(2, 80) name!: string;
  @ApiProperty({ example: 'VoltGrid Energy Pvt Ltd' }) @Trim() @IsString() @Length(2, 160) legalName!: string;
  @ApiProperty({ example: '29ABCDE1234F1Z5', description: 'GSTIN / VAT id' })
  @Trim()
  @Matches(TAX_ID, { message: 'taxId must be 5–20 upper-case letters/digits' })
  taxId!: string;
  @ApiPropertyOptional({ example: 'https://voltgrid.example' })
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(300)
  website?: string;
  @ApiProperty({ example: 'support@voltgrid.example' })
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(254)
  supportEmail!: string;
  @ApiProperty({ example: '+91 80 4000 1234' })
  @Trim()
  @Matches(PHONE, { message: 'supportPhone must be a valid phone number' })
  supportPhone!: string;
  @ApiPropertyOptional({ example: '#00B37E' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: 'brandColor must be a #RRGGBB hex colour' })
  brandColor?: string;
  @ApiProperty({ type: PostalAddressDto }) @ValidateNested() @Type(() => PostalAddressDto) address!: PostalAddressDto;
  @ApiPropertyOptional({
    enum: PARTNER_CATEGORIES,
    enumName: 'PartnerCategory',
    isArray: true,
    description: "What the brand offers (default ['CHARGING_NETWORK'])",
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PARTNER_CATEGORIES.length)
  @ArrayUnique()
  @IsIn(PARTNER_CATEGORIES, { each: true })
  categories?: PartnerCategory[];
}

export class RegisterVendorDto implements RegisterVendorRequest {
  @ApiProperty({ type: RegisterDriverDto }) @ValidateNested() @Type(() => RegisterDriverDto) admin!: RegisterDriverDto;
  @ApiProperty({ type: CompanyDto }) @ValidateNested() @Type(() => CompanyDto) company!: CompanyDto;
  @ApiPropertyOptional({ enum: COMMISSION_PLAN_IDS, enumName: 'CommissionPlanId', default: 'STARTER' })
  @IsOptional()
  @IsIn(COMMISSION_PLAN_IDS)
  commissionPlan?: CommissionPlanId;
  @ApiProperty({ example: '2026-12-01', description: 'Must equal the current TERMS_VERSION' })
  @IsString()
  @Length(1, 32)
  acceptedTermsVersion!: string;
}

export class LoginDto implements LoginRequest {
  @ApiProperty({ example: 'driver@echargex.demo' }) @NormalizeEmail() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ example: 'Demo@1234' }) @IsString() @Length(1, 128) password!: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @Length(20, 512) refreshToken!: string;
}

export class LogoutDto {
  @ApiPropertyOptional({ description: 'Refresh token to revoke (its whole session family)' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  refreshToken?: string;
}

export class PasswordResetRequestDto {
  @ApiProperty() @NormalizeEmail() @IsEmail() @MaxLength(254) email!: string;
}

export class PasswordResetConfirmDto {
  @ApiProperty() @IsString() @Length(20, 256) token!: string;
  @ApiProperty() @IsPassword() newPassword!: string;
}

export class AuthTokensDto implements AuthTokens {
  @ApiProperty({ description: 'JWT (HS256) bearer token' }) accessToken!: string;
  @ApiProperty({ description: 'Opaque, single-use, rotating refresh token' }) refreshToken!: string;
  @ApiProperty({ example: 900, description: 'Access token lifetime (s)' }) expiresIn!: number;
}

export class AuthSessionDto implements AuthSession {
  @ApiProperty({ type: UserDto }) user!: UserDto;
  @ApiProperty({ type: AuthTokensDto }) tokens!: AuthTokensDto;
}

export class VendorAuthSessionDto extends AuthSessionDto {
  @ApiProperty({ type: VendorDto }) vendor!: VendorDto;
}
