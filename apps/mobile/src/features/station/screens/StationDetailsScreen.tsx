import { ACCESS_TYPE_META, type AvailabilitySummary, type StationSearchResult, type Vendor } from '@echargex/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@/api/errors';
import { useActiveSession, useStation, useStationReviews, useVendor } from '@/api/hooks';
import {
  Badge,
  Button,
  Divider,
  EmptyState,
  ErrorState,
  Icon,
  IconButton,
  ListItem,
  RatingStars,
  SectionHeader,
  Skeleton,
  StatusDot,
  Text,
} from '@/components/ui';
import { useRequireAuth } from '@/features/auth/useRequireAuth';
import { useEnumLabels } from '@/i18n/enums';
import { analytics } from '@/services/analytics';
import { callPhone, openDirections } from '@/services/directions';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { useTheme } from '@/theme';
import { formatDistance, formatPower, formatPricePerKwh, formatRating, formatRelativeTime } from '@/utils/format';

import { AmenityGrid } from '../AmenityGrid';
import { ConnectorRow } from '../ConnectorRow';
import { OpeningHoursTable } from '../OpeningHoursTable';
import { PhotoCarousel } from '../PhotoCarousel';
import { ReviewItem } from '../ReviewItem';
import { shareStation } from '../shareStation';
import { distanceBucket, formatAddress, groupConnectorsByType, latestStatusAt } from '../stationUtils';
import { useFavoriteToggle } from '../useFavoriteToggle';

const HERO_HEIGHT = 280;

export default function StationDetailsScreen() {
  const { id, source } = useLocalSearchParams<{ id: string; source?: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const { t: trDriver } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const from = useLocationStore((s) => s.effectiveCenter);
  const query = useStation(id, from);
  const station = query.data;
  const vendor = useVendor(station?.vendorId).data;
  const favorites = useFavoriteToggle();
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }), [scrollY]);

  // station_viewed — once per station id.
  const tracked = useRef<string | null>(null);
  useEffect(() => {
    if (!station || tracked.current === station.id) return;
    tracked.current = station.id;
    analytics.track('station_viewed', {
      station_id: station.id,
      vendor_id: station.vendorId,
      source: source ?? 'deeplink',
      availability_status: station.availability.status,
      available_count: station.availability.available,
      max_power_kw: station.maxPowerKw,
      distance_bucket: distanceBucket(station.distanceKm),
      is_verified_vendor: station.isVerified,
    });
  }, [station, source]);

  const headerBg = scrollY.interpolate({ inputRange: [HERO_HEIGHT - 140, HERO_HEIGHT - 60], outputRange: [0, 1], extrapolate: 'clamp' });
  const isFav = station ? favorites.isFavorite(station.id) : false;

  const header = (
    <View pointerEvents="box-none" style={[styles.header, { paddingTop: insets.top + t.spacing.xs, paddingBottom: t.spacing.sm, paddingHorizontal: t.spacing.md }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: t.colors.surface, opacity: headerBg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border },
        ]}
      />
      <IconButton icon="arrow-left" variant="surface" accessibilityLabel={tr('details.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/explore'))} />
      <Animated.View style={{ flex: 1, opacity: headerBg, paddingHorizontal: t.spacing.sm }} pointerEvents="none">
        <Text variant="title" numberOfLines={1} accessibilityElementsHidden>
          {station?.name ?? ''}
        </Text>
      </Animated.View>
      {station ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          <IconButton icon="share-variant" variant="surface" accessibilityLabel={tr('details.share')} onPress={() => shareStation(station, tr, trDriver)} />
          <IconButton
            testID="details-favorite"
            icon={isFav ? 'heart' : 'heart-outline'}
            variant="surface"
            color={isFav ? t.colors.danger : undefined}
            accessibilityLabel={isFav ? tr('details.unfavorite') : tr('details.favorite')}
            accessibilityState={{ selected: isFav }}
            onPress={() => favorites.toggleFavorite(station.id)}
          />
        </View>
      ) : null}
    </View>
  );
  let body: React.ReactNode;
  if (query.isPending) {
    body = <DetailsSkeleton />;
  } else if (query.isError || !station) {
    const notFound = isApiError(query.error) && query.error.code === 'NOT_FOUND';
    body = (
      <View style={{ flex: 1, paddingTop: insets.top + 64 }}>
        {notFound || !query.isError ? (
          <EmptyState
            icon="map-marker-question-outline"
            title={tr('details.notFoundTitle')}
            message={tr('details.notFoundMessage')}
            actionLabel={tr('details.backToExplore')}
            onAction={() => router.replace('/explore')}
          />
        ) : (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        )}
      </View>
    );
  } else {
    body = (
      <Animated.ScrollView
        testID="station-details"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + t.spacing.huge }}
        showsVerticalScrollIndicator={false}
      >
        <PhotoCarousel photos={station.photos} name={station.name} height={HERO_HEIGHT + insets.top} overlayInset={t.radii.xl} />
        <StationBody station={station} vendor={vendor} isFavorite={isFav} onToggleFavorite={() => favorites.toggleFavorite(station.id)} />
      </Animated.ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ headerShown: false, animation: 'slide_from_right' }} />
      {body}
      {header}
    </View>
  );
}

