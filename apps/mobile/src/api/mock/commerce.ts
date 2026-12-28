/**
 * Demo-backend implementation of the super-app commerce API (marketplace, wallet, charging
 * sessions, bookings, partner services/earnings/payouts, platform revenue). Mirrors the rules the
 * REST API applies (see packages/shared/src/commerce.ts).
 */
import {
  addToRating,
  bankNameForIfsc,
  buildPayouts,
  canChangePlanSelfServe,
  computeCommission,
  computePlatformRevenue,
  computeSessionCost,
  computeVendorEarnings,
  DEFAULT_COMMISSION_PLANS,
  fromMinor,
  haversineKm,
  maskUpiId,
  MIN_SESSION_BALANCE_MINOR,
  PLAN_CHANGE_COOLDOWN_DAYS,
  planOf,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  reviewAuthorName,
  REWARD_POINTS_PER_100,
  simulateEnergyKwh,
  type ChargingSession,
  type CommissionPlanId,
  type LedgerEntry,
  type LedgerKind,
  type PartnerService,
  type PayoutAccount,
  type PlanChangeBlock,
  type RatingSummary,
  type SeedWalletTransaction,
  type ServiceBooking,
  type ServiceInput,
  type ServiceReview,
  type Station,
  type User,
  type Vendor,
  type Wallet,
  type WalletTransaction,
  type WalletTxnType,
} from '@echargex/shared';

import { ApiError } from '../errors';
import type { EChargeXApi } from '../types';
import { randomHex, randomUuid } from './crypto';
import { paginate } from './query';
import type { MockDbData, MockStore, MockUserRecord } from './store';
import {
  validateBooking,
  validateCommission,
  validateDays,
  validatePayoutAccount,
  validatePlanChange,
  validateServiceInput,
  validateServiceQuery,
  validateServiceReview,
  validateStartSession,
  validateTopUp,
  Validator,
} from './validation';

/** Demo speed-up for live charging so a short demo shows real progress. */
export const DEMO_CHARGING_SPEED_UP = 12;
export const WALLET_TXN_PAGE_SIZE = 20;
export const SESSIONS_PAGE_SIZE = 20;
export const BOOKINGS_PAGE_SIZE = 20;
export const SERVICE_REVIEWS_PAGE_SIZE = 20;
const DEFAULT_SERVICE_PAGE_SIZE = 20;
/** Bookings cancelled more than this long before the slot are refunded in full. */
export const FREE_CANCELLATION_MS = 2 * 3_600_000;
/** Energy cap when the driver has no primary vehicle with a known battery size. */
const DEFAULT_SESSION_CAP_KWH = 60;

export interface CommerceContext {
  call<T>(handler: (db: MockDbData) => T | Promise<T>): Promise<T>;
  now(): Date;
  store: MockStore;
  authenticate(db: MockDbData): MockUserRecord;
  peekUser(db: MockDbData): MockUserRecord | null;
  requireRole(db: MockDbData, role: User['role']): MockUserRecord;
  requireVendor(db: MockDbData): { user: MockUserRecord; vendor: Vendor };
  requireVendorCanEdit(vendor: Vendor): void;
}

type CommerceApi = Pick<EChargeXApi, 'marketplace' | 'wallet' | 'sessions' | 'bookings'> & {
  vendorPortal: Pick<
    EChargeXApi['vendorPortal'],
    | 'listServices'
    | 'createService'
    | 'updateService'
    | 'deleteService'
    | 'listBookings'
    | 'updateBookingStatus'
    | 'earnings'
    | 'payouts'
    | 'changeCommissionPlan'
    | 'getPayoutAccount'
    | 'setPayoutAccount'
  >;
  admin: Pick<EChargeXApi['admin'], 'revenue' | 'setVendorCommission'>;
};

const notFound = (what: string) => new ApiError('NOT_FOUND', `${what} not found.`, { status: 404 });
const conflict = (message: string) => new ApiError('CONFLICT', message, { status: 409 });
const insufficientFunds = (neededMinor: number, balanceMinor: number) =>
  new ApiError(
    'INSUFFICIENT_FUNDS',
    `Your wallet balance (₹${fromMinor(balanceMinor).toLocaleString('en-IN')}) is too low. Add at least ₹${fromMinor(Math.max(0, neededMinor - balanceMinor)).toLocaleString('en-IN')} to continue.`,
    { status: 402 },
  );
const connectorUnavailable = (message = 'This connector is not available right now. Pick another one.') =>
  new ApiError('CONNECTOR_UNAVAILABLE', message, { status: 409 });
