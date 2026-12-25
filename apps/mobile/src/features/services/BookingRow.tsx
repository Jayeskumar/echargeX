import { PARTNER_CATEGORY_META, type BookingStatus, type ServiceBooking } from '@echargex/shared';
import { format } from 'date-fns';
import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Icon, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

export const BOOKING_TONE: Record<BookingStatus, Tone> = { CONFIRMED: 'info', IN_PROGRESS: 'warning', COMPLETED: 'success', CANCELLED: 'neutral' };

/** Bookings can be cancelled until the partner starts work. */
export const canCancelBooking = (b: Pick<ServiceBooking, 'status' | 'scheduledAt'>, nowMs = Date.now()): boolean =>
  b.status === 'CONFIRMED' && Date.parse(b.scheduledAt) > nowMs;

/** Full refund when cancelled more than 2 h before the slot. */
export const isRefundableCancel = (b: Pick<ServiceBooking, 'scheduledAt'>, nowMs = Date.now()): boolean => Date.parse(b.scheduledAt) - nowMs > 2 * 60 * 60_000;

export const BookingRow = memo(function BookingRow({ booking, onCancel, cancelling }: { booking: ServiceBooking; onCancel: (b: ServiceBooking) => void; cancelling?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const meta = PARTNER_CATEGORY_META[booking.category];
  const cat = t.colors.category[booking.category];
  const when = format(new Date(booking.scheduledAt), 'EEE d MMM, h:mm a');
  const amount = formatMoneyMinor(booking.amountMinor, booking.currency);
  const status = tr(`activity.bookingStatus.${booking.status}`);
  return (
    <View
      testID={`booking-row-${booking.id}`}
      style={{ padding: t.spacing.md, gap: t.spacing.md, borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface }}
    >
      <View accessible accessibilityLabel={tr('activity.bookingA11y', { title: booking.serviceTitle, vendor: booking.vendorName, when, amount, status })} style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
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
      </View>
      {canCancelBooking(booking) ? (
        <Button testID={`booking-cancel-${booking.id}`} title={tr('activity.cancelBooking')} variant="outline" size="sm" leftIcon="calendar-remove-outline" loading={cancelling} onPress={() => onCancel(booking)} />
      ) : null}
    </View>
  );
});
