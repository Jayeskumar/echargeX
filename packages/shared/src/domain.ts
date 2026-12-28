/**
 * eChargeX shared domain model.
 *
 * This file is the single source of truth for the data contract between the
 * mobile app (apps/mobile) and the API (apps/api). The model is deliberately
 * aligned with OCPI 2.2.1 concepts (Location → EVSE → Connector, Tariff, CPO)
 * so that vendor (CPO) integrations can be mapped with minimal translation.
 *
 * Rules:
 *  - Zero runtime dependencies. Types, string-literal unions and const arrays only.
 *  - All timestamps are ISO-8601 strings in UTC.
 *  - All money values are decimal numbers in the currency's major unit (e.g. INR 18.5).
 *  - Coordinates are WGS84 decimal degrees.
 */

// ---------------------------------------------------------------------------
// Primitive value objects
// ---------------------------------------------------------------------------

import type { CommissionPlanId, PartnerCategory } from './commerce';

export type ISODateString = string;
export type UUID = string;

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface PostalAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2, e.g. "IN" */
  country: string;
}

/** ISO 4217 currency code, e.g. "INR", "USD", "EUR". */
export type CurrencyCode = string;

// ---------------------------------------------------------------------------
// Enumerations (string-literal unions + runtime arrays for iteration/validation)
// ---------------------------------------------------------------------------

export const CONNECTOR_TYPES = [
  'CCS2',
  'CCS1',
  'CHADEMO',
  'TYPE2',
  'TYPE1',
  'GBT_DC',
  'NACS',
  'BHARAT_AC001',
  'BHARAT_DC001',
] as const;
export type ConnectorType = (typeof CONNECTOR_TYPES)[number];

export const POWER_TYPES = ['AC_1_PHASE', 'AC_3_PHASE', 'DC'] as const;
export type PowerType = (typeof POWER_TYPES)[number];

/** Simplified, driver-facing subset of OCPI EVSE status. */
export const CONNECTOR_STATUSES = [
  'AVAILABLE',
  'OCCUPIED',
  'RESERVED',
  'OUT_OF_SERVICE',
  'UNKNOWN',
] as const;
export type ConnectorStatus = (typeof CONNECTOR_STATUSES)[number];

/** Aggregated status of a station, derived from its connectors. */
export const STATION_AVAILABILITY = ['AVAILABLE', 'BUSY', 'OFFLINE', 'UNKNOWN'] as const;
export type StationAvailability = (typeof STATION_AVAILABILITY)[number];

export const AMENITIES = [
  'RESTROOM',
  'CAFE',
  'RESTAURANT',
  'WIFI',
  'SHOPPING',
  'LOUNGE',
  'ATM',
  'PHARMACY',
  'HOTEL',
  'PLAYGROUND',
  'CAR_WASH',
  'COVERED_PARKING',
  'SECURITY_24X7',
  'WHEELCHAIR_ACCESS',
] as const;
export type Amenity = (typeof AMENITIES)[number];

export const ACCESS_TYPES = ['PUBLIC', 'CUSTOMERS_ONLY', 'RESIDENTS_ONLY', 'FLEET_ONLY'] as const;
export type AccessType = (typeof ACCESS_TYPES)[number];

export const VENDOR_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];

