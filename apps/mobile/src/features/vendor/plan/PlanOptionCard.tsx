import { COMMISSION_TAX_PCT } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Icon, PressableScale, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { formatMinor, formatPct } from '../commerce/money';
import type { PlanComparison, PlanOutcome } from './planMath';

export interface PlanOptionCardProps {
  outcome: PlanOutcome;
  basis: PlanComparison['basis'];
  monthlyGrossMinor: number;
  selected: boolean;
  /** Locked (negotiated rate, cooldown, inactive): still informative, not selectable. */
  disabled?: boolean;
  onSelect: (id: PlanOutcome['plan']['id']) => void;
}

/** One plan with what the partner would keep on it this month. Radio semantics. */
export const PlanOptionCard = React.memo(function PlanOptionCard({ outcome, basis, monthlyGrossMinor, selected, disabled, onSelect }: PlanOptionCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const { plan } = outcome;
  const cur = plan.currency;
  const rate = formatPct(outcome.ratePct);
  const fee = plan.monthlyFeeMinor > 0 ? tr('plans.perMonth', { amount: formatMinor(plan.monthlyFeeMinor, cur) }) : tr('plans.noMonthlyFee');
  const kept = formatMinor(outcome.keptMinor, cur);
  const delta = outcome.isCurrent
    ? ''
    : outcome.deltaVsCurrentMinor > 0
      ? tr('changePlan.deltaMore', { amount: formatMinor(outcome.deltaVsCurrentMinor, cur) })
      : outcome.deltaVsCurrentMinor < 0
        ? tr('changePlan.deltaLess', { amount: formatMinor(-outcome.deltaVsCurrentMinor, cur) })
        : tr('changePlan.deltaSame');
  const bestLabel = basis === 'ACTUAL' ? tr('changePlan.best') : tr('changePlan.bestExample', { gross: formatMinor(monthlyGrossMinor, cur) });
  const badges = [outcome.isCurrent ? tr('changePlan.current') : null, outcome.isBest ? bestLabel : null].filter((b): b is string => !!b);
  const a11y = [
    tr('changePlan.cardA11y', { name: plan.name, rate, fee, kept }),
    delta,
    ...badges,
  ]
    .filter(Boolean)
    .join('. ');

  const highlight = selected && !disabled;
  const body = (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={disabled ? 'textSubtle' : selected ? 'primary' : 'textMuted'} />
        <Text variant="h3" style={{ flex: 1 }}>
          {plan.name}
        </Text>
        <Text variant="h3" tabular color={highlight ? 'primary' : 'text'}>
          {rate}
        </Text>
      </View>
      {badges.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
          {outcome.isCurrent ? <Badge label={tr('changePlan.current')} tone="info" icon="check" size="sm" /> : null}
          {outcome.isBest ? <Badge label={bestLabel} tone="success" icon="trophy-outline" size="sm" /> : null}
        </View>
      ) : null}
      <Text variant="captionStrong" color="textMuted">
        {tr('plans.rate', { rate })} · {fee}
      </Text>
      <View style={{ gap: t.spacing.xxs, padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: highlight ? t.colors.surface : t.colors.surfaceAlt }}>
        <Text variant="overline" color="textMuted">
          {outcome.isCurrent ? tr('changePlan.keepLabelCurrent') : tr('changePlan.keepLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.spacing.sm }}>
          <Text variant="amount" tabular color={outcome.keptMinor < 0 ? 'danger' : 'text'}>
            {kept}
          </Text>
          {delta ? (
            <Text variant="captionStrong" color={outcome.deltaVsCurrentMinor > 0 ? 'success' : 'textMuted'}>
              {delta}
            </Text>
          ) : null}
        </View>
        <Text variant="caption" color="textMuted">
          {tr('changePlan.feesLine', {
            fees: formatMinor(outcome.commissionMinor + outcome.taxOnCommissionMinor, cur),
            gst: COMMISSION_TAX_PCT,
          })}
          {plan.monthlyFeeMinor > 0 ? ` · ${tr('changePlan.subscriptionLine', { fee: formatMinor(plan.monthlyFeeMinor, cur) })}` : ''}
        </Text>
      </View>
      <Text variant="callout" color="textMuted">
        {plan.description}
      </Text>
    </View>
  );

  const frame = {
    padding: t.spacing.lg,
    borderRadius: t.radii.xl,
    borderWidth: highlight ? 2 : 1,
    borderColor: highlight ? t.colors.primary : outcome.isBest ? t.colors.success : t.colors.border,
    backgroundColor: highlight ? t.colors.primarySoft : t.colors.surface,
  };

  if (disabled) {
    // Locked plans stay fully legible (no dimming): the numbers are still useful.
    return (
      <View
        testID={`plan-option-${plan.id}`}
        accessible
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected, disabled: true }}
        accessibilityLabel={a11y}
        style={frame}
      >
        {body}
      </View>
    );
  }

  return (
    <PressableScale
      testID={`plan-option-${plan.id}`}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={a11y}
      onPress={() => {
        if (!selected) haptics.selection();
        onSelect(plan.id);
      }}
      style={frame}
    >
      {body}
    </PressableScale>
  );
});
