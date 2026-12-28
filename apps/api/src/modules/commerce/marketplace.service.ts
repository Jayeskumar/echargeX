import {
  DEFAULT_COMMISSION_PLANS,
  type CommissionPlan,
  type Paginated,
  type PartnerService,
  type ServiceInput,
  type ServiceReview,
  type ServiceSearchQuery,
  type VendorStatus,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { toPage } from '../../common/dto/pagination.dto';
import { DRIZZLE, type Database } from '../../database/database.types';
import { partnerServices, serviceReviews, vendors } from '../../database/schema';
import { AuditService } from '../audit/audit.service';
import { escapeLike } from '../stations/search-params';
import { recomputeVendorRating } from '../vendors/vendor-rating';
import { toPartnerService, toServiceReview } from './commerce.mapper';

@Injectable()
export class MarketplaceService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  plans(): CommissionPlan[] {
    return Object.values(DEFAULT_COMMISSION_PLANS);
  }

  /**
   * Published services of APPROVED partners (mobile demo backend semantics): with lat/lng every result gets
   * `distanceKm` (0.1 km) and results are sorted by distance (no location last); `radiusKm` additionally keeps
   * only located services within the radius. Without a point: rating, then review count, then title.
   */
  async search(q: ServiceSearchQuery): Promise<Paginated<PartnerService>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const point =
      typeof q.lat === 'number' && typeof q.lng === 'number'
        ? sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`
        : undefined;
    const pattern = q.q?.trim() ? `%${escapeLike(q.q.trim())}%` : undefined;
    const where = and(
      eq(partnerServices.isPublished, true),
      eq(vendors.status, 'APPROVED'),
      q.category ? eq(partnerServices.category, q.category) : undefined,
      pattern
        ? or(
            ilike(partnerServices.title, pattern),
            ilike(partnerServices.description, pattern),
            ilike(partnerServices.serviceArea, pattern),
            ilike(vendors.name, pattern),
          )
        : undefined,
      point && q.radiusKm !== undefined
        ? sql`ST_DWithin(${partnerServices.geog}, ${point}, ${q.radiusKm * 1000})`
        : undefined,
    );
    const distance = point
      ? sql<number | null>`ST_Distance(${partnerServices.geog}, ${point})`.mapWith((v: unknown) =>
          v === null ? null : Number(v),
        )
      : sql<null>`NULL`;
    const order: SQL[] = point
      ? [sql`ST_Distance(${partnerServices.geog}, ${point}) ASC NULLS LAST`]
      : [desc(partnerServices.ratingAvg), desc(partnerServices.ratingCount)];
    const rows = await this.db
      .select({
        s: partnerServices,
        vendorName: vendors.name,
        brandColor: vendors.brandColor,
        distanceM: distance,
        total: sql<number>`(count(*) OVER ())::int`,
      })
      .from(partnerServices)
      .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
      .where(where)
      .orderBy(...order, asc(partnerServices.title), asc(partnerServices.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    let total = rows[0]?.total;
    if (total === undefined) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(partnerServices)
        .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
        .where(where);
      total = c?.n ?? 0;
    }
    return toPage(
      rows.map((r) => toPartnerService(r.s, { name: r.vendorName, brandColor: r.brandColor }, r.distanceM)),
      page,
      pageSize,
      total,
    );
  }

  /** Published services of APPROVED partners; the owning partner and platform admins also see drafts. */
  async getPublic(id: string, viewer?: AuthUser): Promise<PartnerService> {
    const [r] = await this.db
      .select({ s: partnerServices, vendorName: vendors.name, brandColor: vendors.brandColor, status: vendors.status })
      .from(partnerServices)
      .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
      .where(eq(partnerServices.id, id));
    const privileged =
      !!viewer &&
      (viewer.role === 'PLATFORM_ADMIN' || (viewer.role === 'VENDOR_ADMIN' && viewer.vendorId === r?.s.vendorId));
    if (!r || (!(r.s.isPublished && r.status === 'APPROVED') && !privileged)) throw Errors.notFound('Service', id);
    return toPartnerService(r.s, { name: r.vendorName, brandColor: r.brandColor });
  }

  /** Reviews of a published service of an APPROVED partner, newest first; drafts and unknown ids → 404. */
  async reviews(id: string, page: number, pageSize: number): Promise<Paginated<ServiceReview>> {
    const [svc] = await this.db
      .select({ id: partnerServices.id })
      .from(partnerServices)
      .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
      .where(and(eq(partnerServices.id, id), eq(partnerServices.isPublished, true), eq(vendors.status, 'APPROVED')));
    if (!svc) throw Errors.notFound('Service', id);
    const where = eq(serviceReviews.serviceId, id);
    const rows = await this.db
      .select({ r: serviceReviews, total: sql<number>`(count(*) OVER ())::int` })
      .from(serviceReviews)
      .where(where)
      .orderBy(desc(serviceReviews.createdAt), desc(serviceReviews.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    let total = rows[0]?.total;
    if (total === undefined) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(serviceReviews)
        .where(where);
      total = c?.n ?? 0;
    }
    return toPage(
      rows.map((r) => toServiceReview(r.r)),
      page,
      pageSize,
      total,
    );
  }

  // --- partner side ---------------------------------------------------------------------------

  async listForVendor(vendorId: string): Promise<PartnerService[]> {
    const rows = await this.db
      .select({ s: partnerServices, vendorName: vendors.name, brandColor: vendors.brandColor })
      .from(partnerServices)
      .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
      .where(eq(partnerServices.vendorId, vendorId))
      .orderBy(desc(partnerServices.updatedAt), asc(partnerServices.id));
    return rows.map((r) => toPartnerService(r.s, { name: r.vendorName, brandColor: r.brandColor }));
  }

  async create(
    user: AuthUser,
    vendor: { id: string; status: VendorStatus },
    input: ServiceInput,
  ): Promise<PartnerService> {
    if (input.isPublished && vendor.status !== 'APPROVED') throw Errors.vendorNotApproved(vendor.status);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(partnerServices)
        .values({ vendorId: vendor.id, ...this.columns(input) })
        .returning();
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'service.created',
          entityType: 'partner_service',
          entityId: row!.id,
          metadata: { vendorId: vendor.id, title: input.title, priceMinor: input.priceMinor },
        },
        tx,
      );
      await recomputeVendorRating(tx, vendor.id);
      return this.one(tx, row!.id);
    });
  }

  async update(
    user: AuthUser,
    vendor: { id: string; status: VendorStatus },
    id: string,
    input: ServiceInput,
  ): Promise<PartnerService> {
    if (input.isPublished && vendor.status !== 'APPROVED') throw Errors.vendorNotApproved(vendor.status);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(partnerServices)
        .set({ ...this.columns(input), updatedAt: new Date() })
        .where(and(eq(partnerServices.id, id), eq(partnerServices.vendorId, vendor.id)))
        .returning();
      if (!row) throw Errors.notFound('Service', id);
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'service.updated',
          entityType: 'partner_service',
          entityId: id,
          metadata: { vendorId: vendor.id, priceMinor: input.priceMinor, isPublished: input.isPublished },
        },
        tx,
      );
      // (Un)publishing moves the service's ratings in or out of the partner's overall rating.
      await recomputeVendorRating(tx, vendor.id);
      return this.one(tx, id);
    });
  }

  async remove(user: AuthUser, vendorId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(partnerServices)
        .where(and(eq(partnerServices.id, id), eq(partnerServices.vendorId, vendorId)))
        .returning({ id: partnerServices.id });
      if (!deleted.length) throw Errors.notFound('Service', id);
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'service.deleted',
          entityType: 'partner_service',
          entityId: id,
        },
        tx,
      );
      await recomputeVendorRating(tx, vendorId);
    });
  }

  private columns(input: ServiceInput) {
    return {
      category: input.category,
      title: input.title,
      description: input.description,
      priceMinor: input.priceMinor,
      durationMinutes: input.durationMinutes ?? null,
      serviceArea: input.serviceArea,
      lat: input.location?.lat ?? null,
      lng: input.location?.lng ?? null,
      photoUrl: input.photoUrl ?? null,
      isPublished: input.isPublished,
    };
  }

  private async one(tx: Pick<Database, 'select'>, id: string): Promise<PartnerService> {
    const [r] = await tx
      .select({ s: partnerServices, vendorName: vendors.name, brandColor: vendors.brandColor })
      .from(partnerServices)
      .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
      .where(eq(partnerServices.id, id));
    if (!r) throw Errors.notFound('Service', id);
    return toPartnerService(r.s, { name: r.vendorName, brandColor: r.brandColor });
  }
}
