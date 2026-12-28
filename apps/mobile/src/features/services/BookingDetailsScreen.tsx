import { PARTNER_CATEGORY_META, type ServiceBooking, type ServiceReview } from '@echargex/shared';
import { format } from 'date-fns';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { isApiError } from '@/api/errors';
import { useBooking, useService } from '@/api/hooks';
import {
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  Icon,
  RatingStars,
  Screen,
  Skeleton,
  Text,
  Timeline,
  type StepItem,
} from '@/components/ui';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { formatMoneyMinor } from '@/features/wallet/money';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';
import { formatRelativeTime } from '@/utils/format';

import {
  bookingReference,
  bookingTimeline,
  canRateBooking,
  refundedAmountMinor,
  type BookingStep,
} from './bookingDetails';
import { BOOKING_TONE, canCancelBooking } from './BookingRow';
import { openService } from './navigation';
import { RateServiceSheet } from './RateServiceSheet';
import { ServiceThumb } from './ServiceCard';
import { useCancelBookingFlow } from './useCancelBookingFlow';

const SLOT_FORMAT = 'EEE d MMM yyyy, h:mm a';
const STEP_TIME_FORMAT = 'd MMM, h:mm a';

/** Driver's booking: partner, status timeline, slot, address, payment/refund, cancel & rate actions. */
export default function BookingDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const signedIn = useSessionStore(selectIsSignedIn);
  const query = useBooking(id);
  const header = <Stack.Screen options={{ title: tr('bookingDetails.title') }} />;

  if (!signedIn) {
    return (
      <Screen edges={['bottom']} scroll={false}>
        {header}
        <SignInPrompt
          icon="calendar-account-outline"
          title={tr('bookingDetails.guestTitle')}
          message={tr('bookingDetails.guestMessage')}
        />
      </Screen>
    );
  }
  if (query.isPending) {
    return (
      <Screen edges={['bottom']}>
        {header}
        <View
          style={{ gap: t.spacing.lg }}
          accessible
          accessibilityLabel={tr('kit.loading')}
          testID="booking-details-loading"
        >
          <Skeleton height={148} radius={t.radii.xl} />
          <Skeleton height={20} width="40%" />
          <Skeleton height={160} radius={t.radii.lg} />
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
        {notFound ? (
          <EmptyState
            icon="calendar-question"
            title={tr('bookingDetails.notFoundTitle')}
            message={tr('bookingDetails.notFoundMessage')}
          />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </Screen>
    );
  }
  return (
    <BookingDetails
      booking={query.data}
      header={header}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    />
  );
}

function BookingDetails({
  booking: b,
  header,
  refreshing,
  onRefresh,
}: {
  booking: ServiceBooking;
  header: React.ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const service = useService(b.serviceId);
  const { confirmCancel, cancellingId } = useCancelBookingFlow();
  const [rating, setRating] = useState(false);

  const meta = PARTNER_CATEGORY_META[b.category];
  const cat = t.colors.category[b.category];
  const brandColor = service.data?.vendorBrandColor;
  const status = tr(`activity.bookingStatus.${b.status}`);
  const amount = formatMoneyMinor(b.amountMinor, b.currency);
  const refundMinor = refundedAmountMinor(b);
  const refund = refundMinor !== undefined ? formatMoneyMinor(refundMinor, b.currency) : undefined;
  const showCancel = canCancelBooking(b);
  const showRate = canRateBooking(b);
  const steps = useBookingSteps(b, refund);

  const footer =
    showCancel || showRate ? (
      <View style={{ gap: t.spacing.sm }}>
        {showRate ? (
          <Button
            testID="booking-details-rate"
            size="lg"
            leftIcon="star-outline"
            title={tr('bookingDetails.rate')}
            onPress={() => setRating(true)}
          />
        ) : null}
        {showCancel ? (
          <>
            <Button
              testID="booking-details-cancel"
              size="lg"
              variant="outline"
              leftIcon="calendar-remove-outline"
              title={tr('activity.cancelBooking')}
              loading={cancellingId === b.id}
              onPress={() => confirmCancel(b)}
            />
            <Text variant="caption" color="textMuted" align="center">
              {tr('booking.cancelPolicy')}
            </Text>
          </>
        ) : null}
      </View>
    ) : undefined;

  return (
    <Screen
      edges={['bottom']}
      testID="booking-details"
      refreshing={refreshing}
      onRefresh={onRefresh}
      footer={footer}
    >
      {header}
      <View style={{ gap: t.spacing.xxl }}>
        {/* ---- Partner & status ---- */}
        <Animated.View entering={FadeInDown.duration(t.motion.slow)}>
          <View
            style={{
              borderRadius: t.radii.xl,
              padding: t.spacing.xl,
              gap: t.spacing.md,
              backgroundColor: cat.soft,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <ServiceThumb
                service={{
                  category: b.category,
                  vendorBrandColor: brandColor ?? '',
                  photoUrl: service.data?.photoUrl,
                }}
                size={56}
              />
              <View style={{ flex: 1, gap: t.spacing.xxs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
                  <Icon name={meta.icon} size={16} color={cat.onSoft} />
                  <Text variant="captionStrong" color={cat.onSoft} style={{ flexShrink: 1 }}>
                    {tr(`services.category.${b.category}`, { defaultValue: meta.label })}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
                  {brandColor ? (
                    <View
                      testID="booking-brand-dot"
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: t.radii.pill,
                        backgroundColor: brandColor,
                      }}
                    />
                  ) : null}
                  <Text variant="bodyStrong" style={{ flexShrink: 1 }}>
                    {b.vendorName}
                  </Text>
                </View>
              </View>
            </View>
            <Text variant="h2" accessibilityRole="header">
              {b.serviceTitle}
            </Text>
            <View
              testID="booking-status"
              style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.sm }}
            >
              <Badge tone={BOOKING_TONE[b.status]} label={status} />
              {refund ? <Badge tone="success" icon="cash-refund" label={tr('activity.refunded')} /> : null}
            </View>
            <Pressable
              testID="booking-view-service"
              accessibilityRole="link"
              accessibilityLabel={tr('bookingDetails.viewServiceA11y', {
                title: b.serviceTitle,
                vendor: b.vendorName,
              })}
              onPress={() => openService({ id: b.serviceId })}
              hitSlop={{ top: 12, bottom: 12 }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                gap: t.spacing.xxs,
                minHeight: t.layout.minTouchTarget,
              }}
            >
              <Text variant="label" color="primary">
                {tr('bookingDetails.viewService')}
              </Text>
              <Icon name="chevron-right" size={18} color="primary" />
            </Pressable>
          </View>
        </Animated.View>

        {/* ---- Timeline ---- */}
        <Animated.View entering={FadeInDown.delay(60).duration(t.motion.slow)} style={{ gap: t.spacing.md }}>
          <Text variant="h3" accessibilityRole="header">
            {tr('bookingDetails.statusTitle')}
          </Text>
          <Card padding="lg">
            <Timeline steps={steps} accessibilityLabel={tr('bookingDetails.timelineA11y')} />
          </Card>
        </Animated.View>

        {/* ---- Review ---- */}
        {b.review ? <YourReviewCard review={b.review} /> : null}

        {/* ---- Slot & address ---- */}
        <Animated.View entering={FadeInDown.delay(120).duration(t.motion.slow)} style={{ gap: t.spacing.md }}>
          <Text variant="h3" accessibilityRole="header">
            {tr('bookingDetails.detailsTitle')}
          </Text>
          <Card padding="lg">
            <View style={{ gap: t.spacing.md }}>
              <DetailRow
                icon="calendar-clock"
                label={tr('bookingDetails.slot')}
                value={format(new Date(b.scheduledAt), SLOT_FORMAT)}
              />
              {b.address ? (
                <>
                  <Divider />
                  <DetailRow
                    icon="map-marker-outline"
                    label={tr('bookingDetails.address')}
                    value={b.address}
                  />
                </>
              ) : null}
              {b.notes ? (
                <>
                  <Divider />
                  <DetailRow icon="note-text-outline" label={tr('bookingDetails.notes')} value={b.notes} />
                </>
              ) : null}
              <Divider />
              <DetailRow icon="pound" label={tr('bookingDetails.reference')} value={bookingReference(b.id)} />
            </View>
          </Card>
        </Animated.View>

        {/* ---- Payment ---- */}
        <Animated.View entering={FadeInDown.delay(180).duration(t.motion.slow)} style={{ gap: t.spacing.md }}>
          <Text variant="h3" accessibilityRole="header">
            {tr('bookingDetails.paymentTitle')}
          </Text>
          <Card padding="lg" testID="booking-payment">
            <View style={{ gap: t.spacing.md }}>
              <View
                accessible
                accessibilityLabel={`${tr('bookingDetails.amountPaid')}: ${amount}, ${tr('booking.gstIncluded')}. ${tr('booking.paid')}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}
              >
                <Icon name="wallet-outline" size={22} color="primary" />
                <View style={{ flex: 1, gap: t.spacing.xxs }}>
                  <Text variant="callout">{tr('bookingDetails.amountPaid')}</Text>
                  <Text variant="caption" color="textMuted">
                    {tr('booking.paid')} · {tr('booking.gstIncluded')}
                  </Text>
                </View>
                <Text variant="amount" tabular>
                  {amount}
                </Text>
              </View>
              {refund ? (
                <>
                  <Divider />
                  <View
                    testID="booking-refund"
                    accessible
                    accessibilityLabel={`${tr('bookingDetails.refund')}: ${refund}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}
                  >
                    <Icon name="cash-refund" size={22} color="success" />
                    <Text variant="callout" style={{ flex: 1 }}>
                      {tr('bookingDetails.refund')}
                    </Text>
                    <Text variant="bodyStrong" color="success" tabular>
                      +{refund}
                    </Text>
                  </View>
                </>
              ) : null}
            </View>
          </Card>
        </Animated.View>
      </View>
      <RateServiceSheet booking={rating ? b : null} onClose={() => setRating(false)} />
    </Screen>
  );
}

