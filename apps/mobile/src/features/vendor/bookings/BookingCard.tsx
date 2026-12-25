import { PARTNER_CATEGORY_META, type ServiceBooking } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Button, Card, Icon, Text } from '@/components/ui';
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

export const BookingCard = React.memo(function BookingCard({ booking, onAction, running, disabled }: BookingCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const meta = PARTNER_CATEGORY_META[booking.category];
  const actions = bookingActions(booking.status);
  const when = formatDateTime(booking.scheduledAt);
  const amount = formatMinor(booking.amountMinor, booking.currency);
  const status = tr(`bookings.status.${booking.status}`);
  return (
    <Card testID={`booking-${booking.id}`}>
      <View
        style={{ gap: t.spacing.sm }}
        accessible
        accessibilityLabel={tr('bookings.cardA11y', { title: booking.serviceTitle, customer: booking.userName, when, amount, status })}
      >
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
        {booking.paymentStatus === 'REFUNDED' ? <Badge label={tr('bookings.refunded')} tone="warning" icon="cash-refund" size="sm" /> : null}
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
