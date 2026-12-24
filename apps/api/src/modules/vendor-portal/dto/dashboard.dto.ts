import { type DailyMetric, type VendorDashboard } from '@echargex/shared';
import { ApiProperty } from '@nestjs/swagger';
import { RatingSummaryDto } from '../../stations/dto/common.dto';

export class DailyMetricDto implements DailyMetric {
  @ApiProperty({ example: '2026-12-21' }) date!: string;
  @ApiProperty({ example: 42 }) value!: number;
}

export class DashboardTotalsDto {
  @ApiProperty() stations!: number;
  @ApiProperty() publishedStations!: number;
  @ApiProperty() connectors!: number;
  @ApiProperty() available!: number;
  @ApiProperty({ description: 'OCCUPIED + RESERVED' }) occupied!: number;
  @ApiProperty() outOfService!: number;
}

export class VendorDashboardDto implements VendorDashboard {
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ type: DashboardTotalsDto }) totals!: DashboardTotalsDto;
  @ApiProperty({ type: RatingSummaryDto }) rating!: RatingSummaryDto;
  @ApiProperty({ minimum: 0, maximum: 100 }) utilizationPct!: number;
  @ApiProperty() openIssues!: number;
  @ApiProperty({ type: [DailyMetricDto] }) sessionsLast7Days!: DailyMetricDto[];
  @ApiProperty({ type: [DailyMetricDto] }) energyKwhLast7Days!: DailyMetricDto[];
  @ApiProperty({ type: [DailyMetricDto] }) revenueLast7Days!: DailyMetricDto[];
  @ApiProperty({ example: 'INR' }) currency!: string;
}
