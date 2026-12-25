import type { ChargingSession, ServiceBooking, WalletTransaction } from '@echargex/shared';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorMessage } from '@/api/errors';
import { useBookings, useCancelBooking, useSessions, useWalletTransactions } from '@/api/hooks';
import { EmptyState, ErrorState, SegmentedTabs, SkeletonListItem, Text } from '@/components/ui';
import { isLiveSession } from '@/features/charging/chargingLogic';
import { SessionRow } from '@/features/charging/SessionRow';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { BookingRow, isRefundableCancel } from '@/features/services/BookingRow';
import { formatMoneyMinor } from '@/features/wallet/money';
import { TransactionRow } from '@/features/wallet/TransactionRow';
import { haptics } from '@/services/haptics';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

export type ActivityTab = 'sessions' | 'bookings' | 'wallet';
const TABS: readonly ActivityTab[] = ['sessions', 'bookings', 'wallet'];
const isTab = (v: unknown): v is ActivityTab => typeof v === 'string' && (TABS as readonly string[]).includes(v);

const openSession = (s: ChargingSession) =>
  router.push(isLiveSession(s) ? { pathname: '/charge/session/[id]', params: { id: s.id } } : { pathname: '/charge/receipt/[id]', params: { id: s.id } });

/** Activity tab: charging sessions, service bookings and wallet transactions (infinite lists). */
export default function ActivityScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const signedIn = useSessionStore(selectIsSignedIn);
  // The selected segment lives in the URL (?tab=bookings) so deep links and "View my bookings" land right.
  const tab: ActivityTab = isTab(params.tab) ? params.tab : 'sessions';
  const setTab = (v: ActivityTab) => router.setParams({ tab: v });

  const header = (
    <View style={{ gap: t.spacing.lg, paddingTop: insets.top + t.spacing.lg, paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.md }}>
      <Text variant="h1" accessibilityRole="header">
        {tr('activity.title')}
      </Text>
      <SegmentedTabs<ActivityTab>
        testID="activity-tabs"
        value={tab}
        onChange={(v) => {
          haptics.selection();
          setTab(v);
        }}
        options={[
          { value: 'sessions', label: tr('activity.tabs.sessions'), icon: 'ev-station' },
          { value: 'bookings', label: tr('activity.tabs.bookings'), icon: 'calendar-check-outline' },
          { value: 'wallet', label: tr('activity.tabs.wallet'), icon: 'wallet-outline' },
        ]}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }} testID="activity-screen">
      {header}
      {!signedIn ? (
        <SignInPrompt icon="history" title={tr('activity.guestTitle')} message={tr('activity.guestMessage')} />
      ) : (
        <Animated.View key={tab} entering={FadeIn.duration(t.motion.normal)} style={{ flex: 1 }}>
          {tab === 'sessions' ? <SessionsList /> : tab === 'bookings' ? <BookingsList /> : <WalletList />}
        </Animated.View>
      )}
    </View>
  );
}

interface InfiniteLike {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  isRefetching: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  refetch: () => unknown;
  fetchNextPage: () => unknown;
}

function InfiniteList<T extends { id: string }>({ query, items, renderItem, empty, testID }: { query: InfiniteLike; items: T[]; renderItem: ListRenderItem<T>; empty: React.ReactElement; testID: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  let emptyEl = empty;
  if (query.isPending) {
    emptyEl = (
      <View accessible accessibilityLabel={tr('kit.loading')}>
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (query.isError) {
    emptyEl = <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  }
  return (
    <FlatList
      testID={testID}
      data={query.isError ? [] : items}
      keyExtractor={(x) => x.id}
      renderItem={renderItem}
      ListEmptyComponent={emptyEl}
      ItemSeparatorComponent={Gap}
      ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator style={{ margin: t.spacing.lg }} color={t.colors.primary} /> : undefined}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
      }}
      onEndReachedThreshold={0.4}
      contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: insets.bottom + t.spacing.xxxl, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={t.colors.primary} colors={[t.colors.primary]} />}
      initialNumToRender={10}
      windowSize={9}
    />
  );
}

function SessionsList() {
  const { t: tr } = useTranslation('driver');
  const q = useSessions();
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const renderItem: ListRenderItem<ChargingSession> = useCallback(({ item }) => <SessionRow session={item} onPress={openSession} />, []);
  return (
    <InfiniteList
      testID="activity-sessions"
      query={q}
      items={items}
      renderItem={renderItem}
      empty={<EmptyState icon="ev-station" title={tr('activity.sessionsEmptyTitle')} message={tr('activity.sessionsEmptyMessage')} actionLabel={tr('activity.findCharger')} onAction={() => router.navigate('/explore')} />}
    />
  );
}

function BookingsList() {
  const { t: tr } = useTranslation('driver');
  const q = useBookings();
  const cancel = useCancelBooking();
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const onCancel = useCallback(
    (b: ServiceBooking) => {
      const amount = formatMoneyMinor(b.amountMinor, b.currency);
      Alert.alert(tr('activity.cancelTitle'), isRefundableCancel(b) ? tr('activity.cancelRefund', { amount }) : tr('activity.cancelNoRefund'), [
        { text: tr('activity.keepBooking'), style: 'cancel' },
        {
          text: tr('activity.cancelBooking'),
          style: 'destructive',
          onPress: () =>
            cancel.mutate(b.id, {
              onSuccess: (res) => {
                haptics.success();
                toast.success(res.paymentStatus === 'REFUNDED' ? tr('activity.cancelledRefunded', { amount }) : tr('activity.cancelled'));
              },
              onError: (e) => {
                haptics.error();
                toast.error(getErrorMessage(e));
              },
            }),
        },
      ]);
    },
    [cancel, tr],
  );
  const cancellingId = cancel.isPending ? cancel.variables : undefined;
  const renderItem: ListRenderItem<ServiceBooking> = useCallback(
    ({ item }) => <BookingRow booking={item} onCancel={onCancel} cancelling={cancellingId === item.id} />,
    [onCancel, cancellingId],
  );
  return (
    <InfiniteList
      testID="activity-bookings"
      query={q}
      items={items}
      renderItem={renderItem}
      empty={<EmptyState icon="calendar-blank-outline" title={tr('activity.bookingsEmptyTitle')} message={tr('activity.bookingsEmptyMessage')} actionLabel={tr('activity.browseServices')} onAction={() => router.push('/services')} />}
    />
  );
}

function WalletList() {
  const { t: tr } = useTranslation('driver');
  const q = useWalletTransactions();
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const renderItem: ListRenderItem<WalletTransaction> = useCallback(({ item }) => <TransactionRow txn={item} />, []);
  return (
    <InfiniteList
      testID="activity-wallet"
      query={q}
      items={items}
      renderItem={renderItem}
      empty={<EmptyState icon="wallet-outline" title={tr('wallet.emptyTitle')} message={tr('wallet.emptyMessage')} actionLabel={tr('activity.openWallet')} onAction={() => router.push('/wallet')} />}
    />
  );
}

function Gap() {
  const t = useTheme();
  return <View style={{ height: t.spacing.md }} />;
}
