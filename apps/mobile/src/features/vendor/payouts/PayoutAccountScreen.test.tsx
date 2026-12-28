/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import { useSessionStore } from '@/stores/session';
import { useToastStore } from '@/stores/toast';

import { renderWithProviders } from '../testUtils';
import { PayoutAccountScreen } from './PayoutAccountScreen';

/** Payout account card + form against the real on-device demo backend and the real TanStack hooks. */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => ({}),
    usePreventRemove: () => jest.fn(),
    Stack: { Screen: () => <View /> },
  };
});

let persisted: Map<string, string>;
function memoryStorage(): KeyValueStorage {
  persisted = new Map<string, string>();
  const map = persisted;
  return {
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getAllKeys: async () => [...map.keys()],
  };
}

let backend: MockBackend;
const T = { timeout: 5000 };

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return renderWithProviders(
    <QueryClientProvider client={qc}>
      <PayoutAccountScreen />
    </QueryClientProvider>,
  );
}

async function signIn(email: string) {
  const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
}

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  useToastStore.setState({ current: null });
  jest.clearAllMocks();
});
afterAll(() => setApiForTesting(null));

describe('PayoutAccountScreen (demo backend)', () => {
  it('adds a bank account: matching numbers, live bank name from the IFSC, masked card afterwards', async () => {
    await signIn('pending.vendor@echargex.demo');
    expect(await backend.api.vendorPortal.getPayoutAccount()).toBeNull();
    const vendor = await backend.api.vendorPortal.getMyVendor();

    await renderScreen();
    expect(await screen.findByTestId('payout-account-form', {}, T)).toBeTruthy();
    expect(screen.getByText('We never store your full account number. Payouts go out every Tuesday.')).toBeTruthy();
    expect(screen.getByTestId('payout-demo-note')).toBeTruthy();
    // The holder defaults to the registered legal name.
    expect(screen.getByTestId('field-payout-holder').props.value).toBe(vendor.legalName);
    expect(screen.getByTestId('payout-method-BANK_ACCOUNT').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('field-payout-account').props.keyboardType).toBe('number-pad');

    await fireEvent.changeText(screen.getByTestId('field-payout-account'), '5010 0123 4821');
    await fireEvent.changeText(screen.getByTestId('field-payout-account-confirm'), '501001234822');
    await fireEvent.changeText(screen.getByTestId('field-payout-ifsc'), 'hdfc0001234');
    // Auto-uppercased, with the bank name shown live under the field.
    expect(screen.getByTestId('field-payout-ifsc').props.value).toBe('HDFC0001234');
    expect(screen.getByText('HDFC Bank')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('payout-save'));
    expect(await screen.findByText("Account numbers don't match.", {}, T)).toBeTruthy();
    expect(await backend.api.vendorPortal.getPayoutAccount()).toBeNull();

    await fireEvent.changeText(screen.getByTestId('field-payout-account-confirm'), '501001234821');
    await fireEvent.press(screen.getByTestId('payout-save'));

    const card = await screen.findByTestId('payout-account-card', {}, T);
    expect(screen.getByText('HDFC Bank ••4821')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText(vendor.legalName)).toBeTruthy();
    expect(screen.getByLabelText(`Payout account, Bank account: HDFC Bank account ending in 4 8 2 1. Held by ${vendor.legalName}. Verified`)).toBeTruthy();
    expect(card).toBeTruthy();
    expect(useToastStore.getState().current).toMatchObject({ tone: 'success', message: "Payout account verified — you're all set" });

    // Stored masked only — the full number is neither returned nor persisted on the device.
    const saved = await backend.api.vendorPortal.getPayoutAccount();
    expect(saved).toMatchObject({ method: 'BANK_ACCOUNT', bankAccountLast4: '4821', ifsc: 'HDFC0001234', bankName: 'HDFC Bank', status: 'VERIFIED' });
    expect(JSON.stringify(saved)).not.toContain('501001234821');
    await waitFor(() => expect([...persisted.values()].some((v) => v.includes('HDFC0001234'))).toBe(true), T);
    expect([...persisted.values()].some((v) => v.includes('501001234821'))).toBe(false);
  });

  it('shows the saved account and changes it to a UPI ID', async () => {
    await signIn('vendor@echargex.demo');
    const before = await backend.api.vendorPortal.getPayoutAccount();
    expect(before?.method).toBe('BANK_ACCOUNT');

    await renderScreen();
    expect(await screen.findByText(`HDFC Bank ••${before!.bankAccountLast4}`, {}, T)).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText(before!.accountHolderName)).toBeTruthy();

    // Cancel goes straight back to the card.
    await fireEvent.press(screen.getByTestId('payout-change'));
    expect(screen.getByTestId('payout-account-form')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('payout-cancel'));
    expect(screen.getByTestId('payout-account-card')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('payout-change'));
    await fireEvent.press(screen.getByTestId('payout-method-UPI'));
    expect(screen.queryByTestId('field-payout-account')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('field-payout-upi'), 'priya');
    await fireEvent.press(screen.getByTestId('payout-save'));
    expect(await screen.findByText('Enter a valid UPI ID, e.g. yourname@okhdfc.', {}, T)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('field-payout-upi'), 'priya.k@okhdfc');
    await fireEvent.press(screen.getByTestId('payout-save'));
    expect(await screen.findByText('pr****@okhdfc', {}, T)).toBeTruthy();
    expect(screen.getByText('UPI ID')).toBeTruthy();
    expect(screen.getByLabelText(`Payout account, UPI ID: UPI ID starting with p r, at okhdfc. Held by ${before!.accountHolderName}. Verified`)).toBeTruthy();
    expect(await backend.api.vendorPortal.getPayoutAccount()).toMatchObject({ method: 'UPI', upiIdMasked: 'pr****@okhdfc' });
  });
});
