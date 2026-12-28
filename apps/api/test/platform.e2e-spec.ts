import { createSeedDataset, isOpenAt, type OpeningHours } from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { type Pool } from 'pg';
import { PG_POOL } from '../src/database/database.types';
import { seedFromUrl } from '../src/database/seed';
import { bootstrap, type Http } from './utils';

describe('Platform concerns (e2e)', () => {
  let app: INestApplication;
  let http: Http;
  let pool: Pool;

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
    pool = app.get<Pool>(PG_POOL);
  });
  afterAll(async () => app.close());

  it('exposes liveness and readiness probes (unversioned)', async () => {
    expect((await http.get('/health/live').expect(200)).body.status).toBe('ok');
    const ready = await http.get('/health/ready').expect(200);
    expect(ready.body.info.database).toMatchObject({ status: 'up', postgis: expect.any(String) });
  });

  it('serves the OpenAPI document', async () => {
    const doc = (await http.get('/docs-json').expect(200)).body;
    expect(doc.info.title).toBe('eChargeX API');
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining(['/v1/stations/search', '/v1/integrations/connectors/{evseId}/status', '/v1/auth/login']),
    );
    expect(doc.components.securitySchemes).toHaveProperty('ApiKey');
    expect(doc.components.schemas).toHaveProperty('StationSearchResultDto');
  });

  it('propagates request ids and security headers', async () => {
    const res = await http.get('/health/live').set('X-Request-Id', 'client-req-12345').expect(200);
    expect(res.headers['x-request-id']).toBe('client-req-12345');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    const generated = await http.get('/health/live').set('X-Request-Id', 'bad id with spaces').expect(200);
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('applies the CORS allow-list', async () => {
    const ok = await http
      .options('/v1/vendors')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'GET');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    const denied = await http
      .options('/v1/vendors')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('renders framework errors in the ApiErrorBody envelope', async () => {
    const notFound = await http.get('/v1/does-not-exist').expect(404);
    expect(notFound.body).toEqual({
      type: 'https://api.echargex.app/problems/not-found',
      title: 'Resource not found',
      status: 404,
      code: 'NOT_FOUND',
      detail: 'The requested route does not exist',
      traceId: expect.any(String),
    });
    const badJson = await http
      .post('/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(badJson.body).toMatchObject({ code: 'VALIDATION_FAILED', detail: 'Request body is not valid JSON' });
    const huge = await http
      .post('/v1/auth/login')
      .send({ email: 'a@b.co', password: 'x'.repeat(300_000) })
      .expect(413);
    expect(huge.body.code).toBe('VALIDATION_FAILED');
  });

  it('evaluates opening hours in SQL exactly like the shared isOpenAt()', async () => {
    const hours: OpeningHours[] = [
      { twentyFourSeven: true },
      { twentyFourSeven: false, periods: [{ weekday: 1, open: '08:00', close: '20:00' }] },
      { twentyFourSeven: false, periods: [{ weekday: 1, open: '20:00', close: '02:00' }] },
      { twentyFourSeven: false, periods: [{ weekday: 0, open: '00:00', close: '24:00' }] },
    ];
    // Instants expressed in UTC; SQL evaluates in UTC here so both sides see the same wall clock.
    const instants = [
      '2026-12-21T07:59:00Z',
      '2026-12-21T08:00:00Z',
      '2026-12-21T19:59:00Z',
      '2026-12-21T20:30:00Z',
      '2026-12-22T01:30:00Z',
      '2026-12-22T02:00:00Z',
      '2026-12-20T12:00:00Z',
    ];
    const utcDate = (iso: string): Date => {
      const d = new Date(iso);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    };
    for (const h of hours) {
      for (const iso of instants) {
        const { rows } = await pool.query<{ open: boolean }>(
          'SELECT ecx_is_open($1::jsonb, $2, $3::timestamptz) AS open',
          [JSON.stringify(h), 'UTC', iso],
        );
        expect({ h, iso, open: rows[0]!.open }).toEqual({ h, iso, open: isOpenAt(h, utcDate(iso)) });
      }
    }
  });

  it('seeding is idempotent', async () => {
    const count = async () =>
      (
        await pool.query<{ s: number; c: number; r: number; u: number; sr: number; pa: number }>(
          'SELECT (SELECT count(*) FROM stations)::int s, (SELECT count(*) FROM connectors)::int c, (SELECT count(*) FROM reviews)::int r, (SELECT count(*) FROM users)::int u, (SELECT count(*) FROM service_reviews)::int sr, (SELECT count(*) FROM vendor_payout_accounts)::int pa',
        )
      ).rows[0];
    const before = await count();
    await seedFromUrl(process.env.DATABASE_URL!, createSeedDataset({ seed: 42 }));
    expect(await count()).toEqual(before);
  });
});
