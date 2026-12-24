import { type AuthSession, type Paginated, type Review, type StationSearchResult, type User } from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { BLR, bearer, bootstrap, type Http, login, registerDriver } from './utils';

describe('Driver journey (e2e)', () => {
  let app: INestApplication;
  let http: Http;
  let session: AuthSession;
  let station: StationSearchResult;

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
  });
  afterAll(async () => app.close());

  describe('registration & login', () => {
    it('registers a driver and returns an AuthSession', async () => {
      session = await registerDriver(http, { name: 'Neha Rao', phone: '+91 98450 00000' });
      expect(session.user).toMatchObject({ name: 'Neha Rao', role: 'DRIVER', vehicles: [] });
      expect(session.user.vendorId).toBeUndefined();
      expect(session.tokens).toEqual({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: 900,
      });
    });

    it('rejects weak passwords and unknown fields with dot-path field errors', async () => {
      const res = await http
        .post('/v1/auth/register')
        .send({ name: 'X Y', email: 'weak@example.com', password: 'password', role: 'PLATFORM_ADMIN' })
        .expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED', status: 400, title: 'Validation failed' });
      const fields = (res.body.errors as { field: string }[]).map((e) => e.field);
      expect(fields).toEqual(expect.arrayContaining(['password', 'role']));
    });

    it('rejects duplicate e-mails (case-insensitive) with CONFLICT', async () => {
      const res = await http
        .post('/v1/auth/register')
        .send({ name: 'Dup', email: session.user.email.toUpperCase(), password: 'Secret123' })
        .expect(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('logs in and returns the current user', async () => {
      const s = await login(http, session.user.email, 'Secret123');
      const me = await http
        .get('/v1/auth/me')
        .set(...bearer(s.tokens.accessToken))
        .expect(200);
      expect((me.body as User).id).toBe(session.user.id);
    });

    it('rejects bad credentials without revealing whether the account exists', async () => {
      const a = await http
        .post('/v1/auth/login')
        .send({ email: session.user.email, password: 'Wrong1234' })
        .expect(401);
      const b = await http
        .post('/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'Wrong1234' })
        .expect(401);
      expect(a.body.detail).toBe(b.body.detail);
      expect(a.body.code).toBe('UNAUTHENTICATED');
    });

    it('requires authentication for /me routes', async () => {
      const res = await http.get('/v1/me/favorites').expect(401);
      expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED', type: expect.stringContaining('unauthenticated') });
      await http.get('/v1/me/favorites').set('Authorization', 'Bearer not-a-jwt').expect(401);
    });

    it('enforces RBAC: drivers cannot reach vendor or admin endpoints', async () => {
      expect(
        (
          await http
            .get('/v1/vendor/me')
            .set(...bearer(session.tokens.accessToken))
            .expect(403)
        ).body.code,
      ).toBe('FORBIDDEN');
      expect(
        (
          await http
            .get('/v1/admin/stats')
            .set(...bearer(session.tokens.accessToken))
            .expect(403)
        ).body.code,
      ).toBe('FORBIDDEN');
    });
  });

  describe('discovery near Bengaluru (seeded data)', () => {
    it('searches stations near the city centre, sorted by distance', async () => {
      const res = await http
        .get('/v1/stations/search')
        .query({ ...BLR, radiusKm: 25, pageSize: 20 })
        .expect(200);
      const body = res.body as Paginated<StationSearchResult>;
      expect(body.total).toBeGreaterThan(10);
      expect(body.items).toHaveLength(20);
      expect(body.hasMore).toBe(true);
      const distances = body.items.map((s) => s.distanceKm);
      expect([...distances].sort((a, b) => a - b)).toEqual(distances);
      expect(Math.max(...distances)).toBeLessThanOrEqual(25);
      for (const s of body.items) {
        expect(s.isPublished).toBe(true);
        expect(s.availability.total).toBe(s.connectors.length);
        expect(s.maxPowerKw).toBe(Math.max(...s.connectors.map((c) => c.maxPowerKw)));
        expect(typeof s.isOpenNow).toBe('boolean');
      }
      station = body.items[0]!;
    });

    it('paginates without overlaps', async () => {
      const p1 = (
        await http
          .get('/v1/stations/search')
          .query({ ...BLR, pageSize: 5, page: 1 })
          .expect(200)
      ).body as Paginated<StationSearchResult>;
      const p2 = (
        await http
          .get('/v1/stations/search')
          .query({ ...BLR, pageSize: 5, page: 2 })
          .expect(200)
      ).body as Paginated<StationSearchResult>;
      expect(p2.page).toBe(2);
      const ids = new Set(p1.items.map((s) => s.id));
      expect(p2.items.some((s) => ids.has(s.id))).toBe(false);
      expect(p1.total).toBe(p2.total);
    });

    it('returns station details with distance from the given point', async () => {
      const res = await http.get(`/v1/stations/${station.id}`).query(BLR).expect(200);
      expect(res.body).toMatchObject({
        id: station.id,
        name: station.name,
        distanceKm: station.distanceKm,
        vendorName: station.vendorName,
      });
      const noPoint = await http.get(`/v1/stations/${station.id}`).expect(200);
      expect(noPoint.body.distanceKm).toBe(0);
    });

    it('returns 404 for unknown stations and 400 for malformed ids', async () => {
      expect((await http.get('/v1/stations/00000000-0000-4000-8000-000000000000').expect(404)).body.code).toBe(
        'NOT_FOUND',
      );
      expect((await http.get('/v1/stations/not-a-uuid').expect(400)).body.code).toBe('VALIDATION_FAILED');
    });

    it('lists approved vendors publicly', async () => {
      const res = await http.get('/v1/vendors').expect(200);
      expect(res.body.length).toBeGreaterThan(5);
      expect((res.body as { status: string }[]).every((v) => v.status === 'APPROVED')).toBe(true);
    });
  });

  describe('reviews, favourites, vehicles, issues', () => {
    it('creates then updates a single review per user and station, recomputing ratings', async () => {
      const before = (await http.get(`/v1/stations/${station.id}`).expect(200)).body as StationSearchResult;
      const first = (
        await http
          .post(`/v1/stations/${station.id}/reviews`)
          .set(...bearer(session.tokens.accessToken))
          .send({ rating: 5, comment: 'Fast and clean', connectorType: 'CCS2', chargedSuccessfully: true })
          .expect(201)
      ).body as Review;
      expect(first).toMatchObject({ stationId: station.id, userId: session.user.id, userName: 'Neha Rao', rating: 5 });

      const second = (
        await http
          .post(`/v1/stations/${station.id}/reviews`)
          .set(...bearer(session.tokens.accessToken))
          .send({ rating: 3, comment: 'Second visit was slower' })
          .expect(201)
      ).body as Review;
      expect(second.id).toBe(first.id);
      expect(second.rating).toBe(3);

      const after = (await http.get(`/v1/stations/${station.id}`).expect(200)).body as StationSearchResult;
      expect(after.rating.count).toBe(before.rating.count + 1);

      const page = (await http.get(`/v1/stations/${station.id}/reviews`).query({ page: 1 }).expect(200))
        .body as Paginated<Review>;
      expect(page.items[0]!.id).toBe(first.id);
      expect(page.total).toBe(after.rating.count);
    });

    it('validates reviews', async () => {
      const res = await http
        .post(`/v1/stations/${station.id}/reviews`)
        .set(...bearer(session.tokens.accessToken))
        .send({ rating: 6 })
        .expect(400);
      expect(res.body.errors[0].field).toBe('rating');
      await http.post(`/v1/stations/${station.id}/reviews`).send({ rating: 4 }).expect(401);
    });

    it('manages favourites idempotently', async () => {
      const auth = bearer(session.tokens.accessToken);
      await http
        .put(`/v1/me/favorites/${station.id}`)
        .set(...auth)
        .expect(204);
      await http
        .put(`/v1/me/favorites/${station.id}`)
        .set(...auth)
        .expect(204);
      expect(
        (
          await http
            .get('/v1/me/favorites')
            .set(...auth)
            .expect(200)
        ).body,
      ).toEqual([station.id]);
      const hydrated = (
        await http
          .get('/v1/me/favorites/stations')
          .query(BLR)
          .set(...auth)
          .expect(200)
      ).body as StationSearchResult[];
      expect(hydrated).toHaveLength(1);
      expect(hydrated[0]!.distanceKm).toBe(station.distanceKm);
      await http
        .delete(`/v1/me/favorites/${station.id}`)
        .set(...auth)
        .expect(204);
      expect(
        (
          await http
            .get('/v1/me/favorites')
            .set(...auth)
            .expect(200)
        ).body,
      ).toEqual([]);
      await http
        .put('/v1/me/favorites/00000000-0000-4000-8000-000000000000')
        .set(...auth)
        .expect(404);
    });

    it('keeps exactly one primary vehicle', async () => {
      const auth = bearer(session.tokens.accessToken);
      const v1 = (
        await http
          .post('/v1/me/vehicles')
          .set(...auth)
          .send({ make: 'Tata', model: 'Nexon EV', connectorTypes: ['CCS2'], isPrimary: false })
          .expect(201)
      ).body;
      expect(v1.isPrimary).toBe(true); // first vehicle is always primary
      const v2 = (
        await http
          .post('/v1/me/vehicles')
          .set(...auth)
          .send({ make: 'MG', model: 'ZS EV', batteryKwh: 50.3, connectorTypes: ['CCS2', 'TYPE2'], isPrimary: false })
          .expect(201)
      ).body;
      expect(v2.isPrimary).toBe(false);
      const patched = (
        await http
          .patch(`/v1/me/vehicles/${v2.id}`)
          .set(...auth)
          .send({ isPrimary: true, nickname: 'Weekend' })
          .expect(200)
      ).body;
      expect(patched).toMatchObject({ isPrimary: true, nickname: 'Weekend' });
      const me = (
        await http
          .get('/v1/auth/me')
          .set(...auth)
          .expect(200)
      ).body as User;
      expect(me.vehicles.filter((v) => v.isPrimary).map((v) => v.id)).toEqual([v2.id]);
      await http
        .delete(`/v1/me/vehicles/${v2.id}`)
        .set(...auth)
        .expect(204);
      const after = (
        await http
          .get('/v1/auth/me')
          .set(...auth)
          .expect(200)
      ).body as User;
      expect(after.vehicles).toEqual([expect.objectContaining({ id: v1.id, isPrimary: true })]);
    });

    it('reports an issue on a connector', async () => {
      const res = await http
        .post(`/v1/stations/${station.id}/issues`)
        .set(...bearer(session.tokens.accessToken))
        .send({ category: 'CONNECTOR_BROKEN', connectorId: station.connectors[0]!.id, description: 'Cable damaged' })
        .expect(201);
      expect(res.body).toMatchObject({
        stationId: station.id,
        category: 'CONNECTOR_BROKEN',
        status: 'OPEN',
        userId: session.user.id,
      });
      await http
        .post(`/v1/stations/${station.id}/issues`)
        .set(...bearer(session.tokens.accessToken))
        .send({ category: 'OTHER', connectorId: '00000000-0000-4000-8000-000000000000' })
        .expect(400);
    });

    it('updates the profile', async () => {
      const res = await http
        .patch('/v1/me')
        .set(...bearer(session.tokens.accessToken))
        .send({ name: 'Neha R.' })
        .expect(200);
      expect(res.body.name).toBe('Neha R.');
    });
  });

  describe('session lifecycle', () => {
    it('rotates refresh tokens and detects reuse (revoking the whole family)', async () => {
      const s = await login(http, session.user.email, 'Secret123');
      const r1 = (await http.post('/v1/auth/refresh').send({ refreshToken: s.tokens.refreshToken }).expect(200)).body;
      expect(r1.refreshToken).not.toBe(s.tokens.refreshToken);
      await http
        .get('/v1/auth/me')
        .set(...bearer(r1.accessToken))
        .expect(200);
      // Replaying the rotated token → reuse detected → family revoked, including r1.
      await http.post('/v1/auth/refresh').send({ refreshToken: s.tokens.refreshToken }).expect(401);
      await http.post('/v1/auth/refresh').send({ refreshToken: r1.refreshToken }).expect(401);
    });

    it('logout revokes the refresh token', async () => {
      const s = await login(http, session.user.email, 'Secret123');
      await http
        .post('/v1/auth/logout')
        .set(...bearer(s.tokens.accessToken))
        .send({ refreshToken: s.tokens.refreshToken })
        .expect(204);
      await http.post('/v1/auth/refresh').send({ refreshToken: s.tokens.refreshToken }).expect(401);
      await http.post('/v1/auth/logout').send({}).expect(204);
    });

    it('password reset request always returns 204', async () => {
      await http.post('/v1/auth/password-reset/request').send({ email: session.user.email }).expect(204);
      await http.post('/v1/auth/password-reset/request').send({ email: 'unknown@example.com' }).expect(204);
      await http
        .post('/v1/auth/password-reset/confirm')
        .send({ token: 'x'.repeat(43), newPassword: 'NewPass123' })
        .expect(400);
    });

    it('deletes (anonymises) the account and blocks further logins', async () => {
      const s = await registerDriver(http);
      await http
        .delete('/v1/me')
        .set(...bearer(s.tokens.accessToken))
        .expect(204);
      await http.post('/v1/auth/login').send({ email: s.user.email, password: 'Secret123' }).expect(401);
      await http.post('/v1/auth/refresh').send({ refreshToken: s.tokens.refreshToken }).expect(401);
    });
  });
});
