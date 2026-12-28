import type { DailyMetric, VendorDashboard } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useVendorBookings, useVendorEarnings, useVendorServices } from '@/api/hooks';
import { useMyVendor, useVendorDashboard, useVendorIssues, useVendorReviews, useVendorStations } from '@/api/hooks/vendor';
import { Avatar, Banner, Button, Card, EmptyState, ErrorState, Screen, SectionHeader, SegmentedControl, Skeleton, StatTile, Text } from '@/components/ui';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';
import { formatCurrency, formatRating } from '@/utils/format';

import { partnerCapabilities } from '../commerce/money';
import { BarChart } from '../components/BarChart';
import { EarningsSnapshotCard } from '../earnings/EarningsSnapshotCard';
import { MissingPayoutBanner } from '../payouts/PayoutEntryPoints';
import { IssueRow } from '../components/IssueRow';
import { KpiTile } from '../components/KpiTile';
import { ReviewCard } from '../components/ReviewCard';
import { StatusBreakdownBar } from '../components/StatusBreakdownBar';
import { VendorStatusBadge } from '../components/VendorStatusBadge';
import { toBarData } from './chartData';
import { buildStationLookup, formatCompact, formatDecimal, formatInt, greetingKey } from '../format';

type Metric = 'sessions' | 'energy' | 'revenue';

const sum = (s: DailyMetric[]) => s.reduce((a, d) => a + d.value, 0);

export function VendorDashboardScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const user = useSessionStore((s) => s.user);
  const vendor = useMyVendor();
  const caps = partnerCapabilities(vendor.data);
  const dashboard = useVendorDashboard({ enabled: caps.hasStations });
  const issues = useVendorIssues();
  const reviews = useVendorReviews();
  const stations = useVendorStations({ enabled: caps.hasStations });
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([
      caps.hasStations ? dashboard.refetch() : Promise.resolve(),
      issues.refetch(),
      reviews.refetch(),
      vendor.refetch(),
      caps.hasStations ? stations.refetch() : Promise.resolve(),
    ]);
    setRefreshing(false);
  };

  const lookup = useMemo(() => buildStationLookup(stations.data), [stations.data]);
  const recentIssues = useMemo(
    () =>
      (issues.data ?? [])
        .filter((i) => i.status !== 'RESOLVED')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 3),
    [issues.data],
  );
  const recentReviews = useMemo(() => [...(reviews.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2), [reviews.data]);

  const firstName = user?.name.split(' ')[0] ?? '';
  const greeting = tr(`dashboard.greeting.${greetingKey(new Date().getHours())}`, { name: firstName });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} testID="vendor-dashboard">
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ flex: 1, gap: t.spacing.xs }}>
            <Text variant="callout" color="textMuted">
              {greeting}
            </Text>
            {vendor.data ? (
              <>
                <Text variant="h1" numberOfLines={1} accessibilityRole="header">
                  {vendor.data.name}
                </Text>
                <VendorStatusBadge status={vendor.data.status} size="sm" />
              </>
            ) : (
              <Skeleton width={180} height={28} />
            )}
          </View>
          {vendor.data ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr('dashboard.openAccount')}
              onPress={() => router.push('/vendor/account')}
              hitSlop={8}
            >
              <Avatar name={vendor.data.name} uri={vendor.data.logoUrl} color={vendor.data.brandColor} size={48} />
            </Pressable>
          ) : null}
        </View>

        {vendor.data?.status === 'PENDING' ? (
          <Banner
            tone="warning"
            icon="clock-outline"
            title={tr('dashboard.pendingTitle')}
            message={tr('dashboard.pendingBody')}
            actionLabel={tr('dashboard.pendingAction')}
            onAction={() => router.push('/vendor/pending')}
          />
        ) : null}

        <DashboardPayoutNudge />

        <EarningsSnapshotCard />

        {caps.hasServices ? <ServicesSnapshot /> : null}

        {!caps.hasStations ? null : dashboard.isPending ? (
          <DashboardSkeleton />
        ) : dashboard.isError ? (
          <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
        ) : (
          <DashboardBody data={dashboard.data} />
        )}

        {/* Recent activity */}
        {caps.hasStations ? (
        <>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader
            title={tr('dashboard.recentIssues')}
            actionLabel={tr('dashboard.seeAll')}
            onAction={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'issues' } })}
          />
          {issues.isPending ? (
            <Skeleton height={72} radius={t.radii.lg} />
          ) : recentIssues.length === 0 ? (
            <Card padding="md">
              <Text variant="callout" color="textMuted">
                {tr('dashboard.noOpenIssues')}
              </Text>
            </Card>
          ) : (
            recentIssues.map((i) => (
              <IssueRow
                key={i.id}
                issue={i}
                compact
                stationName={lookup.stationName(i.stationId)}
                connectorLabel={lookup.connectorLabel(i)}
                onPress={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'issues' } })}
              />
            ))
          )}
        </View>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader
            title={tr('dashboard.recentReviews')}
            actionLabel={tr('dashboard.seeAll')}
            onAction={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'reviews' } })}
          />
          {reviews.isPending ? (
            <Skeleton height={88} radius={t.radii.lg} />
          ) : recentReviews.length === 0 ? (
            <Card padding="md">
              <Text variant="callout" color="textMuted">
                {tr('dashboard.noReviews')}
              </Text>
            </Card>
          ) : (
            recentReviews.map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                compact
                stationName={lookup.stationName(r.stationId)}
                onPress={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'reviews' } })}
              />
            ))
          )}
        </View>
        </>
        ) : null}
      </View>
    </Screen>
  );
}