/** Timeline items with translated titles, descriptions and step times. */
function useBookingSteps(b: ServiceBooking, refund: string | undefined): StepItem[] {
  const { t: tr } = useTranslation('driver');
  return useMemo(() => {
    const vendor = b.vendorName;
    const when = format(new Date(b.scheduledAt), STEP_TIME_FORMAT);
    const describe = (s: BookingStep): string | undefined => {
      switch (s.key) {
        case 'booked':
          return tr('bookingDetails.stepHint.booked', { vendor });
        case 'inProgress':
          return s.status === 'upcoming'
            ? tr('bookingDetails.stepHint.scheduled', { vendor, when })
            : s.status === 'current'
              ? tr('bookingDetails.stepHint.inProgress', { vendor })
              : undefined;
        case 'completed':
          return s.status === 'upcoming'
            ? tr('bookingDetails.stepHint.awaitCompletion')
            : tr('bookingDetails.stepHint.completed');
        case 'cancelled': {
          const who =
            b.cancelledBy === 'DRIVER'
              ? tr('bookingDetails.cancelledByYou')
              : b.cancelledBy === 'PARTNER'
                ? tr('bookingDetails.cancelledByPartner', { vendor })
                : tr('bookingDetails.cancelledGeneric');
          // Partner cancellations are always refunded; only a late driver cancellation keeps the money.
          const money = refund
            ? tr('bookingDetails.refundedToWallet', { amount: refund })
            : b.cancelledBy === 'PARTNER'
              ? undefined
              : tr('bookingDetails.noRefund');
          return money ? `${who} · ${money}` : who;
        }
      }
    };
    return bookingTimeline(b).map((s) => ({
      key: s.key,
      status: s.status,
      title: tr(`bookingDetails.steps.${s.key}`),
      description: describe(s),
      meta: s.at && s.status !== 'upcoming' ? format(new Date(s.at), STEP_TIME_FORMAT) : undefined,
      icon: s.key === 'cancelled' ? 'close' : undefined,
    }));
  }, [b, refund, tr]);
}

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flexDirection: 'row', gap: t.spacing.md }}
    >
      <Icon name={icon} size={20} color="textMuted" />
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text variant="body">{value}</Text>
      </View>
    </View>
  );
}

function YourReviewCard({ review }: { review: ServiceReview }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const when = formatRelativeTime(review.createdAt);
  return (
    <Animated.View entering={FadeInDown.duration(t.motion.normal)} style={{ gap: t.spacing.md }}>
      <Text variant="h3" accessibilityRole="header">
        {tr('bookingDetails.yourReview')}
      </Text>
      <Card padding="lg" variant="tonal" testID="booking-your-review">
        <View
          accessible
          accessibilityLabel={tr('bookingDetails.yourReviewA11y', {
            rating: review.rating,
            when,
            comment: review.comment ?? '',
          }).trim()}
          style={{ gap: t.spacing.sm }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm }}>
            <RatingStars value={review.rating} size={18} />
            <Text variant="caption" color="textMuted">
              {tr('bookingDetails.reviewedWhen', { when })}
            </Text>
          </View>
          {review.comment ? <Text variant="body">{review.comment}</Text> : null}
        </View>
      </Card>
    </Animated.View>
  );
}
