import type { Amenity, ConnectorType, StationSort, UUID } from '@echargex/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { zustandStorage } from './storage';

/** Driver discovery filters (persisted so the app reopens with the user's last filters). */
export interface StationFilters {
  connectorTypes: ConnectorType[];
  minPowerKw: number;
  availableOnly: boolean;
  openNow: boolean;
  twentyFourSevenOnly: boolean;
  freeParkingOnly: boolean;
  minRating: number;
  vendorIds: UUID[];
  amenities: Amenity[];
  radiusKm: number;
  sort: StationSort;
}

export const DEFAULT_FILTERS: StationFilters = {
  connectorTypes: [],
  minPowerKw: 0,
  availableOnly: false,
  openNow: false,
  twentyFourSevenOnly: false,
  freeParkingOnly: false,
  minRating: 0,
  vendorIds: [],
  amenities: [],
  radiusKm: 25,
  sort: 'DISTANCE',
};

interface FiltersState {
  filters: StationFilters;
  setFilters(patch: Partial<StationFilters>): void;
  toggleConnectorType(t: ConnectorType): void;
  reset(): void;
}

export const useFiltersStore = create<FiltersState>()(
  persist(
    (set) => ({
      filters: DEFAULT_FILTERS,
      setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
      toggleConnectorType: (t) =>
        set((s) => {
          const has = s.filters.connectorTypes.includes(t);
          return {
            filters: {
              ...s.filters,
              connectorTypes: has ? s.filters.connectorTypes.filter((x) => x !== t) : [...s.filters.connectorTypes, t],
            },
          };
        }),
      reset: () => set({ filters: DEFAULT_FILTERS }),
    }),
    { name: 'ecx.filters', version: 1, storage: zustandStorage },
  ),
);

/** Number of non-default filters (for the "Filters (3)" badge). */
export function countActiveFilters(f: StationFilters): number {
  let n = 0;
  if (f.connectorTypes.length) n++;
  if (f.minPowerKw > 0) n++;
  if (f.availableOnly) n++;
  if (f.openNow) n++;
  if (f.twentyFourSevenOnly) n++;
  if (f.freeParkingOnly) n++;
  if (f.minRating > 0) n++;
  if (f.vendorIds.length) n++;
  if (f.amenities.length) n++;
  if (f.radiusKm !== DEFAULT_FILTERS.radiusKm) n++;
  return n;
}
