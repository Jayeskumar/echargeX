import { PARTNER_CATEGORIES, PARTNER_CATEGORY_META, type PartnerCategory, type PlatformRevenue } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { usePlatformRevenue } from '@/api/hooks';
import { Card, Divider, ErrorState, FadeInUp, HeroCard, Icon, MoneyText, Screen, SectionHeader, Skeleton, StatTile, Text } from '@/components/ui';
import { formatMinor, formatMinorCompact, formatPct, toMoneyBars } from '@/features/vendor/commerce/money';
import { BarChart } from '@/features/vendor/components/BarChart';
import { ChoiceChips } from '@/features/vendor/components/FormBits';
import { formatInt } from '@/features/vendor/format';
import { useTheme } from '@/theme';
import { formatCurrency } from '@/utils/format';

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
const TILE = { flexBasis: '46%', flexGrow: 1 } as const;

/** Category rows sorted by partner count (desc), zero-count categories last. */
export function categoryRows(counts: Partial<Record<PartnerCategory, number>>): { category: PartnerCategory; count: number; share: number }[] {
  const total = PARTNER_CATEGORIES.reduce((s, c) => s + (counts[c] ?? 0), 0);
  return PARTNER_CATEGORIES.map((c) => ({ category: c, count: counts[c] ?? 0, share: total > 0 ? (counts[c] ?? 0) / total : 0 })).sort(
    (a, b) => b.count - a.count || PARTNER_CATEGORIES.indexOf(a.category) - PARTNER_CATEGORIES.indexOf(b.category),
  );
}

export function AdminRevenueScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const [days, setDays] = useState<Period>(30);
  const revenue = usePlatformRevenue(days);
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await revenue.refetch();
    setRefreshing(false);
  };

  return (
    <Screen edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh} testID="admin-revenue">
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <Text variant="callout" color="textMuted">
          {tr('revenue.subtitle')}
        </Text>
        <ChoiceChips<`${Period}`>
          value={`${days}`}
          onChange={(v) => setDays(Number(v) as Period)}
          options={PERIODS.map((p) => ({ value: `${p}` as const, label: tr('revenue.period', { count: p }) }))}
        />
        {revenue.isPending ? (
          <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={tr('revenue.loading')}>
            <Skeleton height={132} radius={t.radii.xl} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={116} width="auto" radius={t.radii.lg} style={{ flexBasis: '46%', flexGrow: 1 }} />
              ))}
            </View>
            <Skeleton height={260} radius={t.radii.lg} />
          </View>
        ) : revenue.isError ? (
          <ErrorState error={revenue.error} onRetry={() => revenue.refetch()} />
        ) : (
          <RevenueBody data={revenue.data} />
        )}
      </View>
    </Screen>
  );
}

