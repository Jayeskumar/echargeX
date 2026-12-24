import { VENDOR_STATUSES, type VendorStatus } from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../../common/dto/transformers';
import { PageQueryDto, PaginatedDto } from '../../../common/dto/pagination.dto';

export class AdminVendorsQueryDto {
  @ApiPropertyOptional({ enum: VENDOR_STATUSES, enumName: 'VendorStatus' })
  @IsOptional()
  @IsIn(VENDOR_STATUSES)
  status?: VendorStatus;
}

export class UpdateVendorStatusDto {
  @ApiProperty({ enum: VENDOR_STATUSES, enumName: 'VendorStatus' }) @IsIn(VENDOR_STATUSES) status!: VendorStatus;
  @ApiPropertyOptional({ maxLength: 500, description: 'Shown to the vendor; recommended for REJECTED / SUSPENDED' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class VendorStatusCountsDto implements Record<VendorStatus, number> {
  @ApiProperty() PENDING!: number;
  @ApiProperty() APPROVED!: number;
  @ApiProperty() REJECTED!: number;
  @ApiProperty() SUSPENDED!: number;
}

/** Platform KPIs (matches the mobile `AdminStats` contract, plus additive fields). */
export class AdminStatsDto {
  @ApiProperty({ type: VendorStatusCountsDto }) vendors!: Record<VendorStatus, number>;
  @ApiProperty() stations!: number;
  @ApiProperty() publishedStations!: number;
  @ApiProperty() connectors!: number;
  @ApiProperty() availableConnectors!: number;
  @ApiProperty() drivers!: number;
  @ApiProperty() vendorAdmins!: number;
  @ApiProperty() reviews!: number;
  @ApiProperty() openIssues!: number;
}

export class AuditLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'vendor' }) @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) entityId?: string;
}

export class AuditLogEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['USER', 'API_KEY', 'SYSTEM'] }) actorType!: string;
  @ApiPropertyOptional({ format: 'uuid' }) actorId?: string;
  @ApiProperty({ example: 'vendor.status_changed' }) action!: string;
  @ApiProperty({ example: 'vendor' }) entityType!: string;
  @ApiPropertyOptional() entityId?: string;
  @ApiProperty({ type: 'object', additionalProperties: true }) metadata!: Record<string, unknown>;
  @ApiPropertyOptional() ip?: string;
  @ApiPropertyOptional() requestId?: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class PaginatedAuditLogEntryDto extends PaginatedDto(AuditLogEntryDto) {}
