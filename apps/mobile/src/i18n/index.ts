import i18next, { changeLanguage, use as registerI18nextPlugin } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { AppState, type AppStateStatus } from 'react-native';

import { logger } from '@/services/logger';
import { usePreferencesStore } from '@/stores/preferences';

import { APP_LANGUAGES, FALLBACK_LANGUAGE, resolveLanguage, type AppLanguage, type LanguagePreference } from './language';
import enAccount from './locales/en/account.json';
import enAdmin from './locales/en/admin.json';
import enAuth from './locales/en/auth.json';
import enCommon from './locales/en/common.json';
import enDriver from './locales/en/driver.json';
import enOnboarding from './locales/en/onboarding.json';
import enStation from './locales/en/station.json';
import enVendor from './locales/en/vendor.json';
import hiAccount from './locales/hi/account.json';
import hiAdmin from './locales/hi/admin.json';
import hiAuth from './locales/hi/auth.json';
import hiCommon from './locales/hi/common.json';
import hiDriver from './locales/hi/driver.json';
import hiOnboarding from './locales/hi/onboarding.json';
import hiStation from './locales/hi/station.json';
import hiVendor from './locales/hi/vendor.json';

export * from './language';

export const NAMESPACES = ['common', 'onboarding', 'auth', 'driver', 'station', 'vendor', 'account', 'admin'] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** All bundled translations. A key missing from `hi` falls back to `en` (fallbackLng). */
export const resources = {
  en: { common: enCommon, onboarding: enOnboarding, auth: enAuth, driver: enDriver, station: enStation, vendor: enVendor, account: enAccount, admin: enAdmin },
  hi: { common: hiCommon, onboarding: hiOnboarding, auth: hiAuth, driver: hiDriver, station: hiStation, vendor: hiVendor, account: hiAccount, admin: hiAdmin },
} as const;

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = APP_LANGUAGES;

/**
 * Renders the app in the language a preference resolves to. Resources are bundled, so the switch is
 * immediate: every `useTranslation` consumer re-renders on i18next's `languageChanged`, no restart.
 * Number, money and date formatting stay on en-IN (Latin digits), as is usual in Hindi apps.
 */
export function applyLanguagePreference(preference: LanguagePreference): Promise<void> {
  const next = resolveLanguage(preference);
  if (i18next.language === next) return Promise.resolve();
  return changeLanguage(next).then(
    () => undefined,
    (e: unknown) => logger.error('i18n', `Couldn't switch the language to ${next}`, e),
  );
}

/** Keeps i18next in step with the persisted preference: on hydration, on every change, and on app resume. */
function bindLanguageToPreferences(): void {
  usePreferencesStore.subscribe((state, prev) => {
    // Hydration lands here too, before `hydrated` flips and the splash hides, so the first frame is in the right language.
    if (state.language !== prev.language) void applyLanguagePreference(state.language);
  });
  // `system` follows the phone: re-check on resume in case the device language changed in system settings.
  AppState.addEventListener('change', (status: AppStateStatus) => {
    if (status === 'active' && usePreferencesStore.getState().language === 'system') void applyLanguagePreference('system');
  });
}

if (!i18next.isInitialized) {
  registerI18nextPlugin(initReactI18next).init({
    resources,
    lng: resolveLanguage(usePreferencesStore.getState().language),
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: [...APP_LANGUAGES],
    ns: [...NAMESPACES],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  bindLanguageToPreferences();
}

export default i18next;
