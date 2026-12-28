/**
 * Drizzle ORM schema — the relational model behind the eChargeX domain contract
 * (`packages/shared/src/domain.ts`). Migrations in `./migrations` are generated from this file
 * with `npm run db:generate`; hand-written migrations (extensions, SQL functions) are marked
 * as such in their header.
 */
import {
  ACCESS_TYPES,
  AMENITIES,
  API_KEY_SCOPES,
  BOOKING_STATUSES,
  COMMISSION_PLAN_IDS,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  LEDGER_KINDS,
  PARTNER_CATEGORIES,
  PAYMENT_METHODS,
  PAYOUT_METHODS,
  POWER_TYPES,
  SESSION_STATUSES,
  USER_ROLES,
  VENDOR_STATUSES,
  WALLET_TXN_TYPES,
  type CostBreakdown,
  type OpeningHours,
  type PostalAddress,
  type Tariff,
} from '@echargex/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// Custom column types
// ---------------------------------------------------------------------------

/** Case-insensitive text (requires the `citext` extension). */
const citext = customType<{ data: string; driverData: string }>({
  dataType: () => 'citext',
});

/**
 * PostGIS geography point (WGS84). Only ever written through a generated column, read via SQL
 * functions (ST_Distance / ST_DWithin), so no driver mapping is needed.
 */
const geographyPoint = customType<{ data: string; driverData: string }>({
  dataType: () => 'geography(Point,4326)',
});

// ---------------------------------------------------------------------------
// Enums (kept in lock-step with the shared const arrays)
// ---------------------------------------------------------------------------

export const vendorStatusEnum = pgEnum('vendor_status', VENDOR_STATUSES);
export const userRoleEnum = pgEnum('user_role', USER_ROLES);
export const connectorTypeEnum = pgEnum('connector_type', CONNECTOR_TYPES);
export const powerTypeEnum = pgEnum('power_type', POWER_TYPES);
export const connectorStatusEnum = pgEnum('connector_status', CONNECTOR_STATUSES);
export const amenityEnum = pgEnum('amenity', AMENITIES);
export const accessTypeEnum = pgEnum('access_type', ACCESS_TYPES);
export const issueCategoryEnum = pgEnum('issue_category', ISSUE_CATEGORIES);
export const issueStatusEnum = pgEnum('issue_status', ISSUE_STATUSES);
export const apiKeyScopeEnum = pgEnum('api_key_scope', API_KEY_SCOPES);
export const actorTypeEnum = pgEnum('actor_type', ['USER', 'API_KEY', 'SYSTEM']);
export const statusSourceEnum = pgEnum('status_source', ['VENDOR_PORTAL', 'INTEGRATION', 'SEED', 'SYSTEM']);
// Commerce (super app) — see packages/shared/src/commerce.ts
export const partnerCategoryEnum = pgEnum('partner_category', PARTNER_CATEGORIES);
export const commissionPlanEnum = pgEnum('commission_plan', COMMISSION_PLAN_IDS);
export const walletTxnTypeEnum = pgEnum('wallet_txn_type', WALLET_TXN_TYPES);
export const paymentMethodEnum = pgEnum('payment_method', PAYMENT_METHODS);
export const sessionStatusEnum = pgEnum('session_status', SESSION_STATUSES);
export const sessionPaymentStatusEnum = pgEnum('session_payment_status', ['UNPAID', 'PAID', 'REFUNDED']);
export const bookingStatusEnum = pgEnum('booking_status', BOOKING_STATUSES);
export const bookingPaymentStatusEnum = pgEnum('booking_payment_status', ['PAID', 'REFUNDED']);
export const ledgerKindEnum = pgEnum('ledger_kind', LEDGER_KINDS);
export const payoutStatusEnum = pgEnum('payout_status', ['SCHEDULED', 'PAID', 'FAILED']);
export const walletRefKindEnum = pgEnum('wallet_ref_kind', ['SESSION', 'BOOKING', 'TOP_UP']);
export const bookingCancelledByEnum = pgEnum('booking_cancelled_by', ['DRIVER', 'PARTNER']);
export const payoutMethodEnum = pgEnum('payout_method', PAYOUT_METHODS);
export const payoutAccountStatusEnum = pgEnum('payout_account_status', ['VERIFIED', 'PENDING_VERIFICATION']);

