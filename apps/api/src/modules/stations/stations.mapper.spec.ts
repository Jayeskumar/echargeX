import { type ConnectorRow } from '../../database/schema';
import { groupConnectors, toConnector, toSearchResult, type StationSearchRecord } from './stations.mapper';

const now = new Date('2026-12-21T10:00:00Z');
const record: StationSearchRecord = {
  id: 's1',
  vendorId: 'v1',
  vendorName: 'Voltaro',
  name: 'Hub',
  description: null,
  addressLine1: '1 Road',
  addressLine2: null,
  city: 'Bengaluru',
  state: 'KA',
  postalCode: '560001',
  country: 'IN',
  lat: 12.9,
  lng: 77.5,
  timeZone: 'Asia/Kolkata',
  openingHours: { twentyFourSeven: true },
  amenities: ['CAFE'],
  accessType: 'PUBLIC',
  parkingFee: false,
  parkingNotes: null,
  phone: null,
  photos: [],
  ratingAvg: 4.26,
  ratingCount: 12,
  isPublished: true,
  isVerified: true,
  createdAt: now,
  updatedAt: now,
  distanceKm: 3.14159,
  isOpenNow: true,
};

const connector = (over: Partial<ConnectorRow>): ConnectorRow => ({
  id: 'c',
  stationId: 's1',
  evseId: 'IN*VLT*E1*1',
  type: 'CCS2',
  powerType: 'DC',
  maxPowerKw: 60,
  status: 'AVAILABLE',
  currency: 'INR',
  pricePerKwh: 18,
  pricePerMinute: null,
  sessionFee: null,
  idleFeePerMinute: null,
  position: 0,
  lastStatusAt: now,
  createdAt: now,
  updatedAt: now,
  ...over,
});

describe('stations.mapper', () => {
  it('maps tariffs, omitting absent optional prices', () => {
    expect(toConnector(connector({ sessionFee: 10 })).tariff).toEqual({
      currency: 'INR',
      pricePerKwh: 18,
      sessionFee: 10,
    });
  });

  it('builds search results with availability, power, cheapest price and rounding', () => {
    const conns = [
      connector({ id: 'a', status: 'OCCUPIED', maxPowerKw: 120, pricePerKwh: 24 }),
      connector({
        id: 'b',
        status: 'RESERVED',
        type: 'TYPE2',
        powerType: 'AC_3_PHASE',
        maxPowerKw: 22,
        pricePerKwh: 11.5,
      }),
      connector({ id: 'c', status: 'OUT_OF_SERVICE' }),
    ].map(toConnector);
    const r = toSearchResult(record, conns);
    expect(r.availability).toEqual({ available: 0, occupied: 2, outOfService: 1, total: 3, status: 'BUSY' });
    expect(r.maxPowerKw).toBe(120);
    expect(r.minPricePerKwh).toBe(11.5);
    expect(r.currency).toBe('INR');
    expect(r.distanceKm).toBe(3.14);
    expect(r.rating).toEqual({ average: 4.3, count: 12 });
    expect(r).not.toHaveProperty('description', null);
    expect(r.description).toBeUndefined();
    expect(r.address.line2).toBeUndefined();
  });

  it('reports OFFLINE when every connector is out of service and UNKNOWN when there are none', () => {
    expect(toSearchResult(record, [toConnector(connector({ status: 'OUT_OF_SERVICE' }))]).availability.status).toBe(
      'OFFLINE',
    );
    const empty = toSearchResult(record, []);
    expect(empty.availability.status).toBe('UNKNOWN');
    expect(empty.minPricePerKwh).toBeNull();
    expect(empty.currency).toBeNull();
    expect(empty.maxPowerKw).toBe(0);
  });

  it('groups connectors by station preserving order', () => {
    const map = groupConnectors([
      connector({ id: '1' }),
      connector({ id: '2', stationId: 's2' }),
      connector({ id: '3' }),
    ]);
    expect(map.get('s1')!.map((c) => c.id)).toEqual(['1', '3']);
    expect(map.get('s2')!.map((c) => c.id)).toEqual(['2']);
  });
});
