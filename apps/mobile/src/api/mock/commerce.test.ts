import {
  DEMO_PASSWORD,
  gstinCheckChar,
  MIN_TOP_UP_MINOR,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  simulateEnergyKwh,
  type AuthTokens,
  type Connector,
  type ServiceInput,
  type StationSearchResult,
} from '@echargex/shared';

import { ApiError } from '../errors';
import type { AuthBridge } from '../types';
import { DEMO_CHARGING_SPEED_UP } from './commerce';
import { createMockBackend, type KeyValueStorage } from './index';
import { storageKey } from './store';

jest.mock('@/services/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const BLR = { lat: 12.9716, lng: 77.5946 };
const T0 = new Date('2026-12-23T06:30:00.000Z').getTime(); // Wednesday
const MIN = 60_000;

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

function setup() {
  const state: { tokens: AuthTokens | null } = { tokens: null };
  const clock = { t: T0 };
  const bridge: AuthBridge = {
    getAccessToken: () => state.tokens?.accessToken ?? null,
    getRefreshToken: () => state.tokens?.refreshToken ?? null,
    onTokensRefreshed: (t) => {
      state.tokens = t;
    },
    onSessionExpired: () => {
      state.tokens = null;
    },
  };
  const storage = memoryStorage();
  const backend = createMockBackend(bridge, { latencyMs: 0, storage, now: () => new Date(clock.t), liveStatusDrift: false, persistDebounceMs: 0 });
  const signIn = async (email: string) => {
    const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
    state.tokens = session.tokens;
    return session;
  };
  const signOut = () => {
    state.tokens = null;
  };
  return { ...backend, state, clock, storage, signIn, signOut };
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

/** A paid, AVAILABLE connector at a published Bengaluru station. */
async function availableConnector(api: ReturnType<typeof setup>['api'], skip = new Set<string>()): Promise<{ station: StationSearchResult; connector: Connector }> {
  const res = await api.stations.search({ center: BLR, radiusKm: 30, pageSize: 100 });
  for (const station of res.items) {
    const connector = station.connectors.find((c) => c.status === 'AVAILABLE' && c.tariff.pricePerKwh > 0 && !skip.has(c.id));
    if (connector) return { station, connector };
  }
  throw new Error('no available connector');
}

const serviceInput = (overrides: Partial<ServiceInput> = {}): ServiceInput => ({
  category: 'EV_SERVICE',
  title: 'Winter battery check',
  description: 'Cold-weather battery inspection with thermal system test.',
  priceMinor: 899_00,
  durationMinutes: 45,
  serviceArea: 'Bengaluru',
  location: { lat: 12.97, lng: 77.6 },
  isPublished: true,
  ...overrides,
});

describe('mock commerce — marketplace', () => {
  it('lists plans and searches published services by category, text and distance', async () => {
    const { api } = setup();
    const plans = await api.marketplace.commissionPlans();
    expect(plans.map((p) => p.id)).toEqual(['STARTER', 'GROWTH', 'ENTERPRISE']);

    const all = await api.marketplace.searchServices({ pageSize: 100 });
    expect(all.total).toBeGreaterThan(30);
    expect(all.items.every((s) => s.isPublished)).toBe(true);
    expect(all.items.some((s) => s.vendorName === 'ZipKey EV Rentals')).toBe(false); // pending partner

    const swaps = await api.marketplace.searchServices({ category: 'BATTERY_SWAP', lat: BLR.lat, lng: BLR.lng, radiusKm: 25 });
    expect(swaps.items.length).toBeGreaterThan(0);
    expect(swaps.items.every((s) => s.category === 'BATTERY_SWAP' && (s.distanceKm ?? 99) <= 25)).toBe(true);
    const d = swaps.items.map((s) => s.distanceKm ?? 0);
    expect(d).toEqual([...d].sort((a, b) => a - b));

    const text = await api.marketplace.searchServices({ q: 'wallbox' });
    expect(text.items.length).toBeGreaterThan(0);
    expect(await api.marketplace.getService(text.items[0]!.id)).toMatchObject({ id: text.items[0]!.id });
    await expectApiError(api.marketplace.searchServices({ category: 'NOPE' as never }), 'VALIDATION_FAILED', 400);
  });
});

describe('mock commerce — wallet', () => {
  it('shows the seeded wallet and tops up via the simulated gateway', async () => {
    const { api, signIn } = setup();
    await expectApiError(api.wallet.get(), 'UNAUTHENTICATED');
    await signIn('driver@echargex.demo');
    const wallet = await api.wallet.get();
    expect(wallet.balanceMinor).toBe(1_500_00);
    expect(wallet.rewardPoints).toBeGreaterThan(0);
    const page1 = await api.wallet.transactions();
    expect(page1.items.length).toBe(20);
    expect(page1.items[0]!.balanceAfterMinor).toBe(1_500_00);
    expect(page1.items[0]).not.toHaveProperty('userId');

    await expectApiError(api.wallet.topUp({ amountMinor: MIN_TOP_UP_MINOR - 1, method: 'UPI' }), 'VALIDATION_FAILED', 400);
    await expectApiError(api.wallet.topUp({ amountMinor: 500_00, method: 'CASH' as never }), 'VALIDATION_FAILED');
    const res = await api.wallet.topUp({ amountMinor: 500_00, method: 'UPI' });
    expect(res.paymentReference).toMatch(/^SIMULATED-[0-9A-F]{12}$/);
    expect(res.wallet.balanceMinor).toBe(2_000_00);
    expect(res.transaction).toMatchObject({ type: 'TOP_UP', amountMinor: 500_00, balanceAfterMinor: 2_000_00 });
    expect((await api.wallet.transactions()).items[0]!.id).toBe(res.transaction.id);
  });
});

describe('mock commerce — charging sessions', () => {
  it('reserve → start → live energy → stop debits the wallet, frees the connector and pays the partner', async () => {
    const { api, signIn, clock } = setup();
    await signIn('driver@echargex.demo');
    const { station, connector } = await availableConnector(api);

    const reserved = await api.sessions.start({ connectorId: connector.id, reserveMinutes: 10 });
    expect(reserved.status).toBe('RESERVED');
    expect(reserved.cost.reservationFeeMinor).toBe(10 * RESERVATION_FEE_PER_MINUTE_MINOR);
    expect((await api.wallet.get()).balanceMinor).toBe(1_500_00 - 20_00);
    expect((await api.stations.get(station.id)).connectors.find((c) => c.id === connector.id)!.status).toBe('RESERVED');
    expect((await api.sessions.active())!.id).toBe(reserved.id);
    await expectApiError(api.sessions.start({ connectorId: connector.id }), 'CONFLICT', 409);

    clock.t += 2 * MIN;
    const charging = await api.sessions.begin(reserved.id);
    expect(charging.status).toBe('CHARGING');
    expect((await api.stations.get(station.id)).connectors.find((c) => c.id === connector.id)!.status).toBe('OCCUPIED');

    clock.t += 3 * MIN;
    const live = await api.sessions.get(reserved.id);
    const expected = Math.min(40.5 * 0.9, simulateEnergyKwh(connector.maxPowerKw, 3 * DEMO_CHARGING_SPEED_UP));
    expect(live.energyKwh).toBeGreaterThan(0);
    expect(live.energyKwh).toBeLessThanOrEqual(expected);
    expect(live.durationMinutes).toBe(3);
    expect(live.socGainedPct).toBeGreaterThan(0);

    const points = (await api.wallet.get()).rewardPoints;
    const done = await api.sessions.stop(reserved.id);
    expect(done.status).toBe('COMPLETED');
    expect(done.paymentStatus).toBe('PAID');
    const payable = done.cost.totalMinor - done.cost.reservationFeeMinor;
    const wallet = await api.wallet.get();
    expect(wallet.balanceMinor).toBe(1_480_00 - payable);
    expect(wallet.rewardPoints).toBe(points + Math.floor(done.cost.totalMinor / 100 / 100));
    expect(await api.sessions.active()).toBeNull();
    expect((await api.sessions.list()).items[0]!.id).toBe(done.id);
    expect((await api.stations.get(station.id)).connectors.find((c) => c.id === connector.id)!.status).toBe('AVAILABLE');
    await expectApiError(api.sessions.stop(done.id), 'CONFLICT');

    if (station.vendorName === 'Voltaro Energy') {
      await signIn('vendor@echargex.demo');
      const earnings = await api.vendorPortal.earnings(7);
      const rows = earnings.recent.filter((e) => e.referenceId === done.id);
      expect(rows.map((r) => r.kind).sort()).toEqual(['CHARGING', 'RESERVATION']);
      for (const r of rows) expect(r.netMinor).toBe(r.grossMinor - r.commissionMinor - r.taxOnCommissionMinor);
    }
  });

  it('enforces connector availability, balance and reservation expiry', async () => {
    const { api, signIn, clock, state } = setup();
    // A new driver starts with an empty wallet → INSUFFICIENT_FUNDS.
    const reg = await api.auth.registerDriver({ name: 'New Driver', email: 'new.driver@example.com', password: 'Secret123' });
    state.tokens = reg.tokens;
    const { connector } = await availableConnector(api);
    expect((await api.wallet.get()).balanceMinor).toBe(0);
    await expectApiError(api.sessions.start({ connectorId: connector.id }), 'INSUFFICIENT_FUNDS', 402);
    await signIn('driver@echargex.demo');
    const occupied = (await api.stations.search({ center: BLR, radiusKm: 30, pageSize: 100 })).items
      .flatMap((s) => s.connectors)
      .find((c) => c.status === 'OCCUPIED');
    if (occupied) await expectApiError(api.sessions.start({ connectorId: occupied.id }), 'CONNECTOR_UNAVAILABLE', 409);
    await expectApiError(api.sessions.start({ connectorId: connector.id, reserveMinutes: 99 }), 'VALIDATION_FAILED');

    const s = await api.sessions.start({ connectorId: connector.id, reserveMinutes: 5 });
    clock.t += 6 * MIN;
    expect(await api.sessions.active()).toBeNull();
    expect((await api.sessions.get(s.id)).status).toBe('CANCELLED');
    await expectApiError(api.sessions.begin(s.id), 'CONFLICT');
  });

  it('cancelling a reservation keeps the fee and frees the connector', async () => {
    const { api, signIn } = setup();
    await signIn('driver@echargex.demo');
    const { station, connector } = await availableConnector(api);
    const s = await api.sessions.start({ connectorId: connector.id, reserveMinutes: 15 });
    const cancelled = await api.sessions.cancel(s.id);
    expect(cancelled.status).toBe('CANCELLED');
    expect((await api.wallet.get()).balanceMinor).toBe(1_500_00 - 30_00);
    expect((await api.stations.get(station.id)).connectors.find((c) => c.id === connector.id)!.status).toBe('AVAILABLE');

    const charging = await api.sessions.start({ connectorId: connector.id });
    expect(charging.status).toBe('CHARGING');
    await expectApiError(api.sessions.cancel(charging.id), 'CONFLICT');
  });
});

describe('mock commerce — bookings & partner portal', () => {
  it('books, refunds early cancellations and lets the partner progress jobs', async () => {
    const { api, signIn, clock } = setup();
    await signIn('service.partner@echargex.demo');
    const vendor = await api.vendorPortal.getMyVendor();
    expect(vendor.categories).toEqual(['EV_SERVICE']);
    const [service] = (await api.vendorPortal.listServices()).filter((s) => s.isPublished).sort((a, b) => a.priceMinor - b.priceMinor);
    expect(service).toBeDefined();
    const seededOpen = (await api.vendorPortal.listBookings('CONFIRMED')).length;
    expect(seededOpen).toBeGreaterThanOrEqual(5);

    await signIn('driver@echargex.demo');
    await expectApiError(api.bookings.create({ serviceId: service!.id, scheduledAt: new Date(clock.t + 10 * MIN).toISOString() }), 'VALIDATION_FAILED');
    const early = await api.bookings.create({ serviceId: service!.id, scheduledAt: new Date(clock.t + 2 * 86_400_000).toISOString(), notes: ' Gate 2 ' });
    expect(early).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID', amountMinor: service!.priceMinor, notes: 'Gate 2' });
    expect((await api.wallet.get()).balanceMinor).toBe(1_500_00 - service!.priceMinor);
    const refunded = await api.bookings.cancel(early.id);
    expect(refunded).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
    expect((await api.wallet.get()).balanceMinor).toBe(1_500_00);
    await expectApiError(api.bookings.cancel(early.id), 'CONFLICT');

    const late = await api.bookings.create({ serviceId: service!.id, scheduledAt: new Date(clock.t + 90 * MIN).toISOString() });
    expect((await api.bookings.cancel(late.id)).paymentStatus).toBe('PAID'); // < 2 h before: no refund
    await api.wallet.topUp({ amountMinor: 2_000_00, method: 'UPI' });
    const job = await api.bookings.create({ serviceId: service!.id, scheduledAt: new Date(clock.t + 86_400_000).toISOString() });
    expect((await api.bookings.list()).items[0]!.id).toBe(job.id);

    const expensive = (await api.marketplace.searchServices({ q: 'wallbox' })).items.find((s) => s.priceMinor > 20_000_00)!;
    await expectApiError(api.bookings.create({ serviceId: expensive.id, scheduledAt: new Date(clock.t + 86_400_000).toISOString() }), 'INSUFFICIENT_FUNDS', 402);

    await signIn('service.partner@echargex.demo');
    const inbox = await api.vendorPortal.listBookings();
    expect(inbox[0]!.status === 'CONFIRMED' || inbox[0]!.status === 'IN_PROGRESS').toBe(true);
    expect(inbox.some((b) => b.id === job.id)).toBe(true);
    expect((await api.vendorPortal.updateBookingStatus(job.id, { status: 'IN_PROGRESS' })).status).toBe('IN_PROGRESS');
    expect((await api.vendorPortal.updateBookingStatus(job.id, { status: 'COMPLETED' })).status).toBe('COMPLETED');
    await expectApiError(api.vendorPortal.updateBookingStatus(job.id, { status: 'CANCELLED' }), 'CONFLICT');
    const other = (await api.vendorPortal.listBookings('CONFIRMED'))[0]!;
    expect((await api.vendorPortal.updateBookingStatus(other.id, { status: 'CANCELLED' })).paymentStatus).toBe('REFUNDED');

    // Voltaro can't touch MotoMend's bookings.
    await signIn('vendor@echargex.demo');
    await expectApiError(api.vendorPortal.updateBookingStatus(other.id, { status: 'COMPLETED' }), 'NOT_FOUND');
  });

  it('service CRUD with publish gating and serviceCount', async () => {
    const { api, signIn, signOut, state } = setup();
    await signIn('service.partner@echargex.demo');
    const before = (await api.vendorPortal.getMyVendor()).serviceCount ?? 0;
    await expectApiError(api.vendorPortal.createService(serviceInput({ title: 'x', priceMinor: 5 })), 'VALIDATION_FAILED');
    await expectApiError(api.vendorPortal.createService(serviceInput({ category: 'CHARGING_NETWORK' })), 'VALIDATION_FAILED');
    const created = await api.vendorPortal.createService(serviceInput());
    expect((await api.vendorPortal.getMyVendor()).serviceCount).toBe(before + 1);
    signOut();
    expect((await api.marketplace.getService(created.id)).title).toBe('Winter battery check');
    await signIn('service.partner@echargex.demo');
    const updated = await api.vendorPortal.updateService(created.id, serviceInput({ isPublished: false, priceMinor: 999_00 }));
    expect(updated.priceMinor).toBe(999_00);
    signOut();
    await expectApiError(api.marketplace.getService(created.id), 'NOT_FOUND');
    await signIn('service.partner@echargex.demo');
    await api.vendorPortal.deleteService(created.id);
    expect((await api.vendorPortal.listServices()).some((s) => s.id === created.id)).toBe(false);
    expect((await api.vendorPortal.getMyVendor()).serviceCount).toBe(before);

    // A freshly registered (PENDING) partner can draft but not publish; categories & plan are stored.
    const first14 = '29AABCS1234K1Z';
    const reg = await api.auth.registerVendor({
      admin: { name: 'Asha Rao', email: 'asha@swapzone.example', password: 'Secret123', phone: '+91 90000 11111' },
      company: {
        name: 'SwapZone',
        legalName: 'SwapZone Energy Pvt Ltd',
        taxId: first14 + gstinCheckChar(first14),
        supportEmail: 'help@swapzone.example',
        supportPhone: '+91 80 1234 5678',
        address: { line1: '1 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
        categories: ['BATTERY_SWAP'],
      },
      commissionPlan: 'GROWTH',
      acceptedTermsVersion: '2026-01',
    });
    expect(reg.vendor).toMatchObject({ categories: ['BATTERY_SWAP'], commissionPlan: 'GROWTH', status: 'PENDING', serviceCount: 0 });
    state.tokens = reg.tokens;
    const draft = await api.vendorPortal.createService(serviceInput({ category: 'BATTERY_SWAP', isPublished: false }));
    expect(draft.isPublished).toBe(false);
    await expectApiError(api.vendorPortal.createService(serviceInput({ category: 'BATTERY_SWAP' })), 'VENDOR_NOT_APPROVED', 403);
  });

  it('earnings, payouts, admin revenue and commission overrides', async () => {
    const { api, signIn } = setup();
    await signIn('vendor@echargex.demo');
    const e = await api.vendorPortal.earnings();
    expect(e.periodDays).toBe(30);
    expect(e.daily).toHaveLength(30);
    expect(e.plan.id).toBe('GROWTH');
    expect(e.effectiveRatePct).toBe(7);
    expect(e.grossMinor).toBeGreaterThan(0);
    expect(e.netMinor).toBe(e.grossMinor - e.commissionMinor - e.taxOnCommissionMinor);
    await expectApiError(api.vendorPortal.earnings(0), 'VALIDATION_FAILED');
    const payouts = await api.vendorPortal.payouts();
    expect(payouts.some((p) => p.status === 'PAID')).toBe(true);
    expect(payouts.some((p) => p.status === 'SCHEDULED')).toBe(true);
    await expectApiError(api.admin.revenue(), 'FORBIDDEN');

    await signIn('admin@echargex.demo');
    const r = await api.admin.revenue(30);
    expect(r.gmvMinor).toBeGreaterThan(r.commissionMinor);
    expect(r.subscriptionMinor).toBeGreaterThan(0);
    expect(r.partnersByCategory.CHARGING_NETWORK).toBe(9);
    expect(r.partnersByCategory.EV_SERVICE).toBeGreaterThanOrEqual(2);
    expect(r.topPartners.length).toBe(5);
    const vendor = await api.vendorPortal.getMyVendor().catch(() => null);
    expect(vendor).toBeNull(); // admin isn't a vendor
    const voltaro = (await api.admin.listVendors('APPROVED')).find((v) => v.name === 'Voltaro Energy')!;
    await expectApiError(api.admin.setVendorCommission(voltaro.id, { plan: 'GROWTH', rateOverridePct: 120 }), 'VALIDATION_FAILED');
    const updated = await api.admin.setVendorCommission(voltaro.id, { plan: 'ENTERPRISE', rateOverridePct: 3.5 });
    expect(updated).toMatchObject({ commissionPlan: 'ENTERPRISE', commissionRateOverridePct: 3.5 });
    await signIn('vendor@echargex.demo');
    expect((await api.vendorPortal.earnings()).effectiveRatePct).toBe(3.5);
  });

  it('persists commerce collections under the current (v3) schema', async () => {
    const { api, signIn, storage, controls } = setup();
    await signIn('driver@echargex.demo');
    await api.wallet.topUp({ amountMinor: 100_00, method: 'CARD' });
    await controls.flush();
    expect(storage.map.has(storageKey('ledger'))).toBe(true);
    expect(storageKey('wallets')).toContain('.v3.');
    const wallets = JSON.parse(storage.map.get(storageKey('wallets'))!) as { balanceMinor: number }[];
    expect(wallets.some((w) => w.balanceMinor === 1_600_00)).toBe(true);
  });
});
