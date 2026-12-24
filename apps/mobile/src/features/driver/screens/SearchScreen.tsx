import { MAX_SEARCH_RADIUS_KM, type StationSearchQuery, type StationSearchResult } from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, TextInput, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets/images';
import { useStationSearch } from '@/api/hooks';
import { EmptyState, ErrorState, Icon, IconButton, ListItem, SkeletonListItem, Text } from '@/components/ui';
import { StationCard } from '@/features/station/StationCard';
import { useVendorMap } from '@/features/station/useVendorColors';
import { analytics } from '@/services/analytics';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { useTheme } from '@/theme';

import { KNOWN_CITIES, resolveCity, type KnownCity } from '../cities';
import { useExploreStore } from '../exploreStore';
import { SUGGESTED_CITIES } from '../quickFilters';
import { useDebouncedValue } from '../useDebouncedValue';

const MIN_QUERY = 2;
const CITY_RADIUS_KM = 30;

const keyExtractor = (s: StationSearchResult) => s.id;

/** Full-screen text search across stations, operators, cities and localities. */
export default function SearchScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const debounced = useDebouncedValue(text.trim(), 300);
  const active = debounced.length >= MIN_QUERY;

  const center = useLocationStore((s) => s.effectiveCenter);
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const recent = usePreferencesStore((s) => s.recentSearches);
  const addRecent = usePreferencesStore((s) => s.addRecentSearch);
  const clearRecent = usePreferencesStore((s) => s.clearRecentSearches);
  const vendorMap = useVendorMap();

  // A city name ("Mumbai", "bangalore") searches around that city instead of matching text near the driver.
  const city = useMemo(() => (active ? resolveCity(debounced) : null), [active, debounced]);
  const query = useMemo<StationSearchQuery>(
    () =>
      city
        ? { center: city.center, radiusKm: CITY_RADIUS_KM, sort: 'DISTANCE', pageSize: 50 }
        : { center, text: debounced, radiusKm: MAX_SEARCH_RADIUS_KM, sort: 'DISTANCE', pageSize: 50 },
    [city, center, debounced],
  );
  const results = useStationSearch(query, { enabled: active });
  const nearby = useStationSearch({ center, radiusKm: 25, sort: 'DISTANCE', pageSize: 5 }, { enabled: !active });

  useEffect(() => {
    if (!active || !results.data || results.isPlaceholderData) return;
    analytics.track('search_performed', { has_text: true, result_count: results.data.total, source: city ? 'city' : 'text', radius_km: query.radiusKm });
    // Track once per settled result set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.dataUpdatedAt]);

  const openStation = useCallback(
    (s: StationSearchResult) => {
      if (text.trim().length >= MIN_QUERY) addRecent(text.trim());
      router.push({ pathname: '/station/[id]', params: { id: s.id, source: 'search' } });
    },
    [text, addRecent],
  );

  const showCityOnMap = useCallback(
    (c: KnownCity) => {
      addRecent(c.name);
      Keyboard.dismiss();
      useExploreStore.getState().requestFocus(c.center, { label: c.name });
      if (usePreferencesStore.getState().exploreView !== 'map') usePreferencesStore.getState().setExploreView('map');
      router.back();
    },
    [addRecent],
  );

  const renderItem: ListRenderItem<StationSearchResult> = useCallback(
    ({ item }) => (
      <StationCard station={item} onPress={openStation} brandColor={vendorMap.get(item.vendorId)?.brandColor} distanceUnit={distanceUnit} testID={`search-result-${item.id}`} />
    ),
    [openStation, vendorMap, distanceUnit],
  );

  const searching = active && (results.isPending || (results.isFetching && results.isPlaceholderData));

  const searchBar = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.xs,
        paddingTop: insets.top + t.spacing.sm,
        paddingBottom: t.spacing.sm,
        paddingHorizontal: t.spacing.sm,
        backgroundColor: t.colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: t.colors.border,
      }}
    >
      <IconButton icon="arrow-left" accessibilityLabel={tr('search.back')} onPress={() => router.back()} />
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: t.spacing.sm,
          minHeight: 44,
          paddingHorizontal: t.spacing.md,
          borderRadius: t.radii.pill,
          backgroundColor: t.colors.surfaceAlt,
        }}
      >
        <Icon name="magnify" size={20} color="textMuted" />
        <TextInput
          ref={inputRef}
          testID="search-input"
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => text.trim() && addRecent(text.trim())}
          placeholder={tr('search.placeholder')}
          placeholderTextColor={t.colors.textSubtle}
          selectionColor={t.colors.primary}
          accessibilityLabel={tr('explore.searchA11y')}
          style={[t.typography.body, { flex: 1, color: t.colors.text, paddingVertical: t.spacing.sm }]}
        />
        {searching ? <ActivityIndicator size="small" color={t.colors.primary} accessibilityLabel={tr('search.searching')} /> : null}
        {text ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('search.clear')}
            hitSlop={12}
            onPress={() => {
              setText('');
              inputRef.current?.focus();
            }}
          >
            <Icon name="close-circle" size={20} color="textSubtle" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  let content: React.ReactNode;
  if (!active) {
    content = (
      <FlatList
        data={nearby.data?.items ?? []}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ItemSeparatorComponent={Gap}
        contentContainerStyle={{ padding: t.layout.screenPadding, paddingBottom: insets.bottom + t.spacing.xxl }}
        ListHeaderComponent={
          <View style={{ gap: t.spacing.xl, paddingBottom: t.spacing.md }}>
            {recent.length ? (
              <View style={{ gap: t.spacing.sm }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="overline" color="textMuted" accessibilityRole="header">
                    {tr('search.recent')}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={tr('search.clearRecentA11y')} onPress={clearRecent} hitSlop={12}>
                    <Text variant="label" color="primary">
                      {tr('search.clearRecent')}
                    </Text>
                  </Pressable>
                </View>
                <View style={{ backgroundColor: t.colors.surface, borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' }}>
                  {recent.map((q) => (
                    <ListItem key={q} icon="history" title={q} chevron={false} onPress={() => setText(q)} testID={`recent-${q}`} />
                  ))}
                </View>
              </View>
            ) : null}
            <View style={{ gap: t.spacing.sm }}>
              <Text variant="overline" color="textMuted" accessibilityRole="header">
                {tr('search.suggestions')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
                {SUGGESTED_CITIES.map((name) => {
                  const c = KNOWN_CITIES.find((k) => k.name === name)!;
                  return (
                    <Pressable
                      key={name}
                      testID={`city-${name}`}
                      accessibilityRole="button"
                      accessibilityLabel={tr('search.cityA11y', { city: name })}
                      onPress={() => showCityOnMap(c)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: t.spacing.xs,
                        minHeight: 40,
                        paddingHorizontal: t.spacing.md,
                        borderRadius: t.radii.pill,
                        backgroundColor: pressed ? t.colors.surfaceAlt : t.colors.surface,
                        borderWidth: 1,
                        borderColor: t.colors.border,
                      })}
                    >
                      <Icon name="city-variant-outline" size={16} color="secondary" />
                      <Text variant="label">{name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {nearby.data?.items.length ? (
              <Text variant="overline" color="textMuted" accessibilityRole="header">
                {tr('search.nearby')}
              </Text>
            ) : null}
          </View>
        }
      />
    );
  } else if (results.isError && !results.data) {
    content = <ErrorState error={results.error} onRetry={() => results.refetch()} />;
  } else if (results.isPending) {
    content = (
      <View style={{ padding: t.layout.screenPadding }}>
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else {
    const items = results.data?.items ?? [];
    content = (
      <FlatList
        testID="search-results"
        data={items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ItemSeparatorComponent={Gap}
        initialNumToRender={8}
        windowSize={9}
        contentContainerStyle={{ padding: t.layout.screenPadding, paddingBottom: insets.bottom + t.spacing.xxl, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: t.spacing.md, paddingBottom: t.spacing.md }}>
            {city ? (
              <View style={{ backgroundColor: t.colors.surface, borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' }}>
                <ListItem icon="map-search-outline" iconColor={t.colors.secondary} title={city.name} subtitle={tr('search.cityA11y', { city: city.name })} onPress={() => showCityOnMap(city)} />
              </View>
            ) : null}
            {items.length ? (
              <Text variant="captionStrong" color="textMuted" accessibilityLiveRegion="polite">
                {tr('search.results', { count: results.data?.total ?? items.length })}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState image={images.empty.search} title={tr('search.noResultsTitle', { query: debounced })} message={tr('search.noResultsMessage')} />
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }} testID="search-screen">
      <Stack.Screen options={{ headerShown: false, animation: 'fade' }} />
      {searchBar}
      {content}
    </View>
  );
}

function Gap() {
  const t = useTheme();
  return <View style={{ height: t.spacing.md }} />;
}
