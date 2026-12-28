import AsyncStorage from '@react-native-async-storage/async-storage';

import { migratePreferences, PREFERENCES_VERSION, usePreferencesStore } from './preferences';

const KEY = 'ecx.preferences';

beforeEach(async () => {
  await AsyncStorage.clear();
  usePreferencesStore.setState({ themeMode: 'system', language: 'system', distanceUnit: 'km', onboardingCompleted: false, recentSearches: [] });
});

describe('migratePreferences', () => {
  it('v1 → v2 keeps every existing setting and adds language: system', () => {
    const v1 = { themeMode: 'dark', distanceUnit: 'mi', onboardingCompleted: true, preferredConnectorTypes: ['CCS2'], exploreView: 'list', recentSearches: ['Pune'] };
    expect(migratePreferences(v1, 1)).toEqual({ ...v1, language: 'system' });
  });

  it('keeps a valid language and repairs an invalid one', () => {
    expect(migratePreferences({ language: 'hi', themeMode: 'light' }, 2)).toEqual({ language: 'hi', themeMode: 'light' });
    expect(migratePreferences({ language: 'xx' }, 2)).toEqual({ language: 'system' });
  });

  it('survives an empty or corrupt snapshot', () => {
    expect(migratePreferences(null, 0)).toEqual({ language: 'system' });
    expect(migratePreferences('oops', 1)).toEqual({ language: 'system' });
  });
});

describe('usePreferencesStore persistence', () => {
  it('rehydrates a v1 snapshot without losing preferences', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ version: 1, state: { themeMode: 'dark', distanceUnit: 'mi', onboardingCompleted: true, recentSearches: ['Delhi'] } }));
    await usePreferencesStore.persist.rehydrate();
    const s = usePreferencesStore.getState();
    expect(s.themeMode).toBe('dark');
    expect(s.distanceUnit).toBe('mi');
    expect(s.onboardingCompleted).toBe(true);
    expect(s.recentSearches).toEqual(['Delhi']);
    expect(s.language).toBe('system');
    expect(s.hydrated).toBe(true);
  });

  it('persists the language choice under the current version', async () => {
    usePreferencesStore.getState().setLanguage('hi');
    const raw = await AsyncStorage.getItem(KEY);
    const saved = JSON.parse(raw ?? '{}') as { version: number; state: Record<string, unknown> };
    expect(saved.version).toBe(PREFERENCES_VERSION);
    expect(saved.state.language).toBe('hi');
    expect(saved.state).not.toHaveProperty('hydrated');
  });

  it('restores a saved language on rehydrate', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ version: PREFERENCES_VERSION, state: { language: 'hi', themeMode: 'light' } }));
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState().language).toBe('hi');
    expect(usePreferencesStore.getState().themeMode).toBe('light');
  });
});
