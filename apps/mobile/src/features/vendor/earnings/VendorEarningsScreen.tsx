import { COMMISSION_TAX_PCT, type Payout, type VendorEarnings } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCommissionPlans, useVendorEarnings, useVendorPayouts } from '@/api/hooks';
import { Badge, Button, Card, Divider, ErrorState, FadeInUp, HeroCard, Icon, MoneyText, Screen, SectionHeader, Skeleton, StatTile, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { formatCurrency } from '@/utils/format';

import { MoneyLine } from '../commerce/components/CommissionCalculator';
import {
  breakEvenMonthlySalesMinor,
  formatDate,
  formatMinor,
  formatMinorCompact,
  formatPct,
  nextPlan,
  toMoneyBars,
  toMonthly,
  upgradeSavingsMinor,
} from '../commerce/money';
import { BarChart } from '../components/BarChart';
import { ChoiceChips } from '../components/FormBits';
import { formatInt } from '../format';
import { PayoutDestinationLine } from '../payouts/PayoutEntryPoints';
import { LedgerRow, PayoutRow } from './LedgerRow';

export const PERIODS = [7, 30, 90] as const;
const TILE = { flexBasis: '46%', flexGrow: 1 } as const;
export type Period = (typeof PERIODS)[number];

export function VendorEarningsScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const [days, setDays] = useState<Period>(30);
  const earnings = useVendorEarnings(days);
  const payouts = useVendorPayouts();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([earnings.refetch(), payouts.refetch()]);
    setRefreshing(false);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} testID="vendor-earnings">
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            {tr('earnings.title')}
          </Text>
          <Text variant="callout" color="textMuted">
            {tr('earnings.subtitle')}
          </Text>
        </View>
        <ChoiceChips<`${Period}`>
          value={`${days}`}
          onChange={(v) => setDays(Number(v) as Period)}
          options={PERIODS.map((p) => ({ value: `${p}` as const, label: tr('earnings.period', { count: p }) }))}
        />
        {earnings.isPending ? (
          <EarningsSkeleton />
        ) : earnings.isError ? (
          <ErrorState error={earnings.error} onRetry={() => earnings.refetch()} />
        ) : (
          <EarningsBody data={earnings.data} />
        )}
        <PayoutsCard query={payouts} pendingPayoutMinor={earnings.data?.pendingPayoutMinor} currency={earnings.data?.currency} />
      </View>
    </Screen>
  );
}

