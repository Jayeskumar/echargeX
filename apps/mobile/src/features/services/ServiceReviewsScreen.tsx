import type { ServiceReview } from '@echargex/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useService, useServiceReviews } from '@/api/hooks';
import { Card, Divider, EmptyState, ErrorState, Skeleton, SkeletonListItem, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { ServiceRatingSummary, ServiceReviewItem } from './ServiceReviewItem';

const keyOf = (r: ServiceReview) => r.id;
const renderReview: ListRenderItem<ServiceReview> = ({ item }) => <ServiceReviewItem review={item} />;

/** All reviews of a partner service (newest first, infinite scroll). */
export default function ServiceReviewsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const service = useService(id);
  const q = useServiceReviews(id);
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = q;
  const refetchService = service.refetch;

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const onRefresh = useCallback(() => {
    void refetch();
    void refetchService();
  }, [refetch, refetchService]);

  const s = service.data;
  const header = (
    <View style={{ gap: t.spacing.md, paddingBottom: t.spacing.sm }}>
      {s ? (
        <Card padding="lg">
          <View style={{ gap: t.spacing.md }}>
            <View style={{ gap: t.spacing.xxs }}>
              <Text variant="title" accessibilityRole="header">
                {s.title}
              </Text>
              <Text variant="caption" color="textMuted">
                {s.vendorName}
              </Text>
            </View>
            <ServiceRatingSummary rating={s.rating} testID="service-reviews-summary" />
          </View>
        </Card>
      ) : service.isPending ? (
        <Skeleton height={120} radius={t.radii.lg} />
      ) : null}
    </View>
  );

  let empty: React.ReactElement;
  if (q.isPending) {
    empty = (
      <View accessible accessibilityLabel={tr('kit.loading')}>
        {Array.from({ length: 4 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (q.isError) {
    empty = <ErrorState error={q.error} onRetry={() => void refetch()} />;
  } else {
    empty = (
      <EmptyState
        icon="star-plus-outline"
        title={tr('serviceReviews.noneTitle')}
        message={tr('serviceReviews.noneMessage')}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }} testID="service-reviews-screen">
      <Stack.Screen options={{ title: tr('serviceReviews.screenTitle') }} />
      <FlatList
        testID="service-reviews-list"
        data={q.isError ? [] : items}
        keyExtractor={keyOf}
        renderItem={renderReview}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Divider}
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator
              style={{ margin: t.spacing.lg }}
              color={t.colors.primary}
              accessibilityLabel={tr('kit.loading')}
            />
          ) : undefined
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        contentContainerStyle={{
          padding: t.layout.screenPadding,
          paddingBottom: insets.bottom + t.spacing.xxxl,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={q.isRefetching && !isFetchingNextPage}
            onRefresh={onRefresh}
            tintColor={t.colors.primary}
            colors={[t.colors.primary]}
          />
        }
        initialNumToRender={10}
        windowSize={9}
      />
    </View>
  );
}
