import { DEFAULT_CENTER, type GeoPoint } from '@echargex/shared';
import * as Location from 'expo-location';
import { create } from 'zustand';

import { logger } from '@/services/logger';

export type LocationPermission = 'undetermined' | 'granted' | 'denied';

interface LocationState {
  permission: LocationPermission;
  /** Last known device position, or null if unknown. */
  position: GeoPoint | null;
  /** Position used for searches: device position, else DEFAULT_CENTER. */
  effectiveCenter: GeoPoint;
  isLocating: boolean;
  lastUpdatedAt: number | null;
  /** Ask for permission (if needed) and refresh the position. Safe to call repeatedly. */
  requestAndLocate(): Promise<GeoPoint | null>;
  /** Refresh without prompting (only if already granted). */
  refresh(): Promise<GeoPoint | null>;
}

async function readPosition(): Promise<GeoPoint | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
    if (last) {
      // Refresh in the background for accuracy, but return the fast fix immediately.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then((p) => useLocationStore.getState()._set({ lat: p.coords.latitude, lng: p.coords.longitude }))
        .catch(() => undefined);
      return { lat: last.coords.latitude, lng: last.coords.longitude };
    }
    const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: cur.coords.latitude, lng: cur.coords.longitude };
  } catch (e) {
    logger.warn('location', 'Unable to read position', e);
    return null;
  }
}

export const useLocationStore = create<LocationState & { _set(p: GeoPoint): void }>()((set, get) => ({
  permission: 'undetermined',
  position: null,
  effectiveCenter: DEFAULT_CENTER,
  isLocating: false,
  lastUpdatedAt: null,
  _set: (p) => set({ position: p, effectiveCenter: p, lastUpdatedAt: Date.now() }),
  requestAndLocate: async () => {
    if (get().isLocating) return get().position;
    set({ isLocating: true });
    try {
      const current = await Location.getForegroundPermissionsAsync();
      let status = current.status;
      if (status !== 'granted' && current.canAskAgain) {
        status = (await Location.requestForegroundPermissionsAsync()).status;
      }
      const permission: LocationPermission = status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
      set({ permission });
      if (permission !== 'granted') return null;
      const p = await readPosition();
      if (p) get()._set(p);
      return p;
    } catch (e) {
      logger.warn('location', 'Permission flow failed', e);
      return null;
    } finally {
      set({ isLocating: false });
    }
  },
  refresh: async () => {
    const { status } = await Location.getForegroundPermissionsAsync().catch(() => ({ status: 'undetermined' as const }));
    if (status !== 'granted') return null;
    set({ permission: 'granted', isLocating: true });
    const p = await readPosition();
    if (p) get()._set(p);
    set({ isLocating: false });
    return p;
  },
}));
