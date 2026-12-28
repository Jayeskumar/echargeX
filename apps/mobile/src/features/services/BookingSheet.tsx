import { zodResolver } from '@hookform/resolvers/zod';
import type { PartnerService, ServiceBooking } from '@echargex/shared';
import { format } from 'date-fns';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useCreateBooking, useWallet } from '@/api/hooks';
import { Banner, Button, Card, Divider, FormTextField, Icon, Sheet, Text } from '@/components/ui';
import { sessionErrorKind } from '@/features/charging/chargingLogic';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useEnumLabels } from '@/i18n/enums';
import { useDevanagariUI } from '@/i18n/script';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { bookingReference } from './bookingDetails';
import { buildBookingDays, firstDayWithSlots, makeBookingSchema, requiresAddress, type BookingFormValues } from './bookingLogic';
import { SlotPicker } from './SlotPicker';

export interface BookingSheetProps {
  service: PartnerService;
  visible: boolean;
  onClose: () => void;
  /** Called when the wallet can't cover the price (minor-unit shortfall). */
  onNeedTopUp: (shortfallMinor: number) => void;
}

/** Book a partner service: date/time, address, notes → pay from wallet → confirmation. */
export function BookingSheet({ service, visible, onClose, onNeedTopUp }: BookingSheetProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const enums = useEnumLabels();
  // Mid-sentence the category reads lower-case in English; Devanagari has no case (and "EV" must stay upper-case).
  const caseless = useDevanagariUI();
  const categoryLabel = enums.partnerCategory(service.category);
  const wallet = useWallet();
  const create = useCreateBooking();
  const [nowMs] = useState(() => Date.now());
  const initialDay = useMemo(() => firstDayWithSlots(buildBookingDays(nowMs, 7), nowMs) ?? buildBookingDays(nowMs, 1)[0]!, [nowMs]);
  const [dayKey, setDayKey] = useState(initialDay.key);
  const [confirmed, setConfirmed] = useState<ServiceBooking | null>(null);
  const schema = useMemo(
    () => makeBookingSchema(service.category, { slot: tr('booking.errors.slot'), address: tr('booking.errors.address'), tooLong: tr('booking.errors.tooLong') }),
    [service.category, tr],
  );
  const { control, handleSubmit, formState } = useForm<BookingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { scheduledAtMs: 0, address: '', notes: '' },
  });
  const balance = wallet.data?.balanceMinor;
  const short = typeof balance === 'number' && balance < service.priceMinor;
  const needsAddress = requiresAddress(service.category);

  const close = () => {
    setConfirmed(null);
    onClose();
  };

  const onSubmit = handleSubmit((v) => {
    if (short) {
      haptics.warning();
      onNeedTopUp(service.priceMinor - (balance ?? 0));
      return;
    }
    create.mutate(
      { serviceId: service.id, scheduledAt: new Date(v.scheduledAtMs).toISOString(), address: v.address || undefined, notes: v.notes || undefined },
      {
        onSuccess: (b) => {
          haptics.success();
          analytics.track('service_booked', { service_id: service.id, category: service.category, amount_minor: b.amountMinor });
          setConfirmed(b);
        },
        onError: (e) => {
          haptics.error();
          logger.warn('services', 'Create booking failed', e);
          if (sessionErrorKind(e) === 'insufficientFunds') onNeedTopUp(service.priceMinor - (balance ?? 0));
          else toast.error(getErrorMessage(e));
        },
      },
    );
  });

  if (confirmed) {
    return (
      <Sheet
        visible={visible}
        onClose={close}
        title={tr('booking.confirmedTitle')}
        testID="booking-confirmed"
        footer={
          <View style={{ gap: t.spacing.sm }}>
            <Button
              testID="booking-view-details"
              title={tr('booking.viewBooking')}
              leftIcon="calendar-check-outline"
              size="lg"
              onPress={() => {
                const id = confirmed.id;
                close();
                router.push({ pathname: '/bookings/[id]', params: { id } });
              }}
            />
            <Button
              testID="booking-view"
              title={tr('booking.viewBookings')}
              variant="ghost"
              onPress={() => {
                close();
                router.navigate({ pathname: '/activity', params: { tab: 'bookings' } });
              }}
            />
          </View>
        }
      >
        <View style={{ alignItems: 'center', gap: t.spacing.sm }}>
          <Animated.View entering={ZoomIn.springify().damping(12)}>
            <Icon name="check-decagram" size={80} color="success" />
          </Animated.View>
          <Text variant="h2" align="center">
            {confirmed.serviceTitle}
          </Text>
          <Text variant="callout" color="textMuted" align="center">
            {tr('booking.confirmedMessage', { vendor: confirmed.vendorName, when: format(new Date(confirmed.scheduledAt), 'EEE d MMM, h:mm a') })}
          </Text>
        </View>
        <Card padding="lg">
          <View style={{ gap: t.spacing.md }}>
            <Line label={tr('booking.paid')} value={formatMoneyMinor(confirmed.amountMinor, confirmed.currency)} strong />
            <Divider />
            <Line label={tr('booking.reference')} value={bookingReference(confirmed.id)} />
            {confirmed.address ? (
              <>
                <Divider />
                <Line label={tr('booking.address')} value={confirmed.address} />
              </>
            ) : null}
          </View>
        </Card>
        <Text variant="caption" color="textMuted" align="center">
          {tr('booking.cancelPolicy')}
        </Text>
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      testID="booking-sheet"
      title={tr('booking.title')}
      subtitle={`${service.title} · ${service.vendorName}`}
      footer={
        <View style={{ gap: t.spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" color="textMuted">
              {typeof balance === 'number' ? tr('charge.walletBalance', { amount: formatMoneyMinor(balance, wallet.data?.currency) }) : ' '}
            </Text>
            <Text variant="captionStrong">{tr('booking.gstIncluded')}</Text>
          </View>
          <Button
            testID="booking-submit"
            size="lg"
            leftIcon={short ? 'wallet-plus-outline' : 'check'}
            title={short ? tr('booking.topUpToBook') : tr('booking.payAndBook', { amount: formatMoneyMinor(service.priceMinor, service.currency) })}
            loading={create.isPending}
            onPress={() => void onSubmit()}
          />
        </View>
      }
    >
      {short ? <Banner tone="warning" icon="wallet-outline" message={tr('booking.lowBalance', { amount: formatMoneyMinor(service.priceMinor - (balance ?? 0), service.currency) })} /> : null}
      <Animated.View entering={FadeIn.duration(t.motion.normal)} style={{ gap: t.spacing.sm }}>
        <Text variant="overline" color="textMuted">
          {tr('booking.when')}
        </Text>
        <Controller
          control={control}
          name="scheduledAtMs"
          render={({ field }) => (
            <SlotPicker
              nowMs={nowMs}
              dayKey={dayKey}
              onDayChange={(d) => {
                setDayKey(d.key);
                field.onChange(0);
              }}
              valueMs={field.value || undefined}
              onChange={field.onChange}
              error={formState.errors.scheduledAtMs?.message}
            />
          )}
        />
      </Animated.View>
      <FormTextField
        control={control}
        name="address"
        testID="booking-address"
        label={needsAddress ? tr('booking.addressRequired') : tr('booking.addressOptional')}
        placeholder={tr('booking.addressPlaceholder')}
        leftIcon="map-marker-outline"
        required={needsAddress}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
      />
      <FormTextField
        control={control}
        name="notes"
        testID="booking-notes"
        label={tr('booking.notes')}
        placeholder={tr('booking.notesPlaceholder', { category: caseless ? categoryLabel : categoryLabel.toLowerCase() })}
        multiline
        numberOfLines={3}
        maxLength={500}
        leftIcon="note-text-outline"
      />
    </Sheet>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.md }}>
      <Text variant="callout" color="textMuted">
        {label}
      </Text>
      <Text variant={strong ? 'title' : 'bodyStrong'} tabular style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}
