import { ratingFromServices, type RatingSummary } from '@echargex/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { type Executor } from '../../database/database.types';
import { partnerServices, reviews, stations, vendors } from '../../database/schema';
import { round } from '../stations/stations.mapper';

/**
 * A partner's overall rating, as the on-device demo backend computes it (`vendorRatingSummary`): every
 * review of its published stations plus the rating summary of each published service, weighted by review
 * count, via the shared `ratingFromServices` (one decimal). Station reviews enter as one entry per star
 * value, so the sum is exact integer maths like the demo's per-review sum.
 */
export async function vendorRatingOf(executor: Executor, vendorId: string): Promise<RatingSummary> {
  const stars = await executor
    .select({ stars: reviews.rating, n: sql<number>`count(*)::int` })
    .from(reviews)
    .innerJoin(stations, eq(stations.id, reviews.stationId))
    .where(and(eq(stations.vendorId, vendorId), eq(stations.isPublished, true)))
    .groupBy(reviews.rating)
    .orderBy(asc(reviews.rating));
  const services = await executor
    .select({ average: partnerServices.ratingAvg, count: partnerServices.ratingCount })
    .from(partnerServices)
    .where(and(eq(partnerServices.vendorId, vendorId), eq(partnerServices.isPublished, true)))
    .orderBy(asc(partnerServices.createdAt), asc(partnerServices.id));
  return ratingFromServices([
    ...stars.map((s) => ({ rating: { average: s.stars, count: s.n } })),
    // `real` column: use the one-decimal summary the app shows (the demo backend's input).
    ...services.map((s) => ({ rating: { average: round(s.average, 1), count: s.count } })),
  ]);
}

/**
 * Recomputes and stores the vendor's rating aggregate. Call it inside the transaction that changed a
 * station review, a service rating, or what is published. Leaves `updatedAt` alone (not a profile edit).
 */
export async function recomputeVendorRating(executor: Executor, vendorId: string): Promise<RatingSummary> {
  const rating = await vendorRatingOf(executor, vendorId);
  await executor
    .update(vendors)
    .set({ ratingAvg: rating.average, ratingCount: rating.count, updatedAt: sql`${vendors.updatedAt}` })
    .where(eq(vendors.id, vendorId));
  return rating;
}
