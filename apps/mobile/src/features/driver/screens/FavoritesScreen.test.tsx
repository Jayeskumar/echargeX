/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { makeStation } from '@/features/station/testFixtures';
import { useSessionStore } from '@/stores/session';

import FavoritesScreen from './FavoritesScreen';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), navigate: (...a: unknown[]) => mockNavigate(...a), back: jest.fn() },
  usePathname: () => '/favorites',
}));

const mockToggle = jest.fn();
const stations = [makeStation({ id: 'a', name: 'Alpha Hub' }), makeStation({ id: 'b', name: 'Bravo Plaza' })];
let mockFavoriteState: { data: typeof stations | undefined; isPending: boolean; isError: boolean } = { data: stations, isPending: false, isError: false };

jest.mock('@/api/hooks', () => ({
  useFavoriteStations: () => ({ ...mockFavoriteState, error: null, isRefetching: false, refetch: jest.fn() }),
  useFavoriteIds: () => ({ data: mockFavoriteState.data?.map((s) => s.id) }),
  useToggleFavorite: () => ({ mutate: mockToggle, isPending: false }),
  useVendors: () => ({ data: [] }),
}));

const signIn = () =>
  useSessionStore.setState({
    user: { id: 'u1', email: 'd@x.y', name: 'Driver', role: 'DRIVER', vehicles: [], createdAt: '' },
    tokens: { accessToken: 'a', refreshToken: 'r', expiresIn: 900 },
  });

describe('FavoritesScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFavoriteState = { data: stations, isPending: false, isError: false };
    useSessionStore.setState({ user: null, tokens: null });
  });

  it('prompts signed-out drivers to sign in', async () => {
    await render(<FavoritesScreen />);
    expect(screen.getByText('Save your go-to chargers')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sign in'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/sign-in', params: { redirect: '/favorites' } });
  });

  it('lists saved stations and un-saves via the heart button', async () => {
    signIn();
    await render(<FavoritesScreen />);
    expect(screen.getByText('Alpha Hub')).toBeTruthy();
    expect(screen.getByText('Bravo Plaza')).toBeTruthy();
    expect(screen.getByText('2 saved stations')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Remove from saved')[0]!);
    expect(mockToggle).toHaveBeenCalledWith({ stationId: 'a', favorite: false }, expect.any(Object));
    await fireEvent.press(screen.getByText('Bravo Plaza'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'b', source: 'favourites' } });
  });

  it('shows the empty state with a way back to Explore', async () => {
    signIn();
    mockFavoriteState = { data: [], isPending: false, isError: false };
    await render(<FavoritesScreen />);
    expect(screen.getByText('No saved stations yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Explore stations'));
    expect(mockNavigate).toHaveBeenCalledWith('/explore');
  });
});