/** Money: integer minor units (paise/cents). JS numbers are exact up to 2^53, far above any wallet. */
const money = (name: string) => bigint(name, { mode: 'number' });

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    legalName: text('legal_name').notNull(),
    taxId: text('tax_id').notNull(),
    website: text('website'),
    supportEmail: text('support_email').notNull(),
    supportPhone: text('support_phone').notNull(),
    brandColor: text('brand_color').notNull().default('#00B37E'),
    logoUrl: text('logo_url'),
    address: jsonb('address').$type<PostalAddress>().notNull(),
    status: vendorStatusEnum('status').notNull().default('PENDING'),
    statusReason: text('status_reason'),
    ocpiPartyId: text('ocpi_party_id'),
    ratingAvg: real('rating_avg').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    acceptedTermsVersion: text('accepted_terms_version'),
    approvedAt: timestamp('approved_at', { withTimezone: true, mode: 'date' }),
    categories: partnerCategoryEnum('categories')
      .array()
      .notNull()
      .default(sql`'{CHARGING_NETWORK}'::partner_category[]`),
    commissionPlan: commissionPlanEnum('commission_plan').notNull().default('STARTER'),
    commissionRateOverridePct: numeric('commission_rate_override_pct', { precision: 5, scale: 2, mode: 'number' }),
    /** Last self-serve plan switch (PUT /vendor/commission-plan); drives the cooldown. */
    commissionPlanChangedAt: timestamp('commission_plan_changed_at', { withTimezone: true, mode: 'date' }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('vendors_tax_id_uq').on(t.taxId),
    index('vendors_categories_gin_idx').using('gin', t.categories),
    check(
      'vendors_commission_override_chk',
      sql`${t.commissionRateOverridePct} IS NULL OR ${t.commissionRateOverridePct} BETWEEN 0 AND 100`,
    ),
    uniqueIndex('vendors_ocpi_party_id_uq').on(t.ocpiPartyId),
    index('vendors_status_idx').on(t.status),
    index('vendors_name_trgm_idx').using('gin', sql`${t.name} gin_trgm_ops`),
  ],
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: citext('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    role: userRoleEnum('role').notNull().default('DRIVER'),
    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    avatarUrl: text('avatar_url'),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true, mode: 'date' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email), index('users_vendor_id_idx').on(t.vendorId)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    revokedReason: text('revoked_reason'),
    replacedById: uuid('replaced_by_id'),
    userAgent: text('user_agent'),
    ip: text('ip'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('refresh_tokens_user_id_idx').on(t.userId), index('refresh_tokens_family_id_idx').on(t.familyId)],
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('password_reset_tokens_hash_uq').on(t.tokenHash),
    index('password_reset_tokens_user_idx').on(t.userId),
  ],
);

export const stations = pgTable(
  'stations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    addressLine1: text('address_line1').notNull(),
    addressLine2: text('address_line2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    postalCode: text('postal_code').notNull(),
    country: char('country', { length: 2 }).notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    geog: geographyPoint('geog')
      .notNull()
      .generatedAlwaysAs(sql`(ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography)`),
    timeZone: text('time_zone').notNull().default('Asia/Kolkata'),
    openingHours: jsonb('opening_hours').$type<OpeningHours>().notNull(),
    amenities: amenityEnum('amenities')
      .array()
      .notNull()
      .default(sql`'{}'::amenity[]`),
    accessType: accessTypeEnum('access_type').notNull().default('PUBLIC'),
    parkingFee: boolean('parking_fee').notNull().default(false),
    parkingNotes: text('parking_notes'),
    phone: text('phone'),
    photos: text('photos')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ratingAvg: real('rating_avg').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(false),
    isVerified: boolean('is_verified').notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index('stations_geog_gist_idx').using('gist', t.geog),
    index('stations_vendor_id_idx').on(t.vendorId),
    index('stations_published_idx').on(t.isPublished),
    index('stations_name_trgm_idx').using('gin', sql`${t.name} gin_trgm_ops`),
    index('stations_city_trgm_idx').using('gin', sql`${t.city} gin_trgm_ops`),
    index('stations_amenities_gin_idx').using('gin', t.amenities),
    check('stations_lat_chk', sql`${t.lat} BETWEEN -90 AND 90`),
    check('stations_lng_chk', sql`${t.lng} BETWEEN -180 AND 180`),
  ],
);

