import type { GeoPoint, StationSearchQuery, UUID, VendorStatus } from '@echargex/shared';

/** Centralised, hierarchical query keys (invalidate by prefix). */
export const queryKeys = {
  stations: {
    all: ['stations'] as const,
    search: (q: StationSearchQuery) => ['stations', 'search', q] as const,
    detail: (id: UUID) => ['stations', 'detail', id] as const,
    detailFrom: (id: UUID, from?: GeoPoint) => ['stations', 'detail', id, from ? roundPoint(from) : null] as const,
    reviews: (id: UUID) => ['stations', 'reviews', id] as const,
  },
  vendors: {
    all: ['vendors'] as const,
    detail: (id: UUID) => ['vendors', 'detail', id] as const,
  },
  me: {
    all: ['me'] as const,
    profile: ['me', 'profile'] as const,
    favoriteIds: ['me', 'favorites', 'ids'] as const,
    favoriteStations: (from?: GeoPoint) => ['me', 'favorites', 'stations', from ? roundPoint(from) : null] as const,
  },
  vendorPortal: {
    all: ['vendorPortal'] as const,
    vendor: ['vendorPortal', 'vendor'] as const,
    dashboard: ['vendorPortal', 'dashboard'] as const,
    stations: ['vendorPortal', 'stations'] as const,
    station: (id: UUID) => ['vendorPortal', 'stations', id] as const,
    issues: ['vendorPortal', 'issues'] as const,
    reviews: ['vendorPortal', 'reviews'] as const,
    apiKeys: ['vendorPortal', 'apiKeys'] as const,
  },
  admin: {
    all: ['admin'] as const,
    vendors: (status?: VendorStatus) => ['admin', 'vendors', status ?? 'ALL'] as const,
    stats: ['admin', 'stats'] as const,
  },
};

/** Round to ~100 m so tiny GPS jitter doesn't create new cache entries. */
export function roundPoint(p: GeoPoint): GeoPoint {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
}
