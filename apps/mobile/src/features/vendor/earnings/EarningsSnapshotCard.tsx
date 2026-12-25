import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useVendorEarnings } from '@/api/hooks';
import { Card, FadeInUp, HeroCard, Icon, MoneyText, Skeleton, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { formatDate, formatDayMonth, formatMinor, formatPct } from '../commerce/money';

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={{ flexBasis: '30%', flexGrow: 1, gap: t.spacing.xxs, padding: t.spacing.sm, borderRadius: t.radii.md, backgroundColor: t.colors.glass }}>
      <Text variant="caption" color="onGradientMuted" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="bodyStrong" color="onGradient" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

/** Dashboard teaser: 30-day net earnings with gross / fees / next payout; opens Earnings. */
export function EarningsSnapshotCard() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const earnings = useVendorEarnings(30);
  if (earnings.isPending) return <Skeleton height={190} radius={t.radii.xl} />;
  if (earnings.isError) {
    return (
      <Card padding="md" onPress={() => earnings.refetch()} accessibilityLabel={tr('earnings.snapshotError')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <Icon name="alert-circle-outline" color="danger" />
          <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
            {tr('earnings.snapshotError')}
          </Text>
        </View>
      </Card>
    );
  }
  const d = earnings.data;
  return (
    <FadeInUp>
      <HeroCard
        testID="earnings-snapshot"
        gradient="partner"
        icon="wallet-outline"
        eyebrow={tr('earnings.snapshotTitle')}
        title={tr('earnings.snapshotCaption', { count: d.transactions })}
        right={<Icon name="chevron-right" size={22} color="onGradient" />}
        value={<MoneyText amountMinor={d.netMinor} currency={d.currency} variant="hero" color="onGradient" />}
        onPress={() => router.push('/vendor/earnings')}
        accessibilityLabel={tr('earnings.snapshotA11y', { net: formatMinor(d.netMinor, d.currency), gross: formatMinor(d.grossMinor, d.currency), date: formatDate(d.nextPayoutDate) })}
        accessibilityHint={tr('earnings.snapshotHint')}
        footer={
          <>
            <Stat label={tr('earnings.kpi.gross')} value={formatMinor(d.grossMinor, d.currency)} />
            <Stat label={tr('earnings.commissionAt', { rate: formatPct(d.effectiveRatePct) })} value={formatMinor(d.commissionMinor + d.taxOnCommissionMinor, d.currency)} />
            <Stat label={tr('earnings.kpi.nextPayout')} value={formatDayMonth(d.nextPayoutDate)} />
          </>
        }
      />
    </FadeInUp>
  );
}
