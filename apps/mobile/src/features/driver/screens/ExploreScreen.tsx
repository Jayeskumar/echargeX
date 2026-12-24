import { haversineKm, type GeoPoint, type StationSearchResult, type StationSort } from '@echargex/shared';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStationSearch } from '@/api/hooks';
import { Banner, Icon, IconButton, SegmentedControl, Text } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { StationMap, type StationMapHandle } from '@/features/map/StationMap';
import { useVendorMap } from '@/features/station/useVendorColors';
import { analytics } from '@/services/analytics';
import { openDirections } from '@/services/directions';
import { countActiveFilters, DEFAULT_FILTERS, useFiltersStore } from '@/stores/filters';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { useTheme } from '@/theme';

import { useExploreStore } from '../exploreStore';
import { activeFilterNames, filtersToQuery } from '../filtersToQuery';
import { ExploreSearchBar } from '../ExploreSearchBar';
import { LocationDeniedBanner, LocationPrimerCard } from '../LocationCards';
import { QuickFilterBar } from '../QuickFilterBar';
import { StationListView } from '../StationListView';
import { StationPeekCard } from '../StationPeekCard';
import { useLocationPermission } from '../useLocationPermission';

const EXPLORE_PAGE_SIZE = 200;
const USER_ZOOM = 13;
const FOCUS_ZOOM = 11.5;

/**
 * Explore — the driver home screen: clustered map + list of chargers from every vendor,
 * quick filters, location handling and the selected-station peek card.
 */
