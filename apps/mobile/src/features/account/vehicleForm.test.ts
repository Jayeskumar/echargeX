import type { Vehicle } from '@echargex/shared';

import { buildDiagnosticsReport, formatLogEntry, redact } from './diagnostics';
import { createProfileSchema, profileFormToRequest, userToProfileForm } from './profileSchema';
import { findCatalogMatch, searchCatalog, VEHICLE_CATALOG } from './vehicleCatalog';
import {
  catalogToFormPatch,
  createVehicleSchema,
  formValuesToVehicleInput,
  getPrimaryVehicle,
  parseBatteryKwh,
  toggleConnector,
  vehicleDisplayName,
  vehicleToFormValues,
  type VehicleFormValues,
} from './vehicleForm';

const nexon: Vehicle = {
  id: 'v1',
  make: 'Tata',
  model: 'Nexon EV',
  nickname: 'Blue',
  batteryKwh: 45,
  connectorTypes: ['TYPE2', 'CCS2'],
  isPrimary: true,
};

const form = (patch: Partial<VehicleFormValues> = {}): VehicleFormValues => ({
  make: 'Tata',
  model: 'Nexon EV',
  nickname: '',
  batteryKwh: '45',
  connectorTypes: ['CCS2'],
  isPrimary: false,
  ...patch,
});

describe('vehicle form mapping', () => {
  it('builds empty defaults; the first vehicle is primary', () => {
    expect(vehicleToFormValues(undefined, { hasOtherVehicles: false })).toEqual({
      make: '',
      model: '',
      nickname: '',
      batteryKwh: '',
      connectorTypes: [],
      isPrimary: true,
    });
    expect(vehicleToFormValues(undefined, { hasOtherVehicles: true }).isPrimary).toBe(false);
  });

  it('maps an existing vehicle to form values and back without loss', () => {
    const values = vehicleToFormValues(nexon, { hasOtherVehicles: true });
    expect(values).toEqual({ make: 'Tata', model: 'Nexon EV', nickname: 'Blue', batteryKwh: '45', connectorTypes: ['TYPE2', 'CCS2'], isPrimary: true });
    const { id: _id, ...rest } = nexon;
    // Connector order is normalised to the canonical CONNECTOR_TYPES order.
    expect(formValuesToVehicleInput(values)).toEqual({ ...rest, connectorTypes: ['CCS2', 'TYPE2'] });
  });

  it('trims text, drops empty optionals and parses decimal commas', () => {
    expect(formValuesToVehicleInput(form({ make: ' MG ', model: ' ZS EV ', nickname: '  ', batteryKwh: '50,34' }))).toEqual({
      make: 'MG',
      model: 'ZS EV',
      batteryKwh: 50.3,
      connectorTypes: ['CCS2'],
      isPrimary: false,
    });
    expect(formValuesToVehicleInput(form({ batteryKwh: '' }))).not.toHaveProperty('batteryKwh');
  });

  it('parses battery input', () => {
    expect(parseBatteryKwh('')).toBeNull();
    expect(parseBatteryKwh(' 60.5 ')).toBe(60.5);
    expect(parseBatteryKwh('12kWh')).toBeNaN();
  });

  it('validates required fields, battery range and connectors', () => {
    const schema = createVehicleSchema();
    expect(schema.safeParse(form()).success).toBe(true);
    const r = schema.safeParse(form({ make: ' ', batteryKwh: '400', connectorTypes: [] }));
    const fields = (r.error?.issues ?? []).map((i) => i.path.join('.'));
    expect(fields).toEqual(expect.arrayContaining(['make', 'batteryKwh', 'connectorTypes']));
    expect(schema.safeParse(form({ batteryKwh: '0' })).success).toBe(false);
    expect(schema.safeParse(form({ batteryKwh: 'abc' })).success).toBe(false);
    expect(schema.safeParse(form({ batteryKwh: '' })).success).toBe(true);
  });

  it('applies a catalogue pick without touching nickname/primary', () => {
    const ola = VEHICLE_CATALOG.find((v) => v.id === 'ola-s1-pro');
    expect(ola).toBeDefined();
    expect(catalogToFormPatch(ola!)).toEqual({ make: 'Ola', model: 'S1 Pro', batteryKwh: '4', connectorTypes: ['TYPE2', 'BHARAT_AC001'] });
  });

  it('toggles connectors immutably', () => {
    const list = ['CCS2'] as const;
    expect(toggleConnector(list, 'TYPE2')).toEqual(['CCS2', 'TYPE2']);
    expect(toggleConnector(list, 'CCS2')).toEqual([]);
    expect(list).toEqual(['CCS2']);
  });

  it('resolves the primary vehicle and display names', () => {
    expect(getPrimaryVehicle({ vehicles: [{ ...nexon, isPrimary: false, id: 'a' }, nexon] })?.id).toBe('v1');
    expect(getPrimaryVehicle({ vehicles: [{ ...nexon, isPrimary: false }] })?.id).toBe('v1');
    expect(getPrimaryVehicle({ vehicles: [] })).toBeUndefined();
    expect(vehicleDisplayName(nexon)).toBe('Blue');
    expect(vehicleDisplayName({ make: 'Kia', model: 'EV6' })).toBe('Kia EV6');
  });
});

