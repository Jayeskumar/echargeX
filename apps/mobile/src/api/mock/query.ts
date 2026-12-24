/** Pure search helpers for the demo backend (filtering, sorting, pagination, result projection). */
import {
  boundingBox,
  DEFAULT_PAGE_SIZE,
  DEFAULT_SEARCH_RADIUS_KM,
  haversineKm,
  isOpenAt,
  isValidGeoPoint,
  isWithinBox,
  MAX_PAGE_SIZE,
  MAX_SEARCH_RADIUS_KM,
  maxPowerKw,
  minPricePerKwh,
  STATION_SORTS,
  summarizeAvailability,
  type Connector,
  type GeoPoint,
  type Paginated,
  type Station,
  type StationSearchQuery,
  type StationSearchResult,
} from '@echargex/shared';

import { Validator } from './validation';

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function toSearchResult(station: Station, distanceKm: number, now: Date): StationSearchResult {
  const min = minPricePerKwh(station);
  return {
    ...station,
    distanceKm: round2(distanceKm),
    availability: summarizeAvailability(station.connectors),
    maxPowerKw: maxPowerKw(station),
    minPricePerKwh: min ? min.price : null,
    currency: min ? min.currency : null,
    isOpenNow: isOpenAt(station.openingHours, now),
  };
}

export const distanceFrom = (from: GeoPoint | undefined, to: GeoPoint): number =>
  from && isValidGeoPoint(from) ? haversineKm(from, to) : 0;

/** Lower-cases and strips diacritics so "Café" matches "cafe". */
export function normalizeText(s: string): string {
  let out = s;
  try {
    out = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  } catch {
    // Some JS engines ship without Unicode normalisation; plain lower-casing still works for ASCII text.
  }
  return out.toLowerCase();
}

function haystack(s: Station): string {
  const a = s.address;
  return normalizeText([s.name, s.vendorName, a.line1, a.line2 ?? '', a.city, a.state, a.postalCode].join(' '));
}

export interface NormalizedQuery extends StationSearchQuery {
  radiusKm: number;
  page: number;
  pageSize: number;
  sort: NonNullable<StationSearchQuery['sort']>;
}

/** Validates & applies defaults with the same bounds as the API's StationSearchQueryDto. */
export function normalizeQuery(q: StationSearchQuery): NormalizedQuery {
  const v = new Validator();
  if (!q || !isValidGeoPoint(q.center)) v.add('center', 'A valid search location is required');
  const radiusKm = q?.radiusKm ?? DEFAULT_SEARCH_RADIUS_KM;
  if (!Number.isFinite(radiusKm) || radiusKm < 0.1 || radiusKm > MAX_SEARCH_RADIUS_KM) {
    v.add('radiusKm', `Radius must be between 0.1 and ${MAX_SEARCH_RADIUS_KM} km`);
  }
  const page = q?.page ?? 1;
  if (!Number.isInteger(page) || page < 1) v.add('page', 'Page must be 1 or more');
  const pageSize = q?.pageSize ?? DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) v.add('pageSize', `Page size must be 1–${MAX_PAGE_SIZE}`);
  const sort = q?.sort ?? 'DISTANCE';
  if (!STATION_SORTS.includes(sort)) v.add('sort', 'Unsupported sort');
  if (q?.text !== undefined && q.text.length > 100) v.add('text', 'Search text is too long');
  if (q?.minRating !== undefined && (q.minRating < 0 || q.minRating > 5)) v.add('minRating', 'Rating must be 0–5');
  if (q?.minPowerKw !== undefined && (q.minPowerKw < 0 || q.minPowerKw > 1000)) v.add('minPowerKw', 'Power must be 0–1000 kW');
  v.throwIfInvalid('Invalid search parameters.');
  return { ...q, radiusKm, page, pageSize, sort };
}

/** Connectors that satisfy the connector-level filters (type / power). */
function matchingConnectors(s: Station, q: StationSearchQuery): Connector[] {
  const types = q.connectorTypes?.length ? q.connectorTypes : null;
  const minKw = q.minPowerKw ?? 0;
  return s.connectors.filter((c) => (!types || types.includes(c.type)) && c.maxPowerKw >= minKw);
}

/** Station-level filters (everything except the radius). */
export function matchesFilters(s: Station, q: StationSearchQuery, now: Date): boolean {
  const text = q.text?.trim();
  if (text) {
    const hay = haystack(s);
    if (!normalizeText(text).split(/\s+/).every((token) => hay.includes(token))) return false;
  }
  const hasConnectorFilter = !!q.connectorTypes?.length || (q.minPowerKw ?? 0) > 0;
  const matching = matchingConnectors(s, q);
  if (hasConnectorFilter && matching.length === 0) return false;
  // "Available only" means at least one AVAILABLE connector among those matching the connector filters.
  if (q.availableOnly && !matching.some((c) => c.status === 'AVAILABLE')) return false;
  if (q.twentyFourSevenOnly && !s.openingHours.twentyFourSeven) return false;
  if (q.openNow && !isOpenAt(s.openingHours, now)) return false;
  if (q.vendorIds?.length && !q.vendorIds.includes(s.vendorId)) return false;
  if (q.amenities?.length && !q.amenities.every((a) => s.amenities.includes(a))) return false;
  if (q.minRating !== undefined && q.minRating > 0 && s.rating.average < q.minRating) return false;
  if (q.freeParkingOnly && s.parkingFee) return false;
  return true;
}

export function sortResults(items: StationSearchResult[], sort: NormalizedQuery['sort']): StationSearchResult[] {
  const byDistance = (a: StationSearchResult, b: StationSearchResult) => a.distanceKm - b.distanceKm || a.id.localeCompare(b.id);
  const cmp: Record<NormalizedQuery['sort'], (a: StationSearchResult, b: StationSearchResult) => number> = {
    DISTANCE: byDistance,
    POWER: (a, b) => b.maxPowerKw - a.maxPowerKw || byDistance(a, b),
    PRICE: (a, b) => {
      if (a.minPricePerKwh === null && b.minPricePerKwh === null) return byDistance(a, b);
      if (a.minPricePerKwh === null) return 1;
      if (b.minPricePerKwh === null) return -1;
      return a.minPricePerKwh - b.minPricePerKwh || byDistance(a, b);
    },
    RATING: (a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count || byDistance(a, b),
  };
  return items.slice().sort(cmp[sort]);
}

export function paginate<T>(items: T[], page: number, pageSize: number): Paginated<T> {
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total: items.length,
    hasMore: start + pageSize < items.length,
  };
}

/** Stations within the radius (bounding-box prefilter, then haversine) with their distance. */
export function withinRadius(stations: Station[], center: GeoPoint, radiusKm: number): { station: Station; distanceKm: number }[] {
  const box = boundingBox(center, radiusKm);
  const out: { station: Station; distanceKm: number }[] = [];
  for (const station of stations) {
    if (!isWithinBox(station.location, box)) continue;
    const distanceKm = haversineKm(center, station.location);
    if (distanceKm <= radiusKm) out.push({ station, distanceKm });
  }
  return out;
}

/** Full search over an already-visibility-filtered list of stations. */
export function runSearch(stations: Station[], query: NormalizedQuery, now: Date): Paginated<StationSearchResult> {
  const results = withinRadius(stations, query.center, query.radiusKm)
    .filter(({ station }) => matchesFilters(station, query, now))
    .map(({ station, distanceKm }) => toSearchResult(station, distanceKm, now));
  return paginate(sortResults(results, query.sort), query.page, query.pageSize);
}
