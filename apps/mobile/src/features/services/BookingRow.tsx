import { PARTNER_CATEGORY_META, type BookingStatus, type ServiceBooking } from '@echargex/shared';
import { format } from 'date-fns';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Icon, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

import { canRateBooking } from './bookingDetails';

export const BOOKING_TONE: Record<BookingStatus, Tone> = { CONFIRMED: 'info', IN_PROGRESS: 'warning', COMPLETED: 'success', CANCELLED: 'neutral' };

/** Bookings can be cancelled until the partner starts work. */
export const canCancelBooking = (b: Pick<ServiceBooking, 'status' | 'scheduledAt'>, nowMs = Date.now()): boolean =>
  b.status === 'CONFIRMED' && Date.parse(b.scheduledAt) > nowMs;

/** Full refund when cancelled more than 2 h before the slot. */
export const isRefundableCancel = (b: Pick<ServiceBooking, 'scheduledAt'>, nowMs = Date.now()): boolean => Date.parse(b.scheduledAt) - nowMs > 2 * 60 * 60_000;

export interface BookingRowProps {
  booking: ServiceBooking;
  /** Opens booking details. */
  onPress: (b: ServiceBooking) => void;
  onCancel: (b: ServiceBooking) => void;
  /** When set, completed unreviewed bookings show a "Rate" action. */
  onRate?: (b: ServiceBooking) => void;
  cancelling?: boolean;
}

/** Activity → Bookings row: tap opens details; inline Cancel (while cancellable) and Rate (completed, unreviewed). */
export const BookingRow = memo(function BookingRow({ booking, onPress, onCancel, onRate, cancelling }: BookingRowProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const meta = PARTNER_CATEGORY_META[booking.category];
  const cat = t.colors.category[booking.category];
  const when = format(new Date(booking.scheduledAt), 'EEE d MMM, h:mm a');
  const amount = formatMoneyMinor(booking.amountMinor, booking.currency);
  const status = tr(`activity.bookingStatus.${booking.status}`);
  const showCancel = canCancelBooking(booking);
  const showRate = !!onRate && canRateBooking(booking);
  return (
    <View
      testID={`booking-row-${booking.id}`}
      style={{ borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface, overflow: 'hidden' }}
    >
      <Pressable
        testID={`booking-open-${booking.id}`}
        accessibilityRole="button"
        accessibilityLabel={tr('activity.bookingA11y', { title: booking.serviceTitle, vendor: booking.vendorName, when, amount, status })}
        accessibilityHint={tr('bookingDetails.rowHint')}
        onPress={() => onPress(booking)}
        style={({ pressed }) => ({ padding: t.spacing.md, gap: t.spacing.sm, backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent' })}
      >
        <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
          <View style={{ width: 44, height: 44, borderRadius: t.radii.md, backgroundColor: cat.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={meta.icon} size={24} color={cat.onSoft} />
          </View>
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {booking.serviceTitle}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {booking.vendorName} · {when}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: t.spacing.xxs }}>
            <Text variant="bodyStrong" tabular>
              {amount}
            </Text>
            <Badge size="sm" tone={BOOKING_TONE[booking.status]} label={booking.paymentStatus === 'REFUNDED' ? tr('activity.refunded') : status} />
          </View>
          <Icon name="chevron-right" size={20} color="textSubtle" />
        </View>
        {booking.review ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, paddingLeft: 44 + t.spacing.md }}>
            <Icon name="star" size={14} color={t.colors.status.busy} />
            <Text variant="caption" color="textMuted">
              {tr('bookingDetails.youRated', { rating: booking.review.rating })}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {showCancel || showRate ? (
        <View style={{ paddingHorizontal: t.spacing.md, paddingBottom: t.spacing.md }}>
          {showCancel ? (
            <Button
              testID={`booking-cancel-${booking.id}`}
              title={tr('activity.cancelBooking')}
              accessibilityLabel={tr('bookingDetails.cancelA11y', { title: booking.serviceTitle })}
              variant="outline"
              size="sm"
              leftIcon="calendar-remove-outline"
              loading={cancelling}
              onPress={() => onCancel(booking)}
            />
          ) : (
            <Button
              testID={`booking-rate-${booking.id}`}
              title={tr('bookingDetails.rateShort')}
              accessibilityLabel={tr('bookingDetails.rateA11y', { title: booking.serviceTitle })}
              variant="tonal"
              size="sm"
              leftIcon="star-outline"
              onPress={() => onRate?.(booking)}
            />
          )}
        </View>
      ) : null}
    </View>
  );
});