function StationBody({
  station,
  vendor,
  isFavorite,
  onToggleFavorite,
}: {
  station: StationSearchResult;
  vendor: Vendor | undefined;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const { t: trDriver } = useTranslation('driver');
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const requireAuth = useRequireAuth();
  const reviews = useStationReviews(station.id);
  const recentReviews = useMemo(() => reviews.data?.pages[0]?.items.slice(0, 3) ?? [], [reviews.data]);
  const groups = useMemo(() => groupConnectorsByType(station.connectors), [station.connectors]);
  const updatedAt = latestStatusAt(station.connectors);
  const verifiedOperator = vendor?.status === 'APPROVED' || station.isVerified;
  const access = ACCESS_TYPE_META[station.accessType];
  const enums = useEnumLabels();
  const active = useActiveSession().data;
  const liveHere = active?.stationId === station.id ? active : null;
  const freeCount = station.connectors.filter((c) => c.status === 'AVAILABLE').length;

  const goCharge = () => {
    if (liveHere) {
      router.push({ pathname: '/charge/session/[id]', params: { id: liveHere.id } });
      return;
    }
    if (!requireAuth(tr('auth.charge'))) return;
    analytics.track('charge_here_tapped', { station_id: station.id, available_count: freeCount });
    router.push({ pathname: '/charge/[stationId]', params: { stationId: station.id } });
  };

  const goReviews = () => {
    analytics.track('reviews_list_opened', { station_id: station.id, review_count: station.rating.count });
    router.push({ pathname: '/station/[id]/reviews', params: { id: station.id } });
  };
  const goWriteReview = () => {
    if (!requireAuth(tr('auth.review'))) {
      analytics.track('auth_gate_shown', { reason: 'review' });
      return;
    }
    analytics.track('review_started', { station_id: station.id });
    router.push({ pathname: '/station/[id]/review', params: { id: station.id } });
  };
  const goReport = () => {
    if (!requireAuth(tr('auth.report'))) {
      analytics.track('auth_gate_shown', { reason: 'report' });
      return;
    }
    router.push({ pathname: '/station/[id]/report', params: { id: station.id } });
  };

  const section = { paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md };

  return (
    <View
      style={{
        marginTop: -t.radii.xl,
        borderTopLeftRadius: t.radii.xl,
        borderTopRightRadius: t.radii.xl,
        backgroundColor: t.colors.background,
        paddingTop: t.spacing.xl,
        gap: t.spacing.xxl,
      }}
    >
      {/* ---- Title ---- */}
      <View style={{ ...section, gap: t.spacing.sm }}>
        <Text variant="h1" accessibilityRole="header">
          {station.name}
        </Text>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm }}
          accessible
          accessibilityLabel={`${tr('details.operatorA11y', { vendor: station.vendorName })}${verifiedOperator ? `, ${tr('details.verifiedOperator')}` : ''}`}
        >
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: vendor?.brandColor ?? t.colors.neutral }} />
          <Text variant="bodyStrong">{station.vendorName}</Text>
          {verifiedOperator ? <Badge tone="info" size="sm" icon="check-decagram" label={tr('details.verifiedOperator')} /> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: t.spacing.xs, alignItems: 'flex-start' }}>
          <Icon name="map-marker-outline" size={18} color="textMuted" style={{ marginTop: 2 }} />
          <Text variant="callout" color="textMuted" style={{ flex: 1 }} selectable>
            {formatAddress(station)}
            {station.distanceKm > 0 ? ` · ${tr('details.away', { distance: formatDistance(station.distanceKm, distanceUnit) })}` : ''}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('details.reviewsA11y', { rating: formatRating(station.rating.average), count: station.rating.count })}
          onPress={goReviews}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, alignSelf: 'flex-start', minHeight: 32 }}
        >
          <RatingStars value={station.rating.average} size={16} />
          <Text variant="bodyStrong" tabular>
            {formatRating(station.rating.average)}
          </Text>
          <Text variant="callout" color="secondary" style={{ textDecorationLine: 'underline' }}>
            {tr('details.reviews', { count: station.rating.count })}
          </Text>
        </Pressable>
      </View>

      {/* ---- Primary actions ---- */}
      <View style={{ ...section, gap: t.spacing.md }}>
        <Button
          testID="details-charge"
          title={liveHere ? tr('details.viewLiveSession') : freeCount > 0 ? tr('details.chargeHereFree', { count: freeCount }) : tr('details.chargeHere')}
          leftIcon={liveHere ? 'lightning-bolt-circle' : 'ev-station'}
          size="lg"
          accessibilityHint={tr('details.chargeHereHint')}
          onPress={goCharge}
        />
        <Button
          testID="details-navigate"
          title={tr('details.navigate')}
          leftIcon="navigation-variant"
          variant="tonal"
          size="lg"
          accessibilityHint={tr('details.navigateHint')}
          onPress={() => openDirections(station.location, station.name, station.id)}
        />
        <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          <ActionTile
            icon={isFavorite ? 'heart' : 'heart-outline'}
            label={isFavorite ? tr('details.saved') : tr('details.save')}
            active={isFavorite}
            onPress={onToggleFavorite}
            a11yLabel={isFavorite ? tr('details.unfavorite') : tr('details.favorite')}
          />
          <ActionTile icon="share-variant-outline" label={tr('details.share')} onPress={() => shareStation(station, tr, trDriver)} />
          {station.phone ? (
            <ActionTile
              icon="phone-outline"
              label={tr('details.call')}
              a11yLabel={tr('details.callA11y', { phone: station.phone })}
              onPress={() => {
                analytics.track('phone_call_tapped', { station_id: station.id });
                callPhone(station.phone!);
              }}
            />
          ) : null}
        </View>
      </View>

      {/* ---- Availability ---- */}
      <View style={section}>
        <SectionHeader title={tr('details.availabilityTitle')} subtitle={updatedAt ? tr('details.lastUpdated', { time: formatRelativeTime(updatedAt) }) : undefined} />
        <AvailabilityBar availability={station.availability} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
          <Badge
            tone={station.isOpenNow ? 'success' : 'danger'}
            icon={station.openingHours.twentyFourSeven ? 'hours-24' : 'clock-outline'}
            label={station.openingHours.twentyFourSeven ? tr('details.open247') : station.isOpenNow ? tr('details.openNow') : tr('details.closedNow')}
          />
          <Badge tone="neutral" icon="lightning-bolt" label={formatPower(station.maxPowerKw)} />
          <Badge tone="neutral" icon="cash" label={formatPricePerKwh(station.minPricePerKwh, station.currency ?? undefined)} />
        </View>
      </View>

      {/* ---- Connectors ---- */}
      <View style={section}>
        <SectionHeader title={tr('details.connectors')} subtitle={tr('details.connectorsCount', { count: station.connectors.length })} />
        <View style={styles.card(t)}>
          {groups.map((g, gi) => (
            <View key={g.type}>
              {gi > 0 ? <Divider /> : null}
              {g.connectors.map((c, ci) => (
                <View key={c.id}>
                  {ci > 0 ? <Divider inset={44 + t.spacing.md} /> : null}
                  <ConnectorRow connector={c} />
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>

      {/* ---- Opening hours ---- */}
      <View style={section}>
        <SectionHeader title={tr('details.openingHours')} />
        <View style={styles.card(t)}>
          <View style={{ paddingVertical: t.spacing.md }}>
            <OpeningHoursTable hours={station.openingHours} />
          </View>
        </View>
      </View>

      {/* ---- Amenities ---- */}
      <View style={section}>
        <SectionHeader title={tr('details.amenities')} />
        <AmenityGrid amenities={station.amenities} />
      </View>

      {/* ---- Access & parking ---- */}
      <View style={section}>
        <SectionHeader title={tr('details.access')} />
        <View style={[styles.card(t), { paddingHorizontal: 0 }]}>
          <ListItem icon={access.icon} title={tr('details.accessType')} value={enums.accessType(station.accessType)} />
          <Divider inset={t.spacing.lg} />
          <ListItem
            icon="parking"
            iconColor={station.parkingFee ? t.colors.warning : t.colors.success}
            title={station.parkingFee ? tr('details.parkingPaid') : tr('details.parkingFree')}
            subtitle={station.parkingNotes}
          />
        </View>
      </View>

      {station.description ? (
        <View style={section}>
          <SectionHeader title={tr('details.about')} />
          <Text variant="body" color="textMuted">
            {station.description}
          </Text>
        </View>
      ) : null}

      {/* ---- Reviews ---- */}
      <View style={section}>
        <SectionHeader
          title={tr('details.recentReviews')}
          subtitle={tr('details.reviews', { count: station.rating.count })}
          actionLabel={station.rating.count > 0 ? tr('details.seeAllReviews') : undefined}
          onAction={goReviews}
        />
        {reviews.isPending ? (
          <View style={{ gap: t.spacing.md }}>
            <Skeleton height={14} width="40%" />
            <Skeleton height={48} />
          </View>
        ) : recentReviews.length ? (
          <View style={styles.card(t)}>
            {recentReviews.map((r, i) => (
              <View key={r.id}>
                {i > 0 ? <Divider /> : null}
                <ReviewItem review={r} vendorName={station.vendorName} />
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.card(t), { paddingVertical: t.spacing.lg, gap: t.spacing.xs }]}>
            <Text variant="bodyStrong">{tr('details.noReviewsTitle')}</Text>
            <Text variant="callout" color="textMuted">
              {tr('details.noReviewsMessage')}
            </Text>
          </View>
        )}
        <Button testID="details-write-review" title={tr('details.writeReview')} variant="tonal" leftIcon="star-plus-outline" onPress={goWriteReview} />
      </View>

      {/* ---- Report ---- */}
      <View style={section}>
        <View style={[styles.card(t), { paddingHorizontal: 0 }]}>
          <ListItem
            testID="details-report"
            icon="flag-outline"
            iconColor={t.colors.danger}
            title={tr('details.reportProblem')}
            subtitle={tr('details.reportProblemHint')}
            onPress={goReport}
          />
        </View>
      </View>
    </View>
  );
}

function ActionTile({ icon, label, onPress, active, a11yLabel }: { icon: string; label: string; onPress: () => void; active?: boolean; a11yLabel?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={active !== undefined ? { selected: active } : undefined}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 64,
        alignItems: 'center',
        justifyContent: 'center',
        gap: t.spacing.xs,
        borderRadius: t.radii.md,
        borderWidth: 1,
        borderColor: active ? t.colors.danger : t.colors.border,
        backgroundColor: pressed ? t.colors.surfaceAlt : t.colors.surface,
      })}
    >
      <Icon name={icon} size={22} color={active ? t.colors.danger : t.colors.text} />
      <Text variant="label" color={active ? t.colors.danger : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Stacked bar: available / in use / out of service / unknown. */
function AvailabilityBar({ availability }: { availability: AvailabilitySummary }) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const { available, occupied, outOfService, total } = availability;
  const unknown = Math.max(0, total - available - occupied - outOfService);
  const segments = [
    { key: 'a', n: available, color: t.colors.status.available },
    { key: 'o', n: occupied, color: t.colors.status.busy },
    { key: 's', n: outOfService, color: t.colors.status.offline },
    { key: 'u', n: unknown, color: t.colors.status.unknown },
  ].filter((s) => s.n > 0);
  return (
    <View style={{ gap: t.spacing.sm }} accessible accessibilityLabel={tr('details.availableOf', { available, total })}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: t.spacing.sm }}>
        <StatusDot status={availability.status} size={12} />
        <Text variant="h3" tabular>
          {tr('details.availableOf', { available, total })}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt, gap: 2 }}>
        {segments.map((s) => (
          <View key={s.key} style={{ flex: s.n, backgroundColor: s.color }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        <Legend color={t.colors.status.available} label={tr('details.free', { count: available })} />
        {occupied ? <Legend color={t.colors.status.busy} label={tr('details.inUse', { count: occupied })} /> : null}
        {outOfService ? <Legend color={t.colors.status.offline} label={tr('details.outOfService', { count: outOfService })} /> : null}
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
    </View>
  );
}

function DetailsSkeleton() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View accessible accessibilityLabel="Loading station" style={{ flex: 1 }}>
      <Skeleton height={HERO_HEIGHT + insets.top} radius={0} />
      <View style={{ padding: t.layout.screenPadding, gap: t.spacing.md }}>
        <Skeleton height={28} width="80%" />
        <Skeleton height={16} width="45%" />
        <Skeleton height={14} width="90%" />
        <Skeleton height={56} radius={t.radii.md} style={{ marginTop: t.spacing.md }} />
        <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          <Skeleton height={64} width="32%" radius={t.radii.md} />
          <Skeleton height={64} width="32%" radius={t.radii.md} />
          <Skeleton height={64} width="32%" radius={t.radii.md} />
        </View>
        <Skeleton height={120} radius={t.radii.lg} style={{ marginTop: t.spacing.md }} />
      </View>
    </View>
  );
}

const styles = {
  header: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  },
  card: (t: ReturnType<typeof useTheme>) => ({
    backgroundColor: t.colors.surface,
    borderRadius: t.radii.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.spacing.lg,
  }),
};
