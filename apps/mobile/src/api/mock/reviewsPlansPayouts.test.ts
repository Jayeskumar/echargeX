import {
  addToRating,
  computeCommission,
  DEFAULT_COMMISSION_PLANS,
  DEMO_PASSWORD,
  PLAN_CHANGE_COOLDOWN_DAYS,
  SERVICE_REVIEW_COMMENT_MAX,
  stableId,
  type AuthTokens,
  type PayoutAccountInput,
  type ServiceBooking,
} from '@echargex/shared';

import { ApiError, getPlanChangeBlock } from '../errors';
import type { AuthBridge } from '../types';
import { SERVICE_REVIEWS_PAGE_SIZE } from './commerce';
import { createMockBackend, MOCK_DB_PREFIX, MOCK_DB_SCHEMA_VERSION, type KeyValueStorage } from './index';
import { storageKey } from './store';

jest.mock('@/services/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const T0 = new Date('2026-12-23T06:30:00.000Z').getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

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

function setup(storage = memoryStorage()) {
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
  const backend = createMockBackend(bridge, { latencyMs: 0, storage, now: () => new Date(clock.t), liveStatusDrift: false, persistDebounceMs: 0 });
  const signIn = async (email: string) => {
    const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
    state.tokens = session.tokens;
    return session.user;
  };
  const signOut = () => {
    state.tokens = null;
  };
  return { ...backend, state, clock, storage, signIn, signOut };
}

async function expectApiError(p: Promise<unknown>, code: ApiError['code'], field?: string): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    const err = e as ApiError;
    expect(err.code).toBe(code);
    if (field !== undefined) expect(err.fieldErrors.map((f) => f.field)).toContain(field);
    return err;
  }
  throw new Error(`Expected ApiError ${code}`);
}

type Backend = ReturnType<typeof setup>;

async function allBookings(api: Backend['api']): Promise<ServiceBooking[]> {
  const out: ServiceBooking[] = [];
  for (let page = 1; ; page++) {
    const res = await api.bookings.list(page);
    out.push(...res.items);
    if (!res.hasMore) return out;
  }
}

/** The demo driver's newest COMPLETED booking without a review. */
async function unratedCompleted(api: Backend['api']): Promise<ServiceBooking> {
  const own = (await allBookings(api)).filter((b) => b.status === 'COMPLETED' && !b.review);
  own.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  const first = own[0];
  if (!first) throw new Error('no unrated completed booking');
  return first;
}

/** Books MotoMend's cheapest service for the demo driver, `hoursAhead` from now. */
async function bookMotoMend(b: Backend, hoursAhead: number): Promise<ServiceBooking> {
  const res = await b.api.marketplace.searchServices({ q: 'MotoMend', pageSize: 50 });
  const service = [...res.items].sort((x, y) => x.priceMinor - y.priceMinor)[0]!;
  await b.api.wallet.topUp({ amountMinor: service.priceMinor, method: 'UPI' });
  return b.api.bookings.create({ serviceId: service.id, scheduledAt: new Date(b.clock.t + hoursAhead * HOUR).toISOString() });
}

