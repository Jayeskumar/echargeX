import { type ConnectorStatus, type GeoPoint } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayContains, asc, desc, eq, exists, gte, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { connectors, connectorStatusEvents, stations, vendors, type ConnectorRow } from '../../database/schema';
import { type NormalizedSearch, escapeLike } from './search-params';
import { type StationRecord, type StationSearchRecord } from './stations.mapper';

export type StationInsert = typeof stations.$inferInsert;
export type ConnectorInsert = typeof connectors.$inferInsert;
export type StatusSource = (typeof connectorStatusEvents.$inferInsert)['source'];

/** Columns of the station read model (everything except the generated geography column). */
const stationColumns = {
  id: stations.id,
  vendorId: stations.vendorId,
  vendorName: vendors.name,
  name: stations.name,
  description: stations.description,
  addressLine1: stations.addressLine1,
  addressLine2: stations.addressLine2,
  city: stations.city,
  state: stations.state,
  postalCode: stations.postalCode,
  country: stations.country,
  lat: stations.lat,
  lng: stations.lng,
  timeZone: stations.timeZone,
  openingHours: stations.openingHours,
  amenities: stations.amenities,
  accessType: stations.accessType,
  parkingFee: stations.parkingFee,
  parkingNotes: stations.parkingNotes,
  phone: stations.phone,
  photos: stations.photos,
  ratingAvg: stations.ratingAvg,
  ratingCount: stations.ratingCount,
  isPublished: stations.isPublished,
  isVerified: stations.isVerified,
  createdAt: stations.createdAt,
  updatedAt: stations.updatedAt,
};

const geoPoint = (p: GeoPoint): SQL =>
  sql`ST_SetSRID(ST_MakePoint(${p.lng}::double precision, ${p.lat}::double precision), 4326)::geography`;

const distanceKmExpr = (p?: GeoPoint): SQL<number> =>
  p
    ? sql<number>`(ST_Distance(${stations.geog}, ${geoPoint(p)}) / 1000.0)::double precision`
    : sql<number>`0::double precision`;

const isOpenNowExpr = (): SQL<boolean> =>
  sql<boolean>`ecx_is_open(${stations.openingHours}, ${stations.timeZone}, now())`;

/** Stations drivers may see: published listings of APPROVED vendors (suspension hides everything). */
export const publicVisibility = (): SQL => sql`(${stations.isPublished} = true AND ${vendors.status} = 'APPROVED')`;

