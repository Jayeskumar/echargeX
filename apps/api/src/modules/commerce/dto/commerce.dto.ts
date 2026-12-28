import {
  BOOKING_STATUSES,
  COMMISSION_PLAN_IDS,
  LEDGER_KINDS,
  MAX_RESERVE_MINUTES,
  MAX_TOP_UP_MINOR,
  MIN_TOP_UP_MINOR,
  PARTNER_CATEGORIES,
  PARTNER_CATEGORY_META,
  PAYMENT_METHODS,
  PAYOUT_METHODS,
  PLAN_CHANGE_COOLDOWN_DAYS,
  SERVICE_REVIEW_COMMENT_MAX,
  SESSION_STATUSES,
  WALLET_TXN_TYPES,
  type BookingStatus,
  type ChangeCommissionPlanRequest,
  type ChargingSession,
  type CommissionPlan,
  type CommissionPlanId,
  type CostBreakdown,
  type CreateBookingRequest,
  type DailyMoney,
  type LedgerEntry,
  type LedgerKind,
  type PartnerCategory,
  type PartnerService,
  type PaymentMethod,
  type Payout,
  type PayoutAccount,
  type PayoutAccountInput,
  type PayoutMethod,
  type PlanChangeBlock,
  type PlatformRevenue,
  type ServiceBooking,
  type ServiceInput,
  type ServiceReview,
  type ServiceReviewInput,
  type ServiceSearchQuery,
  type SessionStatus,
  type StartSessionRequest,
  type TopUpRequest,
  type TopUpResult,
  type UpdateBookingStatusRequest,
  type UpdateVendorCommissionRequest,
  type VendorEarnings,
  type Wallet,
  type WalletTransaction,
  type WalletTxnType,
} from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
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
import { ApiErrorBodyDto } from '../../../common/dto/api-error.dto';
import { Trim } from '../../../common/dto/transformers';
import { PageQueryDto, PaginatedDto } from '../../../common/dto/pagination.dto';
import { GeoPointDto, RatingSummaryDto, TariffDto } from '../../stations/dto/common.dto';
import { CONNECTOR_TYPES, type ConnectorType } from '@echargex/shared';

const PHOTO_URI = /^(https?:\/\/|file:\/\/|content:\/\/|bundle:\/\/)\S+$/;
/** Charging is listed through stations, not services (PARTNER_CATEGORY_META[c].bookable). */
export const SERVICE_CATEGORIES = PARTNER_CATEGORIES.filter((c) => PARTNER_CATEGORY_META[c].bookable);
const money = (description: string) => ({ type: 'integer', description: `${description} (minor units)` }) as const;

// --- plans ------------------------------------------------------------------------------------

export class CommissionPlanDto implements CommissionPlan {
  @ApiProperty({ enum: COMMISSION_PLAN_IDS, enumName: 'CommissionPlanId' }) id!: CommissionPlanId;
  @ApiProperty({ example: 'Starter' }) name!: string;
  @ApiProperty({ example: 10 }) ratePct!: number;
  @ApiProperty(money('Fixed fee per transaction')) fixedFeeMinor!: number;
  @ApiProperty(money('Monthly subscription')) monthlyFeeMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [String] }) features!: string[];
}

// --- marketplace ------------------------------------------------------------------------------

