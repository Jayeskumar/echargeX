import type { GeoPoint, StationSearchResult } from '@echargex/shared';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  UserLocation,
  type CameraRef,
  type GeoJSONSourceRef,
  type PressEventWithFeatures,
  type ViewPadding,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import React, { memo, useCallback, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { env } from '@/config/env';
import { analytics } from '@/services/analytics';
import { logger } from '@/services/logger';
import { resolveMapStyleUrl, useTheme } from '@/theme';

import { stationsSignature, stationsToFeatureCollection } from './stationFeatures';

export interface StationMapHandle {
  /** Animate the camera to a point (keeps the current zoom unless one is given). */
  flyTo(point: GeoPoint, zoom?: number, padding?: ViewPadding): void;
}

export interface StationMapProps {
  stations: readonly StationSearchResult[];
  selectedId: string | null;
  initialCenter: GeoPoint;
  initialZoom?: number;
  showUserLocation: boolean;
  onSelectStation: (id: string | null) => void;
  /** Fired when the camera settles. */
  onRegionDidChange?: (center: GeoPoint, zoom: number, userInteraction: boolean) => void;
  onMapLoadError?: () => void;
  /** Bottom offset for the (licence-required) attribution button, e.g. above an overlay card. */
  attributionBottom: number;
  /** Top offset for the compass (below floating search UI). */
  compassTop: number;
  ref?: Ref<StationMapHandle>;
}

const SOURCE_ID = 'ecx-stations';
const CLUSTER_RADIUS = 48;
const CLUSTER_MAX_ZOOM = 14;
const LABEL_FONT = ['Noto Sans Bold'];

/**
 * Clustered station map (MapLibre, OpenFreeMap tiles).
 * The GeoJSON is rebuilt only when the rendered data actually changes (ids/status/power),
 * and selection is applied through a layer filter so tapping a pin never re-sends the source.
 */
export const StationMap = memo(function StationMap({
  stations,
  selectedId,
  initialCenter,
  initialZoom = 11.5,
  showUserLocation,
  onSelectStation,
  onRegionDidChange,
  onMapLoadError,
  attributionBottom,
  compassTop,
  ref,
}: StationMapProps) {
  const t = useTheme();
  const c = t.colors;
  const cameraRef = useRef<CameraRef>(null);
  const sourceRef = useRef<GeoJSONSourceRef>(null);
  const zoomRef = useRef(initialZoom);

  const signature = useMemo(() => stationsSignature(stations), [stations]);
  // Rebuild only when the signature changes, not on every refetch that returns equal data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => stationsToFeatureCollection(stations), [signature]);

  const initialViewState = useMemo(
    () => ({ center: [initialCenter.lng, initialCenter.lat] as [number, number], zoom: initialZoom }),
    // Only the first value matters (it is an *initial* state).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      flyTo: (point, zoom, padding) => {
        cameraRef.current?.easeTo({
          center: [point.lng, point.lat],
          zoom: zoom ?? zoomRef.current,
          padding,
          duration: 600,
          easing: 'ease',
        });
      },
    }),
    [],
  );

  const handleSourcePress = useCallback(
    async (e: NativeSyntheticEvent<PressEventWithFeatures>) => {
      e.stopPropagation();
      const feature = e.nativeEvent.features[0];
      if (!feature) return;
      const props = (feature.properties ?? {}) as Record<string, unknown>;
      if (props.cluster && typeof props.cluster_id === 'number' && feature.geometry.type === 'Point') {
        const [lng, lat] = feature.geometry.coordinates as [number, number];
        analytics.track('cluster_tapped', { cluster_size: Number(props.point_count ?? 0), zoom: Math.round(zoomRef.current) });
        try {
          const zoom = await sourceRef.current?.getClusterExpansionZoom(props.cluster_id);
          cameraRef.current?.easeTo({ center: [lng, lat], zoom: Math.min((zoom ?? zoomRef.current + 2) + 0.25, 18), duration: 500, easing: 'ease' });
        } catch (err) {
          logger.warn('map', 'Cluster expansion failed', err);
          cameraRef.current?.easeTo({ center: [lng, lat], zoom: zoomRef.current + 2, duration: 500 });
        }
        return;
      }
      if (typeof props.id === 'string') onSelectStation(props.id);
    },
    [onSelectStation],
  );

  const handleMapPress = useCallback(() => onSelectStation(null), [onSelectStation]);

  const handleRegionDidChange = useCallback(
    (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      const { center, zoom, userInteraction } = e.nativeEvent;
      zoomRef.current = zoom;
      onRegionDidChange?.({ lng: center[0], lat: center[1] }, zoom, userInteraction);
    },
    [onRegionDidChange],
  );

  // Dark basemap in dark mode; if that style can't load, fall back to the (verified) light style once.
  const [darkStyleFailed, setDarkStyleFailed] = useState(false);
  const darkStyleUrl = resolveMapStyleUrl('dark', env.mapStyleUrl, env.mapStyleUrlDark);
  const usingDarkStyle = t.isDark && !darkStyleFailed && darkStyleUrl !== env.mapStyleUrl;
  const mapStyle = usingDarkStyle ? darkStyleUrl : env.mapStyleUrl;

  const handleLoadError = useCallback(() => {
    if (usingDarkStyle) {
      logger.warn('map', 'Dark map style failed to load; falling back to the light style', { url: darkStyleUrl });
      setDarkStyleFailed(true);
      return;
    }
    logger.warn('map', 'Map style failed to load');
    onMapLoadError?.();
  }, [onMapLoadError, usingDarkStyle, darkStyleUrl]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyle}
      logo={false}
      attribution
      attributionPosition={{ bottom: attributionBottom, left: t.spacing.sm }}
      compass
      compassPosition={{ top: compassTop, right: t.spacing.md }}
      scaleBar={false}
      touchPitch={false}
      tintColor={c.primary}
      onPress={handleMapPress}
      onRegionDidChange={handleRegionDidChange}
      onDidFailLoadingMap={handleLoadError}
      accessibilityElementsHidden={false}
    >
      <Camera ref={cameraRef} initialViewState={initialViewState} minZoom={3} maxZoom={19} />
      {showUserLocation ? <UserLocation accuracy animated /> : null}
      <GeoJSONSource
        id={SOURCE_ID}
        ref={sourceRef}
        data={data}
        cluster
        clusterRadius={CLUSTER_RADIUS}
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
        onPress={handleSourcePress}
        hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
      >
        {/* Clusters: colour + size step with the number of stations. */}
        <Layer
          id="ecx-cluster-halo"
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-color': ['step', ['get', 'point_count'], c.primary, 10, c.secondary, 50, c.status.busy],
            'circle-radius': ['step', ['get', 'point_count'], 24, 10, 30, 50, 38],
            'circle-opacity': 0.22,
          }}
        />
        <Layer
          id="ecx-clusters"
          type="circle"
          filter={['has', 'point_count']}
          paint={{
            'circle-color': ['step', ['get', 'point_count'], c.primary, 10, c.secondary, 50, c.status.busy],
            'circle-radius': ['step', ['get', 'point_count'], 16, 10, 21, 50, 27],
            'circle-stroke-width': 2,
            'circle-stroke-color': c.surface,
          }}
        />
        <Layer
          id="ecx-cluster-count"
          type="symbol"
          filter={['has', 'point_count']}
          layout={{
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': LABEL_FONT,
            'text-size': 13,
            'text-allow-overlap': true,
            'text-ignore-placement': true,
          }}
          paint={{ 'text-color': c.onPrimary }}
        />

        {/* DC fast stations get an outer ring in their availability colour. */}
        <Layer
          id="ecx-station-fast-ring"
          type="circle"
          filter={['all', ['!', ['has', 'point_count']], ['==', ['get', 'fast'], true]]}
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 9, 14, 15, 18, 19],
            'circle-color': 'transparent',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': [
              'match',
              ['get', 'availability'],
              'AVAILABLE',
              c.status.available,
              'BUSY',
              c.status.busy,
              'OFFLINE',
              c.status.offline,
              c.status.unknown,
            ],
            'circle-stroke-opacity': 0.55,
          }}
        />
        <Layer
          id="ecx-stations"
          type="circle"
          filter={['!', ['has', 'point_count']]}
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 5, 14, 9, 18, 12],
            'circle-color': [
              'match',
              ['get', 'availability'],
              'AVAILABLE',
              c.status.available,
              'BUSY',
              c.status.busy,
              'OFFLINE',
              c.status.offline,
              c.status.unknown,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': c.surface,
          }}
        />
        <Layer
          id="ecx-station-selected"
          type="circle"
          filter={['==', ['get', 'id'], selectedId ?? '']}
          paint={{
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 10, 14, 14, 18, 17],
            'circle-color': [
              'match',
              ['get', 'availability'],
              'AVAILABLE',
              c.status.available,
              'BUSY',
              c.status.busy,
              'OFFLINE',
              c.status.offline,
              c.status.unknown,
            ],
            'circle-stroke-width': 4,
            'circle-stroke-color': c.text,
          }}
        />
        <Layer
          id="ecx-station-label"
          type="symbol"
          minzoom={13}
          filter={['!', ['has', 'point_count']]}
          layout={{
            'text-field': ['get', 'label'],
            'text-font': LABEL_FONT,
            'text-size': 11,
            'text-offset': [0, 1.6],
            'text-anchor': 'top',
            'text-optional': true,
          }}
          paint={{ 'text-color': c.text, 'text-halo-color': c.surface, 'text-halo-width': 1.5 }}
        />
      </GeoJSONSource>
    </Map>
  );
});
