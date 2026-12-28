import { PARTNER_CATEGORY_META, type PartnerService } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { isApiError } from '@/api/errors';
import { useService, useServiceReviews } from '@/api/hooks';
import { Badge, Banner, Button, Card, Divider, EmptyState, ErrorState, Icon, RatingStars, Screen, SectionHeader, Skeleton, Text } from '@/components/ui';
import { useRequireAuth } from '@/features/auth/useRequireAuth';
import { formatMoneyMinor } from '@/features/wallet/money';
import { TopUpSheet } from '@/features/wallet/TopUpSheet';
import { useTheme } from '@/theme';
import { formatDistance, formatRating } from '@/utils/format';

import { BookingSheet } from './BookingSheet';
import { formatDuration, ServiceThumb } from './ServiceCard';
import { ServiceRatingSummary, ServiceReviewItem } from './ServiceReviewItem';

/** How many reviews the details page previews before "See all reviews". */
export const REVIEW_PREVIEW_COUNT = 3;

/** Partner service details: brand, price, duration, rating, area → Book. */
export default function ServiceDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const query = useService(id);
  const reviews = useServiceReviews(id);
  const requireAuth = useRequireAuth();
  const [booking, setBooking] = useState(false);
  const [topUp, setTopUp] = useState<number | null>(null);
  const header = <Stack.Screen options={{ title: query.data?.vendorName ?? tr('services.detailsTitle') }} />;

  if (query.isPending) {
    return (
      <Screen edges={['bottom']}>
        {header}
        <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={tr('kit.loading')}>
          <Skeleton height={160} radius={t.radii.xl} />
          <Skeleton height={28} width="75%" />
          <Skeleton height={16} width="50%" />
          <Skeleton height={120} radius={t.radii.lg} />
        </View>
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    const notFound = isApiError(query.error) && query.error.code === 'NOT_FOUND';
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        {notFound ? <EmptyState icon="store-remove-outline" title={tr('services.notFound')} /> : <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      </Screen>
    );
  }
  const s = query.data;
  const meta = PARTNER_CATEGORY_META[s.category];
  const duration = formatDuration(s.durationMinutes, tr);
  const price = formatMoneyMinor(s.priceMinor, s.currency);

  return (
    <Screen
      edges={['bottom']}
      testID="service-details"
      refreshing={query.isRefetching}
      onRefresh={() => {
        void query.refetch();
        void reviews.refetch();
      }}
      footer={
        meta.bookable ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
            <View style={{ flex: 1 }}>
              <Text variant="h2" tabular>
                {price}
              </Text>
              <Text variant="caption" color="textMuted">
                {tr('booking.gstIncluded')}
              </Text>
            </View>
            <Button
              testID="service-book"
              title={tr('services.book')}
              leftIcon="calendar-plus"
              size="lg"
              onPress={() => {
                if (requireAuth(tr('services.authPurpose'))) setBooking(true);
              }}
            />
          </View>
        ) : undefined
      }
    >
      {header}
      <View style={{ gap: t.spacing.xxl }}>
        <Animated.View entering={FadeInDown.duration(t.motion.slow)}>
          <View
            style={{
              borderRadius: t.radii.xl,
              padding: t.spacing.xl,
              gap: t.spacing.md,
              backgroundColor: t.colors.category[s.category].soft,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <ServiceThumb service={s} size={64} />
              <View style={{ flex: 1, gap: t.spacing.xxs }}>
                <Text variant="captionStrong" color={t.colors.category[s.category].onSoft}>
                  {tr(`services.category.${s.category}`, { defaultValue: meta.label })}
                </Text>
                <Text variant="bodyStrong">{s.vendorName}</Text>
              </View>
            </View>
            <Text variant="h1" accessibilityRole="header">
              {s.title}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }} accessible accessibilityLabel={tr('services.ratingA11y', { rating: formatRating(s.rating.average), count: s.rating.count })}>
              <RatingStars value={s.rating.average} size={16} />
              <Text variant="captionStrong" tabular>
                {s.rating.count > 0 ? `${formatRating(s.rating.average)} · ${tr('services.reviews', { count: s.rating.count })}` : tr('services.new')}
              </Text>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(t.motion.slow)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          <Badge tone="brand" icon="tag-outline" label={price} />
          {duration ? <Badge tone="neutral" icon="clock-outline" label={duration} /> : null}
          <Badge tone="neutral" icon="map-marker-outline" label={typeof s.distanceKm === 'number' ? `${s.serviceArea} · ${formatDistance(s.distanceKm)}` : s.serviceArea} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(t.motion.slow)} style={{ gap: t.spacing.sm }}>
          <Text variant="h3" accessibilityRole="header">
            {tr('services.about')}
          </Text>
          <Text variant="body" color="textMuted">
            {s.description}
          </Text>
        </Animated.View>

        <Card padding="lg">
          <View style={{ gap: t.spacing.md }}>
            <Perk icon="shield-check-outline" text={tr('services.perkVerified')} />
            <Divider />
            <Perk icon="wallet-outline" text={tr('services.perkWallet')} />
            <Divider />
            <Perk icon="calendar-remove-outline" text={tr('booking.cancelPolicy')} />
          </View>
        </Card>
        <ReviewsSection service={s} reviews={reviews} />
        {!meta.bookable ? <Text variant="callout" color="textMuted">{tr('services.notBookable')}</Text> : null}
      </View>
      <BookingSheet
        service={s}
        visible={booking}
        onClose={() => setBooking(false)}
        onNeedTopUp={(shortfall) => {
          setBooking(false);
          setTopUp(shortfall);
        }}
      />
      <TopUpSheet
        visible={topUp != null}
        suggestedMinor={topUp ?? undefined}
        reason={tr('booking.topUpReason', { amount: price })}
        onClose={() => setTopUp(null)}
        onSuccess={() => setTimeout(() => setBooking(true), 450)}
      />
    </Screen>
  );
}

