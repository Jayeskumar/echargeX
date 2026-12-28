import { getLocales } from 'expo-localization';

/** Languages the UI is translated into. English is the fallback for any key a language lacks. */
export const APP_LANGUAGES = ['en', 'hi'] as const;
export type AppLanguage = (typeof APP_LANGUAGES)[number];

export const FALLBACK_LANGUAGE: AppLanguage = 'en';

/** What the user picked in Settings. `system` follows the device's language list. */
export type LanguagePreference = 'system' | AppLanguage;
export const LANGUAGE_PREFERENCES: readonly LanguagePreference[] = ['system', ...APP_LANGUAGES];

/** Each language's own name, in its own script. Never translated: people look for their language by it. */
export const LANGUAGE_AUTONYMS: Record<AppLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
};

/** BCP-47 tags, so screen readers pronounce a language's name with the right voice (iOS `accessibilityLanguage`). */
export const LANGUAGE_TAGS: Record<AppLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
};

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (APP_LANGUAGES as readonly string[]).includes(value);
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || isAppLanguage(value);
}

/** The subset of expo-localization's `Locale` this module reads (easy to fake in tests). */
export interface DeviceLocale {
  languageCode?: string | null;
  languageTag?: string | null;
}

function readDeviceLocales(): readonly DeviceLocale[] {
  try {
    return getLocales();
  } catch {
    return [];
  }
}

/**
 * The first device language the app supports, in the order the user ranked them in system settings
 * (e.g. a phone set to Tamil, then Hindi, gets Hindi). Anything unsupported falls back to English.
 */
export function detectDeviceLanguage(locales: readonly DeviceLocale[] = readDeviceLocales()): AppLanguage {
  for (const locale of locales) {
    const code = (locale.languageCode || locale.languageTag?.split(/[-_]/)[0] || '').toLowerCase();
    if (isAppLanguage(code)) return code;
  }
  return FALLBACK_LANGUAGE;
}

/** The language to render for a stored preference. */
export function resolveLanguage(preference: LanguagePreference, locales?: readonly DeviceLocale[]): AppLanguage {
  return preference === 'system' ? detectDeviceLanguage(locales) : preference;
}
