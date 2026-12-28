/**
 * On-device demo backend (EXPO_PUBLIC_API_MODE=mock — what the preview APK ships with).
 *
 * Behaves like apps/api: same validation, RBAC and error codes, opaque access/refresh tokens with
 * expiry & rotation, persistence across app restarts (AsyncStorage), simulated latency, and
 * synthetic stations generated around wherever the tester searches.
 */
import {
  CONNECTOR_STATUSES,
  generateNearbyDataset,
  hashString,
  ISSUE_CATEGORIES,
  ISSUE_STATUSES,
  mulberry32,
  ratingFromReviews,
  VENDOR_STATUSES,
  type ApiKey,
  type AuthTokens,
  type Connector,
  type ConnectorStatus,
  type GeoPoint,
  type IssueReport,
  type Station,
  type StationInput,
  type User,
  type Vehicle,
  type Vendor,
  type VendorStatus,
} from '@echargex/shared';

import { env } from '@/config/env';
import { logger } from '@/services/logger';

import { ApiError } from '../errors';
import type { AdminStats, AuthBridge, EChargeXApi } from '../types';
import { createCommerceApi, liveConnectorIds, vendorRatingSummary } from './commerce';
import { hashPassword, randomHex, randomUuid, sha256Hex, verifyPassword } from './crypto';
import { buildDashboard } from './metrics';
import { distanceFrom, normalizeQuery, paginate, runSearch, toSearchResult, withinRadius } from './query';
import { MockStore, type KeyValueStorage, type MockDbData, type MockUserRecord, type SessionRecord } from './store';
import {
  normalizeEmail,
  validateApiKey,
  validateIssue,
  validateLogin,
  validateProfile,
  validateRegisterDriver,
  validateRegisterVendor,
  validateReview,
  validateStationInput,
  validateVehicle,
  validateVendorPatch,
  Validator,
} from './validation';

export { MockStore, MOCK_DB_PREFIX, MOCK_DB_SCHEMA_VERSION } from './store';
export type { KeyValueStorage } from './store';

export const ACCESS_TOKEN_TTL_S = 3600;
export const REFRESH_TOKEN_TTL_S = 30 * 86_400;
const REVIEWS_PAGE_SIZE = 20;
const NEARBY_MIN_STATIONS = 8;
const NEARBY_CHECK_RADIUS_KM = 30;
const NEARBY_GENERATE_COUNT = 24;
const DRIFT_INTERVAL_MS = 45_000;

export interface MockApiOptions {
  /** Base simulated latency in ms (jittered ±40%). Default: env.mockLatencyMs. */
  latencyMs?: number;
  /** Storage backend (default AsyncStorage). */
  storage?: KeyValueStorage;
  /** Seed for the demo dataset (default 42). */
  seed?: number;
  /** Clock (tests). */
  now?: () => Date;
  /** Subtle live status changes on searches (default true). */
  liveStatusDrift?: boolean;
  /** Persistence debounce in ms (default 250). */
  persistDebounceMs?: number;
}

/** Internal controls for tests / diagnostics (never exposed to screens). */
export interface MockControls {
  /** Fail the next `count` calls with the given error (default INTERNAL 500). */
  failNext(error?: ApiError | ApiError['code'], count?: number): void;
  /** Fail calls randomly with probability `rate` (0 disables). */
  setFailureRate(rate: number, code?: ApiError['code']): void;
  /** Persist pending writes immediately. */
  flush(): Promise<void>;
}