/** Rating summary + the latest few reviews, with "See all reviews". */
function ReviewsSection({ service, reviews }: { service: PartnerService; reviews: ReturnType<typeof useServiceReviews> }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const latest = useMemo(() => (reviews.data?.pages[0]?.items ?? []).slice(0, REVIEW_PREVIEW_COUNT), [reviews.data]);
  const total = reviews.data?.pages[0]?.total ?? 0;
  const openAll = () => router.push({ pathname: '/services/[id]/reviews', params: { id: service.id } });
  return (
    <View style={{ gap: t.spacing.md }} testID="service-reviews">
      <SectionHeader title={tr('serviceReviews.title')} />
      <Card padding="lg">
        <View style={{ gap: t.spacing.sm }}>
          <ServiceRatingSummary rating={service.rating} />
          {reviews.isPending ? (
            <View accessible accessibilityLabel={tr('kit.loading')} style={{ gap: t.spacing.sm, paddingTop: t.spacing.sm }}>
              <Skeleton height={16} width="60%" />
              <Skeleton height={14} width="90%" />
            </View>
          ) : reviews.isError ? (
            <Banner tone="danger" icon="alert-circle-outline" message={tr('serviceReviews.error')} actionLabel={tr('serviceReviews.retry')} onAction={() => void reviews.refetch()} />
          ) : latest.length === 0 ? (
            <Text variant="callout" color="textMuted">
              {tr('serviceReviews.noneMessage')}
            </Text>
          ) : (
            latest.map((r) => (
              <View key={r.id}>
                <Divider />
                <ServiceReviewItem review={r} />
              </View>
            ))
          )}
          {latest.length > 0 ? (
            <Button
              testID="service-reviews-all"
              variant="outline"
              title={total > latest.length ? tr('serviceReviews.seeAllCount', { count: total }) : tr('serviceReviews.seeAll')}
              rightIcon="chevron-right"
              onPress={openAll}
            />
          ) : null}
        </View>
      </Card>
    </View>
  );
}

function Perk({ icon, text }: { icon: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
      <Icon name={icon} size={22} color="primary" />
      <Text variant="callout" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}