export class PartnerServiceDto implements PartnerService {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty() vendorName!: string;
  @ApiProperty({ example: '#00B37E' }) vendorBrandColor!: string;
  @ApiProperty({ enum: PARTNER_CATEGORIES, enumName: 'PartnerCategory' }) category!: PartnerCategory;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty(money('GST-inclusive price')) priceMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiPropertyOptional() durationMinutes?: number;
  @ApiProperty({ example: 'Bengaluru' }) serviceArea!: string;
  @ApiPropertyOptional({ type: GeoPointDto }) location?: GeoPointDto;
  @ApiPropertyOptional({ description: 'Distance from the search point (km)' }) distanceKm?: number;
  @ApiPropertyOptional() photoUrl?: string;
  @ApiProperty({ type: RatingSummaryDto }) rating!: RatingSummaryDto;
  @ApiProperty() isPublished!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class PaginatedPartnerServiceDto extends PaginatedDto(PartnerServiceDto) {}

export class ServiceSearchQueryDto extends PageQueryDto implements ServiceSearchQuery {
  @ApiPropertyOptional({ enum: PARTNER_CATEGORIES, enumName: 'PartnerCategory' })
  @IsOptional()
  @IsIn(PARTNER_CATEGORIES)
  category?: PartnerCategory;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({
    minimum: 0.1,
    maximum: 200,
    description:
      'Only with lat/lng: keep services with a location within the radius. Without radiusKm, all services are returned sorted by distance (no location last).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1)
  @Max(200)
  radiusKm?: number;

  @ApiPropertyOptional({ description: 'Matches title, description, service area and partner name' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class ServiceInputDto implements ServiceInput {
  @ApiProperty({
    enum: SERVICE_CATEGORIES,
    description: 'Any bookable category (CHARGING_NETWORK is listed via stations)',
  })
  @IsIn(SERVICE_CATEGORIES, { message: 'category must be a bookable category (charging is listed through stations)' })
  category!: PartnerCategory;
  @ApiProperty({ example: 'Full EV health check' }) @Trim() @IsString() @Length(3, 80) title!: string;
  @ApiProperty() @Trim() @IsString() @Length(10, 1000) description!: string;
  @ApiProperty({
    ...money('GST-inclusive price, ₹1 – ₹1,00,000'),
    example: 1499_00,
    minimum: 100,
    maximum: 1_00_000_00,
  })
  @IsInt()
  @Min(100)
  @Max(1_00_000_00)
  priceMinor!: number;
  @ApiPropertyOptional({ example: 60, minimum: 5, maximum: 10_080 })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(10_080)
  durationMinutes?: number;
  @ApiProperty({ example: 'Bengaluru' }) @Trim() @IsString() @Length(2, 80) serviceArea!: string;
  @ApiPropertyOptional({ type: GeoPointDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GeoPointDto)
  location?: GeoPointDto;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Matches(PHOTO_URI, { message: 'photoUrl must be an https://, file://, content:// or bundle:// URI' })
  photoUrl?: string;
  @ApiProperty({ description: 'Publishing requires an APPROVED partner' }) @IsBoolean() isPublished!: boolean;
}

// --- wallet -----------------------------------------------------------------------------------

export class WalletDto implements Wallet {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty(money('Balance')) balanceMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty() rewardPoints!: number;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

export class WalletReferenceDto {
  @ApiProperty({ enum: ['SESSION', 'BOOKING', 'TOP_UP'] }) kind!: 'SESSION' | 'BOOKING' | 'TOP_UP';
  @ApiProperty({ format: 'uuid' }) id!: string;
}

export class WalletTransactionDto implements WalletTransaction {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: WALLET_TXN_TYPES, enumName: 'WalletTxnType' }) type!: WalletTxnType;
  @ApiProperty({ type: 'integer', description: 'Signed minor units (+credit / −debit)' }) amountMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty() description!: string;
  @ApiPropertyOptional({ type: WalletReferenceDto }) reference?: WalletReferenceDto;
  @ApiProperty(money('Balance after this transaction')) balanceAfterMinor!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class PaginatedWalletTransactionDto extends PaginatedDto(WalletTransactionDto) {}

export class TopUpDto implements TopUpRequest {
  @ApiProperty({ ...money('Amount'), minimum: MIN_TOP_UP_MINOR, maximum: MAX_TOP_UP_MINOR, example: 500_00 })
  @IsInt()
  @Min(MIN_TOP_UP_MINOR)
  @Max(MAX_TOP_UP_MINOR)
  amountMinor!: number;
  @ApiProperty({ enum: PAYMENT_METHODS, enumName: 'PaymentMethod' }) @IsIn(PAYMENT_METHODS) method!: PaymentMethod;
}

export class TopUpResultDto implements TopUpResult {
  @ApiProperty({ type: WalletDto }) wallet!: WalletDto;
  @ApiProperty({ type: WalletTransactionDto }) transaction!: WalletTransactionDto;
  @ApiProperty({ example: 'SIMULATED-UPI-1A2B3C4D5E6F' }) paymentReference!: string;
}

// --- sessions ---------------------------------------------------------------------------------

export class CostBreakdownDto implements CostBreakdown {
  @ApiProperty({ type: 'integer' }) energyMinor!: number;
  @ApiProperty({ type: 'integer' }) timeMinor!: number;
  @ApiProperty({ type: 'integer' }) sessionFeeMinor!: number;
  @ApiProperty({ type: 'integer' }) idleMinor!: number;
  @ApiProperty({ type: 'integer' }) reservationFeeMinor!: number;
  @ApiProperty({ type: 'integer', description: 'GST included in the total' }) taxMinor!: number;
  @ApiProperty({ type: 'integer' }) totalMinor!: number;
}

export class ChargingSessionDto implements ChargingSession {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ format: 'uuid' }) stationId!: string;
  @ApiProperty() stationName!: string;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty() vendorName!: string;
  @ApiProperty({ format: 'uuid' }) connectorId!: string;
  @ApiProperty({ enum: CONNECTOR_TYPES, enumName: 'ConnectorType' }) connectorType!: ConnectorType;
  @ApiProperty() evseId!: string;
  @ApiProperty() maxPowerKw!: number;
  @ApiProperty({ enum: SESSION_STATUSES, enumName: 'SessionStatus' }) status!: SessionStatus;
  @ApiProperty() reservedMinutes!: number;
  @ApiPropertyOptional({ format: 'date-time' }) reservedUntil?: string;
  @ApiPropertyOptional({ format: 'date-time' }) startedAt?: string;
  @ApiPropertyOptional({ format: 'date-time' }) endedAt?: string;
  @ApiProperty({ description: 'Live while CHARGING, final once COMPLETED' }) energyKwh!: number;
  @ApiProperty() durationMinutes!: number;
  @ApiPropertyOptional() socGainedPct?: number;
  @ApiProperty({ type: TariffDto }) tariff!: TariffDto;
  @ApiProperty({ type: CostBreakdownDto }) cost!: CostBreakdownDto;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty({ enum: ['UNPAID', 'PAID', 'REFUNDED'] }) paymentStatus!: 'UNPAID' | 'PAID' | 'REFUNDED';
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class PaginatedChargingSessionDto extends PaginatedDto(ChargingSessionDto) {}

export class StartSessionDto implements StartSessionRequest {
  @ApiProperty({ format: 'uuid' }) @IsUUID() connectorId!: string;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: MAX_RESERVE_MINUTES,
    default: 0,
    description: '0 = start charging now; 1..30 = hold the connector first (fee per reserved minute)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_RESERVE_MINUTES)
  reserveMinutes?: number;
}

// --- service reviews --------------------------------------------------------------------------

export class ServiceReviewDto implements ServiceReview {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) serviceId!: string;
  @ApiProperty({ format: 'uuid' }) bookingId!: string;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ example: 'Aarav S.', description: 'Public display name: first name and last initial' })
  authorName!: string;
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 5 }) rating!: number;
  @ApiPropertyOptional({ maxLength: SERVICE_REVIEW_COMMENT_MAX }) comment?: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
export class PaginatedServiceReviewDto extends PaginatedDto(ServiceReviewDto) {}

export class ServiceReviewInputDto implements ServiceReviewInput {
  @ApiProperty({ type: 'integer', minimum: 1, maximum: 5, description: 'Whole stars' })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;
  @ApiPropertyOptional({
    maxLength: SERVICE_REVIEW_COMMENT_MAX,
    description: 'Trimmed; an empty comment is treated as absent',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(SERVICE_REVIEW_COMMENT_MAX)
  comment?: string;
}

/** `GET /services/:id/reviews` paging: pageSize 1–50 (default 20). */
export class ServiceReviewsQueryDto {
  @ApiPropertyOptional({ description: '1-based page number', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}

// --- bookings ---------------------------------------------------------------------------------

export class ServiceBookingDto implements ServiceBooking {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) serviceId!: string;
  @ApiProperty() serviceTitle!: string;
  @ApiProperty({ enum: PARTNER_CATEGORIES, enumName: 'PartnerCategory' }) category!: PartnerCategory;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty() vendorName!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty() userName!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional() notes?: string;
  @ApiProperty({ enum: BOOKING_STATUSES, enumName: 'BookingStatus' }) status!: BookingStatus;
  @ApiProperty({ type: 'integer' }) amountMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty({ enum: ['PAID', 'REFUNDED'] }) paymentStatus!: 'PAID' | 'REFUNDED';
  @ApiPropertyOptional({ format: 'date-time', description: 'When the partner started the job (→ IN_PROGRESS)' })
  startedAt?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'When the booking reached COMPLETED' })
  completedAt?: string;
  @ApiPropertyOptional({ format: 'date-time', description: 'When the booking was cancelled' })
  cancelledAt?: string;
  @ApiPropertyOptional({ enum: ['DRIVER', 'PARTNER'], description: 'Who cancelled the booking' })
  cancelledBy?: 'DRIVER' | 'PARTNER';
  @ApiPropertyOptional({ type: 'integer', description: "Amount returned to the driver's wallet (minor units)" })
  refundedMinor?: number;
  @ApiPropertyOptional({ type: ServiceReviewDto, description: "The driver's rating, once given" })
  review?: ServiceReviewDto;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class PaginatedServiceBookingDto extends PaginatedDto(ServiceBookingDto) {}

export class CreateBookingDto implements CreateBookingRequest {
  @ApiProperty({ format: 'uuid' }) @IsUUID() serviceId!: string;
  @ApiProperty({ format: 'date-time', description: 'At least 30 minutes and at most 90 days ahead' })
  @IsISO8601({ strict: true })
  scheduledAt!: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) notes?: string;
}

const PARTNER_BOOKING_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export class UpdateBookingStatusDto implements UpdateBookingStatusRequest {
  @ApiProperty({ enum: PARTNER_BOOKING_STATUSES, description: 'CANCELLED by the partner always refunds the driver' })
  @IsIn(PARTNER_BOOKING_STATUSES)
  status!: (typeof PARTNER_BOOKING_STATUSES)[number];
}

export class VendorBookingsQueryDto {
  @ApiPropertyOptional({ enum: BOOKING_STATUSES, enumName: 'BookingStatus' })
  @IsOptional()
  @IsIn(BOOKING_STATUSES)
  status?: BookingStatus;
}

// --- earnings / payouts / revenue -------------------------------------------------------------

export class DaysQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class DailyMoneyDto implements DailyMoney {
  @ApiProperty({ example: '2026-12-25' }) date!: string;
  @ApiProperty({ type: 'integer' }) grossMinor!: number;
  @ApiProperty({ type: 'integer' }) commissionMinor!: number;
}

export class LedgerEntryDto implements LedgerEntry {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ enum: LEDGER_KINDS, enumName: 'LedgerKind' }) kind!: LedgerKind;
  @ApiProperty({ format: 'uuid' }) referenceId!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: 'integer', description: 'Negative for refunds' }) grossMinor!: number;
  @ApiProperty({ type: 'integer' }) commissionMinor!: number;
  @ApiProperty({ type: 'integer' }) taxOnCommissionMinor!: number;
  @ApiProperty({ type: 'integer' }) netMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty({ format: 'date-time' }) occurredAt!: string;
}

