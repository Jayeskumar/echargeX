import type { LedgerEntry, LedgerKind, Payout } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { formatDate, formatDateTime, formatMinor } from '../commerce/money';

const KIND_ICON: Record<LedgerKind, string> = { CHARGING: 'ev-station', RESERVATION: 'timer-outline', SERVICE: 'toolbox-outline', REFUND: 'cash-refund' };

export const LedgerRow = React.memo(function LedgerRow({ entry }: { entry: LedgerEntry }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const fee = entry.commissionMinor + entry.taxOnCommissionMinor;
  const negative = entry.netMinor < 0 || entry.kind === 'REFUND';
  const gross = formatMinor(entry.grossMinor, entry.currency);
  const net = formatMinor(entry.netMinor, entry.currency);
  const feeLabel = formatMinor(fee, entry.currency);
  return (
    <View
      style={{ flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.sm, alignItems: 'center' }}
      accessible
      accessibilityLabel={tr('earnings.ledgerA11y', { description: entry.description, gross, fee: feeLabel, net, date: formatDateTime(entry.occurredAt) })}
    >
      <View style={{ width: 36, height: 36, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={KIND_ICON[entry.kind]} size={18} color="textMuted" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" numberOfLines={1}>
          {entry.description}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {formatDateTime(entry.occurredAt)} · {tr('earnings.ledgerGross', { amount: gross })} · {tr('earnings.ledgerFee', { amount: feeLabel })}
        </Text>
      </View>
      <Text variant="bodyStrong" tabular color={negative ? 'danger' : 'text'}>
        {net}
      </Text>
    </View>
  );
});

const PAYOUT_TONE = { SCHEDULED: 'info', PAID: 'success', FAILED: 'danger' } as const;
const PAYOUT_ICON = { SCHEDULED: 'calendar-clock', PAID: 'bank-check', FAILED: 'bank-remove' } as const;

export const PayoutRow = React.memo(function PayoutRow({ payout }: { payout: Payout }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const amount = formatMinor(payout.amountMinor, payout.currency);
  const period = `${formatDate(payout.periodFrom)} – ${formatDate(payout.periodTo)}`;
  const status = tr(`earnings.payoutStatus.${payout.status}`);
  return (
    <View
      style={{ flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.sm, alignItems: 'center' }}
      accessible
      accessibilityLabel={tr('earnings.payoutA11y', { amount, period, status })}
      testID={`payout-${payout.id}`}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: t.radii.md,
          backgroundColor: t.colors.toneBg[PAYOUT_TONE[payout.status]],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={PAYOUT_ICON[payout.status]} size={18} color={t.colors.toneFg[PAYOUT_TONE[payout.status]]} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" numberOfLines={1}>
          {period}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {payout.paidAt ? tr('earnings.paidOn', { date: formatDate(payout.paidAt) }) : status}
          {payout.reference ? ` · ${payout.reference}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: t.spacing.xxs }}>
        <Text variant="bodyStrong" tabular>
          {amount}
        </Text>
        <Badge label={status} tone={PAYOUT_TONE[payout.status]} size="sm" />
      </View>
    </View>
  );
});
