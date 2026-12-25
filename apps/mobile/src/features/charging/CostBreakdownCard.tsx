import { CONSUMER_TAX_PCT, type CostBreakdown, type CurrencyCode } from '@echargex/shared';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, Divider, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';

import { costLines } from './chargingLogic';

/** Itemised driver-facing cost (energy, time, fees, reservation) with GST included and the total. */
export function CostBreakdownCard({ cost, currency, title, live }: { cost: CostBreakdown; currency: CurrencyCode; title?: string; live?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const lines = costLines(cost);
  const money = (n: number) => formatMoneyMinor(n, currency);
  return (
    <Card padding="lg" testID="cost-breakdown">
      <View style={{ gap: t.spacing.sm }}>
        {title ? (
          <Text variant="overline" color="textMuted">
            {title}
          </Text>
        ) : null}
        {lines.length === 0 ? (
          <Text variant="callout" color="textMuted">
            {tr('charge.cost.nothingYet')}
          </Text>
        ) : (
          lines.map((l) => <Row key={l.key} label={tr(`charge.cost.${l.key}`)} value={money(l.amountMinor)} />)
        )}
        <Divider spacing="xs" />
        <Row label={tr('charge.cost.tax', { pct: CONSUMER_TAX_PCT })} value={money(cost.taxMinor)} muted />
        <View
          accessible
          accessibilityLabel={`${live ? tr('charge.cost.runningTotal') : tr('charge.cost.total')}: ${money(cost.totalMinor)}`}
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: t.spacing.xs }}
        >
          <Text variant="title">{live ? tr('charge.cost.runningTotal') : tr('charge.cost.total')}</Text>
          <Text variant="h2" tabular testID="cost-total">
            {money(cost.totalMinor)}
          </Text>
        </View>
      </View>
    </Card>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: t.spacing.md }}>
      <Text variant="callout" color={muted ? 'textMuted' : 'text'}>
        {label}
      </Text>
      <Text variant={muted ? 'callout' : 'bodyStrong'} color={muted ? 'textMuted' : 'text'} tabular>
        {value}
      </Text>
    </View>
  );
}
