import { TERMS_VERSION, type AuthSession, type StationInput } from '@echargex/shared';
import { type INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

export type Http = ReturnType<typeof request>;

export const BLR = { lat: 12.9716, lng: 77.5946 };
export const DEMO_PASSWORD = 'Demo@1234';

export async function bootstrap(): Promise<{ app: INestApplication; http: Http }> {
  // Imported lazily so per-file env overrides (e.g. rate limits) apply before config validation.
  const { createApp } = await import('../src/app.factory');
  const app = await createApp();
  await app.init();
  return { app, http: request(app.getHttpServer()) };
}

export const uniq = (): string => randomUUID().slice(0, 8);
export const bearer = (token: string): [string, string] => ['Authorization', `Bearer ${token}`];

export async function login(http: Http, email: string, password = DEMO_PASSWORD): Promise<AuthSession> {
  const res = await http.post('/v1/auth/login').send({ email, password }).expect(200);
  return res.body as AuthSession;
}

export async function registerDriver(http: Http, overrides: Record<string, unknown> = {}): Promise<AuthSession> {
  const res = await http
    .post('/v1/auth/register')
    .send({ name: 'Test Driver', email: `driver.${uniq()}@example.com`, password: 'Secret123', ...overrides })
    .expect(201);
  return res.body as AuthSession;
}

export function vendorRegistration(overrides: { name?: string; taxId?: string } = {}) {
  const id = uniq();
  return {
    admin: { name: 'Vendor Admin', email: `vendor.${id}@example.com`, password: 'Vendor123' },
    company: {
      name: overrides.name ?? `Test Charge ${id}`,
      legalName: `Test Charge ${id} Pvt Ltd`,
      taxId: overrides.taxId ?? `29TEST${id.toUpperCase()}`.slice(0, 20),
      supportEmail: `support.${id}@example.com`,
      supportPhone: '+91 80 1234 5678',
      brandColor: '#123ABC',
      address: { line1: '1 Test Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
    },
    acceptedTermsVersion: TERMS_VERSION,
  };
}

export function stationInput(overrides: Partial<StationInput> = {}): StationInput {
  return {
    name: `E2E Station ${uniq()}`,
    description: 'Created by the e2e suite',
    address: {
      line1: '100 Residency Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560025',
      country: 'IN',
    },
    location: { lat: 12.9725, lng: 77.6011 },
    openingHours: { twentyFourSeven: true },
    amenities: ['CAFE', 'WIFI'],
    accessType: 'PUBLIC',
    parkingFee: false,
    photos: ['bundle://station-01'],
    connectors: [
      {
        type: 'CCS2',
        powerType: 'DC',
        maxPowerKw: 60,
        tariff: { currency: 'INR', pricePerKwh: 18 },
        status: 'OCCUPIED',
      },
      { type: 'TYPE2', powerType: 'AC_3_PHASE', maxPowerKw: 22, tariff: { currency: 'INR', pricePerKwh: 12 } },
    ],
    isPublished: true,
    ...overrides,
  };
}
