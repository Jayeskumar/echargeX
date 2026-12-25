import type { BookingStatus, ServiceBooking } from '@echargex/shared';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useUpdateBookingStatus, useVendorBookings } from '@/api/hooks';
import { EmptyState, ErrorState, SkeletonListItem } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { BOOKING_ACTION_TARGET, type BookingAction } from '../commerce/money';
import { ChoiceChips } from '../components/FormBits';
import { BookingCard } from './BookingCard';

type Filter = BookingStatus | 'ALL';
const FILTERS: Filter[] = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ALL'];

/** Upcoming first (soonest), then most recent history. */
export function sortBookings(list: readonly ServiceBooking[]): ServiceBooking[] {
  const active = (b: ServiceBooking) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS';
  return [...list].sort((a, b) => {
    if (active(a) !== active(b)) return active(a) ? -1 : 1;
    return active(a) ? a.scheduledAt.localeCompare(b.scheduledAt) : b.scheduledAt.localeCompare(a.scheduledAt);
  });
}

export function BookingsList({ readOnly }: { readOnly?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const [filter, setFilter] = useState<Filter>('CONFIRMED');
  const bookings = useVendorBookings(filter === 'ALL' ? undefined : filter);
  const update = useUpdateBookingStatus();
  const [running, setRunning] = useState<{ id: string; action: BookingAction } | null>(null);
  const data = useMemo(() => sortBookings(bookings.data ?? []), [bookings.data]);

  const run = useCallback(
    (b: ServiceBooking, action: BookingAction) => {
      setRunning({ id: b.id, action });
      update.mutate(
        { id: b.id, status: BOOKING_ACTION_TARGET[action] },
        {
          onSuccess: (saved) => {
            haptics.success();
            analytics.track('vendor_booking_status_changed', { booking_id: saved.id, status: saved.status });
            toast.success(tr(`bookings.toast.${action}`, { title: saved.serviceTitle }));
          },
          onError: (e) => {
            haptics.error();
            toast.error(getErrorMessage(e));
          },
          onSettled: () => setRunning(null),
        },
      );
    },
    [tr, update],
  );

  const onAction = useCallback(
    (b: ServiceBooking, action: BookingAction) => {
      if (action !== 'cancel') {
        haptics.light();
        run(b, action);
        return;
      }
      haptics.warning();
      Alert.alert(tr('bookings.cancelTitle'), tr('bookings.cancelBody', { customer: b.userName }), [
        { text: tr('bookings.keep'), style: 'cancel' },
        { text: tr('bookings.actions.cancel'), style: 'destructive', onPress: () => run(b, 'cancel') },
      ]);
    },
    [run, tr],
  );

  return (
    <FlatList
      testID="vendor-bookings"
      data={data}
      keyExtractor={(b) => b.id}
      renderItem={({ item }) => <BookingCard booking={item} onAction={onAction} running={running?.id === item.id ? running.action : null} disabled={readOnly} />}
      ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
      ListHeaderComponent={
        <View style={{ paddingBottom: t.spacing.md }}>
          <ChoiceChips<Filter> scroll value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: tr(`bookings.filter.${f}`) }))} />
        </View>
      }
      ListEmptyComponent={
        bookings.isPending ? (
          <View>
            <SkeletonListItem />
            <SkeletonListItem />
          </View>
        ) : bookings.isError ? (
          <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />
        ) : (
          <EmptyState icon="calendar-check-outline" title={tr('bookings.emptyTitle')} message={tr(filter === 'CONFIRMED' ? 'bookings.emptyUpcoming' : 'bookings.emptyBody')} />
        )
      }
      contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.huge, flexGrow: 1 }}
      refreshing={bookings.isRefetching && !bookings.isPending}
      onRefresh={() => bookings.refetch()}
    />
  );
}
