/**
 * Seeded driver reviews of completed partner-service bookings (feeds PartnerService.rating).
 * Deterministic per booking: each booking draws from its own PRNG stream, so adding bookings
 * elsewhere in the seed never reshuffles existing reviews.
 */
import { reviewAuthorName, type PartnerService, type ServiceBooking, type ServiceReview } from '../commerce';
import type { RatingSummary } from '../domain';
import { hashString, mulberry32, uuidV4 } from '../ids';
import { SERVICE_REVIEW_COMMENTS, type ServiceReviewTone } from './text';

const MIN_MS = 60_000;
const HOUR_MS = 3_600_000;

/** Share of seeded COMPLETED bookings that carry a review. */
export const SEED_REVIEW_SHARE = 0.45;
/** The demo driver's newest COMPLETED bookings left unrated, so "Rate this service" is demoable. */
export const DEMO_UNREVIEWED_RECENT = 2;

/** Star weights: mostly 4–5, a few 2–3 (index = stars). */
const STAR_WEIGHTS: readonly [stars: number, weight: number][] = [
  [5, 52],
  [4, 33],
  [3, 10],
  [2, 5],
];

const streamFor = (seed: number, bookingId: string) => mulberry32(hashString(`${seed}:service-review:${bookingId}`));

function pickStars(next: () => number): number {
  const total = STAR_WEIGHTS.reduce((n, [, w]) => n + w, 0);
  let r = next() * total;
  for (const [stars, w] of STAR_WEIGHTS) {
    r -= w;
    if (r <= 0) return stars;
  }
  return 5;
}

const toneOf = (stars: number): ServiceReviewTone => (stars >= 4 ? 'positive' : stars === 3 ? 'mixed' : 'negative');

function commentFor(next: () => number, category: ServiceBooking['category'], stars: number): string {
  const tone = toneOf(stars);
  const own = category === 'CHARGING_NETWORK' ? undefined : SERVICE_REVIEW_COMMENTS[category];
  // Mostly category-specific copy, sometimes a generic line.
  const pool = own && next() < 0.8 ? own[tone] : SERVICE_REVIEW_COMMENTS.GENERIC[tone];
  return pool[Math.floor(next() * pool.length)] as string;
}

function buildReview(seed: number, booking: ServiceBooking, nowMs: number, opts: { forceComment?: boolean } = {}): ServiceReview | null {
  if (booking.status !== 'COMPLETED' || !booking.completedAt) return null;
  const next = streamFor(seed, booking.id);
  next(); // the first draw decides selection (see `isSelected`)
  const stars = pickStars(next);
  const completedMs = Date.parse(booking.completedAt);
  const lo = completedMs + 10 * MIN_MS;
  const hi = Math.max(lo, Math.min(completedMs + 72 * HOUR_MS, nowMs - 5 * MIN_MS));
  const createdMs = lo + Math.floor(next() * (hi - lo + 1));
  const review: ServiceReview = {
    id: uuidV4(mulberry32(hashString(`${seed}:service-review-id:${booking.id}`))),
    serviceId: booking.serviceId,
    bookingId: booking.id,
    vendorId: booking.vendorId,
    authorName: reviewAuthorName(booking.userName),
    rating: stars,
    createdAt: new Date(Math.min(createdMs, nowMs)).toISOString(),
  };
  // Unhappy drivers almost always say why; happy ones often just tap the stars.
  const withComment = opts.forceComment || next() < (stars >= 4 ? 0.72 : 0.92);
  if (withComment) review.comment = commentFor(next, booking.category, stars);
  return review;
}

const isSelected = (seed: number, bookingId: string): boolean => streamFor(seed, bookingId)() < SEED_REVIEW_SHARE;

/**
 * Adds a review to ~45% of COMPLETED bookings (sets `booking.review` and bumps `updatedAt`), makes
 * sure each service's rating count covers its seeded reviews, and returns the reviews newest first.
 * The demo driver's two newest completed bookings stay unrated; at least one older one is rated.
 */
export function attachServiceReviews(
  seed: number,
  nowMs: number,
  bookings: ServiceBooking[],
  services: PartnerService[],
  demoDriverId: string | undefined,
): ServiceReview[] {
  const completed = bookings.filter((b) => b.status === 'COMPLETED' && b.completedAt);
  const demoCompleted = completed
    .filter((b) => b.userId === demoDriverId)
    .sort((a, b) => (b.completedAt as string).localeCompare(a.completedAt as string));
  const demoUnrated = new Set(demoCompleted.slice(0, DEMO_UNREVIEWED_RECENT).map((b) => b.id));
  const demoRatable = demoCompleted.slice(DEMO_UNREVIEWED_RECENT);
  const demoForced = demoRatable.length > 0 && !demoRatable.some((b) => isSelected(seed, b.id)) ? demoRatable[0]?.id : undefined;
  const demoNewestRated = demoRatable.find((b) => b.id === demoForced || isSelected(seed, b.id))?.id;

  const reviews: ServiceReview[] = [];
  for (const booking of completed) {
    if (demoUnrated.has(booking.id)) continue;
    if (booking.id !== demoForced && !isSelected(seed, booking.id)) continue;
    const review = buildReview(seed, booking, nowMs, { forceComment: booking.id === demoNewestRated });
    if (!review) continue;
    booking.review = review;
    if (review.createdAt > booking.updatedAt) booking.updatedAt = review.createdAt;
    reviews.push(review);
  }

  // Service summaries are all-time ratings (most of them predate the seeded history); they must at
  // least cover the reviews seeded here.
  const perService = new Map<string, number>();
  for (const r of reviews) perService.set(r.serviceId, (perService.get(r.serviceId) ?? 0) + 1);
  for (const s of services) {
    const n = perService.get(s.id) ?? 0;
    if (s.rating.count < n) s.rating = n > 0 && s.rating.count === 0 ? ratingOf(reviews.filter((r) => r.serviceId === s.id)) : { ...s.rating, count: n };
  }

  return reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

function ratingOf(reviews: Pick<ServiceReview, 'rating'>[]): RatingSummary {
  if (reviews.length === 0) return { average: 0, count: 0 };
  return { average: Math.round((reviews.reduce((n, r) => n + r.rating, 0) / reviews.length) * 10) / 10, count: reviews.length };
}

/**
 * A partner's rating across its services, weighted by each service's review count (average
 * rounded to one decimal). `{ average: 0, count: 0 }` when nothing has been rated.
 */
export function ratingFromServices(services: readonly Pick<PartnerService, 'rating'>[]): RatingSummary {
  const count = services.reduce((n, s) => n + s.rating.count, 0);
  if (count === 0) return { average: 0, count: 0 };
  return { average: Math.round((services.reduce((n, s) => n + s.rating.average * s.rating.count, 0) / count) * 10) / 10, count };
}
