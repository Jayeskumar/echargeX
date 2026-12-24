import { type StationInput } from '@echargex/shared';
import { StationCommandsService, toStationValues } from './station-commands.service';

const input = (over: Partial<StationInput> = {}): StationInput => ({
  name: 'Hub',
  address: { line1: 'x', city: 'c', state: 's', postalCode: '560001', country: 'in' },
  location: { lat: 1, lng: 2 },
  openingHours: { twentyFourSeven: true, periods: [{ weekday: 1, open: '08:00', close: '09:00' }] },
  amenities: ['CAFE', 'CAFE'],
  accessType: 'PUBLIC',
  parkingFee: false,
  photos: [],
  connectors: [{ type: 'CCS2', powerType: 'DC', maxPowerKw: 60, tariff: { currency: 'INR', pricePerKwh: 18 } }],
  isPublished: true,
  ...over,
});

describe('StationCommandsService (policy)', () => {
  const db = { transaction: jest.fn() };
  const service = new StationCommandsService(
    db as never,
    {} as never,
    {} as never,
    {} as never,
    { get: () => 'Asia/Kolkata' } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('forbids publishing for vendors that are not APPROVED', async () => {
    await expect(
      service.create({ id: 'v', status: 'PENDING' }, input(), { type: 'USER', id: 'u' }),
    ).rejects.toMatchObject({ code: 'VENDOR_NOT_APPROVED' });
    await expect(
      service.replace({ id: 'v', status: 'PENDING' }, 's', input(), { type: 'USER', id: 'u' }),
    ).rejects.toMatchObject({ code: 'VENDOR_NOT_APPROVED' });
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('rejects duplicate EVSE ids within one station with a dot-path error', async () => {
    const conn = {
      type: 'CCS2' as const,
      powerType: 'DC' as const,
      maxPowerKw: 60,
      tariff: { currency: 'INR', pricePerKwh: 18 },
      evseId: 'IN*X*1',
    };
    await expect(
      service.create({ id: 'v', status: 'APPROVED' }, input({ connectors: [conn, conn] }), { type: 'SYSTEM' }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'connectors.1.evseId', message: expect.any(String) }],
    });
  });

  it('normalises station values (24/7 drops periods, upper-cases country, de-dupes amenities)', () => {
    const v = toStationValues(input(), 'Asia/Kolkata');
    expect(v.openingHours).toEqual({ twentyFourSeven: true });
    expect(v.country).toBe('IN');
    expect(v.amenities).toEqual(['CAFE']);
    expect(v.description).toBeNull();
  });
});
