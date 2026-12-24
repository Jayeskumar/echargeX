import { getLocales } from 'expo-localization';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import account from './locales/en/account.json';
import admin from './locales/en/admin.json';
import auth from './locales/en/auth.json';
import common from './locales/en/common.json';
import driver from './locales/en/driver.json';
import onboarding from './locales/en/onboarding.json';
import station from './locales/en/station.json';
import vendor from './locales/en/vendor.json';

export const NAMESPACES = ['common', 'onboarding', 'auth', 'driver', 'station', 'vendor', 'account', 'admin'] as const;
export type Namespace = (typeof NAMESPACES)[number];

export const resources = {
  en: { common, onboarding, auth, driver, station, vendor, account, admin },
} as const;

export const SUPPORTED_LANGUAGES = Object.keys(resources) as (keyof typeof resources)[];

function detectLanguage(): string {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return (SUPPORTED_LANGUAGES as string[]).includes(code) ? code : 'en';
  } catch {
    return 'en';
  }
}

if (!i18next.isInitialized) {
  i18next.use(initReactI18next).init({
    resources,
    lng: detectLanguage(),
    fallbackLng: 'en',
    ns: [...NAMESPACES],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}

export default i18next;
