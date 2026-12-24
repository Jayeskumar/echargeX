import type { StationSearchResult } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets/images';
import { useFavoriteIds, useFavoriteStations } from '@/api/hooks';
import { EmptyState, ErrorState, SkeletonListItem, Text } from '@/components/ui';
import { StationCard } from '@/features/station/StationCard';
import { useFavoriteToggle } from '@/features/station/useFavoriteToggle';
import { useVendorMap } from '@/features/station/useVendorColors';
import { analytics } from '@/services/analytics';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

const keyExtractor = (s: StationSearchResult) => s.id;

/** Saved tab: the driver's favourite stations with live availability. */
export default function FavoritesScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const signedIn = useSessionStore(selectIsSignedIn);
  const center = useLocationStore((s) => s.effectiveCenter);
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const favorites = useFavoriteStations(center);
  const ids = useFavoriteIds();
  const { isFavorite, toggleFavorite } = useFavoriteToggle();
  const vendorMap = useVendorMap();

  // Hide rows the driver just un-saved (optimistic) without waiting for the refetch.
  const items = useMemo(() => {
    const list = favorites.data ?? [];
    return ids.data ? list.filter((s) => ids.data.includes(s.id)) : list;
  }, [favorites.data, ids.data]);

  const onPress = useCallback((s: StationSearchResult) => {
    router.push({ pathname: '/station/[id]', params: { id: s.id, source: 'favourites' } });
  }, []);

  const onToggle = useCallback(
    (s: StationSearchResult) => {
      const wasFavorite = isFavorite(s.id);
      toggleFavorite(s.id);
      if (wasFavorite) toast.info(tr('favorites.removed'));
    },
    [isFavorite, toggleFavorite, tr],
  );

  const renderItem: ListRenderItem<StationSearchResult> = useCallback(
    ({ item }) => (
      <StationCard
        testID={`favorite-row-${item.id}`}
        station={item}
        onPress={onPress}
        brandColor={vendorMap.get(item.vendorId)?.brandColor}
        distanceUnit={distanceUnit}
        favorite={{ isFavorite: isFavorite(item.id), onToggle }}
      />
    ),
    [onPress, vendorMap, distanceUnit, isFavorite, onToggle],
  );

  const header = (
    <View style={{ gap: t.spacing.xxs, paddingBottom: t.spacing.lg }}>
      <Text variant="h1" accessibilityRole="header">
        {tr('favorites.title')}
      </Text>
      {signedIn && items.length ? (
        <Text variant="callout" color="textMuted">
          {tr('favorites.subtitle', { count: items.length })}
        </Text>
      ) : null}
    </View>
  );

  let empty: React.ReactElement;
  if (!signedIn) {
    empty = (
      <EmptyState
        image={images.empty.favorites}
        title={tr('favorites.signedOutTitle')}
        message={tr('favorites.signedOutMessage')}
        actionLabel={tr('favorites.signIn')}
        onAction={() => {
          analytics.track('auth_gate_shown', { reason: 'favourite' });
          router.push({ pathname: '/sign-in', params: { redirect: '/favorites' } });
        }}
        secondaryActionLabel={tr('favorites.explore')}
        onSecondaryAction={() => router.navigate('/explore')}
      />
    );
  } else if (favorites.isPending) {
    empty = (
      <View accessible accessibilityLabel={tr('explore.loadingStations')}>
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (favorites.isError) {
    empty = <ErrorState error={favorites.error} onRetry={() => favorites.refetch()} />;
  } else {
    empty = (
      <EmptyState
        image={images.empty.favorites}
        title={tr('favorites.emptyTitle')}
        message={tr('favorites.emptyMessage')}
        actionLabel={tr('favorites.explore')}
        onAction={() => router.navigate('/explore')}
      />
    );
  }

  return (
    <FlatList
      testID="favorites-screen"
      data={signedIn && !favorites.isError ? items : []}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ItemSeparatorComponent={Gap}
      style={{ flex: 1, backgroundColor: t.colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + t.spacing.lg,
        paddingHorizontal: t.layout.screenPadding,
        paddingBottom: t.spacing.xxxl,
      }}
      refreshControl={
        signedIn ? (
          <RefreshControl
            refreshing={favorites.isRefetching}
            onRefresh={() => {
              favorites.refetch();
            }}
            tintColor={t.colors.primary}
            colors={[t.colors.primary]}
          />
        ) : undefined
      }
      initialNumToRender={8}
      windowSize={9}
    />
  );
}

function Gap() {
  const t = useTheme();
  return <View style={{ height: t.spacing.md }} />;
}
