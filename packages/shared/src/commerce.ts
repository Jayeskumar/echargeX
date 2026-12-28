/**
 * eChargeX super-app commerce contract: partner categories, commission plans, wallet, charging
 * sessions, partner services & bookings, vendor earnings/payouts and platform revenue.
 *
 * MONEY: every amount in this file is an integer in MINOR units (paise for INR, cents for USD)
 * to avoid floating-point drift. `Tariff` prices in domain.ts stay in major units (as published by
 * the operator); convert with `toMinor` / `fromMinor`.
 *
 * BUSINESS MODEL: drivers pay inside the app (wallet). For every paid transaction the platform keeps
 * a commission defined by the partner's plan (`computeCommission`) plus GST on that commission;
 * the remainder is paid out to the partner weekly. Drivers never see the commission line.
 *
 * REST endpoints (base /v1) — implemented by apps/api and mirrored by the mobile mock/http clients:
 *   Public
 *     GET  /commission-plans                                    -> CommissionPlan[]
 *     GET  /services?category&lat&lng&radiusKm&q&page&pageSize  -> Paginated<PartnerService>
 *     GET  /services/:id                                        -> PartnerService
 *     GET  /services/:id/reviews?page&pageSize                  -> Paginated<ServiceReview> (newest first)
 *   Driver (any signed-in user)
 *     GET  /me/wallet                                           -> Wallet
 *     GET  /me/wallet/transactions?page&pageSize                -> Paginated<WalletTransaction>
 *     POST /me/wallet/top-up            TopUpRequest            -> TopUpResult
 *     POST /me/sessions                 StartSessionRequest     -> ChargingSession
 *     GET  /me/sessions?page&pageSize                           -> Paginated<ChargingSession>
 *     GET  /me/sessions/active                                  -> ChargingSession | null
 *     GET  /me/sessions/:id                                     -> ChargingSession (live values)
 *     POST /me/sessions/:id/start                               -> ChargingSession (RESERVED -> CHARGING)
 *     POST /me/sessions/:id/stop                                -> ChargingSession (-> COMPLETED, wallet debited)
 *     POST /me/sessions/:id/cancel                              -> ChargingSession (reservation fee kept)
 *     POST /me/bookings                 CreateBookingRequest    -> ServiceBooking (wallet debited)
 *     GET  /me/bookings?page&pageSize                           -> Paginated<ServiceBooking>
 *     GET  /me/bookings/:id                                     -> ServiceBooking (own bookings only; 404 otherwise)
 *     POST /me/bookings/:id/review      ServiceReviewInput      -> ServiceBooking (COMPLETED only, once; 409 otherwise)
 *     POST /me/bookings/:id/cancel                              -> ServiceBooking (refunded if > 2h before)
 *   Partner (VENDOR_ADMIN; services/bookings need APPROVED to publish)
 *     GET  /vendor/services                                     -> PartnerService[]
 *     POST /vendor/services              ServiceInput           -> PartnerService
 *     PUT  /vendor/services/:id          ServiceInput           -> PartnerService
 *     DELETE /vendor/services/:id                               -> 204
 *     GET  /vendor/bookings?status                              -> ServiceBooking[]
 *     POST /vendor/bookings/:id/status   UpdateBookingStatusRequest -> ServiceBooking
 *     GET  /vendor/earnings?days=30                             -> VendorEarnings
 *     GET  /vendor/payouts                                      -> Payout[]
 *     PUT  /vendor/commission-plan       ChangeCommissionPlanRequest -> Vendor (self-serve; see canChangePlanSelfServe)
 *     GET  /vendor/payout-account                               -> PayoutAccount | null (200 with JSON null when none)
 *     PUT  /vendor/payout-account        PayoutAccountInput     -> PayoutAccount (validated with validatePayoutAccountInput)
 *   Platform admin
 *     GET  /admin/revenue?days=30                               -> PlatformRevenue
 *     PUT  /admin/vendors/:id/commission UpdateVendorCommissionRequest -> Vendor
 */
