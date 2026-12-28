import { DEMO_PASSWORD, haversineKm, type AuthTokens, type StationInput, type Vendor } from '@echargex/shared';

import { ApiError } from '../errors';
import type { AuthBridge } from '../types';
import { ACCESS_TOKEN_TTL_S, createMockApi, createMockBackend, type KeyValueStorage, type MockApiOptions } from './index';
import { storageKey } from './store';

jest.mock('@/services/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const BLR = { lat: 12.9716, lng: 77.5946 };
const LONDON = { lat: 51.5072, lng: -0.1276 };
// Monday 2026-12-21 12:00 local-ish; tests that depend on hours use explicit times.
const T0 = new Date('2026-12-21T06:30:00.000Z').getTime();

function memoryStorage(): KeyValueStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getAllKeys: async () => [...map.keys()],
  };
}

function setup(opts: Partial<MockApiOptions> & { storage?: KeyValueStorage } = {}) {
  const state: { tokens: AuthTokens | null; expired: number; refreshed: number } = { tokens: null, expired: 0, refreshed: 0 };
  const clock = { t: T0 };
  const bridge: AuthBridge = {
    getAccessToken: () => state.tokens?.accessToken ?? null,
    getRefreshToken: () => state.tokens?.refreshToken ?? null,
    onTokensRefreshed: (t) => {
      state.tokens = t;
      state.refreshed++;
    },
    onSessionExpired: () => {
      state.tokens = null;
      state.expired++;
    },
  };
  const storage = opts.storage ?? memoryStorage();
  const backend = createMockBackend(bridge, {
    latencyMs: 0,
    storage,
    now: () => new Date(clock.t),
    liveStatusDrift: false,
    persistDebounceMs: 0,
    ...opts,
  });
  const signIn = async (email: string, password = DEMO_PASSWORD) => {
    const session = await backend.api.auth.login({ email, password });
    state.tokens = session.tokens;
    return session;
  };
  return { ...backend, state, clock, storage, signIn };
}

async function expectApiError(p: Promise<unknown>, code: ApiError['code'], status?: number): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    const err = e as ApiError;
    expect(err.code).toBe(code);
    if (status !== undefined) expect(err.status).toBe(status);
    return err;
  }
  throw new Error(`Expected ApiError ${code}`);
}

const isChargingNetwork = (v: Vendor) => !!v.categories?.includes('CHARGING_NETWORK');

