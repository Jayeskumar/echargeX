import type { StationSearchResult, StationSort, UUID, Vendor } from '@echargex/shared';
import React, { useCallback } from 'react';
import { FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';

import { images } from '@/assets/images';
import { EmptyState, ErrorState, Skeleton, Text } from '@/components/ui';
import { StationCard } from '@/features/station/StationCard';
import { useTheme } from '@/theme';
import type { DistanceUnit } from '@/utils/format';

import { SortChips } from './SortChips';

export interface StationListViewProps {
  stations: StationSearchResult[];
  total: number;
  radiusKm: number;
  isLoading: boolean;
  error: unknown;
  isRefreshing: boolean;
  onRefresh: () => void;
  sort: StationSort;
  onSortChange: (s: StationSort) => void;
  onPressStation: (station: StationSearchResult, index: number) => void;
  vendorMap: ReadonlyMap<UUID, Vendor>;
  distanceUnit: DistanceUnit;
  activeFilterCount: number;
  onResetFilters: () => void;
  onWidenRadius?: () => void;
  /** Top padding so content starts below the floating header. */
  contentTop: number;
}

const keyExtractor = (s: StationSearchResult) => s.id;

/** Virtualised, sortable list of search results with loading / empty / error states. */
export function StationListView({
  stations,
  total,
  radiusKm,
  isLoading,
  error,
  isRefreshing,
  onRefresh,
  sort,
  onSortChange,
  onPressStation,
  vendorMap,
  distanceUnit,
  activeFilterCount,
  onResetFilters,
  onWidenRadius,
  contentTop,
}: StationListViewProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');

  const handlePress = useCallback(
    (station: StationSearchResult) => onPressStation(station, stations.indexOf(station)),
    [onPressStation, stations],
  );

  const renderItem: ListRenderItem<StationSearchResult> = useCallback(
    ({ item }) => (
      <StationCard
        testID={`station-row-${item.id}`}
        station={item}
        onPress={handlePress}
        brandColor={vendorMap.get(item.vendorId)?.brandColor}
        distanceUnit={distanceUnit}
      />
    ),
    [handlePress, vendorMap, distanceUnit],
  );

  const header = (
    <View style={{ gap: t.spacing.md, paddingBottom: t.spacing.md }}>
      <SortChips value={sort} onChange={onSortChange} />
      {!isLoading && !error ? (
        <Text variant="captionStrong" color="textMuted" accessibilityRole="header" accessibilityLiveRegion="polite" testID="result-count">
          {tr('explore.resultCount', { count: total })} · {tr('explore.resultCountWithin', { radius: radiusKm })}
        </Text>
      ) : null}
    </View>
  );

  let empty: React.ReactElement | null = null;
  if (isLoading) {
    empty = (
      <View style={{ gap: t.spacing.md }} accessibilityLabel={tr('explore.loadingStations')} accessible>
        {Array.from({ length: 6 }, (_, i) => (
          <View
            key={i}
            style={{ flexDirection: 'row', gap: t.spacing.md, padding: t.spacing.md, borderRadius: t.radii.lg, backgroundColor: t.colors.surface }}
          >
            <Skeleton width={76} height={76} radius={t.radii.md} />
            <View style={{ flex: 1, gap: t.spacing.sm, justifyContent: 'center' }}>
              <Skeleton width="75%" height={16} />
              <Skeleton width="45%" height={12} />
              <Skeleton width="60%" height={12} />
            </View>
          </View>
        ))}
      </View>
    );
  } else if (error) {
    empty = <ErrorState error={error} onRetry={onRefresh} title={tr('explore.mapError')} />;
  } else {
    const widerRadius = radiusKm < 100 ? Math.min(100, radiusKm * 2) : null;
    empty = (
      <EmptyState
        image={images.empty.search}
        title={tr('explore.emptyTitle')}
        message={activeFilterCount ? tr('explore.emptyMessage') : tr('explore.emptyMessageNoFilters')}
        actionLabel={activeFilterCount ? tr('explore.resetFilters') : widerRadius && onWidenRadius ? tr('explore.widenRadius', { radius: widerRadius }) : undefined}
        onAction={activeFilterCount ? onResetFilters : onWidenRadius}
        secondaryActionLabel={activeFilterCount && widerRadius && onWidenRadius ? tr('explore.widenRadius', { radius: widerRadius }) : undefined}
        onSecondaryAction={onWidenRadius}
      />
    );
  }

  return (
    <FlatList
      testID="station-list"
      data={isLoading || error ? [] : stations}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={Separator}
      contentContainerStyle={{
        paddingTop: contentTop,
        paddingHorizontal: t.layout.screenPadding,
        paddingBottom: t.spacing.xxxl,
        flexGrow: 1,
      }}
      progressViewOffset={contentTop}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={onRefresh}
          tintColor={t.colors.primary}
          colors={[t.colors.primary]}
          progressViewOffset={contentTop}
        />
      }
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={11}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: t.colors.background }}
    />
  );
}

function Separator() {
  const t = useTheme();
  return <View style={{ height: t.spacing.md }} />;
}
