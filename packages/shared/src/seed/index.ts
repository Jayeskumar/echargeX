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
import type { ChargingSession, LedgerEntry, PartnerService, Payout, PayoutAccount, ServiceBooking, ServiceReview, Wallet } from '../commerce';
import type { GeoPoint, Review, Station, User, Vendor } from '../domain';
import type { SeedWalletTransaction } from './commerce';

export interface SeedDataset {
  /** 10 charging networks (first = Voltaro, the demo vendor) followed by 12 super-app partner brands. */
  vendors: Vendor[];
  stations: Station[];
  reviews: Review[];
  /** Demo accounts (password for all: "Demo@1234"). */
  users: (User & { password: string })[];
  // --- Super app (commerce) ---
  /** Synthetic drivers behind the historical sessions/bookings (password "Demo@1234"; not demo logins). */
  customers: (User & { password: string })[];
  /** Partner marketplace services (published unless the partner is PENDING). */
  services: PartnerService[];
  /** Wallets of the demo driver and synthetic customers (other users start at 0). */
  wallets: Wallet[];
  /** Newest first; `userId` is the wallet owner. */
  walletTransactions: SeedWalletTransaction[];
  /** ~60 days of COMPLETED charging sessions (newest first). */
  sessions: ChargingSession[];
  /**
   * Past COMPLETED/CANCELLED and upcoming CONFIRMED bookings (newest first), with timeline fields
   * (startedAt/completedAt, cancelledAt/cancelledBy/refundedMinor) and `review` when rated.
   */
  bookings: ServiceBooking[];
  /** Partner ledger (newest first); netMinor = gross - commission - taxOnCommission per row. */
  ledger: LedgerEntry[];
  /** Weekly payouts: PAID for past weeks, SCHEDULED for the current (and not-yet-paid previous) week. */
  payouts: Payout[];
  /**
   * Driver reviews of ~45% of the COMPLETED bookings (newest first; the same objects as
   * `booking.review`). Service rating summaries are all-time and always count at least these.
   */
  serviceReviews: ServiceReview[];
  /**
   * One VERIFIED payout account per APPROVED vendor, except two small STARTER brands
   * (SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT). Holds only last 4 digits / masked UPI ids.
   */
  payoutAccounts: PayoutAccount[];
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
// Super app (commerce) seed & money aggregations (shared by the demo backend, API seed and tests).
export { DEMO_DRIVER_BALANCE_MINOR, HISTORY_DAYS } from './commerce';
export type { SeedWalletTransaction } from './commerce';
export { CHARGING_PLANS, DEMO_SERVICE_PARTNER_CODE, PARTNER_SEEDS, SEED_CITIES } from './partners';
export { DEMO_UNREVIEWED_RECENT, ratingFromServices, SEED_REVIEW_SHARE } from './service-reviews';
export { SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT } from './payout-accounts';
export type { PartnerSeed, SeedCity, ServiceSeed } from './partners';
export {
  buildPayouts,
  categoriesOf,
  computePlatformRevenue,
  computeVendorEarnings,
  dailySeries,
  entriesInPeriod,
  nextPayoutDate,
  PAYOUT_DELAY_MS,
  payoutId,
  planOf,
  subscriptionRevenueMinor,
  weekStartUtc,
} from './ledger';
export { PLACES } from './places';
export type { PlaceRegion, PlaceSeed, VenueType } from './places';
export type { GeoPoint, Station, Vendor };
