/**
 * REST client for apps/api (/v1). fetch-based, no extra dependencies.
 *
 * - JSON in/out, `Authorization: Bearer <access>`, `X-Request-Id`, `Accept-Language`.
 * - AbortController timeout → ApiError('TIMEOUT'); transport failure → ApiError('NETWORK').
 * - Non-2xx → ApiError.fromBody (RFC 7807-style envelope) with a status-based fallback.
 * - 401 on an authenticated call → ONE shared (single-flight) token refresh, then the original request
 *   is retried once. If the refresh is rejected the session is expired via the bridge. A refresh that
 *   fails because the device is offline does NOT sign the user out.
 */
import {
  uuidV4,
  type ApiErrorBody,
  type ApiErrorCode,
  type AuthSession,
  type AuthTokens,
  type ChargingSession,
  type CommissionPlan,
  type PayoutAccount,
  type ServiceReview,
  type ConnectorStatus,
  type PartnerService,
  type Payout,
  type ServiceBooking,
  type ServiceSearchQuery,
  type GeoPoint,
  type IssueStatus,
  type Paginated,
  type Review,
  type StationSearchQuery,
  type StationSearchResult,
  type UUID,
  type Vendor,
  type VendorStatus,
} from '@echargex/shared';

import { ApiError } from '../errors';
import type { AuthBridge, EChargeXApi } from '../types';

export interface HttpApiOptions {
  /** Base URL including the version prefix, e.g. https://api.echargex.app/v1 */
  baseUrl: string;
  bridge: AuthBridge;
  /** Per-request timeout (default 15 s). */
  timeoutMs?: number;
  /** BCP-47 locale for Accept-Language (default: device locale via Intl). */
  getLocale?: () => string;
  /** Custom fetch (default: the global fetch at call time). */
  fetchImpl?: typeof fetch;
}

export const DEFAULT_TIMEOUT_MS = 15_000;
/** Page size of GET /services/:id/reviews (same as the demo backend). */
export const SERVICE_REVIEWS_PAGE_SIZE = 20;

type QueryValue = string | number | boolean | readonly string[] | null | undefined;
type AuthMode = 'required' | 'optional' | 'none';

interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** required: needs a session; optional: send the token if we have one; none: never send it. */
  auth?: AuthMode;
}

const KNOWN_CODES: readonly ApiErrorCode[] = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'VENDOR_NOT_APPROVED',
  'INSUFFICIENT_FUNDS',
  'CONNECTOR_UNAVAILABLE',
  'INTERNAL',
];

export function codeForStatus(status: number): ApiErrorCode {
  if (status === 400 || status === 413 || status === 415 || status === 422) return 'VALIDATION_FAILED';
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 402) return 'INSUFFICIENT_FUNDS';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404 || status === 405 || status === 410) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 429) return 'RATE_LIMITED';
  return 'INTERNAL';
}

/** Builds "?a=1&b=x,y" — skips null/undefined/empty values and false booleans; arrays become CSV. */
export function buildQuery(params: Record<string, QueryValue> = {}): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === false || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      parts.push(`${encodeURIComponent(key)}=${value.map((v) => encodeURIComponent(v)).join(',')}`);
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

export function searchParams(q: StationSearchQuery): Record<string, QueryValue> {
  return {
    lat: q.center.lat,
    lng: q.center.lng,
    radiusKm: q.radiusKm,
    text: q.text?.trim(),
    connectorTypes: q.connectorTypes,
    minPowerKw: q.minPowerKw,
    availableOnly: q.availableOnly,
    openNow: q.openNow,
    twentyFourSevenOnly: q.twentyFourSevenOnly,
    vendorIds: q.vendorIds,
    amenities: q.amenities,
    minRating: q.minRating,
    freeParkingOnly: q.freeParkingOnly,
    sort: q.sort,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export function serviceSearchParams(q: ServiceSearchQuery = {}): Record<string, QueryValue> {
  return {
    category: q.category,
    lat: q.lat,
    lng: q.lng,
    radiusKm: q.radiusKm,
    q: q.q?.trim(),
    page: q.page,
    pageSize: q.pageSize,
  };
}

const pointParams = (p?: GeoPoint): Record<string, QueryValue> => (p ? { lat: p.lat, lng: p.lng } : {});
const seg = (s: string): string => encodeURIComponent(s);

type ProblemBody = ApiErrorBody & Record<string, unknown>;

function isErrorBody(value: unknown): value is ProblemBody {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.code === 'string' && (typeof v.title === 'string' || typeof v.detail === 'string');
}

function defaultLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en-IN';
  } catch {
    return 'en-IN';
  }
}