@Injectable()
export class StationsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /**
   * Geo + attribute search. All filtering, sorting and pagination happens in PostgreSQL:
   *  - radius via ST_DWithin on a GiST-indexed geography column
   *  - connector filters (type / min power / available) must be satisfied by the *same* connector
   *  - opening hours evaluated in the station's own time zone (ecx_is_open)
   */
  async search(q: NormalizedSearch): Promise<{ rows: StationSearchRecord[]; total: number }> {
    const agg = this.db
      .select({
        maxPowerKw: sql<number>`coalesce(max(${connectors.maxPowerKw}), 0)::double precision`.as('agg_max_power_kw'),
        minPrice: sql<number | null>`min(${connectors.pricePerKwh})::double precision`.as('agg_min_price'),
      })
      .from(connectors)
      .where(eq(connectors.stationId, stations.id))
      .as('agg');

    const distance = distanceKmExpr(q.center);
    const where: SQL[] = [
      publicVisibility(),
      sql`ST_DWithin(${stations.geog}, ${geoPoint(q.center)}, ${q.radiusKm * 1000}::double precision)`,
    ];

    if (q.text) {
      const pattern = `%${escapeLike(q.text)}%`;
      where.push(
        or(
          ilike(stations.name, pattern),
          ilike(vendors.name, pattern),
          ilike(stations.city, pattern),
          ilike(stations.addressLine1, pattern),
          ilike(stations.addressLine2, pattern),
          ilike(stations.postalCode, pattern),
        )!,
      );
    }

    const connectorConds: SQL[] = [];
    if (q.connectorTypes) connectorConds.push(inArray(connectors.type, q.connectorTypes));
    if (q.minPowerKw !== undefined) connectorConds.push(gte(connectors.maxPowerKw, q.minPowerKw));
    if (q.availableOnly) connectorConds.push(eq(connectors.status, 'AVAILABLE'));
    if (connectorConds.length) {
      where.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(connectors)
            .where(and(eq(connectors.stationId, stations.id), ...connectorConds)),
        ),
      );
    }
    if (q.openNow) where.push(isOpenNowExpr());
    if (q.twentyFourSevenOnly) where.push(sql`(${stations.openingHours}->>'twentyFourSeven')::boolean IS TRUE`);
    if (q.vendorIds) where.push(inArray(stations.vendorId, q.vendorIds));
    if (q.amenities) where.push(arrayContains(stations.amenities, q.amenities));
    if (q.minRating !== undefined) where.push(gte(stations.ratingAvg, q.minRating));
    if (q.freeParkingOnly) where.push(eq(stations.parkingFee, false));

    const orderBy: SQL[] = (() => {
      switch (q.sort) {
        case 'POWER':
          return [desc(agg.maxPowerKw), asc(distance), asc(stations.id)];
        case 'PRICE':
          return [sql`${agg.minPrice} ASC NULLS LAST`, asc(distance), asc(stations.id)];
        case 'RATING':
          return [desc(stations.ratingAvg), desc(stations.ratingCount), asc(distance), asc(stations.id)];
        case 'DISTANCE':
        default:
          return [asc(distance), asc(stations.id)];
      }
    })();

    const rows = await this.db
      .select({
        ...stationColumns,
        distanceKm: distance,
        isOpenNow: isOpenNowExpr(),
        total: sql<number>`(count(*) OVER ())::int`,
      })
      .from(stations)
      .innerJoin(vendors, eq(vendors.id, stations.vendorId))
      .leftJoinLateral(agg, sql`true`)
      .where(and(...where))
      .orderBy(...orderBy)
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);

    let total = rows[0]?.total ?? 0;
    if (rows.length === 0 && q.page > 1) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(stations)
        .innerJoin(vendors, eq(vendors.id, stations.vendorId))
        .where(and(...where));
      total = c?.n ?? 0;
    }
    return { rows: rows.map(({ total: _t, ...r }) => r), total };
  }

  /** Station read models by id, optionally restricted to publicly visible ones / one vendor. */
  async findRecords(
    ids: string[],
    opts: { publicOnly: boolean; vendorId?: string; center?: GeoPoint },
    executor: Executor = this.db,
  ): Promise<StationSearchRecord[]> {
    if (!ids.length) return [];
    const where: SQL[] = [inArray(stations.id, ids)];
    if (opts.publicOnly) where.push(publicVisibility());
    if (opts.vendorId) where.push(eq(stations.vendorId, opts.vendorId));
    return executor
      .select({ ...stationColumns, distanceKm: distanceKmExpr(opts.center), isOpenNow: isOpenNowExpr() })
      .from(stations)
      .innerJoin(vendors, eq(vendors.id, stations.vendorId))
      .where(and(...where));
  }

  async listByVendor(vendorId: string, page?: { limit: number; offset: number }): Promise<StationRecord[]> {
    const q = this.db
      .select(stationColumns)
      .from(stations)
      .innerJoin(vendors, eq(vendors.id, stations.vendorId))
      .where(eq(stations.vendorId, vendorId))
      .orderBy(desc(stations.createdAt), asc(stations.id));
    return page ? q.limit(page.limit).offset(page.offset) : q;
  }

  async countByVendor(vendorId: string): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(stations)
      .where(eq(stations.vendorId, vendorId));
    return r?.n ?? 0;
  }

  async findConnectors(stationIds: string[], executor: Executor = this.db): Promise<ConnectorRow[]> {
    if (!stationIds.length) return [];
    return executor
      .select()
      .from(connectors)
      .where(inArray(connectors.stationId, stationIds))
      .orderBy(asc(connectors.stationId), asc(connectors.position), asc(connectors.createdAt));
  }

  async findOwner(
    stationId: string,
    executor: Executor = this.db,
  ): Promise<{ vendorId: string; isPublished: boolean } | undefined> {
    const [r] = await executor
      .select({ vendorId: stations.vendorId, isPublished: stations.isPublished })
      .from(stations)
      .where(eq(stations.id, stationId));
    return r;
  }

  async isPubliclyVisible(stationId: string, executor: Executor = this.db): Promise<boolean> {
    const [r] = await executor
      .select({ id: stations.id })
      .from(stations)
      .innerJoin(vendors, eq(vendors.id, stations.vendorId))
      .where(and(eq(stations.id, stationId), publicVisibility()));
    return !!r;
  }

  async insertStation(tx: Executor, values: StationInsert): Promise<string> {
    const [r] = await tx.insert(stations).values(values).returning({ id: stations.id });
    return r!.id;
  }

  async updateStation(tx: Executor, id: string, values: Partial<StationInsert>): Promise<void> {
    await tx.update(stations).set(values).where(eq(stations.id, id));
  }

  async deleteStation(tx: Executor, id: string): Promise<boolean> {
    const r = await tx.delete(stations).where(eq(stations.id, id)).returning({ id: stations.id });
    return r.length > 0;
  }

  async insertConnectors(tx: Executor, values: ConnectorInsert[]): Promise<ConnectorRow[]> {
    if (!values.length) return [];
    return tx.insert(connectors).values(values).returning();
  }

  async updateConnector(tx: Executor, id: string, values: Partial<ConnectorInsert>): Promise<void> {
    await tx.update(connectors).set(values).where(eq(connectors.id, id));
  }

  async deleteConnectors(tx: Executor, ids: string[]): Promise<void> {
    if (ids.length) await tx.delete(connectors).where(inArray(connectors.id, ids));
  }

  async evseIdsInUse(evseIds: string[], executor: Executor = this.db): Promise<{ evseId: string; id: string }[]> {
    if (!evseIds.length) return [];
    return executor
      .select({ evseId: connectors.evseId, id: connectors.id })
      .from(connectors)
      .where(inArray(connectors.evseId, evseIds));
  }

  /** Connector lookup scoped to a vendor (by connector id [+ station] or by EVSE id). */
  async findVendorConnector(
    vendorId: string,
    by: { id: string; stationId?: string } | { evseId: string },
    executor: Executor = this.db,
  ): Promise<ConnectorRow | undefined> {
    const conds: SQL[] = [eq(stations.vendorId, vendorId)];
    if ('evseId' in by) conds.push(eq(connectors.evseId, by.evseId));
    else {
      conds.push(eq(connectors.id, by.id));
      if (by.stationId) conds.push(eq(connectors.stationId, by.stationId));
    }
    const [row] = await executor
      .select({ connector: connectors })
      .from(connectors)
      .innerJoin(stations, eq(stations.id, connectors.stationId))
      .where(and(...conds));
    return row?.connector;
  }

  async findVendorConnectorsByEvse(
    vendorId: string,
    evseIds: string[],
    executor: Executor = this.db,
  ): Promise<ConnectorRow[]> {
    if (!evseIds.length) return [];
    const rows = await executor
      .select({ connector: connectors })
      .from(connectors)
      .innerJoin(stations, eq(stations.id, connectors.stationId))
      .where(and(inArray(connectors.evseId, evseIds), eq(stations.vendorId, vendorId)));
    return rows.map((r) => r.connector);
  }

  /** Updates a connector's live status and appends to the status history. */
  async setConnectorStatus(
    tx: Executor,
    connectorId: string,
    status: ConnectorStatus,
    at: Date,
    source: StatusSource,
  ): Promise<ConnectorRow> {
    const [row] = await tx
      .update(connectors)
      .set({ status, lastStatusAt: at })
      .where(eq(connectors.id, connectorId))
      .returning();
    await tx.insert(connectorStatusEvents).values({ connectorId, status, source, occurredAt: at });
    return row!;
  }
}
