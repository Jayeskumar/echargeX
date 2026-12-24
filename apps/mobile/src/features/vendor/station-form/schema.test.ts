import type { Station } from '@echargex/shared';

import { addPhotos, movePhoto } from './PhotoPicker';
import { maskTime } from './OpeningHoursEditor';
import {
  connectorSchema,
  emptyStationForm,
  fromStation,
  mapStationFieldErrors,
  maxPowerFor,
  newConnector,
  stationSchema,
  stationToInput,
  toStationInput,
  type ConnectorFormValues,
  type StationFormValues,
} from './schema';

jest.mock('expo-image-picker', () => ({}));

const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => i.path.join('.'));

const connector = (over: Partial<ConnectorFormValues> = {}): ConnectorFormValues => ({ ...newConnector('CCS2'), pricePerKwh: '18', ...over });

function validForm(over: Partial<StationFormValues> = {}): StationFormValues {
  return {
    ...emptyStationForm(),
    name: 'Voltaro Hub Indiranagar',
    address: { line1: '100 Feet Road', line2: '', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038', country: 'IN' },
    lat: '12.9784',
    lng: '77.6408',
    connectors: [connector()],
    ...over,
  };
}

describe('connector power rules', () => {
  it('caps power by power type', () => {
    expect(maxPowerFor('AC_1_PHASE')).toBe(22);
    expect(maxPowerFor('AC_3_PHASE')).toBe(43);
    expect(maxPowerFor('DC')).toBe(400);
  });

  it.each([
    ['DC 400 kW ok', { type: 'CCS2', powerType: 'DC', maxPowerKw: '400' }, []],
    ['DC 401 kW too high', { type: 'CCS2', powerType: 'DC', maxPowerKw: '401' }, ['maxPowerKw']],
    ['AC 1φ 22 kW ok', { type: 'TYPE2', powerType: 'AC_1_PHASE', maxPowerKw: '22' }, []],
    ['AC 1φ 23 kW too high', { type: 'TYPE2', powerType: 'AC_1_PHASE', maxPowerKw: '23' }, ['maxPowerKw']],
    ['AC 3φ 43 kW ok', { type: 'TYPE2', powerType: 'AC_3_PHASE', maxPowerKw: '43' }, []],
    ['AC 3φ 50 kW too high', { type: 'TYPE2', powerType: 'AC_3_PHASE', maxPowerKw: '50' }, ['maxPowerKw']],
    ['zero power', { maxPowerKw: '0' }, ['maxPowerKw']],
    ['not a number', { maxPowerKw: 'fast' }, ['maxPowerKw']],
  ] as const)('%s', (_label, over, expected) => {
    expect(paths(connectorSchema.safeParse(connector(over)))).toEqual(expected);
  });

  it('restricts the power type to those supported by the connector type', () => {
    // CCS2 is DC-only; TYPE1 is single-phase AC only.
    expect(paths(connectorSchema.safeParse(connector({ type: 'CCS2', powerType: 'AC_3_PHASE', maxPowerKw: '22' })))).toEqual(['powerType']);
    expect(paths(connectorSchema.safeParse(connector({ type: 'TYPE1', powerType: 'AC_3_PHASE', maxPowerKw: '11' })))).toEqual(['powerType']);
  });

  it('requires a non-negative tariff and validates optional fees', () => {
    expect(paths(connectorSchema.safeParse(connector({ pricePerKwh: '' })))).toEqual(['pricePerKwh']);
    expect(paths(connectorSchema.safeParse(connector({ pricePerKwh: '-1' })))).toEqual(['pricePerKwh']);
    expect(paths(connectorSchema.safeParse(connector({ pricePerKwh: '0' })))).toEqual([]);
    expect(paths(connectorSchema.safeParse(connector({ sessionFee: 'abc', idleFeePerMinute: '2' })))).toEqual(['sessionFee']);
    expect(paths(connectorSchema.safeParse(connector({ currency: 'RUPEES' })))).toEqual(['currency']);
  });
});

describe('stationSchema', () => {
  it('accepts a complete station', () => {
    expect(stationSchema.safeParse(validForm()).success).toBe(true);
  });

  it('validates coordinates and PIN', () => {
    expect(paths(stationSchema.safeParse(validForm({ lat: '95', lng: 'abc' }))).sort()).toEqual(['lat', 'lng']);
    expect(paths(stationSchema.safeParse(validForm({ address: { ...validForm().address, postalCode: '0560' } })))).toEqual(['address.postalCode']);
  });

  it('requires at least one connector and reports nested connector paths', () => {
    expect(paths(stationSchema.safeParse(validForm({ connectors: [] })))).toEqual(['connectors']);
    expect(paths(stationSchema.safeParse(validForm({ connectors: [connector(), connector({ maxPowerKw: '999' })] })))).toEqual(['connectors.1.maxPowerKw']);
  });

  it('validates per-day opening hours when not 24×7', () => {
    const hours = validForm().hours.map((h) => ({ ...h, enabled: false }));
    expect(paths(stationSchema.safeParse(validForm({ twentyFourSeven: false, hours })))).toEqual(['hours']);
    hours[0] = { ...hours[0]!, enabled: true, open: '9:00', close: '09:00' };
    hours[1] = { ...hours[1]!, enabled: true, open: '20:00', close: '20:00' };
    hours[2] = { ...hours[2]!, enabled: true, open: '20:00', close: '02:00' };
    hours[3] = { ...hours[3]!, enabled: true, open: '00:00', close: '24:00' };
    expect(paths(stationSchema.safeParse(validForm({ twentyFourSeven: false, hours })))).toEqual(['hours.0.open', 'hours.1.close']);
  });

  it('limits photos to 6', () => {
    const photos = Array.from({ length: 7 }, (_, i) => `bundle://station-0${i + 1}`);
    expect(paths(stationSchema.safeParse(validForm({ photos })))).toEqual(['photos']);
  });
});

describe('toStationInput', () => {
  it('maps form values exactly onto StationInput', () => {
    const values = validForm({
      description: '  ',
      phone: ' +91 80 1234 5678 ',
      amenities: ['CAFE', 'WIFI'],
      photos: ['bundle://station-03'],
      parkingFee: true,
      parkingNotes: ' ₹40/hr ',
      twentyFourSeven: false,
      hours: validForm().hours.map((h) => ({ ...h, enabled: h.weekday !== 0, open: '07:00', close: '23:30' })),
      connectors: [
        connector({ id: 'c1', evseId: 'IN*ECX*E1*1', maxPowerKw: '60', pricePerKwh: '18,5', sessionFee: '10', status: 'OCCUPIED' }),
        { ...newConnector('TYPE2'), powerType: 'AC_3_PHASE', maxPowerKw: '22', pricePerKwh: '12', currency: 'inr' },
      ],
      isPublished: false,
      lat: '12.97841234',
    });
    const input = toStationInput(values);
    expect(input).toMatchObject({
      name: 'Voltaro Hub Indiranagar',
      description: undefined,
      address: { line1: '100 Feet Road', line2: undefined, city: 'Bengaluru', state: 'Karnataka', postalCode: '560038', country: 'IN' },
      location: { lat: 12.978412, lng: 77.6408 },
      amenities: ['CAFE', 'WIFI'],
      accessType: 'PUBLIC',
      parkingFee: true,
      parkingNotes: '₹40/hr',
      phone: '+91 80 1234 5678',
      photos: ['bundle://station-03'],
      isPublished: false,
    });
    expect(input.openingHours.twentyFourSeven).toBe(false);
    expect(input.openingHours.periods).toHaveLength(6);
    expect(input.openingHours.periods?.find((p) => p.weekday === 0)).toBeUndefined();
    expect(input.openingHours.periods?.[0]).toEqual({ weekday: 1, open: '07:00', close: '23:30' });
    expect(input.connectors[0]).toEqual({
      id: 'c1',
      evseId: 'IN*ECX*E1*1',
      type: 'CCS2',
      powerType: 'DC',
      maxPowerKw: 60,
      tariff: { currency: 'INR', pricePerKwh: 18.5, pricePerMinute: undefined, sessionFee: 10, idleFeePerMinute: undefined },
      status: 'OCCUPIED',
    });
    expect(input.connectors[1]).toMatchObject({ id: undefined, type: 'TYPE2', powerType: 'AC_3_PHASE', maxPowerKw: 22, tariff: { currency: 'INR', pricePerKwh: 12 }, status: 'AVAILABLE' });
  });

  it('omits periods for 24×7 stations', () => {
    expect(toStationInput(validForm()).openingHours).toEqual({ twentyFourSeven: true });
  });

  it('round-trips an existing station through the form', () => {
    const station: Station = {
      id: 's1',
      vendorId: 'v1',
      vendorName: 'Voltaro',
      name: 'Voltaro Hub',
      description: 'Basement P2',
      address: { line1: '1 Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
      location: { lat: 12.97, lng: 77.59 },
      openingHours: { twentyFourSeven: false, periods: [{ weekday: 1, open: '08:00', close: '20:00' }] },
      amenities: ['CAFE'],
      accessType: 'CUSTOMERS_ONLY',
      parkingFee: false,
      photos: ['bundle://station-01'],
      connectors: [
        {
          id: 'c1',
          stationId: 's1',
          evseId: 'IN*ECX*E1*1',
          type: 'CCS2',
          powerType: 'DC',
          maxPowerKw: 120,
          status: 'AVAILABLE',
          tariff: { currency: 'INR', pricePerKwh: 21, idleFeePerMinute: 2 },
          lastStatusAt: '2026-12-01T00:00:00Z',
        },
      ],
      rating: { average: 4.5, count: 10 },
      isPublished: true,
      isVerified: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const form = fromStation(station);
    expect(form.hours.filter((h) => h.enabled)).toEqual([{ weekday: 1, enabled: true, open: '08:00', close: '20:00' }]);
    expect(stationSchema.safeParse(form).success).toBe(true);
    expect(toStationInput(form)).toEqual(stationToInput(station));
    expect(stationToInput(station, { isPublished: false }).isPublished).toBe(false);
  });
});

describe('mapStationFieldErrors', () => {
  it('maps API paths to form paths', () => {
    expect(
      mapStationFieldErrors([
        { field: 'connectors.0.maxPowerKw', message: 'Too high' },
        { field: 'connectors[1].tariff.pricePerKwh', message: 'Required' },
        { field: 'location.lat', message: 'Bad lat' },
        { field: 'address.postalCode', message: 'Bad PIN' },
        { field: 'name', message: 'Taken' },
        { field: 'openingHours.periods.0.open', message: 'Bad time' },
      ]),
    ).toEqual({
      mapped: [
        { field: 'connectors.0.maxPowerKw', message: 'Too high' },
        { field: 'connectors.1.pricePerKwh', message: 'Required' },
        { field: 'lat', message: 'Bad lat' },
        { field: 'address.postalCode', message: 'Bad PIN' },
        { field: 'name', message: 'Taken' },
      ],
      unmapped: ['Bad time'],
    });
  });
});

describe('form helpers', () => {
  it('masks time input', () => {
    expect(maskTime('8')).toBe('8');
    expect(maskTime('083')).toBe('08:3');
    expect(maskTime('0830')).toBe('08:30');
    expect(maskTime('08:30pm')).toBe('08:30');
  });
  it('adds, dedupes, caps and reorders photos', () => {
    expect(addPhotos(['a'], ['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
    expect(movePhoto(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(movePhoto(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});