import type { ConnectorType, CurrencyCode, GeoPoint, ISODateString, RatingSummary, Tariff, UUID } from './domain';

// ---------------------------------------------------------------------------
// Partner categories — every kind of EV brand can register in the single app
// ---------------------------------------------------------------------------

export const PARTNER_CATEGORIES = [
  'CHARGING_NETWORK',
  'BATTERY_SWAP',
  'EV_SERVICE',
  'HOME_CHARGER_INSTALL',
  'ROADSIDE_ASSISTANCE',
  'EV_RENTAL',
  'INSURANCE',
  'ACCESSORIES',
] as const;
export type PartnerCategory = (typeof PARTNER_CATEGORIES)[number];

export const PARTNER_CATEGORY_META: Record<PartnerCategory, { label: string; icon: string; description: string; bookable: boolean }> = {
  CHARGING_NETWORK: { label: 'Charging network', icon: 'ev-station', description: 'Public or semi-public charging stations', bookable: false },
  BATTERY_SWAP: { label: 'Battery swap', icon: 'battery-sync', description: 'Swap stations for 2/3-wheelers and fleets', bookable: true },
  EV_SERVICE: { label: 'EV service & repair', icon: 'car-wrench', description: 'Servicing, diagnostics and repairs', bookable: true },
  HOME_CHARGER_INSTALL: { label: 'Home charger install', icon: 'home-lightning-bolt', description: 'Wallbox supply and installation', bookable: true },
  ROADSIDE_ASSISTANCE: { label: 'Roadside assistance', icon: 'tow-truck', description: 'Mobile charging, towing and on-road help', bookable: true },
  EV_RENTAL: { label: 'EV rental', icon: 'car-key', description: 'Hourly and daily electric vehicle rental', bookable: true },
  INSURANCE: { label: 'EV insurance', icon: 'shield-car', description: 'Vehicle and battery insurance plans', bookable: true },
  ACCESSORIES: { label: 'Accessories', icon: 'cable-data', description: 'Cables, adapters and portable chargers', bookable: true },
};

// ---------------------------------------------------------------------------
// Commission plans (how eChargeX makes money)
// ---------------------------------------------------------------------------

export const COMMISSION_PLAN_IDS = ['STARTER', 'GROWTH', 'ENTERPRISE'] as const;
export type CommissionPlanId = (typeof COMMISSION_PLAN_IDS)[number];

export interface CommissionPlan {
  id: CommissionPlanId;
  name: string;
  /** Percentage of each transaction's gross amount kept by the platform. */
  ratePct: number;
  /** Fixed platform fee per paid transaction (minor units). */
  fixedFeeMinor: number;
  /** Monthly subscription (minor units); 0 = free plan. */
  monthlyFeeMinor: number;
  currency: CurrencyCode;
  description: string;
  features: string[];
}

export const DEFAULT_COMMISSION_PLANS: Record<CommissionPlanId, CommissionPlan> = {
  STARTER: {
    id: 'STARTER',
    name: 'Starter',
    ratePct: 10,
    fixedFeeMinor: 0,
    monthlyFeeMinor: 0,
    currency: 'INR',
    description: 'No monthly fee. Pay only when you earn.',
    features: ['Listing on map & marketplace', 'In-app payments', 'Weekly payouts'],
  },
  GROWTH: {
    id: 'GROWTH',
    name: 'Growth',
    ratePct: 7,
    fixedFeeMinor: 0,
    monthlyFeeMinor: 4_999_00,
    currency: 'INR',
    description: 'Lower commission for growing networks.',
    features: ['Everything in Starter', 'Featured placement', 'Live status API', 'Priority support'],
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Enterprise',
    ratePct: 5,
    fixedFeeMinor: 0,
    monthlyFeeMinor: 24_999_00,
    currency: 'INR',
    description: 'Lowest commission, custom terms and SLAs.',
    features: ['Everything in Growth', 'Negotiable rate', 'Dedicated manager', 'Daily payouts'],
  },
};

