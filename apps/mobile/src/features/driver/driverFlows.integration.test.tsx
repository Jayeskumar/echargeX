/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { DEFAULT_CENTER, DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import StationDetailsScreen from '@/features/station/screens/StationDetailsScreen';
import WriteReviewScreen from '@/features/station/screens/WriteReviewScreen';
import { DEFAULT_FILTERS, useFiltersStore } from '@/stores/filters';
import { usePreferencesStore } from '@/stores/preferences';
import { useSessionStore } from '@/stores/session';

import { filtersToQuery } from './filtersToQuery';
import { QUICK_FILTERS } from './quickFilters';
import ExploreScreen from './screens/ExploreScreen';

/**
 * Driver flows against the real on-device demo backend (src/api/mock) and the real TanStack hooks.
 * Only native modules (map, location, router) are stubbed.
 */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = require('react-native');
  const Stub = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
  return { Map: Stub, Camera: () => null, GeoJSONSource: Stub, Layer: () => null, UserLocation: () => null };
});
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: false })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));
const mockParams: { id?: string } = {};
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/explore',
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
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
};

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  useFiltersStore.setState({ filters: DEFAULT_FILTERS });
  usePreferencesStore.setState({ exploreView: 'list' });
});
afterAll(() => setApiForTesting(null));

describe('driver flows (demo backend)', () => {
  it('quick filters map to queries the backend honours', async () => {
    const quick = Object.fromEntries(QUICK_FILTERS.map((q) => [q.id, q]));
    const filters = { ...DEFAULT_FILTERS, ...quick.dcFast!.toggle(DEFAULT_FILTERS), availableOnly: true, radiusKm: 50 };
    const res = await backend.api.stations.search(filtersToQuery(filters, DEFAULT_CENTER, { pageSize: 200 }));
    expect(res.items.length).toBeGreaterThan(0);
    for (const s of res.items) {
      expect(s.maxPowerKw).toBeGreaterThanOrEqual(50);
      expect(s.availability.available).toBeGreaterThan(0);
      expect(s.distanceKm).toBeLessThanOrEqual(50);
    }
  });

  it('Explore list shows real stations around Bengaluru', async () => {
    const res = await backend.api.stations.search(filtersToQuery(DEFAULT_FILTERS, DEFAULT_CENTER, { pageSize: 200 }));
    await render(wrap(<ExploreScreen />));
    expect(await screen.findByText(res.items[0]!.name, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId('result-count')).toBeTruthy();
  });

  it('Station details renders the full station and write-review prefills an existing review', async () => {
    const { items } = await backend.api.stations.search({ center: DEFAULT_CENTER, radiusKm: 25, pageSize: 1 });
    const station = items[0]!;
    mockParams.id = station.id;
    const view = await render(wrap(<StationDetailsScreen />));
    expect(await screen.findByText(station.name, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText('Connectors & pricing')).toBeTruthy();
    expect(screen.getByText('Write a review')).toBeTruthy();
    await view.unmount();

    const session = await backend.api.auth.login({ email: 'driver@echargex.demo', password: DEMO_PASSWORD });
    useSessionStore.setState({ user: session.user, tokens: session.tokens });
    await backend.api.stations.addReview(station.id, { rating: 4, comment: 'Quick top-up, worked first time' });
    await render(wrap(<WriteReviewScreen />));
    expect(await screen.findByText('Update review', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByDisplayValue('Quick top-up, worked first time')).toBeTruthy();
  });
});