export const connectors = pgTable(
  'connectors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stationId: uuid('station_id')
      .notNull()
      .references(() => stations.id, { onDelete: 'cascade' }),
    evseId: text('evse_id').notNull(),
    type: connectorTypeEnum('type').notNull(),
    powerType: powerTypeEnum('power_type').notNull(),
    maxPowerKw: real('max_power_kw').notNull(),
    status: connectorStatusEnum('status').notNull().default('UNKNOWN'),
    currency: char('currency', { length: 3 }).notNull(),
    pricePerKwh: numeric('price_per_kwh', { precision: 12, scale: 4, mode: 'number' }).notNull(),
    pricePerMinute: numeric('price_per_minute', { precision: 12, scale: 4, mode: 'number' }),
    sessionFee: numeric('session_fee', { precision: 12, scale: 4, mode: 'number' }),
    idleFeePerMinute: numeric('idle_fee_per_minute', { precision: 12, scale: 4, mode: 'number' }),
    position: smallint('position').notNull().default(0),
    lastStatusAt: timestamp('last_status_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('connectors_evse_id_uq').on(t.evseId),
    index('connectors_station_id_idx').on(t.stationId),
    index('connectors_station_type_power_idx').on(t.stationId, t.type, t.maxPowerKw),
    check('connectors_power_chk', sql`${t.maxPowerKw} > 0 AND ${t.maxPowerKw} <= 1000`),
    check('connectors_price_chk', sql`${t.pricePerKwh} >= 0`),
  ],
);

/** Append-only log of connector status transitions (feeds future utilisation analytics). */
export const connectorStatusEvents = pgTable(
  'connector_status_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    connectorId: uuid('connector_id')
      .notNull()
      .references(() => connectors.id, { onDelete: 'cascade' }),
    status: connectorStatusEnum('status').notNull(),
    source: statusSourceEnum('source').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('connector_status_events_connector_idx').on(t.connectorId, t.occurredAt)],
);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stationId: uuid('station_id')
      .notNull()
      .references(() => stations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    connectorType: connectorTypeEnum('connector_type'),
    chargedSuccessfully: boolean('charged_successfully'),
    vendorReplyMessage: text('vendor_reply_message'),
    vendorReplyAt: timestamp('vendor_reply_at', { withTimezone: true, mode: 'date' }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('reviews_user_station_uq').on(t.userId, t.stationId),
    index('reviews_station_created_idx').on(t.stationId, t.createdAt),
    check('reviews_rating_chk', sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

export const favorites = pgTable(
  'favorites',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    stationId: uuid('station_id')
      .notNull()
      .references(() => stations.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.stationId] }), index('favorites_station_idx').on(t.stationId)],
);

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    make: text('make').notNull(),
    model: text('model').notNull(),
    nickname: text('nickname'),
    batteryKwh: real('battery_kwh'),
    connectorTypes: connectorTypeEnum('connector_types')
      .array()
      .notNull()
      .default(sql`'{}'::connector_type[]`),
    isPrimary: boolean('is_primary').notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index('vehicles_user_id_idx').on(t.userId),
    uniqueIndex('vehicles_one_primary_per_user_uq')
      .on(t.userId)
      .where(sql`${t.isPrimary}`),
  ],
);