const draftInput = (overrides: Partial<StationInput> = {}): StationInput => ({
  name: 'Test Hub – Lavelle Road',
  address: { line1: '12 Lavelle Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
  location: { lat: 12.9698, lng: 77.5986 },
  openingHours: { twentyFourSeven: true },
  amenities: ['CAFE', 'RESTROOM'],
  accessType: 'PUBLIC',
  parkingFee: false,
  photos: [],
  connectors: [
    { type: 'CCS2', powerType: 'DC', maxPowerKw: 60, tariff: { currency: 'INR', pricePerKwh: 21 } },
    { type: 'TYPE2', powerType: 'AC_3_PHASE', maxPowerKw: 22, tariff: { currency: 'INR', pricePerKwh: 15 } },
  ],
  isPublished: false,
  ...overrides,
});

describe('mock API — smoke (app factory, default AsyncStorage)', () => {
  it('driver signs in and finds Bengaluru stations sorted by distance', async () => {
    let tokens: AuthTokens | null = null;
    const api = createMockApi(
      {
        getAccessToken: () => tokens?.accessToken ?? null,
        getRefreshToken: () => tokens?.refreshToken ?? null,
        onTokensRefreshed: (t) => (tokens = t),
        onSessionExpired: () => (tokens = null),
      },
      { latencyMs: 0, liveStatusDrift: false },
    );
    expect(api.mode).toBe('mock');
    const session = await api.auth.login({ email: 'driver@echargex.demo', password: 'Demo@1234' });
    tokens = session.tokens;
    expect(session.user.vehicles[0]).toMatchObject({ make: 'Tata', model: 'Nexon EV', isPrimary: true });
    const res = await api.stations.search({ center: BLR, sort: 'DISTANCE' });
    expect(res.items.length).toBeGreaterThan(10);
    expect(res.items[0]!.distanceKm).toBeLessThan(1);
    expect(res.items.every((s, i, a) => i === 0 || a[i - 1]!.distanceKm <= s.distanceKm)).toBe(true);
    expect((await api.me.favoriteStations(BLR)).length).toBe(3);
  });
});

describe('mock API — auth', () => {
  it('signs in demo users and never leaks password data', async () => {
    const { api, signIn } = setup();
    const session = await signIn('Driver@EchargeX.demo ');
    expect(session.user.role).toBe('DRIVER');
    expect(session.user.name).toBe('Aarav Sharma');
    expect(session.tokens.accessToken).toMatch(/^mock_at_/);
    expect(session.tokens.expiresIn).toBe(ACCESS_TOKEN_TTL_S);
    expect(JSON.stringify(session)).not.toMatch(/password/i);
    expect((await api.auth.me()).email).toBe('driver@echargex.demo');
  });

  it('rejects bad credentials and missing tokens', async () => {
    const { api } = setup();
    await expectApiError(api.auth.login({ email: 'driver@echargex.demo', password: 'nope1234' }), 'UNAUTHENTICATED', 401);
    await expectApiError(api.auth.me(), 'UNAUTHENTICATED', 401);
    const err = await expectApiError(api.auth.login({ email: 'not-an-email', password: '' }), 'VALIDATION_FAILED', 400);
    expect(err.fieldErrors.map((f) => f.field).sort()).toEqual(['email', 'password']);
  });

  it('registers drivers with validation and duplicate detection', async () => {
    const { api, state } = setup();
    const bad = await expectApiError(api.auth.registerDriver({ name: 'A', email: 'x', password: 'short' }), 'VALIDATION_FAILED');
    expect(bad.fieldErrors.map((f) => f.field).sort()).toEqual(['email', 'name', 'password']);
    await expectApiError(
      api.auth.registerDriver({ name: 'Someone', email: 'driver@echargex.demo', password: 'Secret123' }),
      'CONFLICT',
      409,
    );
    const s = await api.auth.registerDriver({ name: 'Meera Iyer', email: 'meera@example.com', password: 'Secret123' });
    state.tokens = s.tokens;
    expect((await api.auth.me()).role).toBe('DRIVER');
    await api.auth.logout();
    await expectApiError(api.auth.me(), 'UNAUTHENTICATED');
    expect((await api.auth.login({ email: 'meera@example.com', password: 'Secret123' })).user.name).toBe('Meera Iyer');
  });

  it('rotates refresh tokens and refreshes transparently when the access token expires', async () => {
    const { api, state, clock, signIn } = setup();
    const { tokens } = await signIn('driver@echargex.demo');
    const rotated = await api.auth.refresh(tokens.refreshToken);
    expect(rotated.refreshToken).not.toBe(tokens.refreshToken);
    await expectApiError(api.auth.refresh(tokens.refreshToken), 'UNAUTHENTICATED'); // old one is consumed
    state.tokens = rotated;

    clock.t += (ACCESS_TOKEN_TTL_S + 60) * 1000; // access expired, refresh still valid
    expect((await api.auth.me()).email).toBe('driver@echargex.demo');
    expect(state.refreshed).toBe(1);
    expect(state.tokens?.accessToken).not.toBe(rotated.accessToken);

    clock.t += 31 * 86_400_000; // refresh expired too
    await expectApiError(api.auth.me(), 'UNAUTHENTICATED');
    expect(state.expired).toBe(1);
    expect(state.tokens).toBeNull();
  });
});

describe('mock API — RBAC', () => {
  it('enforces roles and vendor approval', async () => {
    const { api, signIn } = setup();
    await signIn('driver@echargex.demo');
    await expectApiError(api.vendorPortal.dashboard(), 'FORBIDDEN', 403);
    await expectApiError(api.admin.stats(), 'FORBIDDEN', 403);

    await signIn('pending.vendor@echargex.demo');
    const vendor = await api.vendorPortal.getMyVendor();
    expect(vendor.status).toBe('PENDING');
    expect((await api.vendorPortal.dashboard()).totals.stations).toBe(0);
    await expectApiError(api.vendorPortal.createStation(draftInput({ isPublished: true })), 'VENDOR_NOT_APPROVED', 403);
    await expectApiError(api.vendorPortal.createApiKey({ label: 'CSMS', scopes: ['status:write'] }), 'VENDOR_NOT_APPROVED');
    const draft = await api.vendorPortal.createStation(draftInput());
    expect(draft.isPublished).toBe(false);
    expect((await api.stations.get(draft.id)).id).toBe(draft.id); // visible to its owner…
    await signIn('driver@echargex.demo');
    await expectApiError(api.stations.get(draft.id), 'NOT_FOUND'); // …not to drivers
  });

  it('isolates tenants', async () => {
    const { api, signIn } = setup();
    await signIn('admin@echargex.demo');
    const other = (await api.admin.listVendors('APPROVED')).filter(isChargingNetwork)[1]!;
    const otherStation = (await api.stations.search({ center: BLR, radiusKm: 200, vendorIds: [other.id], pageSize: 1 })).items[0]!;
    await signIn('vendor@echargex.demo');
    await expectApiError(api.vendorPortal.getStation(otherStation.id), 'NOT_FOUND');
    await expectApiError(api.vendorPortal.setConnectorStatus(otherStation.id, otherStation.connectors[0]!.id, 'AVAILABLE'), 'NOT_FOUND');
  });
});

describe('mock API — station search', () => {
  it('returns Bengaluru stations sorted by distance with search fields', async () => {
    const { api } = setup();
    const res = await api.stations.search({ center: BLR });
    expect(res.total).toBeGreaterThan(20);
    expect(res.items.length).toBe(Math.min(50, res.total));
    const d = res.items.map((s) => s.distanceKm);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    for (const s of res.items) {
      expect(s.distanceKm).toBeLessThanOrEqual(25);
      expect(s.isPublished).toBe(true);
      expect(s.availability.total).toBe(s.connectors.length);
      expect(s.maxPowerKw).toBe(Math.max(...s.connectors.map((c) => c.maxPowerKw)));
      expect(s.currency).toBe('INR');
    }
  });

  it('filters by connector, power, availability, amenities and text', async () => {
    const { api } = setup();
    const base = { center: BLR, radiusKm: 40, pageSize: 200 };
    const ccs = await api.stations.search({ ...base, connectorTypes: ['CCS2'], minPowerKw: 50 });
    expect(ccs.total).toBeGreaterThan(0);
    ccs.items.forEach((s) => expect(s.connectors.some((c) => c.type === 'CCS2' && c.maxPowerKw >= 50)).toBe(true));

    const avail = await api.stations.search({ ...base, availableOnly: true });
    avail.items.forEach((s) => expect(s.connectors.some((c) => c.status === 'AVAILABLE')).toBe(true));

    const amen = await api.stations.search({ ...base, amenities: ['CAFE', 'WIFI'] });
    amen.items.forEach((s) => expect(s.amenities).toEqual(expect.arrayContaining(['CAFE', 'WIFI'])));

    const text = await api.stations.search({ ...base, text: 'koramangala' });
    expect(text.total).toBeGreaterThanOrEqual(3);
    text.items.forEach((s) => expect(JSON.stringify([s.name, s.address]).toLowerCase()).toContain('koramangala'));

    const allDay = await api.stations.search({ ...base, twentyFourSevenOnly: true, freeParkingOnly: true, minRating: 4 });
    allDay.items.forEach((s) => {
      expect(s.openingHours.twentyFourSeven).toBe(true);
      expect(s.parkingFee).toBe(false);
      expect(s.rating.average).toBeGreaterThanOrEqual(4);
    });
  });

  it('applies openNow against the clock', async () => {
    const { api, clock } = setup();
    const local = new Date(T0);
    local.setHours(3, 0, 0, 0); // 03:00 local: malls are closed
    clock.t = local.getTime();
    const res = await api.stations.search({ center: BLR, radiusKm: 40, openNow: true, pageSize: 200 });
    expect(res.items.every((s) => s.isOpenNow)).toBe(true);
    expect(res.items.some((s) => s.name.includes('Phoenix Marketcity'))).toBe(false);
  });

  it('sorts by power, price and rating and paginates', async () => {
    const { api } = setup();
    const base = { center: BLR, radiusKm: 40, pageSize: 200 };
    const power = (await api.stations.search({ ...base, sort: 'POWER' })).items.map((s) => s.maxPowerKw);
    expect([...power].sort((a, b) => b - a)).toEqual(power);
    const price = (await api.stations.search({ ...base, sort: 'PRICE' })).items.map((s) => s.minPricePerKwh ?? Infinity);
    expect([...price].sort((a, b) => a - b)).toEqual(price);
    const rating = (await api.stations.search({ ...base, sort: 'RATING' })).items.map((s) => s.rating.average);
    expect([...rating].sort((a, b) => b - a)).toEqual(rating);

    const p1 = await api.stations.search({ center: BLR, radiusKm: 40, pageSize: 10, page: 1 });
    const p2 = await api.stations.search({ center: BLR, radiusKm: 40, pageSize: 10, page: 2 });
    expect(p1.hasMore).toBe(true);
    expect(p2.page).toBe(2);
    expect(new Set([...p1.items, ...p2.items].map((s) => s.id)).size).toBe(20);
    await expectApiError(api.stations.search({ center: BLR, radiusKm: 500 }), 'VALIDATION_FAILED', 400);
  });

  it('generates stable synthetic stations near any location', async () => {
    const storage = memoryStorage();
    const a = setup({ storage });
    const first = await a.api.stations.search({ center: LONDON, radiusKm: 25 });
    expect(first.total).toBeGreaterThanOrEqual(8);
    first.items.forEach((s) => expect(haversineKm(LONDON, s.location)).toBeLessThanOrEqual(15.1));
    expect(first.items[0]!.currency).toBe('GBP');
    const again = await a.api.stations.search({ center: LONDON, radiusKm: 25 });
    expect(again.total).toBe(first.total);
    await a.controls.flush();
    const b = setup({ storage });
    const reloaded = await b.api.stations.search({ center: LONDON, radiusKm: 25 });
    expect(reloaded.items.map((s) => s.id)).toEqual(first.items.map((s) => s.id));
    // Text searches never generate data.
    const tokyo = await a.api.stations.search({ center: { lat: 35.68, lng: 139.76 }, text: 'anything' });
    expect(tokyo.total).toBe(0);
  });

  it('returns deep copies', async () => {
    const { api } = setup();
    const s = (await api.stations.search({ center: BLR, pageSize: 1 })).items[0]!;
    s.name = 'mutated';
    s.connectors[0]!.status = 'UNKNOWN';
    const fresh = await api.stations.get(s.id, BLR);
    expect(fresh.name).not.toBe('mutated');
    expect(fresh.distanceKm).toBeCloseTo(s.distanceKm, 1);
  });
});

describe('mock API — driver features', () => {
  it('aggregates reviews (one per user per station)', async () => {
    const { api, signIn } = setup();
    await signIn('driver@echargex.demo');
    const station = (await api.stations.search({ center: BLR, pageSize: 1 })).items[0]!;
    const before = station.rating;
    await api.stations.addReview(station.id, { rating: 1, comment: 'Charger did not start' });
    let after = await api.stations.get(station.id);
    expect(after.rating.count).toBe(before.count + 1);
    await api.stations.addReview(station.id, { rating: 5, comment: 'Fixed now, great!' });
    after = await api.stations.get(station.id);
    expect(after.rating.count).toBe(before.count + 1);
    const page = await api.stations.reviews(station.id);
    expect(page.items[0]!.comment).toBe('Fixed now, great!');
    const vendor = await api.vendors.get(station.vendorId);
    expect(vendor.rating.count).toBeGreaterThan(0);
    await expectApiError(api.stations.addReview(station.id, { rating: 9 as 5 }), 'VALIDATION_FAILED');

    await signIn('vendor@echargex.demo');
    const own = (await api.vendorPortal.listStations()).find((s) => s.isPublished)!;
    await expectApiError(api.stations.addReview(own.id, { rating: 5 }), 'FORBIDDEN');
  });

  it('manages favourites, vehicles, profile and issues', async () => {
    const { api, signIn } = setup();
    await signIn('driver@echargex.demo');
    const seeded = await api.me.favoriteIds();
    expect(seeded.length).toBe(3);
    const target = (await api.stations.search({ center: BLR, pageSize: 5 })).items.find((s) => !seeded.includes(s.id))!;
    await api.me.addFavorite(target.id);
    await api.me.addFavorite(target.id); // idempotent
    expect(await api.me.favoriteIds()).toEqual([target.id, ...seeded]);
    const favs = await api.me.favoriteStations(BLR);
    expect(favs[0]!.id).toBe(target.id);
    expect(favs[0]!.distanceKm).toBeGreaterThan(0);
    await api.me.removeFavorite(target.id);
    expect(await api.me.favoriteIds()).toEqual(seeded);

    const car = await api.me.addVehicle({ make: 'MG', model: 'ZS EV', connectorTypes: ['CCS2'], isPrimary: true });
    let me = await api.auth.me();
    expect(me.vehicles.filter((v) => v.isPrimary).map((v) => v.id)).toEqual([car.id]);
    await api.me.removeVehicle(car.id);
    me = await api.auth.me();
    expect(me.vehicles).toHaveLength(1);
    expect(me.vehicles[0]!.isPrimary).toBe(true);

    expect((await api.me.updateProfile({ name: 'Aarav S.' })).name).toBe('Aarav S.');
    const issue = await api.stations.reportIssue(target.id, { category: 'CONNECTOR_BROKEN', connectorId: target.connectors[0]!.id });
    expect(issue.status).toBe('OPEN');
    await expectApiError(api.stations.reportIssue(target.id, { category: 'OTHER', connectorId: 'nope' }), 'VALIDATION_FAILED');
  });
});

describe('mock API — vendor portal & admin', () => {
  it('vendor onboarding → draft → approval → visible in search', async () => {
    const { api, state, signIn } = setup();
    const reg = await api.auth.registerVendor({
      admin: { name: 'Neha Rao', email: 'neha@plugpoint.example', password: 'Secret123' },
      company: {
        name: 'PlugPoint Test',
        legalName: 'PlugPoint Test Pvt Ltd',
        taxId: '29AABCP1234Q1Z5',
        supportEmail: 'help@plugpoint.example',
        supportPhone: '+91 80 0000 0999',
        address: { line1: '1 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
      },
      acceptedTermsVersion: '2026-12-01',
    });
    expect(reg.vendor.status).toBe('PENDING');
    expect(reg.user.role).toBe('VENDOR_ADMIN');
    expect(reg.vendor.ocpiPartyId).toMatch(/^IN\*[A-Z0-9]{3}$/);
    state.tokens = reg.tokens;

    const draft = await api.vendorPortal.createStation(draftInput());
    expect(draft.connectors.map((c) => c.evseId)).toEqual([`${reg.vendor.ocpiPartyId}*E1001*1`, `${reg.vendor.ocpiPartyId}*E1001*2`]);

    await signIn('admin@echargex.demo');
    expect((await api.admin.listVendors('PENDING')).map((v) => v.id)).toContain(reg.vendor.id);
    await api.admin.setVendorStatus(reg.vendor.id, 'APPROVED');

    state.tokens = (await api.auth.login({ email: 'neha@plugpoint.example', password: 'Secret123' })).tokens;
    const published = await api.vendorPortal.updateStation(draft.id, draftInput({ isPublished: true }));
    expect(published.connectors[0]!.id).not.toBe(draft.connectors[0]!.id); // inputs without ids → new connectors
    const found = await api.stations.search({ center: draft.location, radiusKm: 1, text: 'Lavelle' });
    expect(found.items.map((s) => s.id)).toEqual([draft.id]);

    const c = published.connectors[0]!;
    expect((await api.vendorPortal.setConnectorStatus(draft.id, c.id, 'OUT_OF_SERVICE')).status).toBe('OUT_OF_SERVICE');
    await expectApiError(api.vendorPortal.createStation(draftInput({ connectors: [] })), 'VALIDATION_FAILED');
    const invalid = await expectApiError(
      api.vendorPortal.createStation(
        draftInput({ connectors: [{ type: 'TYPE2', powerType: 'DC', maxPowerKw: 0, tariff: { currency: 'INR', pricePerKwh: -1 } }] }),
      ),
      'VALIDATION_FAILED',
    );
    expect(invalid.fieldErrors.map((f) => f.field)).toEqual(
      expect.arrayContaining(['connectors.0.powerType', 'connectors.0.maxPowerKw', 'connectors.0.tariff.pricePerKwh']),
    );
    await api.vendorPortal.deleteStation(draft.id);
    await expectApiError(api.stations.get(draft.id), 'NOT_FOUND');
  });

  it('dashboard, reviews, issues and API keys', async () => {
    const { api, signIn } = setup();
    await signIn('vendor@echargex.demo');
    const dash = await api.vendorPortal.dashboard();
    expect(dash.totals.stations).toBeGreaterThan(dash.totals.publishedStations);
    for (const series of [dash.sessionsLast7Days, dash.energyKwhLast7Days, dash.revenueLast7Days]) {
      expect(series).toHaveLength(7);
      expect(series[0]!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(dash.utilizationPct).toBeGreaterThan(0);
    expect(dash.utilizationPct).toBeLessThanOrEqual(100);
    expect(await api.vendorPortal.dashboard()).toEqual(dash); // deterministic

    const issues = await api.vendorPortal.issues();
    expect(issues.length).toBeGreaterThan(0);
    expect((await api.vendorPortal.updateIssue(issues[0]!.id, 'RESOLVED')).status).toBe('RESOLVED');

    const reviews = await api.vendorPortal.reviews();
    const replied = await api.vendorPortal.replyToReview(reviews[0]!.id, 'Thanks for the feedback!');
    expect(replied.vendorReply?.message).toBe('Thanks for the feedback!');

    const created = await api.vendorPortal.createApiKey({ label: 'Staging CSMS', scopes: ['stations:read'] });
    expect(created.secret).toMatch(/^ecx_live_[0-9a-f]{32}$/);
    expect(created.prefix).toBe(created.secret.slice(0, 13));
    const keys = await api.vendorPortal.listApiKeys();
    expect(keys.find((k) => k.id === created.id)).not.toHaveProperty('secret');
    await api.vendorPortal.revokeApiKey(created.id);
    expect((await api.vendorPortal.listApiKeys()).find((k) => k.id === created.id)?.revokedAt).toBeDefined();
  });

  it('admin stats and suspension hide a vendor from search', async () => {
    const { api, signIn } = setup();
    await signIn('admin@echargex.demo');
    const stats = await api.admin.stats();
    expect(stats.vendors.PENDING).toBe(2); // Ohmlet (charging) + ZipKey (rentals)
    // Demo driver + 36 synthetic customers + 40 station reviewers: the DRIVER users apps/api seeds.
    expect(stats.drivers).toBe(77);
    const [vendor] = (await api.admin.listVendors('APPROVED')).filter(isChargingNetwork);
    const visible = async () =>
      (await api.stations.search({ center: BLR, radiusKm: 200, vendorIds: [vendor!.id], pageSize: 200 })).total;
    expect(await visible()).toBeGreaterThan(0);
    const suspended = await api.admin.setVendorStatus(vendor!.id, 'SUSPENDED', 'KYC documents expired');
    expect(suspended.statusReason).toBe('KYC documents expired');
    expect(await visible()).toBe(0);
  });

  it('demo.approveMyVendor approves the signed-in vendor', async () => {
    const { api, signIn } = setup();
    await signIn('pending.vendor@echargex.demo');
    expect((await api.demo.approveMyVendor()).status).toBe('APPROVED');
    expect((await api.vendorPortal.createStation(draftInput({ isPublished: true }))).isPublished).toBe(true);
  });
});

describe('mock API — persistence & infrastructure', () => {
  it('persists across instances and reset re-seeds (keeping demo sessions)', async () => {
    const storage = memoryStorage();
    const a = setup({ storage });
    await a.signIn('driver@echargex.demo');
    const station = (await a.api.stations.search({ center: BLR, pageSize: 1 })).items[0]!;
    await a.api.stations.addReview(station.id, { rating: 4, comment: 'Persisted review' });
    await a.controls.flush();
    expect(storage.map.has(storageKey('reviews'))).toBe(true);

    const b = setup({ storage });
    b.state.tokens = a.state.tokens;
    expect((await b.api.stations.reviews(station.id)).items[0]!.comment).toBe('Persisted review');
    expect((await b.api.auth.me()).email).toBe('driver@echargex.demo'); // session survived "restart"

    await b.api.demo.reset();
    expect((await b.api.stations.reviews(station.id)).items.some((r) => r.comment === 'Persisted review')).toBe(false);
    expect((await b.api.auth.me()).email).toBe('driver@echargex.demo');
  });

  it('re-seeds when stored data is corrupt', async () => {
    const storage = memoryStorage();
    storage.map.set(storageKey('meta'), '{not json');
    const { api } = setup({ storage });
    expect((await api.stations.search({ center: BLR })).total).toBeGreaterThan(0);
  });

  it('supports failure injection for tests', async () => {
    const { api, controls } = setup();
    controls.failNext('NETWORK');
    await expectApiError(api.vendors.list(), 'NETWORK');
    expect((await api.vendors.list()).length).toBe(20); // 9 charging networks + 11 approved partner brands
  });
});
