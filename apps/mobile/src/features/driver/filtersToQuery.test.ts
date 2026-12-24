import { DEFAULT_FILTERS, type StationFilters } from '@/stores/filters';

import { activeFilterNames, filtersToQuery } from './filtersToQuery';
import { QUICK_FILTERS } from './quickFilters';

const center = { lat: 12.97, lng: 77.59 };

describe('filtersToQuery', () => {
  it('sends only radius, sort and page size for default filters', () => {
    expect(filtersToQuery(DEFAULT_FILTERS, center)).toEqual({ center, radiusKm: 25, sort: 'DISTANCE', pageSize: 50 });
  });

  it('maps every active filter to the search contract', () => {
    const filters: StationFilters = {
      connectorTypes: ['TYPE2', 'CCS2'],
      minPowerKw: 50,
      availableOnly: true,
      openNow: true,
      twentyFourSevenOnly: true,
      freeParkingOnly: true,
      minRating: 4,
      vendorIds: ['v2', 'v1'],
      amenities: ['WIFI', 'CAFE'],
      radiusKm: 10,
      sort: 'POWER',
    };
    expect(filtersToQuery(filters, center, { pageSize: 200, text: '  mall  ' })).toEqual({
      center,
      text: 'mall',
      radiusKm: 10,
      sort: 'POWER',
      pageSize: 200,
      // Arrays are sorted so equivalent selections share a cache key.
      connectorTypes: ['CCS2', 'TYPE2'],
      minPowerKw: 50,
      availableOnly: true,
      openNow: true,
      twentyFourSevenOnly: true,
      freeParkingOnly: true,
      minRating: 4,
      vendorIds: ['v1', 'v2'],
      amenities: ['CAFE', 'WIFI'],
    });
  });

  it('clamps radius and page size to API limits and lets extras override', () => {
    const q = filtersToQuery({ ...DEFAULT_FILTERS, radiusKm: 900 }, center, { pageSize: 5000, sort: 'RATING' });
    expect(q.radiusKm).toBe(200);
    expect(q.pageSize).toBe(200);
    expect(q.sort).toBe('RATING');
    expect(filtersToQuery(DEFAULT_FILTERS, center, { radiusKm: 0 }).radiusKm).toBe(1);
  });

  it('omits blank text and the first page', () => {
    const q = filtersToQuery(DEFAULT_FILTERS, center, { text: '   ', page: 1 });
    expect(q).not.toHaveProperty('text');
    expect(q).not.toHaveProperty('page');
    expect(filtersToQuery(DEFAULT_FILTERS, center, { page: 3 }).page).toBe(3);
  });

  it('names active filters for analytics', () => {
    expect(activeFilterNames(DEFAULT_FILTERS)).toEqual([]);
    expect(activeFilterNames({ ...DEFAULT_FILTERS, availableOnly: true, vendorIds: ['x'] })).toEqual(['available_only', 'operators']);
  });
});

describe('quick filters', () => {
  const byId = Object.fromEntries(QUICK_FILTERS.map((q) => [q.id, q]));

  it('toggles DC fast via the minimum power filter', () => {
    const on = { ...DEFAULT_FILTERS, ...byId.dcFast!.toggle(DEFAULT_FILTERS) };
    expect(on.minPowerKw).toBe(50);
    expect(byId.dcFast!.isActive(on)).toBe(true);
    expect(byId.dcFast!.toggle(on)).toEqual({ minPowerKw: 0 });
  });

  it('adds and removes connector types without touching others', () => {
    const start = { ...DEFAULT_FILTERS, connectorTypes: ['CHADEMO' as const] };
    const withCcs = { ...start, ...byId.ccs2!.toggle(start) };
    expect(withCcs.connectorTypes).toEqual(['CHADEMO', 'CCS2']);
    expect(byId.ccs2!.toggle(withCcs)).toEqual({ connectorTypes: ['CHADEMO'] });
  });

  it('maps boolean chips to their filter flags', () => {
    expect(byId.available!.toggle(DEFAULT_FILTERS)).toEqual({ availableOnly: true });
    expect(byId.open247!.toggle(DEFAULT_FILTERS)).toEqual({ twentyFourSevenOnly: true });
    expect(byId.freeParking!.toggle(DEFAULT_FILTERS)).toEqual({ freeParkingOnly: true });
  });
});
