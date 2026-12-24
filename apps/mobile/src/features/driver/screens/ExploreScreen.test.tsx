/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { makeStation } from '@/features/station/testFixtures';
import { DEFAULT_FILTERS, useFiltersStore } from '@/stores/filters';
import { usePreferencesStore } from '@/stores/preferences';

import ExploreScreen from './ExploreScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@maplibre/maplibre-react-native', () => {
  const { View } = require('react-native');
  const Stub = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
  return { Map: Stub, Camera: () => null, GeoJSONSource: Stub, Layer: () => null, UserLocation: () => null };
});
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 12.97, longitude: 77.59 } })),
  Accuracy: { Balanced: 3 },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useFocusEffect: jest.fn(),
}));

const mockSearch = jest.fn();
const stations = [makeStation({ id: 'a', name: 'Alpha Hub' }), makeStation({ id: 'b', name: 'Bravo Plaza', distanceKm: 5.1 })];
jest.mock('@/api/hooks', () => ({
  useStationSearch: (q: unknown) => mockSearch(q),
  useVendors: () => ({ data: [] }),
}));

describe('ExploreScreen (list view)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFiltersStore.setState({ filters: DEFAULT_FILTERS });
    usePreferencesStore.setState({ exploreView: 'list' });
    mockSearch.mockReturnValue({
      data: { items: stations, total: 2, page: 1, pageSize: 200, hasMore: false },
      isPending: false,
      isError: false,
      isFetching: false,
      isRefetching: false,
      isPlaceholderData: false,
      dataUpdatedAt: 1,
      refetch: jest.fn(),
    });
  });

  it('renders results from the search hook and opens details', async () => {
    await render(<ExploreScreen />);
    expect(screen.getByText('Alpha Hub')).toBeTruthy();
    expect(screen.getByText('Bravo Plaza')).toBeTruthy();
    expect(screen.getByTestId('result-count').props.children.join('')).toContain('2 stations');
    expect(mockSearch).toHaveBeenLastCalledWith(expect.objectContaining({ radiusKm: 25, sort: 'DISTANCE', pageSize: 200 }));
    await fireEvent.press(screen.getByText('Bravo Plaza'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'b', source: 'list' } });
  });

  it('quick filter chips update the store and the query', async () => {
    await render(<ExploreScreen />);
    await fireEvent.press(screen.getByTestId('quick-filter-dcFast'));
    expect(useFiltersStore.getState().filters.minPowerKw).toBe(50);
    expect(mockSearch).toHaveBeenLastCalledWith(expect.objectContaining({ minPowerKw: 50 }));
    expect(screen.getByLabelText('Filters, 1 active')).toBeTruthy();
  });

  it('shows the empty state with a reset action', async () => {
    useFiltersStore.setState({ filters: { ...DEFAULT_FILTERS, availableOnly: true } });
    mockSearch.mockReturnValue({
      data: { items: [], total: 0, page: 1, pageSize: 200, hasMore: false },
      isPending: false,
      isError: false,
      isFetching: false,
      isRefetching: false,
      isPlaceholderData: false,
      dataUpdatedAt: 2,
      refetch: jest.fn(),
    });
    await render(<ExploreScreen />);
    expect(screen.getByText('No chargers match')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reset filters'));
    expect(useFiltersStore.getState().filters.availableOnly).toBe(false);
  });
});
