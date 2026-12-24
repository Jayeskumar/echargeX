import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_SEARCH_RADIUS_KM,
  MAX_PAGE_SIZE,
  MAX_SEARCH_RADIUS_KM,
  type Amenity,
  type ConnectorType,
  type GeoPoint,
  type StationSearchQuery,
  type StationSort,
} from '@echargex/shared';
import { type StationSearchQueryDto } from './dto/search-query.dto';

/** Fully-defaulted, clamped and de-duplicated search parameters consumed by the repository. */
export interface NormalizedSearch {
  center: GeoPoint;
  radiusKm: number;
  text?: string;
  connectorTypes?: ConnectorType[];
  minPowerKw?: number;
  availableOnly: boolean;
  openNow: boolean;
  twentyFourSevenOnly: boolean;
  vendorIds?: string[];
  amenities?: Amenity[];
  minRating?: number;
  freeParkingOnly: boolean;
  sort: StationSort;
  page: number;
  pageSize: number;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const uniq = <T>(arr: T[] | undefined): T[] | undefined => {
  if (!arr?.length) return undefined;
  return [...new Set(arr)];
};

export function toDomainQuery(dto: StationSearchQueryDto): StationSearchQuery {
  const { lat, lng, ...rest } = dto;
  return { center: { lat, lng }, ...rest };
}

export function normalizeSearchQuery(q: StationSearchQuery): NormalizedSearch {
  const text = q.text?.trim().slice(0, 100);
  return {
    center: q.center,
    radiusKm: clamp(q.radiusKm ?? DEFAULT_SEARCH_RADIUS_KM, 0.1, MAX_SEARCH_RADIUS_KM),
    text: text ? text : undefined,
    connectorTypes: uniq(q.connectorTypes),
    minPowerKw: q.minPowerKw && q.minPowerKw > 0 ? q.minPowerKw : undefined,
    availableOnly: q.availableOnly === true,
    openNow: q.openNow === true,
    twentyFourSevenOnly: q.twentyFourSevenOnly === true,
    vendorIds: uniq(q.vendorIds),
    amenities: uniq(q.amenities),
    minRating: q.minRating && q.minRating > 0 ? clamp(q.minRating, 0, 5) : undefined,
    freeParkingOnly: q.freeParkingOnly === true,
    sort: q.sort ?? 'DISTANCE',
    page: Math.max(1, Math.floor(q.page ?? 1)),
    pageSize: clamp(Math.floor(q.pageSize ?? DEFAULT_PAGE_SIZE), 1, MAX_PAGE_SIZE),
  };
}

/** Escapes LIKE/ILIKE wildcards so user text is matched literally. */
export const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);
