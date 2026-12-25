/**
 * MapLibre style presets. OpenFreeMap (https://openfreemap.org) is free and keyless.
 * NOTE: the `dark` / `fiord` style names are based on OpenFreeMap's published style list and could
 * not be verified from the build sandbox (tiles.openfreemap.org is unreachable there).
 */
export const OPENFREEMAP_STYLES = {
  /** Default light street style (current `env.mapStyleUrl`). */
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  /** Light, low-contrast basemap — good under dense pins. */
  positron: 'https://tiles.openfreemap.org/styles/positron',
  bright: 'https://tiles.openfreemap.org/styles/bright',
  /** Neutral dark basemap (recommended for dark mode). */
  dark: 'https://tiles.openfreemap.org/styles/dark',
  /** Blue-grey dark basemap (alternative dark look, closer to the navy UI). */
  fiord: 'https://tiles.openfreemap.org/styles/fiord',
} as const;

const OPENFREEMAP_HOST = 'tiles.openfreemap.org';

/**
 * Picks the style URL for the active colour scheme. When no distinct dark style is configured
 * (dark === light) and the light style is OpenFreeMap, falls back to OpenFreeMap's dark style so
 * dark mode never shows a glaring light basemap. Custom providers are left untouched.
 *
 *   mapStyle={resolveMapStyleUrl(t.scheme, env.mapStyleUrl, env.mapStyleUrlDark)}
 */
export function resolveMapStyleUrl(scheme: 'light' | 'dark', lightUrl: string, darkUrl?: string): string {
  if (scheme === 'light') return lightUrl;
  if (darkUrl && darkUrl !== lightUrl) return darkUrl;
  return lightUrl.includes(OPENFREEMAP_HOST) ? OPENFREEMAP_STYLES.dark : lightUrl;
}
