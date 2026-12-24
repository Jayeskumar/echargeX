import {
  CONNECTOR_TYPES,
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  type ConnectorType,
  type CreateIssueRequest,
  type CreateReviewRequest,
  type IssueCategory,
  type IssueReport,
  type IssueStatus,
  type Review,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { Trim } from '../../../common/dto/transformers';
import { PaginatedDto } from '../../../common/dto/pagination.dto';

export class VendorReplyDto {
  @ApiProperty() message!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ReviewDto implements Review {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) stationId!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ example: 'Aarav S.' }) userName!: string;
  @ApiProperty({ enum: [1, 2, 3, 4, 5] }) rating!: 1 | 2 | 3 | 4 | 5;
  @ApiPropertyOptional() comment?: string;
  @ApiPropertyOptional({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType' }) connectorType?: ConnectorType;
  @ApiPropertyOptional() chargedSuccessfully?: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiPropertyOptional({ type: VendorReplyDto }) vendorReply?: VendorReplyDto;
}

export class PaginatedReviewDto extends PaginatedDto(ReviewDto) {}

export class CreateReviewDto implements CreateReviewRequest {
  @ApiProperty({ enum: [1, 2, 3, 4, 5] }) @IsInt() @IsIn([1, 2, 3, 4, 5]) rating!: 1 | 2 | 3 | 4 | 5;
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @Trim() @IsString() @MaxLength(1000) comment?: string;
  @ApiPropertyOptional({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType' })
  @IsOptional()
  @IsIn(CONNECTOR_TYPES)
  connectorType?: ConnectorType;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() chargedSuccessfully?: boolean;
}

export class ReplyReviewDto {
  @ApiProperty({ maxLength: 1000 }) @Trim() @IsString() @Length(1, 1000) message!: string;
}

export class IssueReportDto implements IssueReport {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) stationId!: string;
  @ApiPropertyOptional({ format: 'uuid' }) connectorId?: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ enum: ISSUE_CATEGORIES, enumName: 'IssueCategory' }) category!: IssueCategory;
  @ApiPropertyOptional() description?: string;
  @ApiProperty({ enum: ISSUE_STATUSES, enumName: 'IssueStatus' }) status!: IssueStatus;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CreateIssueDto implements CreateIssueRequest {
  @ApiProperty({ enum: ISSUE_CATEGORIES, enumName: 'IssueCategory' }) @IsIn(ISSUE_CATEGORIES) category!: IssueCategory;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() connectorId?: string;
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @Trim() @IsString() @MaxLength(1000) description?: string;
}

export class UpdateIssueStatusDto {
  @ApiProperty({ enum: ISSUE_STATUSES, enumName: 'IssueStatus' }) @IsIn(ISSUE_STATUSES) status!: IssueStatus;
}

export class IssueStatusQueryDto {
  @ApiPropertyOptional({ enum: ISSUE_STATUSES, enumName: 'IssueStatus' })
  @IsOptional()
  @IsIn(ISSUE_STATUSES)
  status?: IssueStatus;
}
