import {
  buildPayouts,
  computePlatformRevenue,
  computeVendorEarnings,
  type LedgerEntry,
  type Payout,
  type PlatformRevenue,
  type UpdateVendorCommissionRequest,
  type Vendor,
  type VendorEarnings,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { DRIZZLE, type Database } from '../../database/database.types';
import { ledgerEntries, partnerServices, vendors } from '../../database/schema';
import { AuditService } from '../audit/audit.service';
import { toVendor } from '../vendors/vendors.mapper';
import { VendorsRepository } from '../vendors/vendors.repository';
import { toLedgerEntry } from './commerce.mapper';
import { aggregateEntry, periodStart } from './money';

/** SUM over bigint → numeric (string from pg); normalise to a JS number. */
const sumOf = (col: unknown) => sql<number>`COALESCE(SUM(${col}), 0)`.mapWith(Number);
const utcDay = sql<string>`to_char(${ledgerEntries.occurredAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
/** Monday 00:00 UTC of the entry's week, epoch ms (= shared `weekStartUtc`). */
const utcWeekMs =
  sql<number>`(extract(epoch from date_trunc('week', ${ledgerEntries.occurredAt} AT TIME ZONE 'UTC')) * 1000)::float8`.mapWith(
    Number,
  );

/**
 * Partner earnings, payouts and platform revenue. The figures are produced by the shared
 * `computeVendorEarnings` / `computePlatformRevenue` / `buildPayouts` (the mobile demo backend uses the
 * same functions) fed with per-day and per-week SQL aggregates of the ledger, so the database does the
 * heavy lifting and the semantics stay identical:
 *  - payouts are derived per partner per Monday–Sunday UTC week (PAID after the following Tuesday 10:00 UTC,
 *    otherwise SCHEDULED); `pendingPayoutMinor` / `payoutsDueMinor` = SCHEDULED payouts;
 *  - `paidOutMinor` = PAID payouts paid within the period.
 */
@Injectable()
export class FinanceService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly vendorsRepo: VendorsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Per-(vendor, UTC day) ledger aggregates within the period, shaped as ledger entries. */
  private async dailyAggregates(from: Date, now: Date, vendorId?: string): Promise<LedgerEntry[]> {
    const rows = await this.db
      .select({
        vendorId: ledgerEntries.vendorId,
        date: utcDay,
        currency: sql<string>`min(${ledgerEntries.currency})`,
        grossMinor: sumOf(ledgerEntries.grossMinor),
        commissionMinor: sumOf(ledgerEntries.commissionMinor),
        taxOnCommissionMinor: sumOf(ledgerEntries.taxOnCommissionMinor),
        netMinor: sumOf(ledgerEntries.netMinor),
      })
      .from(ledgerEntries)
      .where(
        and(
          gte(ledgerEntries.occurredAt, from),
          lte(ledgerEntries.occurredAt, now),
          vendorId ? eq(ledgerEntries.vendorId, vendorId) : undefined,
        ),
      )
      .groupBy(ledgerEntries.vendorId, utcDay);
    return rows.map((r) => aggregateEntry(r.vendorId, `${r.date}T00:00:00.000Z`, r.currency, r));
  }

  /** Paid transactions (refunds excluded) in the period. */
  private async transactionCount(from: Date, now: Date, vendorId?: string): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(ledgerEntries)
      .where(
        and(
          gte(ledgerEntries.occurredAt, from),
          lte(ledgerEntries.occurredAt, now),
          sql`${ledgerEntries.kind} <> 'REFUND'`,
          vendorId ? eq(ledgerEntries.vendorId, vendorId) : undefined,
        ),
      );
    return r?.n ?? 0;
  }

  /** Weekly payouts derived from the ledger (shared `buildPayouts` over per-week net aggregates). */
  async derivedPayouts(now: Date, vendorId?: string): Promise<Payout[]> {
    const rows = await this.db
      .select({
        vendorId: ledgerEntries.vendorId,
        weekMs: utcWeekMs,
        currency: sql<string>`min(${ledgerEntries.currency})`,
        netMinor: sumOf(ledgerEntries.netMinor),
      })
      .from(ledgerEntries)
      .where(and(lte(ledgerEntries.occurredAt, now), vendorId ? eq(ledgerEntries.vendorId, vendorId) : undefined))
      .groupBy(ledgerEntries.vendorId, utcWeekMs);
    return buildPayouts(
      rows.map((r) =>
        aggregateEntry(r.vendorId, new Date(r.weekMs).toISOString(), r.currency, { netMinor: r.netMinor }),
      ),
      now.getTime(),
    );
  }

  async earnings(vendorId: string, days: number): Promise<VendorEarnings> {
    const vendor = await this.vendorsRepo.findById(vendorId);
    if (!vendor) throw Errors.notFound('Vendor', vendorId);
    const now = new Date();
    const from = periodStart(days, now);
    const [daily, payouts, transactions, recentRows] = await Promise.all([
      this.dailyAggregates(from, now, vendorId),
      this.derivedPayouts(now, vendorId),
      this.transactionCount(from, now, vendorId),
      this.db
        .select()
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.vendorId, vendorId), lte(ledgerEntries.occurredAt, now)))
        .orderBy(desc(ledgerEntries.occurredAt), desc(ledgerEntries.id))
        .limit(20),
    ]);
    const recent = recentRows.map(toLedgerEntry);
    const base = computeVendorEarnings(vendor, daily, payouts, days, now.getTime());
    return { ...base, currency: recent[0]?.currency ?? base.currency, transactions, recent };
  }

  async payouts(vendorId: string): Promise<Payout[]> {
    return this.derivedPayouts(new Date(), vendorId);
  }

  async revenue(days: number): Promise<PlatformRevenue> {
    const now = new Date();
    const from = periodStart(days, now);
    const [daily, payouts, transactions, vendorRows] = await Promise.all([
      this.dailyAggregates(from, now),
      this.derivedPayouts(now),
      this.transactionCount(from, now),
      this.db.select().from(vendors),
    ]);
    const all = vendorRows.map((v) => toVendor(v, 0));
    return { ...computePlatformRevenue(all, daily, payouts, days, now.getTime()), transactions };
  }

  /** Changes a partner's plan / negotiated rate (audited). Omitted or null override = plan rate. */
  async setCommission(admin: AuthUser, vendorId: string, req: UpdateVendorCommissionRequest): Promise<Vendor> {
    const override = typeof req.rateOverridePct === 'number' ? req.rateOverridePct : null;
    const row = await this.db.transaction(async (tx) => {
      const current = await this.vendorsRepo.findById(vendorId, tx);
      if (!current) throw Errors.notFound('Vendor', vendorId);
      const updated = await this.vendorsRepo.update(
        vendorId,
        { commissionPlan: req.plan, commissionRateOverridePct: override },
        tx,
      );
      await this.audit.record(
        {
          actor: { type: 'USER', id: admin.id },
          action: 'vendor.commission_changed',
          entityType: 'vendor',
          entityId: vendorId,
          metadata: {
            from: { plan: current.commissionPlan, rateOverridePct: current.commissionRateOverridePct },
            to: { plan: req.plan, rateOverridePct: override },
          },
        },
        tx,
      );
      return updated!;
    });
    const [stationCounts, [services]] = await Promise.all([
      this.vendorsRepo.stationCounts([vendorId], false),
      this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(partnerServices)
        .where(and(eq(partnerServices.vendorId, vendorId), eq(partnerServices.isPublished, true))),
    ]);
    return toVendor(row, stationCounts.get(vendorId) ?? 0, services?.n ?? 0);
  }
}