export class VendorEarningsDto implements VendorEarnings {
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty({ type: CommissionPlanDto }) plan!: CommissionPlanDto;
  @ApiProperty() effectiveRatePct!: number;
  @ApiProperty() periodDays!: number;
  @ApiProperty({ type: 'integer' }) grossMinor!: number;
  @ApiProperty({ type: 'integer' }) commissionMinor!: number;
  @ApiProperty({ type: 'integer' }) taxOnCommissionMinor!: number;
  @ApiProperty({ type: 'integer' }) netMinor!: number;
  @ApiProperty({ type: 'integer', description: 'All-time net earnings not yet paid out' }) pendingPayoutMinor!: number;
  @ApiProperty({ type: 'integer', description: 'All-time PAID payouts' }) paidOutMinor!: number;
  @ApiProperty({ description: 'Paid transactions in the period (refunds excluded)' }) transactions!: number;
  @ApiProperty({ format: 'date-time' }) nextPayoutDate!: string;
  @ApiProperty({ type: [DailyMoneyDto] }) daily!: DailyMoneyDto[];
  @ApiProperty({ type: [LedgerEntryDto] }) recent!: LedgerEntryDto[];
}

export class PayoutDto implements Payout {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ type: 'integer' }) amountMinor!: number;
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty({ enum: ['SCHEDULED', 'PAID', 'FAILED'] }) status!: 'SCHEDULED' | 'PAID' | 'FAILED';
  @ApiProperty({ format: 'date-time' }) periodFrom!: string;
  @ApiProperty({ format: 'date-time' }) periodTo!: string;
  @ApiPropertyOptional({ format: 'date-time' }) paidAt?: string;
  @ApiPropertyOptional() reference?: string;
}