export const issues = pgTable(
  'issues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stationId: uuid('station_id')
      .notNull()
      .references(() => stations.id, { onDelete: 'cascade' }),
    connectorId: uuid('connector_id').references(() => connectors.id, { onDelete: 'set null' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: issueCategoryEnum('category').notNull(),
    description: text('description'),
    status: issueStatusEnum('status').notNull().default('OPEN'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
    ...timestamps,
  },
  (t) => [index('issues_station_status_idx').on(t.stationId, t.status), index('issues_user_idx').on(t.userId)],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    prefix: text('prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    scopes: apiKeyScopeEnum('scopes').array().notNull(),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('api_keys_key_hash_uq').on(t.keyHash), index('api_keys_vendor_idx').on(t.vendorId)],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorType: actorTypeEnum('actor_type').notNull(),
    actorId: uuid('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ip: text('ip'),
    requestId: text('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_entity_idx').on(t.entityType, t.entityId),
    index('audit_log_created_idx').on(t.createdAt),
    index('audit_log_actor_idx').on(t.actorType, t.actorId),
  ],
);

// ---------------------------------------------------------------------------
// Commerce: marketplace, wallet, charging sessions, bookings, ledger, payouts
// ---------------------------------------------------------------------------

export const partnerServices = pgTable(
  'partner_services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    category: partnerCategoryEnum('category').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    priceMinor: money('price_minor').notNull(),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    durationMinutes: integer('duration_minutes'),
    serviceArea: text('service_area').notNull(),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    /** NULL when the service has no fixed location (PostGIS constructors are STRICT). */
    geog: geographyPoint('geog').generatedAlwaysAs(sql`(ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography)`),
    photoUrl: text('photo_url'),
    ratingAvg: real('rating_avg').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    isPublished: boolean('is_published').notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index('partner_services_vendor_idx').on(t.vendorId),
    index('partner_services_category_published_idx').on(t.category, t.isPublished),
    index('partner_services_geog_gist_idx').using('gist', t.geog),
    index('partner_services_title_trgm_idx').using('gin', sql`${t.title} gin_trgm_ops`),
    check('partner_services_price_chk', sql`${t.priceMinor} >= 0`),
    check('partner_services_location_chk', sql`(${t.lat} IS NULL) = (${t.lng} IS NULL)`),
  ],
);

export const wallets = pgTable('wallets', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** May dip below zero only when a charging session costs more than the remaining balance. */
  balanceMinor: money('balance_minor').notNull().default(0),
  currency: char('currency', { length: 3 }).notNull().default('INR'),
  rewardPoints: integer('reward_points').notNull().default(0),
  ...timestamps,
});

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: walletTxnTypeEnum('type').notNull(),
    /** Signed: positive = credit, negative = debit. */
    amountMinor: money('amount_minor').notNull(),
    currency: char('currency', { length: 3 }).notNull().default('INR'),
    description: text('description').notNull(),
    referenceKind: walletRefKindEnum('reference_kind'),
    referenceId: uuid('reference_id'),
    balanceAfterMinor: money('balance_after_minor').notNull(),
    paymentMethod: paymentMethodEnum('payment_method'),
    paymentReference: text('payment_reference'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    index('wallet_transactions_user_created_idx').on(t.userId, t.createdAt),
    index('wallet_transactions_reference_idx').on(t.referenceId),
  ],
);

/**
 * Station/connector/vendor details are snapshotted so financial history survives station edits
 * and deletions (station_id / connector_id intentionally carry no FK).
 */
