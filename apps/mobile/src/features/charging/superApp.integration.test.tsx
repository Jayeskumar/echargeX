/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { DEFAULT_CENTER, DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';
import { Alert, type AlertButton } from 'react-native';

import { authBridge, setApiForTesting } from '@/api/client';
import { ApiError } from '@/api/errors';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import ActivityScreen from '@/features/driver/screens/ActivityScreen';
import HomeScreen from '@/features/home/HomeScreen';
import ServiceDetailsScreen from '@/features/services/ServiceDetailsScreen';
import WalletScreen from '@/features/wallet/WalletScreen';
import { useSessionStore } from '@/stores/session';
import { useToastStore } from '@/stores/toast';

import LiveSessionScreen from './LiveSessionScreen';
import ReceiptScreen from './ReceiptScreen';
import StartChargingScreen from './StartChargingScreen';

/** Super-app driver flows against the real on-device demo backend and the real TanStack hooks. */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: false })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));
const mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/home',
    useFocusEffect: jest.fn(),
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
const wrap = (ui: React.ReactElement) => {
  // gcTime Infinity on mutations too: the default 5-min mutation GC timer would keep Jest alive.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
};
const T = { timeout: 5000 };

async function signInDriver() {
  const session = await backend.api.auth.login({ email: 'driver@echargex.demo', password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
}

async function stationWithFreeConnector() {
  const { items } = await backend.api.stations.search({ center: DEFAULT_CENTER, radiusKm: 25, availableOnly: true, pageSize: 50 });
  const station = items.find((s) => s.connectors.some((c) => c.status === 'AVAILABLE'));
  if (!station) throw new Error('no free station in seed');
  return station;
}

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  jest.clearAllMocks();
});
afterAll(() => setApiForTesting(null));

describe('super app (demo backend)', () => {
  it('Home shows guests a sign-in card and the quick actions', async () => {
    await render(wrap(<HomeScreen />));
    expect(screen.getByTestId('home-guest-card')).toBeTruthy();
    expect(screen.getByLabelText('Find charger')).toBeTruthy();
    expect(screen.getByLabelText('Battery swap')).toBeTruthy();
    expect(screen.getByLabelText('Roadside help')).toBeTruthy();
    expect(await screen.findByText('Fast chargers nearby', {}, T)).toBeTruthy();
  });

  it('Home shows the signed-in wallet balance', async () => {
    await signInDriver();
    const wallet = await backend.api.wallet.get();
    await render(wrap(<HomeScreen />));
    expect(await screen.findByTestId('wallet-balance', {}, T)).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`Wallet balance`))).toBeTruthy();
    expect(wallet.balanceMinor).toBeGreaterThanOrEqual(0);
  });

  it('starts, monitors and stops a charging session, then shows the receipt', async () => {
    await signInDriver();
    await backend.api.wallet.topUp({ amountMinor: 2000_00, method: 'UPI' });
    const station = await stationWithFreeConnector();
    mockParams.stationId = station.id;

    const picker = await render(wrap(<StartChargingScreen />));
    expect(await screen.findByText('Choose a connector', {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('charge-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalled(), T);
    const call = (router.replace as jest.Mock).mock.calls[0]![0] as { pathname: string; params: { id: string } };
    expect(call.pathname).toBe('/charge/session/[id]');
    const sessionId = call.params.id;
    await picker.unmount();

    mockParams.id = sessionId;
    const live = await render(wrap(<LiveSessionScreen />));
    expect(await screen.findByText('kWh delivered', {}, T)).toBeTruthy();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await fireEvent.press(screen.getByTestId('live-stop'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/charge/receipt/[id]', params: { id: sessionId } }), T);
    alert.mockRestore();
    await live.unmount();

    await render(wrap(<ReceiptScreen />));
    expect(await screen.findByText('Charging complete', {}, T)).toBeTruthy();
    expect(screen.getByTestId('cost-breakdown')).toBeTruthy();
    expect(screen.getByText(/Includes GST/)).toBeTruthy();
  });

  it('routes to top-up on INSUFFICIENT_FUNDS and re-picks on CONNECTOR_UNAVAILABLE', async () => {
    await signInDriver();
    await backend.api.wallet.topUp({ amountMinor: 1000_00, method: 'UPI' });
    const station = await stationWithFreeConnector();
    mockParams.stationId = station.id;
    const start = jest.spyOn(backend.api.sessions, 'start');
    await render(wrap(<StartChargingScreen />));
    expect(await screen.findByText('Choose a connector', {}, T)).toBeTruthy();

    start.mockRejectedValueOnce(new ApiError('CONNECTOR_UNAVAILABLE', 'taken'));
    await fireEvent.press(screen.getByTestId('charge-submit'));
    await waitFor(() => expect(useToastStore.getState().current?.message).toBe('That connector was just taken. Pick another one.'), T);
    expect(router.replace).not.toHaveBeenCalled();

    start.mockRejectedValueOnce(new ApiError('INSUFFICIENT_FUNDS', 'low'));
    await fireEvent.press(screen.getByTestId('charge-submit'));
    expect(await screen.findByTestId('top-up-sheet', {}, T)).toBeTruthy();
    expect(screen.getByText(/balance is too low/)).toBeTruthy();
    start.mockRestore();
  });

  it('asks guests to sign in on the charge screen', async () => {
    mockParams.stationId = 'any';
    await render(wrap(<StartChargingScreen />));
    expect(screen.getByText('Sign in to charge')).toBeTruthy();
  });

  it('wallet tops up through the sheet', async () => {
    await signInDriver();
    const before = await backend.api.wallet.get();
    mockParams.topUp = '1';
    await render(wrap(<WalletScreen />));
    expect(await screen.findByTestId('top-up-sheet', {}, T)).toBeTruthy();
    expect(screen.getByText('Demo payment')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('top-up-preset-100000'));
    await fireEvent.press(screen.getByTestId('top-up-pay'));
    await waitFor(async () => expect((await backend.api.wallet.get()).balanceMinor).toBe(before.balanceMinor + 1000_00), T);
  });

  it('books a partner service and lists it in Activity with cancel', async () => {
    await signInDriver();
    await backend.api.wallet.topUp({ amountMinor: 5000_00, method: 'CARD' });
    const { items } = await backend.api.marketplace.searchServices({ pageSize: 50 });
    const service = items.find((s) => s.category === 'EV_RENTAL' || s.category === 'BATTERY_SWAP' || s.category === 'INSURANCE') ?? items[0]!;
    const booking = await backend.api.bookings.create({ serviceId: service.id, scheduledAt: new Date(Date.now() + 2 * 24 * 3600_000).toISOString(), address: '12 MG Road, Bengaluru' });

    mockParams.id = service.id;
    const details = await render(wrap(<ServiceDetailsScreen />));
    expect(await screen.findByText(service.title, {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('service-book'));
    expect(await screen.findByTestId('booking-sheet', {}, T)).toBeTruthy();
    await details.unmount();

    mockParams.tab = 'bookings';
    await render(wrap(<ActivityScreen />));
    expect(await screen.findByTestId(`booking-row-${booking.id}`, {}, T)).toBeTruthy();
    expect(screen.getByTestId(`booking-cancel-${booking.id}`)).toBeTruthy();
  });
});
