import type { CommissionPlan } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Icon, PressableScale, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { formatMinor, formatPct } from '../money';

export interface PlanCardProps {
  plan: CommissionPlan;
  selected?: boolean;
  onSelect?: () => void;
  /** e.g. "Most popular" / "Current plan". */
  badge?: string;
  compact?: boolean;
  testID?: string;
}

/** Commission plan card. Selectable (radio) when `onSelect` is given. */
export const PlanCard = React.memo(function PlanCard({ plan, selected = false, onSelect, badge, compact, testID }: PlanCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const fee = plan.monthlyFeeMinor > 0 ? tr('plans.perMonth', { amount: formatMinor(plan.monthlyFeeMinor, plan.currency) }) : tr('plans.noMonthlyFee');
  const rate = tr('plans.rate', { rate: formatPct(plan.ratePct) });
  const a11y = `${plan.name}. ${rate}. ${fee}. ${plan.description}`;
  const body = (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
        {onSelect ? <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={selected ? 'primary' : 'textMuted'} /> : null}
        <Text variant="h3" style={{ flex: 1 }}>
          {plan.name}
        </Text>
        {badge ? <Badge label={badge} tone={selected ? 'brand' : 'info'} size="sm" /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: t.spacing.sm }}>
        <Text variant="display" tabular color={selected ? 'primary' : 'text'}>
          {formatPct(plan.ratePct)}
        </Text>
        <Text variant="callout" color="textMuted">
          {tr('plans.perTransaction')}
        </Text>
      </View>
      <Text variant="captionStrong" color="textMuted">
        {fee}
        {plan.fixedFeeMinor > 0 ? ` · ${tr('plans.fixedFee', { amount: formatMinor(plan.fixedFeeMinor, plan.currency) })}` : ''}
      </Text>
      <Text variant="callout">{plan.description}</Text>
      {!compact ? (
        <View style={{ gap: t.spacing.xs }}>
          {plan.features.map((f) => (
            <View key={f} style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'flex-start' }}>
              <Icon name="check" size={18} color="success" />
              <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
                {f}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
  const frame = {
    padding: t.spacing.lg,
    borderRadius: t.radii.xl,
    borderWidth: selected ? 2 : 1,
    borderColor: selected ? t.colors.primary : t.colors.border,
    backgroundColor: selected ? t.colors.primarySoft : t.colors.surface,
  };
  if (!onSelect) {
    return (
      <View style={frame} accessible accessibilityLabel={a11y} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={a11y}
      onPress={() => {
        if (!selected) haptics.selection();
        onSelect();
      }}
      style={frame}
    >
      {body}
    </PressableScale>
  );
});
