import { DEFAULT_PAGE_SIZE, DEFAULT_SEARCH_RADIUS_KM } from '@echargex/shared';
import { escapeLike, normalizeSearchQuery, toDomainQuery } from './search-params';

describe('normalizeSearchQuery', () => {
  const center = { lat: 12.97, lng: 77.59 };

  it('applies contract defaults', () => {
    expect(normalizeSearchQuery({ center })).toEqual({
      center,
      radiusKm: DEFAULT_SEARCH_RADIUS_KM,
      text: undefined,
      connectorTypes: undefined,
      minPowerKw: undefined,
      availableOnly: false,
      openNow: false,
      twentyFourSevenOnly: false,
      vendorIds: undefined,
      amenities: undefined,
      minRating: undefined,
      freeParkingOnly: false,
      sort: 'DISTANCE',
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
  });

  it('clamps radius, page and pageSize', () => {
    const q = normalizeSearchQuery({ center, radiusKm: 1000, page: 0, pageSize: 5000 });
    expect(q).toMatchObject({ radiusKm: 200, page: 1, pageSize: 200 });
    expect(normalizeSearchQuery({ center, radiusKm: 0.001, pageSize: 0 })).toMatchObject({
      radiusKm: 0.1,
      pageSize: 1,
    });
  });

  it('de-duplicates arrays and drops empty filters', () => {
    const q = normalizeSearchQuery({
      center,
      connectorTypes: ['CCS2', 'CCS2', 'TYPE2'],
      amenities: [],
      vendorIds: ['a', 'a'],
      text: '   ',
      minPowerKw: 0,
      minRating: 0,
    });
    expect(q.connectorTypes).toEqual(['CCS2', 'TYPE2']);
    expect(q.amenities).toBeUndefined();
    expect(q.vendorIds).toEqual(['a']);
    expect(q.text).toBeUndefined();
    expect(q.minPowerKw).toBeUndefined();
    expect(q.minRating).toBeUndefined();
  });

  it('maps flat query DTOs to the domain query', () => {
    expect(toDomainQuery({ lat: 1, lng: 2, sort: 'PRICE', availableOnly: true })).toEqual({
      center: { lat: 1, lng: 2 },
      sort: 'PRICE',
      availableOnly: true,
    });
  });
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\');
  });
});