export interface MockBackend {
  api: EChargeXApi;
  store: MockStore;
  controls: MockControls;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const clone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

const unauthenticated = (message = 'Please sign in to continue.') => new ApiError('UNAUTHENTICATED', message, { status: 401 });
const forbidden = (message = "You don't have permission to do that.") => new ApiError('FORBIDDEN', message, { status: 403 });
const notFound = (what: string) => new ApiError('NOT_FOUND', `${what} not found.`, { status: 404 });
const conflict = (message: string, field?: string) =>
  new ApiError('CONFLICT', message, { status: 409, fieldErrors: field ? [{ field, message }] : [] });
const notApproved = (message = 'Your business is not verified yet. This action is available once verification completes.') =>
  new ApiError('VENDOR_NOT_APPROVED', message, { status: 403 });

const STATUS_BY_CODE: Partial<Record<ApiError['code'], number>> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  VENDOR_NOT_APPROVED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

function publicUser(u: MockUserRecord): User {
  const { passwordHash: _h, passwordSalt: _s, ...user } = u;
  return user;
}

function publicApiKey(k: MockDbData['apiKeys'][number]): ApiKey {
  const { secretHash: _s, ...key } = k;
  return key;
}

const trimOpt = (s: string | undefined): string | undefined => {
  const t = s?.trim();
  return t ? t : undefined;
};

/** Copies `value` onto `obj[key]`, deleting the key when the value is empty (keeps JSON clean). */
function setOpt<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | undefined): void {
  if (value === undefined || value === '') delete obj[key];
  else obj[key] = value;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function createMockBackend(bridge: AuthBridge, options: MockApiOptions = {}): MockBackend {
  const now = options.now ?? (() => new Date());
  const latencyMs = Math.max(0, options.latencyMs ?? (Number.isFinite(env.mockLatencyMs) ? env.mockLatencyMs : 350));
  const liveDrift = options.liveStatusDrift ?? true;
  const store = new MockStore({
    storage: options.storage,
    seed: options.seed,
    now,
    debounceMs: options.persistDebounceMs,
    onError: (message, error) => logger.error('mock-api', message, error),
  });

  // --- failure injection (tests only; off by default for a deterministic UX) ---
  const failQueue: ApiError[] = [];
  let failureRate = 0;
  let failureCode: ApiError['code'] = 'INTERNAL';
  const makeError = (code: ApiError['code']) =>
    new ApiError(code, code === 'NETWORK' ? 'Network request failed' : 'Simulated failure', { status: STATUS_BY_CODE[code] ?? 0 });

  const controls: MockControls = {
    failNext(error = 'INTERNAL', count = 1) {
      for (let i = 0; i < count; i++) failQueue.push(typeof error === 'string' ? makeError(error) : error);
    },
    setFailureRate(rate, code = 'INTERNAL') {
      failureRate = Math.min(1, Math.max(0, rate));
      failureCode = code;
    },
    flush: () => store.flush(),
  };

  const delay = async (): Promise<void> => {
    if (latencyMs <= 0) return;
    const ms = Math.round(latencyMs * (0.6 + Math.random() * 0.8));
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  };

  /** Every API method runs through here: latency → failure injection → handler → deep copy. */
  async function call<T>(handler: (db: MockDbData) => T | Promise<T>): Promise<T> {
    await delay();
    const injected = failQueue.shift();
    if (injected) throw injected;
    if (failureRate > 0 && Math.random() < failureRate) throw makeError(failureCode);
    const db = await store.get();
    return clone(await handler(db));
  }

  // --- auth ---------------------------------------------------------------

  function issueTokens(db: MockDbData, userId: string): AuthTokens {
    const t = now().getTime();
    const session: SessionRecord = {
      accessToken: `mock_at_${randomUuid()}`,
      refreshToken: `mock_rt_${randomUuid()}`,
      userId,
      accessExpiresAt: t + ACCESS_TOKEN_TTL_S * 1000,
      refreshExpiresAt: t + REFRESH_TOKEN_TTL_S * 1000,
      createdAt: t,
    };
    // Drop expired sessions while we're here.
    db.sessions = db.sessions.filter((s) => s.refreshExpiresAt > t);
    db.sessions.push(session);
    store.markDirty('sessions');
    return { accessToken: session.accessToken, refreshToken: session.refreshToken, expiresIn: ACCESS_TOKEN_TTL_S };
  }

  /** Refresh-token rotation: the presented refresh token is consumed. */
  function rotate(db: MockDbData, refreshToken: string): { tokens: AuthTokens; user: MockUserRecord } | null {
    const t = now().getTime();
    const session = db.sessions.find((s) => s.refreshToken === refreshToken);
    if (!session) return null;
    db.sessions = db.sessions.filter((s) => s !== session);
    store.markDirty('sessions');
    const user = db.users.find((u) => u.id === session.userId);
    if (session.refreshExpiresAt <= t || !user) return null;
    return { tokens: issueTokens(db, user.id), user };
  }

  /** Returns the signed-in user, or null — never throws, never refreshes. */
  function peekUser(db: MockDbData): MockUserRecord | null {
    const token = bridge.getAccessToken();
    if (!token) return null;
    const s = db.sessions.find((x) => x.accessToken === token);
    if (!s || s.accessExpiresAt <= now().getTime()) return null;
    return db.users.find((u) => u.id === s.userId) ?? null;
  }

  /**
   * Requires a valid session. Like the HTTP adapter, an expired/unknown access token triggers one
   * transparent refresh; if that fails the session is expired via the bridge.
   */
  function authenticate(db: MockDbData): MockUserRecord {
    const token = bridge.getAccessToken();
    if (!token) throw unauthenticated();
    const user = peekUser(db);
    if (user) return user;
    const refreshToken = bridge.getRefreshToken();
    const rotated = refreshToken ? rotate(db, refreshToken) : null;
    if (rotated) {
      bridge.onTokensRefreshed(rotated.tokens);
      return rotated.user;
    }
    bridge.onSessionExpired();
    throw unauthenticated('Your session has expired. Please sign in again.');
  }

  function requireRole(db: MockDbData, role: User['role']): MockUserRecord {
    const user = authenticate(db);
    if (user.role !== role) {
      throw forbidden(role === 'PLATFORM_ADMIN' ? 'Platform administrators only.' : 'This area is for charging network operators.');
    }
    return user;
  }

  function requireVendor(db: MockDbData): { user: MockUserRecord; vendor: Vendor } {
    const user = requireRole(db, 'VENDOR_ADMIN');
    const vendor = db.vendors.find((v) => v.id === user.vendorId);
    if (!vendor) throw notFound('Vendor');
    return { user, vendor };
  }

  /** Pending vendors may draft (unpublished) stations; rejected/suspended vendors are read-only. */
  function requireVendorCanEdit(vendor: Vendor): void {
    if (vendor.status === 'REJECTED' || vendor.status === 'SUSPENDED') {
      throw notApproved(
        vendor.status === 'SUSPENDED'
          ? 'Your business account is suspended. Contact eChargeX support.'
          : 'Your business verification was rejected. Update your details to resubmit.',
      );
    }
  }

  function findUserByEmail(db: MockDbData, email: string): MockUserRecord | undefined {
    const e = normalizeEmail(email);
    return db.users.find((u) => u.email === e);
  }

  function createUser(db: MockDbData, req: { name: string; email: string; password: string; phone?: string }, role: User['role'], vendorId?: string) {
    const passwordSalt = randomHex(8);
    const user: MockUserRecord = {
      id: randomUuid(),
      email: normalizeEmail(req.email),
      name: req.name.trim(),
      role,
      vehicles: [],
      createdAt: now().toISOString(),
      passwordSalt,
      passwordHash: hashPassword(req.password, passwordSalt),
    };
    const phone = trimOpt(req.phone);
    if (phone) user.phone = phone;
    if (vendorId) user.vendorId = vendorId;
    db.users.push(user);
    store.markDirty('users');
    return user;
  }

  // --- visibility & aggregates ---------------------------------------------

  const approvedVendorIds = (db: MockDbData) => new Set(db.vendors.filter((v) => v.status === 'APPROVED').map((v) => v.id));

  function publicStations(db: MockDbData): Station[] {
    const approved = approvedVendorIds(db);
    return db.stations.filter((s) => s.isPublished && approved.has(s.vendorId));
  }

  function canView(db: MockDbData, s: Station, viewer: MockUserRecord | null): boolean {
    if (s.isPublished && approvedVendorIds(db).has(s.vendorId)) return true;
    if (!viewer) return false;
    return viewer.role === 'PLATFORM_ADMIN' || (viewer.role === 'VENDOR_ADMIN' && viewer.vendorId === s.vendorId);
  }

  function getVisibleStation(db: MockDbData, id: string): Station {
    const s = db.stations.find((x) => x.id === id);
    if (!s || !canView(db, s, peekUser(db))) throw notFound('Station');
    return s;
  }

  function refreshVendorAggregates(db: MockDbData, vendorId: string): void {
    const vendor = db.vendors.find((v) => v.id === vendorId);
    if (!vendor) return;
    vendor.stationCount = db.stations.filter((s) => s.vendorId === vendorId && s.isPublished).length;
    // Stations' reviews and (for super-app partners) service ratings.
    vendor.rating = vendorRatingSummary(db, vendorId);
    store.markDirty('vendors');
  }

  function refreshStationRating(db: MockDbData, station: Station): void {
    station.rating = ratingFromReviews(db.reviews.filter((r) => r.stationId === station.id));
    store.markDirty('stations');
    refreshVendorAggregates(db, station.vendorId);
  }

  // --- "near me anywhere" & live feel ---------------------------------------

  function ensureNearbyStations(db: MockDbData, center: GeoPoint, text: string | undefined): void {
    if (text?.trim()) return;
    const cell = `${center.lat.toFixed(1)},${center.lng.toFixed(1)}`;
    if (db.meta.generatedCells.includes(cell)) return;
    if (withinRadius(publicStations(db), center, NEARBY_CHECK_RADIUS_KM).length >= NEARBY_MIN_STATIONS) return;
    const seed = (hashString(`nearby:${cell}`) ^ db.meta.seed) >>> 0;
    const { stations, reviews } = generateNearbyDataset(center, NEARBY_GENERATE_COUNT, seed, db.vendors, now());
    const existing = new Set(db.stations.map((s) => s.id));
    const fresh = stations.filter((s) => !existing.has(s.id));
    const freshIds = new Set(fresh.map((s) => s.id));
    db.stations.push(...fresh);
    db.reviews.push(...reviews.filter((r) => freshIds.has(r.stationId)));
    db.meta.generatedCells.push(cell);
    new Set(fresh.map((s) => s.vendorId)).forEach((vendorId) => refreshVendorAggregates(db, vendorId));
    store.markDirty('stations', 'reviews', 'meta');
    logger.info('mock-api', `Generated ${fresh.length} demo stations around ${cell}`);
  }

  let lastDriftAt = 0;
  /** Occasionally flips a few connector statuses so availability feels live. */
  function driftStatuses(db: MockDbData, candidates: Station[]): void {
    if (!liveDrift || candidates.length === 0) return;
    const t = now().getTime();
    if (t - lastDriftAt < DRIFT_INTERVAL_MS) return;
    lastDriftAt = t;
    const viewer = peekUser(db);
    const live = liveConnectorIds(db);
    const pool = candidates.filter(
      (s) => s.vendorId !== viewer?.vendorId && t - new Date(s.updatedAt).getTime() > 10 * 60_000,
    );
    if (pool.length === 0) return;
    const rand = mulberry32(hashString(`drift:${Math.floor(t / DRIFT_INTERVAL_MS)}`));
    const iso = new Date(t).toISOString();
    let changed = false;
    for (let i = 0; i < Math.min(3, pool.length); i++) {
      const station = pool[Math.floor(rand() * pool.length)]!;
      const c = station.connectors[Math.floor(rand() * station.connectors.length)];
      if (!c || live.has(c.id)) continue; // never flip a connector held by an in-app session
      const r = rand();
      const next: ConnectorStatus | null =
        c.status === 'AVAILABLE' ? (r < 0.75 ? 'OCCUPIED' : 'RESERVED') : c.status === 'OCCUPIED' ? 'AVAILABLE' : c.status === 'RESERVED' ? (r < 0.5 ? 'OCCUPIED' : 'AVAILABLE') : null;
      if (!next) continue; // faults (OUT_OF_SERVICE / UNKNOWN) are only changed by operators
      c.status = next;
      c.lastStatusAt = iso;
      changed = true;
    }
    if (changed) store.markDirty('stations');
  }

  // --- vendor station mapping ---------------------------------------------

  function nextEvseNumber(db: MockDbData, vendorId: string): number {
    let max = 1000;
    for (const s of db.stations) {
      if (s.vendorId !== vendorId) continue;
      for (const c of s.connectors) {
        const m = /\*E(\d+)\*/.exec(c.evseId);
        const n = m ? Number(m[1]) : 0;
        if (n < 9_000_000 && n > max) max = n; // ignore synthetic "nearby" ids (E9xxxxxxx)
      }
    }
    return max + 1;
  }

  function buildStation(db: MockDbData, vendor: Vendor, input: StationInput, existing?: Station): Station {
    const t = now().toISOString();
    const id = existing?.id ?? randomUuid();
    const party = vendor.ocpiPartyId ?? 'IN*ECX';
    const evseIds = new Set(
      db.stations.filter((s) => s.vendorId === vendor.id && s.id !== id).flatMap((s) => s.connectors.map((c) => c.evseId)),
    );
    const prefix = existing?.connectors[0]?.evseId.replace(/\*\d+$/, '') ?? `${party}*E${nextEvseNumber(db, vendor.id)}`;
    let seq = existing ? Math.max(0, ...existing.connectors.map((c) => Number(/\*(\d+)$/.exec(c.evseId)?.[1] ?? 0))) : 0;

    const connectors: Connector[] = input.connectors.map((ci) => {
      const prev = ci.id ? existing?.connectors.find((c) => c.id === ci.id) : undefined;
      let evseId = trimOpt(ci.evseId) ?? prev?.evseId;
      if (!evseId) evseId = `${prefix}*${++seq}`;
      if (evseIds.has(evseId)) throw conflict(`EVSE id ${evseId} is already used by another station.`, 'connectors');
      evseIds.add(evseId);
      const status = ci.status ?? prev?.status ?? 'AVAILABLE';
      const tariff = { ...ci.tariff };
      (['pricePerMinute', 'sessionFee', 'idleFeePerMinute'] as const).forEach((k) => {
        if (tariff[k] === undefined || tariff[k] === null) delete tariff[k];
      });
      return {
        id: prev?.id ?? randomUuid(),
        stationId: id,
        evseId,
        type: ci.type,
        powerType: ci.powerType,
        maxPowerKw: ci.maxPowerKw,
        status,
        tariff,
        lastStatusAt: prev && prev.status === status ? prev.lastStatusAt : t,
      };
    });

    const station: Station = {
      id,
      vendorId: vendor.id,
      vendorName: vendor.name,
      name: input.name.trim(),
      address: { ...input.address, line1: input.address.line1.trim(), city: input.address.city.trim(), state: input.address.state.trim(), postalCode: input.address.postalCode.trim() },
      location: { lat: input.location.lat, lng: input.location.lng },
      openingHours: input.openingHours.twentyFourSeven ? { twentyFourSeven: true } : { twentyFourSeven: false, periods: input.openingHours.periods ?? [] },
      amenities: Array.from(new Set(input.amenities)),
      accessType: input.accessType,
      parkingFee: input.parkingFee,
      photos: input.photos.slice(),
      connectors,
      rating: existing?.rating ?? { average: 0, count: 0 },
      isPublished: input.isPublished,
      isVerified: true,
      createdAt: existing?.createdAt ?? t,
      updatedAt: t,
    };
    setOpt(station, 'description', trimOpt(input.description));
    setOpt(station, 'parkingNotes', trimOpt(input.parkingNotes));
    setOpt(station, 'phone', trimOpt(input.phone));
    setOpt(station.address, 'line2', trimOpt(input.address.line2));
    return station;
  }

  function ownStation(db: MockDbData, vendorId: string, stationId: string): Station {
    const s = db.stations.find((x) => x.id === stationId && x.vendorId === vendorId);
    if (!s) throw notFound('Station'); // tenant isolation: other vendors' stations simply don't exist
    return s;
  }

  function uniquePartyId(db: MockDbData, name: string): string {
    const taken = new Set(db.vendors.map((v) => v.ocpiPartyId));
    const letters = (name.toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').split('');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const candidates = [letters.slice(0, 3).join(''), ...alphabet.split('').map((c) => `${letters[0]}${letters[1]}${c}`)];
    for (const c of candidates) if (!taken.has(`IN*${c}`)) return `IN*${c}`;
    for (;;) {
      const c = `IN*${letters[0]}${randomHex(1).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`.slice(0, 6);
      if (!taken.has(c)) return c;
    }
  }

  // --- vehicles -------------------------------------------------------------

  function normalizePrimary(vehicles: Vehicle[], preferId?: string): void {
    if (vehicles.length === 0) return;
    const primary = (preferId && vehicles.find((v) => v.id === preferId && v.isPrimary)) || vehicles.find((v) => v.isPrimary) || vehicles[0]!;
    vehicles.forEach((v) => (v.isPrimary = v === primary));
  }

  // -------------------------------------------------------------------------
  // API surface
  // -------------------------------------------------------------------------

  const commerce = createCommerceApi({ call, now, store, authenticate, peekUser, requireRole, requireVendor, requireVendorCanEdit });

  const api: EChargeXApi = {
    mode: 'mock',

    marketplace: commerce.marketplace,
    wallet: commerce.wallet,
    sessions: commerce.sessions,
    bookings: commerce.bookings,

    auth: {
      login: (req) =>
        call((db) => {
          validateLogin(req?.email, req?.password);
          const user = findUserByEmail(db, req.email);
          if (!user || !verifyPassword(req.password, user.passwordSalt, user.passwordHash)) {
            throw unauthenticated('Incorrect email or password.');
          }
          return { user: publicUser(user), tokens: issueTokens(db, user.id) };
        }),

      registerDriver: (req) =>
        call((db) => {
          validateRegisterDriver(req);
          if (findUserByEmail(db, req.email)) throw conflict('An account with this email already exists.', 'email');
          const user = createUser(db, req, 'DRIVER');
          return { user: publicUser(user), tokens: issueTokens(db, user.id) };
        }),

      registerVendor: (req) =>
        call((db) => {
          validateRegisterVendor(req);
          if (findUserByEmail(db, req.admin.email)) throw conflict('An account with this email already exists.', 'admin.email');
          const taxId = req.company.taxId.trim().toUpperCase();
          if (db.vendors.some((v) => v.taxId === taxId)) throw conflict('A business with this tax id is already registered.', 'company.taxId');
          if (db.vendors.some((v) => v.name.toLowerCase() === req.company.name.trim().toLowerCase())) {
            throw conflict('A network with this brand name is already registered.', 'company.name');
          }
          const t = now().toISOString();
          const c = req.company;
          const vendor: Vendor = {
            id: randomUuid(),
            name: c.name.trim(),
            legalName: c.legalName.trim(),
            taxId,
            supportEmail: normalizeEmail(c.supportEmail),
            supportPhone: c.supportPhone.trim(),
            brandColor: c.brandColor ?? '#0F766E',
            address: { ...c.address },
            status: 'PENDING',
            ocpiPartyId: uniquePartyId(db, c.name),
            stationCount: 0,
            rating: { average: 0, count: 0 },
            categories: c.categories && c.categories.length > 0 ? Array.from(new Set(c.categories)) : ['CHARGING_NETWORK'],
            commissionPlan: req.commissionPlan ?? 'STARTER',
            commissionRateOverridePct: null,
            serviceCount: 0,
            createdAt: t,
            updatedAt: t,
          };
          setOpt(vendor, 'website', trimOpt(c.website));
          db.vendors.push(vendor);
          store.markDirty('vendors');
          const user = createUser(db, req.admin, 'VENDOR_ADMIN', vendor.id);
          return { user: publicUser(user), tokens: issueTokens(db, user.id), vendor };
        }),

      refresh: (refreshToken) =>
        call((db) => {
          const rotated = refreshToken ? rotate(db, refreshToken) : null;
          if (!rotated) throw unauthenticated('Your session has expired. Please sign in again.');
          return rotated.tokens;
        }),

      logout: () =>
        call((db) => {
          const token = bridge.getAccessToken();
          const refresh = bridge.getRefreshToken();
          const before = db.sessions.length;
          db.sessions = db.sessions.filter((s) => s.accessToken !== token && s.refreshToken !== refresh);
          if (db.sessions.length !== before) store.markDirty('sessions');
        }),

      me: () => call((db) => publicUser(authenticate(db))),

      requestPasswordReset: (email) =>
        call(() => {
          const v = new Validator();
          v.email('email', email);
          v.throwIfInvalid();
          // Always succeeds (never reveal whether an account exists).
          logger.info('mock-api', 'Password reset requested (demo mode: no email is sent)');
        }),
    },

    stations: {
      search: (query) =>
        call((db) => {
          const q = normalizeQuery(query);
          ensureNearbyStations(db, q.center, q.text);
          const visible = publicStations(db);
          driftStatuses(db, withinRadius(visible, q.center, q.radiusKm).map((x) => x.station));
          return runSearch(visible, q, now());
        }),

      get: (id, from) =>
        call((db) => {
          const s = getVisibleStation(db, id);
          return toSearchResult(s, distanceFrom(from, s.location), now());
        }),

      reviews: (id, page = 1) =>
        call((db) => {
          getVisibleStation(db, id);
          const p = Number.isInteger(page) && page > 0 ? page : 1;
          const list = db.reviews.filter((r) => r.stationId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          return paginate(list, p, REVIEWS_PAGE_SIZE);
        }),

      addReview: (id, req) =>
        call((db) => {
          const user = authenticate(db);
          const station = getVisibleStation(db, id);
          if (user.role === 'VENDOR_ADMIN' && user.vendorId === station.vendorId) throw forbidden("You can't review your own network's stations.");
          validateReview(req);
          const t = now().toISOString();
          // One active review per driver per station — resubmitting updates it (PRD FR-40).
          let review = db.reviews.find((r) => r.stationId === id && r.userId === user.id);
          if (!review) {
            review = { id: randomUuid(), stationId: id, userId: user.id, userName: user.name, rating: req.rating, createdAt: t };
            db.reviews.push(review);
          }
          review.rating = req.rating;
          review.userName = user.name;
          review.createdAt = t;
          setOpt(review, 'comment', trimOpt(req.comment));
          setOpt(review, 'connectorType', req.connectorType);
          setOpt(review, 'chargedSuccessfully', req.chargedSuccessfully);
          store.markDirty('reviews');
          refreshStationRating(db, station);
          return review;
        }),

      reportIssue: (id, req) =>
        call((db) => {
          const user = authenticate(db);
          const station = getVisibleStation(db, id);
          validateIssue(req, station.connectors.map((c) => c.id), ISSUE_CATEGORIES);
          const issue: IssueReport = { id: randomUuid(), stationId: id, userId: user.id, category: req.category, status: 'OPEN', createdAt: now().toISOString() };
          setOpt(issue, 'connectorId', req.connectorId);
          setOpt(issue, 'description', trimOpt(req.description));
          db.issues.unshift(issue);
          store.markDirty('issues');
          return issue;
        }),
    },

    vendors: {
      list: () =>
        call((db) => db.vendors.filter((v) => v.status === 'APPROVED').sort((a, b) => a.name.localeCompare(b.name))),
      get: (id) =>
        call((db) => {
          const v = db.vendors.find((x) => x.id === id);
          const viewer = peekUser(db);
          const allowed = v && (v.status === 'APPROVED' || viewer?.role === 'PLATFORM_ADMIN' || viewer?.vendorId === v.id);
          if (!v || !allowed) throw notFound('Vendor');
          return v;
        }),
    },

    me: {
      updateProfile: (req) =>
        call((db) => {
          const user = authenticate(db);
          validateProfile(req);
          if (req.name !== undefined) user.name = req.name.trim();
          if (req.phone !== undefined) setOpt(user, 'phone', trimOpt(req.phone));
          if (req.avatarUrl !== undefined) setOpt(user, 'avatarUrl', trimOpt(req.avatarUrl));
          // Keep the denormalised reviewer name in sync.
          db.reviews.forEach((r) => {
            if (r.userId === user.id) r.userName = user.name;
          });
          store.markDirty('users', 'reviews');
          return publicUser(user);
        }),

      deleteAccount: () =>
        call((db) => {
          const user = authenticate(db);
          db.users = db.users.filter((u) => u.id !== user.id);
          db.sessions = db.sessions.filter((s) => s.userId !== user.id);
          delete db.favorites[user.id];
          // Reviews stay (station history) but are anonymised.
          db.reviews.forEach((r) => {
            if (r.userId === user.id) r.userName = 'Former member';
          });
          // Wallet data goes; bookings stay in partner history (anonymised).
          db.wallets = db.wallets.filter((w) => w.userId !== user.id);
          db.walletTransactions = db.walletTransactions.filter((t) => t.userId !== user.id);
          db.bookings.forEach((b) => {
            if (b.userId === user.id) b.userName = 'Former member';
          });
          store.markDirty('users', 'sessions', 'favorites', 'reviews', 'wallets', 'walletTransactions', 'bookings');
        }),

      favoriteIds: () =>
        call((db) => {
          const user = authenticate(db);
          const existing = new Set(db.stations.map((s) => s.id));
          return (db.favorites[user.id] ?? []).filter((id) => existing.has(id));
        }),

      favoriteStations: (from) =>
        call((db) => {
          const user = authenticate(db);
          const t = now();
          return (db.favorites[user.id] ?? [])
            .map((id) => db.stations.find((s) => s.id === id))
            .filter((s): s is Station => !!s && canView(db, s, user))
            .map((s) => toSearchResult(s, distanceFrom(from, s.location), t));
        }),

      addFavorite: (stationId) =>
        call((db) => {
          const user = authenticate(db);
          getVisibleStation(db, stationId);
          const list = db.favorites[user.id] ?? [];
          if (!list.includes(stationId)) db.favorites[user.id] = [stationId, ...list];
          store.markDirty('favorites');
        }),

      removeFavorite: (stationId) =>
        call((db) => {
          const user = authenticate(db);
          db.favorites[user.id] = (db.favorites[user.id] ?? []).filter((id) => id !== stationId);
          store.markDirty('favorites');
        }),

      addVehicle: (input) =>
        call((db) => {
          const user = authenticate(db);
          validateVehicle(input, false);
          if (user.vehicles.length >= 10) throw new ApiError('VALIDATION_FAILED', 'You can save up to 10 vehicles.', { status: 400 });
          const vehicle: Vehicle = {
            id: randomUuid(),
            make: input.make.trim(),
            model: input.model.trim(),
            connectorTypes: Array.from(new Set(input.connectorTypes)),
            isPrimary: input.isPrimary || user.vehicles.length === 0,
          };
          setOpt(vehicle, 'nickname', trimOpt(input.nickname));
          setOpt(vehicle, 'batteryKwh', input.batteryKwh);
          user.vehicles.push(vehicle);
          normalizePrimary(user.vehicles, vehicle.isPrimary ? vehicle.id : undefined);
          store.markDirty('users');
          return vehicle;
        }),

      updateVehicle: (id, input) =>
        call((db) => {
          const user = authenticate(db);
          const vehicle = user.vehicles.find((v) => v.id === id);
          if (!vehicle) throw notFound('Vehicle');
          validateVehicle(input, true);
          if (input.make !== undefined) vehicle.make = input.make.trim();
          if (input.model !== undefined) vehicle.model = input.model.trim();
          if (input.nickname !== undefined) setOpt(vehicle, 'nickname', trimOpt(input.nickname));
          if (input.batteryKwh !== undefined) setOpt(vehicle, 'batteryKwh', input.batteryKwh);
          if (input.connectorTypes !== undefined) vehicle.connectorTypes = Array.from(new Set(input.connectorTypes));
          if (input.isPrimary !== undefined) vehicle.isPrimary = input.isPrimary;
          normalizePrimary(user.vehicles, input.isPrimary ? vehicle.id : undefined);
          store.markDirty('users');
          return vehicle;
        }),

      removeVehicle: (id) =>
        call((db) => {
          const user = authenticate(db);
          if (!user.vehicles.some((v) => v.id === id)) throw notFound('Vehicle');
          user.vehicles = user.vehicles.filter((v) => v.id !== id);
          normalizePrimary(user.vehicles);
          store.markDirty('users');
        }),
    },

    vendorPortal: {
      getMyVendor: () => call((db) => requireVendor(db).vendor),

      updateMyVendor: (patch) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          if (vendor.status === 'SUSPENDED') throw notApproved('Your business account is suspended. Contact eChargeX support.');
          validateVendorPatch(patch, vendor.address.country);
          if (patch.taxId !== undefined) {
            const taxId = patch.taxId.trim().toUpperCase();
            if (db.vendors.some((v) => v.id !== vendor.id && v.taxId === taxId)) throw conflict('A business with this tax id is already registered.', 'taxId');
            vendor.taxId = taxId;
          }
          if (patch.name !== undefined) vendor.name = patch.name.trim();
          if (patch.legalName !== undefined) vendor.legalName = patch.legalName.trim();
          if (patch.website !== undefined) setOpt(vendor, 'website', trimOpt(patch.website));
          if (patch.supportEmail !== undefined) vendor.supportEmail = normalizeEmail(patch.supportEmail);
          if (patch.supportPhone !== undefined) vendor.supportPhone = patch.supportPhone.trim();
          if (patch.brandColor !== undefined) vendor.brandColor = patch.brandColor;
          if (patch.logoUrl !== undefined) setOpt(vendor, 'logoUrl', trimOpt(patch.logoUrl));
          if (patch.address !== undefined) vendor.address = { ...patch.address };
          if (patch.categories !== undefined) vendor.categories = Array.from(new Set(patch.categories));
          // Correcting a rejected application resubmits it for review (PRD FR-54).
          if (vendor.status === 'REJECTED') {
            vendor.status = 'PENDING';
            delete vendor.statusReason;
          }
          vendor.updatedAt = now().toISOString();
          db.stations.forEach((s) => {
            if (s.vendorId === vendor.id) s.vendorName = vendor.name;
          });
          db.services.forEach((s) => {
            if (s.vendorId !== vendor.id) return;
            s.vendorName = vendor.name;
            s.vendorBrandColor = vendor.brandColor;
          });
          store.markDirty('vendors', 'stations', 'services');
          return vendor;
        }),

      dashboard: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          return buildDashboard(vendor, db.stations.filter((s) => s.vendorId === vendor.id), db.issues, now());
        }),

      listStations: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          return db.stations.filter((s) => s.vendorId === vendor.id).sort((a, b) => a.name.localeCompare(b.name));
        }),

      getStation: (id) => call((db) => ownStation(db, requireVendor(db).vendor.id, id)),

      createStation: (input) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          requireVendorCanEdit(vendor);
          validateStationInput(input);
          if (input.isPublished && vendor.status !== 'APPROVED') {
            throw notApproved('You can save drafts now and publish once your business is verified.');
          }
          const station = buildStation(db, vendor, input);
          db.stations.push(station);
          store.markDirty('stations');
          refreshVendorAggregates(db, vendor.id);
          return station;
        }),

      updateStation: (id, input) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const existing = ownStation(db, vendor.id, id);
          requireVendorCanEdit(vendor);
          validateStationInput(input);
          if (input.isPublished && vendor.status !== 'APPROVED') {
            throw notApproved('You can save drafts now and publish once your business is verified.');
          }
          const station = buildStation(db, vendor, input, existing);
          db.stations[db.stations.indexOf(existing)] = station;
          store.markDirty('stations');
          refreshVendorAggregates(db, vendor.id);
          return station;
        }),

      deleteStation: (id) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const station = ownStation(db, vendor.id, id);
          requireVendorCanEdit(vendor);
          db.stations = db.stations.filter((s) => s !== station);
          db.reviews = db.reviews.filter((r) => r.stationId !== id);
          store.markDirty('stations', 'reviews');
          refreshVendorAggregates(db, vendor.id);
        }),

      setConnectorStatus: (stationId, connectorId, status) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const station = ownStation(db, vendor.id, stationId);
          requireVendorCanEdit(vendor);
          const v = new Validator();
          v.oneOf('status', status, CONNECTOR_STATUSES, 'Status');
          v.throwIfInvalid();
          const connector = station.connectors.find((c) => c.id === connectorId);
          if (!connector) throw notFound('Connector');
          const t = now().toISOString();
          connector.status = status;
          connector.lastStatusAt = t;
          station.updatedAt = t;
          store.markDirty('stations');
          return connector;
        }),

      issues: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const ids = new Set(db.stations.filter((s) => s.vendorId === vendor.id).map((s) => s.id));
          return db.issues.filter((i) => ids.has(i.stationId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }),

      updateIssue: (id, status) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const issue = db.issues.find((i) => i.id === id);
          if (!issue || !db.stations.some((s) => s.id === issue.stationId && s.vendorId === vendor.id)) throw notFound('Issue');
          const v = new Validator();
          v.oneOf('status', status, ISSUE_STATUSES, 'Status');
          v.throwIfInvalid();
          issue.status = status;
          store.markDirty('issues');
          return issue;
        }),

      reviews: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const ids = new Set(db.stations.filter((s) => s.vendorId === vendor.id).map((s) => s.id));
          return db.reviews.filter((r) => ids.has(r.stationId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }),

      replyToReview: (reviewId, message) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const review = db.reviews.find((r) => r.id === reviewId);
          if (!review || !db.stations.some((s) => s.id === review.stationId && s.vendorId === vendor.id)) throw notFound('Review');
          requireVendorCanEdit(vendor);
          const v = new Validator();
          v.text('message', message, { min: 2, max: 1000, label: 'Reply' });
          v.throwIfInvalid();
          review.vendorReply = { message: message.trim(), createdAt: now().toISOString() };
          store.markDirty('reviews');
          return review;
        }),

      listApiKeys: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          return db.apiKeys.filter((k) => k.vendorId === vendor.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(publicApiKey);
        }),

      createApiKey: (req) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          if (vendor.status !== 'APPROVED') throw notApproved('API keys are available once your business is verified.');
          validateApiKey(req);
          const secret = `ecx_live_${randomHex(16)}`;
          const record = {
            id: randomUuid(),
            vendorId: vendor.id,
            label: req.label.trim(),
            prefix: secret.slice(0, 13),
            scopes: Array.from(new Set(req.scopes)),
            createdAt: now().toISOString(),
            secretHash: sha256Hex(secret),
          };
          db.apiKeys.push(record);
          store.markDirty('apiKeys');
          return { ...publicApiKey(record), secret };
        }),

      ...commerce.vendorPortal,

      revokeApiKey: (id) =>
        call((db) => {
          const { vendor } = requireVendor(db);
          const key = db.apiKeys.find((k) => k.id === id && k.vendorId === vendor.id);
          if (!key) throw notFound('API key');
          if (!key.revokedAt) key.revokedAt = now().toISOString();
          store.markDirty('apiKeys');
        }),
    },

    admin: {
      listVendors: (status) =>
        call((db) => {
          requireRole(db, 'PLATFORM_ADMIN');
          return db.vendors.filter((v) => !status || v.status === status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }),

      setVendorStatus: (id, status, reason) =>
        call((db) => {
          requireRole(db, 'PLATFORM_ADMIN');
          const vendor = db.vendors.find((v) => v.id === id);
          if (!vendor) throw notFound('Vendor');
          const v = new Validator();
          v.oneOf('status', status, VENDOR_STATUSES, 'Status');
          if (reason !== undefined) v.text('reason', reason, { max: 500, required: false, label: 'Reason' });
          v.throwIfInvalid();
          vendor.status = status;
          if (status === 'APPROVED') delete vendor.statusReason;
          else setOpt(vendor, 'statusReason', trimOpt(reason));
          vendor.updatedAt = now().toISOString();
          store.markDirty('vendors');
          refreshVendorAggregates(db, vendor.id);
          return vendor;
        }),

      stats: () =>
        call((db): AdminStats => {
          requireRole(db, 'PLATFORM_ADMIN');
          const vendors = Object.fromEntries(VENDOR_STATUSES.map((s) => [s, 0])) as Record<VendorStatus, number>;
          db.vendors.forEach((v) => (vendors[v.status] += 1));
          return {
            vendors,
            stations: db.stations.length,
            publishedStations: publicStations(db).length,
            connectors: db.stations.reduce((n, s) => n + s.connectors.length, 0),
            // Like apps/api, which seeds synthetic customers and station reviewers as DRIVER users.
            drivers: db.users.filter((u) => u.role === 'DRIVER').length + (db.meta.syntheticDriverCount ?? 0),
            openIssues: db.issues.filter((i) => i.status !== 'RESOLVED').length,
          };
        }),

      ...commerce.admin,
    },

    demo: {
      reset: async () => {
        await delay();
        await store.reset();
        lastDriftAt = 0;
      },
      approveMyVendor: () =>
        call((db) => {
          const { vendor } = requireVendor(db);
          vendor.status = 'APPROVED';
          delete vendor.statusReason;
          vendor.updatedAt = now().toISOString();
          store.markDirty('vendors');
          refreshVendorAggregates(db, vendor.id);
          return vendor;
        }),
    },
  };

  return { api, store, controls };
}

/** The app-facing factory (see src/api/client.ts). */
export function createMockApi(bridge: AuthBridge, options?: MockApiOptions): EChargeXApi {
  return createMockBackend(bridge, options).api;
}
