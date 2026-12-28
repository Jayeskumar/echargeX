import type { ConnectorType } from '@echargex/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { isLanguagePreference, type LanguagePreference } from '@/i18n/language';
import type { DistanceUnit } from '@/utils/format';

import { zustandStorage } from './storage';

export type ThemeMode = 'system' | 'light' | 'dark';
export type { LanguagePreference };

interface PreferencesState {
  hydrated: boolean;
  themeMode: ThemeMode;
  /** UI language. `system` follows the device; applied to i18next by `@/i18n` (startup and on change). */
  language: LanguagePreference;
  distanceUnit: DistanceUnit;
  onboardingCompleted: boolean;
  /** Pre-select these connector types in driver filters (derived from the primary vehicle, editable). */
  preferredConnectorTypes: ConnectorType[];
  /** "map" or "list" — last used explore view. */
  exploreView: 'map' | 'list';
  /** Most recent free-text searches (newest first, max 8). */
  recentSearches: string[];
  setThemeMode(mode: ThemeMode): void;
  setLanguage(language: LanguagePreference): void;
  setDistanceUnit(unit: DistanceUnit): void;
  completeOnboarding(): void;
  resetOnboarding(): void;
  setPreferredConnectorTypes(types: ConnectorType[]): void;
  setExploreView(view: 'map' | 'list'): void;
  addRecentSearch(q: string): void;
  clearRecentSearches(): void;
}

type PersistedPreferences = Omit<PreferencesState, 'hydrated'>;

/** Persisted schema version. v2 added `language`. */
export const PREFERENCES_VERSION = 2;

/**
 * Upgrades a persisted preferences snapshot to the current version, keeping every existing setting.
 * v1 → v2: adds `language: 'system'` (the app followed the device language before the picker existed).
 */
export function migratePreferences(persisted: unknown, fromVersion: number): Record<string, unknown> {
  const state: Record<string, unknown> = persisted && typeof persisted === 'object' ? { ...(persisted as Record<string, unknown>) } : {};
  if (fromVersion < 2 || !isLanguagePreference(state.language)) state.language = 'system';
  return state;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      hydrated: false,
      themeMode: 'system',
      language: 'system',
      distanceUnit: 'km',
      onboardingCompleted: false,
      preferredConnectorTypes: [],
      exploreView: 'map',
      recentSearches: [],
      setThemeMode: (themeMode) => set({ themeMode }),
      setLanguage: (language) => set({ language: isLanguagePreference(language) ? language : 'system' }),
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
      version: PREFERENCES_VERSION,
      storage: zustandStorage,
      partialize: ({ hydrated: _h, ...rest }): PersistedPreferences => rest,
      // Without a migrate function zustand drops a snapshot whose version differs, wiping every setting.
      // The default shallow merge fills anything a snapshot lacks from the initial state above.
      migrate: (persisted, version) => migratePreferences(persisted, version) as unknown as PersistedPreferences,
      onRehydrateStorage: () => () => {
        usePreferencesStore.setState({ hydrated: true });
      },
    },
  ),
);