describe('mock — booking detail & timeline', () => {
  it('returns the driver own booking only', async () => {
    const b = setup();
    await expectApiError(b.api.bookings.get('anything'), 'UNAUTHENTICATED');
    await b.signIn('driver@echargex.demo');
    const own = (await b.api.bookings.list()).items[0]!;
    expect(await b.api.bookings.get(own.id)).toEqual(own);
    await expectApiError(b.api.bookings.get('no-such-booking'), 'NOT_FOUND');

    await b.signIn('service.partner@echargex.demo');
    const someoneElses = (await b.api.vendorPortal.listBookings()).find((x) => x.userName !== 'Aarav Sharma')!;
    await b.signIn('driver@echargex.demo');
    await expectApiError(b.api.bookings.get(someoneElses.id), 'NOT_FOUND');
  });

  it('seeded bookings carry timelines consistent with their status', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    const list = await b.api.vendorPortal.listBookings();
    const completed = list.filter((x) => x.status === 'COMPLETED');
    expect(completed.length).toBeGreaterThan(0);
    for (const x of completed) expect(Date.parse(x.completedAt!)).toBeGreaterThan(Date.parse(x.startedAt!));
    for (const x of list.filter((y) => y.status === 'CANCELLED')) {
      expect(x.cancelledAt).toBe(x.updatedAt);
      expect(['DRIVER', 'PARTNER']).toContain(x.cancelledBy);
      expect(x.refundedMinor).toBe(x.amountMinor);
    }
    expect(list.filter((x) => x.status === 'CONFIRMED').every((x) => !x.startedAt && !x.cancelledAt)).toBe(true);
  });

  it('driver cancellation stamps cancelledAt/by and refundedMinor only when refunded', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    const early = await bookMotoMend(b, 26);
    b.clock.t += MIN;
    const cancelled = await b.api.bookings.cancel(early.id);
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER', cancelledAt: new Date(b.clock.t).toISOString(), paymentStatus: 'REFUNDED', refundedMinor: early.amountMinor });

    const late = await bookMotoMend(b, 1);
    const kept = await b.api.bookings.cancel(late.id);
    expect(kept).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER', paymentStatus: 'PAID' });
    expect(kept.refundedMinor).toBeUndefined();
  });

  it('partner progress stamps startedAt/completedAt; a partner cancellation is refunded', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    const job = await bookMotoMend(b, 5);
    const other = await bookMotoMend(b, 6);
    await b.signIn('service.partner@echargex.demo');
    b.clock.t += 4 * HOUR;
    const started = await b.api.vendorPortal.updateBookingStatus(job.id, { status: 'IN_PROGRESS' });
    expect(started.startedAt).toBe(new Date(b.clock.t).toISOString());
    expect(started.completedAt).toBeUndefined();
    b.clock.t += 90 * MIN;
    const done = await b.api.vendorPortal.updateBookingStatus(job.id, { status: 'COMPLETED' });
    expect(done).toMatchObject({ startedAt: started.startedAt, completedAt: new Date(b.clock.t).toISOString(), updatedAt: new Date(b.clock.t).toISOString() });

    const dropped = await b.api.vendorPortal.updateBookingStatus(other.id, { status: 'CANCELLED' });
    expect(dropped).toMatchObject({ cancelledBy: 'PARTNER', cancelledAt: new Date(b.clock.t).toISOString(), paymentStatus: 'REFUNDED', refundedMinor: other.amountMinor });

    // The driver sees the same timeline and can now rate the finished job.
    await b.signIn('driver@echargex.demo');
    expect((await b.api.bookings.get(job.id)).completedAt).toBe(done.completedAt);
    expect((await b.api.bookings.review(job.id, { rating: 5 })).review?.rating).toBe(5);
  });
});

