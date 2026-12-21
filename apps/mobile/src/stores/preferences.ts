import type { ConnectorType } from '@echargex/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { DistanceUnit } from '@/utils/format';

import { zustandStorage } from './storage';

export type ThemeMode = 'system' | 'light' | 'dark';

interface PreferencesState {
  hydrated: boolean;
  themeMode: ThemeMode;
  distanceUnit: DistanceUnit;
  onboardingCompleted: boolean;
  /** Pre-select these connector types in driver filters (derived from the primary vehicle, editable). */
  preferredConnectorTypes: ConnectorType[];
  /** "map" or "list" — last used explore view. */
  exploreView: 'map' | 'list';
  /** Most recent free-text searches (newest first, max 8). */
  recentSearches: string[];
  setThemeMode(mode: ThemeMode): void;
  setDistanceUnit(unit: DistanceUnit): void;
  completeOnboarding(): void;
  resetOnboarding(): void;
  setPreferredConnectorTypes(types: ConnectorType[]): void;
  setExploreView(view: 'map' | 'list'): void;
  addRecentSearch(q: string): void;
  clearRecentSearches(): void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      hydrated: false,
      themeMode: 'system',
      distanceUnit: 'km',
      onboardingCompleted: false,
      preferredConnectorTypes: [],
      exploreView: 'map',
      recentSearches: [],
      setThemeMode: (themeMode) => set({ themeMode }),
      setDistanceUnit: (distanceUnit) => set({ distanceUnit }),
      completeOnboarding: () => set({ onboardingCompleted: true }),
      resetOnboarding: () => set({ onboardingCompleted: false }),
      setPreferredConnectorTypes: (preferredConnectorTypes) => set({ preferredConnectorTypes }),
      setExploreView: (exploreView) => set({ exploreView }),
      addRecentSearch: (q) =>
        set((s) => {
          const trimmed = q.trim();
          if (!trimmed) return s;
          return { recentSearches: [trimmed, ...s.recentSearches.filter((x) => x.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8) };
        }),
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    {
      name: 'ecx.preferences',
      version: 1,
      storage: zustandStorage,
      partialize: ({ hydrated: _h, ...rest }) => rest,
      onRehydrateStorage: () => () => {
        usePreferencesStore.setState({ hydrated: true });
      },
    },
  ),
);
