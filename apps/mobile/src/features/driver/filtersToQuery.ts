import { MAX_PAGE_SIZE, MAX_SEARCH_RADIUS_KM, type GeoPoint, type StationSearchQuery } from '@echargex/shared';

import type { StationFilters } from '@/stores/filters';

export interface QueryExtras {
  text?: string;
  page?: number;
  pageSize?: number;
  /** Overrides filters.radiusKm (e.g. text search uses a wider radius). */
  radiusKm?: number;
  /** Overrides filters.sort. */
  sort?: StationSearchQuery['sort'];
}

/**
 * Maps the driver's filter state to the API search contract.
 * Only non-default criteria are sent so that query keys stay small and cache hits stay high
 * (e.g. `availableOnly: false` and `availableOnly: undefined` mean the same thing).
 */
export function filtersToQuery(filters: StationFilters, center: GeoPoint, extras: QueryExtras = {}): StationSearchQuery {
  const query: StationSearchQuery = {
    center,
    radiusKm: clamp(extras.radiusKm ?? filters.radiusKm, 1, MAX_SEARCH_RADIUS_KM),
    sort: extras.sort ?? filters.sort,
    pageSize: clamp(extras.pageSize ?? 50, 1, MAX_PAGE_SIZE),
  };
  const text = extras.text?.trim();
  if (text) query.text = text;
  if (extras.page && extras.page > 1) query.page = extras.page;
  if (filters.connectorTypes.length) query.connectorTypes = [...filters.connectorTypes].sort();
  if (filters.minPowerKw > 0) query.minPowerKw = filters.minPowerKw;
  if (filters.availableOnly) query.availableOnly = true;
  if (filters.openNow) query.openNow = true;
  if (filters.twentyFourSevenOnly) query.twentyFourSevenOnly = true;
  if (filters.freeParkingOnly) query.freeParkingOnly = true;
  if (filters.minRating > 0) query.minRating = filters.minRating;
  if (filters.vendorIds.length) query.vendorIds = [...filters.vendorIds].sort();
  if (filters.amenities.length) query.amenities = [...filters.amenities].sort();
  return query;
}

/** Names of the active (non-default) filters — used for analytics. */
export function activeFilterNames(filters: StationFilters): string[] {
  const names: string[] = [];
  if (filters.connectorTypes.length) names.push('connector_types');
  if (filters.minPowerKw > 0) names.push('min_power');
  if (filters.availableOnly) names.push('available_only');
  if (filters.openNow) names.push('open_now');
  if (filters.twentyFourSevenOnly) names.push('twenty_four_seven');
  if (filters.freeParkingOnly) names.push('free_parking');
  if (filters.minRating > 0) names.push('min_rating');
  if (filters.vendorIds.length) names.push('operators');
  if (filters.amenities.length) names.push('amenities');
  return names;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