describe('mock — service reviews', () => {
  it('rating a completed booking creates the review and folds it into the service rating', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    const booking = await unratedCompleted(b.api);
    const before = await b.api.marketplace.getService(booking.serviceId);
    const vendorBefore = await b.api.vendors.get(booking.vendorId);
    b.clock.t += MIN;

    const rated = await b.api.bookings.review(booking.id, { rating: 4, comment: '  Quick and tidy work.  ' });
    const now = new Date(b.clock.t).toISOString();
    expect(rated.id).toBe(booking.id);
    expect(rated.updatedAt).toBe(now);
    expect(rated.review).toMatchObject({
      bookingId: booking.id,
      serviceId: booking.serviceId,
      vendorId: booking.vendorId,
      authorName: 'Aarav S.',
      rating: 4,
      comment: 'Quick and tidy work.',
      createdAt: now,
    });
    expect((await b.api.bookings.get(booking.id)).review).toEqual(rated.review);
    expect((await b.api.marketplace.getService(booking.serviceId)).rating).toEqual(addToRating(before.rating, 4));
    const first = (await b.api.marketplace.serviceReviews(booking.serviceId)).items[0];
    expect(first).toEqual(rated.review);
    // The partner's overall rating moves with its services.
    expect((await b.api.vendors.get(booking.vendorId)).rating.count).toBe(vendorBefore.rating.count + 1);
    // Partner inbox shows the review on the booking.
    await b.signIn('service.partner@echargex.demo');
    if (booking.vendorId === (await b.api.vendorPortal.getMyVendor()).id) {
      expect((await b.api.vendorPortal.listBookings('COMPLETED')).find((x) => x.id === booking.id)?.review?.rating).toBe(4);
    }
  });

  it('allows one review per COMPLETED booking (CONFLICT otherwise)', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    const booking = await unratedCompleted(b.api);
    await b.api.bookings.review(booking.id, { rating: 5 });
    await expectApiError(b.api.bookings.review(booking.id, { rating: 3 }), 'CONFLICT');
    const alreadyRated = (await allBookings(b.api)).find((x) => x.review && x.id !== booking.id)!;
    await expectApiError(b.api.bookings.review(alreadyRated.id, { rating: 3 }), 'CONFLICT');
    const confirmed = await bookMotoMend(b, 30);
    await expectApiError(b.api.bookings.review(confirmed.id, { rating: 5 }), 'CONFLICT');
    const cancelled = await b.api.bookings.cancel(confirmed.id);
    await expectApiError(b.api.bookings.review(cancelled.id, { rating: 5 }), 'CONFLICT');
  });

  it('rates own bookings only (NOT_FOUND) and requires sign-in', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    const customers = (await b.api.vendorPortal.listBookings('COMPLETED')).find((x) => !x.review && x.userName !== 'Aarav Sharma')!;
    await b.signIn('driver@echargex.demo');
    await expectApiError(b.api.bookings.review(customers.id, { rating: 5 }), 'NOT_FOUND');
    await expectApiError(b.api.bookings.review('missing', { rating: 5 }), 'NOT_FOUND');
    b.signOut();
    await expectApiError(b.api.bookings.review(customers.id, { rating: 5 }), 'UNAUTHENTICATED');
  });

  it('validates whole stars 1..5 and the trimmed comment length', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    const booking = await unratedCompleted(b.api);
    for (const rating of [0, 6, 4.5, Number.NaN]) await expectApiError(b.api.bookings.review(booking.id, { rating }), 'VALIDATION_FAILED', 'rating');
    await expectApiError(b.api.bookings.review(booking.id, { rating: '5' as unknown as number }), 'VALIDATION_FAILED', 'rating');
    const long = 'x'.repeat(SERVICE_REVIEW_COMMENT_MAX + 1);
    await expectApiError(b.api.bookings.review(booking.id, { rating: 4, comment: long }), 'VALIDATION_FAILED', 'comment');
    // Validation runs before ownership checks (like the API's DTO pipe).
    await expectApiError(b.api.bookings.review('missing', { rating: 9 }), 'VALIDATION_FAILED', 'rating');
    // Exactly the max (after trimming) is fine; a blank comment is dropped.
    const ok = await b.api.bookings.review(booking.id, { rating: 4, comment: `  ${'y'.repeat(SERVICE_REVIEW_COMMENT_MAX)}  ` });
    expect(ok.review?.comment).toHaveLength(SERVICE_REVIEW_COMMENT_MAX);
    const next = await unratedCompleted(b.api);
    const blank = await b.api.bookings.review(next.id, { rating: 1, comment: '   ' });
    expect(blank.review).not.toHaveProperty('comment');
  });

  it('lists published services reviews newest first, 20 per page, for guests too', async () => {
    const b = setup();
    const services = (await b.api.marketplace.searchServices({ pageSize: 100 })).items;
    let busiest = { id: '', total: 0 };
    for (const s of services) {
      const page = await b.api.marketplace.serviceReviews(s.id);
      if (page.total > busiest.total) busiest = { id: s.id, total: page.total };
      expect(page.pageSize).toBe(SERVICE_REVIEWS_PAGE_SIZE);
      expect(s.rating.count).toBeGreaterThanOrEqual(page.total);
      const dates = page.items.map((r) => r.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(page.items.every((r) => r.serviceId === s.id)).toBe(true);
    }
    expect(busiest.total).toBeGreaterThan(0);

    // Paging, with a review added on top.
    await b.signIn('driver@echargex.demo');
    const booking = await unratedCompleted(b.api);
    b.clock.t += MIN;
    await b.api.bookings.review(booking.id, { rating: 5, comment: 'Newest' });
    b.signOut();
    const p1 = await b.api.marketplace.serviceReviews(booking.serviceId, 1);
    expect(p1.items[0]?.comment).toBe('Newest');
    if (p1.total > SERVICE_REVIEWS_PAGE_SIZE) {
      expect(p1.hasMore).toBe(true);
      const p2 = await b.api.marketplace.serviceReviews(booking.serviceId, 2);
      expect(p2.items[0]!.createdAt <= p1.items[p1.items.length - 1]!.createdAt).toBe(true);
    } else {
      expect(p1.hasMore).toBe(false);
    }
  });

  it('hides reviews of unpublished, pending-partner and unknown services', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    const service = (await b.api.vendorPortal.listServices())[0]!;
    expect((await b.api.marketplace.serviceReviews(service.id)).total).toBeGreaterThanOrEqual(0);
    await b.api.vendorPortal.updateService(service.id, {
      category: service.category,
      title: service.title,
      description: service.description,
      priceMinor: service.priceMinor,
      durationMinutes: service.durationMinutes,
      serviceArea: service.serviceArea,
      location: service.location,
      isPublished: false,
    });
    // Not even the partner sees reviews of an unpublished service.
    await expectApiError(b.api.marketplace.serviceReviews(service.id), 'NOT_FOUND');
    b.signOut();
    await expectApiError(b.api.marketplace.serviceReviews('missing'), 'NOT_FOUND');
    await b.signIn('admin@echargex.demo');
    const zipKey = (await b.api.admin.listVendors('PENDING')).find((v) => v.name === 'ZipKey EV Rentals')!;
    await b.signIn('service.partner@echargex.demo');
    const db = await b.store.get();
    const pendingService = db.services.find((s) => s.vendorId === zipKey.id)!;
    await expectApiError(b.api.marketplace.serviceReviews(pendingService.id), 'NOT_FOUND');
  });

  it('persists reviews', async () => {
    const storage = memoryStorage();
    const a = setup(storage);
    await a.signIn('driver@echargex.demo');
    const booking = await unratedCompleted(a.api);
    await a.api.bookings.review(booking.id, { rating: 2, comment: 'Late by an hour.' });
    await a.controls.flush();
    const c = setup(storage);
    c.state.tokens = a.state.tokens;
    expect((await c.api.bookings.get(booking.id)).review?.comment).toBe('Late by an hour.');
    expect((await c.api.marketplace.serviceReviews(booking.serviceId)).items.some((r) => r.bookingId === booking.id)).toBe(true);
  });
});

