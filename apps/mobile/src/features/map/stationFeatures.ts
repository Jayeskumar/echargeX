import type { StationAvailability, StationSearchResult } from '@echargex/shared';

/** Power at/above which a station is marked as DC fast on the map. */
export const DC_FAST_THRESHOLD_KW = 50;

export interface StationFeatureProps {
  id: string;
  availability: StationAvailability;
  fast: boolean;
  power: number;
  /** Short label rendered beside pins at street-level zoom, e.g. "60 kW". */
  label: string;
}

export type StationFeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Point, StationFeatureProps>;

/**
 * Converts search results into a lean GeoJSON FeatureCollection for the clustered map source.
 * Only the properties the map styles need are copied, keeping the native bridge payload small.
 * Callers must memoise the result (the source re-serialises whenever the object identity changes).
 */
export function stationsToFeatureCollection(stations: readonly StationSearchResult[]): StationFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: stations.map((s) => ({
      type: 'Feature',
      id: s.id,
      geometry: { type: 'Point', coordinates: [s.location.lng, s.location.lat] },
      properties: {
        id: s.id,
        availability: s.availability.status,
        fast: s.maxPowerKw >= DC_FAST_THRESHOLD_KW,
        power: s.maxPowerKw,
        label: s.maxPowerKw > 0 ? `${Math.round(s.maxPowerKw)} kW` : '',
      },
    })),
  };
}

/** Stable signature of what the map renders — lets callers skip rebuilding the collection on refetches with identical data. */
export function stationsSignature(stations: readonly StationSearchResult[]): string {
  let sig = '';
  for (const s of stations) sig += `${s.id}:${s.availability.status}:${s.maxPowerKw}|`;
  return sig;
}