describe('vehicle catalogue', () => {
  it('contains the popular Indian EVs with connector defaults', () => {
    for (const name of ['Nexon EV', 'Punch EV', 'Tiago EV', 'ZS EV', 'Comet EV', 'XUV400', 'BE 6', 'Creta Electric', 'Atto 3', 'EV6', 'S1 Pro', '450X']) {
      expect(VEHICLE_CATALOG.some((v) => v.model === name)).toBe(true);
    }
    expect(VEHICLE_CATALOG.every((v) => v.connectorTypes.length > 0 && v.batteryKwh > 0)).toBe(true);
    expect(new Set(VEHICLE_CATALOG.map((v) => v.id)).size).toBe(VEHICLE_CATALOG.length);
  });
  it('searches case/space/accent-insensitively', () => {
    expect(searchCatalog('nexon').map((v) => v.id)).toEqual(['tata-nexon-ev']);
    expect(searchCatalog('tata punch').map((v) => v.id)).toEqual(['tata-punch-ev']);
    expect(searchCatalog('ec3').map((v) => v.id)).toEqual(['citroen-ec3']);
    expect(searchCatalog('t')).toEqual([]);
    expect(findCatalogMatch('mahindra', 'be6')?.id).toBe('mahindra-be6');
  });
});

describe('profile form mapping', () => {
  const user = { name: 'Asha Raman', phone: '+919876543210' };
  it('formats the stored phone for editing', () => {
    expect(userToProfileForm(user)).toEqual({ name: 'Asha Raman', phone: '+91 98765 43210' });
  });
  it('sends only changed fields with a normalised phone', () => {
    expect(profileFormToRequest({ name: 'Asha Raman', phone: '+91 98765 43210' }, user)).toEqual({});
    expect(profileFormToRequest({ name: ' Asha R ', phone: '9123456780' }, user)).toEqual({ name: 'Asha R', phone: '+919123456780' });
    expect(profileFormToRequest({ name: 'Asha Raman', phone: '' }, user)).toEqual({ phone: '' });
  });
  it('validates name and phone', () => {
    const schema = createProfileSchema();
    expect(schema.safeParse({ name: 'A', phone: '' }).success).toBe(false);
    expect(schema.safeParse({ name: 'Asha', phone: '123' }).success).toBe(false);
    expect(schema.safeParse({ name: 'Asha', phone: '' }).success).toBe(true);
  });
});

describe('diagnostics formatting', () => {
  it('redacts secrets', () => {
    expect(redact('{"accessToken":"abc.def","x":1}')).toBe('{"accessToken":"[redacted]","x":1}');
    expect(redact('Authorization: Bearer eyJhbGciOi.x.y')).not.toContain('eyJ');
    expect(redact('password=hunter2 ok')).toBe('password="[redacted]" ok');
  });
  it('formats entries and builds a report', () => {
    const entry = { ts: '2026-12-21T10:11:12.345Z', level: 'warn' as const, scope: 'api', message: 'Slow', data: { ms: 900 } };
    expect(formatLogEntry(entry)).toBe('10:11:12.345 WARN  [api] Slow {"ms":900}');
    expect(formatLogEntry({ ...entry, data: new Error('boom') })).toContain('Error: boom');
    const report = buildDiagnosticsReport([{ label: 'API mode', value: 'mock' }], [entry]);
    expect(report).toContain('API mode: mock');
    expect(report).toContain('[api] Slow');
  });
});
