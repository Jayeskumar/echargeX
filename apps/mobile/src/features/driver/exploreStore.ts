import type { GeoPoint } from '@echargex/shared';
import { create } from 'zustand';

/**
 * Ephemeral, cross-screen state for the Explore tab (not persisted):
 *  - focus requests from other screens (e.g. Search → "Mumbai") that move the map,
 *  - whether the location primer was dismissed this session.
 */
interface ExploreState {
  focusRequest: { id: number; center: GeoPoint; zoom?: number; label?: string } | null;
  /** Centre of the current Explore search (mirrored so Filters can show a live result count). */
  activeCenter: GeoPoint | null;
  primerDismissed: boolean;
  deniedBannerDismissed: boolean;
  requestFocus(center: GeoPoint, opts?: { zoom?: number; label?: string }): void;
  clearFocus(): void;
  dismissPrimer(): void;
  dismissDeniedBanner(): void;
}

let seq = 0;

export const useExploreStore = create<ExploreState>()((set) => ({
  focusRequest: null,
  activeCenter: null,
  primerDismissed: false,
  deniedBannerDismissed: false,
  requestFocus: (center, opts) => set({ focusRequest: { id: ++seq, center, zoom: opts?.zoom, label: opts?.label } }),
  clearFocus: () => set({ focusRequest: null }),
  dismissPrimer: () => set({ primerDismissed: true }),
  dismissDeniedBanner: () => set({ deniedBannerDismissed: true }),
}));
