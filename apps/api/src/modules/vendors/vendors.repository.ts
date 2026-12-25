import { type VendorStatus } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { partnerServices, reviews, stations, vendors, type VendorRow } from '../../database/schema';

export type VendorInsert = typeof vendors.$inferInsert;

@Injectable()
export class VendorsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string, executor: Executor = this.db): Promise<VendorRow | undefined> {
    const [row] = await executor.select().from(vendors).where(eq(vendors.id, id));
    return row;
  }

  async findStatus(id: string): Promise<VendorStatus | undefined> {
    const [row] = await this.db.select({ status: vendors.status }).from(vendors).where(eq(vendors.id, id));
    return row?.status;
  }

  async list(status?: VendorStatus[]): Promise<VendorRow[]> {
    return this.db
      .select()
      .from(vendors)
      .where(status?.length ? inArray(vendors.status, status) : undefined)
      .orderBy(asc(vendors.name), asc(vendors.id));
  }

  /** Station counts per vendor (all or published only). */
  async stationCounts(vendorIds: string[], publishedOnly: boolean): Promise<Map<string, number>> {
    if (!vendorIds.length) return new Map();
    const rows = await this.db
      .select({ vendorId: stations.vendorId, n: sql<number>`count(*)::int` })
      .from(stations)
      .where(and(inArray(stations.vendorId, vendorIds), publishedOnly ? eq(stations.isPublished, true) : undefined))
      .groupBy(stations.vendorId);
    return new Map(rows.map((r) => [r.vendorId, r.n]));
  }

  /** Marketplace service counts per vendor (all or published only). */
  async serviceCounts(vendorIds: string[], publishedOnly: boolean): Promise<Map<string, number>> {
    if (!vendorIds.length) return new Map();
    const rows = await this.db
      .select({ vendorId: partnerServices.vendorId, n: sql<number>`count(*)::int` })
      .from(partnerServices)
      .where(
        and(
          inArray(partnerServices.vendorId, vendorIds),
          publishedOnly ? eq(partnerServices.isPublished, true) : undefined,
        ),
      )
      .groupBy(partnerServices.vendorId);
    return new Map(rows.map((r) => [r.vendorId, r.n]));
  }

  async insert(tx: Executor, values: VendorInsert): Promise<VendorRow> {
    const [row] = await tx.insert(vendors).values(values).returning();
    return row!;
  }

  async update(
    id: string,
    values: Partial<VendorInsert>,
    executor: Executor = this.db,
  ): Promise<VendorRow | undefined> {
    const [row] = await executor.update(vendors).set(values).where(eq(vendors.id, id)).returning();
    return row;
  }

  async partyIdsInUse(candidates: string[], executor: Executor = this.db): Promise<Set<string>> {
    if (!candidates.length) return new Set();
    const rows = await executor
      .select({ p: vendors.ocpiPartyId })
      .from(vendors)
      .where(inArray(vendors.ocpiPartyId, candidates));
    return new Set(rows.map((r) => r.p).filter((p): p is string => !!p));
  }

  async taxIdExists(taxId: string, excludeId?: string, executor: Executor = this.db): Promise<boolean> {
    const rows = await executor.select({ id: vendors.id }).from(vendors).where(eq(vendors.taxId, taxId));
    return rows.some((r) => r.id !== excludeId);
  }

  /** Recomputes the vendor's rating aggregate over all reviews of all its stations. */
  async recomputeRating(vendorId: string, executor: Executor = this.db): Promise<void> {
    await executor.execute(sql`
      UPDATE ${vendors} v SET
        rating_avg = COALESCE(agg.avg, 0),
        rating_count = COALESCE(agg.cnt, 0)
      FROM (
        SELECT round(avg(r.rating)::numeric, 1)::real AS avg, count(*)::int AS cnt
        FROM ${reviews} r JOIN ${stations} s ON s.id = r.station_id
        WHERE s.vendor_id = ${vendorId}
      ) agg
      WHERE v.id = ${vendorId}`);
  }
}
