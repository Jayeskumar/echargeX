import {
  CONNECTOR_TYPES,
  USER_ROLES,
  type ConnectorType,
  type UpdateProfileRequest,
  type User,
  type UserRole,
  type Vehicle,
  type VehicleInput,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../../common/dto/transformers';

export const PHONE = /^\+?[0-9 ()-]{6,20}$/;

export class VehicleDto implements Vehicle {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Tata' }) make!: string;
  @ApiProperty({ example: 'Nexon EV' }) model!: string;
  @ApiPropertyOptional({ example: 'Daily driver' }) nickname?: string;
  @ApiPropertyOptional({ example: 40.5 }) batteryKwh?: number;
  @ApiProperty({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType', isArray: true }) connectorTypes!: ConnectorType[];
  @ApiProperty() isPrimary!: boolean;
}

export class UserDto implements User {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'driver@echargex.demo' }) email!: string;
  @ApiProperty({ example: 'Aarav Sharma' }) name!: string;
  @ApiPropertyOptional({ example: '+91 90000 00001' }) phone?: string;
  @ApiProperty({ enum: USER_ROLES, enumName: 'UserRole' }) role!: UserRole;
  @ApiPropertyOptional({ format: 'uuid', description: 'Set for VENDOR_ADMIN' }) vendorId?: string;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiProperty({ type: [VehicleDto] }) vehicles!: VehicleDto[];
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class UpdateProfileDto implements UpdateProfileRequest {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @Length(2, 80) name?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @Matches(PHONE, { message: 'phone must be a valid phone number' })
  phone?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(2048)
  avatarUrl?: string;
}

export class VehicleInputDto implements VehicleInput {
  @ApiProperty({ example: 'Tata' }) @Trim() @IsString() @Length(1, 60) make!: string;
  @ApiProperty({ example: 'Nexon EV' }) @Trim() @IsString() @Length(1, 60) model!: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(60) nickname?: string;
  @ApiPropertyOptional({ minimum: 1, maximum: 300 }) @IsOptional() @IsNumber() @Min(1) @Max(300) batteryKwh?: number;
  @ApiProperty({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType', isArray: true })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(CONNECTOR_TYPES.length)
  @IsIn(CONNECTOR_TYPES, { each: true })
  connectorTypes!: ConnectorType[];
  @ApiProperty() @IsBoolean() isPrimary!: boolean;
}

export class UpdateVehicleDto extends PartialType(VehicleInputDto) {}
