import '@/i18n';

import { DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { authBridge, setApiForTesting } from '@/api/client';
import { queryKeys } from '@/api/hooks';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import { useSessionStore } from '@/stores/session';

import { VendorAccountScreen } from '../account/VendorAccountScreen';
import { formatMinor } from '../commerce/money';
import { renderWithProviders } from '../testUtils';
import { MissingPayoutBanner } from './PayoutEntryPoints';

/** Account row and dashboard nudge against the real demo backend and hooks. */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getAllKeys: async () => [...map.keys()],
  };
}

let backend: MockBackend;
const T = { timeout: 5000 };
let qc: QueryClient;
const wrap = (ui: React.ReactElement) => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return renderWithProviders(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

async function signIn(email: string) {
  const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
}

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  jest.clearAllMocks();
});
afterAll(() => setApiForTesting(null));

describe('payout & plan entry points (demo backend)', () => {
  it('Account lists the plan and the masked payout destination, read naturally', async () => {
    await signIn('vendor@echargex.demo');
    const account = await backend.api.vendorPortal.getPayoutAccount();
    const last4 = account!.bankAccountLast4!;
    await wrap(<VendorAccountScreen />);

    expect(await screen.findByText(`HDFC Bank ••${last4}`, {}, T)).toBeTruthy();
    const row = screen.getByTestId('account-payout-row');
    expect(row.props.accessibilityLabel).toBe(`Payout account. HDFC Bank account ending in ${last4.split('').join(' ')}`);
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith('/vendor/payout-account');

    expect(await screen.findByText('Growth · 7% commission', {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('account-plan-row'));
    expect(router.push).toHaveBeenCalledWith('/vendor/plan');
  });

  it('Account says "Not added" and the dashboard nudges when there is no payout account', async () => {
    await signIn('pending.vendor@echargex.demo');
    await wrap(<VendorAccountScreen />);
    expect(await screen.findByText('Not added', {}, T)).toBeTruthy();
    expect(screen.getByLabelText('Payout account. Not added')).toBeTruthy();
  });

  it('dashboard banner shows the pending amount and only when no account exists', async () => {
    await signIn('pending.vendor@echargex.demo');
    const view = await wrap(<MissingPayoutBanner pendingPayoutMinor={12_345_00} currency="INR" />);
    expect(await screen.findByText(`Add a payout account to receive ${formatMinor(12_345_00)}`, {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Add payout account'));
    expect(router.push).toHaveBeenCalledWith('/vendor/payout-account');
    await view.unmount();

    await signIn('vendor@echargex.demo');
    await wrap(<MissingPayoutBanner pendingPayoutMinor={12_345_00} currency="INR" />);
    // Once the account has loaded, nothing renders.
    await waitFor(() => expect(qc.getQueryState(queryKeys.vendorPortal.payoutAccount)?.status).toBe('success'), T);
    expect(screen.queryByTestId('dashboard-payout-missing')).toBeNull();
  });
});