export class TopPartnerDto {
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: PARTNER_CATEGORIES, enumName: 'PartnerCategory' }) category!: PartnerCategory;
  @ApiProperty({ type: 'integer' }) gmvMinor!: number;
  @ApiProperty({ type: 'integer' }) commissionMinor!: number;
}

export class PlatformRevenueDto implements PlatformRevenue {
  @ApiProperty({ example: 'INR' }) currency!: string;
  @ApiProperty() periodDays!: number;
  @ApiProperty({ type: 'integer', description: 'Everything drivers paid in the app (net of refunds)' })
  gmvMinor!: number;
  @ApiProperty({ type: 'integer' }) commissionMinor!: number;
  @ApiProperty({ type: 'integer' }) taxOnCommissionMinor!: number;
  @ApiProperty({ type: 'integer', description: 'Plan subscriptions of APPROVED partners, pro-rated to the period' })
  subscriptionMinor!: number;
  @ApiProperty({ type: 'integer', description: 'All-time partner net not yet paid out' }) payoutsDueMinor!: number;
  @ApiProperty() transactions!: number;
  @ApiProperty() takeRatePct!: number;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    description: 'APPROVED partners per category',
  })
  partnersByCategory!: Record<PartnerCategory, number>;
  @ApiProperty({ type: [DailyMoneyDto] }) daily!: DailyMoneyDto[];
  @ApiProperty({ type: [TopPartnerDto] }) topPartners!: TopPartnerDto[];
}

