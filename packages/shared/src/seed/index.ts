/**
 * Seed / demo dataset.
 *
 * CONTRACT (implemented by the data-layer workstream; signatures are stable):
 *  - createSeedDataset(opts) → deterministic vendors, stations, reviews and demo users.
 *  - generateStationsAround(center, count, seed, vendors) → extra stations around any point
 *    (the mobile demo mode uses this so "near me" works wherever the tester is).
 *
 * All vendor names are fictional. All data is synthetic.
 */
import type { GeoPoint, Review, Station, User, Vendor } from '../domain';

export interface SeedDataset {
  vendors: Vendor[];
  stations: Station[];
  reviews: Review[];
  /** Demo accounts (password for all: "Demo@1234"). */
  users: (User & { password: string })[];
}

export interface SeedOptions {
  /** PRNG seed, default 42. */
  seed?: number;
  /** Reference "now" for timestamps; default new Date(). */
  now?: Date;
}

export { DEMO_PASSWORD } from './password';

export { createSeedDataset, generateStationsAround } from './dataset';
// Additive helpers (used by the mobile demo backend and the API seed script).
export { generateNearbyDataset, ratingFromReviews, regionForPoint, stableId } from './dataset';
export type { NearbyDataset } from './dataset';
export { GSTIN_PATTERN, gstinCheckChar } from './vendors';
export { PLACES } from './places';
export type { PlaceRegion, PlaceSeed, VenueType } from './places';
export type { GeoPoint, Station, Vendor };