const notApproved = (message: string) => new ApiError('VENDOR_NOT_APPROVED', message, { status: 403 });
const forbidden = (message: string) => new ApiError('FORBIDDEN', message, { status: 403 });

const PLAN_NAMES: Record<CommissionPlanId, string> = {
  STARTER: DEFAULT_COMMISSION_PLANS.STARTER.name,
  GROWTH: DEFAULT_COMMISSION_PLANS.GROWTH.name,
  ENTERPRISE: DEFAULT_COMMISSION_PLANS.ENTERPRISE.name,
};

/** 409 for a blocked self-serve plan change; `reason` / `availableAt` travel in `details`, as in the API. */
function planChangeConflict(block: { reason: PlanChangeBlock; availableAt?: string }, plan: CommissionPlanId): ApiError {
  const message =
    block.reason === 'SAME_PLAN'
      ? `You're already on the ${PLAN_NAMES[plan]} plan.`
      : block.reason === 'NEGOTIATED_RATE'
        ? 'Your business has a negotiated commission rate. Contact partner success to change plans.'
        : `You can switch plans once every ${PLAN_CHANGE_COOLDOWN_DAYS} days. Your next switch is available from ${(block.availableAt ?? '').slice(0, 10)}.`;
  const details: Record<string, unknown> = { reason: block.reason };
  if (block.availableAt) details.availableAt = block.availableAt;
  return new ApiError('CONFLICT', message, { status: 409, details });
}

/**
 * A vendor's rating across its published stations (station reviews) and published services
 * (all-time service summaries), weighted by review count; one decimal. Same as the seed's
 * per-network and per-partner ratings for single-category vendors.
 */
export function vendorRatingSummary(db: MockDbData, vendorId: string): RatingSummary {
  const stationIds = new Set(db.stations.filter((s) => s.vendorId === vendorId && s.isPublished).map((s) => s.id));
  const stationReviews = db.reviews.filter((r) => stationIds.has(r.stationId));
  const services = db.services.filter((s) => s.vendorId === vendorId && s.isPublished);
  const count = stationReviews.length + services.reduce((n, s) => n + s.rating.count, 0);
  if (count === 0) return { average: 0, count: 0 };
  const total = stationReviews.reduce((n, r) => n + r.rating, 0) + services.reduce((n, s) => n + s.rating.average * s.rating.count, 0);
  return { average: Math.round((total / count) * 10) / 10, count };
}

const pointsFor = (minor: number): number => Math.floor(fromMinor(minor) / 100) * REWARD_POINTS_PER_100;
const isLive = (s: ChargingSession) => s.status === 'RESERVED' || s.status === 'CHARGING';
const trimOpt = (s: string | undefined | null): string | undefined => {
  const t = s?.trim();
  return t ? t : undefined;
};

