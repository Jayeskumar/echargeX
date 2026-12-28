import {
  DEFAULT_COMMISSION_PLANS,
  PLAN_CHANGE_COOLDOWN_DAYS,
  SERVICE_REVIEW_COMMENT_MAX,
  addToRating,
  computeCommission,
  createSeedDataset,
  ratingFromServices,
  type AuthSession,
  type CommissionPlanId,
  type PartnerService,
  type PayoutAccount,
  type PayoutAccountInput,
  type RatingSummary,
  type ServiceBooking,
  type Station,
  type ServiceReview,
  type Vendor,
  type VendorEarnings,
} from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { type Pool } from 'pg';
import { PG_POOL } from '../src/database/database.types';
import { bearer, bootstrap, login, registerDriver, stationInput, uniq, vendorRegistration, type Http } from './utils';

type VendorSession = AuthSession & { vendor: Vendor };
const DAY_MS = 86_400_000;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

describe('partner accounts: booking detail, service reviews, timeline, plan change, payout account', () => {
  let app: INestApplication;
  let http: Http;
  let pool: Pool;
  let admin: AuthSession;

  const a = () => bearer(admin.tokens.accessToken);
  const as = (s: AuthSession) => bearer(s.tokens.accessToken);

  const registerPartner = async (plan: CommissionPlanId = 'STARTER'): Promise<VendorSession> => {
    const reg = vendorRegistration();
    return (
      await http
        .post('/v1/auth/register-vendor')
        .send({
          ...reg,
          company: { ...reg.company, categories: ['CHARGING_NETWORK', 'EV_SERVICE'] },
          commissionPlan: plan,
        })
        .expect(201)
    ).body as VendorSession;
  };
  const setStatus = (vendorId: string, status: string) =>
    http
      .patch(`/v1/admin/vendors/${vendorId}/status`)
      .set(...a())
      .send({ status, reason: 'e2e' })
      .expect(200);
  const publishService = async (partner: AuthSession, priceMinor = 1000_00): Promise<PartnerService> =>
    (
      await http
        .post('/v1/vendor/services')
        .set(...as(partner))
        .send({
          category: 'EV_SERVICE',
          title: `E2E review check ${uniq()}`,
          description: 'Battery and motor diagnostics',
          priceMinor,
          durationMinutes: 60,
          serviceArea: 'Bengaluru',
          isPublished: true,
        })
        .expect(201)
    ).body as PartnerService;
  const fundedDriver = async (name = 'Test Driver'): Promise<AuthSession> => {
    const d = await registerDriver(http, { name });
    await http
      .post('/v1/me/wallet/top-up')
      .set(...as(d))
      .send({ amountMinor: 20_000_00, method: 'UPI' })
      .expect(201);
    return d;
  };
  const book = async (driver: AuthSession, serviceId: string, minutesAhead = 2 * 1440): Promise<ServiceBooking> =>
    (
      await http
        .post('/v1/me/bookings')
        .set(...as(driver))
        .send({ serviceId, scheduledAt: inMinutes(minutesAhead) })
        .expect(201)
    ).body as ServiceBooking;
  const setBookingStatus = (partner: AuthSession, id: string, status: string) =>
    http
      .post(`/v1/vendor/bookings/${id}/status`)
      .set(...as(partner))
      .send({ status });
  const rating = async (serviceId: string): Promise<RatingSummary> =>
    ((await http.get(`/v1/services/${serviceId}`).expect(200)).body as PartnerService).rating;
  const vendorRating = async (partner: AuthSession): Promise<RatingSummary> =>
    (
      (
        await http
          .get('/v1/vendor/me')
          .set(...as(partner))
          .expect(200)
      ).body as Vendor
    ).rating;
  const auditFor = async (vendorId: string) =>
    (
      await http
        .get(`/v1/admin/audit-log?entityType=vendor&entityId=${vendorId}&pageSize=100`)
        .set(...a())
        .expect(200)
    ).body.items as { action: string; metadata: Record<string, unknown> }[];

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
    pool = app.get<Pool>(PG_POOL);
    admin = await login(http, 'admin@echargex.demo');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('bookings: detail, timeline and reviews', () => {
    let partner: VendorSession;
    let service: PartnerService;
    let driver: AuthSession;
    let other: AuthSession;

    beforeAll(async () => {
      partner = await registerPartner();
      await setStatus(partner.vendor.id, 'APPROVED');
      service = await publishService(partner);
      driver = await fundedDriver('Aarav Kumar Sharma');
      other = await fundedDriver();
    });

    it("GET /me/bookings/:id returns the driver's own booking only (404 otherwise)", async () => {
      const b = await book(driver, service.id);
      const res = await http
        .get(`/v1/me/bookings/${b.id}`)
        .set(...as(driver))
        .expect(200);
      expect(res.body).toEqual(b);
      expect(res.body).not.toHaveProperty('review');
      expect(res.body).not.toHaveProperty('startedAt');
      const denied = await http
        .get(`/v1/me/bookings/${b.id}`)
        .set(...as(other))
        .expect(404);
      expect(denied.body.code).toBe('NOT_FOUND');
      // The partner sees it in its portal, but /me is the caller's own bookings.
      await http
        .get(`/v1/me/bookings/${b.id}`)
        .set(...as(partner))
        .expect(404);
      await http
        .get(`/v1/me/bookings/${UNKNOWN_ID}`)
        .set(...as(driver))
        .expect(404);
      await http
        .get('/v1/me/bookings/not-a-uuid')
        .set(...as(driver))
        .expect(400);
      await http.get(`/v1/me/bookings/${b.id}`).expect(401);
    });

    it('stamps startedAt (IN_PROGRESS) and completedAt (COMPLETED)', async () => {
      const b = await book(driver, service.id);
      const t0 = Date.now();
      const started = (await setBookingStatus(partner, b.id, 'IN_PROGRESS').expect(200)).body as ServiceBooking;
      expect(started.status).toBe('IN_PROGRESS');
      expect(Date.parse(started.startedAt!)).toBeGreaterThanOrEqual(t0 - 1000);
      expect(started).not.toHaveProperty('completedAt');
      const done = (await setBookingStatus(partner, b.id, 'COMPLETED').expect(200)).body as ServiceBooking;
      expect(done).toMatchObject({ status: 'COMPLETED', startedAt: started.startedAt, paymentStatus: 'PAID' });
      expect(Date.parse(done.completedAt!)).toBeGreaterThanOrEqual(Date.parse(started.startedAt!));
      expect(done).not.toHaveProperty('cancelledAt');
      expect(done).not.toHaveProperty('refundedMinor');
      const mine = await http
        .get(`/v1/me/bookings/${b.id}`)
        .set(...as(driver))
        .expect(200);
      expect(mine.body).toMatchObject({ startedAt: started.startedAt, completedAt: done.completedAt });

      // Straight to COMPLETED (no IN_PROGRESS step): only completedAt.
      const quick = await book(driver, service.id);
      const q = (await setBookingStatus(partner, quick.id, 'COMPLETED').expect(200)).body as ServiceBooking;
      expect(q.completedAt).toEqual(expect.any(String));
      expect(q).not.toHaveProperty('startedAt');
    });

    it('stamps cancelledAt / cancelledBy and refundedMinor', async () => {
      const early = await book(driver, service.id, 3 * 1440);
      const t0 = Date.now();
      const byDriver = (
        await http
          .post(`/v1/me/bookings/${early.id}/cancel`)
          .set(...as(driver))
          .expect(200)
      ).body as ServiceBooking;
      expect(byDriver).toMatchObject({
        status: 'CANCELLED',
        cancelledBy: 'DRIVER',
        paymentStatus: 'REFUNDED',
        refundedMinor: service.priceMinor,
      });
      expect(Date.parse(byDriver.cancelledAt!)).toBeGreaterThanOrEqual(t0 - 1000);

      // Late driver cancellation: no refund, so no refundedMinor.
      const late = await book(driver, service.id, 60);
      const lateCancel = (
        await http
          .post(`/v1/me/bookings/${late.id}/cancel`)
          .set(...as(driver))
          .expect(200)
      ).body as ServiceBooking;
      expect(lateCancel).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER', paymentStatus: 'PAID' });
      expect(lateCancel).not.toHaveProperty('refundedMinor');

      // Partner cancellation of a running job: always refunded, startedAt kept.
      const job = await book(driver, service.id, 45);
      const started = (await setBookingStatus(partner, job.id, 'IN_PROGRESS').expect(200)).body as ServiceBooking;
      const byPartner = (await setBookingStatus(partner, job.id, 'CANCELLED').expect(200)).body as ServiceBooking;
      expect(byPartner).toMatchObject({
        status: 'CANCELLED',
        cancelledBy: 'PARTNER',
        paymentStatus: 'REFUNDED',
        refundedMinor: service.priceMinor,
        startedAt: started.startedAt,
      });
      expect(byPartner.cancelledAt).toEqual(expect.any(String));
      const listed = (
        await http
          .get('/v1/vendor/bookings?status=CANCELLED')
          .set(...as(partner))
          .expect(200)
      ).body as ServiceBooking[];
      expect(listed.find((x) => x.id === job.id)).toMatchObject({ cancelledBy: 'PARTNER', refundedMinor: 1000_00 });
    });

    it('lets the driver rate a COMPLETED booking once and updates the service rating', async () => {
      const review = (id: string, s: AuthSession, body: unknown) =>
        http
          .post(`/v1/me/bookings/${id}/review`)
          .set(...as(s))
          .send(body as object);
      const before = await rating(service.id);

      const open = await book(driver, service.id);
      const notDone = await review(open.id, driver, { rating: 5 }).expect(409);
      expect(notDone.body.code).toBe('CONFLICT');

      const b = await book(driver, service.id);
      await setBookingStatus(partner, b.id, 'COMPLETED').expect(200);
      expect((await review(b.id, other, { rating: 5 }).expect(404)).body.code).toBe('NOT_FOUND');
      await review(UNKNOWN_ID, driver, { rating: 5 }).expect(404);
      await http.post(`/v1/me/bookings/${b.id}/review`).send({ rating: 5 }).expect(401);
      for (const bad of [
        {},
        { rating: 0 },
        { rating: 6 },
        { rating: 3.5 },
        { rating: '5' },
        { rating: 4, comment: 'x'.repeat(SERVICE_REVIEW_COMMENT_MAX + 1) },
        { rating: 4, comment: 42 },
        { rating: 4, extra: true },
      ]) {
        const res = await review(b.id, driver, bad).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      expect(await rating(service.id)).toEqual(before);

      const t0 = Date.now();
      const rated = (await review(b.id, driver, { rating: 4, comment: '  Quick and tidy work  ' }).expect(200))
        .body as ServiceBooking;
      expect(rated).toMatchObject({ id: b.id, status: 'COMPLETED' });
      expect(rated.review).toEqual({
        id: expect.any(String),
        serviceId: service.id,
        bookingId: b.id,
        vendorId: partner.vendor.id,
        authorName: 'Aarav S.',
        rating: 4,
        comment: 'Quick and tidy work',
        createdAt: expect.any(String),
      });
      expect(Date.parse(rated.review!.createdAt)).toBeGreaterThanOrEqual(t0 - 1000);
      const afterFirst = addToRating(before, 4);
      expect(await rating(service.id)).toEqual(afterFirst);
      // A rating is not an edit of the listing.
      expect((await http.get(`/v1/services/${service.id}`).expect(200)).body.updatedAt).toBe(service.updatedAt);
      // The partner's overall rating follows in the same transaction (no stations: services only).
      expect(await vendorRating(partner)).toEqual(ratingFromServices([{ rating: afterFirst }]));

      const again = await review(b.id, driver, { rating: 1 }).expect(409);
      expect(again.body.code).toBe('CONFLICT');
      expect(await rating(service.id)).toEqual(afterFirst);

      // The review shows up wherever the booking does.
      expect(
        (
          await http
            .get(`/v1/me/bookings/${b.id}`)
            .set(...as(driver))
            .expect(200)
        ).body.review,
      ).toEqual(rated.review);
      const mine = (
        await http
          .get('/v1/me/bookings?pageSize=100')
          .set(...as(driver))
          .expect(200)
      ).body.items as ServiceBooking[];
      expect(mine.find((x) => x.id === b.id)?.review).toEqual(rated.review);
      expect(mine.find((x) => x.id === open.id)).not.toHaveProperty('review');
      const forPartner = (
        await http
          .get('/v1/vendor/bookings?status=COMPLETED')
          .set(...as(partner))
          .expect(200)
      ).body as ServiceBooking[];
      expect(forPartner.find((x) => x.id === b.id)?.review).toEqual(rated.review);

      // Whitespace-only comment = no comment; single names are kept as they are.
      const solo = await fundedDriver('Meera');
      const b2 = await book(solo, service.id);
      await setBookingStatus(partner, b2.id, 'IN_PROGRESS').expect(200);
      await setBookingStatus(partner, b2.id, 'COMPLETED').expect(200);
      const r2 = (await review(b2.id, solo, { rating: 5, comment: '   ' }).expect(200)).body as ServiceBooking;
      expect(r2.review).toMatchObject({ authorName: 'Meera', rating: 5 });
      expect(r2.review).not.toHaveProperty('comment');
      const maxLen = await book(solo, service.id);
      await setBookingStatus(partner, maxLen.id, 'COMPLETED').expect(200);
      const r3 = (
        await review(maxLen.id, solo, { rating: 3, comment: 'y'.repeat(SERVICE_REVIEW_COMMENT_MAX) }).expect(200)
      ).body as ServiceBooking;
      expect(r3.review?.comment).toHaveLength(SERVICE_REVIEW_COMMENT_MAX);
      expect(await rating(service.id)).toEqual(addToRating(addToRating(afterFirst, 5), 3));

      // Cancelled bookings can't be rated either.
      const cancelled = await book(solo, service.id, 3 * 1440);
      await http
        .post(`/v1/me/bookings/${cancelled.id}/cancel`)
        .set(...as(solo))
        .expect(200);
      await review(cancelled.id, solo, { rating: 5 }).expect(409);
    });

    it('lists the public reviews of a published service, newest first (pageSize ≤ 50)', async () => {
      const page = (await http.get(`/v1/services/${service.id}/reviews`).expect(200)).body as {
        items: ServiceReview[];
        page: number;
        pageSize: number;
        total: number;
        hasMore: boolean;
      };
      expect(page).toMatchObject({ page: 1, pageSize: 20, total: 3, hasMore: false });
      expect(page.items.map((r) => r.rating)).toEqual([3, 5, 4]);
      const stamps = page.items.map((r) => Date.parse(r.createdAt));
      expect([...stamps].sort((x, y) => y - x)).toEqual(stamps);
      for (const r of page.items) {
        expect(r.serviceId).toBe(service.id);
        expect(r).not.toHaveProperty('userId');
      }
      const first = (await http.get(`/v1/services/${service.id}/reviews?pageSize=1`).expect(200)).body;
      expect(first).toMatchObject({ pageSize: 1, total: 3, hasMore: true });
      expect(first.items[0].id).toBe(page.items[0]!.id);
      const third = (await http.get(`/v1/services/${service.id}/reviews?pageSize=1&page=3`).expect(200)).body;
      expect(third).toMatchObject({ hasMore: false });
      expect(third.items[0].id).toBe(page.items[2]!.id);
      await http.get(`/v1/services/${service.id}/reviews?pageSize=50`).expect(200);
      await http.get(`/v1/services/${service.id}/reviews?pageSize=51`).expect(400);
      await http.get(`/v1/services/${service.id}/reviews?page=0`).expect(400);
      await http.get('/v1/services/not-a-uuid/reviews').expect(400);
      expect((await http.get(`/v1/services/${UNKNOWN_ID}/reviews`).expect(404)).body.code).toBe('NOT_FOUND');

      // A published service without reviews has an empty list; unpublished ones have none (not even for the owner).
      const fresh = await publishService(partner);
      expect((await http.get(`/v1/services/${fresh.id}/reviews`).expect(200)).body).toMatchObject({
        items: [],
        total: 0,
      });
      await http
        .put(`/v1/vendor/services/${service.id}`)
        .set(...as(partner))
        .send({
          category: service.category,
          title: service.title,
          description: service.description,
          priceMinor: service.priceMinor,
          durationMinutes: service.durationMinutes,
          serviceArea: service.serviceArea,
          isPublished: false,
        })
        .expect(200);
      await http.get(`/v1/services/${service.id}/reviews`).expect(404);
      await http
        .get(`/v1/services/${service.id}/reviews`)
        .set(...as(partner))
        .expect(404);
      await http
        .put(`/v1/vendor/services/${service.id}`)
        .set(...as(partner))
        .send({
          category: service.category,
          title: service.title,
          description: service.description,
          priceMinor: service.priceMinor,
          durationMinutes: service.durationMinutes,
          serviceArea: service.serviceArea,
          isPublished: true,
        })
        .expect(200);
      // A suspended partner's services disappear from the marketplace, reviews included.
      await setStatus(partner.vendor.id, 'SUSPENDED');
      await http.get(`/v1/services/${service.id}/reviews`).expect(404);
      await setStatus(partner.vendor.id, 'APPROVED');
      await http.get(`/v1/services/${service.id}/reviews`).expect(200);
    });

    it("recomputes the partner's rating from published stations plus published services", async () => {
      const mixed = await registerPartner();
      await setStatus(mixed.vendor.id, 'APPROVED');
      const station = (
        await http
          .post('/v1/vendor/stations')
          .set(...as(mixed))
          .send(stationInput())
          .expect(201)
      ).body as Station;
      const svc = await publishService(mixed);
      const d = await fundedDriver('Ira Menon');
      await http
        .post(`/v1/stations/${station.id}/reviews`)
        .set(...as(d))
        .send({ rating: 5 })
        .expect(201);
      expect(await vendorRating(mixed)).toEqual({ average: 5, count: 1 });

      const b = await book(d, svc.id);
      await setBookingStatus(mixed, b.id, 'COMPLETED').expect(200);
      await http
        .post(`/v1/me/bookings/${b.id}/review`)
        .set(...as(d))
        .send({ rating: 2 })
        .expect(200);
      const combined = ratingFromServices([{ rating: { average: 5, count: 1 } }, { rating: { average: 2, count: 1 } }]);
      expect(combined).toEqual({ average: 3.5, count: 2 });
      expect(await vendorRating(mixed)).toEqual(combined);
      expect(((await http.get(`/v1/vendors/${mixed.vendor.id}`).expect(200)).body as Vendor).rating).toEqual(combined);

      // Unpublishing the service takes its ratings out; publishing brings them back.
      const body = {
        category: svc.category,
        title: svc.title,
        description: svc.description,
        priceMinor: svc.priceMinor,
        durationMinutes: svc.durationMinutes,
        serviceArea: svc.serviceArea,
      };
      await http
        .put(`/v1/vendor/services/${svc.id}`)
        .set(...as(mixed))
        .send({ ...body, isPublished: false })
        .expect(200);
      expect(await vendorRating(mixed)).toEqual({ average: 5, count: 1 });
      await http
        .put(`/v1/vendor/services/${svc.id}`)
        .set(...as(mixed))
        .send({ ...body, isPublished: true })
        .expect(200);
      expect(await vendorRating(mixed)).toEqual(combined);
    });

    it('anonymises the author of service reviews when the driver deletes the account', async () => {
      const d = await fundedDriver('Kabir Rao');
      const b = await book(d, service.id);
      await setBookingStatus(partner, b.id, 'COMPLETED').expect(200);
      const r = (
        await http
          .post(`/v1/me/bookings/${b.id}/review`)
          .set(...as(d))
          .send({ rating: 5 })
          .expect(200)
      ).body as ServiceBooking;
      expect(r.review?.authorName).toBe('Kabir R.');
      await http
        .delete('/v1/me')
        .set(...as(d))
        .expect(204);
      const list = (await http.get(`/v1/services/${service.id}/reviews?pageSize=50`).expect(200)).body
        .items as ServiceReview[];
      expect(list.find((x) => x.id === r.review!.id)).toMatchObject({ authorName: 'Deleted user', rating: 5 });
    });
  });

  describe('self-serve commission plan change', () => {
    let partner: VendorSession;
    const change = (s: AuthSession, plan: unknown) =>
      http
        .put('/v1/vendor/commission-plan')
        .set(...as(s))
        .send({ plan });
    const backdatePlanChange = (vendorId: string, days: number) =>
      pool.query(
        `UPDATE vendors SET commission_plan_changed_at = commission_plan_changed_at - make_interval(days => $2) WHERE id = $1`,
        [vendorId, days],
      );

    beforeAll(async () => {
      partner = await registerPartner('STARTER');
    });

    it('is for vendor admins only and validates the plan id', async () => {
      const driver = await registerDriver(http);
      expect((await change(driver, 'GROWTH').expect(403)).body.code).toBe('FORBIDDEN');
      await http.put('/v1/vendor/commission-plan').send({ plan: 'GROWTH' }).expect(401);
      for (const bad of ['PLATINUM', 'growth', 7, null]) {
        const res = await change(partner, bad).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
      }
      await http
        .put('/v1/vendor/commission-plan')
        .set(...as(partner))
        .send({})
        .expect(400);
    });

    it('answers 409 SAME_PLAN for the current plan', async () => {
      const res = await change(partner, 'STARTER').expect(409);
      expect(res.body).toMatchObject({ status: 409, code: 'CONFLICT', reason: 'SAME_PLAN' });
      expect(res.body).not.toHaveProperty('availableAt');
    });

    it('switches a PENDING partner, audits it and enforces the cooldown', async () => {
      const t0 = Date.now();
      const res = await change(partner, 'GROWTH').expect(200);
      const v = res.body as Vendor;
      expect(v).toMatchObject({ id: partner.vendor.id, commissionPlan: 'GROWTH', commissionRateOverridePct: null });
      const changedAt = Date.parse(v.commissionPlanChangedAt!);
      expect(changedAt).toBeGreaterThanOrEqual(t0 - 1000);
      expect(changedAt).toBeLessThanOrEqual(Date.now() + 1000);
      const me = (
        await http
          .get('/v1/vendor/me')
          .set(...as(partner))
          .expect(200)
      ).body as Vendor;
      expect(me).toMatchObject({ commissionPlan: 'GROWTH', commissionPlanChangedAt: v.commissionPlanChangedAt });

      const audit = await auditFor(partner.vendor.id);
      expect(audit.find((e) => e.action === 'vendor.plan_changed')?.metadata).toEqual({
        from: 'STARTER',
        to: 'GROWTH',
      });

      const blocked = await change(partner, 'ENTERPRISE').expect(409);
      expect(blocked.body).toMatchObject({
        code: 'CONFLICT',
        reason: 'COOLDOWN',
        availableAt: new Date(changedAt + PLAN_CHANGE_COOLDOWN_DAYS * DAY_MS).toISOString(),
      });
      expect(blocked.body.detail).toContain(`${PLAN_CHANGE_COOLDOWN_DAYS} days`);
      // Same plan is reported before the cooldown.
      expect((await change(partner, 'GROWTH').expect(409)).body.reason).toBe('SAME_PLAN');
    });

    it('applies the new plan to transactions written afterwards only', async () => {
      await setStatus(partner.vendor.id, 'APPROVED');
      const service = await publishService(partner, 1499_00);
      const driver = await fundedDriver();
      const earnings = async () =>
        (
          await http
            .get('/v1/vendor/earnings?days=7')
            .set(...as(partner))
            .expect(200)
        ).body as VendorEarnings;

      const underGrowth = await book(driver, service.id);
      const growthEntry = (await earnings()).recent.find((e) => e.referenceId === underGrowth.id)!;
      expect(growthEntry.commissionMinor).toBe(
        computeCommission(1499_00, DEFAULT_COMMISSION_PLANS.GROWTH).commissionMinor,
      );

      await backdatePlanChange(partner.vendor.id, PLAN_CHANGE_COOLDOWN_DAYS + 1);
      const switched = (await change(partner, 'ENTERPRISE').expect(200)).body as Vendor;
      expect(switched.commissionPlan).toBe('ENTERPRISE');
      expect(await earnings()).toMatchObject({ plan: { id: 'ENTERPRISE' }, effectiveRatePct: 5 });

      const underEnterprise = await book(driver, service.id);
      const e = await earnings();
      expect(e.recent.find((x) => x.referenceId === underEnterprise.id)?.commissionMinor).toBe(
        computeCommission(1499_00, DEFAULT_COMMISSION_PLANS.ENTERPRISE).commissionMinor,
      );
      expect(e.recent.find((x) => x.referenceId === underGrowth.id)).toEqual(growthEntry);

      // Public directory never shows commission terms.
      const pub = (await http.get(`/v1/vendors/${partner.vendor.id}`).expect(200)).body as Vendor;
      expect(pub).not.toHaveProperty('commissionPlan');
      expect(pub).not.toHaveProperty('commissionPlanChangedAt');
    });

    it('answers 409 NEGOTIATED_RATE while an admin-negotiated rate is set', async () => {
      await backdatePlanChange(partner.vendor.id, PLAN_CHANGE_COOLDOWN_DAYS + 1);
      await http
        .put(`/v1/admin/vendors/${partner.vendor.id}/commission`)
        .set(...a())
        .send({ plan: 'GROWTH', rateOverridePct: 4 })
        .expect(200);
      const res = await change(partner, 'STARTER').expect(409);
      expect(res.body).toMatchObject({ code: 'CONFLICT', reason: 'NEGOTIATED_RATE' });
      expect(res.body).not.toHaveProperty('availableAt');
      await http
        .put(`/v1/admin/vendors/${partner.vendor.id}/commission`)
        .set(...a())
        .send({ plan: 'GROWTH', rateOverridePct: null })
        .expect(200);
      expect((await change(partner, 'STARTER').expect(200)).body.commissionPlan).toBe('STARTER');
    });

    it('refuses REJECTED and SUSPENDED partners (403 FORBIDDEN)', async () => {
      const rejected = await registerPartner();
      await setStatus(rejected.vendor.id, 'REJECTED');
      expect((await change(rejected, 'GROWTH').expect(403)).body.code).toBe('FORBIDDEN');
      const suspended = await registerPartner();
      await setStatus(suspended.vendor.id, 'APPROVED');
      await setStatus(suspended.vendor.id, 'SUSPENDED');
      expect((await change(suspended, 'GROWTH').expect(403)).body.code).toBe('FORBIDDEN');
      const me = (
        await http
          .get('/v1/vendor/me')
          .set(...as(suspended))
          .expect(200)
      ).body as Vendor;
      expect(me.commissionPlan).toBe('STARTER');
      expect(me).not.toHaveProperty('commissionPlanChangedAt');
    });
  });

  describe('payout account', () => {
    let partner: VendorSession;
    const ACCOUNT = '50100123454321';
    const UPI = 'priya.k@okhdfc';
    const put = (s: AuthSession, body: unknown) =>
      http
        .put('/v1/vendor/payout-account')
        .set(...as(s))
        .send(body as object);
    const storedRows = async (vendorId: string) =>
      (
        await pool.query<{ row: string; provider_reference: string | null }>(
          'SELECT row_to_json(a)::text AS row, provider_reference FROM vendor_payout_accounts a WHERE vendor_id = $1',
          [vendorId],
        )
      ).rows;

    beforeAll(async () => {
      partner = await registerPartner();
    });

    it('answers 200 with JSON null before one is set up; vendor admins only', async () => {
      await http
        .get('/v1/vendor/payout-account')
        .set(...as(partner))
        .expect(200)
        .expect('Content-Type', /json/)
        .expect('null');
      const driver = await registerDriver(http);
      await http
        .get('/v1/vendor/payout-account')
        .set(...as(driver))
        .expect(403);
      await put(driver, { method: 'UPI', accountHolderName: 'Priya K', upiId: UPI }).expect(403);
      await http.get('/v1/vendor/payout-account').expect(401);
    });

    it('validates with the shared rules and names the field (400)', async () => {
      const bank = {
        method: 'BANK_ACCOUNT',
        accountHolderName: 'Test Charge Pvt Ltd',
        accountNumber: ACCOUNT,
        ifsc: 'HDFC0001234',
      };
      const cases: [Record<string, unknown>, string][] = [
        [{ ...bank, method: 'CHEQUE' }, 'method'],
        [{ ...bank, method: undefined }, 'method'],
        [{ ...bank, accountHolderName: '   ' }, 'accountHolderName'],
        [{ ...bank, accountHolderName: 'X' }, 'accountHolderName'],
        [{ ...bank, accountHolderName: 'X'.repeat(101) }, 'accountHolderName'],
        [{ ...bank, accountNumber: undefined }, 'accountNumber'],
        [{ ...bank, accountNumber: '12345678' }, 'accountNumber'],
        [{ ...bank, accountNumber: '1234-5678-9012' }, 'accountNumber'],
        [{ ...bank, ifsc: undefined }, 'ifsc'],
        [{ ...bank, ifsc: 'HDFC1234567' }, 'ifsc'],
        [{ method: 'UPI', accountHolderName: 'Priya K' }, 'upiId'],
        [{ method: 'UPI', accountHolderName: 'Priya K', upiId: 'priya.k' }, 'upiId'],
        [{ ...bank, accountNumber: 50100123454321 }, 'accountNumber'],
        [{ ...bank, nickname: 'main' }, 'nickname'],
      ];
      for (const [body, field] of cases) {
        const res = await put(partner, body).expect(400);
        expect(res.body.code).toBe('VALIDATION_FAILED');
        expect(res.body.errors?.[0]?.field).toBe(field);
        expect(JSON.stringify(res.body)).not.toContain(ACCOUNT);
      }
      expect(await storedRows(partner.vendor.id)).toHaveLength(0);
    });

    it('stores a bank account as last 4 + IFSC + bank name only (VERIFIED, audited without the number)', async () => {
      const input: PayoutAccountInput = {
        method: 'BANK_ACCOUNT',
        accountHolderName: '  Test Charge Pvt Ltd ',
        accountNumber: '5010 0123 4543 21',
        ifsc: ' hdfc0001234',
      };
      const t0 = Date.now();
      const res = await put(partner, input).expect(200);
      expect(res.body).toEqual({
        vendorId: partner.vendor.id,
        method: 'BANK_ACCOUNT',
        accountHolderName: 'Test Charge Pvt Ltd',
        bankAccountLast4: '4321',
        ifsc: 'HDFC0001234',
        bankName: 'HDFC Bank',
        status: 'VERIFIED',
        updatedAt: expect.any(String),
      });
      expect(Date.parse((res.body as PayoutAccount).updatedAt)).toBeGreaterThanOrEqual(t0 - 1000);
      expect(
        (
          await http
            .get('/v1/vendor/payout-account')
            .set(...as(partner))
            .expect(200)
        ).body,
      ).toEqual(res.body);

      const rows = await storedRows(partner.vendor.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.row).not.toContain(ACCOUNT);
      expect(rows[0]!.row).not.toContain('50100123');
      expect(rows[0]!.provider_reference).toMatch(/^SIMULATED-FA-[0-9A-F]{12}$/);

      const audit = await auditFor(partner.vendor.id);
      expect(audit.find((e) => e.action === 'vendor.payout_account_updated')?.metadata).toEqual({
        method: 'BANK_ACCOUNT',
        last4: '4321',
      });
      expect(JSON.stringify(audit)).not.toContain(ACCOUNT);
    });

    it('replaces it with a masked UPI id (one account per vendor)', async () => {
      const previousRef = (await storedRows(partner.vendor.id))[0]?.provider_reference;
      expect(previousRef).toMatch(/^SIMULATED-FA-/);
      const res = await put(partner, { method: 'UPI', accountHolderName: 'Priya K', upiId: ` ${UPI} ` }).expect(200);
      expect(res.body).toEqual({
        vendorId: partner.vendor.id,
        method: 'UPI',
        accountHolderName: 'Priya K',
        upiIdMasked: 'pr****@okhdfc',
        status: 'VERIFIED',
        updatedAt: expect.any(String),
      });
      const rows = await storedRows(partner.vendor.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.row).not.toContain(UPI);
      expect(rows[0]!.row).not.toContain('4321');
      expect(rows[0]!.provider_reference).not.toBe(previousRef);
      const audit = await auditFor(partner.vendor.id);
      expect(audit[0]).toMatchObject({ action: 'vendor.payout_account_updated', metadata: { method: 'UPI' } });
      expect(JSON.stringify(audit)).not.toContain(UPI);

      // Earnings and payouts keep working unchanged.
      await http
        .get('/v1/vendor/payouts')
        .set(...as(partner))
        .expect(200);
      await http
        .get('/v1/vendor/earnings')
        .set(...as(partner))
        .expect(200);
    });
  });

  describe('seeded demo data', () => {
    const dataset = createSeedDataset({ seed: 42 }) as ReturnType<typeof createSeedDataset> & {
      payoutAccounts?: PayoutAccount[];
      serviceReviews?: ServiceReview[];
    };

    it('serves seeded service reviews and payout accounts (when the dataset has them)', async () => {
      const reviews = dataset.serviceReviews ?? [];
      const reviewed = reviews.find((r) => dataset.services.some((s) => s.id === r.serviceId && s.isPublished));
      if (reviewed) {
        const res = await http.get(`/v1/services/${reviewed.serviceId}/reviews?pageSize=50`).expect(200);
        expect((res.body.items as ServiceReview[]).map((r) => r.id)).toContain(reviewed.id);
      }
      const partner = await login(http, 'service.partner@echargex.demo');
      const vendorId = (
        (
          await http
            .get('/v1/vendor/me')
            .set(...as(partner))
            .expect(200)
        ).body as Vendor
      ).id;
      const seeded = (dataset.payoutAccounts ?? []).find((x) => x.vendorId === vendorId);
      const res = await http
        .get('/v1/vendor/payout-account')
        .set(...as(partner))
        .expect(200);
      if (seeded) expect(res.body).toMatchObject({ vendorId, method: seeded.method, status: seeded.status });
      else expect(res.body).toBeNull();
    });
  });
});
