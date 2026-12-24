/**
 * Contract tests: the app-shell form mappers against the real on-device mock backend.
 * Verifies that what the screens send is accepted, and that server errors map back onto form fields.
 */
import type { AuthTokens } from '@echargex/shared';

import { ApiError, getErrorMessage } from '@/api/errors';
import { createMockBackend, type KeyValueStorage } from '@/api/mock';
import type { AuthBridge } from '@/api/types';
import { DEMO_ACCOUNTS } from '@/features/auth/demoAccounts';
import { applyServerFieldErrors } from '@/features/auth/formErrors';
import { toRegisterRequest } from '@/features/auth/schemas';

import { profileFormToRequest, userToProfileForm } from './profileSchema';
import { formValuesToVehicleInput, formValuesToVehicleUpdate, getPrimaryVehicle, type VehicleFormValues } from './vehicleForm';

jest.mock('@/services/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

function setup() {
  const map = new Map<string, string>();
  const storage: KeyValueStorage = {
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getAllKeys: async () => [...map.keys()],
  };
  const state: { tokens: AuthTokens | null } = { tokens: null };
  const bridge: AuthBridge = {
    getAccessToken: () => state.tokens?.accessToken ?? null,
    getRefreshToken: () => state.tokens?.refreshToken ?? null,
    onTokensRefreshed: (t) => {
      state.tokens = t;
    },
    onSessionExpired: () => {
      state.tokens = null;
    },
  };
  const { api } = createMockBackend(bridge, { latencyMs: 0, storage, liveStatusDrift: false, persistDebounceMs: 0 });
  return { api, state };
}

const vehicle = (patch: Partial<VehicleFormValues> = {}): VehicleFormValues => ({
  make: 'Tata',
  model: 'Nexon EV',
  nickname: 'Blue',
  batteryKwh: '45',
  connectorTypes: ['CCS2', 'TYPE2'],
  isPrimary: false,
  ...patch,
});

describe('app shell ↔ mock backend contract', () => {
  it('signs in every demo account with the role the demo card advertises', async () => {
    const { api } = setup();
    for (const account of DEMO_ACCOUNTS) {
      const session = await api.auth.login({ email: account.email, password: account.password });
      expect(session.user.role).toBe(account.role);
    }
  });

  it('rejects wrong credentials with a friendly message', async () => {
    const { api } = setup();
    const err = await api.auth.login({ email: 'driver@echargex.demo', password: 'wrong-pass1' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('UNAUTHENTICATED');
    expect(getErrorMessage(err)).toMatch(/incorrect/i);
  });

  it('registers a driver from sign-up form values and maps a duplicate email onto the email field', async () => {
    const { api } = setup();
    const req = toRegisterRequest({
      name: 'Priya Sharma',
      email: ' Priya@Example.com',
      phone: '98765 43210',
      password: 'Charge2026',
      confirmPassword: 'Charge2026',
      acceptTerms: true,
    });
    const session = await api.auth.registerDriver(req);
    expect(session.user).toMatchObject({ role: 'DRIVER', email: 'priya@example.com', phone: '+919876543210', name: 'Priya Sharma' });

    const dup = await api.auth.registerDriver(req).catch((e: unknown) => e);
    expect((dup as ApiError).code).toBe('CONFLICT');
    const setError = jest.fn();
    expect(applyServerFieldErrors(dup, setError, ['name', 'email', 'phone', 'password'])).toBe(true);
    expect(setError).toHaveBeenCalledWith('email', expect.objectContaining({ type: 'server' }), { shouldFocus: true });
  });

  it('maps server validation errors (dot paths) onto sign-in fields', async () => {
    const { api } = setup();
    const err = await api.auth.login({ email: 'not-an-email', password: '' }).catch((e: unknown) => e);
    expect((err as ApiError).code).toBe('VALIDATION_FAILED');
    const setError = jest.fn();
    applyServerFieldErrors(err, setError, ['email', 'password']);
    expect(setError.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('password reset never reveals whether an account exists', async () => {
    const { api } = setup();
    await expect(api.auth.requestPasswordReset('nobody@example.com')).resolves.toBeUndefined();
  });

  it('updates the profile with only changed fields and can clear the phone', async () => {
    const { api, state } = setup();
    const session = await api.auth.login({ email: 'driver@echargex.demo', password: DEMO_ACCOUNTS[0]!.password });
    state.tokens = session.tokens;
    const form = userToProfileForm(session.user);
    const updated = await api.me.updateProfile(profileFormToRequest({ ...form, name: 'Asha Driver', phone: '9123456780' }, session.user));
    expect(updated).toMatchObject({ name: 'Asha Driver', phone: '+919123456780' });
    const cleared = await api.me.updateProfile(profileFormToRequest({ name: 'Asha Driver', phone: '' }, updated));
    expect(cleared.phone).toBeUndefined();
  });

  it('manages vehicles: first is primary, primary switches, nickname clears, removal re-elects primary', async () => {
    const { api, state } = setup();
    const session = await api.auth.registerDriver({ name: 'EV Owner', email: 'owner@example.com', password: 'Charge2026' });
    state.tokens = session.tokens;

    const first = await api.me.addVehicle(formValuesToVehicleInput(vehicle({ isPrimary: true })));
    expect(first).toMatchObject({ make: 'Tata', model: 'Nexon EV', nickname: 'Blue', batteryKwh: 45, connectorTypes: ['CCS2', 'TYPE2'], isPrimary: true });

    const second = await api.me.addVehicle(formValuesToVehicleInput(vehicle({ make: 'Ola', model: 'S1 Pro', nickname: '', batteryKwh: '4', connectorTypes: ['TYPE2', 'BHARAT_AC001'], isPrimary: true })));
    let me = await api.auth.me();
    expect(getPrimaryVehicle(me)?.id).toBe(second.id);
    expect(me.vehicles.filter((v) => v.isPrimary)).toHaveLength(1);

    await api.me.updateVehicle(first.id, formValuesToVehicleUpdate(vehicle({ nickname: '  ', isPrimary: false })));
    me = await api.auth.me();
    expect(me.vehicles.find((v) => v.id === first.id)?.nickname).toBeUndefined();

    await api.me.removeVehicle(second.id);
    me = await api.auth.me();
    expect(getPrimaryVehicle(me)?.id).toBe(first.id);
  });

  it('reports vehicle validation errors on form fields', async () => {
    const { api, state } = setup();
    const session = await api.auth.login({ email: 'driver@echargex.demo', password: DEMO_ACCOUNTS[0]!.password });
    state.tokens = session.tokens;
    const err = await api.me.addVehicle({ make: '', model: 'X', connectorTypes: [], isPrimary: false }).catch((e: unknown) => e);
    const setError = jest.fn();
    expect(applyServerFieldErrors(err, setError, ['make', 'model', 'nickname', 'batteryKwh', 'connectorTypes'])).toBe(true);
    expect(setError.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['make', 'connectorTypes']));
  });
});
