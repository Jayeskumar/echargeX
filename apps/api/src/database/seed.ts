import { type SeedDataset } from '@echargex/shared';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hashPassword } from '../common/security/password';
import { type Database } from './database.types';
import * as schema from './schema';
import { connectors, reviews, stations, users, vehicles, vendors } from './schema';

/** Marker hash for accounts that can never log in (seeded reviewers). verifyPassword() rejects it. */
const DISABLED_PASSWORD_HASH = '!disabled-seed-account';
const CHUNK = 200;

const chunks = <T>(arr: T[], size = CHUNK): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

export interface SeedSummary {
  vendors: number;
  stations: number;
  connectors: number;
  reviews: number;
  users: number;
}

/**
 * Idempotently loads the shared demo dataset (`createSeedDataset()` from @echargex/shared).
 * Records are upserted by their deterministic ids, so re-running restores the canonical demo state
 * without touching data created through the API. Runs in a single transaction.
 */
export async function seedDatabase(
  db: Database,
  dataset: SeedDataset,
  opts: { timeZone?: string } = {},
): Promise<SeedSummary> {
  const timeZone = opts.timeZone ?? 'Asia/Kolkata';
  const passwordHashes = new Map<string, string>();
  for (const u of dataset.users) passwordHashes.set(u.id, await hashPassword(u.password));

  // Reviewers referenced by reviews but not part of the demo login accounts.
  const known = new Set(dataset.users.map((u) => u.id));
  const reviewers = new Map<string, string>();
  for (const r of dataset.reviews) if (!known.has(r.userId)) reviewers.set(r.userId, r.userName);

  await db.transaction(async (tx) => {
    for (const batch of chunks(dataset.vendors)) {
      await tx
        .insert(vendors)
        .values(
          batch.map((v) => ({
            id: v.id,
            name: v.name,
            legalName: v.legalName,
            taxId: v.taxId,
            website: v.website ?? null,
            supportEmail: v.supportEmail,
            supportPhone: v.supportPhone,
            brandColor: v.brandColor,
            logoUrl: v.logoUrl ?? null,
            address: v.address,
            status: v.status,
            statusReason: v.statusReason ?? null,
            ocpiPartyId: v.ocpiPartyId ?? null,
            approvedAt: v.status === 'APPROVED' ? new Date(v.createdAt) : null,
            createdAt: new Date(v.createdAt),
            updatedAt: new Date(v.updatedAt),
          })),
        )
        .onConflictDoUpdate({
          target: vendors.id,
          set: {
            name: sql`excluded.name`,
            legalName: sql`excluded.legal_name`,
            taxId: sql`excluded.tax_id`,
            website: sql`excluded.website`,
            supportEmail: sql`excluded.support_email`,
            supportPhone: sql`excluded.support_phone`,
            brandColor: sql`excluded.brand_color`,
            logoUrl: sql`excluded.logo_url`,
            address: sql`excluded.address`,
            status: sql`excluded.status`,
            statusReason: sql`excluded.status_reason`,
            ocpiPartyId: sql`excluded.ocpi_party_id`,
          },
        });
    }

    const userRows = [
      ...dataset.users.map((u) => ({
        id: u.id,
        email: u.email.toLowerCase(),
        passwordHash: passwordHashes.get(u.id)!,
        name: u.name,
        phone: u.phone ?? null,
        role: u.role,
        vendorId: u.vendorId ?? null,
        avatarUrl: u.avatarUrl ?? null,
        createdAt: new Date(u.createdAt),
      })),
      ...[...reviewers.entries()].map(([id, name]) => ({
        id,
        email: `reviewer.${id.slice(0, 8)}@echargex.demo`,
        passwordHash: DISABLED_PASSWORD_HASH,
        name,
        phone: null,
        role: 'DRIVER' as const,
        vendorId: null,
        avatarUrl: null,
      })),
    ];
    for (const batch of chunks(userRows)) {
      await tx
        .insert(users)
        .values(batch)
        .onConflictDoUpdate({
          target: users.id,
          set: {
            email: sql`excluded.email`,
            passwordHash: sql`excluded.password_hash`,
            name: sql`excluded.name`,
            phone: sql`excluded.phone`,
            role: sql`excluded.role`,
            vendorId: sql`excluded.vendor_id`,
            deletedAt: sql`NULL`,
          },
        });
    }

    const vehicleRows = dataset.users.flatMap((u) =>
      u.vehicles.map((v) => ({
        id: v.id,
        userId: u.id,
        make: v.make,
        model: v.model,
        nickname: v.nickname ?? null,
        batteryKwh: v.batteryKwh ?? null,
        connectorTypes: v.connectorTypes,
        isPrimary: v.isPrimary,
      })),
    );
    if (vehicleRows.length) {
      await tx
        .insert(vehicles)
        .values(vehicleRows)
        .onConflictDoUpdate({
          target: vehicles.id,
          set: {
            make: sql`excluded.make`,
            model: sql`excluded.model`,
            nickname: sql`excluded.nickname`,
            batteryKwh: sql`excluded.battery_kwh`,
            connectorTypes: sql`excluded.connector_types`,
            isPrimary: sql`excluded.is_primary`,
          },
        });
    }

    for (const batch of chunks(dataset.stations)) {
      await tx
        .insert(stations)
        .values(
          batch.map((s) => ({
            id: s.id,
            vendorId: s.vendorId,
            name: s.name,
            description: s.description ?? null,
            addressLine1: s.address.line1,
            addressLine2: s.address.line2 ?? null,
            city: s.address.city,
            state: s.address.state,
            postalCode: s.address.postalCode,
            country: s.address.country,
            lat: s.location.lat,
            lng: s.location.lng,
            timeZone,
            openingHours: s.openingHours,
            amenities: s.amenities,
            accessType: s.accessType,
            parkingFee: s.parkingFee,
            parkingNotes: s.parkingNotes ?? null,
            phone: s.phone ?? null,
            photos: s.photos,
            isPublished: s.isPublished,
            isVerified: s.isVerified,
            createdAt: new Date(s.createdAt),
            updatedAt: new Date(s.updatedAt),
          })),
        )
        .onConflictDoUpdate({
          target: stations.id,
          set: {
            vendorId: sql`excluded.vendor_id`,
            name: sql`excluded.name`,
            description: sql`excluded.description`,
            addressLine1: sql`excluded.address_line1`,
            addressLine2: sql`excluded.address_line2`,
            city: sql`excluded.city`,
            state: sql`excluded.state`,
            postalCode: sql`excluded.postal_code`,
            country: sql`excluded.country`,
            lat: sql`excluded.lat`,
            lng: sql`excluded.lng`,
            timeZone: sql`excluded.time_zone`,
            openingHours: sql`excluded.opening_hours`,
            amenities: sql`excluded.amenities`,
            accessType: sql`excluded.access_type`,
            parkingFee: sql`excluded.parking_fee`,
            parkingNotes: sql`excluded.parking_notes`,
            phone: sql`excluded.phone`,
            photos: sql`excluded.photos`,
            isPublished: sql`excluded.is_published`,
            isVerified: sql`excluded.is_verified`,
          },
        });
    }

    const connectorRows = dataset.stations.flatMap((s) =>
      s.connectors.map((c, i) => ({
        id: c.id,
        stationId: s.id,
        evseId: c.evseId,
        type: c.type,
        powerType: c.powerType,
        maxPowerKw: c.maxPowerKw,
        status: c.status,
        currency: c.tariff.currency,
        pricePerKwh: c.tariff.pricePerKwh,
        pricePerMinute: c.tariff.pricePerMinute ?? null,
        sessionFee: c.tariff.sessionFee ?? null,
        idleFeePerMinute: c.tariff.idleFeePerMinute ?? null,
        position: i,
        lastStatusAt: new Date(c.lastStatusAt),
      })),
    );
    for (const batch of chunks(connectorRows)) {
      await tx
        .insert(connectors)
        .values(batch)
        .onConflictDoUpdate({
          target: connectors.id,
          set: {
            stationId: sql`excluded.station_id`,
            evseId: sql`excluded.evse_id`,
            type: sql`excluded.type`,
            powerType: sql`excluded.power_type`,
            maxPowerKw: sql`excluded.max_power_kw`,
            status: sql`excluded.status`,
            currency: sql`excluded.currency`,
            pricePerKwh: sql`excluded.price_per_kwh`,
            pricePerMinute: sql`excluded.price_per_minute`,
            sessionFee: sql`excluded.session_fee`,
            idleFeePerMinute: sql`excluded.idle_fee_per_minute`,
            position: sql`excluded.position`,
            lastStatusAt: sql`excluded.last_status_at`,
          },
        });
    }

    for (const batch of chunks(dataset.reviews)) {
      await tx
        .insert(reviews)
        .values(
          batch.map((r) => ({
            id: r.id,
            stationId: r.stationId,
            userId: r.userId,
            rating: r.rating,
            comment: r.comment ?? null,
            connectorType: r.connectorType ?? null,
            chargedSuccessfully: r.chargedSuccessfully ?? null,
            vendorReplyMessage: r.vendorReply?.message ?? null,
            vendorReplyAt: r.vendorReply ? new Date(r.vendorReply.createdAt) : null,
            createdAt: new Date(r.createdAt),
            updatedAt: new Date(r.createdAt),
          })),
        )
        .onConflictDoUpdate({
          target: [reviews.userId, reviews.stationId],
          set: {
            rating: sql`excluded.rating`,
            comment: sql`excluded.comment`,
            connectorType: sql`excluded.connector_type`,
            chargedSuccessfully: sql`excluded.charged_successfully`,
            vendorReplyMessage: sql`excluded.vendor_reply_message`,
            vendorReplyAt: sql`excluded.vendor_reply_at`,
          },
        });
    }

    // Rating aggregates are always derived from reviews (single source of truth).
    await tx.execute(sql`
      UPDATE stations s SET rating_avg = COALESCE(a.avg, 0), rating_count = COALESCE(a.cnt, 0)
      FROM (SELECT st.id, round(avg(r.rating)::numeric, 1)::real AS avg, count(r.id)::int AS cnt
            FROM stations st LEFT JOIN reviews r ON r.station_id = st.id GROUP BY st.id) a
      WHERE a.id = s.id`);
    await tx.execute(sql`
      UPDATE vendors v SET rating_avg = COALESCE(a.avg, 0), rating_count = COALESCE(a.cnt, 0)
      FROM (SELECT vd.id, round(avg(r.rating)::numeric, 1)::real AS avg, count(r.id)::int AS cnt
            FROM vendors vd LEFT JOIN stations st ON st.vendor_id = vd.id LEFT JOIN reviews r ON r.station_id = st.id
            GROUP BY vd.id) a
      WHERE a.id = v.id`);
  });

  return {
    vendors: dataset.vendors.length,
    stations: dataset.stations.length,
    connectors: connectorRows(dataset),
    reviews: dataset.reviews.length,
    users: dataset.users.length + reviewers.size,
  };
}

const connectorRows = (d: SeedDataset): number => d.stations.reduce((n, s) => n + s.connectors.length, 0);

export async function seedFromUrl(
  databaseUrl: string,
  dataset: SeedDataset,
  opts: { timeZone?: string } = {},
): Promise<SeedSummary> {
  const pool = new Pool({ connectionString: databaseUrl, max: 2 });
  try {
    return await seedDatabase(drizzle(pool, { schema }), dataset, opts);
  } finally {
    await pool.end();
  }
}