export const chargingSessions = pgTable(
  'charging_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id),
    stationId: uuid('station_id').notNull(),
    connectorId: uuid('connector_id').notNull(),
    stationName: text('station_name').notNull(),
    vendorName: text('vendor_name').notNull(),
    connectorType: connectorTypeEnum('connector_type').notNull(),
    evseId: text('evse_id').notNull(),
    maxPowerKw: real('max_power_kw').notNull(),
    batteryKwh: real('battery_kwh'),
    status: sessionStatusEnum('status').notNull(),
    reservedMinutes: smallint('reserved_minutes').notNull().default(0),
    reservedUntil: timestamp('reserved_until', { withTimezone: true, mode: 'date' }),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    endedAt: timestamp('ended_at', { withTimezone: true, mode: 'date' }),
    energyKwh: numeric('energy_kwh', { precision: 10, scale: 3, mode: 'number' }).notNull().default(0),
    /** Wall-clock minutes (one decimal), as in the shared contract / mobile demo backend. */
    durationMinutes: real('duration_minutes').notNull().default(0),
    socGainedPct: real('soc_gained_pct'),
    tariff: jsonb('tariff').$type<Tariff>().notNull(),
    cost: jsonb('cost').$type<CostBreakdown>().notNull(),
    totalMinor: money('total_minor').notNull().default(0),
    currency: char('currency', { length: 3 }).notNull(),
    paymentStatus: sessionPaymentStatusEnum('payment_status').notNull().default('UNPAID'),
    ...timestamps,
  },
  (t) => [
    index('charging_sessions_user_created_idx').on(t.userId, t.createdAt),
    index('charging_sessions_vendor_created_idx').on(t.vendorId, t.createdAt),
    // At most one live session per driver and per connector (backs the row-lock checks).
    uniqueIndex('charging_sessions_one_active_per_user_uq')
      .on(t.userId)
      .where(sql`${t.status} IN ('RESERVED', 'CHARGING')`),
    uniqueIndex('charging_sessions_one_active_per_connector_uq')
      .on(t.connectorId)
      .where(sql`${t.status} IN ('RESERVED', 'CHARGING')`),
    index('charging_sessions_reserved_until_idx')
      .on(t.reservedUntil)
      .where(sql`${t.status} = 'RESERVED'`),
  ],
);

export const serviceBookings = pgTable(
  'service_bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Snapshotted (no FK) so bookings survive service deletion. */
    serviceId: uuid('service_id').notNull(),
    serviceTitle: text('service_title').notNull(),
    category: partnerCategoryEnum('category').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true, mode: 'date' }).notNull(),
    address: text('address'),
    notes: text('notes'),
    status: bookingStatusEnum('status').notNull().default('CONFIRMED'),
    amountMinor: money('amount_minor').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    paymentStatus: bookingPaymentStatusEnum('payment_status').notNull().default('PAID'),
    /** Timeline: CONFIRMED -> IN_PROGRESS (startedAt) -> COMPLETED (completedAt) | CANCELLED (cancelledAt/By). */
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true, mode: 'date' }),
    cancelledBy: bookingCancelledByEnum('cancelled_by'),
    /** Amount returned to the driver's wallet when refunded. */
    refundedMinor: money('refunded_minor'),
    ...timestamps,
  },
  (t) => [
    index('service_bookings_vendor_scheduled_idx').on(t.vendorId, t.scheduledAt),
    index('service_bookings_user_created_idx').on(t.userId, t.createdAt),
    check('service_bookings_amount_chk', sql`${t.amountMinor} >= 0`),
    check(
      'service_bookings_refund_chk',
      sql`${t.refundedMinor} IS NULL OR ${t.refundedMinor} BETWEEN 0 AND ${t.amountMinor}`,
    ),
  ],
);

/**
 * A driver's rating of one COMPLETED booking (at most one per booking). Feeds the service's
 * rating aggregate. `service_id` is snapshotted (no FK) like the booking, so reviews survive service
 * deletion; `author_name` is the public display name at review time ("Aarav S.").
 */
export const serviceReviews = pgTable(
  'service_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => serviceBookings.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorName: text('author_name').notNull(),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('service_reviews_booking_uq').on(t.bookingId),
    index('service_reviews_service_created_idx').on(t.serviceId, t.createdAt),
    index('service_reviews_vendor_created_idx').on(t.vendorId, t.createdAt),
    index('service_reviews_user_idx').on(t.userId),
    check('service_reviews_rating_chk', sql`${t.rating} BETWEEN 1 AND 5`),
  ],
);

