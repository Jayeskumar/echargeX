import { PARTNER_CATEGORY_META, type ServiceBooking } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Button, Card, Icon, RatingStars, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { BOOKING_STATUS_TONE, bookingActions, formatDateTime, formatMinor, type BookingAction } from '../commerce/money';

const ACTION_ICON: Record<BookingAction, string> = { start: 'play-circle-outline', complete: 'check-circle-outline', cancel: 'close-circle-outline' };

export interface BookingCardProps {
  booking: ServiceBooking;
  onAction: (booking: ServiceBooking, action: BookingAction) => void;
  /** Action currently running for this booking (spinner + disables the others). */
  running?: BookingAction | null;
  disabled?: boolean;
}

/** Timeline facts worth showing on a partner's booking row (only those that apply to its status). */
export function bookingOutcome(b: ServiceBooking): {
  cancelledBy?: 'DRIVER' | 'PARTNER';
  refundedMinor?: number;
  completedAt?: string;
  awaitingReview: boolean;
} {
  if (b.status === 'CANCELLED') {
    return { cancelledBy: b.cancelledBy, refundedMinor: b.refundedMinor && b.refundedMinor > 0 ? b.refundedMinor : undefined, awaitingReview: false };
  }
  if (b.status === 'COMPLETED') return { completedAt: b.completedAt, awaitingReview: !b.review };
  return { awaitingReview: false };
}

export const BookingCard = React.memo(function BookingCard({ booking, onAction, running, disabled }: BookingCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const meta = PARTNER_CATEGORY_META[booking.category];
  const actions = bookingActions(booking.status);
  const when = formatDateTime(booking.scheduledAt);
  const amount = formatMinor(booking.amountMinor, booking.currency);
  const status = tr(`bookings.status.${booking.status}`);
  const outcome = bookingOutcome(booking);
  const cancelledBy = outcome.cancelledBy ? tr(`bookings.cancelledBy.${outcome.cancelledBy}`) : null;
  const refund = outcome.refundedMinor
    ? tr('bookings.refundedAmount', { amount: formatMinor(outcome.refundedMinor, booking.currency) })
    : booking.paymentStatus === 'REFUNDED'
      ? tr('bookings.refunded')
      : null;
  const completed = outcome.completedAt ? tr('bookings.completedOn', { date: formatDateTime(outcome.completedAt) }) : null;
  const review = booking.review;
  const reviewA11y = review
    ? review.comment
      ? tr('bookings.reviewCommentA11y', { author: review.authorName, rating: review.rating, comment: review.comment })
      : tr('bookings.reviewA11y', { author: review.authorName, rating: review.rating })
    : outcome.awaitingReview
      ? tr('bookings.notRated')
      : null;
  const a11y = [tr('bookings.cardA11y', { title: booking.serviceTitle, customer: booking.userName, when, amount, status }), cancelledBy, refund, completed, reviewA11y]
    .filter(Boolean)
    .join('. ');
  return (
    <Card testID={`booking-${booking.id}`}>
      <View style={{ gap: t.spacing.sm }} accessible accessibilityLabel={a11y}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md }}>
          <View style={{ width: 40, height: 40, borderRadius: t.radii.md, backgroundColor: t.colors.category[booking.category].soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={meta.icon} size={20} color={t.colors.category[booking.category].accent} />
          </View>
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {booking.serviceTitle}
            </Text>
            <Text variant="caption" color="textMuted">
              {booking.userName}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: t.spacing.xs }}>
            <Text variant="title" tabular>
              {amount}
            </Text>
            <Badge label={status} tone={BOOKING_STATUS_TONE[booking.status]} size="sm" />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
          <Icon name="calendar-clock" size={16} color="textMuted" />
          <Text variant="callout">{when}</Text>
        </View>
        {booking.address ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.xs }}>
            <Icon name="map-marker-outline" size={16} color="textMuted" />
            <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
              {booking.address}
            </Text>
          </View>
        ) : null}
        {booking.notes ? (
          <Text variant="caption" color="textMuted" style={{ fontStyle: 'italic' }}>
            “{booking.notes}”
          </Text>
        ) : null}
        {cancelledBy || completed || refund ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.xs }}>
            {cancelledBy ? <Badge label={cancelledBy} tone="neutral" icon={outcome.cancelledBy === 'DRIVER' ? 'account-cancel-outline' : 'store-remove-outline'} size="sm" /> : null}
            {refund ? <Badge label={refund} tone="warning" icon="cash-refund" size="sm" /> : null}
            {completed ? (
              <Text variant="caption" color="textMuted">
                {completed}
              </Text>
            ) : null}
          </View>
        ) : null}
        {review ? (
          <View
            testID={`booking-${booking.id}-review`}
            style={{ gap: t.spacing.xs, padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
              <RatingStars value={review.rating} />
              <Text variant="captionStrong" color="textMuted" style={{ flex: 1 }} numberOfLines={1}>
                {review.authorName}
              </Text>
            </View>
            {review.comment ? <Text variant="callout">“{review.comment}”</Text> : null}
          </View>
        ) : outcome.awaitingReview ? (
          <Text variant="caption" color="textSubtle">
            {tr('bookings.notRated')}
          </Text>
        ) : null}
      </View>
      {actions.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.md }}>
          {actions.map((a) => (
            <Button
              key={a}
              testID={`booking-${booking.id}-${a}`}
              size="sm"
              title={tr(`bookings.actions.${a}`)}
              leftIcon={ACTION_ICON[a]}
              variant={a === 'cancel' ? 'outline' : 'primary'}
              loading={running === a}
              disabled={disabled || (!!running && running !== a)}
              accessibilityLabel={tr(`bookings.actionsA11y.${a}`, { title: booking.serviceTitle, customer: booking.userName })}
              onPress={() => onAction(booking, a)}
              style={{ flex: a === 'cancel' ? 1 : 2 }}
            />
          ))}
        </View>
      ) : null}
    </Card>
  );
});