function RevenueBody({ data }: { data: PlatformRevenue }) {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const { t: tv } = useTranslation('vendor');
  const cur = data.currency;
  const bars = useMemo(() => toMoneyBars(data.daily), [data.daily]);
  const cats = useMemo(() => categoryRows(data.partnersByCategory), [data.partnersByCategory]);
  const platformTotal = data.commissionMinor + data.subscriptionMinor;
  const maxCat = Math.max(1, ...cats.map((c) => c.count));

  return (
    <>
      <FadeInUp index={0}>
        <HeroCard
          testID="revenue-hero"
          gradient="brand"
          icon="finance"
          eyebrow={tr('revenue.heroLabel', { count: data.periodDays })}
          title={tr('revenue.heroTitle', { take: formatPct(data.takeRatePct) })}
          subtitle={tr('revenue.heroCaption', { commission: formatMinor(data.commissionMinor, cur), subs: formatMinor(data.subscriptionMinor, cur) })}
          accessibilityLabel={tr('revenue.heroA11y', { total: formatMinor(platformTotal, cur), gmv: formatMinor(data.gmvMinor, cur), days: data.periodDays })}
          value={<MoneyText amountMinor={platformTotal} currency={cur} variant="hero" color="onGradient" />}
        />
      </FadeInUp>

      <FadeInUp index={1} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.layout.gridGap }}>
        <StatTile style={TILE} testID="rev-gmv" icon="cart-outline" tone="brand" label={tr('revenue.kpi.gmv')} value={formatMinor(data.gmvMinor, cur)} caption={tr('revenue.kpi.gmvCaption')} />
        <StatTile style={TILE} testID="rev-commission" icon="percent-outline" tone="success" label={tr('revenue.kpi.commission')} value={formatMinor(data.commissionMinor, cur)} caption={tr('revenue.kpi.gstCaption', { amount: formatMinor(data.taxOnCommissionMinor, cur) })} />
        <StatTile style={TILE} icon="calendar-sync-outline" tone="info" label={tr('revenue.kpi.subscriptions')} value={formatMinor(data.subscriptionMinor, cur)} />
        <StatTile style={TILE} testID="rev-take" icon="chart-arc" tone="info" label={tr('revenue.kpi.takeRate')} value={formatPct(data.takeRatePct)} caption={tr('revenue.kpi.takeRateCaption')} />
        <StatTile style={TILE} icon="bank-transfer-out" tone="warning" label={tr('revenue.kpi.payoutsDue')} value={formatMinor(data.payoutsDueMinor, cur)} caption={tr('revenue.kpi.payoutsDueCaption')} />
        <StatTile style={TILE} icon="swap-horizontal" tone="neutral" label={tr('revenue.kpi.transactions')} value={formatInt(data.transactions)} />
      </FadeInUp>

      <Card>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader title={tr('revenue.chartTitle')} subtitle={tr('revenue.chartSubtitle', { count: data.periodDays })} />
          <BarChart
            testID="revenue-chart"
            data={bars}
            formatValue={(v) => formatCurrency(v, cur)}
            formatAxis={(v) => formatMinorCompact(Math.round(v * 100), cur)}
            emptyLabel={tr('revenue.noData')}
            legend={{ value: tr('revenue.legendGmv'), stack: tr('revenue.legendCommission') }}
          />
        </View>
      </Card>

      <Card testID="revenue-categories">
        <SectionHeader title={tr('revenue.categoriesTitle')} subtitle={tr('revenue.categoriesSubtitle')} style={{ marginBottom: t.spacing.sm }} />
        <View style={{ gap: t.spacing.md }}>
          {cats.map((c) => {
            const label = tv(`categories.${c.category}.label`, { defaultValue: PARTNER_CATEGORY_META[c.category].label });
            return (
              <View key={c.category} accessible accessibilityLabel={tr('revenue.categoryA11y', { label, count: c.count, share: Math.round(c.share * 100) })} style={{ gap: t.spacing.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
                  <Icon name={PARTNER_CATEGORY_META[c.category].icon} size={18} color={c.count > 0 ? t.colors.category[c.category].accent : 'textSubtle'} />
                  <Text variant="callout" style={{ flex: 1 }} color={c.count > 0 ? 'text' : 'textMuted'}>
                    {label}
                  </Text>
                  <Text variant="bodyStrong" tabular>
                    {formatInt(c.count)}
                  </Text>
                </View>
                <View style={{ height: 6, borderRadius: t.radii.pill, backgroundColor: t.colors.track, overflow: 'hidden' }}>
                  <View style={{ width: `${(c.count / maxCat) * 100}%`, height: '100%', borderRadius: t.radii.pill, backgroundColor: t.colors.category[c.category].accent }} />
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      <Card testID="revenue-top">
        <SectionHeader title={tr('revenue.topTitle')} subtitle={tr('revenue.topSubtitle')} />
        {data.topPartners.length === 0 ? (
          <Text variant="callout" color="textMuted" style={{ marginTop: t.spacing.sm }}>
            {tr('revenue.noPartners')}
          </Text>
        ) : (
          data.topPartners.slice(0, 10).map((p, i) => {
            const label = tv(`categories.${p.category}.label`, { defaultValue: PARTNER_CATEGORY_META[p.category].label });
            return (
              <View key={p.vendorId}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr('revenue.topA11y', { rank: i + 1, name: p.name, category: label, gmv: formatMinor(p.gmvMinor, cur), commission: formatMinor(p.commissionMinor, cur) })}
                  accessibilityHint={tr('console.rowHint')}
                  onPress={() => router.push(`/admin/vendor/${p.vendorId}`)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.sm, minHeight: t.layout.minTouchTarget, opacity: pressed ? 0.7 : 1 })}
                >
                  <Text variant="title" tabular color="textMuted" style={{ minWidth: 24 }}>
                    {i + 1}
                  </Text>
                  <Icon name={PARTNER_CATEGORY_META[p.category].icon} size={20} color={t.colors.category[p.category].accent} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                      {label} · {tr('revenue.commissionShort', { amount: formatMinor(p.commissionMinor, cur) })}
                    </Text>
                  </View>
                  <Text variant="bodyStrong" tabular>
                    {formatMinor(p.gmvMinor, cur)}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
      </Card>
    </>
  );
}
