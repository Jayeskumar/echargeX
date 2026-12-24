import {
  type AuthSession,
  type CreatedApiKey,
  type Station,
  type StationSearchResult,
  type Vendor,
} from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { bearer, bootstrap, type Http, login, registerDriver, stationInput, vendorRegistration } from './utils';

describe('Vendor journey (e2e)', () => {
  let app: INestApplication;
  let http: Http;
  let vendorSession: AuthSession & { vendor: Vendor };
  let admin: AuthSession;
  let driver: AuthSession;
  let station: Station;
  let key: CreatedApiKey;
  const v = () => bearer(vendorSession.tokens.accessToken);
  const a = () => bearer(admin.tokens.accessToken);

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
    admin = await login(http, 'admin@echargex.demo');
    driver = await registerDriver(http);
  });
  afterAll(async () => app.close());

  it('registers a vendor as PENDING with its first admin', async () => {
    const res = await http
      .post('/v1/auth/register-vendor')
      .send(vendorRegistration({ name: 'Zapline Charge' }))
      .expect(201);
    vendorSession = res.body;
    expect(vendorSession.vendor).toMatchObject({
      name: 'Zapline Charge',
      status: 'PENDING',
      stationCount: 0,
      ocpiPartyId: expect.stringMatching(/^IN\*[A-Z0-9]{3}$/),
    });
    expect(vendorSession.user).toMatchObject({ role: 'VENDOR_ADMIN', vendorId: vendorSession.vendor.id });
  });

  it('validates vendor registration with nested dot paths', async () => {
    const body = vendorRegistration();
    const res = await http
      .post('/v1/auth/register-vendor')
      .send({
        ...body,
        company: { ...body.company, taxId: 'bad id!', address: { ...body.company.address, country: 'XX' } },
      })
      .expect(400);
    const fields = (res.body.errors as { field: string }[]).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['company.taxId', 'company.address.country']));
    const terms = await http
      .post('/v1/auth/register-vendor')
      .send({ ...vendorRegistration(), acceptedTermsVersion: '1999-01-01' })
      .expect(400);
    expect(terms.body.errors[0].field).toBe('acceptedTermsVersion');
  });

  it('lets a PENDING vendor read its profile and keep unpublished drafts only', async () => {
    expect(
      (
        await http
          .get('/v1/vendor/me')
          .set(...v())
          .expect(200)
      ).body.status,
    ).toBe('PENDING');
    const published = await http
      .post('/v1/vendor/stations')
      .set(...v())
      .send(stationInput({ isPublished: true }))
      .expect(403);
    expect(published.body.code).toBe('VENDOR_NOT_APPROVED');
    const draft = await http
      .post('/v1/vendor/stations')
      .set(...v())
      .send(stationInput({ isPublished: false }))
      .expect(201);
    expect(draft.body.isPublished).toBe(false);
    expect(
      (
        await http
          .post('/v1/vendor/api-keys')
          .set(...v())
          .send({ label: 'CPMS', scopes: ['status:write'] })
          .expect(403)
      ).body.code,
    ).toBe('VENDOR_NOT_APPROVED');
    await http.get(`/v1/vendors/${vendorSession.vendor.id}`).expect(404);
    await http
      .delete(`/v1/vendor/stations/${draft.body.id}`)
      .set(...v())
      .expect(204);
  });

  it('lets the platform admin approve the vendor (audited)', async () => {
    const queue = (
      await http
        .get('/v1/admin/vendors')
        .query({ status: 'PENDING' })
        .set(...a())
        .expect(200)
    ).body as Vendor[];
    expect(queue.map((x) => x.id)).toContain(vendorSession.vendor.id);
    const res = await http
      .patch(`/v1/admin/vendors/${vendorSession.vendor.id}/status`)
      .set(...a())
      .send({ status: 'APPROVED' })
      .expect(200);
    expect(res.body.status).toBe('APPROVED');
    await http.get(`/v1/vendors/${vendorSession.vendor.id}`).expect(200);
    await http
      .patch(`/v1/admin/vendors/${vendorSession.vendor.id}/status`)
      .set(...v())
      .send({ status: 'APPROVED' })
      .expect(403);
  });

  it('creates a published station with generated OCPI EVSE ids', async () => {
    const res = await http
      .post('/v1/vendor/stations')
      .set(...v())
      .send(stationInput({ name: 'Zapline Residency Road' }))
      .expect(201);
    station = res.body;
    expect(station).toMatchObject({
      vendorId: vendorSession.vendor.id,
      vendorName: 'Zapline Charge',
      isPublished: true,
      rating: { average: 0, count: 0 },
    });
    const prefix = vendorSession.vendor.ocpiPartyId!;
    expect(station.connectors.map((c) => c.evseId)).toEqual([
      expect.stringMatching(new RegExp(`^${prefix.replace('*', '\\*')}\\*E[0-9A-F]{8}\\*1$`)),
      expect.stringContaining('*2'),
    ]);
    expect(station.connectors.map((c) => c.status)).toEqual(['OCCUPIED', 'AVAILABLE']);
  });

  it('validates station input with indexed dot paths', async () => {
    const bad = stationInput();
    bad.connectors[0] = { ...bad.connectors[0]!, maxPowerKw: 0 };
    const res = await http
      .post('/v1/vendor/stations')
      .set(...v())
      .send({ ...bad, openingHours: { twentyFourSeven: false } })
      .expect(400);
    const fields = (res.body.errors as { field: string }[]).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['connectors.0.maxPowerKw', 'openingHours.periods']));
    const [c] = station.connectors;
    const taken = {
      evseId: c!.evseId,
      type: c!.type,
      powerType: c!.powerType,
      maxPowerKw: c!.maxPowerKw,
      tariff: c!.tariff,
    };
    const dup = await http
      .post('/v1/vendor/stations')
      .set(...v())
      .send(stationInput({ connectors: [taken] }))
      .expect(409);
    expect(dup.body.code).toBe('CONFLICT');
  });

  it('makes the station discoverable in driver search', async () => {
    const res = await http
      .get('/v1/stations/search')
      .query({ ...station.location, radiusKm: 1, text: 'Zapline' })
      .expect(200);
    const found = (res.body.items as StationSearchResult[]).find((s) => s.id === station.id);
    expect(found).toBeDefined();
    expect(found!.availability).toEqual({ available: 1, occupied: 1, outOfService: 0, total: 2, status: 'AVAILABLE' });
    expect(found!.minPricePerKwh).toBe(12);
    expect(found!.currency).toBe('INR');
  });

  it('issues API keys whose secret is shown exactly once', async () => {
    const res = await http
      .post('/v1/vendor/api-keys')
      .set(...v())
      .send({ label: 'CPMS production', scopes: ['status:write', 'stations:read'] })
      .expect(201);
    key = res.body;
    expect(key.secret).toMatch(/^ecx_live_[A-Za-z0-9]{40}$/);
    expect(key.prefix).toBe(key.secret.slice(0, 13));
    const list = (
      await http
        .get('/v1/vendor/api-keys')
        .set(...v())
        .expect(200)
    ).body;
    expect(list).toHaveLength(1);
    expect(list[0].secret).toBeUndefined();
  });

  it('accepts real-time connector status via X-API-Key (OCPI-style push)', async () => {
    const evse = station.connectors[0]!.evseId;
    const res = await http
      .put(`/v1/integrations/connectors/${encodeURIComponent(evse)}/status`)
      .set('X-API-Key', key.secret)
      .send({ status: 'AVAILABLE' })
      .expect(200);
    expect(res.body).toMatchObject({ evseId: evse, status: 'AVAILABLE' });
    const raw = await http
      .put(`/v1/integrations/connectors/${evse}/status`)
      .set('X-API-Key', key.secret)
      .send({ status: 'AVAILABLE' })
      .expect(200);
    expect(raw.body.id).toBe(station.connectors[0]!.id);

    const details = (await http.get(`/v1/stations/${station.id}`).expect(200)).body as StationSearchResult;
    expect(details.availability).toMatchObject({ available: 2, occupied: 0, status: 'AVAILABLE' });

    // Out-of-order (stale) update is acknowledged but ignored.
    const stale = await http
      .put(`/v1/integrations/connectors/${encodeURIComponent(evse)}/status`)
      .set('X-API-Key', key.secret)
      .send({ status: 'OUT_OF_SERVICE', observedAt: '2020-01-01T00:00:00Z' })
      .expect(200);
    expect(stale.body.status).toBe('AVAILABLE');

    const batch = await http
      .put('/v1/integrations/connectors/status')
      .set('X-API-Key', key.secret)
      .send({
        updates: [
          { evseId: evse, status: 'OCCUPIED' },
          { evseId: 'IN*NOPE*E1*1', status: 'AVAILABLE' },
        ],
      })
      .expect(200);
    expect(batch.body).toEqual({ updated: 1, ignored: 0, notFound: ['IN*NOPE*E1*1'] });

    // `timestamp` is accepted as a deprecated alias of `observedAt`.
    const staleBatch = await http
      .put('/v1/integrations/connectors/status')
      .set('X-API-Key', key.secret)
      .send({ updates: [{ evseId: evse, status: 'AVAILABLE', timestamp: '2020-01-01T00:00:00Z' }] })
      .expect(200);
    expect(staleBatch.body).toEqual({ updated: 0, ignored: 1, notFound: [] });
  });

  it('authenticates and scopes integration calls', async () => {
    const evse = encodeURIComponent(station.connectors[0]!.evseId);
    expect(
      (await http.put(`/v1/integrations/connectors/${evse}/status`).send({ status: 'AVAILABLE' }).expect(401)).body
        .code,
    ).toBe('UNAUTHENTICATED');
    await http
      .put(`/v1/integrations/connectors/${evse}/status`)
      .set('X-API-Key', 'ecx_live_wrong')
      .send({ status: 'AVAILABLE' })
      .expect(401);
    await http.get('/v1/integrations/stations').set('X-API-Key', key.secret).expect(200);
    const forbidden = await http
      .put(`/v1/integrations/stations/${station.id}`)
      .set('X-API-Key', key.secret)
      .send(stationInput())
      .expect(403);
    expect(forbidden.body.code).toBe('FORBIDDEN');
    // A seeded EVSE of another vendor is invisible to this key.
    await http
      .put('/v1/integrations/connectors/IN*VLT*E1001*1/status')
      .set('X-API-Key', key.secret)
      .send({ status: 'AVAILABLE' })
      .expect(404);
  });

  it('PUT replaces a station but never overwrites live status of existing connectors', async () => {
    const [c1] = station.connectors;
    const body = stationInput({
      name: 'Zapline Residency Road (renamed)',
      connectors: [
        {
          id: c1!.id,
          type: 'CCS2',
          powerType: 'DC',
          maxPowerKw: 120,
          tariff: { currency: 'INR', pricePerKwh: 19 },
          status: 'OUT_OF_SERVICE',
        },
        { type: 'CHADEMO', powerType: 'DC', maxPowerKw: 50, tariff: { currency: 'INR', pricePerKwh: 21 } },
      ],
    });
    const res = await http
      .put(`/v1/vendor/stations/${station.id}`)
      .set(...v())
      .send(body)
      .expect(200);
    const updated = res.body as Station;
    expect(updated.name).toBe('Zapline Residency Road (renamed)');
    expect(updated.connectors).toHaveLength(2);
    expect(updated.connectors[0]).toMatchObject({
      id: c1!.id,
      evseId: c1!.evseId,
      maxPowerKw: 120,
      status: 'OCCUPIED',
    });
    expect(updated.connectors[1]).toMatchObject({ type: 'CHADEMO', status: 'AVAILABLE' });
    station = updated;

    const patched = await http
      .patch(`/v1/vendor/stations/${station.id}/connectors/${station.connectors[1]!.id}/status`)
      .set(...v())
      .send({ status: 'RESERVED' })
      .expect(200);
    expect(patched.body.status).toBe('RESERVED');
  });

  it('handles issues and reviews from drivers', async () => {
    const d = bearer(driver.tokens.accessToken);
    const issue = (
      await http
        .post(`/v1/stations/${station.id}/issues`)
        .set(...d)
        .send({ category: 'WRONG_PRICE' })
        .expect(201)
    ).body;
    const issues = (
      await http
        .get('/v1/vendor/issues')
        .set(...v())
        .expect(200)
    ).body;
    expect(issues.map((i: { id: string }) => i.id)).toContain(issue.id);
    expect(
      (
        await http
          .patch(`/v1/vendor/issues/${issue.id}`)
          .set(...v())
          .send({ status: 'RESOLVED' })
          .expect(200)
      ).body.status,
    ).toBe('RESOLVED');

    const review = (
      await http
        .post(`/v1/stations/${station.id}/reviews`)
        .set(...d)
        .send({ rating: 4, comment: 'Good' })
        .expect(201)
    ).body;
    const reply = await http
      .post(`/v1/vendor/reviews/${review.id}/reply`)
      .set(...v())
      .send({ message: 'Thank you!' })
      .expect(201);
    expect(reply.body.vendorReply).toEqual({ message: 'Thank you!', createdAt: expect.any(String) });
    expect(
      (
        await http
          .get('/v1/vendor/reviews')
          .set(...v())
          .expect(200)
      ).body[0].id,
    ).toBe(review.id);
    const own = await http
      .post(`/v1/stations/${station.id}/reviews`)
      .set(...v())
      .send({ rating: 5 })
      .expect(403);
    expect(own.body.code).toBe('FORBIDDEN');
    const vendor = (
      await http
        .get('/v1/vendor/me')
        .set(...v())
        .expect(200)
    ).body as Vendor;
    expect(vendor.rating).toEqual({ average: 4, count: 1 });
  });

  it('computes the dashboard live', async () => {
    const res = await http
      .get('/v1/vendor/dashboard')
      .set(...v())
      .expect(200);
    expect(res.body).toMatchObject({
      vendorId: vendorSession.vendor.id,
      totals: { stations: 1, publishedStations: 1, connectors: 2, available: 0, occupied: 2, outOfService: 0 },
      rating: { average: 4, count: 1 },
      openIssues: 0,
      currency: 'INR',
    });
    expect(res.body.sessionsLast7Days).toHaveLength(7);
    expect(res.body.utilizationPct).toBeGreaterThanOrEqual(0);
  });

  it('suspension hides stations from drivers, disables API keys and makes the portal read-only', async () => {
    await http
      .patch(`/v1/admin/vendors/${vendorSession.vendor.id}/status`)
      .set(...a())
      .send({ status: 'SUSPENDED', reason: 'KYC review' })
      .expect(200);
    await http.get(`/v1/stations/${station.id}`).expect(404);
    const search = await http
      .get('/v1/stations/search')
      .query({ ...station.location, radiusKm: 1 })
      .expect(200);
    expect((search.body.items as Station[]).some((s) => s.id === station.id)).toBe(false);
    const evse = encodeURIComponent(station.connectors[0]!.evseId);
    expect(
      (
        await http
          .put(`/v1/integrations/connectors/${evse}/status`)
          .set('X-API-Key', key.secret)
          .send({ status: 'AVAILABLE' })
          .expect(403)
      ).body.code,
    ).toBe('VENDOR_NOT_APPROVED');
    expect(
      (
        await http
          .get('/v1/vendor/me')
          .set(...v())
          .expect(200)
      ).body,
    ).toMatchObject({ status: 'SUSPENDED', statusReason: 'KYC review' });
    await http
      .get('/v1/vendor/stations')
      .set(...v())
      .expect(200);
    expect(
      (
        await http
          .post('/v1/vendor/stations')
          .set(...v())
          .send(stationInput())
          .expect(403)
      ).body.code,
    ).toBe('VENDOR_NOT_APPROVED');

    await http
      .patch(`/v1/admin/vendors/${vendorSession.vendor.id}/status`)
      .set(...a())
      .send({ status: 'APPROVED' })
      .expect(200);
    await http.get(`/v1/stations/${station.id}`).expect(200);
  });

  it('revokes API keys and deletes stations (both audited)', async () => {
    await http
      .delete(`/v1/vendor/api-keys/${key.id}`)
      .set(...v())
      .expect(204);
    const evse = encodeURIComponent(station.connectors[0]!.evseId);
    await http
      .put(`/v1/integrations/connectors/${evse}/status`)
      .set('X-API-Key', key.secret)
      .send({ status: 'AVAILABLE' })
      .expect(401);
    await http
      .delete(`/v1/vendor/stations/${station.id}`)
      .set(...v())
      .expect(204);
    await http.get(`/v1/stations/${station.id}`).expect(404);

    const log = (
      await http
        .get('/v1/admin/audit-log')
        .query({ pageSize: 100 })
        .set(...a())
        .expect(200)
    ).body;
    const actions = (log.items as { action: string; entityId: string }[]).map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'vendor.registered',
        'vendor.status_changed',
        'api_key.created',
        'api_key.revoked',
        'station.deleted',
      ]),
    );
  });

  it('re-submits a REJECTED vendor as PENDING when its profile is edited', async () => {
    const other = (await http.post('/v1/auth/register-vendor').send(vendorRegistration()).expect(201))
      .body as AuthSession & { vendor: Vendor };
    await http
      .patch(`/v1/admin/vendors/${other.vendor.id}/status`)
      .set(...a())
      .send({ status: 'REJECTED', reason: 'Invalid GSTIN' })
      .expect(200);
    const auth = bearer(other.tokens.accessToken);
    expect(
      (
        await http
          .post('/v1/vendor/stations')
          .set(...auth)
          .send(stationInput({ isPublished: false }))
          .expect(403)
      ).body.code,
    ).toBe('VENDOR_NOT_APPROVED');
    const res = await http
      .patch('/v1/vendor/me')
      .set(...auth)
      .send({ taxId: '29FIXED1234Z5' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'PENDING', taxId: '29FIXED1234Z5' });
    expect(res.body.statusReason).toBeUndefined();
  });

  it('reports platform stats to admins', async () => {
    const res = await http
      .get('/v1/admin/stats')
      .set(...a())
      .expect(200);
    expect(res.body.vendors.APPROVED).toBeGreaterThanOrEqual(9);
    expect(res.body).toMatchObject({
      stations: expect.any(Number),
      publishedStations: expect.any(Number),
      connectors: expect.any(Number),
      drivers: expect.any(Number),
      openIssues: expect.any(Number),
    });
  });
});