/** Slim "add a payout account" banner; shares the 30-day earnings cache with the snapshot card. */
function DashboardPayoutNudge() {
  const earnings = useVendorEarnings(30);
  return <MissingPayoutBanner pendingPayoutMinor={earnings.data?.pendingPayoutMinor} currency={earnings.data?.currency} />;
}

/** Partners with bookable categories: catalogue + bookings at a glance. */
function ServicesSnapshot() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const services = useVendorServices();
  const upcoming = useVendorBookings('CONFIRMED');
  const inProgress = useVendorBookings('IN_PROGRESS');
  const published = services.data?.filter((s) => s.isPublished).length;
  return (
    <View style={{ gap: t.spacing.md }}>
      <SectionHeader title={tr('dashboard.servicesTitle')} actionLabel={tr('dashboard.manageServices')} onAction={() => router.push('/vendor/services')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        <StatTile
          style={{ flexBasis: '46%', flexGrow: 1 }}
          testID="kpi-services"
          icon="toolbox-outline"
          tone="brand"
          label={tr('dashboard.servicesLive')}
          value={services.data ? `${formatInt(published ?? 0)}/${formatInt(services.data.length)}` : '–'}
          caption={tr('kpi.stationsCaption')}
          onPress={() => router.push('/vendor/services')}
        />
        <StatTile
          style={{ flexBasis: '46%', flexGrow: 1 }}
          testID="kpi-bookings"
          icon="calendar-check-outline"
          tone={(upcoming.data?.length ?? 0) > 0 ? 'warning' : 'neutral'}
          label={tr('dashboard.upcomingBookings')}
          value={upcoming.data ? formatInt(upcoming.data.length + (inProgress.data?.length ?? 0)) : '–'}
          caption={tr('dashboard.inProgress', { count: inProgress.data?.length ?? 0 })}
          onPress={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'bookings' } })}
        />
      </View>
    </View>
  );
}

