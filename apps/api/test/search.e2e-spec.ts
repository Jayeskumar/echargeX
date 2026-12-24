import { offsetPoint, type Paginated, type StationInput, type StationSearchResult } from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { bearer, bootstrap, type Http, login, stationInput, uniq, vendorRegistration } from './utils';

/**
 * Filter / sort / pagination semantics against a controlled fixture placed far from any seeded
 * station (Arabian Sea), so assertions are exact.
 */
describe('Station search filters (e2e)', () => {
  let app: INestApplication;
  let http: Http;
  let vendorId: string;
  const tag = `Fx${uniq()}`;
  const center = { lat: 8.5, lng: 66.5 };
  const ids: Record<string, string> = {};

  const at = (km: number) => offsetPoint(center, km, 90);
  const search = async (q: Record<string, unknown>) =>
    (
      await http
        .get('/v1/stations/search')
        .query({ ...center, ...q })
        .expect(200)
    ).body as Paginated<StationSearchResult>;
  const names = (p: Paginated<StationSearchResult>) => p.items.map((s) => s.name.split(' ')[1]);

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
    const admin = await login(http, 'admin@echargex.demo');
    const reg = (
      await http
        .post('/v1/auth/register-vendor')
        .send(vendorRegistration({ name: `${tag} Power` }))
        .expect(201)
    ).body;
    vendorId = reg.vendor.id;
    await http
      .patch(`/v1/admin/vendors/${vendorId}/status`)
      .set(...bearer(admin.tokens.accessToken))
      .send({ status: 'APPROVED' })
      .expect(200);
    const auth = bearer(reg.tokens.accessToken);

    const fixtures: Record<string, Partial<StationInput>> = {
      A: {
        location: at(1),
        amenities: ['CAFE'],
        parkingFee: false,
        connectors: [
          {
            type: 'CCS2',
            powerType: 'DC',
            maxPowerKw: 60,
            tariff: { currency: 'INR', pricePerKwh: 20 },
            status: 'AVAILABLE',
          },
        ],
      },
      B: {
        location: at(3),
        amenities: ['CAFE', 'WIFI'],
        parkingFee: true,
        // Open one minute a day → effectively closed whenever the suite runs.
        openingHours: {
          twentyFourSeven: false,
          periods: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ weekday: d as 0, open: '03:00', close: '03:01' })),
        },
        connectors: [
          {
            type: 'TYPE2',
            powerType: 'AC_3_PHASE',
            maxPowerKw: 22,
            tariff: { currency: 'INR', pricePerKwh: 10 },
            status: 'AVAILABLE',
          },
        ],
      },
      C: {
        location: at(5),
        amenities: ['RESTROOM'],
        parkingFee: false,
        connectors: [
          {
            type: 'CCS2',
            powerType: 'DC',
            maxPowerKw: 150,
            tariff: { currency: 'INR', pricePerKwh: 25 },
            status: 'OCCUPIED',
          },
          {
            type: 'TYPE2',
            powerType: 'AC_1_PHASE',
            maxPowerKw: 7.4,
            tariff: { currency: 'INR', pricePerKwh: 8 },
            status: 'AVAILABLE',
          },
        ],
      },
      D: { location: at(8), isPublished: false },
      E: { location: at(40) },
    };
    for (const [key, f] of Object.entries(fixtures)) {
      const res = await http
        .post('/v1/vendor/stations')
        .set(...auth)
        .send(stationInput({ name: `${tag} ${key} station`, ...f }))
        .expect(201);
      ids[key] = res.body.id;
    }
  });
  afterAll(async () => app.close());

  it('returns published stations within the default 25 km radius, nearest first', async () => {
    const res = await search({});
    expect(names(res)).toEqual(['A', 'B', 'C']);
    expect(res.total).toBe(3);
    expect(res.items[0]!.distanceKm).toBeCloseTo(1, 1);
  });

  it('honours radiusKm', async () => {
    expect(names(await search({ radiusKm: 50 }))).toEqual(['A', 'B', 'C', 'E']);
    expect(names(await search({ radiusKm: 2 }))).toEqual(['A']);
  });

  it('applies connector filters to the same connector', async () => {
    expect(names(await search({ connectorTypes: 'CCS2' }))).toEqual(['A', 'C']);
    expect(names(await search({ connectorTypes: 'CCS2,TYPE2' }))).toEqual(['A', 'B', 'C']);
    expect(names(await search({ minPowerKw: 100 }))).toEqual(['C']);
    // C has an AVAILABLE connector, but not an available CCS2 one.
    expect(names(await search({ connectorTypes: 'CCS2', availableOnly: true }))).toEqual(['A']);
    expect(names(await search({ availableOnly: true }))).toEqual(['A', 'B', 'C']);
    expect(names(await search({ connectorTypes: 'CHADEMO' }))).toEqual([]);
  });

  it('filters by opening hours, amenities, parking, vendor and rating', async () => {
    expect(names(await search({ openNow: true }))).toEqual(['A', 'C']);
    expect(names(await search({ twentyFourSevenOnly: true }))).toEqual(['A', 'C']);
    expect(names(await search({ amenities: 'CAFE,WIFI' }))).toEqual(['B']);
    expect(names(await search({ freeParkingOnly: true }))).toEqual(['A', 'C']);
    expect(names(await search({ vendorIds: vendorId }))).toEqual(['A', 'B', 'C']);
    expect(names(await search({ vendorIds: '00000000-0000-4000-8000-000000000000' }))).toEqual([]);
    expect(names(await search({ minRating: 4 }))).toEqual([]);
    const b = (await search({})).items.find((s) => s.id === ids.B)!;
    expect(b.isOpenNow).toBe(false);
  });

  it('matches free text on station and vendor names (wildcards are literal)', async () => {
    expect(names(await search({ text: `${tag} C station` }))).toEqual(['C']);
    expect(names(await search({ text: `${tag} power` }))).toEqual(['A', 'B', 'C']);
    expect(names(await search({ text: '%' }))).toEqual([]);
  });

  it('sorts by power, price and rating', async () => {
    expect(names(await search({ sort: 'POWER' }))).toEqual(['C', 'A', 'B']);
    expect(names(await search({ sort: 'PRICE' }))).toEqual(['C', 'B', 'A']);
    expect(names(await search({ sort: 'RATING' }))).toEqual(['A', 'B', 'C']);
    const c = (await search({ sort: 'PRICE' })).items[0]!;
    expect(c).toMatchObject({ maxPowerKw: 150, minPricePerKwh: 8, currency: 'INR' });
    expect(c.availability).toEqual({ available: 1, occupied: 1, outOfService: 0, total: 2, status: 'AVAILABLE' });
  });

  it('paginates with accurate totals', async () => {
    const p1 = await search({ pageSize: 2, page: 1 });
    expect(p1).toMatchObject({ page: 1, pageSize: 2, total: 3, hasMore: true });
    expect(names(p1)).toEqual(['A', 'B']);
    const p2 = await search({ pageSize: 2, page: 2 });
    expect(p2).toMatchObject({ page: 2, total: 3, hasMore: false });
    expect(names(p2)).toEqual(['C']);
    const beyond = await search({ pageSize: 2, page: 5 });
    expect(beyond).toMatchObject({ items: [], total: 3, hasMore: false });
  });

  it.each([
    [{ pageSize: 201 }, 'pageSize'],
    [{ radiusKm: 0.05 }, 'radiusKm'],
    [{ radiusKm: 201 }, 'radiusKm'],
    [{ connectorTypes: 'FOO' }, 'connectorTypes'],
    [{ sort: 'CHEAPEST' }, 'sort'],
    [{ availableOnly: 'maybe' }, 'availableOnly'],
    [{ bogus: 1 }, 'bogus'],
  ])('rejects invalid query %j', async (q, field) => {
    const res = await http
      .get('/v1/stations/search')
      .query({ ...center, ...q })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
  });

  it('requires a centre point', async () => {
    const res = await http.get('/v1/stations/search').query({ lng: 66.5 }).expect(400);
    expect(res.body.errors.map((e: { field: string }) => e.field)).toContain('lat');
  });
});