export const USER_ROLES = ['DRIVER', 'VENDOR_ADMIN', 'PLATFORM_ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ISSUE_CATEGORIES = [
  'CONNECTOR_BROKEN',
  'STATION_OFFLINE',
  'WRONG_LOCATION',
  'WRONG_PRICE',
  'ACCESS_BLOCKED',
  'PAYMENT_PROBLEM',
  'OTHER',
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const STATION_SORTS = ['DISTANCE', 'POWER', 'PRICE', 'RATING'] as const;
export type StationSort = (typeof STATION_SORTS)[number];

export const API_KEY_SCOPES = ['stations:read', 'stations:write', 'status:write'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

// ---------------------------------------------------------------------------
// Core aggregates
// ---------------------------------------------------------------------------

export interface Tariff {
  currency: CurrencyCode;
  /** Energy price per kWh (major units). */
  pricePerKwh: number;
  /** Optional time-based price per minute of charging. */
  pricePerMinute?: number;
  /** Optional flat session start fee. */
  sessionFee?: number;
  /** Optional idle/overstay fee per minute after charging completes. */
  idleFeePerMinute?: number;
}

export interface Connector {
  id: UUID;
  stationId: UUID;
  /** OCPI-style EVSE id, e.g. "IN*ECX*E1001*1". Unique per vendor. */
  evseId: string;
  type: ConnectorType;
  powerType: PowerType;
  maxPowerKw: number;
  status: ConnectorStatus;
  tariff: Tariff;
  lastStatusAt: ISODateString;
}

export interface OpeningPeriod {
  /** 0 = Sunday … 6 = Saturday */
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** "HH:mm" 24h local time */
  open: string;
  /** "HH:mm" 24h local time; may be "24:00" */
  close: string;
}

export interface OpeningHours {
  twentyFourSeven: boolean;
  /** Required when twentyFourSeven is false. */
  periods?: OpeningPeriod[];
}

export interface RatingSummary {
  average: number; // 0..5, one decimal
  count: number;
}

export interface Station {
  id: UUID;
  vendorId: UUID;
  /** Denormalised for list rendering. */
  vendorName: string;
  name: string;
  description?: string;
  address: PostalAddress;
  location: GeoPoint;
  openingHours: OpeningHours;
  amenities: Amenity[];
  accessType: AccessType;
  parkingFee: boolean;
  parkingNotes?: string;
  phone?: string;
  /**
   * Photo references. Either absolute https URLs, local file URIs (vendor uploads on device),
   * or bundled placeholders in the form "bundle://station-01" … "bundle://station-12"
   * which the mobile app resolves to packaged images.
   */
  photos: string[];
  connectors: Connector[];
  rating: RatingSummary;
  /** Unpublished stations are only visible to their vendor. */
  isPublished: boolean;
  /** True when the vendor has verified this listing (vs crowd-sourced). */
  isVerified: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

/** Station enriched with search-context fields. */
export interface StationSearchResult extends Station {
  distanceKm: number;
  availability: AvailabilitySummary;
  maxPowerKw: number;
  minPricePerKwh: number | null;
  currency: CurrencyCode | null;
  isOpenNow: boolean;
}

export interface AvailabilitySummary {
  available: number;
  occupied: number;
  outOfService: number;
  total: number;
  status: StationAvailability;
}

export interface Vendor {
  id: UUID;
  /** Brand / trading name shown to drivers. */
  name: string;
  legalName: string;
  /** Tax registration (GSTIN in India, VAT id elsewhere). */
  taxId: string;
  website?: string;
  supportEmail: string;
  supportPhone: string;
  /** Hex color used for map pins / badges, e.g. "#00B37E". */
  brandColor: string;
  logoUrl?: string;
  address: PostalAddress;
  status: VendorStatus;
  statusReason?: string;
  /** OCPI party id (3 chars) + country code, e.g. "IN*ECX". */
  ocpiPartyId?: string;
  stationCount: number;
  rating: RatingSummary;
  /** Super app: what the brand offers (defaults to ['CHARGING_NETWORK'] when absent). */
  categories?: PartnerCategory[];
  /** Commission plan (defaults to 'STARTER' when absent). */
  commissionPlan?: CommissionPlanId;
  /** Negotiated commission % overriding the plan rate; null/absent = plan rate. */
  commissionRateOverridePct?: number | null;
  /** When the partner last switched plan themselves (PUT /vendor/commission-plan). */
  commissionPlanChangedAt?: ISODateString;
  /** Published partner services in the marketplace. */
  serviceCount?: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Vehicle {
  id: UUID;
  make: string;
  model: string;
  nickname?: string;
  batteryKwh?: number;
  connectorTypes: ConnectorType[];
  isPrimary: boolean;
}

export interface User {
  id: UUID;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  /** Set when role is VENDOR_ADMIN. */
  vendorId?: UUID;
  avatarUrl?: string;
  vehicles: Vehicle[];
  createdAt: ISODateString;
}

export interface Review {
  id: UUID;
  stationId: UUID;
  userId: UUID;
  userName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  connectorType?: ConnectorType;
  chargedSuccessfully?: boolean;
  createdAt: ISODateString;
  /** Optional vendor response. */
  vendorReply?: { message: string; createdAt: ISODateString };
}

export interface IssueReport {
  id: UUID;
  stationId: UUID;
  connectorId?: UUID;
  userId: UUID;
  category: IssueCategory;
  description?: string;
  status: IssueStatus;
  createdAt: ISODateString;
}

export interface ApiKey {
  id: UUID;
  vendorId: UUID;
  label: string;
  /** First characters shown in UI, e.g. "ecx_live_3f9a". The secret is only returned once on creation. */
  prefix: string;
  scopes: ApiKeyScope[];
  createdAt: ISODateString;
  lastUsedAt?: ISODateString;
  revokedAt?: ISODateString;
}

export interface CreatedApiKey extends ApiKey {
  /** Full secret, shown exactly once. */
  secret: string;
}

// ---------------------------------------------------------------------------
// Queries, commands and DTOs
// ---------------------------------------------------------------------------

export interface StationSearchQuery {
  center: GeoPoint;
  /** Default 25 km, max 200 km. */
  radiusKm?: number;
  /** Free-text match on station name, vendor name, city or locality. */
  text?: string;
  connectorTypes?: ConnectorType[];
  minPowerKw?: number;
  availableOnly?: boolean;
  openNow?: boolean;
  twentyFourSevenOnly?: boolean;
  vendorIds?: UUID[];
  amenities?: Amenity[];
  minRating?: number;
  freeParkingOnly?: boolean;
  sort?: StationSort;
  page?: number; // 1-based
  pageSize?: number; // default 50, max 200
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

export interface AuthSession {
  user: User;
  tokens: AuthTokens;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterDriverRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

export interface RegisterVendorRequest {
  /** The vendor admin account. */
  admin: RegisterDriverRequest;
  company: {
    name: string;
    legalName: string;
    taxId: string;
    website?: string;
    supportEmail: string;
    supportPhone: string;
    brandColor?: string;
    address: PostalAddress;
    /** Super app: business categories (defaults to ['CHARGING_NETWORK']). */
    categories?: PartnerCategory[];
  };
  /** Chosen commission plan (defaults to 'STARTER'). */
  commissionPlan?: CommissionPlanId;
  acceptedTermsVersion: string;
}

export interface ConnectorInput {
  /** Present when updating an existing connector. */
  id?: UUID;
  evseId?: string;
  type: ConnectorType;
  powerType: PowerType;
  maxPowerKw: number;
  tariff: Tariff;
  status?: ConnectorStatus;
}

export interface StationInput {
  name: string;
  description?: string;
  address: PostalAddress;
  location: GeoPoint;
  openingHours: OpeningHours;
  amenities: Amenity[];
  accessType: AccessType;
  parkingFee: boolean;
  parkingNotes?: string;
  phone?: string;
  photos: string[];
  connectors: ConnectorInput[];
  isPublished: boolean;
}

export interface UpdateConnectorStatusRequest {
  status: ConnectorStatus;
}

export interface CreateReviewRequest {
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  connectorType?: ConnectorType;
  chargedSuccessfully?: boolean;
}

export interface CreateIssueRequest {
  category: IssueCategory;
  connectorId?: UUID;
  description?: string;
}

export interface CreateApiKeyRequest {
  label: string;
  scopes: ApiKeyScope[];
}

export interface UpdateProfileRequest {
  name?: string;
  phone?: string;
  avatarUrl?: string;
}

export type VehicleInput = Omit<Vehicle, 'id'>;

export interface DailyMetric {
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

export interface VendorDashboard {
  vendorId: UUID;
  totals: {
    stations: number;
    publishedStations: number;
    connectors: number;
    available: number;
    occupied: number;
    outOfService: number;
  };
  rating: RatingSummary;
  /** 0..100 percentage of connector-hours occupied over the last 7 days. */
  utilizationPct: number;
  openIssues: number;
  sessionsLast7Days: DailyMetric[];
  energyKwhLast7Days: DailyMetric[];
  revenueLast7Days: DailyMetric[];
  currency: CurrencyCode;
}

/** Standard error envelope returned by the API (RFC 7807 inspired). */
export interface ApiErrorBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  code: ApiErrorCode;
  traceId?: string;
  errors?: { field: string; message: string }[];
  /** Why a CONFLICT happened, when the client can act on it (e.g. 'COOLDOWN' for PUT /vendor/commission-plan). */
  reason?: string;
  /** When the blocked action becomes possible (e.g. the end of a plan-change cooldown). */
  availableAt?: ISODateString;
}

export type ApiErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'VENDOR_NOT_APPROVED'
  | 'INSUFFICIENT_FUNDS'
  | 'CONNECTOR_UNAVAILABLE'
  | 'INTERNAL';
