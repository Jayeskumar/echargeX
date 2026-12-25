import type { CommissionPlan } from '@echargex/shared';
import { COMMISSION_TAX_PCT } from '@echargex/shared';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, Divider, Icon, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { formatMinor, formatPct, keepOn, SAMPLE_SALES_MINOR } from '../money';

const SAMPLES = [SAMPLE_SALES_MINOR, 1_00_000_00, 5_00_000_00] as const;

/** Breakdown row: label on the left, signed amount on the right. */
export function MoneyLine({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'danger' | 'success' }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.xxs }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant={strong ? 'bodyStrong' : 'callout'} color={strong ? 'text' : 'textMuted'} style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant={strong ? 'h3' : 'bodyStrong'} tabular color={tone === 'danger' ? 'textMuted' : tone === 'success' ? 'success' : 'text'}>
        {value}
      </Text>
    </View>
  );
}

/** Live "On ₹10,000 of sales you keep ₹X" calculator for a plan (and optional negotiated rate). */
export function CommissionCalculator({ plan, overridePct, testID }: { plan: CommissionPlan; overridePct?: number | null; testID?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const [sample, setSample] = useState<number>(SAMPLE_SALES_MINOR);
  const b = keepOn(sample, plan, overridePct);
  const cur = plan.currency;
  return (
    <View
      testID={testID}
      style={{ gap: t.spacing.md, padding: t.spacing.lg, borderRadius: t.radii.xl, backgroundColor: t.colors.surfaceAlt }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        <Icon name="calculator-variant-outline" size={20} color="primary" />
        <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
          {tr('plans.calculatorTitle')}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        {SAMPLES.map((s) => (
          <Chip
            key={s}
            testID={`sample-${s}`}
            label={formatMinor(s, cur)}
            selected={sample === s}
            onPress={() => {
              haptics.selection();
              setSample(s);
            }}
          />
        ))}
      </View>
      <Text variant="callout" accessibilityLiveRegion="polite" testID={testID ? `${testID}-headline` : undefined}>
        {tr('plans.keepPrefix', { sales: formatMinor(b.grossMinor, cur) })}{' '}
        <Text variant="h2" color="success" tabular>
          {formatMinor(b.netMinor, cur)}
        </Text>
      </Text>
      <View>
        <MoneyLine label={tr('plans.sales')} value={formatMinor(b.grossMinor, cur)} />
        <MoneyLine label={tr('plans.commissionLine', { rate: formatPct(b.ratePct) })} value={`−${formatMinor(b.commissionMinor, cur)}`} tone="danger" />
        <MoneyLine label={tr('plans.gstLine', { rate: COMMISSION_TAX_PCT })} value={`−${formatMinor(b.taxOnCommissionMinor, cur)}`} tone="danger" />
        <Divider style={{ marginVertical: t.spacing.xs }} />
        <MoneyLine label={tr('plans.youKeep')} value={formatMinor(b.netMinor, cur)} strong tone="success" />
      </View>
      {plan.monthlyFeeMinor > 0 ? (
        <Text variant="caption" color="textMuted">
          {tr('plans.subscriptionNote', { amount: formatMinor(plan.monthlyFeeMinor, cur) })}
        </Text>
      ) : (
        <Text variant="caption" color="textMuted">
          {tr('plans.noSubscriptionNote')}
        </Text>
      )}
    </View>
  );
}