export default function ExploreScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // Narrow phones (e.g. 360dp Android) need the room for the result count.
  const compactHeader = windowWidth < COMPACT_HEADER_MAX_WIDTH;
  const mapRef = useRef<StationMapHandle>(null);

  // ---- Preferences & filters -------------------------------------------------------------
  const view = usePreferencesStore((s) => s.exploreView);
  const setExploreView = usePreferencesStore((s) => s.setExploreView);
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const filters = useFiltersStore((s) => s.filters);
  const setFilters = useFiltersStore((s) => s.setFilters);
  const resetFilters = useFiltersStore((s) => s.reset);
  const activeFilterCount = countActiveFilters(filters);

  // ---- Location ----------------------------------------------------------------------------
  const position = useLocationStore((s) => s.position);
  const isLocating = useLocationStore((s) => s.isLocating);
  const permission = useLocationPermission();
  const primerDismissed = useExploreStore((s) => s.primerDismissed);
  const deniedDismissed = useExploreStore((s) => s.deniedBannerDismissed);
  const dismissPrimer = useExploreStore((s) => s.dismissPrimer);
  const dismissDenied = useExploreStore((s) => s.dismissDeniedBanner);

  const [initialCenter] = useState<GeoPoint>(
    () => useExploreStore.getState().focusRequest?.center ?? useLocationStore.getState().effectiveCenter,
  );
  const [searchCenter, setSearchCenter] = useState<GeoPoint>(initialCenter);
  const searchCenterRef = useRef(searchCenter);
  /** Once the driver explicitly moves the search (search this area / city), GPS fixes stop re-centring it. */
  const userMovedSearch = useRef(false);
  const mapCenterRef = useRef<GeoPoint>(initialCenter);
  const [showSearchArea, setShowSearchArea] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    searchCenterRef.current = searchCenter;
    useExploreStore.setState({ activeCenter: searchCenter });
  }, [searchCenter]);

  // First GPS fix (silent refresh or after the primer): centre the search on the driver.
  const hadPosition = useRef(!!useLocationStore.getState().position);
  useEffect(
    () =>
      useLocationStore.subscribe((s) => {
        if (!s.position || hadPosition.current) return;
        hadPosition.current = true;
        if (userMovedSearch.current) return;
        setSearchCenter(s.position);
        mapRef.current?.flyTo(s.position, USER_ZOOM);
      }),
    [],
  );

  // Focus requests from other screens (e.g. Search → city).
  useEffect(() => {
    if (useExploreStore.getState().focusRequest) {
      // Already applied via initialCenter.
      userMovedSearch.current = true;
      useExploreStore.getState().clearFocus();
    }
    return useExploreStore.subscribe((s) => {
      const req = s.focusRequest;
      if (!req) return;
      userMovedSearch.current = true;
      setSearchCenter(req.center);
      mapCenterRef.current = req.center;
      setShowSearchArea(false);
      setSelectedId(null);
      mapRef.current?.flyTo(req.center, req.zoom ?? FOCUS_ZOOM);
      useExploreStore.getState().clearFocus();
    });
  }, []);

  // ---- Search ------------------------------------------------------------------------------
  const query = useMemo(() => filtersToQuery(filters, searchCenter, { pageSize: EXPLORE_PAGE_SIZE }), [filters, searchCenter]);
  const search = useStationSearch(query);
  const stations = useMemo(() => search.data?.items ?? [], [search.data]);
  const total = search.data?.total ?? 0;
  const vendorMap = useVendorMap();

  const searchSource = useRef<'initial' | 'pan' | 'refresh' | 'filters'>('initial');
  useEffect(() => {
    if (!search.data || search.isPlaceholderData) return;
    analytics.track('search_performed', {
      has_text: false,
      filter_count: countActiveFilters(filters),
      min_power_kw: filters.minPowerKw,
      available_only: filters.availableOnly,
      radius_km: filters.radiusKm,
      sort: filters.sort,
      result_count: search.data.total,
      source: searchSource.current,
    });
    if (search.data.total === 0) analytics.track('empty_results_shown', { filter_count: countActiveFilters(filters) });
    searchSource.current = 'filters';
    // Only when a new result set lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.dataUpdatedAt]);

  // ---- Selection ---------------------------------------------------------------------------
  // A selection that is no longer in the result set (e.g. filtered out) is simply not shown.
  const selected = useMemo(() => (selectedId ? (stations.find((s) => s.id === selectedId) ?? null) : null), [selectedId, stations]);

  // Android back closes the peek card before leaving the screen.
  useFocusEffect(
    useCallback(() => {
      if (!selectedId) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setSelectedId(null);
        return true;
      });
      return () => sub.remove();
    }, [selectedId]),
  );

  const onSelectStation = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) analytics.track('station_pin_tapped', { station_id: id });
  }, []);

  // ---- Map camera ---------------------------------------------------------------------------
  const onRegionDidChange = useCallback(
    (center: GeoPoint) => {
      mapCenterRef.current = center;
      const threshold = Math.max(1.5, filters.radiusKm * 0.3);
      const far = haversineKm(center, searchCenterRef.current) > threshold;
      setShowSearchArea((prev) => (prev === far ? prev : far));
    },
    [filters.radiusKm],
  );

  const onSearchThisArea = useCallback(() => {
    const center = mapCenterRef.current;
    analytics.track('search_area_tapped', { distance_moved_km: Math.round(haversineKm(center, searchCenterRef.current) * 10) / 10 });
    userMovedSearch.current = true;
    searchSource.current = 'pan';
    setSearchCenter(center);
    setShowSearchArea(false);
    setSelectedId(null);
  }, []);

  const onLocate = useCallback(async () => {
    const p = await useLocationStore.getState().requestAndLocate();
    analytics.track('location_permission_result', { result: useLocationStore.getState().permission, prompt: 'os' });
    if (p) {
      userMovedSearch.current = false;
      hadPosition.current = true;
      setSearchCenter(p);
      mapCenterRef.current = p;
      setShowSearchArea(false);
      mapRef.current?.flyTo(p, USER_ZOOM);
    } else {
      useExploreStore.setState({ deniedBannerDismissed: false });
      await permission.recheck();
    }
  }, [permission]);

  const onAllowPrimer = useCallback(() => {
    dismissPrimer();
    onLocate();
  }, [dismissPrimer, onLocate]);

  // ---- Navigation ---------------------------------------------------------------------------
  const openDetails = useCallback((station: StationSearchResult, source: 'map' | 'list' = 'map') => {
    router.push({ pathname: '/station/[id]', params: { id: station.id, source } });
  }, []);
  const onNavigate = useCallback((station: StationSearchResult) => {
    openDirections(station.location, station.name, station.id);
  }, []);
  const onPeekDetails = useCallback((s: StationSearchResult) => openDetails(s, 'map'), [openDetails]);
  const onListPress = useCallback(
    (s: StationSearchResult, index: number) => {
      analytics.track('list_item_tapped', { station_id: s.id, position: index, sort: filters.sort });
      openDetails(s, 'list');
    },
    [openDetails, filters.sort],
  );
  const onClosePeek = useCallback(() => setSelectedId(null), []);

  const onSortChange = useCallback(
    (sort: StationSort) => {
      analytics.track('sort_changed', { sort });
      setFilters({ sort });
    },
    [setFilters],
  );

  const onResetFilters = useCallback(() => {
    analytics.track('filters_reset', { previous_filter_count: countActiveFilters(useFiltersStore.getState().filters) });
    resetFilters();
  }, [resetFilters]);

  const onWidenRadius = useCallback(() => {
    const next = Math.min(100, Math.max(DEFAULT_FILTERS.radiusKm, filters.radiusKm * 2));
    analytics.track('filter_applied', { filters: activeFilterNames(filters).join(','), filter_count: activeFilterCount, radius_km: next });
    setFilters({ radiusKm: next });
  }, [filters, activeFilterCount, setFilters]);

  const [refreshing, setRefreshing] = useState(false);
  const { refetch } = search;
  const onRefresh = useCallback(async () => {
    searchSource.current = 'refresh';
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  // ---- View mode ----------------------------------------------------------------------------
  const [mapMounted, setMapMounted] = useState(view === 'map');
  // The view can also be switched from elsewhere (e.g. Search → city): mount the map lazily, once.
  if (view === 'map' && !mapMounted) setMapMounted(true);
  const onChangeView = useCallback(
    (next: 'map' | 'list') => {
      analytics.track('view_mode_toggled', { to: next });
      if (next === 'map') setMapMounted(true);
      setExploreView(next);
    },
    [setExploreView],
  );
  const viewOptions = useMemo(
    () => [
      { value: 'map' as const, label: tr('explore.viewMap'), icon: 'map-outline' },
      { value: 'list' as const, label: tr('explore.viewList'), icon: 'format-list-bulleted' },
    ],
    [tr],
  );

  // ---- Layout measurements -------------------------------------------------------------------
  const [overlayHeight, setOverlayHeight] = useState(insets.top + 160);
  const onOverlayLayout = useCallback((e: LayoutChangeEvent) => setOverlayHeight(Math.round(e.nativeEvent.layout.height)), []);
  const [peekHeight, setPeekHeight] = useState(0);
  const onPeekLayout = useCallback((e: LayoutChangeEvent) => setPeekHeight(Math.round(e.nativeEvent.layout.height)), []);
  const bottomStackOffset = selected ? peekHeight + t.spacing.md * 2 : t.spacing.md;

  const showPrimer = permission.status === 'undetermined' && !primerDismissed && !position;
  const showDenied = permission.status === 'denied' && !deniedDismissed && !position;
  const isMap = view === 'map';

  return (
    <View style={styles.root} testID="explore-screen">
      {mapMounted ? (
        <View style={StyleSheet.absoluteFill} accessibilityLabel={tr('explore.mapA11y')} importantForAccessibility={isMap ? 'auto' : 'no-hide-descendants'}>
          <StationMap
            ref={mapRef}
            stations={stations}
            selectedId={selected?.id ?? null}
            initialCenter={searchCenter}
            showUserLocation={permission.status === 'granted'}
            onSelectStation={onSelectStation}
            onRegionDidChange={onRegionDidChange}
            attributionBottom={bottomStackOffset}
            compassTop={overlayHeight + t.spacing.sm}
          />
        </View>
      ) : null}

      {!isMap ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.background }]}>
          <StationListView
            stations={stations}
            total={total}
            radiusKm={filters.radiusKm}
            isLoading={search.isPending}
            error={search.isError && !search.data ? search.error : null}
            isRefreshing={refreshing}
            onRefresh={onRefresh}
            sort={filters.sort}
            onSortChange={onSortChange}
            onPressStation={onListPress}
            vendorMap={vendorMap}
            distanceUnit={distanceUnit}
            activeFilterCount={activeFilterCount}
            onResetFilters={onResetFilters}
            onWidenRadius={filters.radiusKm < 100 ? onWidenRadius : undefined}
            contentTop={overlayHeight + t.spacing.sm}
          />
        </View>
      ) : null}

      {/* ---- Floating header ---- */}
      <View
        pointerEvents="box-none"
        onLayout={onOverlayLayout}
        style={[
          styles.overlay,
          { paddingTop: insets.top + t.spacing.sm, gap: t.spacing.sm, paddingBottom: t.spacing.sm },
          !isMap && { backgroundColor: t.colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border },
        ]}
      >
        <ExploreSearchBar
          activeFilterCount={activeFilterCount}
          onSearchPress={() => router.push('/search')}
          onFiltersPress={() => router.push('/filters')}
        />
        <QuickFilterBar elevated={isMap} />
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, paddingHorizontal: t.layout.screenPadding }}>
          <ResultPill
            total={total}
            loading={search.isPending}
            fetching={search.isFetching}
            error={search.isError && !search.data}
            onRetry={onRefresh}
          />
          {isDemoMode ? <DemoChip compact={compactHeader} /> : null}
          <View style={{ flex: 1 }} />
          <SegmentedControl
            options={viewOptions}
            value={view}
            onChange={onChangeView}
            style={{ width: 148, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border }}
          />
        </View>
        {showPrimer ? <LocationPrimerCard onAllow={onAllowPrimer} onLater={dismissPrimer} loading={isLocating} /> : null}
        {showDenied ? <LocationDeniedBanner onDismiss={dismissDenied} /> : null}
        {isMap && showSearchArea ? (
          <Pressable
            testID="search-this-area"
            accessibilityRole="button"
            accessibilityLabel={tr('explore.searchThisArea')}
            accessibilityHint={tr('explore.searchThisAreaHint')}
            onPress={onSearchThisArea}
            style={({ pressed }) => [
              styles.searchArea,
              {
                gap: t.spacing.xs,
                paddingHorizontal: t.spacing.lg,
                borderRadius: t.radii.pill,
                backgroundColor: t.colors.text,
                opacity: pressed ? 0.85 : 1,
                ...t.elevation(2),
              },
            ]}
          >
            <Icon name="refresh" size={18} color="surface" />
            <Text variant="label" color="surface">
              {tr('explore.searchThisArea')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* ---- Map controls + peek card ---- */}
      {isMap ? (
        <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: t.spacing.md }]}>
          <View pointerEvents="box-none" style={{ alignItems: 'flex-end', paddingHorizontal: t.spacing.md, marginBottom: t.spacing.md }}>
            {isLocating ? (
              <View
                style={[styles.fab, { backgroundColor: t.colors.surface, ...t.elevation(2) }]}
                accessible
                accessibilityLabel={tr('explore.locating')}
              >
                <ActivityIndicator color={t.colors.primary} />
              </View>
            ) : (
              <IconButton
                testID="locate-me"
                icon={position ? 'crosshairs-gps' : 'crosshairs'}
                variant="surface"
                color={position ? t.colors.secondary : t.colors.text}
                accessibilityLabel={tr('explore.locateMe')}
                onPress={onLocate}
              />
            )}
          </View>
          {selected ? (
            <StationPeekCard
              station={selected}
              brandColor={vendorMap.get(selected.vendorId)?.brandColor}
              distanceUnit={distanceUnit}
              onNavigate={onNavigate}
              onDetails={onPeekDetails}
              onClose={onClosePeek}
              onLayout={onPeekLayout}
            />
          ) : null}
        </View>
      ) : null}

      {isMap && search.isError && !search.data ? (
        <View style={[styles.bottom, { padding: t.spacing.md, paddingBottom: t.spacing.md + 56 }]} pointerEvents="box-none">
          <Banner tone="danger" icon="alert-circle-outline" message={tr('explore.mapError')} actionLabel={tr('explore.mapErrorRetry')} onAction={onRefresh} />
        </View>
      ) : null}
    </View>
  );
}

