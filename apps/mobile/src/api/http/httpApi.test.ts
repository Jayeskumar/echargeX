import type { AuthTokens } from '@echargex/shared';

import { ApiError } from '../errors';
import type { AuthBridge } from '../types';
import { buildQuery, createHttpApi } from './index';

const BASE = 'https://api.test/v1';

interface FakeResponseInit {
  status?: number;
  body?: unknown;
  raw?: string;
  headers?: Record<string, string>;
}

function respond({ status = 200, body, raw, headers = {} }: FakeResponseInit = {}) {
  const text = raw ?? (body === undefined ? '' : JSON.stringify(body));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    text: async () => text,
  };
}

type FetchArgs = [string, RequestInit];
const fetchMock = jest.fn<Promise<ReturnType<typeof respond>>, FetchArgs>();

function setup(initial: AuthTokens | null = { accessToken: 'at1', refreshToken: 'rt1', expiresIn: 3600 }, timeoutMs?: number) {
  const state = { tokens: initial, expired: 0, refreshed: [] as AuthTokens[] };
  const bridge: AuthBridge = {
    getAccessToken: () => state.tokens?.accessToken ?? null,
    getRefreshToken: () => state.tokens?.refreshToken ?? null,
    onTokensRefreshed: (t) => {
      state.tokens = t;
      state.refreshed.push(t);
    },
    onSessionExpired: () => {
      state.tokens = null;
      state.expired++;
    },
  };
  const api = createHttpApi({ baseUrl: `${BASE}/`, bridge, timeoutMs, getLocale: () => 'en-IN' });
  return { api, state };
}

const call = (i: number) => fetchMock.mock.calls[i]!;
const headersOf = (i: number) => call(i)[1].headers as Record<string, string>;

beforeEach(() => {
  fetchMock.mockReset();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
});