function DashboardBody({ data }: { data: VendorDashboard }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const [metric, setMetric] = useState<Metric>('sessions');
  const { totals } = data;
  const unknown = Math.max(0, totals.connectors - totals.available - totals.occupied - totals.outOfService);

  const series = metric === 'sessions' ? data.sessionsLast7Days : metric === 'energy' ? data.energyKwhLast7Days : data.revenueLast7Days;
  const bars = useMemo(() => toBarData(series), [series]);
  const fmt = (v: number) =>
    metric === 'sessions'
      ? tr('dashboard.sessionsValue', { count: Math.round(v), value: formatInt(v) })
      : metric === 'energy'
        ? `${formatDecimal(v)} kWh`
        : formatCurrency(v, data.currency);
  const fmtAxis = (v: number) => (metric === 'revenue' ? `${formatCurrency(0, data.currency).replace(/[\d.,\s]/g, '')}${formatCompact(v)}` : formatCompact(v));

  if (totals.stations === 0) {
    return (
      <Card>
        <EmptyState
          icon="ev-station"
          title={tr('dashboard.emptyTitle')}
          message={tr('dashboard.emptyBody')}
          actionLabel={tr('dashboard.addFirstStation')}
          onAction={() => router.push('/vendor/station/new')}
        />
      </Card>
    );
  }

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        <KpiTile
          testID="kpi-stations"
          icon="ev-station"
          tone="brand"
          label={tr('kpi.stations')}
          value={`${formatInt(totals.publishedStations)}/${formatInt(totals.stations)}`}
          caption={tr('kpi.stationsCaption')}
          onPress={() => router.push('/vendor/stations')}
        />
        <KpiTile icon="power-plug-outline" tone="info" label={tr('kpi.connectors')} value={formatInt(totals.connectors)} />
        <KpiTile icon="check-circle-outline" tone="success" label={tr('kpi.available')} value={formatInt(totals.available)} />
        <KpiTile icon="timer-sand" tone="warning" label={tr('kpi.occupied')} value={formatInt(totals.occupied)} />
        <KpiTile icon="close-octagon-outline" tone="danger" label={tr('kpi.outOfService')} value={formatInt(totals.outOfService)} />
        <KpiTile
          icon="star-outline"
          tone="warning"
          label={tr('kpi.rating')}
          value={formatRating(data.rating.average)}
          caption={tr('kpi.ratingCaption', { count: data.rating.count })}
        />
        <KpiTile icon="chart-donut" tone="info" label={tr('kpi.utilisation')} value={`${Math.round(data.utilizationPct)}%`} caption={tr('kpi.utilisationCaption')} />
        <KpiTile
          testID="kpi-issues"
          icon="message-alert-outline"
          tone={data.openIssues > 0 ? 'danger' : 'neutral'}
          label={tr('kpi.openIssues')}
          value={formatInt(data.openIssues)}
          onPress={() => router.push({ pathname: '/vendor/inbox', params: { tab: 'issues' } })}
        />
      </View>

      <Card>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader title={tr('dashboard.liveStatus')} subtitle={tr('dashboard.liveStatusSubtitle', { count: totals.connectors })} />
          <StatusBreakdownBar value={{ available: totals.available, occupied: totals.occupied, outOfService: totals.outOfService, unknown }} />
        </View>
      </Card>

      <Card>
        <View style={{ gap: t.spacing.md }}>
          <SectionHeader
            title={tr('dashboard.performance')}
            subtitle={tr('dashboard.performanceTotal', { total: fmt(sum(series)) })}
          />
          <SegmentedControl<Metric>
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'sessions', label: tr('dashboard.metric.sessions') },
              { value: 'energy', label: tr('dashboard.metric.energy') },
              { value: 'revenue', label: tr('dashboard.metric.revenue') },
            ]}
          />
          <BarChart testID="dashboard-chart" data={bars} formatValue={fmt} formatAxis={fmtAxis} emptyLabel={tr('dashboard.noActivity')} />
        </View>
      </Card>

      <View style={{ gap: t.spacing.md }}>
        <SectionHeader title={tr('dashboard.quickActions')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          <Button title={tr('dashboard.addStation')} leftIcon="plus" onPress={() => router.push('/vendor/station/new')} style={{ flexGrow: 1 }} />
          <Button
            title={tr('dashboard.updateStatus')}
            leftIcon="swap-horizontal"
            variant="tonal"
            onPress={() => router.push('/vendor/stations')}
            style={{ flexGrow: 1 }}
          />
          <Button title={tr('dashboard.apiKeys')} leftIcon="key-variant" variant="outline" onPress={() => router.push('/vendor/api-keys')} style={{ flexGrow: 1 }} />
        </View>
      </View>
    </>
  );
}

function DashboardSkeleton() {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }} accessibilityLabel="Loading" accessible>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={116} radius={t.radii.lg} style={{ flexBasis: '46%', flexGrow: 1 }} width="auto" />
        ))}
      </View>
      <Skeleton height={90} radius={t.radii.lg} />
      <Skeleton height={260} radius={t.radii.lg} />
    </View>
  );
}