/** Accepts either a bare array or a `{ items: [] }` envelope for list endpoints. */
function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const v = value as { items?: unknown; stationIds?: unknown };
    if (Array.isArray(v.items)) return v.items as T[];
    if (Array.isArray(v.stationIds)) return v.stationIds as T[];
  }
  return [];
}

export function createHttpApi(opts: HttpApiOptions): EChargeXApi {
  const baseUrl = opts.baseUrl.replace(/\/+$/, '');
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { bridge } = opts;
  const getLocale = opts.getLocale ?? defaultLocale;
  let refreshing: Promise<AuthTokens | null> | null = null;

  /** One HTTP round-trip; never refreshes. */
  async function send<T>(method: string, path: string, ro: RequestOptions, token: string | null): Promise<T> {
    const requestId = uuidV4();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Language': getLocale(),
      'X-Request-Id': requestId,
    };
    if (ro.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const fetchFn = opts.fetchImpl ?? globalThis.fetch;

    let res: Response;
    try {
      res = await fetchFn(`${baseUrl}${path}${buildQuery(ro.query)}`, {
        method,
        headers,
        body: ro.body !== undefined ? JSON.stringify(ro.body) : undefined,
        signal: controller.signal,
      });
    } catch (e) {
      if (timedOut) throw new ApiError('TIMEOUT', 'The server took too long to respond.', { traceId: requestId });
      throw new ApiError('NETWORK', e instanceof Error && e.message ? e.message : 'Network request failed', { traceId: requestId });
    } finally {
      clearTimeout(timer);
    }

    let text = '';
    try {
      text = await res.text();
    } catch {
      if (timedOut) throw new ApiError('TIMEOUT', 'The server took too long to respond.', { traceId: requestId });
      throw new ApiError('NETWORK', 'The connection was interrupted.', { status: res.status, traceId: requestId });
    }
    let data: unknown = undefined;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        if (res.ok) throw new ApiError('INTERNAL', 'Unexpected response from the server.', { status: res.status, traceId: requestId });
      }
    }

    if (!res.ok) {
      const traceId = res.headers?.get?.('x-request-id') ?? requestId;
      if (isErrorBody(data)) {
        // Extension members (e.g. `reason`, `availableAt`) are kept and surface as ApiError.details.
        const body: ProblemBody = { ...data, status: typeof data.status === 'number' ? data.status : res.status, traceId: data.traceId ?? traceId };
        if (!KNOWN_CODES.includes(body.code)) body.code = codeForStatus(res.status);
        throw ApiError.fromBody(body);
      }
      throw new ApiError(codeForStatus(res.status), res.status >= 500 ? `Server error (${res.status}).` : `Request failed (${res.status}).`, {
        status: res.status,
        traceId,
      });
    }
    return data as T;
  }

  /** Single-flight refresh: concurrent 401s share one /auth/refresh call. Resolves null when rejected. */
  function refreshTokens(): Promise<AuthTokens | null> {
    if (!refreshing) {
      refreshing = (async () => {
        const refreshToken = bridge.getRefreshToken();
        if (!refreshToken) return null;
        try {
          const tokens = await send<AuthTokens>('POST', '/auth/refresh', { body: { refreshToken }, auth: 'none' }, null);
          bridge.onTokensRefreshed(tokens);
          return tokens;
        } catch (e) {
          // Offline / timeout / 5xx: keep the session, surface the error to the caller.
          if (e instanceof ApiError && (e.isNetworkError || e.status >= 500)) throw e;
          return null;
        }
      })().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  async function request<T>(method: string, path: string, ro: RequestOptions = {}): Promise<T> {
    const mode = ro.auth ?? 'required';
    const token = mode === 'none' ? null : bridge.getAccessToken();
    if (mode === 'required' && !token) {
      // A refresh token alone can still recover the session (e.g. access token not restored yet).
      if (!bridge.getRefreshToken()) throw new ApiError('UNAUTHENTICATED', 'Please sign in to continue.', { status: 401 });
    }
    try {
      return await send<T>(method, path, ro, token);
    } catch (e) {
      const recoverable = e instanceof ApiError && e.code === 'UNAUTHENTICATED' && mode !== 'none' && (!!token || mode === 'required');
      if (!recoverable) throw e;
      // Another request may already have rotated the tokens while this one was in flight.
      const current = bridge.getAccessToken();
      let next: string | null = current && current !== token ? current : null;
      if (!next) {
        const tokens = await refreshTokens();
        if (!tokens) {
          bridge.onSessionExpired();
          throw new ApiError('UNAUTHENTICATED', 'Your session has expired. Please sign in again.', { status: 401, traceId: (e as ApiError).traceId });
        }
        next = tokens.accessToken;
      }
      return send<T>(method, path, ro, next);
    }
  }

  const get = <T>(path: string, ro?: RequestOptions) => request<T>('GET', path, ro);
  const post = <T>(path: string, body?: unknown, ro?: RequestOptions) => request<T>('POST', path, { ...ro, body: body ?? {} });
  const put = <T>(path: string, body?: unknown) => request<T>('PUT', path, { body: body ?? {} });
  const patch = <T>(path: string, body: unknown) => request<T>('PATCH', path, { body });
  const del = (path: string) => request<void>('DELETE', path).then(() => undefined);

  const demoOnly = (): Promise<never> => Promise.reject(new ApiError('FORBIDDEN', 'Not available in production mode', { status: 403 }));

  return {
    mode: 'http',

    auth: {
      login: (req) => post<AuthSession>('/auth/login', req, { auth: 'none' }),
      registerDriver: (req) => post<AuthSession>('/auth/register', req, { auth: 'none' }),
      registerVendor: (req) => post<AuthSession & { vendor: Vendor }>('/auth/register-vendor', req, { auth: 'none' }),
      refresh: async (refreshToken) => {
        const tokens = await send<AuthTokens>('POST', '/auth/refresh', { body: { refreshToken }, auth: 'none' }, null);
        return tokens;
      },
      logout: async () => {
        const refreshToken = bridge.getRefreshToken();
        if (!bridge.getAccessToken() && !refreshToken) return;
        await send<void>('POST', '/auth/logout', { body: refreshToken ? { refreshToken } : {} }, bridge.getAccessToken());
      },
      me: () => get('/auth/me'),
      requestPasswordReset: (email) => post<void>('/auth/password-reset/request', { email }, { auth: 'none' }).then(() => undefined),
    },

    stations: {
      search: (query) => get<Paginated<StationSearchResult>>('/stations/search', { query: searchParams(query), auth: 'optional' }),
      get: (id, from) => get<StationSearchResult>(`/stations/${seg(id)}`, { query: pointParams(from), auth: 'optional' }),
      reviews: (id, page = 1) => get<Paginated<Review>>(`/stations/${seg(id)}/reviews`, { query: { page }, auth: 'optional' }),
      addReview: (id, req) => post(`/stations/${seg(id)}/reviews`, req),
      reportIssue: (id, req) => post(`/stations/${seg(id)}/issues`, req),
    },

    marketplace: {
      commissionPlans: () => get<unknown>('/commission-plans', { auth: 'none' }).then((v) => asArray<CommissionPlan>(v)),
      searchServices: (query) => get<Paginated<PartnerService>>('/services', { query: serviceSearchParams(query), auth: 'optional' }),
      getService: (id) => get<PartnerService>(`/services/${seg(id)}`, { auth: 'optional' }),
      serviceReviews: (serviceId, page = 1) =>
        get<Paginated<ServiceReview>>(`/services/${seg(serviceId)}/reviews`, { query: { page, pageSize: SERVICE_REVIEWS_PAGE_SIZE }, auth: 'optional' }),
    },

    wallet: {
      get: () => get('/me/wallet'),
      transactions: (page = 1) => get('/me/wallet/transactions', { query: { page } }),
      topUp: (req) => post('/me/wallet/top-up', req),
    },

    sessions: {
      start: (req) => post('/me/sessions', req),
      list: (page = 1) => get<Paginated<ChargingSession>>('/me/sessions', { query: { page } }),
      // 200 with a session, or 200 `null` / 204 when there is none.
      active: () => get<ChargingSession | null | undefined>('/me/sessions/active').then((s) => s ?? null),
      get: (id) => get(`/me/sessions/${seg(id)}`),
      begin: (id) => post(`/me/sessions/${seg(id)}/start`),
      stop: (id) => post(`/me/sessions/${seg(id)}/stop`),
      cancel: (id) => post(`/me/sessions/${seg(id)}/cancel`),
    },

    bookings: {
      create: (req) => post('/me/bookings', req),
      list: (page = 1) => get<Paginated<ServiceBooking>>('/me/bookings', { query: { page } }),
      get: (id) => get<ServiceBooking>(`/me/bookings/${seg(id)}`),
      cancel: (id) => post(`/me/bookings/${seg(id)}/cancel`),
      review: (id, input) => post<ServiceBooking>(`/me/bookings/${seg(id)}/review`, input),
    },

    vendors: {
      list: () => get<unknown>('/vendors', { auth: 'optional' }).then((v) => asArray<Vendor>(v)),
      get: (id) => get<Vendor>(`/vendors/${seg(id)}`, { auth: 'optional' }),
    },

    me: {
      updateProfile: (req) => patch('/me', req),
      deleteAccount: () => del('/me'),
      favoriteIds: () => get<unknown>('/me/favorites').then((v) => asArray<UUID>(v)),
      favoriteStations: (from) => get<unknown>('/me/favorites/stations', { query: pointParams(from) }).then((v) => asArray<StationSearchResult>(v)),
      addFavorite: (stationId) => put<void>(`/me/favorites/${seg(stationId)}`).then(() => undefined),
      removeFavorite: (stationId) => del(`/me/favorites/${seg(stationId)}`),
      addVehicle: (input) => post('/me/vehicles', input),
      updateVehicle: (id, input) => patch(`/me/vehicles/${seg(id)}`, input),
      removeVehicle: (id) => del(`/me/vehicles/${seg(id)}`),
    },

    vendorPortal: {
      getMyVendor: () => get('/vendor/me'),
      updateMyVendor: (p) => patch('/vendor/me', p),
      dashboard: () => get('/vendor/dashboard'),
      listStations: () => get<unknown>('/vendor/stations').then((v) => asArray(v)),
      getStation: (id) => get(`/vendor/stations/${seg(id)}`),
      createStation: (input) => post('/vendor/stations', input),
      updateStation: (id, input) => put(`/vendor/stations/${seg(id)}`, input),
      deleteStation: (id) => del(`/vendor/stations/${seg(id)}`),
      setConnectorStatus: (stationId, connectorId, status: ConnectorStatus) =>
        patch(`/vendor/stations/${seg(stationId)}/connectors/${seg(connectorId)}/status`, { status }),
      issues: () => get<unknown>('/vendor/issues').then((v) => asArray(v)),
      updateIssue: (id, status: IssueStatus) => patch(`/vendor/issues/${seg(id)}`, { status }),
      reviews: () => get<unknown>('/vendor/reviews').then((v) => asArray(v)),
      replyToReview: (reviewId, message) => post(`/vendor/reviews/${seg(reviewId)}/reply`, { message }),
      listApiKeys: () => get<unknown>('/vendor/api-keys').then((v) => asArray(v)),
      createApiKey: (req) => post('/vendor/api-keys', req),
      revokeApiKey: (id) => del(`/vendor/api-keys/${seg(id)}`),
      listServices: () => get<unknown>('/vendor/services').then((v) => asArray<PartnerService>(v)),
      createService: (input) => post('/vendor/services', input),
      updateService: (id, input) => put(`/vendor/services/${seg(id)}`, input),
      deleteService: (id) => del(`/vendor/services/${seg(id)}`),
      listBookings: (status) => get<unknown>('/vendor/bookings', { query: { status } }).then((v) => asArray<ServiceBooking>(v)),
      updateBookingStatus: (id, req) => post(`/vendor/bookings/${seg(id)}/status`, req),
      earnings: (days = 30) => get('/vendor/earnings', { query: { days } }),
      payouts: () => get<unknown>('/vendor/payouts').then((v) => asArray<Payout>(v)),
      changeCommissionPlan: (req) => put<Vendor>('/vendor/commission-plan', req),
      // 200 with the account, or 200 `null` / 204 when the partner has not added one.
      getPayoutAccount: () => get<PayoutAccount | null | undefined>('/vendor/payout-account').then((a) => a ?? null),
      setPayoutAccount: (input) => put<PayoutAccount>('/vendor/payout-account', input),
    },

    admin: {
      listVendors: (status?: VendorStatus) => get<unknown>('/admin/vendors', { query: { status } }).then((v) => asArray<Vendor>(v)),
      setVendorStatus: (id, status, reason) => patch(`/admin/vendors/${seg(id)}/status`, reason ? { status, reason } : { status }),
      stats: () => get('/admin/stats'),
      revenue: (days = 30) => get('/admin/revenue', { query: { days } }),
      setVendorCommission: (id, req) => put(`/admin/vendors/${seg(id)}/commission`, req),
    },

    demo: {
      reset: demoOnly,
      approveMyVendor: demoOnly,
    },
  };
}