function ResultPill({ total, loading, fetching, error, onRetry }: { total: number; loading: boolean; fetching: boolean; error: boolean; onRetry: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const label = error ? tr('explore.mapError') : loading ? tr('explore.loadingStations') : fetching ? tr('explore.updating') : tr('explore.resultCount', { count: total });
  return (
    <Pressable
      disabled={!error}
      onPress={onRetry}
      accessibilityRole={error ? 'button' : 'text'}
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.xs,
        minHeight: 32,
        flexShrink: 1,
        paddingHorizontal: t.spacing.md,
        borderRadius: t.radii.pill,
        backgroundColor: t.colors.surface,
        borderWidth: 1,
        borderColor: t.colors.border,
      }}
    >
      {loading || fetching ? (
        <ActivityIndicator size="small" color={t.colors.primary} />
      ) : (
        <Icon name={error ? 'alert-circle-outline' : 'ev-station'} size={16} color={error ? 'danger' : 'primary'} />
      )}
      <Text variant="captionStrong" color={error ? 'danger' : 'text'} numberOfLines={1} tabular style={{ flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

function DemoChip({ compact }: { compact: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  return (
    <View
      accessible
      accessibilityLabel={tr('explore.demoDataA11y')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        minHeight: 24,
        paddingHorizontal: t.spacing.sm,
        borderRadius: t.radii.pill,
        backgroundColor: t.colors.toneBg.info,
      }}
    >
      <Icon name="flask-outline" size={compact ? 14 : 12} color={t.colors.toneFg.info} />
      {compact ? null : (
        <Text variant="overline" color={t.colors.toneFg.info}>
          {tr('explore.demoData')}
        </Text>
      )}
    </View>
  );
}

/** Below this window width the demo chip collapses to its icon (its accessibility label is unchanged). */
const COMPACT_HEADER_MAX_WIDTH = 380;

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fab: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  searchArea: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', minHeight: 40 },
});
