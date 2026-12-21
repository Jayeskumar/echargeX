import type { GeoPoint } from '@echargex/shared';
import { Linking, Platform } from 'react-native';

import { analytics } from './analytics';
import { logger } from './logger';

/**
 * Hands navigation off to the platform's maps app (no API key required).
 * Android: Google Maps turn-by-turn intent → generic geo: URI → web.
 * iOS: Apple Maps → Google Maps app (if installed) → web.
 */
export async function openDirections(destination: GeoPoint, label?: string, stationId?: string): Promise<void> {
  const { lat, lng } = destination;
  const encodedLabel = encodeURIComponent(label ?? 'Charging station');
  const web = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  const candidates =
    Platform.OS === 'android'
      ? [`google.navigation:q=${lat},${lng}`, `geo:${lat},${lng}?q=${lat},${lng}(${encodedLabel})`, web]
      : Platform.OS === 'ios'
        ? [`maps://?daddr=${lat},${lng}&dirflg=d`, `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`, web]
        : [web];

  analytics.track('navigation_started', { station_id: stationId ?? null });
  for (const url of candidates) {
    try {
      // canOpenURL is restricted for custom schemes on Android 11+, so we attempt to open directly.
      await Linking.openURL(url);
      return;
    } catch (e) {
      logger.debug('directions', `Could not open ${url}`, e);
    }
  }
  logger.warn('directions', 'No maps application could be opened');
}

export async function callPhone(phone: string): Promise<void> {
  try {
    await Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
  } catch (e) {
    logger.warn('linking', 'Unable to start phone call', e);
  }
}
