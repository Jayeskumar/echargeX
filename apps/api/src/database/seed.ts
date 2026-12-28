import { type PayoutAccount, type SeedDataset, type ServiceReview } from '@echargex/shared';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hashPassword } from '../common/security/password';
import { recomputeVendorRating } from '../modules/vendors/vendor-rating';
import { type Database } from './database.types';
import * as schema from './schema';
import {
  chargingSessions,
  connectors,
  ledgerEntries,
  partnerServices,
  payouts,
  reviews,
  serviceBookings,
  serviceReviews,
  stations,
  users,
  vehicles,
  vendorPayoutAccounts,
  vendors,
  walletTransactions,
  wallets,
} from './schema';
import { type PoolConfig } from 'pg';
import { pgSslFromEnv } from './ssl';

/**
 * Commerce collections of the shared dataset; optional so older dataset builds still seed. Partner accounts
 * (`payoutAccounts`, `serviceReviews`) are declared against the contract types so this compiles whether or not
 * the dataset build in use already has them.
 */
type CommerceCollections = Pick<
  SeedDataset,
  'customers' | 'services' | 'wallets' | 'walletTransactions' | 'sessions' | 'bookings' | 'ledger' | 'payouts'
> & { payoutAccounts: PayoutAccount[]; serviceReviews: ServiceReview[] };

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
  services: number;
  walletTransactions: number;
  sessions: number;
  bookings: number;
  ledgerEntries: number;
  payouts: number;
  serviceReviews: number;
  payoutAccounts: number;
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
  const extra: Partial<CommerceCollections> = dataset;
  let reviewCount = 0;
  const customers = extra.customers ?? [];
  const passwordHashes = new Map<string, string>();
  for (const u of dataset.users) passwordHashes.set(u.id, await hashPassword(u.password));
  // Synthetic customers share one hash (Argon2id is deliberately slow; they are not demo logins).
  const customerHash = customers.length ? await hashPassword(customers[0]!.password) : DISABLED_PASSWORD_HASH;

  // Reviewers referenced by reviews but not part of the demo login accounts.
  const known = new Set([...dataset.users, ...customers].map((u) => u.id));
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
            categories: v.categories?.length ? v.categories : ['CHARGING_NETWORK' as const],
            commissionPlan: v.commissionPlan ?? 'STARTER',
            commissionRateOverridePct: v.commissionRateOverridePct ?? null,
            commissionPlanChangedAt: v.commissionPlanChangedAt ? new Date(v.commissionPlanChangedAt) : null,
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
            categories: sql`excluded.categories`,
            commissionPlan: sql`excluded.commission_plan`,
            commissionRateOverridePct: sql`excluded.commission_rate_override_pct`,
            commissionPlanChangedAt: sql`excluded.commission_plan_changed_at`,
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
      ...customers.map((u) => ({
        id: u.id,
        email: u.email.toLowerCase(),
        passwordHash: customerHash,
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
    reviewCount = await seedCommerce(tx, extra);

    // Vendor ratings: published stations' reviews + published services, like the API and the demo backend.
    for (const { id } of await tx.select({ id: vendors.id }).from(vendors)) await recomputeVendorRating(tx, id);
  });

  return {
    vendors: dataset.vendors.length,
    stations: dataset.stations.length,
    connectors: connectorRows(dataset),
    reviews: dataset.reviews.length,
    users: dataset.users.length + customers.length + reviewers.size,
    services: extra.services?.length ?? 0,
    walletTransactions: extra.walletTransactions?.length ?? 0,
    sessions: extra.sessions?.length ?? 0,
    bookings: extra.bookings?.length ?? 0,
    ledgerEntries: extra.ledger?.length ?? 0,
    payouts: extra.payouts?.length ?? 0,
    serviceReviews: reviewCount,
    payoutAccounts: extra.payoutAccounts?.length ?? 0,
  };
}

type SeedTx = Parameters<Parameters<Database['transaction']>[0]>[0];
const date = (v: string | undefined): Date | null => (v ? new Date(v) : null);

/**
 * Commerce history. Services are upserted (catalogue) except their rating, which drivers' reviews move;
 * money rows (wallets, transactions, sessions, bookings, ledger, payouts), service reviews and payout
 * accounts are insert-only so re-seeding never rewrites balances, history or partner settings created
 * through the API. Returns the number of service reviews in the dataset.
 */
