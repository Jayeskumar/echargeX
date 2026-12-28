import type { WalletTransaction, WalletTxnType } from '@echargex/shared';
import { format } from 'date-fns';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { formatMoneyMinor, formatSignedMoneyMinor } from './money';
import { transactionHref } from './transactionLinks';
import { transactionTitle } from './transactionText';

export const TXN_ICON: Record<WalletTxnType, string> = {
  TOP_UP: 'wallet-plus-outline',
  CHARGING_PAYMENT: 'ev-station',
  RESERVATION_FEE: 'timer-sand',
  SERVICE_PAYMENT: 'car-wrench',
  REFUND: 'cash-refund',
  REWARD: 'star-circle-outline',
};

export function formatTxnDate(iso: string): string {
  try {
    return format(new Date(iso), 'd MMM yyyy, h:mm a');
  } catch {
    return '';
  }
}

/** One wallet ledger line: icon, description, time, signed amount and balance after. */
export const TransactionRow = memo(function TransactionRow({ txn }: { txn: WalletTransaction }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const credit = txn.amountMinor > 0;
  const amount = formatSignedMoneyMinor(txn.amountMinor, txn.currency);
  const when = formatTxnDate(txn.createdAt);
  const href = transactionHref(txn);
  const { title, typed } = transactionTitle(txn, tr);
  const label = tr('wallet.txnA11y', { type: tr(`wallet.txnType.${txn.type}`), description: title, amount, when });
  return (
    <Pressable
      accessible
      disabled={!href}
      accessibilityRole={href ? 'button' : undefined}
      accessibilityLabel={label}
      onPress={href ? () => router.push(href) : undefined}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.md,
        paddingVertical: t.spacing.md,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: t.radii.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: credit ? t.colors.toneBg.success : t.colors.surfaceAlt,
        }}
      >
        <Icon name={TXN_ICON[txn.type]} size={22} color={credit ? t.colors.toneFg.success : t.colors.text} />
      </View>
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="caption" color="textMuted">
          {typed ? when : `${tr(`wallet.txnType.${txn.type}`)} · ${when}`}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: t.spacing.xxs }}>
        <Text variant="bodyStrong" tabular color={credit ? t.colors.toneFg.success : 'text'}>
          {amount}
        </Text>
        <Text variant="caption" color="textSubtle" tabular>
          {tr('wallet.balanceAfter', { amount: formatMoneyMinor(txn.balanceAfterMinor, txn.currency) })}
        </Text>
      </View>
    </Pressable>
  );
});