function EarningsBody({ data }: { data: VendorEarnings }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const cur = data.currency;
  const bars = useMemo(() => toMoneyBars(data.daily), [data.daily]);
  const fees = data.commissionMinor + data.taxOnCommissionMinor;
  const allIn = data.grossMinor > 0 ? (fees / data.grossMinor) * 100 : 0;

  return (
    <>
      <FadeInUp index={0}>
        <HeroCard
          testID="earnings-hero"
          gradient="partner"
          icon="wallet-outline"
          eyebrow={tr('earnings.netLabel', { count: data.periodDays })}
          title={tr('earnings.heroTitle', { rate: formatPct(100 - allIn) })}
          subtitle={tr('earnings.heroCaption', { gross: formatMinor(data.grossMinor, cur), fees: formatMinor(fees, cur), count: data.transactions })}
          accessibilityLabel={tr('earnings.heroA11y', { net: formatMinor(data.netMinor, cur), days: data.periodDays, gross: formatMinor(data.grossMinor, cur) })}
          value={<MoneyText amountMinor={data.netMinor} currency={cur} variant="hero" color="onGradient" />}
        />
      </FadeInUp>

      <FadeInUp index={1} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.layout.gridGap }}>
        <StatTile style={TILE} testID="kpi-gross" icon="cash-multiple" tone="brand" label={tr('earnings.kpi.gross')} value={formatMinor(data.grossMinor, cur)} caption={tr('earnings.kpi.grossCaption', { count: data.transactions })} />
        <StatTile style={TILE} testID="kpi-commission" icon="percent-outline" tone="info" label={tr('earnings.kpi.commission')} value={formatMinor(data.commissionMinor, cur)} caption={tr('earnings.kpi.commissionCaption', { rate: formatPct(data.effectiveRatePct) })} />
        <StatTile style={TILE} icon="receipt-text-outline" tone="neutral" label={tr('earnings.kpi.gst')} value={formatMinor(data.taxOnCommissionMinor, cur)} caption={tr('earnings.kpi.gstCaption', { rate: COMMISSION_TAX_PCT })} />
        <StatTile style={TILE} testID="kpi-net" icon="wallet-outline" tone="success" label={tr('earnings.kpi.net')} value={formatMinor(data.netMinor, cur)} caption={tr('earnings.kpi.netCaption', { rate: formatPct(100 - allIn) })} />
        <StatTile style={TILE} icon="bank-transfer-in" tone="warning" label={tr('earnings.kpi.pending')} value={formatMinor(data.pendingPayoutMinor, cur)} caption={tr('earnings.kpi.paidOut', { amount: formatMinor(data.paidOutMinor, cur) })} />
        <StatTile style={TILE} icon="calendar-arrow-right" tone="info" label={tr('earnings.kpi.nextPayout')} value={formatDate(data.nextPayoutDate)} caption={tr('earnings.kpi.nextPayoutCaption')} />
      </FadeInUp>

      <Card>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader title={tr('earnings.chartTitle')} subtitle={tr('earnings.chartSubtitle', { count: data.periodDays })} />
          <BarChart
            testID="earnings-chart"
            data={bars}
            formatValue={(v) => formatCurrency(v, cur)}
            formatAxis={(v) => formatMinorCompact(Math.round(v * 100), cur)}
            emptyLabel={tr('earnings.noSales')}
            legend={{ value: tr('earnings.legendGross'), stack: tr('earnings.legendCommission') }}
          />
        </View>
      </Card>

      <PlanSection data={data} />

      <Card>
        <SectionHeader title={tr('earnings.breakdownTitle')} subtitle={tr('earnings.breakdownSubtitle')} style={{ marginBottom: t.spacing.sm }} />
        <MoneyLine label={tr('earnings.kpi.gross')} value={formatMinor(data.grossMinor, cur)} />
        <MoneyLine label={tr('plans.commissionLine', { rate: formatPct(data.effectiveRatePct) })} value={`−${formatMinor(data.commissionMinor, cur)}`} tone="danger" />
        <MoneyLine label={tr('plans.gstLine', { rate: COMMISSION_TAX_PCT })} value={`−${formatMinor(data.taxOnCommissionMinor, cur)}`} tone="danger" />
        <Divider style={{ marginVertical: t.spacing.xs }} />
        <MoneyLine label={tr('earnings.kpi.net')} value={formatMinor(data.netMinor, cur)} strong tone="success" />
        <Text variant="caption" color="textMuted" style={{ marginTop: t.spacing.sm }}>
          {tr('earnings.howItWorks', { rate: formatPct(data.effectiveRatePct), gst: COMMISSION_TAX_PCT })}
        </Text>
      </Card>

      <Card>
        <SectionHeader title={tr('earnings.recentTitle')} subtitle={tr('earnings.recentSubtitle')} />
        {data.recent.length === 0 ? (
          <Text variant="callout" color="textMuted" style={{ marginTop: t.spacing.sm }}>
            {tr('earnings.noLedger')}
          </Text>
        ) : (
          data.recent.slice(0, 10).map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Divider /> : null}
              <LedgerRow entry={e} />
            </View>
          ))
        )}
      </Card>
    </>
  );
}

