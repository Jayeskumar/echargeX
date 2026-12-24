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