describe('mock — self-serve commission plan change', () => {
  it('is for partners only', async () => {
    const b = setup();
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' }), 'UNAUTHENTICATED');
    await b.signIn('driver@echargex.demo');
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' }), 'FORBIDDEN');
    await b.signIn('admin@echargex.demo');
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' }), 'FORBIDDEN');
  });

  it('switches plan, stamps commissionPlanChangedAt and prices later transactions with it', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    const before = await b.api.vendorPortal.getMyVendor();
    expect(before.commissionPlan).toBe('GROWTH');
    expect(before.commissionPlanChangedAt).toBeUndefined();
    const saved = await b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' });
    const now = new Date(b.clock.t).toISOString();
    expect(saved).toMatchObject({ id: before.id, commissionPlan: 'STARTER', commissionPlanChangedAt: now, updatedAt: now });
    expect(await b.api.vendorPortal.getMyVendor()).toEqual(saved);
    const earnings = await b.api.vendorPortal.earnings();
    expect(earnings.plan.id).toBe('STARTER');
    expect(earnings.effectiveRatePct).toBe(DEFAULT_COMMISSION_PLANS.STARTER.ratePct);
    await b.signIn('admin@echargex.demo');
    expect((await b.api.admin.listVendors()).find((v) => v.id === before.id)?.commissionPlan).toBe('STARTER');

    // A booking made after the switch is commissioned at the Starter rate.
    await b.signIn('driver@echargex.demo');
    const booking = await bookMotoMend(b, 30);
    await b.signIn('service.partner@echargex.demo');
    const row = (await b.api.vendorPortal.earnings()).recent.find((e) => e.referenceId === booking.id)!;
    expect(row.commissionMinor).toBe(computeCommission(booking.amountMinor, DEFAULT_COMMISSION_PLANS.STARTER).commissionMinor);
  });

  it('refuses a second switch within the cooldown with reason/availableAt details', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    await b.api.vendorPortal.changeCommissionPlan({ plan: 'ENTERPRISE' });
    const changedAt = b.clock.t;
    b.clock.t += 10 * DAY;
    const err = await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'GROWTH' }), 'CONFLICT');
    const availableAt = new Date(changedAt + PLAN_CHANGE_COOLDOWN_DAYS * DAY).toISOString();
    expect(err.status).toBe(409);
    expect(err.details).toEqual({ reason: 'COOLDOWN', availableAt });
    expect(getPlanChangeBlock(err)).toEqual({ reason: 'COOLDOWN', availableAt, cooldownDays: PLAN_CHANGE_COOLDOWN_DAYS });
    expect((await b.api.vendorPortal.getMyVendor()).commissionPlan).toBe('ENTERPRISE');
    b.clock.t = changedAt + PLAN_CHANGE_COOLDOWN_DAYS * DAY;
    expect((await b.api.vendorPortal.changeCommissionPlan({ plan: 'GROWTH' })).commissionPlan).toBe('GROWTH');
  });

  it('refuses the current plan and negotiated rates (CONFLICT)', async () => {
    const b = setup();
    await b.signIn('vendor@echargex.demo');
    const same = await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'GROWTH' }), 'CONFLICT');
    expect(same.details).toEqual({ reason: 'SAME_PLAN' });
    const voltaro = await b.api.vendorPortal.getMyVendor();
    await b.signIn('admin@echargex.demo');
    await b.api.admin.setVendorCommission(voltaro.id, { plan: 'GROWTH', rateOverridePct: 3.5 });
    await b.signIn('vendor@echargex.demo');
    const negotiated = await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'ENTERPRISE' }), 'CONFLICT');
    expect(getPlanChangeBlock(negotiated)).toEqual({ reason: 'NEGOTIATED_RATE', cooldownDays: PLAN_CHANGE_COOLDOWN_DAYS });
    expect((await b.api.vendorPortal.getMyVendor()).commissionRateOverridePct).toBe(3.5);
  });

  it('validates the plan; suspended and rejected partners are FORBIDDEN, pending ones may switch', async () => {
    const b = setup();
    await b.signIn('service.partner@echargex.demo');
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'PLATINUM' as 'STARTER' }), 'VALIDATION_FAILED', 'plan');
    const motomend = await b.api.vendorPortal.getMyVendor();
    await b.signIn('admin@echargex.demo');
    await b.api.admin.setVendorStatus(motomend.id, 'SUSPENDED', 'KYC expired');
    await b.signIn('service.partner@echargex.demo');
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' }), 'FORBIDDEN');
    await b.signIn('admin@echargex.demo');
    await b.api.admin.setVendorStatus(motomend.id, 'REJECTED', 'Documents unreadable');
    await b.signIn('service.partner@echargex.demo');
    await expectApiError(b.api.vendorPortal.changeCommissionPlan({ plan: 'STARTER' }), 'FORBIDDEN');

    await b.signIn('pending.vendor@echargex.demo');
    expect((await b.api.vendorPortal.changeCommissionPlan({ plan: 'GROWTH' })).commissionPlan).toBe('GROWTH');
  });
});