export function createCommerceApi(ctx: CommerceContext): CommerceApi {
  const { call, store } = ctx;
  const nowMs = () => ctx.now().getTime();
  const nowIso = () => ctx.now().toISOString();

  // --- wallet & ledger primitives -------------------------------------------

  function walletOf(db: MockDbData, userId: string): Wallet {
    let w = db.wallets.find((x) => x.userId === userId);
    if (!w) {
      w = { userId, balanceMinor: 0, currency: 'INR', rewardPoints: 0, updatedAt: nowIso() };
      db.wallets.push(w);
      store.markDirty('wallets');
    }
    return w;
  }

  function postTxn(
    db: MockDbData,
    userId: string,
    type: WalletTxnType,
    signedMinor: number,
    description: string,
    reference?: WalletTransaction['reference'],
  ): SeedWalletTransaction {
    const w = walletOf(db, userId);
    const t = nowIso();
    w.balanceMinor += signedMinor;
    w.updatedAt = t;
    const txn: SeedWalletTransaction = {
      id: randomUuid(),
      userId,
      type,
      amountMinor: signedMinor,
      currency: w.currency,
      description,
      balanceAfterMinor: w.balanceMinor,
      createdAt: t,
    };
    if (reference) txn.reference = reference;
    db.walletTransactions.unshift(txn);
    store.markDirty('wallets', 'walletTransactions');
    return txn;
  }

  function addPoints(db: MockDbData, userId: string, points: number): void {
    const w = walletOf(db, userId);
    w.rewardPoints = Math.max(0, w.rewardPoints + points);
    store.markDirty('wallets');
  }

  function postLedger(db: MockDbData, vendorId: string, kind: LedgerKind, referenceId: string, description: string, grossMinor: number): LedgerEntry | null {
    const vendor = db.vendors.find((v) => v.id === vendorId);
    if (!vendor || grossMinor <= 0) return null;
    const b = computeCommission(grossMinor, planOf(vendor), vendor.commissionRateOverridePct);
    const entry: LedgerEntry = {
      id: randomUuid(),
      vendorId,
      kind,
      referenceId,
      description,
      grossMinor: b.grossMinor,
      commissionMinor: b.commissionMinor,
      taxOnCommissionMinor: b.taxOnCommissionMinor,
      netMinor: b.netMinor,
      currency: 'INR',
      occurredAt: nowIso(),
    };
    db.ledger.unshift(entry);
    store.markDirty('ledger');
    return entry;
  }

  /** Reverses the SERVICE ledger row of a booking (full refund). */
  function postRefundLedger(db: MockDbData, booking: ServiceBooking): void {
    const original = db.ledger.find((e) => e.referenceId === booking.id && e.kind === 'SERVICE');
    const vendor = db.vendors.find((v) => v.id === booking.vendorId);
    const b = original ?? (vendor ? { ...computeCommission(booking.amountMinor, planOf(vendor), vendor.commissionRateOverridePct) } : null);
    if (!b) return;
    db.ledger.unshift({
      id: randomUuid(),
      vendorId: booking.vendorId,
      kind: 'REFUND',
      referenceId: booking.id,
      description: `Refund · ${booking.serviceTitle}`,
      grossMinor: -b.grossMinor,
      commissionMinor: -b.commissionMinor,
      taxOnCommissionMinor: -b.taxOnCommissionMinor,
      netMinor: -b.netMinor,
      currency: 'INR',
      occurredAt: nowIso(),
    });
    store.markDirty('ledger');
  }

  // --- marketplace ------------------------------------------------------------

  const approvedIds = (db: MockDbData) => new Set(db.vendors.filter((v) => v.status === 'APPROVED').map((v) => v.id));

  function canViewService(db: MockDbData, s: PartnerService): boolean {
    if (s.isPublished && approvedIds(db).has(s.vendorId)) return true;
    const viewer = ctx.peekUser(db);
    return !!viewer && (viewer.role === 'PLATFORM_ADMIN' || (viewer.role === 'VENDOR_ADMIN' && viewer.vendorId === s.vendorId));
  }

  /** Published service count and rating of a vendor (after service or review changes). */
  function refreshServiceCount(db: MockDbData, vendorId: string): void {
    const vendor = db.vendors.find((v) => v.id === vendorId);
    if (!vendor) return;
    vendor.serviceCount = db.services.filter((s) => s.vendorId === vendorId && s.isPublished).length;
    vendor.rating = vendorRatingSummary(db, vendorId);
    store.markDirty('vendors');
  }

  function buildService(vendor: Vendor, input: ServiceInput, existing?: PartnerService): PartnerService {
    const t = nowIso();
    const s: PartnerService = {
      id: existing?.id ?? randomUuid(),
      vendorId: vendor.id,
      vendorName: vendor.name,
      vendorBrandColor: vendor.brandColor,
      category: input.category,
      title: input.title.trim(),
      description: input.description.trim(),
      priceMinor: input.priceMinor,
      currency: 'INR',
      serviceArea: input.serviceArea.trim(),
      rating: existing?.rating ?? { average: 0, count: 0 },
      isPublished: input.isPublished,
      createdAt: existing?.createdAt ?? t,
      updatedAt: t,
    };
    if (input.durationMinutes) s.durationMinutes = input.durationMinutes;
    if (input.location) s.location = { lat: input.location.lat, lng: input.location.lng };
    const photo = trimOpt(input.photoUrl);
    if (photo) s.photoUrl = photo;
    return s;
  }

  function ownService(db: MockDbData, vendorId: string, id: string): PartnerService {
    const s = db.services.find((x) => x.id === id && x.vendorId === vendorId);
    if (!s) throw notFound('Service');
    return s;
  }

  // --- charging sessions --------------------------------------------------------

  function findConnector(db: MockDbData, connectorId: string): { station: Station; index: number } | null {
    for (const station of db.stations) {
      const index = station.connectors.findIndex((c) => c.id === connectorId);
      if (index >= 0) return { station, index };
    }
    return null;
  }

  function setConnectorStatus(db: MockDbData, connectorId: string, status: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED'): void {
    const found = findConnector(db, connectorId);
    if (!found) return;
    const c = found.station.connectors[found.index]!;
    c.status = status;
    c.lastStatusAt = nowIso();
    store.markDirty('stations');
  }

  /** Expires overdue reservations (fee kept, connector freed). */
  function expireReservations(db: MockDbData): void {
    const t = nowMs();
    for (const s of db.chargingSessions) {
      if (s.status !== 'RESERVED' || !s.reservedUntil || Date.parse(s.reservedUntil) > t) continue;
      s.status = 'CANCELLED';
      s.endedAt = s.reservedUntil;
      s.paymentStatus = 'PAID';
      s.updatedAt = nowIso();
      setConnectorStatus(db, s.connectorId, 'AVAILABLE');
      store.markDirty('chargingSessions');
    }
  }

  function batteryOf(db: MockDbData, userId: string): number | undefined {
    return db.users.find((u) => u.id === userId)?.vehicles.find((v) => v.isPrimary)?.batteryKwh;
  }

  /** Live values for a CHARGING session (energy, duration, SoC and cost) as of now. */
  function withLiveValues(db: MockDbData, s: ChargingSession): ChargingSession {
    if (s.status !== 'CHARGING' || !s.startedAt) return s;
    const minutes = Math.max(0, (nowMs() - Date.parse(s.startedAt)) / 60_000);
    const battery = batteryOf(db, s.userId);
    const capKwh = battery ? battery * 0.9 : DEFAULT_SESSION_CAP_KWH;
    let energyKwh = Math.min(capKwh, simulateEnergyKwh(s.maxPowerKw, minutes * DEMO_CHARGING_SPEED_UP));
    const durationMinutes = Math.round(minutes * 10) / 10;
    // Prepaid wallet: the session auto-limits to what the wallet can pay for.
    const balance = walletOf(db, s.userId).balanceMinor;
    const fixed = computeSessionCost(s.tariff, 0, durationMinutes, {});
    const fixedMinor = fixed.timeMinor + fixed.sessionFeeMinor + fixed.idleMinor;
    if (s.tariff.pricePerKwh > 0) {
      const affordable = Math.max(0, (balance - fixedMinor) / (s.tariff.pricePerKwh * 100));
      energyKwh = Math.min(energyKwh, Math.floor(affordable * 100) / 100);
    }
    energyKwh = Math.round(energyKwh * 100) / 100;
    const live: ChargingSession = {
      ...s,
      energyKwh,
      durationMinutes,
      cost: computeSessionCost(s.tariff, energyKwh, durationMinutes, { reservedMinutes: s.reservedMinutes }),
    };
    if (battery) live.socGainedPct = Math.min(100, Math.round((energyKwh / battery) * 100));
    return live;
  }

  function ownSession(db: MockDbData, userId: string, id: string): ChargingSession {
    const s = db.chargingSessions.find((x) => x.id === id && x.userId === userId);
    if (!s) throw notFound('Charging session');
    return s;
  }

  function replaceSession(db: MockDbData, next: ChargingSession): ChargingSession {
    const i = db.chargingSessions.findIndex((x) => x.id === next.id);
    if (i >= 0) db.chargingSessions[i] = next;
    store.markDirty('chargingSessions');
    return next;
  }

  // --- bookings -------------------------------------------------------------------

  function refundBooking(db: MockDbData, b: ServiceBooking): void {
    if (b.paymentStatus === 'REFUNDED') return;
    postTxn(db, b.userId, 'REFUND', b.amountMinor, `Refund · ${b.serviceTitle}`, { kind: 'BOOKING', id: b.id });
    addPoints(db, b.userId, -pointsFor(b.amountMinor));
    postRefundLedger(db, b);
    b.paymentStatus = 'REFUNDED';
    b.refundedMinor = b.amountMinor;
  }

  function ownBooking(db: MockDbData, userId: string, id: string): ServiceBooking {
    const b = db.bookings.find((x) => x.id === id && x.userId === userId);
    if (!b) throw notFound('Booking');
    return b;
  }

  const BOOKING_TRANSITIONS: Record<ServiceBooking['status'], ServiceBooking['status'][]> = {
    CONFIRMED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
    IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: [],
  };

  const validPage = (page: number | undefined) => (typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : 1);

  // -----------------------------------------------------------------------------
  // API surface
  // -----------------------------------------------------------------------------

  return {
    marketplace: {
      commissionPlans: () => call(() => Object.values(DEFAULT_COMMISSION_PLANS)),

      searchServices: (query) =>
        call((db) => {
          const q = query ?? {};
          validateServiceQuery(q);
          const approved = approvedIds(db);
          const text = q.q?.trim().toLowerCase();
          const from = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : null;
          let list = db.services
            .filter((s) => s.isPublished && approved.has(s.vendorId))
            .filter((s) => !q.category || s.category === q.category)
            .filter((s) => !text || [s.title, s.description, s.vendorName, s.serviceArea].some((f) => f.toLowerCase().includes(text)))
            .map((s): PartnerService => (from && s.location ? { ...s, distanceKm: Math.round(haversineKm(from, s.location) * 10) / 10 } : { ...s }));
          if (from && q.radiusKm !== undefined) {
            const r = q.radiusKm;
            list = list.filter((s) => s.distanceKm !== undefined && s.distanceKm <= r);
          }
          list.sort((a, b) =>
            from
              ? (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) || a.title.localeCompare(b.title)
              : b.rating.average - a.rating.average || b.rating.count - a.rating.count || a.title.localeCompare(b.title),
          );
          return paginate(list, validPage(q.page), q.pageSize ?? DEFAULT_SERVICE_PAGE_SIZE);
        }),

      getService: (id) =>
        call((db) => {
          const s = db.services.find((x) => x.id === id);
          if (!s || !canViewService(db, s)) throw notFound('Service');
          return s;
        }),

      serviceReviews: (serviceId, page) =>
        call((db) => {
          const s = db.services.find((x) => x.id === serviceId);
          // Published services only (even for their partner or an admin).
          if (!s || !s.isPublished || !approvedIds(db).has(s.vendorId)) throw notFound('Service');
          const list = db.serviceReviews
            .filter((r) => r.serviceId === serviceId)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
          return paginate(list, validPage(page), SERVICE_REVIEWS_PAGE_SIZE);
        }),
    },

    wallet: {
      get: () => call((db) => walletOf(db, ctx.authenticate(db).id)),

      transactions: (page) =>
        call((db) => {
          const user = ctx.authenticate(db);
          const own = db.walletTransactions.filter((t) => t.userId === user.id).map(({ userId: _u, ...t }) => t);
          return paginate(own, validPage(page), WALLET_TXN_PAGE_SIZE);
        }),

      topUp: (req) =>
        call((db) => {
          const user = ctx.authenticate(db);
          validateTopUp(req);
          // Simulated payment gateway: always captures; a real gateway key switches this in apps/api.
          const paymentReference = `SIMULATED-${randomHex(6).toUpperCase()}`;
          const { userId: _u, ...transaction } = postTxn(db, user.id, 'TOP_UP', req.amountMinor, `Wallet top-up · ${req.method}`, {
            kind: 'TOP_UP',
            id: randomUuid(),
          });
          return { wallet: walletOf(db, user.id), transaction, paymentReference };
        }),
    },

    sessions: {
      start: (req) =>
        call((db) => {
          const user = ctx.authenticate(db);
          validateStartSession(req);
          expireReservations(db);
          if (db.chargingSessions.some((s) => s.userId === user.id && isLive(s))) {
            throw conflict('You already have an active charging session. Stop or cancel it first.');
          }
          const found = findConnector(db, req.connectorId);
          if (!found) throw notFound('Connector');
          const { station } = found;
          const connector = station.connectors[found.index]!;
          const vendor = db.vendors.find((v) => v.id === station.vendorId);
          if (!vendor || vendor.status !== 'APPROVED' || !station.isPublished) {
            throw connectorUnavailable('This station is not accepting in-app sessions right now.');
          }
          if (connector.status !== 'AVAILABLE') throw connectorUnavailable();
          const wallet = walletOf(db, user.id);
          const reserveMinutes = req.reserveMinutes ?? 0;
          const feeMinor = reserveMinutes * RESERVATION_FEE_PER_MINUTE_MINOR;
          const needed = Math.max(MIN_SESSION_BALANCE_MINOR, feeMinor);
          if (wallet.balanceMinor < needed) throw insufficientFunds(needed, wallet.balanceMinor);

          const t = nowIso();
          const id = randomUuid();
          const session: ChargingSession = {
            id,
            userId: user.id,
            stationId: station.id,
            stationName: station.name,
            vendorId: vendor.id,
            vendorName: vendor.name,
            connectorId: connector.id,
            connectorType: connector.type,
            evseId: connector.evseId,
            maxPowerKw: connector.maxPowerKw,
            status: reserveMinutes > 0 ? 'RESERVED' : 'CHARGING',
            reservedMinutes: reserveMinutes,
            energyKwh: 0,
            durationMinutes: 0,
            tariff: { ...connector.tariff },
            cost: computeSessionCost(connector.tariff, 0, 0, { reservedMinutes: reserveMinutes }),
            currency: connector.tariff.currency,
            paymentStatus: 'UNPAID',
            createdAt: t,
            updatedAt: t,
          };
          if (reserveMinutes > 0) {
            session.reservedUntil = new Date(nowMs() + reserveMinutes * 60_000).toISOString();
            // Non-refundable reservation fee, charged up front and credited to the partner.
            postTxn(db, user.id, 'RESERVATION_FEE', -feeMinor, `Reservation · ${station.name}`, { kind: 'SESSION', id });
            postLedger(db, vendor.id, 'RESERVATION', id, `Reservation fee · ${station.name}`, feeMinor);
            setConnectorStatus(db, connector.id, 'RESERVED');
          } else {
            session.startedAt = t;
            setConnectorStatus(db, connector.id, 'OCCUPIED');
          }
          db.chargingSessions.unshift(session);
          store.markDirty('chargingSessions');
          return session;
        }),

      list: (page) =>
        call((db) => {
          const user = ctx.authenticate(db);
          expireReservations(db);
          const own = db.chargingSessions
            .filter((s) => s.userId === user.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((s) => withLiveValues(db, s));
          return paginate(own, validPage(page), SESSIONS_PAGE_SIZE);
        }),

      active: () =>
        call((db) => {
          const user = ctx.authenticate(db);
          expireReservations(db);
          const s = db.chargingSessions.find((x) => x.userId === user.id && isLive(x));
          return s ? withLiveValues(db, s) : null;
        }),

      get: (id) =>
        call((db) => {
          const user = ctx.authenticate(db);
          expireReservations(db);
          return withLiveValues(db, ownSession(db, user.id, id));
        }),

      begin: (id) =>
        call((db) => {
          const user = ctx.authenticate(db);
          expireReservations(db);
          const s = ownSession(db, user.id, id);
          if (s.status !== 'RESERVED') throw conflict(s.status === 'CANCELLED' ? 'This reservation has expired.' : 'Only a reserved session can be started.');
          const t = nowIso();
          s.status = 'CHARGING';
          s.startedAt = t;
          s.updatedAt = t;
          setConnectorStatus(db, s.connectorId, 'OCCUPIED');
          store.markDirty('chargingSessions');
          return s;
        }),

      stop: (id) =>
        call((db) => {
          const user = ctx.authenticate(db);
          const current = ownSession(db, user.id, id);
          if (current.status !== 'CHARGING') throw conflict('Only a charging session can be stopped.');
          const live = withLiveValues(db, current);
          const t = nowIso();
          const payable = Math.max(0, live.cost.totalMinor - live.cost.reservationFeeMinor);
          if (payable > 0) {
            postTxn(db, user.id, 'CHARGING_PAYMENT', -payable, `Charging · ${live.stationName}`, { kind: 'SESSION', id });
            postLedger(db, live.vendorId, 'CHARGING', id, `Charging ${live.energyKwh.toFixed(2)} kWh · ${live.stationName}`, payable);
          }
          addPoints(db, user.id, pointsFor(live.cost.totalMinor));
          setConnectorStatus(db, live.connectorId, 'AVAILABLE');
          return replaceSession(db, { ...live, status: 'COMPLETED', endedAt: t, updatedAt: t, paymentStatus: 'PAID' });
        }),

      cancel: (id) =>
        call((db) => {
          const user = ctx.authenticate(db);
          expireReservations(db);
          const s = ownSession(db, user.id, id);
          if (s.status === 'CHARGING') throw conflict('Charging has started — stop the session instead.');
          if (s.status !== 'RESERVED') throw conflict('This session is already closed.');
          const t = nowIso();
          s.status = 'CANCELLED';
          s.endedAt = t;
          s.updatedAt = t;
          s.paymentStatus = 'PAID'; // the reservation fee is kept
          setConnectorStatus(db, s.connectorId, 'AVAILABLE');
          store.markDirty('chargingSessions');
          return s;
        }),
    },

    bookings: {
      create: (req) =>
        call((db) => {
          const user = ctx.authenticate(db);
          validateBooking(req, nowMs());
          const service = db.services.find((s) => s.id === req.serviceId);
          if (!service || !service.isPublished || !approvedIds(db).has(service.vendorId)) throw notFound('Service');
          if (user.role === 'VENDOR_ADMIN' && user.vendorId === service.vendorId) throw new ApiError('FORBIDDEN', "You can't book your own business's services.", { status: 403 });
          const wallet = walletOf(db, user.id);
          if (wallet.balanceMinor < service.priceMinor) throw insufficientFunds(service.priceMinor, wallet.balanceMinor);
          const t = nowIso();
          const booking: ServiceBooking = {
            id: randomUuid(),
            serviceId: service.id,
            serviceTitle: service.title,
            category: service.category,
            vendorId: service.vendorId,
            vendorName: service.vendorName,
            userId: user.id,
            userName: user.name,
            scheduledAt: new Date(Date.parse(req.scheduledAt)).toISOString(),
            status: 'CONFIRMED',
            amountMinor: service.priceMinor,
            currency: service.currency,
            paymentStatus: 'PAID',
            createdAt: t,
            updatedAt: t,
          };
          const address = trimOpt(req.address);
          if (address) booking.address = address;
          const notes = trimOpt(req.notes);
          if (notes) booking.notes = notes;
          postTxn(db, user.id, 'SERVICE_PAYMENT', -service.priceMinor, `${service.title} · ${service.vendorName}`, { kind: 'BOOKING', id: booking.id });
          postLedger(db, service.vendorId, 'SERVICE', booking.id, service.title, service.priceMinor);
          addPoints(db, user.id, pointsFor(service.priceMinor));
          db.bookings.unshift(booking);
          store.markDirty('bookings');
          return booking;
        }),

      list: (page) =>
        call((db) => {
          const user = ctx.authenticate(db);
          const own = db.bookings.filter((b) => b.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          return paginate(own, validPage(page), BOOKINGS_PAGE_SIZE);
        }),

      get: (id) => call((db) => ownBooking(db, ctx.authenticate(db).id, id)),

      cancel: (id) =>
        call((db) => {
          const user = ctx.authenticate(db);
          const b = ownBooking(db, user.id, id);
          if (b.status !== 'CONFIRMED') throw conflict(b.status === 'CANCELLED' ? 'This booking is already cancelled.' : 'This booking can no longer be cancelled.');
          if (Date.parse(b.scheduledAt) - nowMs() > FREE_CANCELLATION_MS) refundBooking(db, b);
          const t = nowIso();
          b.status = 'CANCELLED';
          b.cancelledAt = t;
          b.cancelledBy = 'DRIVER';
          b.updatedAt = t;
          store.markDirty('bookings');
          return b;
        }),

      review: (id, input) =>
        call((db) => {
          const user = ctx.authenticate(db);
          // Body validation first (as the API's DTO pipe), then ownership, then state.
          const { rating, comment } = validateServiceReview(input);
          const b = ownBooking(db, user.id, id);
          if (b.status !== 'COMPLETED') throw conflict('Only completed bookings can be rated.');
          if (b.review || db.serviceReviews.some((r) => r.bookingId === b.id)) throw conflict('You have already rated this booking.');
          const t = nowIso();
          const review: ServiceReview = {
            id: randomUuid(),
            serviceId: b.serviceId,
            bookingId: b.id,
            vendorId: b.vendorId,
            authorName: reviewAuthorName(user.name),
            rating,
            createdAt: t,
          };
          if (comment) review.comment = comment;
          db.serviceReviews.unshift(review);
          b.review = { ...review };
          b.updatedAt = t;
          const service = db.services.find((s) => s.id === b.serviceId);
          if (service) {
            service.rating = addToRating(service.rating, rating);
            store.markDirty('services');
          }
          refreshServiceCount(db, b.vendorId);
          store.markDirty('bookings', 'serviceReviews');
          return b;
        }),
    },

    vendorPortal: {
      listServices: () =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          return db.services.filter((s) => s.vendorId === vendor.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        }),

      createService: (input) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          ctx.requireVendorCanEdit(vendor);
          validateServiceInput(input);
          if (input.isPublished && vendor.status !== 'APPROVED') throw notApproved('You can save drafts now and publish once your business is verified.');
          const service = buildService(vendor, input);
          db.services.push(service);
          store.markDirty('services');
          refreshServiceCount(db, vendor.id);
          return service;
        }),

      updateService: (id, input) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          const existing = ownService(db, vendor.id, id);
          ctx.requireVendorCanEdit(vendor);
          validateServiceInput(input);
          if (input.isPublished && vendor.status !== 'APPROVED') throw notApproved('You can save drafts now and publish once your business is verified.');
          const service = buildService(vendor, input, existing);
          db.services[db.services.indexOf(existing)] = service;
          store.markDirty('services');
          refreshServiceCount(db, vendor.id);
          return service;
        }),

      deleteService: (id) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          const existing = ownService(db, vendor.id, id);
          ctx.requireVendorCanEdit(vendor);
          db.services = db.services.filter((s) => s !== existing);
          store.markDirty('services');
          refreshServiceCount(db, vendor.id);
        }),

      listBookings: (status) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          if (status !== undefined) {
            const v = new Validator();
            v.oneOf('status', status, ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const, 'Status');
            v.throwIfInvalid();
          }
          const open = (b: ServiceBooking) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS';
          // Open jobs first (soonest first), then history (newest first).
          return db.bookings
            .filter((b) => b.vendorId === vendor.id && (!status || b.status === status))
            .sort((a, b) =>
              open(a) !== open(b) ? (open(a) ? -1 : 1) : open(a) ? a.scheduledAt.localeCompare(b.scheduledAt) : b.scheduledAt.localeCompare(a.scheduledAt),
            );
        }),

      updateBookingStatus: (id, req) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          const b = db.bookings.find((x) => x.id === id && x.vendorId === vendor.id);
          if (!b) throw notFound('Booking');
          ctx.requireVendorCanEdit(vendor);
          const v = new Validator();
          v.oneOf('status', req?.status, ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const, 'Status');
          v.throwIfInvalid();
          if (!BOOKING_TRANSITIONS[b.status].includes(req.status)) throw conflict(`A ${b.status.toLowerCase().replace('_', ' ')} booking can't be marked ${req.status.toLowerCase().replace('_', ' ')}.`);
          const t = nowIso();
          if (req.status === 'IN_PROGRESS') b.startedAt = t;
          else if (req.status === 'COMPLETED') b.completedAt = t;
          else {
            refundBooking(db, b); // partner cancellations are always refunded
            b.cancelledAt = t;
            b.cancelledBy = 'PARTNER';
          }
          b.status = req.status;
          b.updatedAt = t;
          store.markDirty('bookings');
          return b;
        }),

      earnings: (days = 30) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          validateDays(days);
          const t = nowMs();
          const own = db.ledger.filter((e) => e.vendorId === vendor.id);
          return computeVendorEarnings(vendor, own, buildPayouts(own, t), days, t);
        }),

      payouts: () =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          return buildPayouts(
            db.ledger.filter((e) => e.vendorId === vendor.id),
            nowMs(),
          );
        }),

      changeCommissionPlan: (req) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          validatePlanChange(req);
          if (vendor.status === 'REJECTED' || vendor.status === 'SUSPENDED') {
            throw forbidden(
              vendor.status === 'SUSPENDED'
                ? 'Your business account is suspended. Contact eChargeX support.'
                : 'Your business verification was rejected. Plan changes are unavailable.',
            );
          }
          const check = canChangePlanSelfServe(vendor, req.plan, ctx.now());
          if (!check.ok) throw planChangeConflict(check, req.plan);
          // Ledger rows are priced at posting time, so every later transaction uses the new plan.
          const t = nowIso();
          vendor.commissionPlan = req.plan;
          vendor.commissionPlanChangedAt = t;
          vendor.updatedAt = t;
          store.markDirty('vendors');
          return vendor;
        }),

      getPayoutAccount: () =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          return db.payoutAccounts.find((a) => a.vendorId === vendor.id) ?? null;
        }),

      setPayoutAccount: (input) =>
        call((db) => {
          const { vendor } = ctx.requireVendor(db);
          const valid = validatePayoutAccount(input);
          // Only masked details are kept (in memory and in AsyncStorage). A real deployment hands the
          // full number to the payout provider; demo mode verifies instantly.
          const account: PayoutAccount = {
            vendorId: vendor.id,
            method: valid.method,
            accountHolderName: valid.accountHolderName,
            status: 'VERIFIED',
            updatedAt: nowIso(),
          };
          if (valid.method === 'BANK_ACCOUNT') {
            account.bankAccountLast4 = valid.accountNumber.slice(-4);
            account.ifsc = valid.ifsc;
            const bankName = bankNameForIfsc(valid.ifsc);
            if (bankName) account.bankName = bankName;
          } else {
            account.upiIdMasked = maskUpiId(valid.upiId);
          }
          db.payoutAccounts = [...db.payoutAccounts.filter((a) => a.vendorId !== vendor.id), account];
          store.markDirty('payoutAccounts');
          return account;
        }),
    },

    admin: {
      revenue: (days = 30) =>
        call((db) => {
          ctx.requireRole(db, 'PLATFORM_ADMIN');
          validateDays(days);
          const t = nowMs();
          return computePlatformRevenue(db.vendors, db.ledger, buildPayouts(db.ledger, t), days, t);
        }),

      setVendorCommission: (id, req) =>
        call((db) => {
          ctx.requireRole(db, 'PLATFORM_ADMIN');
          const vendor = db.vendors.find((v) => v.id === id);
          if (!vendor) throw notFound('Vendor');
          validateCommission(req);
          vendor.commissionPlan = req.plan;
          vendor.commissionRateOverridePct = req.rateOverridePct ?? null;
          vendor.updatedAt = nowIso();
          store.markDirty('vendors');
          return vendor;
        }),
    },
  };
}

/** Connector ids held by live (RESERVED/CHARGING) sessions — excluded from simulated status drift. */
export function liveConnectorIds(db: MockDbData): Set<string> {
  return new Set(db.chargingSessions.filter(isLive).map((s) => s.connectorId));
}