describe('http adapter — requests', () => {
  it('sends JSON, auth, request-id and locale headers', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(respond({ body: { id: 'r1' } }));
    await api.stations.addReview('st 1', { rating: 5, comment: 'Great' });
    const [url, init] = call(0);
    expect(url).toBe(`${BASE}/stations/st%201/reviews`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ rating: 5, comment: 'Great' });
    const h = headersOf(0);
    expect(h.Authorization).toBe('Bearer at1');
    expect(h['Content-Type']).toBe('application/json');
    expect(h.Accept).toBe('application/json');
    expect(h['Accept-Language']).toBe('en-IN');
    expect(h['X-Request-Id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('builds the station search query string', async () => {
    const { api } = setup(null);
    fetchMock.mockResolvedValueOnce(respond({ body: { items: [], page: 1, pageSize: 50, total: 0, hasMore: false } }));
    await api.stations.search({
      center: { lat: 12.97, lng: 77.59 },
      radiusKm: 10,
      text: ' mg road ',
      connectorTypes: ['CCS2', 'TYPE2'],
      availableOnly: true,
      openNow: false,
      amenities: [],
      sort: 'POWER',
      page: 2,
    });
    expect(call(0)[0]).toBe(
      `${BASE}/stations/search?lat=12.97&lng=77.59&radiusKm=10&text=mg%20road&connectorTypes=CCS2,TYPE2&availableOnly=true&sort=POWER&page=2`,
    );
    expect(headersOf(0).Authorization).toBeUndefined(); // guest search
  });

  it('buildQuery skips empty values', () => {
    expect(buildQuery({ a: undefined, b: null, c: false, d: '', e: [], f: 0, g: ['x y'] })).toBe('?f=0&g=x%20y');
    expect(buildQuery({})).toBe('');
  });

  it('maps endpoints, unwraps list envelopes and returns undefined for 204', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(respond({ body: { items: [{ id: 'v1' }] } }));
    expect(await api.vendors.list()).toEqual([{ id: 'v1' }]);
    fetchMock.mockResolvedValueOnce(respond({ status: 204 }));
    await expect(api.me.addFavorite('s1')).resolves.toBeUndefined();
    expect(call(1)[0]).toBe(`${BASE}/me/favorites/s1`);
    expect(call(1)[1].method).toBe('PUT');
    fetchMock.mockResolvedValueOnce(respond({ body: { id: 'c1', status: 'AVAILABLE' } }));
    await api.vendorPortal.setConnectorStatus('s1', 'c1', 'AVAILABLE');
    expect(call(2)[0]).toBe(`${BASE}/vendor/stations/s1/connectors/c1/status`);
    expect(call(2)[1].method).toBe('PATCH');
    fetchMock.mockResolvedValueOnce(respond({ body: [] }));
    await api.admin.listVendors('PENDING');
    expect(call(3)[0]).toBe(`${BASE}/admin/vendors?status=PENDING`);
  });

  it('rejects demo helpers', async () => {
    const { api } = setup();
    await expect(api.demo.reset()).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('http adapter — errors', () => {
  it('maps problem-details bodies', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(
      respond({
        status: 400,
        body: { type: 'about:blank', title: 'Validation failed', status: 400, code: 'VALIDATION_FAILED', detail: 'Bad input', errors: [{ field: 'name', message: 'Required' }], traceId: 't-1' },
      }),
    );
    const err = (await api.me.updateProfile({ name: '' }).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.message).toBe('Bad input');
    expect(err.fieldErrors).toEqual([{ field: 'name', message: 'Required' }]);
    expect(err.traceId).toBe('t-1');
  });

  it('falls back to status mapping for non-JSON errors', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(respond({ status: 502, raw: '<html>Bad gateway</html>' }));
    await expect(api.vendors.get('x')).rejects.toMatchObject({ code: 'INTERNAL', status: 502 });
    fetchMock.mockResolvedValueOnce(respond({ status: 429, raw: '' }));
    await expect(api.vendors.get('x')).rejects.toMatchObject({ code: 'RATE_LIMITED', status: 429 });
    fetchMock.mockResolvedValueOnce(respond({ status: 404, body: { message: 'nope' } }));
    await expect(api.vendors.get('x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('maps transport failures to NETWORK and slow responses to TIMEOUT', async () => {
    const { api } = setup(null, 20);
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(api.vendors.list()).rejects.toMatchObject({ code: 'NETWORK' });
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );
    await expect(api.vendors.list()).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});

describe('http adapter — token refresh', () => {
  const unauthorized = () => respond({ status: 401, body: { type: 'x', title: 'Unauthorized', status: 401, code: 'UNAUTHENTICATED' } });

  it('refreshes once for concurrent 401s and retries each request', async () => {
    const { api, state } = setup();
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url, init) => {
      const auth = (init.headers as Record<string, string>).Authorization;
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        expect(JSON.parse(init.body as string)).toEqual({ refreshToken: 'rt1' });
        await new Promise((r) => setTimeout(r, 5));
        return respond({ body: { accessToken: 'at2', refreshToken: 'rt2', expiresIn: 3600 } });
      }
      return auth === 'Bearer at2' ? respond({ body: { ok: url } }) : unauthorized();
    });
    const results = await Promise.all([api.auth.me(), api.vendorPortal.dashboard(), api.me.favoriteIds()]);
    expect(refreshCalls).toBe(1);
    expect(state.refreshed).toHaveLength(1);
    expect(state.tokens?.accessToken).toBe('at2');
    expect(results[0]).toEqual({ ok: `${BASE}/auth/me` });
    expect(state.expired).toBe(0);
  });

  it('expires the session when the refresh is rejected', async () => {
    const { api, state } = setup();
    fetchMock.mockImplementation(async (url) =>
      url.endsWith('/auth/refresh') ? respond({ status: 401, body: { type: 'x', title: 'Invalid', status: 401, code: 'UNAUTHENTICATED' } }) : unauthorized(),
    );
    await expect(api.auth.me()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(state.expired).toBe(1);
    expect(state.tokens).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2); // original + refresh, no retry
  });

  it('keeps the session when the refresh fails because the device is offline', async () => {
    const { api, state } = setup();
    fetchMock.mockImplementation(async (url) => {
      if (url.endsWith('/auth/refresh')) throw new TypeError('Network request failed');
      return unauthorized();
    });
    await expect(api.auth.me()).rejects.toMatchObject({ code: 'NETWORK' });
    expect(state.expired).toBe(0);
    expect(state.tokens?.refreshToken).toBe('rt1');
  });

  it('does not try to refresh for login failures or guest calls', async () => {
    const { api, state } = setup(null);
    fetchMock.mockResolvedValue(unauthorized());
    await expect(api.auth.login({ email: 'a@b.co', password: 'x' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(api.vendors.list()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(api.auth.me()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' }); // no tokens at all → no request
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(state.expired).toBe(0);
  });
});

describe('http adapter — super app (commerce) endpoints', () => {
  const page = { items: [], page: 1, pageSize: 20, total: 0, hasMore: false };

  it('maps every commerce method to its REST endpoint', async () => {
    const { api } = setup();
    fetchMock.mockImplementation(async () => respond({ body: page }));
    const cases: [() => Promise<unknown>, string, string, unknown?][] = [
      [() => api.marketplace.commissionPlans(), 'GET', '/commission-plans'],
      [() => api.marketplace.searchServices({ category: 'EV_SERVICE', lat: 12.97, lng: 77.59, radiusKm: 10, q: ' tyre ', page: 2 }), 'GET', '/services?category=EV_SERVICE&lat=12.97&lng=77.59&radiusKm=10&q=tyre&page=2'],
      [() => api.marketplace.getService('s 1'), 'GET', '/services/s%201'],
      [() => api.wallet.get(), 'GET', '/me/wallet'],
      [() => api.wallet.transactions(3), 'GET', '/me/wallet/transactions?page=3'],
      [() => api.wallet.topUp({ amountMinor: 500_00, method: 'UPI' }), 'POST', '/me/wallet/top-up', { amountMinor: 500_00, method: 'UPI' }],
      [() => api.sessions.start({ connectorId: 'c1', reserveMinutes: 10 }), 'POST', '/me/sessions', { connectorId: 'c1', reserveMinutes: 10 }],
      [() => api.sessions.list(), 'GET', '/me/sessions?page=1'],
      [() => api.sessions.get('x'), 'GET', '/me/sessions/x'],
      [() => api.sessions.begin('x'), 'POST', '/me/sessions/x/start', {}],
      [() => api.sessions.stop('x'), 'POST', '/me/sessions/x/stop', {}],
      [() => api.sessions.cancel('x'), 'POST', '/me/sessions/x/cancel', {}],
      [() => api.bookings.create({ serviceId: 's1', scheduledAt: '2027-01-01T10:00:00.000Z' }), 'POST', '/me/bookings', { serviceId: 's1', scheduledAt: '2027-01-01T10:00:00.000Z' }],
      [() => api.bookings.list(2), 'GET', '/me/bookings?page=2'],
      [() => api.bookings.cancel('b1'), 'POST', '/me/bookings/b1/cancel', {}],
      [() => api.vendorPortal.listServices(), 'GET', '/vendor/services'],
      [() => api.vendorPortal.deleteService('s1'), 'DELETE', '/vendor/services/s1'],
      [() => api.vendorPortal.listBookings('CONFIRMED'), 'GET', '/vendor/bookings?status=CONFIRMED'],
      [() => api.vendorPortal.listBookings(), 'GET', '/vendor/bookings'],
      [() => api.vendorPortal.updateBookingStatus('b1', { status: 'COMPLETED' }), 'POST', '/vendor/bookings/b1/status', { status: 'COMPLETED' }],
      [() => api.vendorPortal.earnings(), 'GET', '/vendor/earnings?days=30'],
      [() => api.vendorPortal.earnings(7), 'GET', '/vendor/earnings?days=7'],
      [() => api.vendorPortal.payouts(), 'GET', '/vendor/payouts'],
      [() => api.admin.revenue(90), 'GET', '/admin/revenue?days=90'],
      [() => api.admin.setVendorCommission('v1', { plan: 'ENTERPRISE', rateOverridePct: null }), 'PUT', '/admin/vendors/v1/commission', { plan: 'ENTERPRISE', rateOverridePct: null }],
    ];
    for (const [i, [fn, method, path, body]] of cases.entries()) {
      await fn();
      const [url, init] = call(i);
      expect(`${init.method} ${url}`).toBe(`${method} ${BASE}${path}`);
      if (body !== undefined) expect(JSON.parse(init.body as string)).toEqual(body);
    }
  });

  it('sends service create/update bodies and unwraps list envelopes', async () => {
    const { api } = setup();
    const input = { category: 'EV_SERVICE' as const, title: 'Tyre rotation', description: 'Doorstep rotation', priceMinor: 999_00, serviceArea: 'Pune', isPublished: true };
    fetchMock.mockResolvedValueOnce(respond({ body: { id: 's1', ...input } }));
    await api.vendorPortal.createService(input);
    expect(call(0)[1].method).toBe('POST');
    expect(JSON.parse(call(0)[1].body as string)).toEqual(input);
    fetchMock.mockResolvedValueOnce(respond({ body: { id: 's1', ...input } }));
    await api.vendorPortal.updateService('s1', input);
    expect(`${call(1)[1].method} ${call(1)[0]}`).toBe(`PUT ${BASE}/vendor/services/s1`);
    fetchMock.mockResolvedValueOnce(respond({ body: { items: [{ id: 'p1' }] } }));
    expect(await api.vendorPortal.payouts()).toEqual([{ id: 'p1' }]);
  });

  it('commission plans are public; active session may be null or empty', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(respond({ body: [{ id: 'STARTER' }] }));
    await api.marketplace.commissionPlans();
    expect(headersOf(0).Authorization).toBeUndefined();
    fetchMock.mockResolvedValueOnce(respond({ body: null }));
    expect(await api.sessions.active()).toBeNull();
    fetchMock.mockResolvedValueOnce(respond({ status: 204 }));
    expect(await api.sessions.active()).toBeNull();
    fetchMock.mockResolvedValueOnce(respond({ body: { id: 'sess1', status: 'CHARGING' } }));
    expect(await api.sessions.active()).toEqual({ id: 'sess1', status: 'CHARGING' });
  });

  it('maps wallet / connector error codes', async () => {
    const { api } = setup();
    fetchMock.mockResolvedValueOnce(respond({ status: 402, body: { code: 'INSUFFICIENT_FUNDS', title: 'Insufficient funds', status: 402 } }));
    await expect(api.sessions.start({ connectorId: 'c1' })).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS', status: 402 });
    fetchMock.mockResolvedValueOnce(respond({ status: 409, body: { code: 'CONNECTOR_UNAVAILABLE', title: 'Connector busy', status: 409 } }));
    await expect(api.sessions.start({ connectorId: 'c1' })).rejects.toMatchObject({ code: 'CONNECTOR_UNAVAILABLE' });
    fetchMock.mockResolvedValueOnce(respond({ status: 402, raw: 'Payment Required' }));
    await expect(api.bookings.create({ serviceId: 's', scheduledAt: '2027-01-01T00:00:00Z' })).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });
});