describe('mock — partner payout account', () => {
  const bank = (overrides: Partial<PayoutAccountInput> = {}): PayoutAccountInput => ({
    method: 'BANK_ACCOUNT',
    accountHolderName: '  Rohan Kulkarni ',
    accountNumber: '5010 0123 4567 89',
    ifsc: ' hdfc0001234 ',
    ...overrides,
  });

  it('returns the seeded accounts, or null when there is none', async () => {
    const b = setup();
    await b.signIn('vendor@echargex.demo');
    expect(await b.api.vendorPortal.getPayoutAccount()).toMatchObject({ method: 'BANK_ACCOUNT', bankName: 'HDFC Bank', status: 'VERIFIED' });
    await b.signIn('service.partner@echargex.demo');
    const upi = await b.api.vendorPortal.getPayoutAccount();
    expect(upi?.method).toBe('UPI');
    expect(upi?.upiIdMasked).toMatch(/^.{2}\*{4}@/);
    await b.signIn('pending.vendor@echargex.demo');
    expect(await b.api.vendorPortal.getPayoutAccount()).toBeNull();
  });

  it('stores only masked, normalised details and verifies instantly', async () => {
    const b = setup();
    await b.signIn('pending.vendor@echargex.demo');
    const vendor = await b.api.vendorPortal.getMyVendor();
    const saved = await b.api.vendorPortal.setPayoutAccount(bank());
    expect(saved).toEqual({
      vendorId: vendor.id,
      method: 'BANK_ACCOUNT',
      accountHolderName: 'Rohan Kulkarni',
      bankAccountLast4: '6789',
      ifsc: 'HDFC0001234',
      bankName: 'HDFC Bank',
      status: 'VERIFIED',
      updatedAt: new Date(b.clock.t).toISOString(),
    });
    expect(await b.api.vendorPortal.getPayoutAccount()).toEqual(saved);

    // One per vendor: switching to UPI replaces the bank account.
    b.clock.t += MIN;
    const upi = await b.api.vendorPortal.setPayoutAccount({ method: 'UPI', accountHolderName: 'Rohan K', upiId: ' rohan.k@okhdfc ' });
    expect(upi).toEqual({ vendorId: vendor.id, method: 'UPI', accountHolderName: 'Rohan K', upiIdMasked: 'ro****@okhdfc', status: 'VERIFIED', updatedAt: new Date(b.clock.t).toISOString() });
    const db = await b.store.get();
    expect(db.payoutAccounts.filter((a) => a.vendorId === vendor.id)).toHaveLength(1);

    // A bank outside the known list keeps the IFSC only.
    const federal = await b.api.vendorPortal.setPayoutAccount(bank({ ifsc: 'FDRL0001234' }));
    expect(federal.ifsc).toBe('FDRL0001234');
    expect(federal).not.toHaveProperty('bankName');
    expect(federal).not.toHaveProperty('upiIdMasked');
  });

  it('never persists the full account number or UPI id', async () => {
    const b = setup();
    await b.signIn('vendor@echargex.demo');
    await b.api.vendorPortal.setPayoutAccount(bank({ accountNumber: '918273645501' }));
    await b.signIn('service.partner@echargex.demo');
    await b.api.vendorPortal.setPayoutAccount({ method: 'UPI', accountHolderName: 'Imran Shaikh', upiId: 'imran.secret@okaxis' });
    await b.controls.flush();
    const everything = [...b.storage.map.values()].join('\n');
    expect(everything).not.toContain('918273645501');
    expect(everything).not.toContain('imran.secret');
    expect(everything).toContain('im****@okaxis');
    expect(JSON.stringify(await b.store.get())).not.toContain('918273645501');
  });

  it('rejects invalid input naming the field (VALIDATION_FAILED)', async () => {
    const b = setup();
    await b.signIn('vendor@echargex.demo');
    const before = await b.api.vendorPortal.getPayoutAccount();
    const cases: [PayoutAccountInput, string][] = [
      [bank({ method: 'CHEQUE' as 'UPI' }), 'method'],
      [bank({ accountHolderName: '   ' }), 'accountHolderName'],
      [bank({ accountHolderName: 'R' }), 'accountHolderName'],
      [bank({ accountNumber: undefined }), 'accountNumber'],
      [bank({ accountNumber: '12345' }), 'accountNumber'],
      [bank({ accountNumber: '1234ABCD5678' }), 'accountNumber'],
      [bank({ ifsc: '' }), 'ifsc'],
      [bank({ ifsc: 'HDFC1234567' }), 'ifsc'],
      [{ method: 'UPI', accountHolderName: 'Voltaro Energy Pvt Ltd' }, 'upiId'],
      [{ method: 'UPI', accountHolderName: 'Voltaro Energy Pvt Ltd', upiId: 'not-an-upi' }, 'upiId'],
    ];
    for (const [input, field] of cases) {
      const err = await expectApiError(b.api.vendorPortal.setPayoutAccount(input), 'VALIDATION_FAILED', field);
      expect(err.fieldErrors).toHaveLength(1);
    }
    expect(await b.api.vendorPortal.getPayoutAccount()).toEqual(before);
  });

  it('is for partners only', async () => {
    const b = setup();
    await b.signIn('driver@echargex.demo');
    await expectApiError(b.api.vendorPortal.getPayoutAccount(), 'FORBIDDEN');
    await expectApiError(b.api.vendorPortal.setPayoutAccount(bank()), 'FORBIDDEN');
  });
});

