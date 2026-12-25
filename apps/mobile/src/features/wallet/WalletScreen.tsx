import { REWARD_POINTS_PER_100, type WalletTransaction } from '@echargex/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View, type ListRenderItem } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useWallet, useWalletTransactions } from '@/api/hooks';
import { Card, Divider, EmptyState, ErrorState, Icon, SectionHeader, SkeletonListItem, Text } from '@/components/ui';
import { SignInPrompt } from '@/features/driver/kit/SignInPrompt';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

import { formatMoneyMinor, rewardPointsValueMinor } from './money';
import { TopUpSheet } from './TopUpSheet';
import { TransactionRow } from './TransactionRow';
import { WalletBalanceCard } from './WalletBalanceCard';

const keyExtractor = (x: WalletTransaction) => x.id;
const renderItem: ListRenderItem<WalletTransaction> = ({ item }) => <TransactionRow txn={item} />;

/** Wallet: balance, reward points, top-up sheet and the full transaction history. */
export default function WalletScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ topUp?: string }>();
  const signedIn = useSessionStore(selectIsSignedIn);
  const wallet = useWallet();
  const txns = useWalletTransactions();
  const [sheet, setSheet] = useState(params.topUp === '1');
  const items = useMemo(() => txns.data?.pages.flatMap((p) => p.items) ?? [], [txns.data]);

  const onRefresh = useCallback(() => {
    wallet.refetch();
    txns.refetch();
  }, [wallet, txns]);

  if (!signedIn) {
    return (
      <View style={{ flex: 1, backgroundColor: t.colors.background, paddingBottom: insets.bottom }}>
        <Stack.Screen options={{ title: tr('wallet.title') }} />
        <SignInPrompt icon="wallet-outline" title={tr('wallet.guestTitle')} message={tr('wallet.guestMessage')} />
      </View>
    );
  }

  const points = wallet.data?.rewardPoints ?? 0;
  const header = (
    <View style={{ gap: t.spacing.xl, paddingBottom: t.spacing.md }}>
      <Animated.View entering={FadeInDown.duration(t.motion.slow)}>
        <WalletBalanceCard wallet={wallet.data} loading={wallet.isPending} onTopUp={() => setSheet(true)} />
      </Animated.View>
      {wallet.isError ? <ErrorState error={wallet.error} onRetry={() => wallet.refetch()} /> : null}
      <Animated.View entering={FadeInDown.delay(80).duration(t.motion.slow)}>
        <Card padding="lg" style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ width: 48, height: 48, borderRadius: t.radii.pill, backgroundColor: t.colors.toneBg.warning, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="star-four-points" size={24} color={t.colors.toneFg.warning} />
          </View>
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="title">{tr('wallet.rewardsTitle', { count: points })}</Text>
            <Text variant="caption" color="textMuted">
              {tr('wallet.rewardsMessage', { per: REWARD_POINTS_PER_100, value: formatMoneyMinor(rewardPointsValueMinor(points), wallet.data?.currency) })}
            </Text>
          </View>
        </Card>
      </Animated.View>
      <SectionHeader title={tr('wallet.transactions')} subtitle={txns.data ? tr('wallet.transactionsCount', { count: txns.data.pages[0]?.total ?? 0 }) : undefined} />
    </View>
  );

  let empty: React.ReactElement;
  if (txns.isPending) {
    empty = (
      <View accessible accessibilityLabel={tr('kit.loading')}>
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (txns.isError) {
    empty = <ErrorState error={txns.error} onRetry={() => txns.refetch()} />;
  } else {
    empty = <EmptyState icon="receipt-text-outline" title={tr('wallet.emptyTitle')} message={tr('wallet.emptyMessage')} actionLabel={tr('wallet.topUp.cta')} onAction={() => setSheet(true)} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title: tr('wallet.title') }} />
      <FlatList
        testID="wallet-screen"
        data={txns.isError ? [] : items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Divider}
        ListFooterComponent={txns.isFetchingNextPage ? <ActivityIndicator style={{ margin: t.spacing.lg }} color={t.colors.primary} /> : undefined}
        onEndReached={() => {
          if (txns.hasNextPage && !txns.isFetchingNextPage) txns.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        contentContainerStyle={{ padding: t.layout.screenPadding, paddingBottom: insets.bottom + t.spacing.xxxl, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={wallet.isRefetching || txns.isRefetching} onRefresh={onRefresh} tintColor={t.colors.primary} colors={[t.colors.primary]} />}
        initialNumToRender={10}
        windowSize={9}
      />
      <TopUpSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}
