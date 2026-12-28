import type { PayoutAccount } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Button, Card, Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { maskedDestination, spellOut, upiParts } from './payoutSchema';

/** Masked destination for display ("HDFC Bank ••4821") plus a natural spoken form for screen readers. */
export function usePayoutDestinationText(account: PayoutAccount | null | undefined): { masked: string; spoken: string } | null {
  const { t: tr } = useTranslation('vendor');
  if (!account) return null;
  const fallback = tr('payoutAccount.bankFallback');
  const masked = maskedDestination(account, fallback);
  if (account.method === 'UPI') {
    const { start, handle } = upiParts(account.upiIdMasked ?? '');
    return { masked, spoken: tr('payoutAccount.spokenUpi', { start: spellOut(start), handle }) };
  }
  const bank = account.bankName ?? account.ifsc ?? fallback;
  return {
    masked,
    spoken: account.bankAccountLast4 ? tr('payoutAccount.spokenBank', { bank, digits: spellOut(account.bankAccountLast4) }) : bank,
  };
}

/** Saved payout destination: method, bank / UPI, masked number, holder and verification badge. */
export function PayoutAccountCard({ account, onChange }: { account: PayoutAccount; onChange?: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const text = usePayoutDestinationText(account);
  const isUpi = account.method === 'UPI';
  const verified = account.status === 'VERIFIED';
  const status = verified ? tr('payoutAccount.verified') : tr('payoutAccount.pending');
  const methodLabel = isUpi ? tr('payoutAccount.methodUpi') : tr('payoutAccount.methodBank');
  const a11y = tr('payoutAccount.cardA11y', { method: methodLabel, destination: text?.spoken ?? '', holder: account.accountHolderName, status });
  return (
    <Card variant="elevated" testID="payout-account-card">
      <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={a11y}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View
            style={{
              width: t.layout.comfortableTouchTarget,
              height: t.layout.comfortableTouchTarget,
              borderRadius: t.radii.md,
              backgroundColor: t.colors.toneBg.brand,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={isUpi ? 'cellphone-check' : 'bank-outline'} size={24} color={t.colors.toneFg.brand} />
          </View>
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="overline" color="textMuted">
              {methodLabel}
            </Text>
            <Text variant="h3" tabular testID="payout-account-masked">
              {text?.masked}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.spacing.sm }}>
          <Badge label={status} tone={verified ? 'success' : 'warning'} icon={verified ? 'check-decagram' : 'clock-outline'} size="sm" />
          {!isUpi && account.ifsc ? (
            <Text variant="caption" color="textMuted">
              {tr('payoutAccount.ifscLine', { ifsc: account.ifsc })}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <Icon name="account-outline" size={18} color="textMuted" />
          <View style={{ flex: 1 }}>
            <Text variant="caption" color="textMuted">
              {tr('payoutAccount.holder')}
            </Text>
            <Text variant="bodyStrong">{account.accountHolderName}</Text>
          </View>
        </View>
      </View>
      {onChange ? (
        <Button
          testID="payout-change"
          title={tr('payoutAccount.change')}
          accessibilityLabel={tr('payoutAccount.changeA11y')}
          variant="outline"
          leftIcon="pencil-outline"
          onPress={onChange}
          style={{ marginTop: t.spacing.lg }}
        />
      ) : null}
    </Card>
  );
}