/** GST charged by the platform on its commission (India: 18%). */
export const COMMISSION_TAX_PCT = 18;
/** GST included in driver-facing charging/service prices (India: 18%). */
export const CONSUMER_TAX_PCT = 18;
/** Non-refundable reservation fee per reserved minute (minor units), credited to the partner. */
export const RESERVATION_FEE_PER_MINUTE_MINOR = 2_00;
export const MAX_RESERVE_MINUTES = 30;
/** Reward points earned per 100 (major units) spent; 1 point = 0.10 in wallet credit. */
export const REWARD_POINTS_PER_100 = 1;

export interface CommissionBreakdown {
  grossMinor: number;
  ratePct: number;
  commissionMinor: number;
  taxOnCommissionMinor: number;
  /** grossMinor - commissionMinor - taxOnCommissionMinor */
  netMinor: number;
}

/** Effective commission rate for a partner (override wins over plan rate). */
export function effectiveCommissionRate(plan: CommissionPlan, rateOverridePct?: number | null): number {
  return typeof rateOverridePct === 'number' && rateOverridePct >= 0 && rateOverridePct <= 100 ? rateOverridePct : plan.ratePct;
}

/** Platform commission on one transaction. All values are integer minor units. */
export function computeCommission(grossMinor: number, plan: CommissionPlan, rateOverridePct?: number | null): CommissionBreakdown {
  const gross = Math.max(0, Math.round(grossMinor));
  const ratePct = effectiveCommissionRate(plan, rateOverridePct);
  const commissionMinor = gross === 0 ? 0 : Math.min(gross, Math.round((gross * ratePct) / 100) + plan.fixedFeeMinor);
  const taxOnCommissionMinor = Math.round((commissionMinor * COMMISSION_TAX_PCT) / 100);
  return { grossMinor: gross, ratePct, commissionMinor, taxOnCommissionMinor, netMinor: Math.max(0, gross - commissionMinor - taxOnCommissionMinor) };
}

export const toMinor = (major: number): number => Math.round(major * 100);
export const fromMinor = (minor: number): number => minor / 100;

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------

export const WALLET_TXN_TYPES = ['TOP_UP', 'CHARGING_PAYMENT', 'RESERVATION_FEE', 'SERVICE_PAYMENT', 'REFUND', 'REWARD'] as const;
export type WalletTxnType = (typeof WALLET_TXN_TYPES)[number];