/** Append-only partner ledger: one row per paid transaction (refunds are negative rows). */
export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id),
    kind: ledgerKindEnum('kind').notNull(),
    referenceId: uuid('reference_id').notNull(),
    description: text('description').notNull(),
    grossMinor: money('gross_minor').notNull(),
    commissionMinor: money('commission_minor').notNull(),
    taxOnCommissionMinor: money('tax_on_commission_minor').notNull(),
    netMinor: money('net_minor').notNull(),
    /** Plan and effective rate applied when the entry was written. */
    plan: commissionPlanEnum('plan').notNull(),
    ratePct: numeric('rate_pct', { precision: 5, scale: 2, mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    index('ledger_entries_vendor_occurred_idx').on(t.vendorId, t.occurredAt),
    index('ledger_entries_occurred_idx').on(t.occurredAt),
    index('ledger_entries_reference_idx').on(t.referenceId),
  ],
);

export const payouts = pgTable(
  'payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id),
    amountMinor: money('amount_minor').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    status: payoutStatusEnum('status').notNull().default('SCHEDULED'),
    periodFrom: timestamp('period_from', { withTimezone: true, mode: 'date' }).notNull(),
    periodTo: timestamp('period_to', { withTimezone: true, mode: 'date' }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true, mode: 'date' }),
    reference: text('reference'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('payouts_vendor_period_idx').on(t.vendorId, t.periodTo)],
);

/**
 * Where a partner's weekly payouts are sent (one per vendor). Only display-safe parts are stored: the
 * full account number / UPI id go to the payout provider and are never persisted or logged
 * (`bank_account_last4` is exactly 4 digits by constraint). `provider_reference` is the provider's
 * fund-account id (`SIMULATED-FA-…` while PAYMENT_PROVIDER=simulated).
 */
export const vendorPayoutAccounts = pgTable(
  'vendor_payout_accounts',
  {
    vendorId: uuid('vendor_id')
      .primaryKey()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    method: payoutMethodEnum('method').notNull(),
    accountHolderName: text('account_holder_name').notNull(),
    bankAccountLast4: char('bank_account_last4', { length: 4 }),
    ifsc: char('ifsc', { length: 11 }),
    bankName: text('bank_name'),
    upiIdMasked: text('upi_id_masked'),
    status: payoutAccountStatusEnum('status').notNull().default('PENDING_VERIFICATION'),
    providerReference: text('provider_reference'),
    ...timestamps,
  },
  (t) => [
    check(
      'vendor_payout_accounts_last4_chk',
      sql`${t.bankAccountLast4} IS NULL OR ${t.bankAccountLast4} ~ '^[0-9]{4}$'`,
    ),
    check(
      'vendor_payout_accounts_method_chk',
      sql`(${t.method} = 'BANK_ACCOUNT' AND ${t.bankAccountLast4} IS NOT NULL AND ${t.ifsc} IS NOT NULL AND ${t.upiIdMasked} IS NULL)
        OR (${t.method} = 'UPI' AND ${t.upiIdMasked} IS NOT NULL AND ${t.bankAccountLast4} IS NULL AND ${t.ifsc} IS NULL)`,
    ),
  ],
);

export type VendorRow = typeof vendors.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type StationRow = typeof stations.$inferSelect;
export type ConnectorRow = typeof connectors.$inferSelect;
export type ReviewRow = typeof reviews.$inferSelect;
export type VehicleRow = typeof vehicles.$inferSelect;
export type IssueRow = typeof issues.$inferSelect;
export type ApiKeyRow = typeof apiKeys.$inferSelect;
export type RefreshTokenRow = typeof refreshTokens.$inferSelect;
export type PartnerServiceRow = typeof partnerServices.$inferSelect;
export type WalletRow = typeof wallets.$inferSelect;
export type WalletTransactionRow = typeof walletTransactions.$inferSelect;
export type ChargingSessionRow = typeof chargingSessions.$inferSelect;
export type ServiceBookingRow = typeof serviceBookings.$inferSelect;
export type LedgerEntryRow = typeof ledgerEntries.$inferSelect;
export type PayoutRow = typeof payouts.$inferSelect;
export type ServiceReviewRow = typeof serviceReviews.$inferSelect;
export type VendorPayoutAccountRow = typeof vendorPayoutAccounts.$inferSelect;
