import type { BookingStatus, GeoPoint, ServiceSearchQuery, StationSearchQuery, UUID, VendorStatus } from '@echargex/shared';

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
    services: ['vendorPortal', 'services'] as const,
    bookingsAll: ['vendorPortal', 'bookings'] as const,
    bookings: (status?: BookingStatus) => ['vendorPortal', 'bookings', status ?? 'ALL'] as const,
    earningsAll: ['vendorPortal', 'earnings'] as const,
    earnings: (days: number) => ['vendorPortal', 'earnings', days] as const,
    payouts: ['vendorPortal', 'payouts'] as const,
    payoutAccount: ['vendorPortal', 'payoutAccount'] as const,
  },
  admin: {
    all: ['admin'] as const,
    vendorsAll: ['admin', 'vendors'] as const,
    vendors: (status?: VendorStatus) => ['admin', 'vendors', status ?? 'ALL'] as const,
    stats: ['admin', 'stats'] as const,
    revenueAll: ['admin', 'revenue'] as const,
    revenue: (days: number) => ['admin', 'revenue', days] as const,
  },
  // Super app (commerce)
  commissionPlans: ['commissionPlans'] as const,
  services: {
    all: ['services'] as const,
    searchAll: ['services', 'search'] as const,
    search: (q: ServiceSearchQuery) => ['services', 'search', q] as const,
    detail: (id: UUID) => ['services', 'detail', id] as const,
    reviews: (id: UUID) => ['services', 'reviews', id] as const,
  },
  wallet: {
    all: ['wallet'] as const,
    summary: ['wallet', 'summary'] as const,
    transactions: ['wallet', 'transactions'] as const,
  },
  sessions: {
    all: ['sessions'] as const,
    active: ['sessions', 'active'] as const,
    list: ['sessions', 'list'] as const,
    detail: (id: UUID) => ['sessions', 'detail', id] as const,
  },
  bookings: {
    all: ['bookings'] as const,
    list: ['bookings', 'list'] as const,
    detail: (id: UUID) => ['bookings', 'detail', id] as const,
  },
};

/** Round to ~100 m so tiny GPS jitter doesn't create new cache entries. */
export function roundPoint(p: GeoPoint): GeoPoint {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
}