export const PAYMENT_METHODS = ['UPI', 'CARD', 'NETBANKING'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface Wallet {
  userId: UUID;
  balanceMinor: number;
  currency: CurrencyCode;
  rewardPoints: number;
  updatedAt: ISODateString;
}

export interface WalletTransaction {
  id: UUID;
  type: WalletTxnType;
  /** Signed: positive = credit to the wallet, negative = debit. */
  amountMinor: number;
  currency: CurrencyCode;
  description: string;
  reference?: { kind: 'SESSION' | 'BOOKING' | 'TOP_UP'; id: UUID };
  balanceAfterMinor: number;
  createdAt: ISODateString;
}

export interface TopUpRequest {
  /** 100_00 .. 20_000_00 (₹100 – ₹20,000). */
  amountMinor: number;
  method: PaymentMethod;
}

export interface TopUpResult {
  wallet: Wallet;
  transaction: WalletTransaction;
  /** Payment-gateway reference ("SIMULATED-…" until a real gateway key is configured). */
  paymentReference: string;
}

export const MIN_TOP_UP_MINOR = 100_00;
export const MAX_TOP_UP_MINOR = 20_000_00;
/** Minimum wallet balance needed to start a charging session. */
export const MIN_SESSION_BALANCE_MINOR = 200_00;

// ---------------------------------------------------------------------------
// Charging sessions (reserve -> charge -> pay)
// ---------------------------------------------------------------------------

export const SESSION_STATUSES = ['RESERVED', 'CHARGING', 'COMPLETED', 'CANCELLED', 'FAILED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface CostBreakdown {
  energyMinor: number;
  timeMinor: number;
  sessionFeeMinor: number;
  idleMinor: number;
  reservationFeeMinor: number;
  /** GST included in the total. */
  taxMinor: number;
  totalMinor: number;
}

export interface ChargingSession {
  id: UUID;
  userId: UUID;
  stationId: UUID;
  stationName: string;
  vendorId: UUID;
  vendorName: string;
  connectorId: UUID;
  connectorType: ConnectorType;
  evseId: string;
  maxPowerKw: number;
  status: SessionStatus;
  reservedMinutes: number;
  reservedUntil?: ISODateString;
  startedAt?: ISODateString;
  endedAt?: ISODateString;
  /** Live while CHARGING, final once COMPLETED. */
  energyKwh: number;
  durationMinutes: number;
  /** Estimated battery % gained (needs a primary vehicle with batteryKwh). */
  socGainedPct?: number;
  tariff: Tariff;
  cost: CostBreakdown;
  currency: CurrencyCode;
  paymentStatus: 'UNPAID' | 'PAID' | 'REFUNDED';
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface StartSessionRequest {
  connectorId: UUID;
  /** 0 = start charging now; 1..MAX_RESERVE_MINUTES = hold the connector first. */
  reserveMinutes?: number;
}

/**
 * Driver-facing price for a session. Tariff prices are GST-inclusive major units; the tax share is
 * derived from the total. Returns integer minor units.
 */
export function computeSessionCost(tariff: Tariff, energyKwh: number, durationMinutes: number, opts: { reservedMinutes?: number; idleMinutes?: number } = {}): CostBreakdown {
  const energyMinor = toMinor(tariff.pricePerKwh * Math.max(0, energyKwh));
  const timeMinor = toMinor((tariff.pricePerMinute ?? 0) * Math.max(0, durationMinutes));
  const sessionFeeMinor = energyKwh > 0 || durationMinutes > 0 ? toMinor(tariff.sessionFee ?? 0) : 0;
  const idleMinor = toMinor((tariff.idleFeePerMinute ?? 0) * Math.max(0, opts.idleMinutes ?? 0));
  const reservationFeeMinor = Math.max(0, Math.round(opts.reservedMinutes ?? 0)) * RESERVATION_FEE_PER_MINUTE_MINOR;
  const totalMinor = energyMinor + timeMinor + sessionFeeMinor + idleMinor + reservationFeeMinor;
  const taxMinor = Math.round(totalMinor - totalMinor / (1 + CONSUMER_TAX_PCT / 100));
  return { energyMinor, timeMinor, sessionFeeMinor, idleMinor, reservationFeeMinor, taxMinor, totalMinor };
}

/**
 * Simulated energy delivered (demo backends): ramps to ~85% of the connector's power, tapering for
 * DC above 80% SoC. `minutes` is wall-clock time since start; demo backends may apply a speed-up.
 */
export function simulateEnergyKwh(maxPowerKw: number, minutes: number): number {
  const effectiveKw = maxPowerKw * 0.85;
  const kwh = (effectiveKw * Math.max(0, minutes)) / 60;
  return Math.round(kwh * 100) / 100;
}

// ---------------------------------------------------------------------------
// Partner services marketplace & bookings
// ---------------------------------------------------------------------------

export interface PartnerService {
  id: UUID;
  vendorId: UUID;
  vendorName: string;
  vendorBrandColor: string;
  category: PartnerCategory;
  title: string;
  description: string;
  /** GST-inclusive price (minor units). */
  priceMinor: number;
  currency: CurrencyCode;
  durationMinutes?: number;
  /** City or area served, e.g. "Bengaluru". */
  serviceArea: string;
  location?: GeoPoint;
  /** Distance from the search point, when searched by location. */
  distanceKm?: number;
  photoUrl?: string;
  rating: RatingSummary;
  isPublished: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface ServiceInput {
  category: PartnerCategory;
  title: string;
  description: string;
  priceMinor: number;
  durationMinutes?: number;
  serviceArea: string;
  location?: GeoPoint;
  photoUrl?: string;
  isPublished: boolean;
}

export interface ServiceSearchQuery {
  category?: PartnerCategory;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  q?: string;
  page?: number;
  pageSize?: number;
}

export const BOOKING_STATUSES = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface ServiceBooking {
  id: UUID;
  serviceId: UUID;
  serviceTitle: string;
  category: PartnerCategory;
  vendorId: UUID;
  vendorName: string;
  userId: UUID;
  userName: string;
  scheduledAt: ISODateString;
  address?: string;
  notes?: string;
  status: BookingStatus;
  amountMinor: number;
  currency: CurrencyCode;
  paymentStatus: 'PAID' | 'REFUNDED';
  /** When the partner started the job (CONFIRMED -> IN_PROGRESS). */
  startedAt?: ISODateString;
  /** When the booking reached COMPLETED. */
  completedAt?: ISODateString;
  /** When the booking was cancelled, and by whom. */
  cancelledAt?: ISODateString;
  cancelledBy?: 'DRIVER' | 'PARTNER';
  /** Amount returned to the driver's wallet (minor units), when refunded. */
  refundedMinor?: number;
  /** The driver's rating, once given (COMPLETED bookings only, one per booking). */
  review?: ServiceReview;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateBookingRequest {
  serviceId: UUID;
  scheduledAt: ISODateString;
  address?: string;
  notes?: string;
}

export interface UpdateBookingStatusRequest {
  status: Exclude<BookingStatus, 'CONFIRMED'>;
}

// ---------------------------------------------------------------------------
// Partner earnings, payouts and platform revenue
// ---------------------------------------------------------------------------

export const LEDGER_KINDS = ['CHARGING', 'RESERVATION', 'SERVICE', 'REFUND'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export interface LedgerEntry {
  id: UUID;
  vendorId: UUID;
  kind: LedgerKind;
  referenceId: UUID;
  description: string;
  grossMinor: number;
  commissionMinor: number;
  taxOnCommissionMinor: number;
  netMinor: number;
  currency: CurrencyCode;
  occurredAt: ISODateString;
}

export interface DailyMoney {
  /** YYYY-MM-DD */
  date: string;
  grossMinor: number;
  commissionMinor: number;
}

export interface VendorEarnings {
  vendorId: UUID;
  currency: CurrencyCode;
  plan: CommissionPlan;
  effectiveRatePct: number;
  periodDays: number;
  grossMinor: number;
  commissionMinor: number;
  taxOnCommissionMinor: number;
  netMinor: number;
  pendingPayoutMinor: number;
  paidOutMinor: number;
  transactions: number;
  nextPayoutDate: ISODateString;
  daily: DailyMoney[];
  recent: LedgerEntry[];
}

export interface Payout {
  id: UUID;
  vendorId: UUID;
  amountMinor: number;
  currency: CurrencyCode;
  status: 'SCHEDULED' | 'PAID' | 'FAILED';
  periodFrom: ISODateString;
  periodTo: ISODateString;
  paidAt?: ISODateString;
  /** Bank/UTR reference once paid. */
  reference?: string;
}

export interface PlatformRevenue {
  currency: CurrencyCode;
  periodDays: number;
  /** Gross merchandise value: everything drivers paid through the app. */
  gmvMinor: number;
  commissionMinor: number;
  taxOnCommissionMinor: number;
  subscriptionMinor: number;
  payoutsDueMinor: number;
  transactions: number;
  takeRatePct: number;
  partnersByCategory: Record<PartnerCategory, number>;
  daily: DailyMoney[];
  topPartners: { vendorId: UUID; name: string; category: PartnerCategory; gmvMinor: number; commissionMinor: number }[];
}

export interface UpdateVendorCommissionRequest {
  plan: CommissionPlanId;
  /** Negotiated rate (0..100) or null to use the plan rate. */
  rateOverridePct?: number | null;
}

// ---------------------------------------------------------------------------------------------
// Service reviews (drivers rate completed bookings; feeds PartnerService.rating)
// ---------------------------------------------------------------------------------------------

export const SERVICE_REVIEW_COMMENT_MAX = 500;

/** A driver's rating of a completed service booking (at most one per booking). */
export interface ServiceReview {
  id: UUID;
  serviceId: UUID;
  bookingId: UUID;
  vendorId: UUID;
  /** Public display name only: first name and last initial, e.g. "Aarav S.". */
  authorName: string;
  /** Whole stars, 1..5. */
  rating: number;
  comment?: string;
  createdAt: ISODateString;
}

export interface ServiceReviewInput {
  /** Whole stars, 1..5. */
  rating: number;
  /** Optional, trimmed, at most SERVICE_REVIEW_COMMENT_MAX characters. */
  comment?: string;
}

/** "Aarav Sharma" -> "Aarav S."; single names are kept as they are. */
export function reviewAuthorName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EV driver';
  if (parts.length === 1) return parts[0] as string;
  return `${parts[0]} ${(parts[parts.length - 1] as string).charAt(0).toUpperCase()}.`;
}

/** New rating summary after adding one review (average rounded to one decimal). */
export function addToRating(summary: RatingSummary, rating: number): RatingSummary {
  const count = summary.count + 1;
  const average = Math.round(((summary.average * summary.count + rating) / count) * 10) / 10;
  return { average, count };
}

// ---------------------------------------------------------------------------------------------
// Self-serve commission plan change
// ---------------------------------------------------------------------------------------------

export interface ChangeCommissionPlanRequest {
  plan: CommissionPlanId;
}

/** A partner may switch plan themselves at most once per this many days. */
export const PLAN_CHANGE_COOLDOWN_DAYS = 30;

export type PlanChangeBlock = 'NEGOTIATED_RATE' | 'COOLDOWN' | 'SAME_PLAN';

/**
 * Whether a partner can switch to `target` themselves right now. Partners on an admin-negotiated
 * rate must talk to partner success (the switch would silently drop their rate); otherwise one
 * switch per PLAN_CHANGE_COOLDOWN_DAYS. The API answers a blocked change with 409 CONFLICT.
 */
export function canChangePlanSelfServe(
  vendor: { commissionPlan?: CommissionPlanId; commissionRateOverridePct?: number | null; commissionPlanChangedAt?: ISODateString },
  target: CommissionPlanId,
  now: Date = new Date(),
): { ok: true } | { ok: false; reason: PlanChangeBlock; availableAt?: ISODateString } {
  if ((vendor.commissionPlan ?? 'STARTER') === target) return { ok: false, reason: 'SAME_PLAN' };
  if (vendor.commissionRateOverridePct !== undefined && vendor.commissionRateOverridePct !== null) {
    return { ok: false, reason: 'NEGOTIATED_RATE' };
  }
  if (vendor.commissionPlanChangedAt) {
    const available = new Date(Date.parse(vendor.commissionPlanChangedAt) + PLAN_CHANGE_COOLDOWN_DAYS * 86_400_000);
    if (available.getTime() > now.getTime()) return { ok: false, reason: 'COOLDOWN', availableAt: available.toISOString() };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Partner payout account (where weekly payouts are sent)
// ---------------------------------------------------------------------------------------------

export const PAYOUT_METHODS = ['BANK_ACCOUNT', 'UPI'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

/**
 * A partner's payout destination. The full account number / UPI id is never stored or returned:
 * a real deployment hands it to the payout provider (e.g. RazorpayX fund accounts) and keeps the
 * provider's reference; the demo and PAYMENT_PROVIDER=simulated verify instantly.
 */
export interface PayoutAccount {
  vendorId: UUID;
  method: PayoutMethod;
  accountHolderName: string;
  /** BANK_ACCOUNT: last 4 digits only. */
  bankAccountLast4?: string;
  /** BANK_ACCOUNT: IFSC, upper-case. */
  ifsc?: string;
  /** BANK_ACCOUNT: bank name derived from the IFSC prefix, when known. */
  bankName?: string;
  /** UPI: masked id, e.g. "pr****@okhdfc". */
  upiIdMasked?: string;
  /** VERIFIED after a successful ₹1 test transfer (instant in demo / simulated mode). */
  status: 'VERIFIED' | 'PENDING_VERIFICATION';
  updatedAt: ISODateString;
}

export interface PayoutAccountInput {
  method: PayoutMethod;
  accountHolderName: string;
  /** BANK_ACCOUNT only: 9..18 digits. */
  accountNumber?: string;
  /** BANK_ACCOUNT only: e.g. HDFC0001234. */
  ifsc?: string;
  /** UPI only: e.g. name@okhdfc. */
  upiId?: string;
}

export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const BANK_ACCOUNT_PATTERN = /^\d{9,18}$/;
export const UPI_ID_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

/** Bank names by IFSC prefix (the most common Indian banks; others show the IFSC only). */
export const IFSC_BANK_NAMES: Readonly<Record<string, string>> = {
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  SBIN: 'State Bank of India',
  UTIB: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  PUNB: 'Punjab National Bank',
  BARB: 'Bank of Baroda',
  CNRB: 'Canara Bank',
  UBIN: 'Union Bank of India',
  INDB: 'IndusInd Bank',
  YESB: 'Yes Bank',
  IDFB: 'IDFC FIRST Bank',
};

export function bankNameForIfsc(ifsc: string): string | undefined {
  return IFSC_BANK_NAMES[ifsc.trim().toUpperCase().slice(0, 4)];
}

/** "priya.k@okhdfc" -> "pr****@okhdfc". */
export function maskUpiId(upiId: string): string {
  const [name = '', handle = ''] = upiId.trim().split('@');
  return `${name.slice(0, 2)}****@${handle}`;
}

export type PayoutAccountField = 'method' | 'accountHolderName' | 'accountNumber' | 'ifsc' | 'upiId';

/** Validates a payout account input; the same rules run on device, in the demo backend and in the API. */
export function validatePayoutAccountInput(
  input: PayoutAccountInput,
): { ok: true } | { ok: false; field: PayoutAccountField; reason: 'REQUIRED' | 'INVALID' } {
  if (!(PAYOUT_METHODS as readonly string[]).includes(input.method)) return { ok: false, field: 'method', reason: 'INVALID' };
  const holder = input.accountHolderName?.trim() ?? '';
  if (holder.length === 0) return { ok: false, field: 'accountHolderName', reason: 'REQUIRED' };
  if (holder.length < 2 || holder.length > 100) return { ok: false, field: 'accountHolderName', reason: 'INVALID' };
  if (input.method === 'BANK_ACCOUNT') {
    const acct = input.accountNumber?.replace(/\s+/g, '') ?? '';
    if (acct.length === 0) return { ok: false, field: 'accountNumber', reason: 'REQUIRED' };
    if (!BANK_ACCOUNT_PATTERN.test(acct)) return { ok: false, field: 'accountNumber', reason: 'INVALID' };
    const ifsc = input.ifsc?.trim().toUpperCase() ?? '';
    if (ifsc.length === 0) return { ok: false, field: 'ifsc', reason: 'REQUIRED' };
    if (!IFSC_PATTERN.test(ifsc)) return { ok: false, field: 'ifsc', reason: 'INVALID' };
  } else {
    const upi = input.upiId?.trim() ?? '';
    if (upi.length === 0) return { ok: false, field: 'upiId', reason: 'REQUIRED' };
    if (!UPI_ID_PATTERN.test(upi)) return { ok: false, field: 'upiId', reason: 'INVALID' };
  }
  return { ok: true };
}