describe('mock — admin stats & schema upgrade', () => {
  it('counts every driver, including the seeded synthetic ones', async () => {
    const b = setup();
    await b.signIn('admin@echargex.demo');
    const before = (await b.api.admin.stats()).drivers;
    expect(before).toBe(77); // demo driver + 36 customers + 40 station reviewers (apps/api seeds them as users)
    await b.api.auth.registerDriver({ name: 'Kiran Rao', email: 'kiran.rao@example.com', password: 'Charge123' });
    await b.signIn('admin@echargex.demo');
    expect((await b.api.admin.stats()).drivers).toBe(before + 1);
  });

  it('re-seeds an older schema but keeps its users signed in', async () => {
    const storage = memoryStorage();
    const old = MOCK_DB_SCHEMA_VERSION - 1;
    const driverId = stableId(42, 'user', 'driver');
    storage.map.set(storageKey('meta', old), JSON.stringify({ schemaVersion: old, seed: 42, seededAt: new Date(T0 - DAY).toISOString(), generatedCells: [] }));
    storage.map.set(storageKey('bookings', old), '[]');
    storage.map.set(
      storageKey('sessions', old),
      JSON.stringify([
        { accessToken: 'mock_at_legacy', refreshToken: 'mock_rt_legacy', userId: driverId, accessExpiresAt: T0 + HOUR, refreshExpiresAt: T0 + 20 * DAY, createdAt: T0 - DAY },
        { accessToken: 'mock_at_gone', refreshToken: 'mock_rt_gone', userId: 'deleted-user', accessExpiresAt: T0 + HOUR, refreshExpiresAt: T0 + 20 * DAY, createdAt: T0 - DAY },
        { nonsense: true },
      ]),
    );
    const b = setup(storage);
    b.state.tokens = { accessToken: 'mock_at_legacy', refreshToken: 'mock_rt_legacy', expiresIn: 3600 };
    expect((await b.api.auth.me()).email).toBe('driver@echargex.demo');
    const reviewed = (await allBookings(b.api)).filter((x) => x.review);
    expect(reviewed.length).toBeGreaterThan(0); // fresh v3 seed data
    await b.controls.flush();
    const keys = [...storage.map.keys()];
    expect(keys.some((k) => k.startsWith(`${MOCK_DB_PREFIX}v${old}.`))).toBe(false);
    expect(keys).toContain(storageKey('serviceReviews'));
    expect(keys).toContain(storageKey('payoutAccounts'));
    expect((await b.store.get()).sessions.map((s) => s.accessToken)).toEqual(['mock_at_legacy']);
  });

  it('does not carry sessions over from a different seed', async () => {
    const storage = memoryStorage();
    const old = MOCK_DB_SCHEMA_VERSION - 1;
    storage.map.set(storageKey('meta', old), JSON.stringify({ schemaVersion: old, seed: 7, seededAt: new Date(T0).toISOString(), generatedCells: [] }));
    storage.map.set(
      storageKey('sessions', old),
      JSON.stringify([{ accessToken: 'a', refreshToken: 'r', userId: stableId(42, 'user', 'driver'), accessExpiresAt: T0 + HOUR, refreshExpiresAt: T0 + DAY, createdAt: T0 }]),
    );
    const b = setup(storage);
    expect((await b.store.get()).sessions).toEqual([]);
  });
});
