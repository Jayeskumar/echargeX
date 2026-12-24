import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RegisterVendorDto } from '../../modules/auth/dto/auth.dto';
import { StationInputDto } from '../../modules/stations/dto/station-input.dto';
import { flattenValidationErrors } from './validation';

const fieldsOf = <T extends object>(cls: new () => T, plain: unknown): string[] =>
  flattenValidationErrors(validateSync(plainToInstance(cls, plain) as object)).map((e) => e.field);

describe('validation dot paths', () => {
  it('reports nested array errors as connectors.<i>.<field>', () => {
    const fields = fieldsOf(StationInputDto, {
      name: 'Hub',
      address: { line1: 'x', city: 'c', state: 's', postalCode: '560001', country: 'IN' },
      location: { lat: 95, lng: 0 },
      openingHours: { twentyFourSeven: false, periods: [{ weekday: 9, open: '25:00', close: '10:00' }] },
      amenities: ['CAFE', 'SPA'],
      accessType: 'PUBLIC',
      parkingFee: false,
      photos: ['javascript:alert(1)'],
      connectors: [{ type: 'CCS2', powerType: 'DC', maxPowerKw: 0, tariff: { currency: 'XYZ1', pricePerKwh: -1 } }],
      isPublished: true,
    });
    expect(fields).toEqual(
      expect.arrayContaining([
        'location.lat',
        'openingHours.periods.0.weekday',
        'openingHours.periods.0.open',
        'amenities',
        'photos',
        'connectors.0.maxPowerKw',
        'connectors.0.tariff.currency',
        'connectors.0.tariff.pricePerKwh',
      ]),
    );
  });

  it('reports vendor registration errors as company.<field> / admin.<field>', () => {
    const fields = fieldsOf(RegisterVendorDto, {
      admin: { name: 'A', email: 'not-an-email', password: 'short' },
      company: {
        name: 'Co',
        legalName: 'Co Ltd',
        taxId: 'x',
        supportEmail: 'a@b.co',
        supportPhone: '+91 80 1234 5678',
        address: {},
      },
      acceptedTermsVersion: '2026-12-01',
    });
    expect(fields).toEqual(
      expect.arrayContaining(['admin.name', 'admin.email', 'admin.password', 'company.taxId', 'company.address.line1']),
    );
  });
});
