/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';
import { Linking } from 'react-native';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import { useSessionStore } from '@/stores/session';
import { useToastStore } from '@/stores/toast';

import { formatDate, formatMinor } from '../commerce/money';
import { renderWithProviders } from '../testUtils';
import { ChangePlanScreen } from './ChangePlanScreen';
import { comparePlans, cooldownEnd, resolvePlans } from './planMath';

/** Self-serve plan change against the real on-device demo backend and the real TanStack hooks. */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
const mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    usePreventRemove: () => jest.fn(),
    Stack: { Screen: () => <View /> },
  };
});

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

function renderScreen() {
  // gcTime Infinity on mutations too: the default 5-min mutation GC timer would keep Jest alive.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return renderWithProviders(
    <QueryClientProvider client={qc}>
      <ChangePlanScreen />
    </QueryClientProvider>,
  );
}

async function signIn(email: string) {
  const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
  return session.user;
}

const isDisabled = (id: string) => screen.getByTestId(id).props.accessibilityState?.disabled === true;

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  useToastStore.setState({ current: null });
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  jest.clearAllMocks();
});
afterAll(() => setApiForTesting(null));

describe('ChangePlanScreen (demo backend)', () => {
  it('compares plans on the last 30 days of sales, confirms and switches', async () => {
    await signIn('vendor@echargex.demo');
    const vendor = await backend.api.vendorPortal.getMyVendor();
    expect(vendor.commissionPlan).toBe('GROWTH');
    const earnings = await backend.api.vendorPortal.earnings(30);
    const expected = comparePlans({
      plans: resolvePlans(await backend.api.marketplace.commissionPlans()),
      currentPlanId: 'GROWTH',
      grossMinor: earnings.grossMinor,
      periodDays: earnings.periodDays,
      transactions: earnings.transactions,
    });
    expect(expected.basis).toBe('ACTUAL');

    await renderScreen();
    const growth = await screen.findByTestId('plan-option-GROWTH', {}, T);
    expect(within(growth).getByText('Current plan')).toBeTruthy();
    expect(screen.getByTestId('plan-basis')).toBeTruthy();
    expect(screen.getByText(/Based on your last 30 days/)).toBeTruthy();
    // Each card shows what they'd keep; the best one is highlighted.
    for (const o of expected.outcomes) {
      expect(within(screen.getByTestId(`plan-option-${o.plan.id}`)).getByText(formatMinor(o.keptMinor))).toBeTruthy();
    }
    expect(within(screen.getByTestId(`plan-option-${expected.best.plan.id}`)).getByText('Best for your sales')).toBeTruthy();
    expect(isDisabled('plan-submit')).toBe(true);

    await fireEvent.press(screen.getByTestId('plan-option-STARTER'));
    expect(screen.getByTestId('plan-option-STARTER').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('plan-submit'));

    // Confirmation summarises the new terms before anything is sent.
    expect(screen.getByText('Switch to Starter?')).toBeTruthy();
    expect(screen.getByText('10% per paid transaction + 18% GST')).toBeTruthy();
    expect(screen.getByText('No monthly fee')).toBeTruthy();
    expect(screen.getByText('Immediately, for new transactions')).toBeTruthy();
    expect(screen.getByText(new RegExp(`Allowed after 30 days \\(${formatDate(cooldownEnd(new Date()).toISOString())}\\)`))).toBeTruthy();
    expect((await backend.api.vendorPortal.getMyVendor()).commissionPlan).toBe('GROWTH');

    await fireEvent.press(screen.getByTestId('plan-confirm-submit'));
    await waitFor(() => expect(router.back).toHaveBeenCalled(), T);
    expect(useToastStore.getState().current).toMatchObject({ tone: 'success', message: "You're now on Starter · 10%" });
    const saved = await backend.api.vendorPortal.getMyVendor();
    expect(saved.commissionPlan).toBe('STARTER');
    expect(saved.commissionPlanChangedAt).toBeDefined();
  });

  it('preselects the plan from the deep link', async () => {
    await signIn('vendor@echargex.demo');
    mockParams.plan = 'ENTERPRISE';
    await renderScreen();
    await screen.findByTestId('plan-option-ENTERPRISE', {}, T);
    expect(screen.getByText('Switch to Enterprise')).toBeTruthy();
    expect(isDisabled('plan-submit')).toBe(false);
  });

  it('locks selection during the 30-day cooldown', async () => {
    await signIn('vendor@echargex.demo');
    const changed = await backend.api.vendorPortal.changeCommissionPlan({ plan: 'ENTERPRISE' });
    const unlock = formatDate(cooldownEnd(new Date(changed.commissionPlanChangedAt!)).toISOString());

    await renderScreen();
    expect(await screen.findByText(`You can change plans again on ${unlock}`, {}, T)).toBeTruthy();
    expect(screen.getByText('Plans can be changed once every 30 days.')).toBeTruthy();
    expect(within(screen.getByTestId('plan-option-ENTERPRISE')).getByText('Current plan')).toBeTruthy();
    expect(isDisabled('plan-option-STARTER')).toBe(true);
    expect(isDisabled('plan-submit')).toBe(true);
    expect(screen.getByText('Plan changes unavailable')).toBeTruthy();
  });

  it('sends partners on a negotiated rate to partner success', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await signIn('admin@echargex.demo');
    const vendorUser = (await backend.api.auth.login({ email: 'vendor@echargex.demo', password: DEMO_PASSWORD })).user;
    await backend.api.admin.setVendorCommission(vendorUser.vendorId!, { plan: 'GROWTH', rateOverridePct: 6 });
    await signIn('vendor@echargex.demo');

    await renderScreen();
    expect(await screen.findByText("You're on a negotiated 6% rate", {}, T)).toBeTruthy();
    expect(isDisabled('plan-option-ENTERPRISE')).toBe(true);
    expect(isDisabled('plan-submit')).toBe(true);
    // The current plan is costed at the negotiated rate.
    expect(within(screen.getByTestId('plan-option-GROWTH')).getByText('6%')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Talk to partner success'));
    expect(openURL).toHaveBeenCalledWith(expect.stringMatching(/^mailto:.*subject=Commission%20plan%20change/));
    openURL.mockRestore();
  });

  it('handles a server CONFLICT (plan changed elsewhere) without navigating away', async () => {
    await signIn('vendor@echargex.demo');
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('plan-option-STARTER', {}, T));
    // Meanwhile the plan is changed from another device: our cached vendor doesn't know yet.
    const changed = await backend.api.vendorPortal.changeCommissionPlan({ plan: 'ENTERPRISE' });
    const unlock = formatDate(cooldownEnd(new Date(changed.commissionPlanChangedAt!)).toISOString());

    await fireEvent.press(screen.getByTestId('plan-submit'));
    await fireEvent.press(screen.getByTestId('plan-confirm-submit'));
    expect(await screen.findByText(`You can change plans again on ${unlock}`, {}, T)).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.queryByText('Switch to Starter?')).toBeNull();
    await waitFor(() => expect(within(screen.getByTestId('plan-option-ENTERPRISE')).getByText('Current plan')).toBeTruthy(), T);
    expect((await backend.api.vendorPortal.getMyVendor()).commissionPlan).toBe('ENTERPRISE');
  });

  it('handles FORBIDDEN for a partner suspended in the meantime', async () => {
    const vendorUser = await signIn('vendor@echargex.demo');
    await renderScreen();
    await fireEvent.press(await screen.findByTestId('plan-option-STARTER', {}, T));
    await signIn('admin@echargex.demo');
    await backend.api.admin.setVendorStatus(vendorUser.vendorId!, 'SUSPENDED', 'Documents expired');
    await signIn('vendor@echargex.demo');

    await fireEvent.press(screen.getByTestId('plan-submit'));
    await fireEvent.press(screen.getByTestId('plan-confirm-submit'));
    expect(await screen.findByText('Plan changes are paused', {}, T)).toBeTruthy();
    expect(screen.getByText(/suspended/)).toBeTruthy();
    expect(isDisabled('plan-submit')).toBe(true);
    expect(router.back).not.toHaveBeenCalled();
    expect((await backend.api.vendorPortal.getMyVendor()).commissionPlan).toBe('GROWTH');
  });

  it('uses a ₹1 lakh/month example when the partner has no sales yet', async () => {
    await signIn('pending.vendor@echargex.demo');
    const earnings = await backend.api.vendorPortal.earnings(30);
    expect(earnings.grossMinor).toBe(0);

    await renderScreen();
    expect(await screen.findByText(/No sales in the last 30 days yet/, {}, T)).toBeTruthy();
    expect(screen.getByText(/example of ₹1,00,000 a month/)).toBeTruthy();
    // ₹1L/month: Starter keeps ₹88,200, Growth ₹86,741, Enterprise ₹69,101.
    expect(within(screen.getByTestId('plan-option-STARTER')).getByText('₹88,200')).toBeTruthy();
    expect(within(screen.getByTestId('plan-option-STARTER')).getByText('Best at ₹1,00,000/month')).toBeTruthy();
    expect(within(screen.getByTestId('plan-option-GROWTH')).getByText('₹86,741')).toBeTruthy();
    expect(within(screen.getByTestId('plan-option-ENTERPRISE')).getByText('₹69,101')).toBeTruthy();
  });
});
