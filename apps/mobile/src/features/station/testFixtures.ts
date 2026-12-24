import type { StationSearchResult } from '@echargex/shared';

/** Test-only factory for a realistic search result. */
export function makeStation(overrides: Partial<StationSearchResult> = {}): StationSearchResult {
  const now = new Date().toISOString();
  return {
    id: 'st-1',
    vendorId: 'v-1',
    vendorName: 'VoltGrid',
    name: 'VoltGrid Forum Mall',
    address: { line1: 'Hosur Road', city: 'Bengaluru', state: 'KA', postalCode: '560029', country: 'IN' },
    location: { lat: 12.9352, lng: 77.6101 },
    openingHours: { twentyFourSeven: true },
    amenities: ['CAFE', 'RESTROOM'],
    accessType: 'PUBLIC',
    parkingFee: false,
    photos: [],
    connectors: [
      {
        id: 'c-1',
        stationId: 'st-1',
        evseId: 'IN*VLT*E1*1',
        type: 'CCS2',
        powerType: 'DC',
        maxPowerKw: 60,
        status: 'AVAILABLE',
        tariff: { currency: 'INR', pricePerKwh: 18 },
        lastStatusAt: now,
      },
    ],
    rating: { average: 4.4, count: 23 },
    isPublished: true,
    isVerified: true,
    createdAt: now,
    updatedAt: now,
    distanceKm: 2.4,
    availability: { available: 3, occupied: 1, outOfService: 0, total: 4, status: 'AVAILABLE' },
    maxPowerKw: 60,
    minPricePerKwh: 18,
    currency: 'INR',
    isOpenNow: true,
    ...overrides,
  };
}
