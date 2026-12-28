import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePayoutAccount } from '@/api/hooks';
import { Banner, Icon, Skeleton, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { formatMinor } from '../commerce/money';
import { usePayoutDestinationText } from './PayoutAccountCard';

const PAYOUT_ROUTE = '/vendor/payout-account';
const openPayoutAccount = () => router.push(PAYOUT_ROUTE);

/**
 * Account → "Payout account" row (settings-list look). Custom instead of ListItem so the masked
 * number is read naturally ("account ending in 4 8 2 1") rather than as bullets.
 */
export function PayoutAccountListRow() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const account = usePayoutAccount();
  const text = usePayoutDestinationText(account.data);
  const missing = account.isSuccess && account.data === null;
  const subtitle = account.isPending ? '…' : account.isError ? tr('payoutAccount.rowError') : (text?.masked ?? tr('payoutAccount.rowNotAdded'));
  const spoken = account.isPending ? tr('loading') : account.isError ? tr('payoutAccount.rowError') : (text?.spoken ?? tr('payoutAccount.rowNotAdded'));
  return (
    <Pressable
      testID="account-payout-row"
      accessibilityRole="button"
      accessibilityLabel={`${tr('payoutAccount.rowTitle')}. ${spoken}`}
      onPress={openPayoutAccount}
      style={({ pressed }) => ({ paddingHorizontal: t.spacing.lg, backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent' })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: t.layout.minTouchTarget + t.spacing.md, paddingVertical: t.spacing.sm, gap: t.spacing.md }}>
        <View
          style={{
            width: t.layout.minTouchTarget - t.spacing.sm,
            height: t.layout.minTouchTarget - t.spacing.sm,
            borderRadius: t.radii.md,
            backgroundColor: missing ? t.colors.toneBg.warning : t.colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="bank-outline" size={20} color={missing ? t.colors.toneFg.warning : 'text'} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{tr('payoutAccount.rowTitle')}</Text>
          <Text variant="caption" color={missing ? t.colors.toneFg.warning : 'textMuted'} tabular>
            {subtitle}
          </Text>
        </View>
        <Icon name="chevron-right" size={22} color="textSubtle" />
      </View>
    </Pressable>
  );
}

/**
 * Earnings → payouts: "Paid to HDFC Bank ••4821 · Change", or a warning to add an account so the
 * pending amount can be paid out.
 */
export function PayoutDestinationLine({ pendingPayoutMinor, currency = 'INR' }: { pendingPayoutMinor?: number; currency?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const account = usePayoutAccount();
  const text = usePayoutDestinationText(account.data);
  if (account.isPending) return <Skeleton height={t.layout.minTouchTarget} radius={t.radii.md} />;
  // Errors here are non-blocking (the payout list has its own error state); the row just hides.
  if (account.isError) return null;
  if (!text) return <MissingPayoutNotice pendingPayoutMinor={pendingPayoutMinor} currency={currency} testID="earnings-payout-missing" />;
  return (
    <Pressable
      testID="earnings-payout-destination"
      accessibilityRole="button"
      accessibilityLabel={tr('payoutAccount.paidToA11y', { destination: text.spoken })}
      onPress={openPayoutAccount}
      hitSlop={{ top: t.spacing.xs, bottom: t.spacing.xs }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.sm,
        minHeight: t.layout.minTouchTarget,
        paddingHorizontal: t.spacing.md,
        borderRadius: t.radii.md,
        backgroundColor: pressed ? t.colors.border : t.colors.surfaceAlt,
      })}
    >
      <Icon name={account.data?.method === 'UPI' ? 'cellphone-check' : 'bank-check'} size={18} color="success" />
      <Text variant="callout" style={{ flex: 1 }}>
        {tr('payoutAccount.paidTo', { destination: text.masked })}
        <Text variant="callout" color="textMuted">
          {' · '}
        </Text>
        <Text variant="label" color="primary">
          {tr('payoutAccount.change')}
        </Text>
      </Text>
    </Pressable>
  );
}

/** Warning shown wherever money is waiting but there's nowhere to send it. */
function MissingPayoutNotice({ pendingPayoutMinor, currency = 'INR', slim, testID }: { pendingPayoutMinor?: number; currency?: string; slim?: boolean; testID?: string }) {
  const { t: tr } = useTranslation('vendor');
  const amount = pendingPayoutMinor && pendingPayoutMinor > 0 ? formatMinor(pendingPayoutMinor, currency) : null;
  const title = amount ? tr('payoutAccount.missingTitle', { amount }) : tr('payoutAccount.missingTitleNoAmount');
  return (
    <View testID={testID}>
      <Banner
        tone="warning"
        icon="bank-plus"
        title={slim ? undefined : title}
        message={slim ? title : tr('payoutAccount.missingBody')}
        actionLabel={tr('payoutAccount.missingCta')}
        onAction={openPayoutAccount}
      />
    </View>
  );
}

/** Dashboard: a slim nudge, only once we know there's no payout account (never while loading). */
export function MissingPayoutBanner({ pendingPayoutMinor, currency }: { pendingPayoutMinor?: number; currency?: string }) {
  const account = usePayoutAccount();
  if (!account.isSuccess || account.data !== null) return null;
  return <MissingPayoutNotice slim pendingPayoutMinor={pendingPayoutMinor} currency={currency} testID="dashboard-payout-missing" />;
}
