import { AppState } from 'react-native';

import { usePreferencesStore } from '@/stores/preferences';

import i18next, { applyLanguagePreference, detectDeviceLanguage, resolveLanguage } from './index';

jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageTag: 'en-IN', languageCode: 'en' }]),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- read the mock set up above
const { getLocales } = require('expo-localization') as { getLocales: jest.Mock };

afterEach(() => {
  usePreferencesStore.setState({ language: 'system' });
  getLocales.mockImplementation(() => [{ languageTag: 'en-IN', languageCode: 'en' }]);
});

describe('detectDeviceLanguage', () => {
  it('picks the first supported language in the device order', () => {
    expect(detectDeviceLanguage([{ languageCode: 'hi', languageTag: 'hi-IN' }])).toBe('hi');
    expect(detectDeviceLanguage([{ languageCode: 'ta' }, { languageCode: 'hi' }, { languageCode: 'en' }])).toBe('hi');
    expect(detectDeviceLanguage([{ languageCode: 'en' }, { languageCode: 'hi' }])).toBe('en');
  });

  it('reads the language from the tag when the code is missing', () => {
    expect(detectDeviceLanguage([{ languageCode: null, languageTag: 'hi-Deva-IN' }])).toBe('hi');
  });

  it('falls back to English for unsupported or empty lists', () => {
    expect(detectDeviceLanguage([{ languageCode: 'fr' }])).toBe('en');
    expect(detectDeviceLanguage([])).toBe('en');
  });
});

describe('resolveLanguage', () => {
  it('uses an explicit choice as-is and the device for "system"', () => {
    expect(resolveLanguage('hi', [{ languageCode: 'en' }])).toBe('hi');
    expect(resolveLanguage('en', [{ languageCode: 'hi' }])).toBe('en');
    expect(resolveLanguage('system', [{ languageCode: 'hi' }])).toBe('hi');
  });
});

describe('language preference → i18next', () => {
  it('starts in the device language and falls back to English for missing keys', () => {
    expect(i18next.language).toBe('en');
    expect(i18next.options.fallbackLng).toEqual(['en']);
  });

  it('switches the UI language live when the preference changes, and back', () => {
    usePreferencesStore.getState().setLanguage('hi');
    // Bundled resources: the switch is synchronous, so the next render is already in Hindi.
    expect(i18next.language).toBe('hi');
    expect(i18next.t('common:actions.cancel')).toBe('रद्द करें');
    expect(i18next.t('account:settings.title')).toBe('सेटिंग्स');

    usePreferencesStore.getState().setLanguage('en');
    expect(i18next.language).toBe('en');
    expect(i18next.t('common:actions.cancel')).toBe('Cancel');
  });

  it('follows the device for "system", including after the app resumes', () => {
    usePreferencesStore.getState().setLanguage('en');
    getLocales.mockImplementation(() => [{ languageTag: 'hi-IN', languageCode: 'hi' }]);
    usePreferencesStore.getState().setLanguage('system');
    expect(i18next.language).toBe('hi');

    // The user switches the phone to English in system settings and comes back.
    getLocales.mockImplementation(() => [{ languageTag: 'en-IN', languageCode: 'en' }]);
    const listeners = (AppState.addEventListener as jest.Mock).mock.calls.map(([, cb]) => cb as (s: string) => void);
    expect(listeners.length).toBeGreaterThan(0);
    listeners.forEach((cb) => cb('active'));
    expect(i18next.language).toBe('en');
  });

  it('ignores an unknown stored value', () => {
    // e.g. a downgrade after a future language was picked
    usePreferencesStore.getState().setLanguage('fr' as never);
    expect(usePreferencesStore.getState().language).toBe('system');
  });

  it('uses Hindi plural rules: _one covers 0 and 1, _zero wins when present', async () => {
    await applyLanguagePreference('hi');
    expect(i18next.t('driver:search.results', { count: 1 })).toBe('1 नतीजा');
    expect(i18next.t('driver:search.results', { count: 3 })).toBe('3 नतीजे');
    expect(i18next.t('driver:explore.resultCount', { count: 0 })).toBe('कोई स्टेशन नहीं मिला');
    expect(i18next.t('station:details.connectorsCount', { count: 2 })).toBe('2 कनेक्टर');
    await applyLanguagePreference('en');
  });
});