async function seedCommerce(tx: SeedTx, d: Partial<CommerceCollections>): Promise<number> {
  for (const batch of chunks(d.services ?? [])) {
    await tx
      .insert(partnerServices)
      .values(
        batch.map((s) => ({
          id: s.id,
          vendorId: s.vendorId,
          category: s.category,
          title: s.title,
          description: s.description,
          priceMinor: s.priceMinor,
          currency: s.currency,
          durationMinutes: s.durationMinutes ?? null,
          serviceArea: s.serviceArea,
          lat: s.location?.lat ?? null,
          lng: s.location?.lng ?? null,
          photoUrl: s.photoUrl ?? null,
          ratingAvg: s.rating.average,
          ratingCount: s.rating.count,
          isPublished: s.isPublished,
          createdAt: new Date(s.createdAt),
          updatedAt: new Date(s.updatedAt),
        })),
      )
      .onConflictDoUpdate({
        target: partnerServices.id,
        set: {
          vendorId: sql`excluded.vendor_id`,
          category: sql`excluded.category`,
          title: sql`excluded.title`,
          description: sql`excluded.description`,
          priceMinor: sql`excluded.price_minor`,
          durationMinutes: sql`excluded.duration_minutes`,
          serviceArea: sql`excluded.service_area`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          photoUrl: sql`excluded.photo_url`,
          isPublished: sql`excluded.is_published`,
        },
      });
  }

  for (const batch of chunks(d.wallets ?? [])) {
    await tx
      .insert(wallets)
      .values(
        batch.map((w) => ({
          userId: w.userId,
          balanceMinor: w.balanceMinor,
          currency: w.currency,
          rewardPoints: w.rewardPoints,
          updatedAt: new Date(w.updatedAt),
        })),
      )
      .onConflictDoNothing();
  }

  for (const batch of chunks(d.walletTransactions ?? [])) {
    await tx
      .insert(walletTransactions)
      .values(
        batch.map((t) => ({
          id: t.id,
          userId: t.userId,
          type: t.type,
          amountMinor: t.amountMinor,
          currency: t.currency,
          description: t.description,
          referenceKind: t.reference?.kind ?? null,
          referenceId: t.reference?.id ?? null,
          balanceAfterMinor: t.balanceAfterMinor,
          paymentReference: t.type === 'TOP_UP' ? `SIMULATED-SEED-${t.id.slice(0, 8).toUpperCase()}` : null,
          createdAt: new Date(t.createdAt),
        })),
      )
      .onConflictDoNothing();
  }

  for (const batch of chunks(d.sessions ?? [])) {
    await tx
      .insert(chargingSessions)
      .values(
        batch.map((s) => ({
          id: s.id,
          userId: s.userId,
          vendorId: s.vendorId,
          stationId: s.stationId,
          connectorId: s.connectorId,
          stationName: s.stationName,
          vendorName: s.vendorName,
          connectorType: s.connectorType,
          evseId: s.evseId,
          maxPowerKw: s.maxPowerKw,
          status: s.status,
          reservedMinutes: s.reservedMinutes,
          reservedUntil: date(s.reservedUntil),
          startedAt: date(s.startedAt),
          endedAt: date(s.endedAt),
          energyKwh: s.energyKwh,
          durationMinutes: s.durationMinutes,
          socGainedPct: s.socGainedPct ?? null,
          tariff: s.tariff,
          cost: s.cost,
          totalMinor: s.cost.totalMinor,
          currency: s.currency,
          paymentStatus: s.paymentStatus,
          createdAt: new Date(s.createdAt),
          updatedAt: new Date(s.updatedAt),
        })),
      )
      .onConflictDoNothing();
  }

  for (const batch of chunks(d.bookings ?? [])) {
    await tx
      .insert(serviceBookings)
      .values(
        batch.map((b) => ({
          id: b.id,
          serviceId: b.serviceId,
          serviceTitle: b.serviceTitle,
          category: b.category,
          vendorId: b.vendorId,
          userId: b.userId,
          scheduledAt: new Date(b.scheduledAt),
          address: b.address ?? null,
          notes: b.notes ?? null,
          status: b.status,
          amountMinor: b.amountMinor,
          currency: b.currency,
          paymentStatus: b.paymentStatus,
          startedAt: date(b.startedAt),
          completedAt: date(b.completedAt),
          cancelledAt: date(b.cancelledAt),
          cancelledBy: b.cancelledBy ?? null,
          // Every refund returns the full amount (older datasets don't carry refundedMinor).
          refundedMinor: b.refundedMinor ?? (b.paymentStatus === 'REFUNDED' ? b.amountMinor : null),
          createdAt: new Date(b.createdAt),
          updatedAt: new Date(b.updatedAt),
        })),
      )
      .onConflictDoNothing();
  }

  // Reviews come from `serviceReviews` and/or `bookings[].review`; the author is the booking's driver.
  const bookingOwner = new Map((d.bookings ?? []).map((b) => [b.id, b.userId]));
  const reviewById = new Map<string, ServiceReview>();
  for (const r of [...(d.serviceReviews ?? []), ...(d.bookings ?? []).flatMap((b) => (b.review ? [b.review] : []))])
    reviewById.set(r.id, r);
  const reviewRows = [...reviewById.values()].flatMap((r) => {
    const userId = bookingOwner.get(r.bookingId);
    return userId
      ? [
          {
            id: r.id,
            bookingId: r.bookingId,
            serviceId: r.serviceId,
            vendorId: r.vendorId,
            userId,
            authorName: r.authorName,
            rating: r.rating,
            comment: r.comment?.trim() || null,
            createdAt: new Date(r.createdAt),
          },
        ]
      : [];
  });
  for (const batch of chunks(reviewRows)) await tx.insert(serviceReviews).values(batch).onConflictDoNothing();

  for (const batch of chunks(d.payoutAccounts ?? [])) {
    await tx
      .insert(vendorPayoutAccounts)
      .values(
        batch.map((a) => ({
          vendorId: a.vendorId,
          method: a.method,
          accountHolderName: a.accountHolderName,
          bankAccountLast4: a.method === 'BANK_ACCOUNT' ? (a.bankAccountLast4 ?? null) : null,
          ifsc: a.method === 'BANK_ACCOUNT' ? (a.ifsc ?? null) : null,
          bankName: a.method === 'BANK_ACCOUNT' ? (a.bankName ?? null) : null,
          upiIdMasked: a.method === 'UPI' ? (a.upiIdMasked ?? null) : null,
          status: a.status,
          // Deterministic stand-in for the payout provider's fund-account id.
          providerReference: `SIMULATED-FA-${a.vendorId.replace(/-/g, '').slice(-12).toUpperCase()}`,
          createdAt: new Date(a.updatedAt),
          updatedAt: new Date(a.updatedAt),
        })),
      )
      .onConflictDoNothing();
  }

  const ledger = d.ledger ?? [];
  if (ledger.length) {
    // Plan/rate at write time are not part of the shared LedgerEntry; derive them from the vendor.
    const terms = new Map(
      (await tx.select({ id: vendors.id, plan: vendors.commissionPlan }).from(vendors)).map((v) => [v.id, v.plan]),
    );
    for (const batch of chunks(ledger)) {
      await tx
        .insert(ledgerEntries)
        .values(
          batch.map((l) => ({
            id: l.id,
            vendorId: l.vendorId,
            kind: l.kind,
            referenceId: l.referenceId,
            description: l.description,
            grossMinor: l.grossMinor,
            commissionMinor: l.commissionMinor,
            taxOnCommissionMinor: l.taxOnCommissionMinor,
            netMinor: l.netMinor,
            plan: terms.get(l.vendorId) ?? 'STARTER',
            ratePct: l.grossMinor !== 0 ? Math.round((l.commissionMinor / l.grossMinor) * 10_000) / 100 : 0,
            currency: l.currency,
            occurredAt: new Date(l.occurredAt),
            createdAt: new Date(l.occurredAt),
          })),
        )
        .onConflictDoNothing();
    }
  }

  for (const batch of chunks(d.payouts ?? [])) {
    await tx
      .insert(payouts)
      .values(
        batch.map((p) => ({
          id: p.id,
          vendorId: p.vendorId,
          amountMinor: p.amountMinor,
          currency: p.currency,
          status: p.status,
          periodFrom: new Date(p.periodFrom),
          periodTo: new Date(p.periodTo),
          paidAt: date(p.paidAt),
          reference: p.reference ?? null,
          createdAt: new Date(p.periodTo),
        })),
      )
      .onConflictDoNothing();
  }
  return reviewRows.length;
}

const connectorRows = (d: SeedDataset): number => d.stations.reduce((n, s) => n + s.connectors.length, 0);

export async function seedFromUrl(
  databaseUrl: string,
  dataset: SeedDataset,
  opts: { timeZone?: string; ssl?: PoolConfig['ssl'] } = {},
): Promise<SeedSummary> {
  const pool = new Pool({ connectionString: databaseUrl, max: 2, ssl: opts.ssl ?? pgSslFromEnv() });
  try {
    return await seedDatabase(drizzle(pool, { schema }), dataset, opts);
  } finally {
    await pool.end();
  }
}