export class UpdateVendorCommissionDto implements UpdateVendorCommissionRequest {
  @ApiProperty({ enum: COMMISSION_PLAN_IDS, enumName: 'CommissionPlanId' })
  @IsIn(COMMISSION_PLAN_IDS)
  plan!: CommissionPlanId;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'Negotiated rate; null or omitted = plan rate',
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  rateOverridePct?: number | null;
}

// --- self-serve commission plan ----------------------------------------------------------------

export class ChangeCommissionPlanDto implements ChangeCommissionPlanRequest {
  @ApiProperty({ enum: COMMISSION_PLAN_IDS, enumName: 'CommissionPlanId' })
  @IsIn(COMMISSION_PLAN_IDS)
  plan!: CommissionPlanId;
}

const PLAN_CHANGE_BLOCKS: readonly PlanChangeBlock[] = ['NEGOTIATED_RATE', 'COOLDOWN', 'SAME_PLAN'];

/** 409 body of a blocked self-serve plan change (`canChangePlanSelfServe`). */
export class PlanChangeConflictDto extends ApiErrorBodyDto {
  @ApiProperty({
    enum: PLAN_CHANGE_BLOCKS,
    enumName: 'PlanChangeBlock',
    description: `SAME_PLAN · NEGOTIATED_RATE (talk to partner success) · COOLDOWN (one switch per ${PLAN_CHANGE_COOLDOWN_DAYS} days)`,
  })
  reason!: PlanChangeBlock;
  @ApiPropertyOptional({ format: 'date-time', description: 'COOLDOWN only: when the next switch is possible' })
  availableAt?: string;
}

// --- payout account ------------------------------------------------------------------------------

export class PayoutAccountDto implements PayoutAccount {
  @ApiProperty({ format: 'uuid' }) vendorId!: string;
  @ApiProperty({ enum: PAYOUT_METHODS, enumName: 'PayoutMethod' }) method!: PayoutMethod;
  @ApiProperty({ example: 'MotoMend Services Pvt Ltd' }) accountHolderName!: string;
  @ApiPropertyOptional({ example: '4321', description: 'BANK_ACCOUNT: last 4 digits only' }) bankAccountLast4?: string;
  @ApiPropertyOptional({ example: 'HDFC0001234' }) ifsc?: string;
  @ApiPropertyOptional({ example: 'HDFC Bank', description: 'Derived from the IFSC prefix, when known' })
  bankName?: string;
  @ApiPropertyOptional({ example: 'pr****@okhdfc', description: 'UPI: masked id' }) upiIdMasked?: string;
  @ApiProperty({
    enum: ['VERIFIED', 'PENDING_VERIFICATION'],
    description: 'VERIFIED instantly while PAYMENT_PROVIDER=simulated',
  })
  status!: 'VERIFIED' | 'PENDING_VERIFICATION';
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

/**
 * Only shapes are checked here; the rules (required fields per method, account number 9–18 digits, IFSC,
 * UPI id) are the shared `validatePayoutAccountInput`, applied by the service so device, demo backend and API agree.
 */
export class PayoutAccountInputDto implements PayoutAccountInput {
  @ApiProperty({ enum: PAYOUT_METHODS, enumName: 'PayoutMethod' }) @IsOptional() @IsString() method!: PayoutMethod;
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsOptional() @IsString() @MaxLength(200) accountHolderName!: string;
  @ApiPropertyOptional({
    example: '50100123454321',
    description: 'BANK_ACCOUNT only: 9–18 digits (spaces allowed). Never stored or returned.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  accountNumber?: string;
  @ApiPropertyOptional({ example: 'HDFC0001234', description: 'BANK_ACCOUNT only (case-insensitive)' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  ifsc?: string;
  @ApiPropertyOptional({ example: 'priya.k@okhdfc', description: 'UPI only. Never stored or returned.' })
  @IsOptional()
  @IsString()
  @MaxLength(330)
  upiId?: string;
}
