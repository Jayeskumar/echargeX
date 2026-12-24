import type { StationFilters } from '@/stores/filters';

export type QuickFilterId = 'available' | 'dcFast' | 'ccs2' | 'type2' | 'open247' | 'freeParking';

export interface QuickFilter {
  id: QuickFilterId;
  /** i18n key in the `driver` namespace. */
  labelKey: `quickFilters.${QuickFilterId}`;
  icon: string;
  isActive(filters: StationFilters): boolean;
  /** Patch that toggles the filter given the current state. */
  toggle(filters: StationFilters): Partial<StationFilters>;
}

const DC_FAST_KW = 50;

const toggleConnector = (filters: StationFilters, type: 'CCS2' | 'TYPE2'): Partial<StationFilters> => ({
  connectorTypes: filters.connectorTypes.includes(type)
    ? filters.connectorTypes.filter((c) => c !== type)
    : [...filters.connectorTypes, type],
});

/** One-tap filters shown above the map. All are bound to the persisted filter store. */
export const QUICK_FILTERS: readonly QuickFilter[] = [
  {
    id: 'available',
    labelKey: 'quickFilters.available',
    icon: 'check-circle-outline',
    isActive: (f) => f.availableOnly,
    toggle: (f) => ({ availableOnly: !f.availableOnly }),
  },
  {
    id: 'dcFast',
    labelKey: 'quickFilters.dcFast',
    icon: 'lightning-bolt',
    isActive: (f) => f.minPowerKw >= DC_FAST_KW,
    toggle: (f) => ({ minPowerKw: f.minPowerKw >= DC_FAST_KW ? 0 : DC_FAST_KW }),
  },
  {
    id: 'ccs2',
    labelKey: 'quickFilters.ccs2',
    icon: 'ev-plug-ccs2',
    isActive: (f) => f.connectorTypes.includes('CCS2'),
    toggle: (f) => toggleConnector(f, 'CCS2'),
  },
  {
    id: 'type2',
    labelKey: 'quickFilters.type2',
    icon: 'ev-plug-type2',
    isActive: (f) => f.connectorTypes.includes('TYPE2'),
    toggle: (f) => toggleConnector(f, 'TYPE2'),
  },
  {
    id: 'open247',
    labelKey: 'quickFilters.open247',
    icon: 'clock-outline',
    isActive: (f) => f.twentyFourSevenOnly,
    toggle: (f) => ({ twentyFourSevenOnly: !f.twentyFourSevenOnly }),
  },
  {
    id: 'freeParking',
    labelKey: 'quickFilters.freeParking',
    icon: 'parking',
    isActive: (f) => f.freeParkingOnly,
    toggle: (f) => ({ freeParkingOnly: !f.freeParkingOnly }),
  },
];

/** Cities offered as quick suggestions on the search screen. */
export const SUGGESTED_CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Chennai', 'Pune', 'Hyderabad'] as const;

/** Radius options for the filter sheet (km). */
export const RADIUS_OPTIONS = [5, 10, 25, 50, 100] as const;

/** Minimum rating options for the filter sheet. */
export const RATING_OPTIONS = [0, 3, 4, 4.5] as const;
