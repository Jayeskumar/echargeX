import {
  DEFAULT_COMMISSION_PLANS,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  computeCommission,
  type AuthSession,
  type ChargingSession,
  type PartnerService,
  type Payout,
  type PlatformRevenue,
  type ServiceBooking,
  type Station,
  type Vendor,
  type VendorEarnings,
  type Wallet,
} from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { bearer, bootstrap, login, registerDriver, stationInput, uniq, vendorRegistration, type Http } from './utils';

// 1 wall-clock second = 10 simulated minutes, so a short e2e session delivers meaningful energy.
process.env.DEMO_CHARGING_SPEEDUP = '600';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const split = (gross: number) => computeCommission(gross, DEFAULT_COMMISSION_PLANS.GROWTH);
type VendorSession = AuthSession & { vendor: Vendor };

describe('commerce (super app): wallet, sessions, bookings, earnings, revenue', () => {
  let app: INestApplication;
  let http: Http;
  let admin: AuthSession;
  let partner: VendorSession;
  let station: Station;
  let service: PartnerService;

  const a = () => bearer(admin.tokens.accessToken);
  const p = () => bearer(partner.tokens.accessToken);

  const wallet = async (s: AuthSession): Promise<Wallet> =>
    (
      await http
        .get('/v1/me/wallet')
        .set(...bearer(s.tokens.accessToken))
        .expect(200)
    ).body as Wallet;
  const earnings = async (): Promise<VendorEarnings> =>
    (
      await http
        .get('/v1/vendor/earnings?days=7')
        .set(...p())
        .expect(200)
    ).body as VendorEarnings;
  const topUp = (s: AuthSession, amountMinor: number) =>
    http
      .post('/v1/me/wallet/top-up')
      .set(...bearer(s.tokens.accessToken))
      .send({ amountMinor, method: 'UPI' });
  const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
    admin = await login(http, 'admin@echargex.demo');
    const reg = vendorRegistration();
    partner = (
      await http
        .post('/v1/auth/register-vendor')
        .send({
          ...reg,
          company: { ...reg.company, categories: ['CHARGING_NETWORK', 'EV_SERVICE'] },
          commissionPlan: 'GROWTH',
        })
        .expect(201)
    ).body as VendorSession;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('public marketplace', () => {
    it('lists the commission plans', async () => {
      const res = await http.get('/v1/commission-plans').expect(200);
      expect(res.body).toEqual(Object.values(DEFAULT_COMMISSION_PLANS));
    });

    it('searches seeded services by category, text and radius', async () => {
      const all = await http.get('/v1/services?pageSize=100').expect(200);
      expect(all.body.total).toBeGreaterThan(0);
      expect(all.body.items.every((s: PartnerService) => s.isPublished)).toBe(true);
      const swap = await http.get('/v1/services?category=BATTERY_SWAP&pageSize=100').expect(200);
      expect(swap.body.items.every((s: PartnerService) => s.category === 'BATTERY_SWAP')).toBe(true);
      const sorted = await http.get('/v1/services?lat=12.9716&lng=77.5946&pageSize=100').expect(200);
      expect(sorted.body.total).toBe(all.body.total);
      const dists = (sorted.body.items as PartnerService[]).map((s) => s.distanceKm ?? Infinity);
      expect([...dists].sort((x, y) => x - y)).toEqual(dists);
      const near = await http.get('/v1/services?lat=12.9716&lng=77.5946&radiusKm=30&pageSize=100').expect(200);
      expect(near.body.total).toBeLessThanOrEqual(all.body.total);
      for (const s of near.body.items as PartnerService[]) expect(s.distanceKm).toBeLessThanOrEqual(30);
      const first = (all.body.items as PartnerService[])[0]!;
      expect((await http.get(`/v1/services/${first.id}`).expect(200)).body.id).toBe(first.id);
      await http.get('/v1/services/00000000-0000-4000-8000-000000000000').expect(404);
      await http.get('/v1/services?category=NOPE').expect(400);
    });

    it('registers a partner with categories and a commission plan', () => {
      expect(partner.vendor).toMatchObject({
        status: 'PENDING',
        categories: ['CHARGING_NETWORK', 'EV_SERVICE'],
        commissionPlan: 'GROWTH',
        commissionRateOverridePct: null,
      });
    });
  });

  describe('partner services', () => {
    const input = (overrides: Record<string, unknown> = {}) => ({
      category: 'EV_SERVICE',
      title: `E2E health check ${uniq()}`,
      description: 'Battery and motor diagnostics',
      priceMinor: 1499_00,
      durationMinutes: 60,
      serviceArea: 'Bengaluru',
      location: { lat: 12.9725, lng: 77.6011 },
      isPublished: true,
      ...overrides,
    });

    it('PENDING partners may only keep unpublished drafts (visible to themselves only)', async () => {
      const denied = await http
        .post('/v1/vendor/services')
        .set(...p())
        .send(input())
        .expect(403);
      expect(denied.body.code).toBe('VENDOR_NOT_APPROVED');
      const draft = await http
        .post('/v1/vendor/services')
        .set(...p())
        .send(input({ isPublished: false }))
        .expect(201);
      expect(draft.body.isPublished).toBe(false);
      await http.get(`/v1/services/${draft.body.id}`).expect(404);
      await http
        .get(`/v1/services/${draft.body.id}`)
        .set(...p())
        .expect(200);
      await http
        .delete(`/v1/vendor/services/${draft.body.id}`)
        .set(...p())
        .expect(204);
    });

    it('validates services like the app (bookable category, price range, lengths)', async () => {
      for (const bad of [
        { category: 'CHARGING_NETWORK' },
        { priceMinor: 50 },
        { priceMinor: 1_00_000_01 },
        { description: 'too short' },
        { durationMinutes: 2 },
      ]) {
        const res = await http
          .post('/v1/vendor/services')
          .set(...p())
          .send(input({ ...bad, isPublished: false }));
        expect(res.status).toBe(400);
      }
    });

    it('APPROVED partners publish services and manage them', async () => {
      await http
        .patch(`/v1/admin/vendors/${partner.vendor.id}/status`)
        .set(...a())
        .send({ status: 'APPROVED' })
        .expect(200);
      const created = await http
        .post('/v1/vendor/services')
        .set(...p())
        .send(input())
        .expect(201);
      service = created.body as PartnerService;
      expect(service).toMatchObject({ vendorId: partner.vendor.id, priceMinor: 1499_00, isPublished: true });
      const updated = await http
        .put(`/v1/vendor/services/${service.id}`)
        .set(...p())
        .send(input({ title: service.title, priceMinor: 1299_00 }))
        .expect(200);
      expect(updated.body.priceMinor).toBe(1299_00);
      service = updated.body as PartnerService;
      const mine = await http
        .get('/v1/vendor/services')
        .set(...p())
        .expect(200);
      expect((mine.body as PartnerService[]).map((s) => s.id)).toContain(service.id);
      const found = await http.get(`/v1/services?q=${encodeURIComponent(service.title)}`).expect(200);
      expect(found.body.items[0].id).toBe(service.id);

      // Public directory shows categories and published services, never the commission terms.
      const pub = (await http.get(`/v1/vendors/${partner.vendor.id}`).expect(200)).body as Vendor;
      expect(pub).toMatchObject({ categories: ['CHARGING_NETWORK', 'EV_SERVICE'], serviceCount: 1 });
      expect(pub).not.toHaveProperty('commissionPlan');
      expect(pub).not.toHaveProperty('commissionRateOverridePct');
      const own = (
        await http
          .get('/v1/vendor/me')
          .set(...p())
          .expect(200)
      ).body as Vendor;
      expect(own).toMatchObject({ commissionPlan: 'GROWTH', commissionRateOverridePct: null, serviceCount: 1 });
    });
  });

  describe('charging: top-up → reserve → start → stop', () => {
    let driver: AuthSession;
    let connectorId: string;
    const d = () => bearer(driver.tokens.accessToken);
    const connectorStatus = async () =>
      ((await http.get(`/v1/stations/${station.id}`).expect(200)).body as Station).connectors[0]!.status;

    beforeAll(async () => {
      const res = await http
        .post('/v1/vendor/stations')
        .set(...p())
        .send(
          stationInput({
            connectors: [
              {
                type: 'CCS2',
                powerType: 'DC',
                maxPowerKw: 60,
                tariff: { currency: 'INR', pricePerKwh: 18 },
                status: 'AVAILABLE',
              },
            ],
          }),
        )
        .expect(201);
      station = res.body as Station;
      connectorId = station.connectors[0]!.id;
      driver = await registerDriver(http);
    });

    it('refuses to start without the minimum balance (402 INSUFFICIENT_FUNDS)', async () => {
      expect(await wallet(driver)).toMatchObject({ balanceMinor: 0, rewardPoints: 0, currency: 'INR' });
      const res = await http
        .post('/v1/me/sessions')
        .set(...d())
        .send({ connectorId })
        .expect(402);
      expect(res.body.code).toBe('INSUFFICIENT_FUNDS');
      expect(await connectorStatus()).toBe('AVAILABLE');
    });

    it('tops up through the simulated gateway', async () => {
      await topUp(driver, 50_00).expect(400);
      const res = await topUp(driver, 500_00).expect(201);
      expect(res.body.paymentReference).toMatch(/^SIMULATED-UPI-/);
      expect(res.body.wallet.balanceMinor).toBe(500_00);
      expect(res.body.transaction).toMatchObject({ type: 'TOP_UP', amountMinor: 500_00, balanceAfterMinor: 500_00 });
    });

    it('runs a full paid session: fee at reserve, rest at stop, ledger, earnings, payouts, points', async () => {
      const before = await earnings();
      const fee = 5 * RESERVATION_FEE_PER_MINUTE_MINOR;
      const reserved = await http
        .post('/v1/me/sessions')
        .set(...d())
        .send({ connectorId, reserveMinutes: 5 })
        .expect(201);
      const s = reserved.body as ChargingSession;
      expect(s).toMatchObject({ status: 'RESERVED', reservedMinutes: 5, vendorId: partner.vendor.id });
      expect(await connectorStatus()).toBe('RESERVED');
      // The non-refundable reservation fee is charged up front.
      expect((await wallet(driver)).balanceMinor).toBe(500_00 - fee);
      const feeTxn = (
        await http
          .get('/v1/me/wallet/transactions')
          .set(...d())
          .expect(200)
      ).body.items[0];
      expect(feeTxn).toMatchObject({
        type: 'RESERVATION_FEE',
        amountMinor: -fee,
        reference: { kind: 'SESSION', id: s.id },
      });
      expect((await earnings()).recent[0]).toMatchObject({ kind: 'RESERVATION', referenceId: s.id, grossMinor: fee });

      // Nobody else can take the connector; the same driver cannot open a second session.
      const other = await registerDriver(http);
      await topUp(other, 500_00).expect(201);
      const taken = await http
        .post('/v1/me/sessions')
        .set(...bearer(other.tokens.accessToken))
        .send({ connectorId })
        .expect(409);
      expect(taken.body.code).toBe('CONNECTOR_UNAVAILABLE');
      expect(
        (
          await http
            .post('/v1/me/sessions')
            .set(...d())
            .send({ connectorId })
            .expect(409)
        ).body.code,
      ).toBe('CONFLICT');
      await http
        .post(`/v1/me/sessions/${s.id}/stop`)
        .set(...d())
        .expect(409);
      expect(
        (
          await http
            .get('/v1/me/sessions/active')
            .set(...d())
            .expect(200)
        ).body.id,
      ).toBe(s.id);

      const started = await http
        .post(`/v1/me/sessions/${s.id}/start`)
        .set(...d())
        .expect(200);
      expect(started.body.status).toBe('CHARGING');
      expect(await connectorStatus()).toBe('OCCUPIED');
      await sleep(1200);
      const live = (
        await http
          .get(`/v1/me/sessions/${s.id}`)
          .set(...d())
          .expect(200)
      ).body as ChargingSession;
      expect(live.energyKwh).toBeGreaterThan(0);
      expect(live.cost.totalMinor).toBeGreaterThan(fee);

      const stopped = (
        await http
          .post(`/v1/me/sessions/${s.id}/stop`)
          .set(...d())
          .expect(200)
      ).body as ChargingSession;
      expect(stopped).toMatchObject({ status: 'COMPLETED', paymentStatus: 'PAID' });
      expect(stopped.energyKwh).toBeGreaterThanOrEqual(live.energyKwh);
      const total = stopped.cost.totalMinor;
      const payable = total - fee;
      expect(stopped.cost.reservationFeeMinor).toBe(fee);
      expect(await connectorStatus()).toBe('AVAILABLE');
      await http
        .get('/v1/me/sessions/active')
        .set(...d())
        .expect(200)
        .expect('null');

      const w = await wallet(driver);
      expect(w.balanceMinor).toBe(500_00 - total);
      expect(w.rewardPoints).toBe(Math.floor(total / 100_00));
      const txns = await http
        .get('/v1/me/wallet/transactions')
        .set(...d())
        .expect(200);
      expect(txns.body.items[0]).toMatchObject({
        type: 'CHARGING_PAYMENT',
        amountMinor: -payable,
        balanceAfterMinor: 500_00 - total,
        reference: { kind: 'SESSION', id: s.id },
      });
      const history = await http
        .get('/v1/me/sessions')
        .set(...d())
        .expect(200);
      expect(history.body.items[0]).toMatchObject({ id: s.id, status: 'COMPLETED' });

      const after = await earnings();
      expect(after.plan.id).toBe('GROWTH');
      expect(after.effectiveRatePct).toBe(7);
      expect(after.grossMinor - before.grossMinor).toBe(total);
      expect(after.commissionMinor - before.commissionMinor).toBe(
        split(fee).commissionMinor + split(payable).commissionMinor,
      );
      expect(after.netMinor - before.netMinor).toBe(split(fee).netMinor + split(payable).netMinor);
      expect(after.transactions - before.transactions).toBe(2);
      expect(after.recent[0]).toMatchObject({ kind: 'CHARGING', referenceId: s.id, grossMinor: payable });
      expect(after.daily).toHaveLength(7);
      expect(new Date(after.nextPayoutDate).getTime()).toBeGreaterThan(Date.now());

      // Payouts are derived from the ledger: this week's net is a SCHEDULED payout.
      const payouts = (
        await http
          .get('/v1/vendor/payouts')
          .set(...p())
          .expect(200)
      ).body as Payout[];
      const scheduled = payouts.filter((x) => x.status === 'SCHEDULED');
      expect(scheduled.reduce((n, x) => n + x.amountMinor, 0)).toBe(after.pendingPayoutMinor);
      expect(after.pendingPayoutMinor).toBe(after.netMinor);
    });

    it('keeps the reservation fee when a reservation is cancelled', async () => {
      await topUp(driver, 500_00).expect(201);
      const balance = (await wallet(driver)).balanceMinor;
      const fee = 3 * RESERVATION_FEE_PER_MINUTE_MINOR;
      const res = await http
        .post('/v1/me/sessions')
        .set(...d())
        .send({ connectorId, reserveMinutes: 3 })
        .expect(201);
      expect((await wallet(driver)).balanceMinor).toBe(balance - fee);
      const cancelled = (
        await http
          .post(`/v1/me/sessions/${res.body.id}/cancel`)
          .set(...d())
          .expect(200)
      ).body as ChargingSession;
      expect(cancelled).toMatchObject({ status: 'CANCELLED', paymentStatus: 'PAID' });
      expect(cancelled.cost.totalMinor).toBe(fee);
      expect((await wallet(driver)).balanceMinor).toBe(balance - fee);
      expect((await earnings()).recent[0]).toMatchObject({ kind: 'RESERVATION', referenceId: res.body.id });
      expect(await connectorStatus()).toBe('AVAILABLE');
      await http
        .post(`/v1/me/sessions/${res.body.id}/cancel`)
        .set(...d())
        .expect(409);
    });

    it('rejects unknown connectors (404), unpublished stations (409) and anonymous callers (401)', async () => {
      const other = await registerDriver(http);
      const o = bearer(other.tokens.accessToken);
      await topUp(other, 500_00).expect(201);
      await http
        .get('/v1/me/sessions/00000000-0000-4000-8000-000000000000')
        .set(...o)
        .expect(404);
      await http
        .post('/v1/me/sessions')
        .set(...o)
        .send({ connectorId: '00000000-0000-4000-8000-000000000000' })
        .expect(404);
      const draft = await http
        .post('/v1/vendor/stations')
        .set(...p())
        .send(
          stationInput({
            isPublished: false,
            connectors: [
              {
                type: 'TYPE2',
                powerType: 'AC_3_PHASE',
                maxPowerKw: 22,
                tariff: { currency: 'INR', pricePerKwh: 12 },
                status: 'AVAILABLE',
              },
            ],
          }),
        )
        .expect(201);
      const res = await http
        .post('/v1/me/sessions')
        .set(...o)
        .send({ connectorId: (draft.body as Station).connectors[0]!.id })
        .expect(409);
      expect(res.body.code).toBe('CONNECTOR_UNAVAILABLE');
      await http.post('/v1/me/sessions').send({ connectorId }).expect(401);
    });
  });

  describe('bookings: pay, cancel with refund, partner workflow', () => {
    let driver: AuthSession;
    const d = () => bearer(driver.tokens.accessToken);

    beforeAll(async () => {
      driver = await registerDriver(http);
    });

    it('validates the slot, balance and ownership', async () => {
      const res = await http
        .post('/v1/me/bookings')
        .set(...d())
        .send({ serviceId: service.id, scheduledAt: inMinutes(3 * 1440) })
        .expect(402);
      expect(res.body.code).toBe('INSUFFICIENT_FUNDS');
      for (const m of [-60, 10, 91 * 1440])
        await http
          .post('/v1/me/bookings')
          .set(...d())
          .send({ serviceId: service.id, scheduledAt: inMinutes(m) })
          .expect(400);
      await http
        .post('/v1/me/bookings')
        .set(...p())
        .send({ serviceId: service.id, scheduledAt: inMinutes(3 * 1440) })
        .expect(403);
    });

    it('debits the wallet (+points) and refunds a cancellation more than 2 hours ahead (−points)', async () => {
      await topUp(driver, 2000_00).expect(201);
      const before = await earnings();
      const booked = (
        await http
          .post('/v1/me/bookings')
          .set(...d())
          .send({ serviceId: service.id, scheduledAt: inMinutes(3 * 1440), address: '1 MG Road', notes: 'Gate 2' })
          .expect(201)
      ).body as ServiceBooking;
      expect(booked).toMatchObject({
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        amountMinor: 1299_00,
        serviceId: service.id,
        vendorId: partner.vendor.id,
        userName: 'Test Driver',
        address: '1 MG Road',
      });
      expect(await wallet(driver)).toMatchObject({ balanceMinor: 2000_00 - 1299_00, rewardPoints: 12 });
      const mid = await earnings();
      expect(mid.grossMinor - before.grossMinor).toBe(1299_00);
      expect(mid.recent[0]).toMatchObject({ kind: 'SERVICE', referenceId: booked.id });

      const forVendor = await http
        .get('/v1/vendor/bookings?status=CONFIRMED')
        .set(...p())
        .expect(200);
      expect((forVendor.body as ServiceBooking[]).map((b) => b.id)).toContain(booked.id);

      const cancelled = (
        await http
          .post(`/v1/me/bookings/${booked.id}/cancel`)
          .set(...d())
          .expect(200)
      ).body as ServiceBooking;
      expect(cancelled).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
      expect(await wallet(driver)).toMatchObject({ balanceMinor: 2000_00, rewardPoints: 0 });
      const txns = await http
        .get('/v1/me/wallet/transactions')
        .set(...d())
        .expect(200);
      expect(txns.body.items[0]).toMatchObject({ type: 'REFUND', amountMinor: 1299_00 });
      const after = await earnings();
      expect(after.grossMinor).toBe(before.grossMinor);
      expect(after.netMinor).toBe(before.netMinor);
      expect(after.recent[0]).toMatchObject({ kind: 'REFUND', referenceId: booked.id, grossMinor: -1299_00 });
      await http
        .post(`/v1/me/bookings/${booked.id}/cancel`)
        .set(...d())
        .expect(409);
    });

    it('does not refund a late cancellation; partners move bookings through their workflow', async () => {
      const late = (
        await http
          .post('/v1/me/bookings')
          .set(...d())
          .send({ serviceId: service.id, scheduledAt: inMinutes(60) })
          .expect(201)
      ).body as ServiceBooking;
      const cancelled = (
        await http
          .post(`/v1/me/bookings/${late.id}/cancel`)
          .set(...d())
          .expect(200)
      ).body as ServiceBooking;
      expect(cancelled).toMatchObject({ status: 'CANCELLED', paymentStatus: 'PAID' });
      expect((await wallet(driver)).balanceMinor).toBe(2000_00 - 1299_00);

      await topUp(driver, 2000_00).expect(201);
      const job = (
        await http
          .post('/v1/me/bookings')
          .set(...d())
          .send({ serviceId: service.id, scheduledAt: inMinutes(2 * 1440) })
          .expect(201)
      ).body as ServiceBooking;
      const status = (s: string) =>
        http
          .post(`/v1/vendor/bookings/${job.id}/status`)
          .set(...p())
          .send({ status: s });
      expect((await status('IN_PROGRESS').expect(200)).body.status).toBe('IN_PROGRESS');
      await status('IN_PROGRESS').expect(409);
      expect((await status('COMPLETED').expect(200)).body).toMatchObject({
        status: 'COMPLETED',
        paymentStatus: 'PAID',
      });
      await status('CANCELLED').expect(409);
      await status('CONFIRMED').expect(400);
      await http
        .post(`/v1/me/bookings/${job.id}/cancel`)
        .set(...d())
        .expect(409);

      // A partner cancellation always refunds, even right before the slot.
      const soon = (
        await http
          .post('/v1/me/bookings')
          .set(...d())
          .send({ serviceId: service.id, scheduledAt: inMinutes(45) })
          .expect(201)
      ).body as ServiceBooking;
      const balance = (await wallet(driver)).balanceMinor;
      const byPartner = await http
        .post(`/v1/vendor/bookings/${soon.id}/status`)
        .set(...p())
        .send({ status: 'CANCELLED' })
        .expect(200);
      expect(byPartner.body).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
      expect((await wallet(driver)).balanceMinor).toBe(balance + 1299_00);
      const mine = await http
        .get('/v1/me/bookings')
        .set(...d())
        .expect(200);
      expect(mine.body.total).toBe(4);
    });
  });

  describe('platform admin: revenue and commission', () => {
    it('reports platform revenue (admins only)', async () => {
      const driver = await registerDriver(http);
      await http
        .get('/v1/admin/revenue')
        .set(...bearer(driver.tokens.accessToken))
        .expect(403);
      const r = (
        await http
          .get('/v1/admin/revenue?days=30')
          .set(...a())
          .expect(200)
      ).body as PlatformRevenue;
      expect(r.periodDays).toBe(30);
      expect(r.gmvMinor).toBeGreaterThan(0);
      expect(r.commissionMinor).toBeGreaterThan(0);
      expect(r.transactions).toBeGreaterThan(0);
      expect(r.daily).toHaveLength(30);
      expect(r.daily.reduce((n, x) => n + x.grossMinor, 0)).toBe(r.gmvMinor);
      expect(r.takeRatePct).toBeCloseTo((r.commissionMinor / r.gmvMinor) * 100, 1);
      expect(r.partnersByCategory.CHARGING_NETWORK).toBeGreaterThan(0);
      expect(Object.keys(r.partnersByCategory)).toHaveLength(8);
      expect(r.topPartners.length).toBeGreaterThan(0);
      expect(r.payoutsDueMinor).toBeGreaterThan(0);
    });

    it('changes a partner commission (audited) and applies it to new transactions', async () => {
      const url = `/v1/admin/vendors/${partner.vendor.id}/commission`;
      await http
        .put(url)
        .set(...p())
        .send({ plan: 'ENTERPRISE' })
        .expect(403);
      await http
        .put(url)
        .set(...a())
        .send({ plan: 'ENTERPRISE', rateOverridePct: 120 })
        .expect(400);
      const res = await http
        .put(url)
        .set(...a())
        .send({ plan: 'ENTERPRISE', rateOverridePct: 3.5 })
        .expect(200);
      expect(res.body).toMatchObject({
        id: partner.vendor.id,
        commissionPlan: 'ENTERPRISE',
        commissionRateOverridePct: 3.5,
      });
      const audit = await http
        .get(`/v1/admin/audit-log?entityType=vendor&entityId=${partner.vendor.id}`)
        .set(...a())
        .expect(200);
      expect(audit.body.items[0]).toMatchObject({
        action: 'vendor.commission_changed',
        metadata: { from: { plan: 'GROWTH', rateOverridePct: null }, to: { plan: 'ENTERPRISE', rateOverridePct: 3.5 } },
      });

      expect(await earnings()).toMatchObject({ effectiveRatePct: 3.5, plan: { id: 'ENTERPRISE' } });
      const driver = await registerDriver(http);
      await topUp(driver, 2000_00).expect(201);
      const booking = (
        await http
          .post('/v1/me/bookings')
          .set(...bearer(driver.tokens.accessToken))
          .send({ serviceId: service.id, scheduledAt: inMinutes(1440) })
          .expect(201)
      ).body as ServiceBooking;
      const entry = (await earnings()).recent[0]!;
      expect(entry.referenceId).toBe(booking.id);
      expect(entry.commissionMinor).toBe(
        computeCommission(1299_00, DEFAULT_COMMISSION_PLANS.ENTERPRISE, 3.5).commissionMinor,
      );

      const reset = await http
        .put(url)
        .set(...a())
        .send({ plan: 'STARTER', rateOverridePct: null })
        .expect(200);
      expect(reset.body).toMatchObject({ commissionPlan: 'STARTER', commissionRateOverridePct: null });
    });
  });

  describe('seeded demo data', () => {
    it('lets the service partner demo account see its catalogue, bookings, earnings and payouts', async () => {
      const s = await login(http, 'service.partner@echargex.demo');
      const auth = bearer(s.tokens.accessToken);
      expect(
        (
          (
            await http
              .get('/v1/vendor/me')
              .set(...auth)
              .expect(200)
          ).body as Vendor
        ).name,
      ).toContain('MotoMend');
      const services = await http
        .get('/v1/vendor/services')
        .set(...auth)
        .expect(200);
      expect((services.body as PartnerService[]).length).toBeGreaterThan(0);
      await http
        .get('/v1/vendor/bookings')
        .set(...auth)
        .expect(200);
      const e = (
        await http
          .get('/v1/vendor/earnings?days=30')
          .set(...auth)
          .expect(200)
      ).body as VendorEarnings;
      expect(e.daily).toHaveLength(30);
      expect(e.grossMinor).toBeGreaterThan(0);
      const payouts = (
        await http
          .get('/v1/vendor/payouts')
          .set(...auth)
          .expect(200)
      ).body as Payout[];
      expect(payouts.some((x) => x.status === 'PAID' && x.reference)).toBe(true);
    });

    it('gives the demo driver a funded wallet consistent with its transactions', async () => {
      const driver = await login(http, 'driver@echargex.demo');
      const w = await wallet(driver);
      expect(w.balanceMinor).toBeGreaterThan(0);
      const txns = await http
        .get('/v1/me/wallet/transactions?pageSize=1')
        .set(...bearer(driver.tokens.accessToken))
        .expect(200);
      expect(txns.body.items[0].balanceAfterMinor).toBe(w.balanceMinor);
    });
  });
});
