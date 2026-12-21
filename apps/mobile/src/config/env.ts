import Constants from 'expo-constants';

/**
 * Typed, validated runtime configuration. EXPO_PUBLIC_* values are inlined at build time.
 * Never put secrets here — everything in the JS bundle is public.
 */
export type ApiMode = 'mock' | 'http';

const rawMode = process.env.EXPO_PUBLIC_API_MODE;
const apiMode: ApiMode = rawMode === 'http' ? 'http' : 'mock';

export const env = {
  apiMode,
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:3000/v1').replace(/\/+$/, ''),
  /** MapLibre style. OpenFreeMap is free, keyless and open-source (https://openfreemap.org). */
  mapStyleUrl: process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty',
  mapStyleUrlDark: process.env.EXPO_PUBLIC_MAP_STYLE_URL_DARK || process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty',
  googlePlacesApiKey: process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY || '',
  appVersion: Constants.expoConfig?.version ?? '1.0.0',
  variant: (Constants.expoConfig?.extra?.variant as string | undefined) ?? 'preview',
  /** Simulated network latency for the mock backend (ms). */
  mockLatencyMs: Number(process.env.EXPO_PUBLIC_MOCK_LATENCY_MS ?? 350),
  supportEmail: 'support@echargex.app',
  termsUrl: 'https://echargex.app/legal/terms',
  privacyUrl: 'https://echargex.app/legal/privacy',
} as const;

export const isDemoMode = env.apiMode === 'mock';