function PlanSection({ data }: { data: VendorEarnings }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const plans = useCommissionPlans();
  const { plan } = data;
  const negotiated = data.effectiveRatePct !== plan.ratePct;
  const upgrade = plans.data ? nextPlan({ ...plan, ratePct: data.effectiveRatePct }, plans.data) : undefined;
  const monthly = toMonthly(data.grossMinor, data.periodDays);
  const savings = upgrade ? upgradeSavingsMinor(monthly, plan, upgrade, negotiated ? data.effectiveRatePct : null) : 0;
  const breakEven = upgrade ? breakEvenMonthlySalesMinor({ ...plan, ratePct: data.effectiveRatePct }, upgrade) : null;

  return (
    <Card testID="earnings-plan">
      <View style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ width: 44, height: 44, borderRadius: t.radii.md, backgroundColor: t.colors.toneBg.info, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="handshake-outline" size={22} color={t.colors.toneFg.info} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="overline" color="textMuted">
              {tr('earnings.yourPlan')}
            </Text>
            <Text variant="h3">{plan.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="h2" tabular color="primary">
              {formatPct(data.effectiveRatePct)}
            </Text>
            <Text variant="caption" color="textMuted">
              {tr('earnings.effectiveRate')}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
          {negotiated ? <Badge label={tr('earnings.negotiated', { rate: formatPct(plan.ratePct) })} tone="success" icon="handshake" size="sm" /> : null}
          <Badge
            label={plan.monthlyFeeMinor > 0 ? tr('plans.perMonth', { amount: formatMinor(plan.monthlyFeeMinor, plan.currency) }) : tr('plans.noMonthlyFee')}
            tone="neutral"
            size="sm"
          />
          <Badge label={tr('earnings.gstOnCommission', { rate: COMMISSION_TAX_PCT })} tone="neutral" size="sm" />
        </View>
        {upgrade ? (
          <View style={{ gap: t.spacing.sm, padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt }} testID="upgrade-explainer">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
              <Icon name="rocket-launch-outline" size={18} color="secondary" />
              <Text variant="bodyStrong" style={{ flex: 1 }}>
                {tr('earnings.upgradeTitle', { plan: upgrade.name, rate: formatPct(upgrade.ratePct) })}
              </Text>
            </View>
            <Text variant="callout" color="textMuted">
              {savings > 0
                ? tr('earnings.upgradeSaves', { amount: formatMinor(savings, plan.currency), plan: upgrade.name, monthly: formatMinor(monthly, plan.currency) })
                : breakEven !== null
                  ? tr('earnings.upgradeBreakEven', { amount: formatMinor(breakEven, plan.currency), plan: upgrade.name, fee: formatMinor(upgrade.monthlyFeeMinor, plan.currency) })
                  : tr('earnings.upgradeGeneric', { plan: upgrade.name })}
            </Text>
            <Button
              testID="earnings-upgrade-cta"
              variant={savings > 0 ? 'primary' : 'outline'}
              leftIcon="swap-horizontal"
              title={tr('earnings.upgradeCtaPlan')}
              onPress={() => router.push({ pathname: '/vendor/plan', params: { plan: upgrade.id } })}
              style={{ alignSelf: 'flex-start' }}
            />
          </View>
        ) : (
          <View style={{ gap: t.spacing.sm }}>
            <Text variant="callout" color="textMuted">
              {tr('earnings.bestPlan')}
            </Text>
            <Button
              testID="earnings-compare-plans"
              variant="ghost"
              leftIcon="scale-balance"
              title={tr('earnings.comparePlans')}
              onPress={() => router.push('/vendor/plan')}
              style={{ alignSelf: 'flex-start' }}
            />
          </View>
        )}
      </View>
    </Card>
  );
}

function PayoutsCard({ query, pendingPayoutMinor, currency }: { query: ReturnType<typeof useVendorPayouts>; pendingPayoutMinor?: number; currency?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const sorted = useMemo(() => [...(query.data ?? [])].sort((a: Payout, b: Payout) => b.periodTo.localeCompare(a.periodTo)), [query.data]);
  return (
    <Card testID="earnings-payouts">
      <SectionHeader title={tr('earnings.payoutsTitle')} subtitle={tr('earnings.payoutsSubtitle')} />
      <View style={{ marginTop: t.spacing.md }}>
        <PayoutDestinationLine pendingPayoutMinor={pendingPayoutMinor} currency={currency} />
      </View>
      {query.isPending ? (
        <View style={{ gap: t.spacing.sm, marginTop: t.spacing.sm }}>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </View>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : sorted.length === 0 ? (
        <Text variant="callout" color="textMuted" style={{ marginTop: t.spacing.sm }}>
          {tr('earnings.noPayouts')}
        </Text>
      ) : (
        sorted.slice(0, 8).map((p, i) => (
          <View key={p.id}>
            {i > 0 ? <Divider /> : null}
            <PayoutRow payout={p} />
          </View>
        ))
      )}
      {sorted.length > 0 ? (
        <Text variant="caption" color="textSubtle" style={{ marginTop: t.spacing.sm }}>
          {tr('earnings.payoutsTotal', { count: sorted.length, paid: formatInt(sorted.filter((p) => p.status === 'PAID').length) })}
        </Text>
      ) : null}
    </Card>
  );
}

function EarningsSkeleton() {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }} accessible accessibilityLabel="Loading">
      <Skeleton height={132} radius={t.radii.xl} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={116} width="auto" radius={t.radii.lg} style={{ flexBasis: '46%', flexGrow: 1 }} />
        ))}
      </View>
      <Skeleton height={260} radius={t.radii.lg} />
    </View>
  );
}
