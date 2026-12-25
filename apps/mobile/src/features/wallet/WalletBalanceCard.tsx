import type { Wallet } from '@echargex/shared';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GradientCard, Icon, MoneyText, Skeleton, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { formatMoneyMinor, rewardPointsValueMinor } from './money';

export interface WalletBalanceCardProps {
  wallet: Wallet | undefined;
  loading?: boolean;
  onTopUp: () => void;
  /** Opens the wallet screen (omit on the wallet screen itself). */
  onOpen?: () => void;
}

/** Wallet hero (theme.gradients.wallet): balance, reward points and a prominent Top up action. */
export function WalletBalanceCard({ wallet, loading, onTopUp, onOpen }: WalletBalanceCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const balance = wallet ? formatMoneyMinor(wallet.balanceMinor, wallet.currency) : '';
  const points = wallet?.rewardPoints ?? 0;
  return (
    <GradientCard gradient="wallet" testID="wallet-card">
      <View style={{ gap: t.spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <Icon name="wallet-outline" size={18} color="onGradient" />
          <Text variant="overline" color="onGradientMuted" style={{ flex: 1 }}>
            {tr('wallet.cardTitle')}
          </Text>
          {onOpen ? (
            <Pressable
              testID="wallet-open"
              accessibilityRole="button"
              accessibilityLabel={tr('wallet.openA11y', { amount: balance || '–' })}
              onPress={onOpen}
              hitSlop={12}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: t.layout.minTouchTarget, marginVertical: -t.spacing.md }}
            >
              <Text variant="label" color="onGradient">
                {tr('wallet.viewAll')}
              </Text>
              <Icon name="chevron-right" size={18} color="onGradient" />
            </Pressable>
          ) : null}
        </View>
        {loading || !wallet ? (
          <Skeleton width="55%" height={44} />
        ) : (
          <MoneyText
            variant="hero"
            color="onGradient"
            amountMinor={wallet.balanceMinor}
            currency={wallet.currency}
            testID="wallet-balance"
            accessibilityLabel={tr('wallet.balanceA11y', { amount: balance })}
          />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
            <Icon name="star-four-points" size={16} color="onGradient" />
            <Text variant="captionStrong" color="onGradientMuted" numberOfLines={1}>
              {tr('wallet.points', { count: points, value: formatMoneyMinor(rewardPointsValueMinor(points), wallet?.currency) })}
            </Text>
          </View>
          <Pressable
            testID="wallet-top-up"
            accessibilityRole="button"
            accessibilityLabel={tr('wallet.topUp.cta')}
            onPress={onTopUp}
            hitSlop={4}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.xs,
              minHeight: t.layout.minTouchTarget,
              paddingHorizontal: t.spacing.lg,
              borderRadius: t.radii.pill,
              backgroundColor: t.colors.glass,
              borderWidth: 1,
              borderColor: t.colors.onGradientMuted,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Icon name="plus" size={18} color="onGradient" />
            <Text variant="label" color="onGradient">
              {tr('wallet.topUp.cta')}
            </Text>
          </Pressable>
        </View>
      </View>
    </GradientCard>
  );
}
