import type { Review } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStation, useStationReviews } from '@/api/hooks';
import { Button, Divider, EmptyState, ErrorState, SkeletonListItem, Text } from '@/components/ui';
import { useRequireAuth } from '@/features/auth/useRequireAuth';
import { analytics } from '@/services/analytics';
import { useTheme } from '@/theme';

import { RatingSummary } from '../RatingSummary';
import { ReviewItem } from '../ReviewItem';

const keyExtractor = (r: Review) => r.id;

/** All reviews for a station (infinite pagination) with a rating distribution summary. */
export default function ReviewsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const insets = useSafeAreaInsets();
  const requireAuth = useRequireAuth();
  const station = useStation(id).data;
  const reviews = useStationReviews(id);
  const items = useMemo(() => reviews.data?.pages.flatMap((p) => p.items) ?? [], [reviews.data]);
  const total = reviews.data?.pages[0]?.total ?? station?.rating.count ?? 0;
  const vendorName = station?.vendorName;

  const renderItem: ListRenderItem<Review> = useCallback(({ item }) => <ReviewItem review={item} vendorName={vendorName} />, [vendorName]);

  const onEndReached = useCallback(() => {
    if (reviews.hasNextPage && !reviews.isFetchingNextPage) reviews.fetchNextPage();
  }, [reviews]);

  const goWrite = () => {
    if (!requireAuth(tr('auth.review'))) {
      analytics.track('auth_gate_shown', { reason: 'review' });
      return;
    }
    analytics.track('review_started', { station_id: id });
    router.push({ pathname: '/station/[id]/review', params: { id } });
  };

  let empty: React.ReactElement;
  if (reviews.isPending) {
    empty = (
      <View>
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (reviews.isError) {
    empty = <ErrorState error={reviews.error} onRetry={() => reviews.refetch()} />;
  } else {
    empty = <EmptyState icon="star-outline" title={tr('reviews.emptyTitle')} message={tr('reviews.emptyMessage')} actionLabel={tr('details.writeReview')} onAction={goWrite} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ headerShown: true, title: station ? station.name : tr('reviews.title'), headerBackTitle: tr('details.back') }} />
      <FlatList
        testID="reviews-list"
        data={reviews.isError ? [] : items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={Divider}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={empty}
        ListHeaderComponent={
          station && items.length ? (
            <View style={{ gap: t.spacing.lg, paddingBottom: t.spacing.lg }}>
              <Text variant="h2" accessibilityRole="header">
                {tr('reviews.title')}
              </Text>
              <RatingSummary rating={{ average: station.rating.average, count: Math.max(total, station.rating.count) }} reviews={items} />
              <Divider />
            </View>
          ) : undefined
        }
        ListFooterComponent={
          reviews.isFetchingNextPage ? (
            <View style={{ paddingVertical: t.spacing.lg }} accessible accessibilityLabel={tr('reviews.loadingMore')}>
              <ActivityIndicator color={t.colors.primary} />
            </View>
          ) : items.length > 0 && !reviews.hasNextPage ? (
            <Text variant="caption" color="textSubtle" align="center" style={{ paddingVertical: t.spacing.lg }}>
              {tr('reviews.endOfList')}
            </Text>
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={reviews.isRefetching && !reviews.isFetchingNextPage} onRefresh={() => {
              reviews.refetch();
            }} tintColor={t.colors.primary} colors={[t.colors.primary]} />}
        contentContainerStyle={{ flexGrow: 1, padding: t.layout.screenPadding, paddingBottom: insets.bottom + 96 }}
      />
      {items.length ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: t.layout.screenPadding,
            paddingTop: t.spacing.md,
            paddingBottom: Math.max(insets.bottom, t.spacing.md),
            backgroundColor: t.colors.surface,
            borderTopWidth: 1,
            borderTopColor: t.colors.border,
          }}
        >
          <Button testID="reviews-write" title={tr('details.writeReview')} leftIcon="star-plus-outline" onPress={goWrite} />
        </View>
      ) : null}
    </View>
  );
}
